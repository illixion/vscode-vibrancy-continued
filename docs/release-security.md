# Release security

How a release is built so that it can be checked, and what stops a poisoned
dependency from reaching users. Everything here runs in
`.github/workflows/publish.yml` unless noted.

## Guards

| Guard | What it stops |
| --- | --- |
| `npm ci` everywhere, no `npm install` | A dependency re-resolving to a newer version between runs. |
| `.npmrc` `ignore-scripts=true` | A dependency running code at install time. Builds that need a script call it explicitly (`node-gyp`). |
| `vsce`, `ovsx`, `node-gyp`, `node-addon-api` are exact-version devDependencies | A tool fetched as "latest" while holding the Marketplace tokens. `npx --no-install` fails instead of downloading. |
| `.node-version` | A different Node (and zlib) producing different bytes. |
| Actions pinned to commit SHAs, kept current by Dependabot | A moved or hijacked action tag. |
| Dependabot `cooldown: 7` days | Pulling in a version in its first week, when most malicious releases are found and removed. |
| `npm audit --omit=dev --audit-level=high` | Known vulnerabilities in what ships. |
| `npm audit signatures` | A package whose registry signature or provenance does not verify. |
| `scripts/audit-lockfile.js` | Changes since the last release tag that advisories do not cover yet (see below). |
| Tag check | Publishing from a commit that is not the tagged one. |
| OIDC trusted publishing to the Marketplace and Open VSX (`vsce publish --oidc`, `ovsx publish --trusted-publishing`) | A long-lived publishing token that could leak from the repository or its secrets. Each publish exchanges a short-lived GitHub OIDC token, and the Marketplace policy names this repository, `publish.yml`, and no environment. |
| Native build runs twice and must match; `/Brepro` | A non-deterministic or tampered `vibrancy.node`. |
| Build attestations (`actions/attest-build-provenance`) | A binary or `.vsix` that GitHub Actions did not build from this repository. The publish job verifies the native modules before packaging. |

## `scripts/audit-lockfile.js`

Compares `package-lock.json` with the previous release tag and fails on:

- the same name and version with a different integrity hash (a replaced tarball);
- a package that gains an install script, or arrives with one;
- a package resolved from outside the npm registry, or without an integrity hash;
- a new version published less than 7 days ago;
- a new version whose publisher list differs from the version it replaces;
- a deprecated version.

Every added, updated and removed package is also listed, so the diff of
dependencies is in the job log. Run it before a release:

```sh
node scripts/audit-lockfile.js              # against the previous release tag
node scripts/audit-lockfile.js --base v1.6.3 --min-age-days 14
```

To accept a finding, add `"name@version": "why it is fine"` to
`scripts/audit-allowlist.json` in a reviewed commit. Don't allowlist to get past
a failed release without reading what changed.

When it complains about a version that is too new, don't allow it: pin the
older one. `npm install --package-lock-only --before=<date a week ago>` resolves
new packages as of that date and leaves locked ones alone.

## Reproducing a release

`vsce package` does not give identical bytes twice: it writes file times and
lists files in no fixed order. `scripts/vsix-tool.js repack` rewrites the
archive sorted, with one timestamp (the commit's), so the `.vsix` is identical
for the same files. A release carries `SHA256SUMS` (the `.vsix`) and
`FILES.sha256` (every file inside it).

```sh
node scripts/verify-release.js v1.6.4        # add --pre-release for a pre-release
```

It downloads the release, verifies its attestation, clones the tag, installs
from the lockfile, rebuilds and compares. The Windows modules need MSVC, so they
are taken from the release and checked by their attestations instead; all other
files must match.

## First run of the pipeline

The `/Brepro` flag and the two-build check have only been exercised in CI. Run
the workflow once with `package_only=true` before a real release. If the native
build step reports two different hashes, something else is leaking into the
binary (a path or a timestamp); fix it there rather than removing the check.

## Known limits

- Dev tooling (`vitest` and its Vite dependencies) has open `npm audit` reports.
  They don't ship, so the gate looks at production dependencies only.
- The audit trusts the registry's publish dates and publisher lists. A
  compromised publisher account that keeps the same publisher list and waits a
  week is not caught; the integrity, install-script and attestation checks are
  the backstop.
