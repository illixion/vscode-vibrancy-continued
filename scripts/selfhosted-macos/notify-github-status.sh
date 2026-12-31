#!/bin/bash
# A reporting hook for poll.sh: posts the run as a commit status, so it shows on the commit and on pull requests like a hosted
# runner's check ("macOS / stable", "macOS / insiders").
#   poll.sh … --on-finish "/path/to/notify-github-status.sh /path/to/credentials"
# The credentials file holds GITHUB_TOKEN=… and GITHUB_REPO=owner/name (readable by you only). Use a fine-grained token limited
# to this one repository with the "Commit statuses: read and write" permission; nothing broader is needed. The token never
# appears in output or the process list: curl reads it from stdin. Results stay on the test Mac, so statuses carry no link.
set -u
creds=$1 status=$2 sha=$3 branch=$4 channel=$5 results=$6
[ -r "$creds" ] || { echo "notify-github-status: cannot read $creds" >&2; exit 1; }
token=$(sed -n 's/^GITHUB_TOKEN=//p' "$creds"); repo=$(sed -n 's/^GITHUB_REPO=//p' "$creds")
[ -n "$token" ] && [ -n "$repo" ] || { echo "notify-github-status: the credentials file lacks GITHUB_TOKEN or GITHUB_REPO" >&2; exit 1; }
case $status in
    pending) state=pending desc="Running on the self-hosted macOS VM" ;;
    pass) state=success desc="Unit and E2E tests passed on macOS (VS Code $channel)" ;;
    fail) state=failure desc="Tests failed on macOS (VS Code $channel)" ;;
    *) state=error desc="The macOS test VM could not run the tests" ;;
esac
body=$(printf '{"state":"%s","context":"macOS / %s","description":"%s"}' "$state" "$channel" "$desc")
printf 'url = "https://api.github.com/repos/%s/statuses/%s"\nheader = "Authorization: Bearer %s"\n' "$repo" "$sha" "$token" |
    curl -sS -K - -o /dev/null --max-time 30 -w 'github status: HTTP %{http_code}\n' \
        -H 'Accept: application/vnd.github+json' -H 'X-GitHub-Api-Version: 2022-11-28' -d "$body" | tee /dev/stderr | grep -q 'HTTP 201'
