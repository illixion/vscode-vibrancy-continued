#!/bin/bash
# Installs (or replaces) a LaunchAgent that runs poll.sh every few minutes in the Mac's logged-in GUI session (the VM runner is
# a windowed app). Everything after `--` is passed to poll.sh.
#
#   install-poller.sh [--label com.example.vibrancy-ci] [--interval 300] --log FILE -- --repo … --state … --ci-job … --golden … --runner …
#   install-poller.sh --uninstall [--label …]
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
label=local.vibrancy-macos-ci interval=300 log= uninstall=0
while [ $# -gt 0 ]; do
    case $1 in
        --label) label=$2; shift 2 ;;
        --interval) interval=$2; shift 2 ;;
        --log) log=$2; shift 2 ;;
        --uninstall) uninstall=1; shift ;;
        --) shift; break ;;
        *) echo "install-poller: unknown option $1" >&2; exit 2 ;;
    esac
done
plist="$HOME/Library/LaunchAgents/$label.plist"
domain="gui/$(id -u)"
launchctl bootout "$domain/$label" 2>/dev/null || true
if [ "$uninstall" = 1 ]; then rm -f "$plist"; echo "removed $label"; exit 0; fi
[ -n "$log" ] && [ $# -gt 0 ] || { echo "install-poller: --log FILE and poll.sh's options after -- are required" >&2; exit 2; }
case $interval in *[!0-9]*|'') echo "install-poller: --interval is whole seconds" >&2; exit 2 ;; esac
esc() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }
mkdir -p "$HOME/Library/LaunchAgents" "$(dirname "$log")"
{
    echo '<?xml version="1.0" encoding="UTF-8"?>'
    echo '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">'
    echo '<plist version="1.0"><dict>'
    echo "  <key>Label</key><string>$(esc "$label")</string>"
    echo '  <key>ProgramArguments</key><array>'
    echo "    <string>$(esc "$here/poll.sh")</string>"
    for argument in "$@"; do echo "    <string>$(esc "$argument")</string>"; done
    echo '  </array>'
    echo "  <key>StartInterval</key><integer>$interval</integer>"
    echo '  <key>RunAtLoad</key><true/>'
    echo '  <key>LimitLoadToSessionType</key><string>Aqua</string>'
    echo '  <key>EnvironmentVariables</key><dict><key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>'
    echo "  <key>StandardOutPath</key><string>$(esc "$log")</string>"
    echo "  <key>StandardErrorPath</key><string>$(esc "$log")</string>"
    echo '</dict></plist>'
} > "$plist"
plutil -lint "$plist" > /dev/null
launchctl bootstrap "$domain" "$plist"
echo "installed $label (every ${interval}s, log $log)"
