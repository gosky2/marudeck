#!/bin/sh
# Claude Code hook → MaruDeck. If the hub is down Claude is not blocked (always ends in success).
# Settings in ~/.claude/ai-hub.env: AI_HUB_TOKEN=... (required), AI_HUB_MACHINE=PC (default hostname), AI_HUB_URL=... (default http://localhost:4200), AI_HUB_LANG=en|ko
#   sh hub-hook.sh       : sends the hook input (JSON) to the hub. On Stop it adds the last answer from the transcript (chat on the page)
#   sh hub-hook.sh wait  : asyncRewake hook. Waits for an instruction from the hub for this session and exits with 2 to wake the session
[ -f "$HOME/.claude/ai-hub.env" ] && . "$HOME/.claude/ai-hub.env"
[ -n "$AI_HUB_TOKEN" ] || exit 0
t() { if [ "${AI_HUB_LANG:-en}" = ko ]; then printf '%s\n' "$1"; else printf '%s\n' "$2"; fi; }
# A token in a curl argument is visible to other accounts through ps, so it goes through a file only you can read (600; stdin carries the body). Rewritten when ai-hub.env changes
AUTH="$HOME/.claude/.hub-auth"; AL="header = \"Authorization: Bearer $AI_HUB_TOKEN\""
[ "$(cat "$AUTH" 2>/dev/null)" = "$AL" ] || (umask 077; printf '%s\n' "$AL" > "$AUTH.$$" && mv -f "$AUTH.$$" "$AUTH")
URL="${AI_HUB_URL:-http://localhost:4200}"
M="${AI_HUB_MACHINE:-$(hostname)}"
MH=$(printf '%s' "$M" | od -An -tx1 -v | tr -d ' \n' | sed 's/\(..\)/%\1/g') # machine name header as %XX (curl on Windows re-encodes non-ASCII arguments)
# sh hub-hook.sh desc "text" [session id] : one line in the hub about what this session is for. Does not read stdin
# Session id: argument, then CLAUDE_CODE_SESSION_ID (Claude Code gives it to Bash). Without both, the server picks the session on this machine that worked last
if [ "$1" = desc ]; then
  [ -n "$2" ] || { t '설명을 적으세요: sh ~/.claude/hub-hook.sh desc "…"' 'Write a description: sh ~/.claude/hub-hook.sh desc "..."' >&2; exit 1; }
  D=$(printf '%s' "$2" | tr '\n' ' ' | sed 's/\\/\\\\/g; s/"/\\"/g')
  SID=$(printf '%s' "${3:-${CLAUDE_CODE_SESSION_ID:-}}" | tr -cd 'A-Za-z0-9-')
  SJ=; [ -n "$SID" ] && SJ=",\"session\":\"$SID\""
  printf '{"desc":"%s"%s}' "$D" "$SJ" | curl -fsS -m 10 -X POST -K "$AUTH" -H "X-Hub-Machine: $MH" -H 'Content-Type: application/json; charset=utf-8' --data-binary @- "$URL/api/desc"
  echo; exit 0
fi
IN=$(cat)

# Attachments ("[Attachment] Attachments/date/xxxx-name (size)", or the same line in Korean) are saved to ~/.claude/hub-inbox/ and the local path is added, so Claude can Read them.
# A function on purpose: case ... ;; inside $( ... ) is a syntax error in the bash 3.2 that macOS ships as sh, and then the whole hook blocks input with exit 2
fetch_attachments() {
  while IFS= read -r line; do
    printf '%s\n' "$line"
    case "$line" in
      "[Attachment] Attachments/"*) p=${line#\[Attachment\] } ;;
      "[첨부] 첨부/"*) p=${line#\[첨부\] } ;;
      *) continue ;;
    esac
    p=${p% (*}
    case "$p" in
      *..*|*\\*) continue ;; # never leave the inbox folder
    esac
    dest="$HOME/.claude/hub-inbox/$p"; mkdir -p "$(dirname "$dest")"
    q=$(printf '%s' "$p" | od -An -tx1 -v | tr -d ' \n' | sed 's/\(..\)/%\1/g; s/%2f/\//g')
    if curl -sf -m 300 -K "$AUTH" -o "$dest" "$URL/api/files/$q"; then
      if command -v cygpath >/dev/null 2>&1; then dest=$(cygpath -w "$dest"); fi # Windows: a C:\... path that Read understands
      t "  → 받아 둠: $dest (Read로 열어 보세요)" "  → saved: $dest (open it with Read)"
    else
      t "  → 못 받음: sh ~/.claude/hub-file.sh get \"$p\" 로 받으세요" "  → download failed: get it with sh ~/.claude/hub-file.sh get \"$p\""
    fi
  done
}

