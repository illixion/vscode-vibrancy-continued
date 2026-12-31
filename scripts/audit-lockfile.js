#!/usr/bin/env node
/**
 * Release gate: compare package-lock.json against the last release and flag
 * the changes a malicious or hijacked dependency usually shows up as.
 *
 * `npm audit` only knows vulnerabilities somebody has already reported. A
 * package that turns malicious today is clean there for days. This script looks
 * at what changed instead:
 *
 *   error   same name and version, different integrity hash (a republished tarball)
 *   error   a package that now has an install script it did not have before
 *   error   a package resolved from somewhere other than the npm registry
 *   error   no integrity hash recorded
 *   error   a new version published less than --min-age-days ago
 *   error   a new version whose publisher list differs from the version it replaces
 *   error   a new version that is deprecated
 *   notice  every package added, removed or changed (so a reviewer sees the list)
 *
 * Accepting a finding is a reviewed commit: add "name@version": "reason" to
 * scripts/audit-allowlist.json.
 *
 * Usage:
 *   node scripts/audit-lockfile.js [--base <git ref>] [--min-age-days 7] [--offline]
 * Without --base, the newest v* tag reachable from HEAD that does not point at
 * HEAD is used (the previous release).
 *
 * Exit status: 0 clean, 1 findings, 2 could not run.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const REGISTRY = 'https://registry.npmjs.org';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Flatten a lockfile (v2/v3 "packages") to a map of "node_modules/…" path to
 * the fields that matter. The root entry ("") is skipped.
 * @param {object} lock
 * @returns {Map<string, {name: string, version: string, resolved?: string, integrity?: string, installScript: boolean, dev: boolean, link: boolean}>}
 */
function readPackages(lock) {
  const out = new Map();
  for (const [key, p] of Object.entries(lock.packages || {})) {
    if (key === '') continue;
    const name = p.name || key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length);
    out.set(key, {
      name,
      version: p.version,
      resolved: p.resolved,
      integrity: p.integrity,
      installScript: !!p.hasInstallScript,
      dev: !!p.dev,
      link: !!p.link,
    });
  }
  return out;
}

/**
 * Compare two lockfiles without any network access.
 * @param {object} baseLock
 * @param {object} headLock
 * @returns {{errors: string[], notices: string[], changed: {name: string, version: string, previous?: string}[]}}
 */
function diffLockfiles(baseLock, headLock) {
  const base = readPackages(baseLock);
  const head = readPackages(headLock);
  const errors = [];
  const notices = [];
  const changed = [];

  for (const [key, p] of head) {
    if (p.link) continue;
    const id = `${p.name}@${p.version}`;
    const before = base.get(key);

    if (!p.integrity) errors.push(`${id}: no integrity hash in the lockfile (${key})`);
    if (p.resolved && !p.resolved.startsWith(`${REGISTRY}/`)) {
      errors.push(`${id}: resolved from outside the npm registry: ${p.resolved}`);
    }

    if (!before) {
      notices.push(`added ${id}${p.dev ? ' (dev)' : ''}${p.installScript ? ' [install script]' : ''}`);
      if (p.installScript) errors.push(`${id}: new package with an install script`);
      changed.push({ name: p.name, version: p.version });
      continue;
    }
    if (before.version === p.version) {
      if (before.integrity && p.integrity && before.integrity !== p.integrity) {
        errors.push(`${id}: integrity changed with the same version, the tarball was replaced`);
      }
      if (p.installScript && !before.installScript) {
        errors.push(`${id}: gained an install script`);
      }
      continue;
    }
    notices.push(`updated ${p.name} ${before.version} -> ${p.version}${p.dev ? ' (dev)' : ''}`);
    if (p.installScript && !before.installScript) {
      errors.push(`${id}: gained an install script (was ${before.version})`);
    }
    changed.push({ name: p.name, version: p.version, previous: before.version });
  }
  for (const [key, p] of base) {
    if (!head.has(key) && !p.link) notices.push(`removed ${p.name}@${p.version}`);
  }
  return { errors, notices, changed };
}

