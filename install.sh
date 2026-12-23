#!/bin/sh
# AI Hub installer for the machine that runs the hub (macOS, Linux, Git Bash on Windows). No sudo.
#   curl -fsSL https://raw.githubusercontent.com/gosky2/ai-hub/main/install.sh | sh
# Puts the code in ~/ai-hub, an `aihub` command in ~/.local/bin, starts the hub on http://localhost:4200 and
# adds the hub hooks to ~/.claude/settings.json (a backup is kept next to it). Run it again to update.
# Settings: AIHUB_DIR (folder), AIHUB_PORT (port, first install only), AIHUB_REPO (git address)
set -eu
main() { # wrapped in a function so a half-downloaded script does nothing
  DIR=${AIHUB_DIR:-$HOME/ai-hub} REPO=${AIHUB_REPO:-https://github.com/gosky2/ai-hub.git} BIN=$HOME/.local/bin
  need() { command -v "$1" >/dev/null 2>&1 || { echo "ai-hub: $1 is required. $2" >&2; exit 1; }; }
  need git "Install git first."; need curl "Install curl first (the hooks use it)."; need npm "Install Node.js 22.13+ from https://nodejs.org"
  need node "Install Node.js 22.13+ from https://nodejs.org"
  node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' || { echo "ai-hub: Node.js 22.13 or newer is required (found $(node -v)). https://nodejs.org" >&2; exit 1; }

  if [ -d "$DIR/.git" ]; then echo "Updating $DIR"; git -C "$DIR" pull --ff-only --quiet
  elif [ -e "$DIR" ]; then echo "ai-hub: $DIR exists and is not an ai-hub checkout. Set AIHUB_DIR to another folder." >&2; exit 1
  else echo "Downloading to $DIR"; git clone --quiet --depth 1 "$REPO" "$DIR"; fi
  (cd "$DIR" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)

  mkdir -p "$BIN"
  printf '#!/bin/sh\nexec node "%s/cli/aihub.mjs" "$@"\n' "$DIR" > "$BIN/aihub"; chmod +x "$BIN/aihub"
  hub() { "$BIN/aihub" "$@"; }
  if [ -f "$DIR/.env" ]; then hub init >/dev/null; else hub init ${AIHUB_PORT:+--port "$AIHUB_PORT"}; fi # on updates: only adds settings that are new
  hub stop >/dev/null; hub start; hub hook install
  echo; hub doctor || true
  case ":$PATH:" in *":$BIN:"*) ;; *) echo; echo "Add this to your shell profile so that \`aihub\` works: export PATH=\"$BIN:\$PATH\"" ;; esac
  echo; echo "Next: aihub session add pm --role pm --trust"
}
main