if [ "$1" = wait ]; then
  S=$(printf '%s' "$IN" | sed -n 's/.*"session_id" *: *"\([^"]*\)".*/\1/p' | head -1)
  [ -n "$S" ] || exit 0
  L="${TMPDIR:-/tmp}/ai-hub-wait-$S"
  # one waiter per session, even though every Stop starts this again
  if [ -f "$L" ] && kill -0 "$(cat "$L" 2>/dev/null)" 2>/dev/null; then exit 0; fi
  echo $$ > "$L"
  # To-dos from this machine whose check is already true are removed from the hub. Once every 5 minutes per machine.
  # A check is one of two fixed forms, never a command (text from the server is not executed): exists:<path>  /  contains:<path>|<text>
  checks() {
    C="${TMPDIR:-/tmp}/ai-hub-checks-$M"
    # an empty or broken time file counts as 0 (several sessions write it at once, and an empty value breaks the arithmetic)
    last=$(cat "$C" 2>/dev/null); case "$last" in ''|*[!0-9]*) last=0;; esac
    [ $(( $(date +%s) - last )) -lt 300 ] && return 0
    date +%s > "$C"
    curl -sf -m 10 -K "$AUTH" -H "X-Hub-Machine: $MH" "$URL/api/todos/checks" | while IFS='	' read -r id chk; do
      [ -n "$id" ] || continue
      ok=1
      case "$chk" in
        exists:*) f=${chk#exists:}; case "$f" in "~/"*) f="$HOME/${f#\~/}";; esac; [ -e "$f" ] && ok=0 ;;
        contains:*) r=${chk#contains:}; f=${r%%|*}; t=${r#*|}; case "$f" in "~/"*) f="$HOME/${f#\~/}";; esac
          [ "$r" != "$f" ] && [ -n "$t" ] && [ -f "$f" ] && grep -qF -- "$t" "$f" 2>/dev/null && ok=0 ;;
      esac
      if [ $ok -eq 0 ]; then
        printf '{"note":"%s"}' "$(t '자동 확인: 이미 해결됨' 'checked automatically: already solved')" | curl -sf -m 10 -X POST -K "$AUTH" -H 'Content-Type: application/json; charset=utf-8' --data-binary @- "$URL/api/todos/$id/drop" >/dev/null || true
      fi
    done
  }
  # a little shorter than the wait hook timeout in the settings (86400 seconds). With an older 3600 Claude Code cuts it off and the next Stop waits again
  end=$(( $(date +%s) + ${AI_HUB_WAIT_SECS:-86000} ))
  while [ "$(date +%s)" -lt "$end" ]; do
    checks
    R=$(curl -sf -m 60 -K "$AUTH" -H "X-Hub-Machine: $MH" "$URL/api/inbox?session=$S&v=3") || { sleep 15; continue; }
    if [ -n "$R" ]; then
      rm -f "$L"
      R=$(printf '%s\n' "$R" | fetch_attachments)
      # What another session or the hub itself sent ([Hub relay: ...]) is never marked as coming from the user: its own first line stays
      case "$R" in
        '[Hub relay: '* | '[허브 전달: '*) printf '%s\n' "$R" >&2 ;;
        *) { t '[MaruDeck에서 사용자가 보낸 지시]' '[Instruction from the user via MaruDeck]'; printf '%s\n' "$R"; } >&2 ;;
      esac
      exit 2
    fi
  done
  rm -f "$L"; exit 0
