#!/bin/bash
# Host side: one polling pass. Fetches the repo, and runs the macOS tests (run.sh) for what has not been tested yet:
#
#   * each watched branch's tip, with the stable VS Code, skipped when its *tree* was already tested. A merge commit of two
#     branches with the same content has the same tree as the commit it merged, so the same tests are never run twice;
#   * once a day after --nightly-hour-utc, the development tip with the Insiders VS Code (the nightly the GitHub schedule used
#     to run).
#
#   poll.sh --repo CLONE --state DIR --ci-job PATH --golden BUNDLE --runner VM
#           [--branches "development main"] [--nightly-branch development] [--nightly-hour-utc 8]
#           [--on-finish COMMAND]... [--keep-days 30] [--dry-run]
#
# --on-finish COMMAND (repeatable) is a reporting hook, run as `COMMAND STATUS SHA BRANCH CHANNEL RESULTS_DIR` with STATUS
#   pending  a run is starting (RESULTS_DIR is where it will land);
#   pass, fail, error  a run finished;
#   pass, fail  also for a commit skipped because its tree was already tested, once per commit, with the earlier run's RESULTS_DIR.
# Use notify-github-status.sh to post commit statuses and notify-telegram.sh for alerts. poll.sh itself talks only to the remote.
# Run it every few minutes from a LaunchAgent (install-poller.sh) in the Mac's GUI session. Run it from a checkout you control:
# it is the trusted code that decides what runs, never the ref under test.
set -u
here="$(cd "$(dirname "$0")" && pwd)"
repo= state= ci_job= golden= runner= branches="development main" nightly_branch=development nightly_hour=8
on_finish=() keep_days=30 dry=0
die() { echo "poll: $*" >&2; exit 2; }
while [ $# -gt 0 ]; do
    case $1 in
        --repo) repo=${2:-}; shift 2 ;;
        --state) state=${2:-}; shift 2 ;;
        --ci-job) ci_job=${2:-}; shift 2 ;;
        --golden) golden=${2:-}; shift 2 ;;
        --runner) runner=${2:-}; shift 2 ;;
        --branches) branches=${2:-}; shift 2 ;;
        --nightly-branch) nightly_branch=${2:-}; shift 2 ;;
        --nightly-hour-utc) nightly_hour=${2:-}; shift 2 ;;
        --on-finish) on_finish+=("${2:-}"); shift 2 ;;
        --keep-days) keep_days=${2:-}; shift 2 ;;
        --dry-run) dry=1; shift ;;
        *) die "unknown option $1" ;;
    esac
done
[ -n "$repo" ] && [ -n "$state" ] && [ -n "$ci_job" ] && [ -n "$golden" ] && [ -n "$runner" ] || die "--repo, --state, --ci-job, --golden and --runner are required"
case $nightly_hour$keep_days in *[!0-9]*|'') die "--nightly-hour-utc and --keep-days are whole numbers" ;; esac
mkdir -p "$state/done" "$state/results" "$state/attempts"
log() { echo "$(date -u +%FT%TZ) poll: $*"; }

# One poll at a time (a slow run must not stack up behind the next tick).
lock=$state/.poll-lock
if ! mkdir "$lock" 2>/dev/null; then
    other=$(cat "$lock/pid" 2>/dev/null || true)
    if [ -n "$other" ] && kill -0 "$other" 2>/dev/null; then log "another poll (pid $other) is running"; exit 0; fi
    rm -rf -- "$lock"; mkdir "$lock" || exit 2
fi
echo $$ > "$lock/pid"
trap 'rm -rf -- "$lock"' EXIT

git -C "$repo" fetch --quiet --prune origin || { log "git fetch failed"; exit 1; }

report() {  # STATUS SHA BRANCH CHANNEL RESULTS
    local hook rc=0
    for hook in ${on_finish[@]+"${on_finish[@]}"}; do $hook "$@" || { log "hook failed: $hook"; rc=1; }; done
    return $rc
}

