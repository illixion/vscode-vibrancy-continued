#!/bin/bash
# Runs once inside the golden VM, from the setup inbox (prepare.sh --setup-golden): installs the pinned tools under
# ~/.apparition-ci/tools/<name> (the guest agent puts each one's bin/ on PATH), then refreshes the agent itself when the inbox
# carries Apparition's guest/ directory. Rerun when .node-version or tools.txt changes.
set -eu
dir="$(cd "$(dirname "$0")" && pwd)"
. "$dir/job.env"
tools="$HOME/.apparition-ci/tools"
mkdir -p "$tools"

install_tool() {  # name, tarball, expected sha256 (empty: the hash was checked on the host and the file is trusted as copied)
    rm -rf "$tools/$1"; mkdir "$tools/$1"
    tar -xzf "$2" --strip-components=1 -C "$tools/$1"
}
[ "$(shasum -a 256 "$dir/node-v$NODE_VERSION-darwin-arm64.tar.gz" | cut -d' ' -f1)" = "$NODE_SHA256" ] || { echo "Node tarball does not match its checksum"; exit 1; }
install_tool node "$dir/node-v$NODE_VERSION-darwin-arm64.tar.gz"
"$tools/node/bin/node" -v
for tarball in "$dir"/python-*.tar.gz; do
    [ -f "$tarball" ] || continue
    install_tool python "$tarball"
    "$tools/python/bin/python3" --version
done
# /usr/bin/git is a shim that pops up "install the command line developer tools" when something (VS Code) runs it, and that
# dialog then sits over every screenshot. A stub earlier on PATH answers instead; there is nothing to clone offline anyway.
mkdir -p "$tools/stubs/bin"
printf '#!/bin/sh\necho "git: not installed in the offline CI VM" >&2\nexit 127\n' > "$tools/stubs/bin/git"
chmod +x "$tools/stubs/bin/git"
rm -rf "$HOME/.apparition-ci/node"   # where an earlier version of this script put Node

[ -x "$dir/guest/install.sh" ] && "$dir/guest/install.sh"
sync