/**
 * Registry checks for one new or updated package. Pure over the packument so
 * it can be tested without a network.
 * @param {object} packument  https://registry.npmjs.org/<name>
 * @param {{name: string, version: string, previous?: string}} change
 * @param {{now: number, minAgeDays: number}} opts
 * @returns {string[]} errors
 */
function checkPackument(packument, change, { now, minAgeDays }) {
  const errors = [];
  const id = `${change.name}@${change.version}`;
  const published = packument.time && packument.time[change.version];
  if (!published) {
    errors.push(`${id}: not found in the registry's publish history`);
    return errors;
  }
  const ageDays = (now - Date.parse(published)) / DAY_MS;
  if (ageDays < minAgeDays) {
    errors.push(`${id}: published ${ageDays.toFixed(1)} days ago, under the ${minAgeDays}-day minimum`);
  }
  const version = packument.versions && packument.versions[change.version];
  if (version && version.deprecated) errors.push(`${id}: deprecated (${version.deprecated})`);
  if (change.previous && packument.versions && packument.versions[change.previous] && version) {
    const names = (v) => (v.maintainers || []).map((m) => m.name).sort().join(',');
    const a = names(packument.versions[change.previous]);
    const b = names(version);
    if (a && b && a !== b) {
      errors.push(`${id}: publisher list changed since ${change.previous} (${a} -> ${b})`);
    }
  }
  return errors;
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/** The newest release tag reachable from HEAD that is not HEAD itself. */
function previousReleaseTag() {
  const head = git(['rev-parse', 'HEAD']);
  const tags = git(['tag', '--merged', 'HEAD', '--list', 'v*', '--sort=-v:refname']).split('\n').filter(Boolean);
  for (const tag of tags) {
    if (git(['rev-list', '-n', '1', tag]) !== head) return tag;
  }
  return null;
}

async function main(argv) {
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i === -1 ? undefined : argv[i + 1];
  };
  const minAgeDays = Number(arg('--min-age-days') ?? 7);
  const offline = argv.includes('--offline');
  const root = path.resolve(__dirname, '..');

  const baseRef = arg('--base') || previousReleaseTag();
  if (!baseRef) {
    console.error('audit-lockfile: no previous release tag found; pass --base <ref>');
    return 2;
  }
  let baseLock;
  try {
    baseLock = JSON.parse(git(['show', `${baseRef}:package-lock.json`]));
  } catch (e) {
    console.error(`audit-lockfile: cannot read package-lock.json at ${baseRef}: ${e.message}`);
    return 2;
  }
  const headLock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  const allowFile = path.join(__dirname, 'audit-allowlist.json');
  const allow = fs.existsSync(allowFile) ? JSON.parse(fs.readFileSync(allowFile, 'utf8')) : {};

  const { errors, notices, changed } = diffLockfiles(baseLock, headLock);

  if (!offline) {
    const now = Date.now();
    const seen = new Set();
    for (const change of changed) {
      const id = `${change.name}@${change.version}`;
      if (seen.has(id)) continue;
      seen.add(id);
      try {
        const res = await fetch(`${REGISTRY}/${change.name.replace('/', '%2F')}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const full = await res.json();
        errors.push(...checkPackument(full, change, { now, minAgeDays }));
      } catch (e) {
        errors.push(`${id}: registry lookup failed (${e.message}); rerun, or use --offline to skip`);
      }
    }
  }

  const unaccepted = errors.filter((e) => {
    const id = e.slice(0, e.indexOf(':'));
    return !Object.prototype.hasOwnProperty.call(allow, id);
  });
  const accepted = errors.length - unaccepted.length;

  console.log(`Comparing package-lock.json with ${baseRef}`);
  for (const n of notices) console.log(`  ${n}`);
  if (accepted) console.log(`${accepted} finding(s) accepted in scripts/audit-allowlist.json`);
  if (unaccepted.length) {
    console.error(`\n${unaccepted.length} finding(s):`);
    for (const e of unaccepted) console.error(`  ERROR ${e}`);
    return 1;
  }
  console.log('No findings.');
  return 0;
}

module.exports = { readPackages, diffLockfiles, checkPackument };

if (require.main === module) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(e);
      process.exit(2);
    },
  );
}
