#!/bin/bash
# Host side: fills an inbox directory with everything one macOS test job needs, so the job VM never touches a network.
#
#   prepare.sh --repo PATH --ref REV --inbox DIR --cache DIR [--vscode stable|insiders|X.Y.Z]
#   prepare.sh --setup-golden --inbox DIR --cache DIR          (inputs for preparing the golden VM, see README.md)
#
# This is the only step that uses the network, and it runs on the host. It is trusted code: run it from a checkout you
# control, never from the ref under test (the job script that goes into the VM is copied from here, not from the ref).
# What it fetches is pinned or checked: Node by the sha256 in node-checksums.txt, node_modules by package-lock.json's
# integrity hashes (npm ci, lifecycle scripts off by .npmrc), VS Code by @vscode/test-electron's own checksum.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
die() { echo "prepare: $*" >&2; exit 1; }

repo= ref= inbox= cache= vscode=stable setup=0
while [ $# -gt 0 ]; do
    case $1 in
        --repo) repo=${2:-}; shift 2 ;;
        --ref) ref=${2:-}; shift 2 ;;
        --inbox) inbox=${2:-}; shift 2 ;;
        --cache) cache=${2:-}; shift 2 ;;
        --vscode) vscode=${2:-}; shift 2 ;;
        --setup-golden) setup=1; shift ;;
        *) die "unknown option $1" ;;
    esac
done
[ -n "$inbox" ] && [ -n "$cache" ] || die "--inbox and --cache are required"
[ "$setup" = 1 ] || { [ -n "$repo" ] && [ -n "$ref" ] || die "--repo and --ref are required"; }
case $vscode in stable|insiders) ;; *) echo "$vscode" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || die "--vscode is stable, insiders or X.Y.Z" ;; esac
[ ! -e "$inbox" ] || [ -z "$(ls -A "$inbox")" ] || die "$inbox is not empty"
mkdir -p "$inbox" "$cache"
inbox=$(cd "$inbox" && pwd -P); cache=$(cd "$cache" && pwd -P)

# --- the exact source ---------------------------------------------------------------------------------------------------
if [ "$setup" = 1 ]; then
    node_version=$(cat "$here/../../.node-version")
else
    sha=$(git -C "$repo" rev-parse --verify "$ref^{commit}") || die "$ref is not a commit in $repo (git fetch first)"
    mkdir "$inbox/src"
    git -C "$repo" archive --format=tar "$sha" | tar -x -C "$inbox/src"
    node_version=$(tr -d '[:space:]' < "$inbox/src/.node-version")
fi
echo "$node_version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || die "bad .node-version"

# --- Node, pinned by hash -----------------------------------------------------------------------------------------------
want=$(awk -v v="$node_version" '$1 == v { print $2 }' "$here/node-checksums.txt")
[ -n "$want" ] || die "no checksum for Node $node_version in node-checksums.txt: take it from https://nodejs.org/dist/v$node_version/SHASUMS256.txt (darwin-arm64.tar.gz), check it, and add it"
tarball="node-v$node_version-darwin-arm64.tar.gz"
if [ ! -f "$cache/$tarball" ]; then
    curl -fsSL --retry 3 -o "$cache/$tarball.part" "https://nodejs.org/dist/v$node_version/$tarball"
    mv "$cache/$tarball.part" "$cache/$tarball"
fi
[ "$(shasum -a 256 "$cache/$tarball" | cut -d' ' -f1)" = "$want" ] || { rm -f "$cache/$tarball"; die "$tarball does not match its pinned sha256"; }
if [ ! -x "$cache/node-v$node_version/bin/node" ]; then
    rm -rf "$cache/node-v$node_version" "$cache/node-v$node_version.tmp"
    mkdir "$cache/node-v$node_version.tmp"
    tar -xzf "$cache/$tarball" --strip-components=1 -C "$cache/node-v$node_version.tmp"
    mv "$cache/node-v$node_version.tmp" "$cache/node-v$node_version"
fi
node_bin="$cache/node-v$node_version/bin"

if [ "$setup" = 1 ]; then
    cp "$cache/$tarball" "$inbox/$tarball"
    cp "$here/golden-setup.sh" "$inbox/job.sh"
    echo "NODE_VERSION=$node_version" > "$inbox/job.env"; echo "NODE_SHA256=$want" >> "$inbox/job.env"
    # The other tools (tools.txt: name version sha256 url), each checked against its pinned hash.
    grep -v '^#' "$here/tools.txt" | while read -r name version sha url; do
        file="$cache/$name-$version.tar.gz"
        [ -f "$file" ] || { curl -fsSL --retry 3 -o "$file.part" "$url" && mv "$file.part" "$file"; }
        [ "$(shasum -a 256 "$file" | cut -d' ' -f1)" = "$sha" ] || { rm -f "$file"; die "$name $version does not match its pinned sha256"; }
        cp "$file" "$inbox/$name-$version.tar.gz"
        echo "TOOL_$name=$version" >> "$inbox/job.env"
    done
    echo "prepare: setup inbox ready in $inbox (see README.md)"
    exit 0
