#!/bin/sh
# Connect a new machine to MaruDeck. Run it yourself in a terminal on that machine (Git Bash on Windows):
#   curl -fsSL <hub address>/join.sh | sh -s -- "machine-name"   (the hub fills in its own address when it serves this file)
# What it does (safe to run again):
#   1) no token yet: asks the hub for approval → you compare the code under "To-do" on the page and press Done → a token for this machine only goes to ~/.claude/ai-hub.env (600)
#   2) downloads the hub scripts to ~/.claude/ (newer versions replace older ones)
#   3) adds the five hub hooks to ~/.claude/settings.json (kept if already there, other settings untouched, a backup is made first)
# After that, Claude sessions you start on this machine show up in the hub as "[machine-name] folder".
set -e
URL="${AI_HUB_URL:-http://localhost:4200}"
D="$HOME/.claude"; mkdir -p "$D"
HL="${AI_HUB_LANG:-en}" # en or ko; the hub fills in its own language
t() { if [ "$HL" = ko ]; then printf '%s\n' "$1"; else printf '%s\n' "$2"; fi; }
[ -f "$D/ai-hub.env" ] && . "$D/ai-hub.env"
M="${1:-${AI_HUB_MACHINE:-}}"
if [ -z "$M" ]; then printf '%s ' "$(t '이 기기 이름(예: laptop, desktop, server2):' 'Name of this machine (for example laptop, desktop, server2):')"; read -r M < /dev/tty; fi
case "$M" in ''|*[\"\\]*) t "기기 이름이 비었거나 \" \\ 가 들어 있습니다" "The machine name is empty or contains \" or \\"; exit 1;; esac

# 1) token
if [ -n "${AI_HUB_TOKEN:-}" ] && printf 'header = "Authorization: Bearer %s"\n' "$AI_HUB_TOKEN" | curl -fs -o /dev/null -K - "$URL/api/todos?txt=1"; then
  t "토큰 있음(허브에서 받아 줌). 파일과 훅만 맞춥니다" "This machine already has a working token. Updating the scripts and hooks only"
else
  # body through stdin (curl in Git Bash on Windows re-encodes non-ASCII arguments)
  R=$(printf '{"machine":"%s"}' "$M" | curl -fsS -X POST -H 'Content-Type: application/json; charset=utf-8' --data-binary @- "$URL/api/pair") || { t "허브에 승인 요청을 못 보냈습니다(30초 뒤 다시 또는 인터넷 확인)" "Could not send the request to the hub (try again in 30 seconds, or check the connection)"; exit 1; }
  id=$(printf '%s' "$R" | sed -n 's/.*"id":"\([0-9a-f]*\)".*/\1/p'); code=$(printf '%s' "$R" | sed -n 's/.*"code":"\([0-9A-F]*\)".*/\1/p')
  [ -n "$id" ] && [ -n "$code" ] || { t "허브 응답이 이상합니다: $R" "Unexpected answer from the hub: $R"; exit 1; }
  echo
  t "  승인 코드: $code" "  Code: $code"
  t "  MaruDeck 화면 '내 할 일'에 '새 기기 붙이기 승인: \"$M\" (코드 $code)'가 올라갔습니다." "  The hub page now shows 'Connect new machine \"$M\" (code $code)' under To-do."
  t "  코드가 같은지 보고 '했어요'를 누르세요(15분 안). 기다리는 중…" "  Check that the code is the same and press Done (within 15 minutes). Waiting..."
  T=; n=0
  while [ $n -lt 300 ]; do
    R=$(curl -fsS "$URL/api/pair/$id?code=$code" 2>/dev/null || true)
    case "$R" in
      *'"approved"'*) T=$(printf '%s' "$R" | sed -n 's/.*"token":"\([0-9a-f]*\)".*/\1/p'); break ;;
      *'"rejected"'*) t "허브에서 거절했습니다." "The request was rejected in the hub."; exit 1 ;;
      *'"expired"'*|*'"taken"'*) t "요청이 만료됐습니다. 다시 실행하세요." "The request expired. Run this again."; exit 1 ;;
    esac
    n=$((n + 1)); sleep 3
  done
  [ -n "$T" ] || { t "15분 안에 승인이 없었습니다. 다시 실행하세요." "Nobody approved it within 15 minutes. Run this again."; exit 1; }
  ( umask 077; printf 'AI_HUB_TOKEN=%s\nAI_HUB_MACHINE=%s\nAI_HUB_URL=%s\n' "$T" "$M" "$URL" > "$D/ai-hub.env" )
  chmod 600 "$D/ai-hub.env" 2>/dev/null || true
  t "승인됨. 이 기기 전용 토큰을 ~/.claude/ai-hub.env에 저장했습니다(화면에 안 찍음)." "Approved. The token for this machine is in ~/.claude/ai-hub.env (not shown here)."
fi
# scripts on this machine speak the hub's language
( umask 077; { grep -v '^AI_HUB_LANG=' "$D/ai-hub.env"; printf 'AI_HUB_LANG=%s\n' "$HL"; } > "$D/ai-hub.env.new" ) && mv -f "$D/ai-hub.env.new" "$D/ai-hub.env"

