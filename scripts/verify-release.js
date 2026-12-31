#!/usr/bin/env node
/**
 * Check a published release against its source: rebuild it and compare.
 *
 *   node scripts/verify-release.js v1.6.4 [--pre-release] [--repo owner/name]
 *
 * 1. downloads the release's .vsix and checks its build attestation with
 *    `gh attestation verify` (proves GitHub Actions built it from this repo);
 * 2. clones the tag, installs from the lockfile with lifecycle scripts off,
 *    packages it with the pinned vsce and repacks it with fixed timestamps;
 * 3. compares the rebuilt .vsix with the released one.
 *
 * The Windows modules (native/prebuilt/*.node) need MSVC, so they are not
 * rebuilt here: they are taken from the released package and each one's
 * attestation is verified instead. Everything else must match byte for byte.
 * Needs: git, node, npm, gh (logged in).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { readEntries, repack, sums } = require('./vsix-tool.js');

const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { stdio: 'inherit', ...opts });
const out = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { encoding: 'utf8', ...opts }).trim();

async function main(argv) {
  const tag = argv.find((a) => /^v\d+\.\d+\.\d+$/.test(a));
  if (!tag) {
    console.error('usage: verify-release.js vX.Y.Z [--pre-release] [--repo owner/name]');
    return 2;
  }
  const ri = argv.indexOf('--repo');
  const repo = ri === -1 ? 'illixion/vscode-vibrancy-continued' : argv[ri + 1];
  const preRelease = argv.includes('--pre-release');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'verify-release-'));
  console.log(`Working in ${work}`);

  console.log('\n[1/4] Downloading the release package');
  run('gh', ['release', 'download', tag, '--repo', repo, '--dir', work, '--pattern', '*.vsix']);
  const released = fs.readdirSync(work).find((f) => f.endsWith('.vsix'));
  if (!released) throw new Error('release has no .vsix asset');
  const releasedPath = path.join(work, released);

  console.log('\n[2/4] Verifying the package attestation');
  run('gh', ['attestation', 'verify', releasedPath, '--repo', repo]);

  console.log('\n[3/4] Rebuilding from the tag');
  const src = path.join(work, 'src');
  run('git', ['clone', '--quiet', '--depth', '1', '--branch', tag, `https://github.com/${repo}.git`, src]);
  const epoch = out('git', ['log', '-1', '--format=%ct'], { cwd: src });
  run('npm', ['ci', '--ignore-scripts'], { cwd: src });

  const prebuilt = path.join(src, 'native', 'prebuilt');
  fs.mkdirSync(prebuilt, { recursive: true });
  const natives = [];
  for (const e of await readEntries(releasedPath)) {
    if (/^extension\/native\/prebuilt\/.+\.node$/.test(e.name)) {
      const dest = path.join(prebuilt, path.basename(e.name));
      fs.writeFileSync(dest, e.data);
      natives.push(dest);
    }
  }
  for (const n of natives) {
    console.log(`  attestation for ${path.basename(n)}`);
    run('gh', ['attestation', 'verify', n, '--repo', repo]);
  }

  const raw = path.join(work, 'rebuilt-raw.vsix');
  const rebuilt = path.join(work, 'rebuilt.vsix');
  run('npx', ['--no-install', 'vsce', 'package', ...(preRelease ? ['--pre-release'] : []), '--out', raw], { cwd: src });
  process.env.SOURCE_DATE_EPOCH = epoch;
  await repack(raw, rebuilt);

  console.log('\n[4/4] Comparing');
  const a = (await sums(releasedPath)).join('\n');
  const b = (await sums(rebuilt)).join('\n');
  const same = out('shasum', ['-a', '256', releasedPath]).split(' ')[0] === out('shasum', ['-a', '256', rebuilt]).split(' ')[0];
  if (a === b) {
    console.log(same ? 'REPRODUCED: the rebuilt package is byte-for-byte identical.'
                     : 'REPRODUCED: every file inside is identical (the zip bytes differ).');
    return 0;
  }
  const left = new Map(a.split('\n').map((l) => [l.slice(66), l.slice(0, 64)]));
  const right = new Map(b.split('\n').map((l) => [l.slice(66), l.slice(0, 64)]));
  for (const name of new Set([...left.keys(), ...right.keys()])) {
    if (left.get(name) !== right.get(name)) console.error(`  MISMATCH ${name}`);
  }
  console.error('NOT REPRODUCED: the released package differs from a rebuild of its tag.');
  return 1;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (e) => {
    console.error(e.message);
    process.exit(2);
  },
);