# run_tests BRANCH SHA CHANNEL KEY: runs, records the outcome under done/KEY (pass/fail), or under attempts/KEY for an
# infrastructure error (retried after an hour, so a broken VM does not loop every tick).
run_tests() {
    local branch=$1 sha=$2 channel=$3 key=$4
    local results="$state/results/$(date -u +%Y%m%dT%H%M%SZ)-${sha:0:8}-$channel"
    log "testing $branch ${sha:0:8} ($channel)"
    [ "$dry" = 1 ] || report pending "$sha" "$branch" "$channel" "$results"
    [ "$dry" = 1 ] && { log "dry run: would test $branch ${sha:0:8} ($channel) -> $results"; return 0; }
    "$here/run.sh" --ci-job "$ci_job" --golden "$golden" --runner "$runner" --state "$state/vm" \
        --repo "$repo" --ref "$sha" --vscode "$channel" --results "$results" > "$state/last-run.log" 2>&1
    local rc=$? status
    case $rc in 0) status=pass ;; 1) status=fail ;; *) status=error ;; esac
    # A job's own failure exits 1 (a failing step); anything else (timeout, VM trouble, the golden out of date) is an error.
    if [ "$status" = error ]; then
        log "error (exit $rc) testing ${sha:0:8}: see $state/last-run.log"
        date +%s > "$state/attempts/$key"
    else
        echo "$status $sha $branch $channel $(date -u +%FT%TZ) $results" > "$state/done/$key"
        rm -f "$state/attempts/$key"
        log "$status: $branch ${sha:0:8} ($channel), results in $results"
    fi
    report "$status" "$sha" "$branch" "$channel" "$results"
}

recently_attempted() {  # KEY: true when an infrastructure error was recorded in the last hour
    [ -f "$state/attempts/$1" ] && [ $(( $(date +%s) - $(cat "$state/attempts/$1") )) -lt 3600 ]
}

for branch in $branches; do
    sha=$(git -C "$repo" rev-parse --verify --quiet "origin/$branch^{commit}") || { log "no origin/$branch"; continue; }
    tree=$(git -C "$repo" rev-parse "$sha^{tree}")
    key="tree-$tree-stable"
    if [ -f "$state/done/$key" ]; then
        log "skip $branch ${sha:0:8}: same content as $(cut -d' ' -f2 "$state/done/$key" | cut -c1-8) ($(cut -d' ' -f1 "$state/done/$key"), $(cut -d' ' -f3 "$state/done/$key"))"
        # A merge commit must not stay "pending" on GitHub: give it the earlier run's verdict, once.
        if [ "$dry" != 1 ] && [ ! -f "$state/reported/$sha-stable" ]; then
            read -r st _ _ _ _ prev < "$state/done/$key"
            report "$st" "$sha" "$branch" stable "$prev" && { mkdir -p "$state/reported"; : > "$state/reported/$sha-stable"; }
        fi
        continue
    fi
    recently_attempted "$key" && { log "skip $branch ${sha:0:8}: errored within the last hour"; continue; }
    run_tests "$branch" "$sha" stable "$key"
done

# The nightly: Insiders against the development tip, once per UTC day, after the hour GitHub's schedule used (08:00).
today=$(date -u +%F)
if [ $((10#$(date -u +%H))) -ge "$nightly_hour" ] && [ -n "$nightly_branch" ]; then
    key="nightly-$today"
    sha=$(git -C "$repo" rev-parse --verify --quiet "origin/$nightly_branch^{commit}")
    if [ -n "$sha" ] && [ ! -f "$state/done/$key" ] && ! recently_attempted "$key"; then
        run_tests "$nightly_branch" "$sha" insiders "$key"
    fi
fi

# Results older than --keep-days (only the directories this script makes).
[ "$dry" = 1 ] || find "$state/results" -mindepth 1 -maxdepth 1 -type d -name '20*Z-*' -mtime +"$keep_days" -exec rm -rf {} + 2>/dev/null
exit 0