fi

# Stop: adds the last answer (assistant text after the latest user turn), the model id, the session name and token counts. Without python the input is sent as it is
# Always runs, even when Claude Code already gives the model: only missing fields are filled
if printf '%s' "$IN" | grep -q '"hook_event_name" *: *"Stop"'; then
  PY=; for p in python3 python; do "$p" -c '' 2>/dev/null && PY=$p && break; done # python3 on Windows can be just a link to the Store
  if [ -n "$PY" ]; then
    OUT=$(printf '%s' "$IN" | "$PY" -c "
import json,sys
d=json.loads(sys.stdin.buffer.read().decode('utf-8','replace')); buf=[]; md=None; us={}; last=None; ti=None # read bytes as UTF-8: Python on Windows would decode stdin with the local code page
try:
    for line in open(d.get('transcript_path') or '',encoding='utf-8'):
        try: e=json.loads(line)
        except Exception: continue
        if e.get('type')=='custom-title' and e.get('customTitle'): ti=e['customTitle'] # session name from /rename or --name
        c=(e.get('message') or {}).get('content')
        if e.get('type')=='user':
            if isinstance(c,str) or not any(isinstance(x,dict) and x.get('type')=='tool_result' for x in (c or [])): buf=[]; us={}
        elif e.get('type')=='assistant' and isinstance(c,list):
            md=(e.get('message') or {}).get('model') or md
            u=(e.get('message') or {}).get('usage')
            if isinstance(u,dict): us[(e.get('message') or {}).get('id') or len(us)]=u; last=u
            buf+=[x.get('text','') for x in c if isinstance(x,dict) and x.get('type')=='text']
except Exception: pass
t='\n\n'.join(x for x in buf if x.strip()).strip()
if t and not d.get('last_assistant_message'): d['last_assistant_message']=t[-8000:]
if md and md!='<synthetic>' and not d.get('model'): d['model']=md
if ti: d['hub_title']=str(ti)[:80]
# only the token totals of this turn go to the hub (once per message id), never the transcript. ctx = input of the last request including cache = context size
if us:
    g=lambda u,k: int(u.get(k) or 0)
    d['hub_usage']={'in':sum(g(u,'input_tokens') for u in us.values()),'out':sum(g(u,'output_tokens') for u in us.values()),'cr':sum(g(u,'cache_read_input_tokens') for u in us.values()),'cw':sum(g(u,'cache_creation_input_tokens') for u in us.values()),'ctx':g(last,'input_tokens')+g(last,'cache_read_input_tokens')+g(last,'cache_creation_input_tokens')}
print(json.dumps(d))
" 2>/dev/null) && [ -n "$OUT" ] && IN=$OUT
  fi
fi

# On session start: the first "# heading" of CLAUDE.md in that folder becomes the description (one typed on the page wins)
DH=
if printf '%s' "$IN" | grep -q '"hook_event_name" *: *"SessionStart"'; then
  CW=$(printf '%s' "$IN" | sed -n 's/.*"cwd" *: *"\([^"]*\)".*/\1/p' | head -1 | sed 's/\\\\/\\/g')
  if [ -n "$CW" ] && [ -f "$CW/CLAUDE.md" ]; then
    T=$(sed -n 's/^# *//p' "$CW/CLAUDE.md" | head -1 | cut -c1-120)
    [ -n "$T" ] && DH=$(printf '%s' "$T" | od -An -tx1 -v | tr -d ' \n' | sed 's/\(..\)/%\1/g')
  fi
fi
printf '%s' "$IN" | curl -s -m 3 -o /dev/null -X POST "$URL/api/hook" \
  -K "$AUTH" \
  -H "X-Hub-Machine: $MH" \
  ${DH:+-H "X-Hub-Desc: $DH"} \
  -H "Content-Type: application/json; charset=utf-8" \
  --data-binary @- || true
exit 0
