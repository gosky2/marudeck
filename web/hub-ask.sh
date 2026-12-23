#!/bin/sh
#ko MaruDeck으로 다른 세션에 지시 넣기. SendMessage가 닿지 않는 다른 컴퓨터 세션에도 감
#ko   sh hub-ask.sh ls                       지시를 받을 수 있는 세션(이름, 컴퓨터, 상태, id)
#ko   sh hub-ask.sh "<세션 이름 또는 id 앞자리>" "<내용>"
#ko 받는 세션에는 첫 줄 '[허브 전달: from-name="<보낸 세션>" …]'이 붙고, 사용자 지시로 표시되지 않음
#ko 대기가 끊긴 세션이면 허브가 깨우기를 부탁함. Claude Code 세션 안에서만 됨(보낸 세션 = CLAUDE_CODE_SESSION_ID)
#en Send an instruction to another session through MaruDeck, also to sessions on other machines that SendMessage cannot reach
#en   sh hub-ask.sh ls                       sessions that can receive (name, machine, state, id)
#en   sh hub-ask.sh "<session name or start of its id>" "<text>"
#en The receiving session sees '[Hub relay: from-name="<sender>" ...]' on the first line; it is not marked as coming from the user
#en If that session is asleep the hub asks another one to wake it. Only works inside a Claude Code session (sender = CLAUDE_CODE_SESSION_ID)
set -e
[ -f "$HOME/.claude/ai-hub.env" ] && . "$HOME/.claude/ai-hub.env"
HL="${AI_HUB_LANG:-en}" # language of the messages: en or ko
t() { if [ "$HL" = ko ]; then printf '%s\n' "$1"; else printf '%s\n' "$2"; fi; }
die() { t "$1" "$2" >&2; exit 1; }
usage() { sed -n "s/^#$HL \{0,1\}//p" "$0"; exit 2; }
[ -n "$AI_HUB_TOKEN" ] || die "~/.claude/ai-hub.env에 AI_HUB_TOKEN이 없습니다(marudeck hook install 또는 join.sh로 만듦)" "AI_HUB_TOKEN is missing in ~/.claude/ai-hub.env (create it with marudeck hook install or join.sh)"
AUTH="$HOME/.claude/.hub-auth"; AL="header = \"Authorization: Bearer $AI_HUB_TOKEN\"" # never a token in curl arguments (visible in ps)
[ "$(cat "$AUTH" 2>/dev/null)" = "$AL" ] || (umask 077; printf '%s\n' "$AL" > "$AUTH.$$" && mv -f "$AUTH.$$" "$AUTH")
URL="${AI_HUB_URL:-http://localhost:4200}"
M="${AI_HUB_MACHINE:-$(hostname)}"
MH=$(printf '%s' "$M" | od -An -tx1 -v | tr -d ' \n' | sed 's/\(..\)/%\1/g') # header as %XX (curl on Windows re-encodes non-ASCII arguments)
SID=$(printf '%s' "${CLAUDE_CODE_SESSION_ID:-}" | tr -cd 'A-Za-z0-9-')
js() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g; s/	/\\t/g' | awk 'BEGIN{ORS=""} NR>1{print "\\n"} {print}'; }
H() { curl -sS -K "$AUTH" -H "X-Hub-Machine: $MH" ${SID:+-H "X-Hub-Session: $SID"} "$@"; }
case "$1" in
  ''|-h|--help) usage ;;
  ls) H -f "$URL/api/hub-ask?txt=1" ;;
  *)
    [ -n "$2" ] || die '내용을 적으세요: sh hub-ask.sh "<세션>" "<내용>"' 'Write the text: sh hub-ask.sh "<session>" "<text>"'
    [ -n "$SID" ] || die "보낸 세션을 몰라 보낼 수 없습니다(CLAUDE_CODE_SESSION_ID 없음). Claude Code 세션 안에서 실행하세요." "Cannot tell which session is sending (no CLAUDE_CODE_SESSION_ID). Run this inside a Claude Code session."
    printf '{"to":"%s","text":"%s"}' "$(js "$1")" "$(js "$2")" | H -X POST -H "Content-Type: application/json; charset=utf-8" --data-binary @- "$URL/api/hub-ask"; echo ;;
esac
