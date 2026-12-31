const fs = require('fs');
const os = require('os');
const path = require('path');
const { diffLockfiles, checkPackument } = require('../../scripts/audit-lockfile.js');
const { repack, sums, compare } = require('../../scripts/vsix-tool.js');
const yazl = require('yazl');
const yauzl = require('yauzl');

const REG = 'https://registry.npmjs.org';
const pkg = (name, version, extra = {}) => ({
  version,
  resolved: `${REG}/${name}/-/${name}-${version}.tgz`,
  integrity: `sha512-${name}${version}`,
  ...extra,
});
const lock = (packages) => ({ lockfileVersion: 2, packages: { '': { name: 'root' }, ...packages } });

describe('diffLockfiles', () => {
  const base = lock({ 'node_modules/a': pkg('a', '1.0.0'), 'node_modules/b': pkg('b', '2.0.0') });

  it('reports nothing for an identical lockfile', () => {
    const r = diffLockfiles(base, base);
    expect(r.errors).toEqual([]);
    expect(r.notices).toEqual([]);
  });

  it('lists added, updated and removed packages as notices', () => {
    const head = lock({ 'node_modules/a': pkg('a', '1.1.0'), 'node_modules/c': pkg('c', '3.0.0') });
    const r = diffLockfiles(base, head);
    expect(r.errors).toEqual([]);
    expect(r.notices).toEqual(expect.arrayContaining([
      'updated a 1.0.0 -> 1.1.0', 'added c@3.0.0', 'removed b@2.0.0',
    ]));
    expect(r.changed.map((c) => c.name).sort()).toEqual(['a', 'c']);
  });

  it('flags a tarball replaced under the same version', () => {
    const head = lock({
      'node_modules/a': pkg('a', '1.0.0', { integrity: 'sha512-other' }),
      'node_modules/b': pkg('b', '2.0.0'),
    });
    expect(diffLockfiles(base, head).errors).toEqual([expect.stringContaining('a@1.0.0: integrity changed')]);
  });

  it('flags an install script appearing on an existing or new package', () => {
    const head = lock({
      'node_modules/a': pkg('a', '1.0.1', { hasInstallScript: true }),
      'node_modules/b': pkg('b', '2.0.0'),
      'node_modules/n': pkg('n', '1.0.0', { hasInstallScript: true }),
    });
    const errors = diffLockfiles(base, head).errors.join('\n');
    expect(errors).toContain('a@1.0.1: gained an install script');
    expect(errors).toContain('n@1.0.0: new package with an install script');
  });

  it('flags packages from outside the registry or without integrity', () => {
    const head = lock({
      'node_modules/a': pkg('a', '1.0.0', { resolved: 'git+https://example.com/a.git' }),
      'node_modules/b': { version: '2.0.0', resolved: `${REG}/b/-/b-2.0.0.tgz` },
    });
    const errors = diffLockfiles(base, head).errors.join('\n');
    expect(errors).toContain('resolved from outside the npm registry');
    expect(errors).toContain('b@2.0.0: no integrity hash');
  });

  it('keeps nested copies of the same package apart', () => {
    const b2 = lock({ 'node_modules/x/node_modules/a': pkg('a', '1.0.0') });
    const h2 = lock({ 'node_modules/x/node_modules/a': pkg('a', '1.0.0', { integrity: 'sha512-z' }) });
    expect(diffLockfiles(b2, h2).errors).toHaveLength(1);
  });
});

