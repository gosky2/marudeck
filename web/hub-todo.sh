#!/bin/sh
#ko MaruDeck '할 일': 세션이 사용자에게 맡기는 일(보안, 꼭 승인받을 것, 사용자가 직접 해야 할 것)을 허브 '내 할 일'에 올림
#ko 사용자가 체크하면 이 세션에 "[허브 할 일 #N 완료] … 이어서 진행하세요"가 지시로 들어옴
#ko   sh hub-todo.sh add [--approve] "할 일 한 줄" ["자세한 설명(마크다운)"] ["확인"]
#ko        --approve: 승인 요청(진행/거절, 결과가 "[허브 승인 #N 진행|거절] …"로 옴. 거절이면 하지 말 것)
#ko        옵션이 없으면 "승인…", "확인…"으로 시작하는 글은 승인으로 봄. 나머지는 사용자가 할 일(했어요/필요 없음)
#ko        확인(맞으면 이미 해결된 것으로 보고 자동으로 뺌, 명령은 안 됨):
#ko        'contains:~/.claude/settings.json|hub-hook.sh'(파일에 글자) / 'exists:~/.ssh/id_ed25519'(파일 있음, 이 컴퓨터가 5분마다 봄)
#ko        'hub:seen:PC'(PC에서 훅 신호가 오면, 서버가 봄)
#ko   sh hub-todo.sh ask "질문 한 줄" [--choices "*추천 답|다른 답"] [--detail "왜 묻는지, 무엇이 바뀌는지"]
#ko        허브 '내 할 일'에 뜸(* = 추천). 답은 "[허브 질문 #N 답] …"으로 이 세션에 옴. 기다리는 동안 다른 일을 계속할 것
#ko        비밀번호, 키, 인증번호를 묻지 말 것. 할지 말지 승인은 add --approve
#ko   sh hub-todo.sh show <번호>  허브 기록 보기: 결정, 시각, 누른 곳(로그인한 화면인지), 세션에 전달된 때
#ko   sh hub-todo.sh kind <번호> approve|do   종류 바꾸기
#ko   sh hub-todo.sh check <번호> "확인"   이미 올린 할 일에 확인 붙이기
#ko   sh hub-todo.sh ls          아직 안 한 것
#ko   sh hub-todo.sh drop <번호>  필요 없어진 것 거둬들이기('세션이 거둬들임'으로 남음. 진행·거절은 사용자만 화면에서)
#en MaruDeck to-dos: what a session needs from the user (security, approvals, things only a person can do) goes to "To-do" in the hub
#en When the user checks it off, this session gets "[Hub to-do #N done] ... Carry on." as an instruction
#en   sh hub-todo.sh add [--approve] "one line" ["details (markdown)"] ["check"]
#en        --approve: ask for approval (go ahead / reject; the result arrives as "[Hub approval #N go ahead|rejected] ...". If rejected, do not do it)
#en        without an option, text starting with "Approve" or "Confirm" counts as an approval, anything else is a to-do (done / not needed)
#en        check (if true the to-do is already solved and is removed; commands are not allowed):
#en        'contains:~/.claude/settings.json|hub-hook.sh' (text in a file) / 'exists:~/.ssh/id_ed25519' (file exists; this machine looks every 5 minutes)
#en        'hub:seen:PC' (a hook signal arrives from PC; the server looks)
#en   sh hub-todo.sh ask "question" [--choices "*recommended|other"] [--detail "why you ask and what it changes"]
#en        shows in "To-do" (* = recommended). The answer arrives as "[Hub question #N answer] ...". Keep working on something else meanwhile
#en        never ask for passwords, keys or codes. For yes/no permission use add --approve
#en   sh hub-todo.sh show <number>  the hub's record: decision, time, where it was pressed (signed-in page or not), when the session got it
#en   sh hub-todo.sh kind <number> approve|do   change the kind
#en   sh hub-todo.sh check <number> "check"   add a check to an existing to-do
#en   sh hub-todo.sh ls          open items
#en   sh hub-todo.sh drop <number>  withdraw one you no longer need (recorded as withdrawn by the session; only the user can approve or reject, on the page)
set -e
[ -f "$HOME/.claude/ai-hub.env" ] && . "$HOME/.claude/ai-hub.env"
HL="${AI_HUB_LANG:-en}" # language of the messages: en or ko
t() { if [ "$HL" = ko ]; then printf '%s\n' "$1"; else printf '%s\n' "$2"; fi; }
die() { t "$1" "$2" >&2; exit 1; }
usage() { sed -n "s/^#$HL \{0,1\}//p" "$0"; exit 2; }
[ -n "$AI_HUB_TOKEN" ] || die "~/.claude/ai-hub.env에 AI_HUB_TOKEN이 없습니다(marudeck hook install 또는 join.sh로 만듦)" "AI_HUB_TOKEN is missing in ~/.claude/ai-hub.env (create it with marudeck hook install or join.sh)"
# A token in a curl argument is visible to other accounts through ps, so it goes through a file only you can read (600; stdin carries the body). Rewritten when ai-hub.env changes
AUTH="$HOME/.claude/.hub-auth"; AL="header = \"Authorization: Bearer $AI_HUB_TOKEN\""
[ "$(cat "$AUTH" 2>/dev/null)" = "$AL" ] || (umask 077; printf '%s\n' "$AL" > "$AUTH.$$" && mv -f "$AUTH.$$" "$AUTH")
API="${AI_HUB_URL:-http://localhost:4200}/api/todos"
M="${AI_HUB_MACHINE:-$(hostname)}"
# No non-ASCII in curl arguments: curl in Git Bash on Windows re-encodes them. The body goes through stdin (@-), the machine name header as %XX
MH=$(printf '%s' "$M" | od -An -tx1 -v | tr -d ' \n' | sed 's/\(..\)/%\1/g')
# JSON string (quotes, backslashes, newlines, tabs)
js() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g; s/	/\\t/g' | awk 'BEGIN{ORS=""} NR>1{print "\\n"} {print}'; }
SID=$(printf '%s' "${CLAUDE_CODE_SESSION_ID:-}" | tr -cd 'A-Za-z0-9-') # so the answer comes back to this session
post() { curl -f -sS -X POST -K "$AUTH" -H "X-Hub-Machine: $MH" ${SID:+-H "X-Hub-Session: $SID"} -H "Content-Type: application/json; charset=utf-8" --data-binary @- "$1"; echo; }
case "$1" in
  add)
    shift; K=
    if [ "$1" = --approve ]; then K=approve; shift; elif [ "$1" = --do ]; then K=do; shift; fi
    [ -n "$1" ] || die '할 일 내용을 적으세요: sh hub-todo.sh add [--approve] "…"' 'Write the to-do: sh hub-todo.sh add [--approve] "..."'
    printf '{"text":"%s","detail":"%s","check":"%s","kind":"%s"}' "$(js "$1")" "$(js "${2:-}")" "$(js "${3:-}")" "$K" | post "$API" ;;
  ask)
    shift; Q=$1; [ -n "$Q" ] || die '질문을 적으세요: sh hub-todo.sh ask "…" --choices "*가|나" --detail "…"' 'Write the question: sh hub-todo.sh ask "..." --choices "*a|b" --detail "..."'; shift; CH=; DE=
    [ -n "$SID" ] || die '답을 받을 세션을 모릅니다. Claude Code 세션 안에서 실행하세요' 'No session to send the answer to. Run this inside a Claude Code session'
    while [ $# -gt 0 ]; do case "$1" in --choices) CH=${2:-} ;; --detail) DE=${2:-} ;; *) die "모르는 옵션: $1" "Unknown option: $1" ;; esac; shift; [ $# -gt 0 ] && shift; done
    printf '{"kind":"ask","text":"%s","choices":"%s","detail":"%s"}' "$(js "$Q")" "$(js "$CH")" "$(js "$DE")" | post "$API" ;;
  kind) printf '{"kind":"%s"}' "$3" | post "$API/$2/kind" ;;
  drop) printf '{}' | post "$API/$2/drop" ;;
  check) printf '{"check":"%s"}' "$(js "$3")" | post "$API/$2/check" ;;
  show) N=$(printf '%s' "${2#\#}" | tr -cd 0-9); [ -n "$N" ] || die '번호를 적으세요: sh hub-todo.sh show 136' 'Give a number: sh hub-todo.sh show 136'
    curl -f -sS -K "$AUTH" "$API/$N" ;;
  ls) curl -f -sS -K "$AUTH" "$API?txt=1" ;;
  *) usage ;;
esac
