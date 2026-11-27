#!/usr/bin/env bash
# Scripted walkthrough of the golden path in the Even simulator, with a lens
# screenshot at every step. Repeatable, so the demo video can be recorded the
# same way every time (record the simulator window, or stitch the PNGs).
#
# Prerequisites (three terminals):
#   1. cd backend && DEMO_MODE=true DEMO_TZ=Asia/Dubai npm run demo
#   2. cd g2-app  && VITE_API_BASE=http://localhost:3000 \
#        VITE_DEMO_TRANSCRIPTS="Sarah from LayerZero. They ship in March. I'll send her the audit report by Friday. She will intro me to Raj." \
#        npm run dev
#   3. cd g2-app  && npm run simulate        # automation API on :9898
#
# Then: ./scripts/demo-run.sh [output-dir]

set -euo pipefail
API=${API:-http://localhost:3000}
SIM=${SIM:-http://localhost:9898}
OUT=${1:-demo-shots}
mkdir -p "$OUT"

json() { node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const v=JSON.parse(s)[process.argv[1]];console.log(v==null?"":v)})' "$1"; }
shot() { curl -fsS "$SIM/api/screenshot/glasses" -o "$OUT/$1.png"; echo "  📸 $1"; }
press() { curl -fsS -X POST "$SIM/api/input" -H 'content-type: application/json' -d "{\"action\":\"$1\"}" >/dev/null; sleep "${2:-1.5}"; }

echo "Checking services…"
curl -fsS "$API/api/health" >/dev/null || { echo "backend not running on $API"; exit 1; }
[ "$(curl -fsS "$SIM/api/ping")" = "pong" ] || { echo "simulator automation not running on $SIM"; exit 1; }

echo "Pairing…"
for _ in $(seq 1 20); do
  CODE=$(curl -fsS "$API/demo/pending-code" | json code)
  [ -n "$CODE" ] && break
  sleep 1
done
[ -n "${CODE:-}" ] || { echo "no pairing code issued (is the glasses app open?)"; exit 1; }
shot 01-pairing
STATUS_URL=$(curl -fsS -X POST "$API/demo/claim" -H 'content-type: application/json' -d "{\"code\":\"$CODE\"}" | json statusUrl)
TOKEN=${STATUS_URL##*/s/}
sleep 4; shot 02-next

echo "People…"
press down; shot 03-attendee
press up

echo "Running late: Push 15 → confirm → undo…"
press click 2.5; shot 04-late
press down; press click 2.5; shot 05-confirm
press click 2.5; shot 06-moved
press click 2.5; shot 07-undone
sleep 3.5

echo "Hold to dictate a note (only your voice is kept)…"
press long_press 2.5; shot 08-listening
press long_press_release 4; shot 09-note
press click 3; shot 10-saved
sleep 3.5
press down; shot 11-card-after-note
press up

echo "The person across the table says \"please don't\"…"
press long_press 1.5
curl -fsS -X POST "$API/s/$TOKEN/decline" -H 'content-type: application/json' -d '{"name":"Sarah"}' >/dev/null
sleep 3; shot 12-declined
press long_press_release 1

echo "Done → $OUT/ (Glass Status page: $STATUS_URL)"
