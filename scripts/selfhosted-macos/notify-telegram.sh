#!/bin/bash
# An --on-finish hook for poll.sh: tells a Telegram chat when a macOS run fails or errors (passes and starts stay quiet; errors at most once per 6 hours).
#   poll.sh … --on-finish "/path/to/notify-telegram.sh /path/to/credentials"
# The credentials file holds two lines, TELEGRAM_BOT_TOKEN=… and TELEGRAM_CHAT_ID=… (keep it readable by you only). The token
# never appears in output or in the process list: curl reads its URL from stdin.
set -u
creds=$1 status=$2 sha=$3 branch=$4 channel=$5 results=$6
case $status in pass|pending) exit 0 ;; esac
[ -r "$creds" ] || { echo "notify-telegram: cannot read $creds" >&2; exit 1; }
token=$(sed -n 's/^TELEGRAM_BOT_TOKEN=//p' "$creds"); chat=$(sed -n 's/^TELEGRAM_CHAT_ID=//p' "$creds")
[ -n "$token" ] && [ -n "$chat" ] || { echo "notify-telegram: the credentials file lacks a token or chat id" >&2; exit 1; }
# An infrastructure error repeats every hour while the VM stays broken: send one per 6 hours, not one per retry.
if [ "$status" = error ]; then
    stamp="$creds.last-error"
    if [ -f "$stamp" ] && [ -z "$(find "$stamp" -mmin +360 2>/dev/null)" ]; then exit 0; fi
    : > "$stamp"
fi
mark=$'\xE2\x9D\x8C'
[ "$status" = error ] && mark=$'\xE2\x9A\xA0\xEF\xB8\x8F'
text="$mark macOS tests $status: $branch ${sha:0:8} ($channel)"$'\n'"Results on the test Mac: $results"
printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$token" | curl -sS -K - -o /dev/null --max-time 30 -w 'telegram: HTTP %{http_code}\n' \
    --data-urlencode "chat_id=$chat" --data-urlencode "text=$text" --data-urlencode "disable_web_page_preview=true"