describe('checkPackument', () => {
  const now = Date.parse('2026-11-29T00:00:00Z');
  const doc = (over = {}) => ({
    time: { '1.0.0': '2026-01-01T00:00:00Z', '1.1.0': '2026-11-28T00:00:00Z', '1.0.5': '2026-10-01T00:00:00Z' },
    versions: {
      '1.0.0': { maintainers: [{ name: 'alice' }] },
      '1.0.5': { maintainers: [{ name: 'alice' }] },
      '1.1.0': { maintainers: [{ name: 'alice' }] },
    },
    ...over,
  });

  it('accepts an old version with the same publishers', () => {
    expect(checkPackument(doc(), { name: 'p', version: '1.0.5', previous: '1.0.0' }, { now, minAgeDays: 7 })).toEqual([]);
  });

  it('rejects a version younger than the minimum age', () => {
    const e = checkPackument(doc(), { name: 'p', version: '1.1.0', previous: '1.0.0' }, { now, minAgeDays: 7 });
    expect(e[0]).toContain('under the 7-day minimum');
  });

  it('rejects a changed publisher list and deprecated versions', () => {
    const d = doc();
    d.versions['1.0.5'] = { maintainers: [{ name: 'mallory' }], deprecated: 'oops' };
    const e = checkPackument(d, { name: 'p', version: '1.0.5', previous: '1.0.0' }, { now, minAgeDays: 7 }).join('\n');
    expect(e).toContain('publisher list changed');
    expect(e).toContain('deprecated');
  });

  it('rejects a version missing from the publish history', () => {
    expect(checkPackument(doc(), { name: 'p', version: '9.9.9' }, { now, minAgeDays: 7 })[0]).toContain('not found');
  });
});

describe('vsix repack', () => {
  let dir;
  beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsix-test-')); });
  afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });

  const makeZip = (file, order, mtime) =>
    new Promise((resolve) => {
      const z = new yazl.ZipFile();
      for (const n of order) z.addBuffer(Buffer.from(`content of ${n}`), n, { mtime });
      z.outputStream.pipe(fs.createWriteStream(file)).on('close', resolve);
      z.end();
    });

  it('gives the same bytes whatever the order and timestamps of the input', async () => {
    const a = path.join(dir, 'a.vsix');
    const b = path.join(dir, 'b.vsix');
    await makeZip(a, ['extension/z.js', 'extension.vsixmanifest', 'extension/a.js', '[Content_Types].xml'], new Date('2024-03-04T05:06:07Z'));
    await makeZip(b, ['extension/a.js', '[Content_Types].xml', 'extension/z.js', 'extension.vsixmanifest'], new Date('2026-11-29T10:00:00Z'));
    expect(fs.readFileSync(a).equals(fs.readFileSync(b))).toBe(false);
    await repack(a, path.join(dir, 'a2.vsix'));
    await repack(b, path.join(dir, 'b2.vsix'));
    expect(fs.readFileSync(path.join(dir, 'a2.vsix')).equals(fs.readFileSync(path.join(dir, 'b2.vsix')))).toBe(true);
    expect((await sums(path.join(dir, 'a2.vsix'))).length).toBe(4);
  });

  it('does not add ZIP extra fields that Open VSX rejects', async () => {
    const input = path.join(dir, 'extra-input.vsix');
    const output = path.join(dir, 'extra-output.vsix');
    await makeZip(input, ['extension/a.js'], new Date('2026-11-29T10:00:00Z'));
    await repack(input, output);

    await new Promise((resolve, reject) => {
      yauzl.open(output, { lazyEntries: true }, (err, zip) => {
        if (err) return reject(err);
        zip.on('error', reject);
        zip.on('entry', (entry) => {
          expect((entry.extra || Buffer.alloc(0)).length).toBe(0);
          zip.readEntry();
        });
        zip.on('end', resolve);
        zip.readEntry();
      });
    });
  });

  it('reports files that differ between two packages', async () => {
    const a = path.join(dir, 'c.vsix');
    const b = path.join(dir, 'd.vsix');
    await makeZip(a, ['x.js', 'y.node'], new Date(0));
    await new Promise((resolve) => {
      const z = new yazl.ZipFile();
      z.addBuffer(Buffer.from('content of x.js'), 'x.js');
      z.addBuffer(Buffer.from('tampered'), 'y.node');
      z.outputStream.pipe(fs.createWriteStream(b)).on('close', resolve);
      z.end();
    });
    expect(await compare(a, b)).toEqual(['differs: y.node']);
    expect(await compare(a, b, '\\.node$')).toEqual([]);
  });
});
