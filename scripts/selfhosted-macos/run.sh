#!/bin/bash
# Host side: one macOS test run in an offline VM. prepare.sh (the only networked step) fills an inbox, then Apparition's
# ci-job runs it in a throwaway copy of the golden VM and collects the results.
#
#   run.sh --repo PATH --ref REV --results DIR [--vscode stable|insiders|X.Y.Z] [--timeout SECONDS]
#
# Settings, as options or environment (APPARITION_CI_*): --ci-job (Apparition's selfhost/macos-vm/ci/ci-job), --golden
# (the ci VM bundle), --runner (the apparition-vm binary), --state (a directory on the golden's own APFS volume for clones,
# the inbox and the caches). Run it from your own checkout of this repo, in a logged-in GUI session of the Mac.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
die() { echo "run: $*" >&2; exit 125; }

ci_job=${APPARITION_CI_JOB:-} golden=${APPARITION_CI_GOLDEN:-} runner=${APPARITION_CI_RUNNER:-} state=${APPARITION_CI_STATE:-}
repo= ref= results= vscode=stable timeout=2400
while [ $# -gt 0 ]; do
    case $1 in
        --ci-job) ci_job=${2:-}; shift 2 ;;
        --golden) golden=${2:-}; shift 2 ;;
        --runner) runner=${2:-}; shift 2 ;;
        --state) state=${2:-}; shift 2 ;;
        --repo) repo=${2:-}; shift 2 ;;
        --ref) ref=${2:-}; shift 2 ;;
        --results) results=${2:-}; shift 2 ;;
        --vscode) vscode=${2:-}; shift 2 ;;
        --timeout) timeout=${2:-}; shift 2 ;;
        *) die "unknown option $1" ;;
    esac
done
[ -n "$ci_job" ] && [ -n "$golden" ] && [ -n "$runner" ] && [ -n "$state" ] && [ -n "$repo" ] && [ -n "$ref" ] && [ -n "$results" ] \
    || die "--ci-job, --golden, --runner, --state, --repo, --ref and --results are required"

mkdir -p "$state"
inbox=$state/inbox.$$
cleanup() { [ -d "$inbox" ] && rm -rf -- "$inbox"; }
trap cleanup EXIT
"$here/prepare.sh" --repo "$repo" --ref "$ref" --vscode "$vscode" --inbox "$inbox" --cache "$state/cache" || die "prepare failed"
rc=0
"$ci_job" --golden "$golden" --runner "$runner" --work "$state/work" --inbox "$inbox" --results "$results" --timeout "$timeout" || rc=$?
exit $rc
