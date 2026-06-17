#!/usr/bin/env bash
# watch-progress.sh — read-only live view of what Ralph is doing. Ctrl-C to quit.
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
INTERVAL="${1:-5}"
while true; do
  clear
  echo "================ Bunny's Word Quest — autonomous progress ================"
  date '+%Y-%m-%d %H:%M:%S'
  echo ""
  done=$(grep -cE '^\- \[x\]' tasks.md 2>/dev/null || echo 0)
  todo=$(grep -cE '^\- \[ \]' tasks.md 2>/dev/null || echo 0)
  echo "Tasks:  done=$done   remaining=$todo"
  echo "Next:   $(grep -m1 -E '^\- \[ \]' tasks.md 2>/dev/null | sed 's/^- \[ \] //' || echo '(none)')"
  last=$(awk 'NF{l=$0} END{print l}' verification.md 2>/dev/null)
  echo "Verify: last line = '${last:-?}'  $( [ "$last" = "DONE" ] && echo '  <-- COMPLETE' )"
  echo ""
  # Only a real `## NEEDS-HUMAN:` entry is an escalation. The file always carries an
  # explanatory header (which mentions the marker in prose), so test for the heading at
  # line-start — not merely a non-empty file — to avoid a permanent false alarm.
  if grep -qE '^## NEEDS-HUMAN' docs/escalations.md 2>/dev/null; then
    echo ">>> ESCALATION raised — needs your attention (docs/escalations.md):"
    awk '/^## NEEDS-HUMAN/{f=1} f' docs/escalations.md | head -n 20 | sed 's/^/    /'
    echo ""
  fi
  echo "---- recent commits -------------------------------------------"
  git log --oneline -8 2>/dev/null || echo "(no commits yet)"
  echo ""
  echo "---- latest log tail ------------------------------------------"
  newest=$(ls -t logs/ralph-*.log 2>/dev/null | head -1)
  if [ -n "$newest" ]; then echo "($newest)"; tail -n 12 "$newest"; else echo "(no log yet)"; fi
  echo ""
  echo "[refresh ${INTERVAL}s — Ctrl-C to exit]"
  sleep "$INTERVAL"
done
