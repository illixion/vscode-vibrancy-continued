const fs = require('fs');
const path = require('path');
const os = require('os');
// Makes require('vscode') resolvable for the extension too; see the helper.
const vscode = require('../helpers/vscode-host');
const { getConfigDir } = require('../../extension/file-transforms');
const localize = require('../../extension/i18n');
const { checksumOf } = require('../../extension/checksums');

/**
 * Drives extension/index.js the way VSCode does — activate(), then the
 * registered commands — against a throwaway VSCode install in a temp dir.
 *
 * Worth the setup because the file work and the settings work are two halves of
 * one operation that have to succeed or fail together, and nothing below
 * activate() can see both. The unit suites cover each half in isolation; these
 * cover the seam, which is where the bugs have actually been:
 *
 *   - Disable reverted the colour customizations before it touched a file, so
 *     any abandoned uninstall left VSCode patched with the colours already
 *     gone: a visibly broken editor with no hint that re-running Disable fixes
 *     it. Guarded by "leaves the colours alone when the file work fails".
 *   - An install below the 1.95 floor must be refused before any file is
 *     touched. Guarded by "refuses a 1.94 install without touching it".
 */

const FIXTURES = path.join(__dirname, '..', 'fixtures');
const SANDBOX_HTML = path.join('vs', 'code', 'electron-sandbox', 'workbench', 'workbench.html');
const ESM_HTML = path.join('vs', 'code', 'electron-sandbox', 'workbench', 'workbench.esm.html');

let tmpRoot;
let appDir;
let savedEnv;
let extension;

/** Lay down a fake VSCode install and point the extension at it. */
function makeInstall({ htmlRelPath = SANDBOX_HTML, mainImpl = false } = {}) {
  appDir = path.join(tmpRoot, 'resources', 'app', 'out');
  fs.mkdirSync(path.join(appDir, path.dirname(htmlRelPath)), { recursive: true });
  // The 1.95+ layout: one merged main.js, no vs/code/electron-main/main.js.
  if (mainImpl) {
    // The 1.140 layout: main.js is a thin entry that loads mainImpl.js, which
    // now creates the BrowserWindow.
    fs.writeFileSync(path.join(appDir, 'main.js'), 'import("./mainImpl.js");\n');
    fs.copyFileSync(path.join(FIXTURES, 'main-merged.js'), path.join(appDir, 'mainImpl.js'));
  } else {
    fs.copyFileSync(path.join(FIXTURES, 'main-merged.js'), path.join(appDir, 'main.js'));
  }
  fs.copyFileSync(path.join(FIXTURES, 'workbench.html'), path.join(appDir, htmlRelPath));

  // What lets the extension parse a patched main.js before writing it: the
  // module type VSCode's app/package.json declares, and a launcher script that
  // shows the editor's binary can run as Node (see patch-safety.js). Node runs
  // the check here, standing in for the editor's binary.
  const appRoot = path.dirname(appDir);
  fs.writeFileSync(path.join(appRoot, 'package.json'), JSON.stringify({ type: 'module' }));
  // The integrity check's list, tab-indented as VSCode ships it (see checksums.js).
  const htmlKey = htmlRelPath.split(path.sep).join('/');
  fs.writeFileSync(path.join(appRoot, 'product.json'), JSON.stringify({
    nameShort: 'Code',
    checksums: {
      'vs/workbench/workbench.desktop.main.css': 'PirHmpfaxj7WX+5PZv7v8aYTyHB2i7e3d2+MT3QCrjo',
      [htmlKey]: checksumOf(fs.readFileSync(path.join(appDir, htmlRelPath))),
    },
  }, null, '\t'));
  fs.mkdirSync(path.join(appRoot, 'bin'));
  fs.writeFileSync(path.join(appRoot, 'bin', 'code'), 'ELECTRON_RUN_AS_NODE=1 "$ELECTRON" "$CLI" "$@"\n');

  // activate() finds the install via require.main, which vitest does not
  // define, and falls back to this global — the one VSCode's own bundle sets.
  globalThis._VSCODE_FILE_ROOT = appDir;
  return {
    htmlPath: path.join(appDir, htmlRelPath),
    productPath: path.join(appRoot, 'product.json'),
    htmlKey,
    jsPath: path.join(appDir, 'main.js'),
    implPath: path.join(appDir, 'mainImpl.js'),
  };
}

function activate({ settings = {}, appName, responses } = {}) {
  vscode.__reset({
    appName,
    responses,
    appRoot: appDir && path.dirname(appDir),
    settings: {
      // Matching the theme keeps the "your colour theme doesn't match" prompt
      // out of the captured messages; the rest come from the manifest.
      'workbench.colorTheme': 'Default Dark+',
      ...settings,
    },
    // Pre-seeded so activate() doesn't offer a first-run install or kick off an
    // update of its own; each test drives the commands it wants explicitly.
    globalState: { lastVersion: require('../../package.json').version },
  });

  const context = {
    subscriptions: [],
    // Identifies the profile the install belongs to — see profile-ownership.js.
    globalStorageUri: { fsPath: path.join(tmpRoot, 'home', 'globalStorage', 'illixion.vscode-vibrancy-continued') },
    globalState: {
      get: (k) => vscode.__state.globalState.get(k),
      update: async (k, v) => { vscode.__state.globalState.set(k, v); },
    },
    extension: { packageJSON: require('../../package.json') },
    extensionPath: path.join(__dirname, '../..'),
  };

  extension.activate(context);
  return context;
}

const run = (command) => vscode.__state.commands.get(command)();
const read = (p) => fs.readFileSync(p, 'utf-8');
const colours = () => vscode.__state.settings['workbench.colorCustomizations'];

