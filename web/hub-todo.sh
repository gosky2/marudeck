#!/bin/sh
# AI 허브 '할 일' — 세션이 사용자에게 맡기는 일(보안·꼭 승인받을 것·사용자가 직접 해야 할 것)을 허브 오른쪽 목록에 올림.
# 사용자가 하고 체크하면 이 세션에 "[허브 할 일 #N 완료] … 이어서 진행하세요"가 지시로 들어옴(hub-hook.sh wait 필요).
#   sh hub-todo.sh add [--approve] "할 일 한 줄" ["자세한 설명(마크다운)"] ["확인"]
#        --approve: 승인 요청(허브에 🔐 진행/거절, 결과가 "[허브 승인 #N 진행|거절] …"로 옴 — 거절이면 하지 말 것)
#        옵션이 없으면 "승인…"·"확인…"으로 시작하는 글은 승인으로 봄. 나머지는 사용자가 할 일(했어요/필요 없음)
#   sh hub-todo.sh ask "질문 한 줄" [--choices "*추천 답|다른 답"] [--detail "왜 묻는지, 무엇이 바뀌는지"]
#        허브 '내 할 일'에 뜸(* = 추천). 답은 "[허브 질문 #N 답] …"으로 이 세션에 옴. 기다리는 동안 다른 일을 계속할 것
#        비밀번호·키·인증번호를 묻지 말 것. 할지 말지 승인은 add --approve
#   sh hub-todo.sh show <번호>  허브 기록 보기: 결정, 시각, 누른 곳(로그인한 화면인지), 세션에 전달된 때
#   sh hub-todo.sh kind <번호> approve|do   종류 바꾸기
#        확인(맞으면 이미 해결된 것 → 자동으로 뺌, 명령은 안 됨): 'contains:~/.claude/settings.json|hub-hook.sh'(파일에 글자)
#        'exists:~/.ssh/id_ed25519'(파일 있음, 이 컴퓨터가 5분마다 봄) / 'hub:seen:PC'(PC에서 훅 신호가 오면, 서버가 봄)
#   sh hub-todo.sh check <번호> "확인"   이미 올린 할 일에 붙이기
#   sh hub-todo.sh ls          아직 안 한 것
#   sh hub-todo.sh drop <번호>  필요 없어진 것 거둬들이기('세션이 거둬들임'으로 남음. 진행·거절은 사용자만 화면에서)
set -e
[ -f "$HOME/.claude/ai-hub.env" ] && . "$HOME/.claude/ai-hub.env"
[ -n "$AI_HUB_TOKEN" ] || { echo "~/.claude/ai-hub.env에 AI_HUB_TOKEN이 없습니다(aihub hook install 또는 join.sh로 만듦)" >&2; exit 1; }
# 토큰을 curl 인자로 주면 이 컴퓨터의 다른 계정이 ps로 볼 수 있음 → 나만 읽는(600) 파일로 넘김(표준 입력은 본문이 씀). ai-hub.env가 바뀌면 다시 씀
AUTH="$HOME/.claude/.hub-auth"; AL="header = \"Authorization: Bearer $AI_HUB_TOKEN\""
[ "$(cat "$AUTH" 2>/dev/null)" = "$AL" ] || (umask 077; printf '%s\n' "$AL" > "$AUTH.$$" && mv -f "$AUTH.$$" "$AUTH")
API="${AI_HUB_URL:-http://localhost:4200}/api/todos"
M="${AI_HUB_MACHINE:-$(hostname)}"
# 한글은 curl 인자로 넘기지 않음: 윈도우 Git Bash의 curl은 인자 속 한글을 cp949로 바꿔 보냄 → 본문은 stdin(@-), 기기 이름 헤더는 %XX로
MH=$(printf '%s' "$M" | od -An -tx1 -v | tr -d ' \n' | sed 's/\(..\)/%\1/g')
# JSON 문자열로(따옴표·역슬래시·줄바꿈·탭)
js() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g; s/	/\\t/g' | awk 'BEGIN{ORS=""} NR>1{print "\\n"} {print}'; }
SID=$(printf '%s' "${CLAUDE_CODE_SESSION_ID:-}" | tr -cd 'A-Za-z0-9-') # 답이 맡긴 그 세션으로 돌아가게
post() { curl -f -sS -X POST -K "$AUTH" -H "X-Hub-Machine: $MH" ${SID:+-H "X-Hub-Session: $SID"} -H "Content-Type: application/json; charset=utf-8" --data-binary @- "$1"; echo; }
case "$1" in
  add)
    shift; K=
    if [ "$1" = --approve ]; then K=approve; shift; elif [ "$1" = --do ]; then K=do; shift; fi
    [ -n "$1" ] || { echo '할 일 내용을 적으세요: sh hub-todo.sh add [--approve] "…"' >&2; exit 1; }
    printf '{"text":"%s","detail":"%s","check":"%s","kind":"%s"}' "$(js "$1")" "$(js "${2:-}")" "$(js "${3:-}")" "$K" | post "$API" ;;
  ask)
    shift; Q=$1; [ -n "$Q" ] || { echo '질문을 적으세요: sh hub-todo.sh ask "…" --choices "*가|나" --detail "…"' >&2; exit 1; }; shift; CH=; DE=
    [ -n "$SID" ] || { echo '답을 받을 세션을 모릅니다. Claude Code 세션 안에서 실행하세요' >&2; exit 1; }
    while [ $# -gt 0 ]; do case "$1" in --choices) CH=${2:-} ;; --detail) DE=${2:-} ;; *) echo "모르는 옵션: $1" >&2; exit 1 ;; esac; shift; [ $# -gt 0 ] && shift; done
    printf '{"kind":"ask","text":"%s","choices":"%s","detail":"%s"}' "$(js "$Q")" "$(js "$CH")" "$(js "$DE")" | post "$API" ;;
  kind) printf '{"kind":"%s"}' "$3" | post "$API/$2/kind" ;;
  drop) printf '{}' | post "$API/$2/drop" ;;
  check) printf '{"check":"%s"}' "$(js "$3")" | post "$API/$2/check" ;;
  show) N=$(printf '%s' "${2#\#}" | tr -cd 0-9); [ -n "$N" ] || { echo '번호를 적으세요: sh hub-todo.sh show 136' >&2; exit 1; }
    curl -f -sS -K "$AUTH" "$API/$N" ;;
  ls) curl -f -sS -K "$AUTH" "$API?txt=1" ;;
  *) sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
