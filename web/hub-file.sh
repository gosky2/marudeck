#!/bin/sh
# Uses the token in ~/.claude/ai-hub.env (AI_HUB_TOKEN, AI_HUB_MACHINE), like hub-hook.sh
#ko MaruDeck 파일 서버 명령줄
#ko   sh hub-file.sh put <로컬 파일> [원격 경로]   올리기(원격 경로 없으면 파일 이름 그대로, '폴더/'로 끝나면 그 폴더에)
#ko   sh hub-file.sh get <원격 경로> [로컬 파일]   받기(로컬 없으면 지금 폴더에 같은 이름)
#ko   sh hub-file.sh ls [경로 앞부분]              목록(크기, 올린 시각 UTC, 올린 컴퓨터, 경로)
#ko   sh hub-file.sh rm <원격 경로>                지우기(휴지통으로, 30일 뒤 비움)
#ko   sh hub-file.sh trash                         휴지통 목록(번호, 크기, 남은 날, 지운 사람, 경로)
#ko   sh hub-file.sh restore <번호>                휴지통에서 원래 자리로 되돌리기
#ko   sh hub-file.sh url <원격 경로>               화면(로그인)에서 여는 주소
#ko   sh hub-file.sh share <원격 경로> [시간]      로그인 없이 받는 공유 링크(기본 24시간, 최대 168)
#en MaruDeck file server from the command line
#en   sh hub-file.sh put <local file> [remote path]   upload (no remote path = same name; ending in 'folder/' = into that folder)
#en   sh hub-file.sh get <remote path> [local file]   download (no local file = same name in this folder)
#en   sh hub-file.sh ls [path prefix]                 list (size, upload time UTC, machine, path)
#en   sh hub-file.sh rm <remote path>                 delete (goes to the trash, emptied after 30 days)
#en   sh hub-file.sh trash                            list the trash (number, size, days left, deleted by, path)
#en   sh hub-file.sh restore <number>                 put it back where it was
#en   sh hub-file.sh url <remote path>                address to open on the page (signed in)
#en   sh hub-file.sh share <remote path> [hours]      share link that needs no sign-in (24 hours by default, 168 at most)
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
API="${AI_HUB_URL:-http://localhost:4200}/api/files"
M="${AI_HUB_MACHINE:-$(hostname)}"
BY=$(printf '%s' "${CLAUDE_CODE_SESSION_ID:-}" | tr -cd 'A-Za-z0-9-') # shown as 'deleted by' in the trash
MH=$(printf '%s' "$M" | od -An -tx1 -v | tr -d ' \n' | sed 's/\(..\)/%\1/g') # machine name header as %XX (curl on Windows re-encodes non-ASCII arguments)
# path as %XX (non-ASCII, spaces), '/' stays
enc() { printf '%s' "$1" | od -An -tx1 -v | tr -d ' \n' | sed 's/\(..\)/%\1/g; s/%2f/\//g'; }
c() { curl -f -sS -K "$AUTH" -H "X-Hub-Machine: $MH" ${BY:+-H "X-Hub-By: $BY"} "$@"; }

case "$1" in
  put)
    [ -f "$2" ] || die "올릴 파일이 없습니다: $2" "No such file to upload: $2"
    R="${3:-$(basename "$2")}"; case "$R" in */) R="$R$(basename "$2")";; esac
    c -# -T "$2" "$API/$(enc "$R")"; echo ;;
  get)
    [ -n "$2" ] || die "받을 경로를 적으세요" "Give the remote path to download"
    c -# -o "${3:-$(basename "$2")}" "$API/$(enc "$2")"; echo "-> ${3:-$(basename "$2")}" ;;
  ls) c "$API?txt=1&prefix=$(enc "$2")" ;;
  rm) [ -n "$2" ] || die "지울 경로를 적으세요" "Give the remote path to delete"; c -X DELETE "$API/$(enc "$2")"; echo ;;
  trash) c "${API%/files}/trash?txt=1" ;;
  restore) case "$2" in ''|*[!0-9]*) die "되돌릴 번호를 적으세요(sh hub-file.sh trash)" "Give the number to restore (sh hub-file.sh trash)" ;; esac
    c -X POST -H 'Content-Type: application/json' -d "{\"restore\":[$2]}" "${API%/files}/trash"; echo ;;
  url) echo "$API/$(enc "$2")" ;;
  share) [ -n "$2" ] || die "공유할 경로를 적으세요" "Give the remote path to share"
    L=$(c -X POST "$API/$(enc "$2")?share=${3:-24}" | sed -n 's/.*"link":"\([^"]*\)".*/\1/p'); [ -n "$L" ] || exit 1; echo "$API/$L" ;;
  *) usage ;;
esac