beforeEach(() => {
  // realpath so the temp dir doesn't sit behind a symlink (/var -> /private/var
  // on macOS), which would make path comparisons against it fail.
  tmpRoot = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'vibrancy-activate-'));
  const fakeHome = path.join(tmpRoot, 'home');

  // Everything index.js reads out of the home directory — its own config.json,
  // the profile registry, settings.json, the NixOS mirror base — is derived
  // from os.homedir() or an XDG variable, so redirecting both is enough to keep
  // the run off the real machine. Set explicitly rather than deleted, so the
  // result doesn't depend on what the CI runner happens to export.
  savedEnv = {
    HOME: process.env.HOME,
    XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
    XDG_DATA_HOME: process.env.XDG_DATA_HOME,
    APPDATA: process.env.APPDATA,
  };
  process.env.HOME = fakeHome;
  process.env.XDG_CONFIG_HOME = path.join(fakeHome, '.config');
  process.env.XDG_DATA_HOME = path.join(fakeHome, '.local', 'share');
  process.env.APPDATA = path.join(fakeHome, 'AppData', 'Roaming');
  fs.mkdirSync(fakeHome, { recursive: true });

  // The extension only ever runs inside Electron and reads its major version to
  // decide how to inject the window options. Node doesn't report one.
  if (!process.versions.electron) {
    Object.defineProperty(process.versions, 'electron', { value: '37.2.0', configurable: true });
  }

  extension = require('../../extension/index.js');
});

