#!/bin/bash
# Guest side: the job the Apparition guest agent runs inside the offline VM (ci-job copies the inbox here and runs this).
# CI_IN = the inbox copy and working directory, CI_OUT = the results share, CI_WORK = scratch. Exit status is the job's.
set -u
cd "$CI_IN" || exit 125
# shellcheck disable=SC1091
. ./job.env
echo "ref $REF_SHA, Node $NODE_VERSION, VS Code $VSCODE_VERSION"; date -u

if [ "$(node -v 2>/dev/null)" != "v$NODE_VERSION" ]; then
    echo "job: the golden VM has Node $(node -v 2>/dev/null || echo none), the job needs v$NODE_VERSION: refresh the golden (README.md)"
    exit 70
fi

cd src || exit 125
tar -xf ../node_modules.tar || exit 125
mkdir .vscode-test && tar -xf ../vscode-test.tar -C .vscode-test || exit 125

status=0
echo "=== npm test"
npm test || status=1
echo "=== E2E"
VSCODE_VERSION="$VSCODE_VERSION" npm run test:e2e || status=1

# Results for the host: reports and screenshots only.
mkdir -p "$CI_OUT/test-results" "$CI_OUT/screenshots"
cp -R test-results/. "$CI_OUT/test-results/" 2>/dev/null
cp -R test/screenshots/. "$CI_OUT/screenshots/" 2>/dev/null
echo "=== memory"; sysctl vm.swapusage hw.memsize
exit $status
