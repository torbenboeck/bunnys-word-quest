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
# Fail closed: a write whose target cannot be read from the payload (no file_path, an empty
# one, or a payload that isn't the expected JSON) cannot be checked for containment.
[ -n "$fp" ] || block "no file_path in the write payload — cannot verify the target is in the repo"
# Normalise for matching: the raw JSON payload carries Windows separators as
# JSON-escaped backslashes, which tr maps to '//' — squeeze runs of '/' so the
# containment comparison against the project root also works on Windows harnesses.
# A leading double separator is a UNC/network target, NOT an escaping artefact
# (drive paths start with a drive letter, POSIX paths with a single '/') — refuse
# it BEFORE squeezing, which would otherwise erase the distinction.
fpu="$(printf '%s' "$fp" | tr '\\' '/')"
case "$fpu" in
  //*) block "UNC/network write path ($fp) — never in-repo" ;;
esac
fpn="$(printf '%s' "$fpu" | tr -s '/')"

# Secret files / VCS internals — matched on the PATH only.
case "$fpn" in
  *.env|*/.env|*.env.*|*.pem|*.key|*id_rsa*) block "writing a secret file ($fp)" ;;
  */.git/*)                                  block "writing inside .git internals ($fp)" ;;
esac

# '..' segments would defeat the prefix containment check below — refuse outright.
case "$fpn" in
  */../*|*/..|../*|..) block "path traversal ('..') in write path ($fp)" ;;
esac

# Containment: an absolute path must live inside the repo. No other exceptions: a path that
# merely CONTAINS /sessions/ or /mnt/ (e.g. /outside/sessions/x) used to pass, which let any
# out-of-repo write through. Matched on the normalised path so backslash-led (UNC) forms
# count as absolute too.
case "$fpn" in
  /*|[A-Za-z]:*)
    rootn="$(printf '%s' "$root" | tr '\\' '/' | tr -s '/')"
    case "$fpn" in
      "$rootn"/*|"$rootn") : ;;
      *) block "write to '$fp' is outside the project root ($root)" ;;
    esac
    ;;
esac

allow