afterEach(async () => {
  // Let the restart prompt's startup check finish while this test's install
  // still exists, so it can't land in the next test's messages.
  await extension?._test.startupCheckSettled();
  for (const [k, v] of Object.entries(savedEnv || {})) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  delete globalThis._VSCODE_FILE_ROOT;
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe('the home directory is redirected', () => {
  it('so nothing in these tests can reach the real config', () => {
    // If this ever fails, every test below is writing to the developer's own
    // vibrancy config and VSCode settings.
    expect(getConfigDir('vscode-vibrancy-continued')).toContain(tmpRoot);
  });
});

describe('Enable', () => {
  it('patches the install and writes the colour customizations', async () => {
    const { jsPath, htmlPath } = makeInstall();
    activate();

    await run('extension.installVibrancy');

    expect(read(jsPath)).toContain('VSCODE-VIBRANCY-START');
    // What scripts/diagnose.sh reports as the version that patched.
    expect(read(jsPath)).toContain(`"vibrancyVersion":"${require('../../package.json').version}"`);
    expect(read(htmlPath)).not.toBe(read(path.join(FIXTURES, 'workbench.html')));
    expect(colours()).toMatchObject({ 'editor.background': expect.stringMatching(/^#[0-9a-f]{8}$/i) });
  });

  it.each([
    ['#12345680', '123456'],
    ['#123', '112233'],
    ['#AbC0', 'aabbcc'],
    [' #AbCDEF ', 'abcdef'],
    ['000000', '000000'],
    ['#12G8', '1e1e1e'],
    [123456, '1e1e1e'],
    [['123456'], '1e1e1e'],
    [null, '1e1e1e'],
  ])('uses backgroundOverride %j with the configured opacity', async (override, rgb) => {
    makeInstall();
    activate({
      settings: {
        'vscode_vibrancy.backgroundOverride': override,
        'vscode_vibrancy.opacity': 0.25,
        'workbench.colorCustomizations': { 'sideBar.background': '#45D8' },
      },
    });

    await run('extension.installVibrancy');

    expect(colours()).toMatchObject({
      'editor.background': `#${rgb}40`,
      'sideBar.background': '#4455dd40',
    });
    for (const [key, value] of Object.entries(colours())) {
      expect(value, key).toMatch(/^#[0-9a-f]{8}$/i);
    }

    await run('extension.uninstallVibrancy');
    expect(colours()).toEqual({ 'sideBar.background': '#45D8' });
  });

  it('records what it patched, so the uninstall hook can undo it', async () => {
    const { jsPath, htmlPath } = makeInstall();
    activate();

    await run('extension.installVibrancy');

    const config = JSON.parse(read(path.join(getConfigDir('vscode-vibrancy-continued'), 'config.json')));
    expect(config.jsPath).toBe(jsPath);
    expect(config.workbenchHtmlPath).toBe(htmlPath);
    // 1.95+ merged the two main.js files into one; both patches land there.
    expect(config.electronJsPath).toBe(jsPath);
  });

  it('installs the runtime beside the install', async () => {
    makeInstall({ htmlRelPath: SANDBOX_HTML });
    activate();

    await run('extension.installVibrancy');

    const runtime = fs.readdirSync(path.join(appDir, 'vscode-vibrancy-runtime-v6'));
    expect(runtime).toEqual(expect.arrayContaining(['index.cjs', 'color.cjs']));
  });

  it('refuses a 1.94 install without touching it', async () => {
    // 1.94 is below the floor, so its workbench.esm.html is not probed for and
    // no runtime is written that the workbench could not load.
    const { jsPath } = makeInstall({ htmlRelPath: ESM_HTML });
    const originalJs = read(jsPath);
    activate();

    await run('extension.installVibrancy');

    expect(read(jsPath)).toBe(originalJs);
    expect(fs.existsSync(path.join(appDir, 'vscode-vibrancy-runtime-v6'))).toBe(false);
  });
});

describe('Enable on 1.140+, where mainImpl.js creates the window', () => {
  it('puts the runtime in main.js and the window options in mainImpl.js', async () => {
    const { jsPath, implPath } = makeInstall({ mainImpl: true });
    activate();

    await run('extension.installVibrancy');

    expect(read(jsPath)).toContain('VSCODE-VIBRANCY-START');
    expect(read(jsPath)).not.toContain('experimentalDarkMode');
    expect(read(implPath)).toMatch(/frame:false,transparent:(?:true|false)[^]*experimentalDarkMode/);
    expect(read(implPath)).not.toContain('VSCODE-VIBRANCY-START');
  });

  it('records mainImpl.js as the window options file, for older uninstall hooks', async () => {
    const { jsPath, implPath } = makeInstall({ mainImpl: true });
    activate();

    await run('extension.installVibrancy');

    const config = JSON.parse(read(path.join(getConfigDir('vscode-vibrancy-continued'), 'config.json')));
    expect(config.jsPath).toBe(jsPath);
    expect(config.electronJsPath).toBe(implPath);
  });

  // The main-process half of isCustomTitleBarForcedNative: the runtime only
  // restores the traffic lights when main.js tells it to.
  it.runIf(process.platform === 'darwin')('tells the runtime to restore the traffic lights when nativeFullScreen is off', async () => {
    const { jsPath } = makeInstall({ mainImpl: true });
    activate({ settings: { 'window.nativeFullScreen': false } });

    await run('extension.installVibrancy');

    expect(read(jsPath)).toContain('"macWindowButtons":true');
  });

  it('leaves the traffic lights to VSCode by default', async () => {
    const { jsPath } = makeInstall({ mainImpl: true });
    activate();

    await run('extension.installVibrancy');

    expect(read(jsPath)).toContain('"macWindowButtons":false');
  });

  // window.nativeFullScreen only takes effect after VSCode's own restart, which
  // would close any prompt shown at the time of the change. So the mismatch is
  // caught at the next startup instead, once, however many windows activate.
  it.runIf(process.platform === 'darwin')('offers a reload once after a restart changed the window settings', async () => {
    makeInstall({ mainImpl: true });
    activate();
    await run('extension.installVibrancy');

    const prompts = () => vscode.__state.messages
      .filter((m) => m.message === localize('messages.windowSettingsChanged')).length;
    const settled = () => new Promise((resolve) => setTimeout(resolve, 50));
    const restartWith = async (settings) => {
      const globalState = new Map(vscode.__state.globalState);
      activate({ settings });
      vscode.__state.globalState = globalState;
      await settled();
    };

    await restartWith({ 'window.nativeFullScreen': false });
    expect(prompts()).toBe(1);

    // A second window, or a second restart, doesn't ask again.
    await restartWith({ 'window.nativeFullScreen': false });
    expect(prompts()).toBe(0);

    // Nothing to ask when the install still matches.
    await restartWith({});
    expect(prompts()).toBe(0);
  });

  it('is undone byte for byte by Disable', async () => {
    const { jsPath, implPath } = makeInstall({ mainImpl: true });
    const originalJs = read(jsPath);
    const originalImpl = read(implPath);
    activate();

    await run('extension.installVibrancy');
    await run('extension.uninstallVibrancy');

    expect(read(jsPath)).toBe(originalJs);
    expect(read(implPath)).toBe(originalImpl);
  });
});

describe('Disable', () => {
  it('restores the files byte for byte and reverts the colours', async () => {
    const { jsPath, htmlPath } = makeInstall();
    const originalJs = read(jsPath);
    const originalHtml = read(htmlPath);
    activate({ settings: { 'workbench.colorCustomizations': { 'editor.foreground': '#abcdef' } } });

    await run('extension.installVibrancy');
    await run('extension.uninstallVibrancy');

    expect(read(jsPath)).toBe(originalJs);
    expect(read(htmlPath)).toBe(originalHtml);
    expect(fs.existsSync(path.join(appDir, 'vscode-vibrancy-runtime-v6'))).toBe(false);
    // The user's own customization survives; vibrancy's translucent ones go.
    expect(colours()).toEqual({ 'editor.foreground': '#abcdef' });
  });

  it('leaves the colours alone when the file work fails', async () => {
    // The regression this exists for. Disable used to revert the colours in its
    // preamble, before it knew the files could be written at all — so a failure
    // here left VSCode still patched with the vibrancy colours already gone.
    const { htmlPath } = makeInstall();
    activate();

    await run('extension.installVibrancy');
    const patchedColours = { ...colours() };
    expect(patchedColours['editor.background']).toBeTruthy();

    // Stand-in for any reason the file work can't complete: a declined
    // elevation prompt, a read-only install dir, an antivirus lock.
    fs.rmSync(htmlPath);
    await run('extension.uninstallVibrancy');

    expect(colours()).toEqual(patchedColours);
    expect(vscode.__state.messages.some((m) => m.kind === 'error')).toBe(true);
    // Still on record as installed, so re-running Disable can finish the job.
    expect(fs.existsSync(path.join(getConfigDir('vscode-vibrancy-continued'), 'config.json'))).toBe(true);
  });
});

describe('the integrity check', () => {
  // Editors such as Cursor give their "installation appears to be corrupt"
  // warning no Don't Show Again, so the stored checksum of the patched HTML is
  // kept in step with it instead (see checksums.js).
  const stored = ({ productPath, htmlKey }) => JSON.parse(read(productPath)).checksums[htmlKey];

  it('matches the patched HTML after Enable', async () => {
    const install = makeInstall();
    const originalProduct = read(install.productPath);
    activate();

    await run('extension.installVibrancy');

    expect(stored(install)).toBe(checksumOf(fs.readFileSync(install.htmlPath)));
    expect(stored(install)).not.toBe(JSON.parse(originalProduct).checksums[install.htmlKey]);
    // The one value changed; everything else is left as it was.
    expect(read(install.productPath).replace(stored(install), JSON.parse(originalProduct).checksums[install.htmlKey]))
      .toBe(originalProduct);
  });

  it('still matches after Reload', async () => {
    const install = makeInstall();
    activate();

    await run('extension.installVibrancy');
    await run('extension.updateVibrancy');

    expect(stored(install)).toBe(checksumOf(fs.readFileSync(install.htmlPath)));
  });

  it('is put back byte for byte by Disable', async () => {
    const install = makeInstall();
    const originalProduct = read(install.productPath);
    activate();

    await run('extension.installVibrancy');
    await run('extension.uninstallVibrancy');

    expect(read(install.productPath)).toBe(originalProduct);
  });

  it('is left alone when fixChecksums is off', async () => {
    const install = makeInstall();
    const originalProduct = read(install.productPath);
    activate({ settings: { 'vscode_vibrancy.fixChecksums': false } });

    await run('extension.installVibrancy');

    expect(read(install.productPath)).toBe(originalProduct);
  });

  it('goes back to the original when fixChecksums is turned off and Vibrancy reloads', async () => {
    const install = makeInstall();
    const originalProduct = read(install.productPath);
    activate();

    await run('extension.installVibrancy');
    vscode.__state.settings['vscode_vibrancy.fixChecksums'] = false;
    await run('extension.updateVibrancy');

    expect(read(install.productPath)).toBe(originalProduct);
  });

  it('keeps reporting a file something else has changed', async () => {
    const install = makeInstall();
    fs.writeFileSync(install.htmlPath, read(install.htmlPath).replace('</head>', '<script src="other.js"></script></head>'));
    const originalProduct = read(install.productPath);
    activate();

    await run('extension.installVibrancy');

    expect(read(install.htmlPath)).not.toBe(read(path.join(FIXTURES, 'workbench.html')));
    expect(read(install.productPath)).toBe(originalProduct);
  });

  // Another patcher-style extension (Custom CSS and JS Loader, say) editing the
  // same file, and Fix VSCode Checksums Next, which rehashes every listed file
  // and keeps the original product.json to restore (product.json.orig.<version>).
  const OTHER = '<script src="other-patcher.js"></script>';
  const otherPatch = ({ htmlPath }) => fs.writeFileSync(htmlPath, read(htmlPath).replace('</head>', `${OTHER}</head>`));
  const otherUnpatch = ({ htmlPath }) => fs.writeFileSync(htmlPath, read(htmlPath).replace(OTHER, ''));
  const fixerApply = ({ productPath }) => {
    const product = JSON.parse(read(productPath));
    for (const key of Object.keys(product.checksums)) {
      const file = path.join(appDir, ...key.split('/'));
      if (fs.existsSync(file)) product.checksums[key] = checksumOf(fs.readFileSync(file));
    }
    if (!fs.existsSync(`${productPath}.orig`)) fs.copyFileSync(productPath, `${productPath}.orig`);
    fs.writeFileSync(productPath, JSON.stringify(product, null, '\t'));
  };
  const fixerRestore = ({ productPath }) => fs.copyFileSync(`${productPath}.orig`, productPath);
  const pure = (install) => stored(install) === checksumOf(fs.readFileSync(install.htmlPath));

  it('leaves no stale checksum when another patcher changes the file after Enable', async () => {
    const install = makeInstall();
    const originalProduct = read(install.productPath);
    activate();

    await run('extension.installVibrancy');
    otherPatch(install);
    await run('extension.uninstallVibrancy');

    // The other patch is still there, so the editor should still say so...
    expect(pure(install)).toBe(false);
    // ...and once it is removed too, the file is clean and so is the check.
    otherUnpatch(install);
    expect(read(install.htmlPath)).toBe(read(path.join(FIXTURES, 'workbench.html')));
    expect(read(install.productPath)).toBe(originalProduct);
  });

  it('gives up its checksum on Reload once another patcher has changed the file', async () => {
    const install = makeInstall();
    activate();

    await run('extension.installVibrancy');
    otherPatch(install);
    await run('extension.updateVibrancy');

    expect(pure(install)).toBe(false);
    expect(stored(install)).toBe(checksumOf(read(path.join(FIXTURES, 'workbench.html'))));
  });

  it('leaves the checksum fixer\'s value alone on Reload with fixChecksums off', async () => {
    const install = makeInstall();
    activate({ settings: { 'vscode_vibrancy.fixChecksums': false } });

    await run('extension.installVibrancy');
    fixerApply(install);
    await run('extension.updateVibrancy');

    expect(pure(install)).toBe(true);
  });

  it('takes its checksum back on Disable when another patcher put its own copy of the file back', async () => {
    const install = makeInstall();
    const original = read(install.htmlPath);
    const originalProduct = read(install.productPath);
    activate();

    await run('extension.installVibrancy');
    fs.writeFileSync(install.htmlPath, original);
    await run('extension.uninstallVibrancy');

    expect(read(install.productPath)).toBe(originalProduct);
  });

  it('works with the checksum fixer accepting another patcher\'s change', async () => {
    const install = makeInstall();
    otherPatch(install);
    activate();

    await run('extension.installVibrancy');
    // The other patch hasn't been accepted, so Vibrancy doesn't cover it.
    expect(pure(install)).toBe(false);

    fixerApply(install);
    expect(pure(install)).toBe(true);
    await run('extension.updateVibrancy');
    expect(pure(install)).toBe(true);

    await run('extension.uninstallVibrancy');
    expect(read(install.htmlPath)).not.toContain('VscodeVibrancy');
    expect(pure(install)).toBe(true);
  });

  it('recovers on Reload after the checksum fixer restores the original product.json', async () => {
    // A user of the fixer from before Vibrancy did this itself: the fixer's
    // copy of product.json holds the original checksum.
    const install = makeInstall();
    activate({ settings: { 'vscode_vibrancy.fixChecksums': false } });

    await run('extension.installVibrancy');
    fixerApply(install);
    vscode.__state.settings['vscode_vibrancy.fixChecksums'] = true;
    await run('extension.updateVibrancy');
    expect(pure(install)).toBe(true);

    fixerRestore(install);
    expect(pure(install)).toBe(false);

    await run('extension.updateVibrancy');
    expect(pure(install)).toBe(true);
  });

  it('records what it stored, so the uninstall hook can take it back', async () => {
    const install = makeInstall();
    const original = JSON.parse(read(install.productPath)).checksums[install.htmlKey];
    activate();

    await run('extension.installVibrancy');

    const config = JSON.parse(read(path.join(getConfigDir('vscode-vibrancy-continued'), 'config.json')));
    expect(config.checksum).toEqual({ key: install.htmlKey, written: stored(install), previous: original });
  });

  it('does not stand in the way of an install without product.json', async () => {
    const install = makeInstall();
    fs.rmSync(install.productPath);
    activate();

    await run('extension.installVibrancy');

    expect(read(install.jsPath)).toContain('VSCODE-VIBRANCY-START');
    expect(vscode.__state.messages.some((m) => m.kind === 'error')).toBe(false);
  });
});

describe('another editor on the same machine', () => {
  // Every VSCode-based editor shares one config directory. Disable here used to
  // delete the one record there, including when it described another editor,
  // whose uninstall hook was then left with nothing to unpatch it with.
  const { writeRecord, readRecord } = require('../../extension/install-records');
  const configDir = () => getConfigDir('vscode-vibrancy-continued');
  const OTHER = { extensionsDir: '/elsewhere/.vscode-insiders/extensions', jsPath: '/elsewhere/insiders/out/main.js' };

  it('keeps its record when this one disables', async () => {
    makeInstall();
    activate();
    await run('extension.installVibrancy');
    writeRecord(configDir(), { ...OTHER, tag: 'other' });

    await run('extension.uninstallVibrancy');

    expect(readRecord(configDir(), OTHER).tag).toBe('other');
    // config.json described the other editor, so it stays for its older hook.
    expect(JSON.parse(read(path.join(configDir(), 'config.json'))).tag).toBe('other');
  });

  it('is handed config.json when this editor\'s copy is removed', async () => {
    writeRecord(configDir(), { ...OTHER, tag: 'other' });
    makeInstall();
    activate();
    await run('extension.installVibrancy'); // config.json now describes this editor

    await run('extension.uninstallVibrancy');

    expect(JSON.parse(read(path.join(configDir(), 'config.json'))).tag).toBe('other');
  });
});

describe('Reload', () => {
  it('re-patches in place and keeps the colours applied', async () => {
    const { jsPath } = makeInstall();
    activate();

    await run('extension.installVibrancy');
    await run('extension.updateVibrancy');

    expect(read(jsPath)).toContain('VSCODE-VIBRANCY-START');
    // Update() re-installs rather than disabling, so nothing should have been
    // reverted along the way.
    expect(colours()['editor.background']).toBeTruthy();
    // And exactly one set of markers — not one per update.
    expect(read(jsPath).match(/VSCODE-VIBRANCY-START/g)).toHaveLength(1);
    expect(fs.readdirSync(path.join(appDir, 'vscode-vibrancy-runtime-v6'))).toContain('index.cjs');
  });
});

describe('a patch that could stop the editor starting', () => {
  // Issue #201: the window-options patch turned Trae's main.js into a syntax
  // error, Trae crashed at launch, and Disable, Uninstall and the uninstall hook
  // all run inside the editor, so none of them could undo it.
  const backup = (p) => p + '.vibrancy-orig';
  const errors = () => vscode.__state.messages.filter((m) => m.kind === 'error').map((m) => m.message);

  it('keeps a pristine copy of each patched file', async () => {
    const { jsPath, implPath } = makeInstall({ mainImpl: true });
    const originalJs = read(jsPath);
    const originalImpl = read(implPath);
    activate();

    await run('extension.installVibrancy');

    expect(read(backup(jsPath))).toBe(originalJs);
    expect(read(backup(implPath))).toBe(originalImpl);
  });

  it('keeps the original through Reload, which unpatches before it re-patches', async () => {
    const { jsPath } = makeInstall();
    const originalJs = read(jsPath);
    activate();

    await run('extension.installVibrancy');
    await run('extension.updateVibrancy');

    expect(read(backup(jsPath))).toBe(originalJs);
  });

  it('removes the copies on Disable', async () => {
    const { jsPath, implPath } = makeInstall({ mainImpl: true });
    activate();

    await run('extension.installVibrancy');
    await run('extension.uninstallVibrancy');

    expect(fs.existsSync(backup(jsPath))).toBe(false);
    expect(fs.existsSync(backup(implPath))).toBe(false);
  });

  it('refuses a patch the editor could not load, before touching anything', async () => {
    const { jsPath } = makeInstall();
    // The anchor outside any options object, so the injected options can't parse.
    fs.writeFileSync(jsPath, "'use strict';\nconst experimentalDarkMode = true;\nexport default experimentalDarkMode;\n");
    const original = read(jsPath);
    activate();

    await run('extension.installVibrancy');

    expect(read(jsPath)).toBe(original);
    expect(fs.existsSync(backup(jsPath))).toBe(false);
    expect(fs.existsSync(path.join(appDir, 'vscode-vibrancy-runtime-v6'))).toBe(false);
    expect(errors().some((m) => m.includes('would no longer load'))).toBe(true);
    expect(colours()?.['editor.background']).toBeUndefined();
  });

  it('refuses it on Reload too, before Reload unpatches anything', async () => {
    // Reload unpatches and then re-patches. Without elevation the unpatch lands
    // on disk at once, so checking only at re-patch time left a refused Reload
    // with the editor unpatched, under colours that assume it isn't.
    const { jsPath } = makeInstall();
    activate();
    await run('extension.installVibrancy');
    fs.appendFileSync(jsPath, '\nconst experimentalDarkMode = 1;\n');
    const installed = read(jsPath);

    await run('extension.updateVibrancy');

    expect(read(jsPath)).toBe(installed);
    expect(errors().some((m) => m.includes('would no longer load'))).toBe(true);
  });
});

describe('an editor that would not start', () => {
  // A file the main process or the workbench loads that doesn't parse stops the
  // editor before any extension runs, so nothing inside it can undo the damage.
  // Other patcher-style extensions edit the same files, so Vibrancy checks them
  // all, whoever changed them.
  const errors = () => vscode.__state.messages.filter((m) => m.kind === 'error').map((m) => m.message);
  const startedMessage = (key, file) => localize(key).replace(/%1/g, 'Visual Studio Code').replace('%2', file);
  const workbenchBundle = () => path.join(appDir, 'vs', 'workbench', 'workbench.desktop.main.js');
  const backup = (p) => p + '.vibrancy-orig';

  it('keeps a copy of product.json for the restore scripts, through Reload, until Disable', async () => {
    const { productPath } = makeInstall();
    const originalProduct = read(productPath);
    activate();

    await run('extension.installVibrancy');
    expect(read(backup(productPath))).toBe(originalProduct);
    await run('extension.updateVibrancy');
    expect(read(backup(productPath))).toBe(originalProduct);
    await run('extension.uninstallVibrancy');
    expect(fs.existsSync(backup(productPath))).toBe(false);
  });

  it('refuses to patch a main.js another patcher already broke, and says so', async () => {
    const { jsPath, htmlPath } = makeInstall();
    fs.appendFileSync(jsPath, '\nconst broken = {;\n');
    const brokenJs = read(jsPath);
    const originalHtml = read(htmlPath);
    activate();

    await run('extension.installVibrancy');

    expect(read(jsPath)).toBe(brokenJs);
    expect(read(htmlPath)).toBe(originalHtml);
    const expected = localize('messages.brokenBeforePatch').replace('%1', 'main.js').split('%2')[0];
    expect(errors().some((m) => m.includes(expected))).toBe(true);
    expect(errors().some((m) => m.includes(localize('messages.patchWontLoad').split('%1')[0]))).toBe(false);
  });

  it('refuses to patch when product.json is already broken', async () => {
    const { jsPath, productPath } = makeInstall();
    const originalJs = read(jsPath);
    fs.writeFileSync(productPath, '{ "checksums": {');
    activate();

    await run('extension.installVibrancy');

    expect(read(jsPath)).toBe(originalJs);
    const expected = localize('messages.brokenBeforePatch').replace('%1', 'product.json').split('%2')[0];
    expect(errors().some((m) => m.includes(expected))).toBe(true);
  });

  it('warns instead of offering a restart when another file would stop the editor', async () => {
    makeInstall();
    fs.mkdirSync(path.dirname(workbenchBundle()), { recursive: true });
    fs.writeFileSync(workbenchBundle(), 'export const x = {;\n');
    activate();

    await run('extension.installVibrancy');

    await vi.waitFor(() => expect(errors().length).toBeGreaterThan(0));
    expect(errors()[0]).toContain(startedMessage('messages.editorWontStartOther', 'workbench.desktop.main.js').split('%3')[0]);
    expect(vscode.__state.messages.some((m) => m.message === localize('messages.enabled'))).toBe(false);
  });

  it('refuses a Reload on a main.js damaged since it was patched', async () => {
    const { jsPath } = makeInstall();
    activate();
    await run('extension.installVibrancy');
    vscode.__state.messages.length = 0;

    fs.writeFileSync(jsPath, read(jsPath).slice(0, 200));
    const damaged = read(jsPath);
    await run('extension.updateVibrancy');

    expect(read(jsPath)).toBe(damaged);
    expect(errors().some((m) => m.includes(localize('messages.brokenBeforePatch').replace('%1', 'main.js').split('%2')[0]))).toBe(true);
  });

  it('points at the restore script when Vibrancy kept the original of the broken file', async () => {
    const { productPath } = makeInstall();
    let clickRestart;
    activate({ responses: [new Promise((resolve) => { clickRestart = resolve; })] });

    await run('extension.installVibrancy');
    await vi.waitFor(() => expect(vscode.__state.messages.some((m) => m.message === localize('messages.enabled'))).toBe(true));
    fs.writeFileSync(productPath, read(productPath).slice(0, 40));
    clickRestart({ title: localize('messages.restartIde') });

    await vi.waitFor(() => expect(errors().length).toBe(1));
    expect(errors()[0]).toContain(startedMessage('messages.editorWontStartRestorable', 'product.json').split('%3')[0]);
  });

  it('checks again when Restart is clicked, and leaves the editor running', async () => {
    makeInstall();
    let clickRestart;
    activate({ responses: [new Promise((resolve) => { clickRestart = resolve; })] });

    await run('extension.installVibrancy');
    await vi.waitFor(() => expect(vscode.__state.messages.some((m) => m.message === localize('messages.enabled'))).toBe(true));
    expect(errors()).toEqual([]);

    // Another extension breaks the workbench while the prompt is open.
    fs.mkdirSync(path.dirname(workbenchBundle()), { recursive: true });
    fs.writeFileSync(workbenchBundle(), 'export const x = {;\n');
    clickRestart({ title: localize('messages.restartIde') });

    await vi.waitFor(() => expect(errors().length).toBe(1));
    const warning = vscode.__state.messages.find((m) => m.kind === 'error');
    expect(warning.message).toContain('workbench.desktop.main.js');
    expect(warning.options.map((o) => o && o.title)).toContain(localize('messages.restartAnyway'));
  });
});

describe('an editor Vibrancy has not been tested with', () => {
  // One window builder, with the anchor in the options object beside
  // webPreferences: how VSCode and forks that kept its layout (Kiro) look.
  const UNAMBIGUOUS = "'use strict';\nconst { BrowserWindow } = require('electron');\n"
    + 'export function createWindow() {\n'
    + '  return new BrowserWindow({webPreferences:{sandbox:true},experimentalDarkMode:true});\n'
    + '}\n';

  it('gets the window patch with a warning when the anchor is unambiguous', async () => {
    const { jsPath } = makeInstall();
    fs.writeFileSync(jsPath, UNAMBIGUOUS);
    activate({ appName: 'Some Fork' });

    await run('extension.installVibrancy');

    expect(read(jsPath)).toMatch(/frame:false,transparent:(?:true|false)/);
    expect(vscode.__state.messages.some((m) => m.kind === 'warn' && m.message.includes('Some Fork'))).toBe(true);
  });

  it('is undone byte for byte by Disable', async () => {
    const { jsPath } = makeInstall();
    fs.writeFileSync(jsPath, UNAMBIGUOUS);
    activate({ appName: 'Some Fork' });

    await run('extension.installVibrancy');
    await run('extension.uninstallVibrancy');

    expect(read(jsPath)).toBe(UNAMBIGUOUS);
  });

  it('is refused untouched when the anchor is ambiguous', async () => {
    // The fixture's anchor has no webPreferences beside it.
    const { jsPath } = makeInstall();
    const original = read(jsPath);
    activate({ appName: 'Some Fork' });

    await run('extension.installVibrancy');

    expect(read(jsPath)).toBe(original);
    expect(vscode.__state.messages.some((m) => m.kind === 'error' && m.message.includes('not supported'))).toBe(true);
  });
});

// --- the recorded settings.json path ---
//
// Up to 1.1.92 the uninstall hook was always pointed at the *default* profile's
// settings.json, whatever profile installed Vibrancy. The fix landed in the
// install path, so it only takes hold when config.json is rewritten — and a
// patch release never triggers that. activate() therefore heals it in place.
//
// Correcting it wrongly is the same bug pointed somewhere new, so these cover
// the refusals as carefully as the correction.
describe('healing a stale settings.json path', () => {
  const EXT_ID = 'illixion.vscode-vibrancy-continued';

  /** The User directory index.js derives its profile registry from. */
  const userDir = () => path.dirname(extension._test.getEditorSettingsPath('Visual Studio Code'));

  /** Register a non-default profile and return where its files live. */
  function addProfile({ location = 'abc', name = 'Work' } = {}) {
    const dir = userDir();
    fs.mkdirSync(path.join(dir, 'globalStorage'), { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'globalStorage', 'storage.json'),
      JSON.stringify({ userDataProfiles: [{ location, name }] }),
    );
    const profileDir = path.join(dir, 'profiles', location);
    fs.mkdirSync(path.join(profileDir, 'globalStorage'), { recursive: true });
    return {
      settingsPath: path.join(profileDir, 'settings.json'),
      globalStoragePath: path.join(profileDir, 'globalStorage', EXT_ID),
      defaultSettingsPath: path.join(dir, 'settings.json'),
    };
  }

  const configPath = () => path.join(getConfigDir('vscode-vibrancy-continued'), 'config.json');

  /** The main.js makeInstall() lays down, which a pre-1.1.94 config.json names. */
  const installedJsPath = () => path.join(tmpRoot, 'resources', 'app', 'out', 'main.js');

  /** A config.json as an older version wrote it: no per-install record. */
  function writeConfig(contents) {
    fs.mkdirSync(path.dirname(configPath()), { recursive: true });
    fs.writeFileSync(configPath(), JSON.stringify({ jsPath: installedJsPath(), ...contents }, null, 2));
  }

  const readConfig = () => JSON.parse(read(configPath()));

  /** activate() does not await the heal, so give it a moment to land. */
  async function activateAndSettle(globalStoragePath) {
    makeInstall();
    vscode.__reset({ settings: { 'workbench.colorTheme': 'Default Dark+' },
      globalState: { lastVersion: require('../../package.json').version } });
    extension.activate({
      subscriptions: [],
      globalStorageUri: { fsPath: globalStoragePath },
      globalState: {
        get: (k) => vscode.__state.globalState.get(k),
        update: async (k, v) => { vscode.__state.globalState.set(k, v); },
      },
      extension: { packageJSON: require('../../package.json') },
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  it('corrects it when this profile is holding the colours', async () => {
    const profile = addProfile();
    // What 1.1.92 wrote: the default profile's path, and no owner recorded.
    writeConfig({ settingsJsonPath: profile.defaultSettingsPath, previousCustomizations: { saved: true } });
    // The evidence: Vibrancy's translucent colours really are in this profile.
    fs.writeFileSync(profile.settingsPath, JSON.stringify({
      'workbench.colorCustomizations': { 'editor.background': '#1e1e1ecc' },
    }));

    await activateAndSettle(profile.globalStoragePath);

    expect(readConfig().settingsJsonPath).toBe(profile.settingsPath);
  });

  it('keeps the backup the hook needs while correcting the path', async () => {
    // The rewrite has to patch one field. Losing previousCustomizations would
    // leave the hook with a correct path and nothing to restore into it.
    const profile = addProfile();
    const backup = { saved: true, vibrancyBackgrounds: { 'editor.background': null } };
    writeConfig({
      settingsJsonPath: profile.defaultSettingsPath,
      previousCustomizations: backup,
    });
    fs.writeFileSync(profile.settingsPath, JSON.stringify({
      'workbench.colorCustomizations': { 'editor.background': '#1e1e1ecc' },
    }));

    await activateAndSettle(profile.globalStoragePath);

    expect(readConfig()).toMatchObject({
      settingsJsonPath: profile.settingsPath,
      jsPath: installedJsPath(),
      previousCustomizations: backup,
    });
  });

  it('leaves it alone when this profile holds no vibrancy colours', async () => {
    // Without a recorded owner there is nothing to say this profile installed
    // Vibrancy, so a correction here would just move the bug.
    const profile = addProfile();
    writeConfig({ settingsJsonPath: profile.defaultSettingsPath });
    fs.writeFileSync(profile.settingsPath, JSON.stringify({
      'workbench.colorCustomizations': { 'editor.foreground': '#ffffff' },
    }));

    await activateAndSettle(profile.globalStoragePath);

    expect(readConfig().settingsJsonPath).toBe(profile.defaultSettingsPath);
  });

  it('leaves another profile\'s record alone', async () => {
    // A recorded owner means the path was recorded correctly at the same time,
    // so a mismatch just means we are looking from somewhere else.
    const profile = addProfile();
    writeConfig({
      settingsJsonPath: profile.defaultSettingsPath,
      ownerProfileKey: 'someoneelse',
    });
    fs.writeFileSync(profile.settingsPath, JSON.stringify({
      'workbench.colorCustomizations': { 'editor.background': '#1e1e1ecc' },
    }));

    await activateAndSettle(profile.globalStoragePath);

    expect(readConfig().settingsJsonPath).toBe(profile.defaultSettingsPath);
  });

  it('corrects it for the recorded owner without needing the colours as evidence', async () => {
    const profile = addProfile();
    const { deriveProfileIdentity } = require('../../extension/profile-ownership');
    writeConfig({
      settingsJsonPath: profile.defaultSettingsPath,
      ownerProfileKey: deriveProfileIdentity(profile.globalStoragePath).key,
    });

    await activateAndSettle(profile.globalStoragePath);

    expect(readConfig().settingsJsonPath).toBe(profile.settingsPath);
  });

  it('rewrites nothing when the record is already right', async () => {
    const profile = addProfile();
    writeConfig({ settingsJsonPath: profile.settingsPath, previousCustomizations: { saved: true } });
    const before = read(configPath());

    await activateAndSettle(profile.globalStoragePath);

    expect(read(configPath())).toBe(before);
  });

  it('does not create a config for an install that is not there', async () => {
    const profile = addProfile();

    await activateAndSettle(profile.globalStoragePath);

    expect(fs.existsSync(configPath())).toBe(false);
  });
});

function changeSetting(key, value) {
  vscode.__state.settings[key] = value;
  for (const listener of vscode.__state.configListeners) {
    listener({ affectsConfiguration: (section) => key === section || key.startsWith(`${section}.`) });
  }
}
const reloadPrompts = () => vscode.__state.messages.filter(m => m.message === localize('messages.configupdate'));

describe('background override changes', () => {
  it('only asks to reload when the effective RGB changes', () => {
    makeInstall();
    const key = 'vscode_vibrancy.backgroundOverride';
    activate({ settings: { [key]: null } });

    changeSetting(key, { invalid: true });
    changeSetting(key, 123456);
    expect(reloadPrompts()).toHaveLength(0);

    changeSetting(key, ' #ABc0 ');
    expect(reloadPrompts()).toHaveLength(1);

    changeSetting(key, '#aabbccFF');
    changeSetting(key, 'aabbcc');
    expect(reloadPrompts()).toHaveLength(1);

    changeSetting(key, '');
    expect(reloadPrompts()).toHaveLength(2);
  });
});

describe('the translation draft setting', () => {
  const localize = require('../../extension/i18n');
  afterEach(() => localize.setOverride(null));

  it('does not ask to reload Vibrancy when it changes', () => {
    makeInstall();
    activate();
    changeSetting('vscode_vibrancy.useTranslationDraft', true);
    expect(reloadPrompts()).toEqual([]);
  });

  it('still asks when a setting that changes the patch does', () => {
    makeInstall();
    activate();
    changeSetting('vscode_vibrancy.opacity', 0.5);
    expect(reloadPrompts()).toHaveLength(1);
  });

  it('makes Vibrancy\'s own messages use the draft while it is on', () => {
    makeInstall();
    const context = activate();
    const drafts = path.join(context.globalStorageUri.fsPath, 'translations');
    fs.mkdirSync(drafts, { recursive: true });
    fs.writeFileSync(path.join(drafts, 'package.nls.xx.json'), JSON.stringify({ 'messages.configupdate': 'Brouillon : recharger ?' }));
    vscode.__state.globalState.set('translation.locale', 'xx');

    changeSetting('vscode_vibrancy.useTranslationDraft', true);
    changeSetting('vscode_vibrancy.opacity', 0.5);
    expect(vscode.__state.messages.map(m => m.message)).toContain('Brouillon : recharger ?');

    changeSetting('vscode_vibrancy.useTranslationDraft', false);
    expect(localize('messages.configupdate')).toBe(require('../../package.nls.json')['messages.configupdate']);
  });
});