fi

# --- node_modules, from the lockfile ------------------------------------------------------------------------------------
lock_hash=$(cat "$inbox/src/package-lock.json" "$inbox/src/package.json" "$inbox/src/.npmrc" | shasum -a 256 | cut -c1-16)
modules="$cache/node_modules-$node_version-$lock_hash.tar"
if [ ! -f "$modules" ]; then
    stage=$(mktemp -d "$cache/npm-ci.XXXXXX")
    cp "$inbox/src/package.json" "$inbox/src/package-lock.json" "$inbox/src/.npmrc" "$stage/"
    ( cd "$stage" && PATH="$node_bin:/usr/bin:/bin" npm ci --no-audit --no-fund --cache "$cache/npm-cache" ) || { rm -rf "$stage"; die "npm ci failed"; }
    tar -cf "$modules.part" -C "$stage" node_modules && mv "$modules.part" "$modules"
    rm -rf "$stage"
fi
cp -c "$modules" "$inbox/node_modules.tar" 2>/dev/null || cp "$modules" "$inbox/node_modules.tar"

# --- VS Code, downloaded and verified by @vscode/test-electron on the host ------------------------------------------------
# It is given an exact version (or an insiders commit): with one, a cache hit makes no network call in the guest.
tools=$(mktemp -d "$cache/tools.XXXXXX")
tar -xf "$modules" -C "$tools"
resolved=$(PATH="$node_bin:/usr/bin:/bin" CACHE="$cache/vscode-test" WANT="$vscode" TOOLS="$tools" node -e '
const { downloadAndUnzipVSCode } = require(process.env.TOOLS + "/node_modules/@vscode/test-electron");
const path = require("path"), fs = require("fs");
(async () => {
  const exe = await downloadAndUnzipVSCode({ version: process.env.WANT, cachePath: process.env.CACHE, platform: "darwin-arm64" });
  const app = exe.slice(0, exe.indexOf(".app/") + 4);
  const product = JSON.parse(fs.readFileSync(path.join(app, "Contents/Resources/app/product.json")));
  // An insiders build is addressed by its commit: a name with no "insiders" in it makes no network call when cached.
  console.log([path.dirname(app), product.quality === "insider" ? product.commit : product.version].join("\t"));
})().catch(e => { console.error(e); process.exit(1); });
') || { rm -rf "$tools"; die "downloading VS Code failed"; }
rm -rf "$tools"
dir=${resolved%%$'\t'*}; vs_version=${resolved##*$'\t'}
echo "$vs_version" | grep -Eq '^([0-9]+\.[0-9]+\.[0-9]+|[0-9a-f]{40})$' || die "unexpected VS Code version '$vs_version'"
# As a tar, not a directory: the share can't carry a signed .app (symlinks inside the frameworks fail to copy with their extended
# attributes there, and the signature then breaks). A tar keeps them, and COPYFILE_DISABLE leaves no AppleDouble files in it.
vs_tar="$cache/vscode-$vs_version-darwin-arm64.tar"
if [ ! -f "$vs_tar" ]; then
    pack=$(mktemp -d "$cache/pack.XXXXXX")
    cp -c -R "$dir" "$pack/vscode-darwin-arm64-$vs_version" 2>/dev/null || cp -R "$dir" "$pack/vscode-darwin-arm64-$vs_version"
    COPYFILE_DISABLE=1 tar -cf "$vs_tar.part" -C "$pack" "vscode-darwin-arm64-$vs_version" && mv "$vs_tar.part" "$vs_tar"
    rm -rf "$pack"
fi
cp -c "$vs_tar" "$inbox/vscode-test.tar" 2>/dev/null || cp "$vs_tar" "$inbox/vscode-test.tar"

# --- the job script and its settings (from this trusted checkout, not from the ref) --------------------------------------
cp "$here/job.sh" "$inbox/job.sh"
{ echo "REF_SHA=$sha"; echo "NODE_VERSION=$node_version"; echo "VSCODE_VERSION=$vs_version"; } > "$inbox/job.env"
echo "prepare: $sha, Node $node_version, VS Code $vs_version -> $inbox"
