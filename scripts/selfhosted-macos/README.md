# macOS tests in an offline VM

Runs the unit tests and the macOS E2E (the transparency check needs a real desktop) in a throwaway macOS VM that has **no
network device**. The Mac that hosts it fetches and verifies everything first and hands it over on a read-only share; the VM
hands back reports and screenshots on a writable one. One VM at a time, no CI service, no runner token, nothing listening.
The VM machinery is [Apparition's `ci-job`](https://github.com/illixion/Apparition/tree/main/selfhost/macos-vm/ci) (its
README explains the design and the trust model).

| | |
|---|---|
| `poll.sh`, `install-poller.sh` | host: the trigger. Polls the remote every few minutes and runs what is new (below) |
| `notify-github-status.sh` | an `--on-finish` hook that posts each run as a commit status (`macOS / stable`, `macOS / insiders`), pending while it runs; needs a fine-grained token with only "Commit statuses: read and write" on this repo, in a mode-600 file (`GITHUB_TOKEN=`, `GITHUB_REPO=owner/name`) |
| `run.sh` | host: `prepare.sh`, then `ci-job`; one command per run |
| `prepare.sh` | host, the only networked step: source of an exact commit, Node, `node_modules`, VS Code |
| `job.sh` | guest: unit tests, then E2E, then copies the reports and screenshots out |
| `golden-setup.sh` | guest, once: installs the pinned Node and Python in the golden VM |
| `node-checksums.txt`, `tools.txt` | the sha256 each downloaded tool must match |

## What is pinned

- **Source:** `git archive` of a commit hash. Nothing is fetched by the VM.
- **Node:** the `.node-version` release, by the sha256 in `node-checksums.txt` (add one when you bump it).
- **Python 3** (the E2E's pixel check uses it; the VM has no developer tools): `tools.txt`, by sha256.
- **`node_modules`:** `npm ci` on the host with the lockfile's integrity hashes and `ignore-scripts` (`.npmrc`), cached by
  the lockfile's hash. Only the registry is contacted.
- **VS Code:** `@vscode/test-electron` downloads and verifies it on the host. `stable` and `insiders` are resolved to an exact
  version or commit there, because an unversioned request asks the update server even when the cache is full.

## Run

```
scripts/selfhosted-macos/run.sh --ci-job PATH/TO/Apparition/selfhost/macos-vm/ci/ci-job \
    --golden PATH/TO/ci-golden.vm --runner PATH/TO/apparition-vm --state ~/ci-state \
    --repo . --ref development --results ~/ci-results/1 [--vscode stable|insiders|1.149.0] [--timeout 2400]
```

Exit status is the job's (0 = unit tests and E2E passed); `--results` gets `status` and, under `out/`, `job.log`,
`test-results/` and `screenshots/`. Run it in the Mac's logged-in GUI session. `--state` must be on the golden's own APFS
volume. For a pull request: `git fetch origin pull/N/head` and pass `--ref FETCH_HEAD`.

**Run `prepare.sh` and `job.sh` from a checkout you control, not from the ref under test.** They run with your network and
account, and `job.sh` is copied from here into the VM, never from the commit being tested. A pull request that changes
`package-lock.json` makes `npm ci` fetch what it lists on the host (verified, but never executed: lifecycle scripts are off),
so look at lockfile changes before running a contributor's ref.

## Automatic runs

`poll.sh` replaces the GitHub macOS leg. Each pass fetches the repo and runs:

- **every watched branch's tip** (`--branches`, default `development main`) with the stable VS Code, **unless a commit with the
  same tree was already tested**. A merge of `development` into `main` has the same content, so `main` is skipped and the
  log says which commit it matched. Failures count too (the verdict is recorded; a rerun needs `run.sh`), but a run that
  *errored* (VM trouble, timeout, out-of-date golden) is retried only after an hour.
- **the nightly**: once a day after 08:00 UTC (`--nightly-hour-utc`, GitHub's old schedule), the `--nightly-branch` tip with
  the **Insiders** VS Code, resolved on the host to an exact commit.

State is plain files under `--state`: `done/` (one line per verdict), `results/<time>-<sha>-<channel>/` (pruned after
`--keep-days`), `last-run.log`. `--dry-run` shows what would run. `--on-finish "CMD"` (repeatable) calls `CMD STATUS SHA BRANCH CHANNEL
RESULTS_DIR` with `pending` when a run starts, `pass`/`fail`/`error` when it ends, and `pass`/`fail` once for a commit skipped because its tree was already tested (so a merge commit is not left pending): `notify-github-status.sh` is one such hook. Pull requests are polled too when you give `--pr-repo OWNER/NAME --token-file FILE`: an open PR runs once GitHub lets its
workflows run, meaning a `pull_request` run exists for its head commit that is not waiting for approval (`action_required`).
That is GitHub's own "Approve and run workflows" gate for fork PRs, per commit, so nothing needs reviewing twice; PRs GitHub runs
without approval run here too. The token needs read access to Actions (and commit statuses for the reporting hook). PR runs report as `pr-NUMBER`; PRs GitHub is still holding get no status.

```
scripts/selfhosted-macos/install-poller.sh --log ~/ci-state/poll.log -- \
    --repo ~/ci-checkout --state ~/ci-state --ci-job PATH/TO/ci-job --golden PATH/TO/ci-golden.vm --runner PATH/TO/apparition-vm \
    --pr-repo OWNER/NAME --token-file $HOME/.config/vibrancy-ci/github \
    --on-finish "$PWD/scripts/selfhosted-macos/notify-github-status.sh $HOME/.config/vibrancy-ci/github"
```

`--repo` is a clone of the repository with an `origin` (the poller only runs `git fetch` in it). The agent runs in the Mac's
GUI session, so the Mac must be logged in; `install-poller.sh --uninstall` removes it.

## Preparing the golden VM (once, and when Node or macOS changes)

1. Make a `ci` bundle and install macOS 27 as `Apparition/selfhost/macos-vm/README.md` ("Profiles") says. Finish Setup Assistant
   by hand: a local user, automatic login, no iCloud, never sleep.
2. `prepare.sh --setup-golden --inbox setup-in --cache ~/ci-state/cache`, then `ci/make-guest.sh setup-in/guest` (Apparition),
   then `vm run golden.vm --network=off --share-in=setup-in --share-out=setup-out`. In the guest's Terminal run
   `/bin/bash "/Volumes/My Shared Files/in/guest/install.sh"` once; from then on the agent runs `golden-setup.sh` at each login
   (Node and Python land in `~/.apparition-ci/tools`). Shut the guest down.
3. Give the permissions the E2E needs by running a real job in the golden itself (prepare an inbox with `prepare.sh`, then
   `vm run golden.vm --network=off --share-in=INBOX --share-out=OUT`) and clicking Allow: **Screen Recording** (screenshots)
   and **App Management** (the E2E patches the VS Code app), plus Automation for System Events if asked (the wallpaper).
   They are named "Apparition CI Agent". Quit Terminal and any other app, make sure none reopens at login (`defaults -currentHost write
   com.apple.loginwindow TALLogoutSavesState -bool false`), and shut the guest down from the host with
   `vm control golden.vm shutdown --wait 120` (a clean shutdown; never kill the runner, APFS can lose data), so no window
   appears in the screenshots. Job VMs run with their window hidden; `vm control CLONE.vm show` brings one up to troubleshoot.

When `.node-version` changes, add its checksum to `node-checksums.txt` and repeat step 2.
