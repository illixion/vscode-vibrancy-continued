## Project Overview

VSCode extension that applies vibrancy/transparency effects to the Visual Studio Code UI. Works by modifying VSCode's internal files (workbench HTML, main JS, Electron JS) and injecting runtime modules.

## Key Architecture

### Extension entry point
- `extension/index.js` — Main extension logic: install, uninstall, update flows
- `extension/elevated-file-writer.js` — Cross-platform elevated file operations (UAC on Windows, pkexec on Linux, osascript on macOS)
- `extension/platform.js` — Platform detection
- `extension/uninstallHook.js` — Cleanup on extension uninstall

### Runtime modules
- `runtime-pre-esm/` — the CJS runtime injected into VSCode's main process, and the only runtime. The name is historical: an ESM `runtime/` existed solely for VSCode 1.94's `workbench.esm.html` layout and was removed when the floor went to 1.95.
- `native/` — C++ native modules for Windows vibrancy effects; prebuilt binaries in `native/prebuilt/`

### Themes and i18n
- `themes/` — Theme configuration and CSS files
- `package.nls.json`, `package.nls.ja.json`, `package.nls.zh-CN.json` — Localization strings

## Important Patterns

### StagedFileWriter (elevated-file-writer.js)
All file modifications to VSCode's install directory go through `StagedFileWriter`. When elevation is needed, writes are staged to a temp directory and executed in a single elevated operation. Never bypass the writer with direct `fs` calls to the VSCode install path.

### One main.js carries both patches
The minimum supported VSCode is 1.95 (`engines.vscode`), where the Electron main entry and the workbench main are the same `main.js`. The window-options patch and the runtime injection must be applied to a single in-memory buffer: re-reading the file between them (from the elevated staged path) returns the pristine original and drops the first patch.

### Patches are checked and backed up (patch-safety.js)
main.js and mainImpl.js run before any window opens, so a bad patch can stop the editor starting, and then nothing inside the editor can undo it (issue #201). Install parses every patched file with the editor's own binary (`ELECTRON_RUN_AS_NODE=1 <execPath> --check`) before writing anything, and keeps the original next to it as `<file>.vibrancy-orig`; `scripts/restore.sh` / `restore.ps1` copy those back. Update builds, checks and plans backups (`prepareInstall`) *before* it unpatches, because without elevation the unpatch lands on disk immediately. Editors outside `knownEditors` get the window patch only when `hasUnambiguousWindowAnchor` passes. product.json gets a backup too (`planJSONBackup`, in app/ beside out/; the restore scripts look there). Because other patchers break the same files, `startupFiles` (main.js, mainImpl.js, product.json, package.json, workbench.desktop.main.js) are checked on disk after every operation and again when Restart is clicked (`warnIfEditorWontStart`, `confirmRestart`); prepareInstall refuses with `brokenBeforePatch` when a file was already broken rather than blaming its own patch.

### product.json checksums (checksums.js)
The editor hashes the files listed under `checksums` in product.json at startup and warns "installation appears to be corrupt" plus `[Unsupported]` on a mismatch; Cursor and Kiro offer no Don't Show Again (no `checksumFailMoreInfoUrl`). Install sets the workbench.html checksum to the hash of what it wrote (`vscode_vibrancy.fixChecksums`, default on), but only when the stored value matches the file before the patch or with it removed, so foreign changes still warn. Disable and the uninstall hook move it along with the file only if it was the patched file's (ours, or a checksum fixer's). The install record keeps `checksum: { key, written, previous }` so a value Vibrancy wrote that no longer describes the file (another patcher changed it since) is put back to `previous` instead of lingering after both patches are gone. With the setting off, Reload only takes back Vibrancy's own value and leaves a fixer's alone. The edit is a one-value text replacement verified by JSON.parse, and never fails the operation.

### Windows elevation uses PowerShell, not batch
The elevated copy on Windows uses PowerShell cmdlets (`Copy-Item`, `Remove-Item`, `New-Item`) with `-EncodedCommand` (Base64 UTF-16LE) passed through `Start-Process -Verb RunAs`. This avoids batch script quoting pitfalls (`rem` eating command chains, `&&` cascading failures, parentheses in paths).

### Windows .node file locking
Windows hard-locks `.node` native modules while VSCode is running. The elevated PowerShell script uses `-ErrorAction SilentlyContinue` on `Remove-Item` so locked files don't abort the entire operation. This is expected and acceptable — the locked files are replaced on next restart.

### Concurrency guard
`operationInProgress` flag in `index.js` prevents concurrent Install/Update/Uninstall operations. The `onDidChangeConfiguration` handler is suppressed during operations to prevent `applyPostInstallSettings()` (which changes VSCode settings) from triggering a spurious Update cycle.

## Build & Test

This is a VSCode extension — no build step required. Load it via F5 (Run Extension) in VSCode for testing or ask the user for manual testing. The extension modifies VSCode's own installation files, so test with care.

### Running tests locally

After making changes, run the unit/integration tests (same as CI minus E2E):

```sh
npm ci        # install exactly what package-lock.json pins
npm test      # runs `vitest run`
```

Do **not** run E2E tests (`npm run test:e2e`) locally — they require platform-specific setup (xvfb, native module builds, etc.) and are handled by CI.

## Branches

- `main` — Release branch
- `development` — Active development branch

## Release runs: watch them with `gh`, never hand off a URL

Whenever a release or publish run starts (`gh workflow run publish.yml`, the `/release` command, or any run of `publish.yml`), watch it to the end yourself with `gh` in the same turn. Do not say "it's started, watch it at <URL>".

- Find the run: `gh run list --workflow publish.yml --limit 3`, then take the newest id.
- Wait for it: `gh run watch <id> --exit-status` in the foreground, with a Bash timeout longer than the run's usual duration (a publish run takes about 10 to 20 minutes).
- On failure, read the failing step: `gh run view <id> --log-failed`, then say which step failed and why.
- Check the Marketplace and Open VSX steps by name in `gh run view <id>`, not only the overall status. The VS Marketplace step is the one that uses OIDC trusted publishing (`vsce publish --oidc`); a failure there usually means the Trusted Publishing policy does not match the repository, workflow file or environment.
- Report the outcome in the reply: the run id, the conclusion, and each publish step's result. Include the run URL only as a reference after the result.
