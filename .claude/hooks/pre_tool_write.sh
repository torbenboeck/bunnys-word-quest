#!/usr/bin/env bash
# pre_tool_write.sh — PreToolUse hook for Write/Edit/MultiEdit. Fail-closed.
# Keeps writes inside the repo and away from secrets / VCS internals.
# IMPORTANT: secret/.git checks run against the extracted file_path ONLY — never the
# file CONTENT — so ordinary source (e.g. `e.key`, `import.meta.env`) is not flagged.
HOOK_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HOOK_DIR/_lib.sh"

payload="$(read_stdin)"
root="$(project_root)"

# Extract just the file_path value from the tool payload.
fp="$(printf '%s' "$payload" | grep -oE '"file_path"[[:space:]]*:[[:space:]]*"[^"]+"' | head -n1 | sed -E 's/.*"file_path"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/')"
fpn="$(printf '%s' "$fp" | tr '\\' '/')"   # normalise backslashes for matching

# Secret files / VCS internals — matched on the PATH only.
case "$fpn" in
  *.env|*/.env|*.env.*|*.pem|*.key|*id_rsa*) block "writing a secret file ($fp)" ;;
  */.git/*)                                  block "writing inside .git internals ($fp)" ;;
esac

# Containment: an absolute path must live inside the repo (or the cowork mounts).
if [ -n "$fp" ]; then
  case "$fp" in
    /*|[A-Za-z]:*)
      rootn="$(printf '%s' "$root" | tr '\\' '/')"
      case "$fpn" in
        "$rootn"/*|"$rootn") : ;;
        */sessions/*|*/mnt/*) : ;;
        *) block "write to '$fp' is outside the project root ($root)" ;;
      esac
      ;;
  esac
fi

allow