# 2) scripts
for f in hub-hook.sh hub-todo.sh hub-file.sh hub-task.sh hub-ask.sh; do curl -fsSL "$URL/$f" -o "$D/$f.new" && mv "$D/$f.new" "$D/$f"; done
t "스크립트 받음: ~/.claude/hub-hook.sh, hub-todo.sh, hub-file.sh, hub-task.sh, hub-ask.sh" "Scripts saved: ~/.claude/hub-hook.sh, hub-todo.sh, hub-file.sh, hub-task.sh, hub-ask.sh"

# 3) hooks (merged into the settings) with python3, python or node, whichever works
S="$D/settings.json"
if [ -f "$S" ] && ! grep -q hub-hook.sh "$S"; then cp "$S" "$S.bak-ai-hub"; fi # running this again must not replace the first backup
PY=; for p in python3 python; do "$p" -c 'import json' 2>/dev/null && PY=$p && break; done # python3 on Windows can be just a link to the Store
if [ -n "$PY" ]; then
  N=$("$PY" - "$S" <<'PY'
import json, os, sys
p = sys.argv[1]
d = json.load(open(p, encoding='utf-8')) if os.path.exists(p) and os.path.getsize(p) else {}
h = d.setdefault('hooks', {})
def c(**k): return {'type': 'command', 'command': 'sh ~/.claude/hub-hook.sh', 'timeout': 5, **k}
w = {'type': 'command', 'command': 'sh ~/.claude/hub-hook.sh wait', 'asyncRewake': True, 'timeout': 86400}
want = {'SessionStart': [{'hooks': [c(), w]}], 'UserPromptSubmit': [{'hooks': [c()]}],
        'PostToolUse': [{'matcher': '', 'hooks': [c(**{'async': True})]}],
        'Stop': [{'hooks': [c(timeout=10), w]}], 'SessionEnd': [{'hooks': [c()]}]}
added = 0
for ev, L in want.items():
    cur = h.setdefault(ev, [])
    if not any('hub-hook.sh' in x.get('command', '') for e in cur for x in e.get('hooks', [])): cur += L; added += 1
for e in [e for L in h.values() for e in L]:
    for x in e.get('hooks', []):
        if 'hub-hook.sh wait' in x.get('command', '') and x.get('timeout', 0) < 86400: x['timeout'] = 86400 # older installs had 3600, so waiting stopped after an hour
json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print(added)
PY
)
elif command -v node >/dev/null 2>&1; then
  N=$(node - "$S" <<'JS'
const fs = require('fs'), p = process.argv[2];
const d = fs.existsSync(p) && fs.statSync(p).size ? JSON.parse(fs.readFileSync(p, 'utf8')) : {};
const h = (d.hooks ||= {});
const c = (k = {}) => ({ type: 'command', command: 'sh ~/.claude/hub-hook.sh', timeout: 5, ...k });
const w = { type: 'command', command: 'sh ~/.claude/hub-hook.sh wait', asyncRewake: true, timeout: 86400 };
const want = { SessionStart: [{ hooks: [c(), w] }], UserPromptSubmit: [{ hooks: [c()] }], PostToolUse: [{ matcher: '', hooks: [c({ async: true })] }],
  Stop: [{ hooks: [c({ timeout: 10 }), w] }], SessionEnd: [{ hooks: [c()] }] };
let added = 0;
for (const [ev, L] of Object.entries(want)) { const cur = (h[ev] ||= []); if (!cur.some((e) => (e.hooks || []).some((x) => String(x.command || '').includes('hub-hook.sh')))) { cur.push(...L); added++; } }
for (const L of Object.values(h)) for (const e of L) for (const x of e.hooks || []) if (String(x.command || '').includes('hub-hook.sh wait') && (x.timeout || 0) < 86400) x.timeout = 86400;
fs.writeFileSync(p, JSON.stringify(d, null, 2));
console.log(added);
JS
)
else
  t "python·node가 없어 settings.json을 못 고쳤습니다. 저장소 docs/claude-integration.md의 훅 설정을 직접 넣으세요." "No python or node here, so settings.json was not changed. Add the hooks by hand: docs/claude-integration.md in the repository."; exit 1
fi
if [ "$N" = 0 ]; then t "훅 이미 있음" "Hooks already there"; else t "훅 ${N}종 추가" "Added $N hooks"; fi

# 4) check that the saved token really works
. "$D/ai-hub.env"
if printf 'header = "Authorization: Bearer %s"\n' "$AI_HUB_TOKEN" | curl -fs -o /dev/null -K - "$URL/api/todos?txt=1"; then t "허브 연결 확인됨" "Connected to the hub"; else t "토큰으로 허브에 못 들어갑니다. ~/.claude/ai-hub.env를 지우고 다시 실행하세요" "The hub does not accept the token. Delete ~/.claude/ai-hub.env and run this again"; exit 1; fi
echo
t "끝. 이제 이 기기에서 새로 켜는 Claude 세션이 허브에 \"[$M] 폴더\" 이름으로 뜹니다(이미 켜진 세션은 다시 시작)." "Done. Claude sessions you start on this machine now show up in the hub as \"[$M] folder\" (restart the ones already open)."
