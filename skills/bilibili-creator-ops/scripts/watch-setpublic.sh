#!/bin/bash
# Monitors the set-public script to completion by reading the [PV]-prefixed
# tab title. Reports each progress line as it changes.
cd "$(dirname "$0")" || exit 1
log() { echo "$(date '+%H:%M:%S') $1"; }

read_title() {
  osascript -e 'tell application "Google Chrome"
repeat with w in windows
  repeat with t in tabs of w
    if (title of t) starts with "[PV]" then return title of t
  end repeat
end repeat
return "NOT_STARTED"
end tell' 2>/dev/null
}

sleep 8
last=""
for i in $(seq 1 120); do
  t=$(read_title)
  if [ "$t" != "$last" ]; then
    log "$t"
    last="$t"
  fi
  case "$t" in
    *"[PV] DONE"*|*"[PV] ERROR"*) log "SETPUBLIC_FINISHED"; break;;
  esac
  sleep 30
done
log "WATCHER_COMPLETE"