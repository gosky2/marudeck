#!/bin/sh
# AI 허브로 다른 세션에 지시 넣기 — Remote Control이 없어 SendMessage가 닿지 않는 다른 컴퓨터 세션에도 감(받는 쪽 hub-hook.sh wait)
#   sh hub-ask.sh ls                       지시를 받을 수 있는 세션(이름·컴퓨터·상태·id)
#   sh hub-ask.sh "<세션 이름 또는 id 앞자리>" "<내용>"
# 받는 세션에는 첫 줄 '[허브 전달: from-name="<보낸 세션>" 세션이 보낸 지시 …]'가 붙음(사용자 지시 표시 없음).
# 대기 끊김이면 허브가 깨우기를 부탁함. Claude Code 세션 안에서만(보낸 세션 = CLAUDE_CODE_SESSION_ID).
set -e
[ -f "$HOME/.claude/ai-hub.env" ] && . "$HOME/.claude/ai-hub.env"
[ -n "$AI_HUB_TOKEN" ] || { echo "~/.claude/ai-hub.env에 AI_HUB_TOKEN이 없습니다" >&2; exit 1; }
AUTH="$HOME/.claude/.hub-auth"; AL="header = \"Authorization: Bearer $AI_HUB_TOKEN\"" # 토큰은 curl 인자로 주지 않음(ps에 보임)
[ "$(cat "$AUTH" 2>/dev/null)" = "$AL" ] || (umask 077; printf '%s\n' "$AL" > "$AUTH.$$" && mv -f "$AUTH.$$" "$AUTH")
URL="${AI_HUB_URL:-http://localhost:4200}"
M="${AI_HUB_MACHINE:-$(hostname)}"
MH=$(printf '%s' "$M" | od -An -tx1 -v | tr -d ' \n' | sed 's/\(..\)/%\1/g') # 한글 헤더는 %XX(윈도우 curl cp949 문제)
SID=$(printf '%s' "${CLAUDE_CODE_SESSION_ID:-}" | tr -cd 'A-Za-z0-9-')
js() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g; s/	/\\t/g' | awk 'BEGIN{ORS=""} NR>1{print "\\n"} {print}'; }
H() { curl -sS -K "$AUTH" -H "X-Hub-Machine: $MH" ${SID:+-H "X-Hub-Session: $SID"} "$@"; }
case "$1" in
  ''|-h|--help) sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
  ls) H -f "$URL/api/hub-ask?txt=1" ;;
  *)
    [ -n "$2" ] || { echo '내용을 적으세요: sh hub-ask.sh "<세션>" "<내용>"' >&2; exit 1; }
    [ -n "$SID" ] || { echo "보낸 세션을 몰라 보낼 수 없습니다(CLAUDE_CODE_SESSION_ID 없음). Claude Code 세션 안에서 실행하세요." >&2; exit 1; }
    printf '{"to":"%s","text":"%s"}' "$(js "$1")" "$(js "$2")" | H -X POST -H "Content-Type: application/json; charset=utf-8" --data-binary @- "$URL/api/hub-ask"; echo ;;
esac
