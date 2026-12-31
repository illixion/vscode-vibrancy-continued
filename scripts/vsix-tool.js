#!/usr/bin/env node
/**
 * Helpers that make the packaged .vsix checkable.
 *
 *   vsix-tool.js repack <in.vsix> <out.vsix>   same files, fixed timestamps and modes
 *   vsix-tool.js sums <file.vsix>              "<sha256>  <path>" per file inside, sorted
 *   vsix-tool.js compare <a.vsix> <b.vsix> [--ignore <regex>]
 *
 * `vsce package` writes each file's modification time into the zip, so two
 * builds of the same commit differ byte for byte although every file inside is
 * identical. `repack` rewrites the archive with one timestamp (SOURCE_DATE_EPOCH,
 * default 2020-01-01) so the .vsix itself hashes the same. Timestamps are
 * written in UTC so the machine's time zone does not leak in.
 */
process.env.TZ = 'UTC';
const fs = require('fs');
const crypto = require('crypto');
const yauzl = require('yauzl');
const yazl = require('yazl');

/** @returns {Promise<{name: string, data: Buffer}[]>} entries in archive order */
function readEntries(file) {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true, validateEntrySizes: true }, (err, zip) => {
      if (err) return reject(err);
      const out = [];
      zip.on('error', reject);
      zip.on('end', () => resolve(out));
      zip.on('entry', (entry) => {
        if (entry.fileName.endsWith('/')) return zip.readEntry();
        zip.openReadStream(entry, (e, stream) => {
          if (e) return reject(e);
          const chunks = [];
          stream.on('data', (c) => chunks.push(c));
          stream.on('error', reject);
          stream.on('end', () => {
            out.push({ name: entry.fileName, data: Buffer.concat(chunks) });
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

async function repack(input, output) {
  const epoch = Number(process.env.SOURCE_DATE_EPOCH || 1577836800);
  const mtime = new Date(epoch * 1000);
  const zip = new yazl.ZipFile();
  // vsce does not list files in a stable order, so sort them, keeping the two
  // package-level files first as vsce writes them.
  const first = ['[Content_Types].xml', 'extension.vsixmanifest'];
  const rank = (n) => (first.includes(n) ? first.indexOf(n) : first.length);
  const entries = (await readEntries(input)).sort((a, b) =>
    rank(a.name) - rank(b.name) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const { name, data } of entries) {
    zip.addBuffer(data, name, {
      mtime,
      mode: 0o100644,
      compress: true,
      // Open VSX rejects archives containing any ZIP extra fields.
      // DOS timestamps provide deterministic modtimes without yazl's
      // 0x5455 (Info-ZIP extended timestamp) extra field.
      forceDosTimestamp: true,
    });
  }
  await new Promise((resolve, reject) => {
    zip.outputStream.pipe(fs.createWriteStream(output)).on('close', resolve).on('error', reject);
    zip.end();
  });
}

async function sums(file) {
  const entries = await readEntries(file);
  return entries
    .map((e) => `${sha256(e.data)}  ${e.name}`)
    .sort((a, b) => (a.slice(66) < b.slice(66) ? -1 : 1));
}

async function compare(a, b, ignore) {
  const parse = (lines) => new Map(lines.map((l) => [l.slice(66), l.slice(0, 64)]));
  const left = parse(await sums(a));
  const right = parse(await sums(b));
  const skip = ignore ? new RegExp(ignore) : null;
  const diffs = [];
  for (const name of new Set([...left.keys(), ...right.keys()])) {
    if (skip && skip.test(name)) continue;
    if (!left.has(name)) diffs.push(`only in ${b}: ${name}`);
    else if (!right.has(name)) diffs.push(`only in ${a}: ${name}`);
    else if (left.get(name) !== right.get(name)) diffs.push(`differs: ${name}`);
  }
  return diffs;
}

module.exports = { readEntries, repack, sums, compare };

if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  (async () => {
    if (cmd === 'repack' && rest.length === 2) return repack(rest[0], rest[1]);
    if (cmd === 'sums' && rest.length === 1) return console.log((await sums(rest[0])).join('\n'));
    if (cmd === 'compare' && rest.length >= 2) {
      const i = rest.indexOf('--ignore');
      const diffs = await compare(rest[0], rest[1], i === -1 ? undefined : rest[i + 1]);
      diffs.forEach((d) => console.log(d));
      if (diffs.length) process.exitCode = 1;
      else console.log('identical');
      return;
    }
    console.error('usage: vsix-tool.js repack <in> <out> | sums <vsix> | compare <a> <b> [--ignore <regex>]');
    process.exitCode = 2;
  })().catch((e) => {
    console.error(e);
    process.exit(2);
  });
}
