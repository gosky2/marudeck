#!/bin/sh
# MaruDeck installer for the machine that runs the hub (macOS, Linux, Git Bash on Windows). No sudo.
#   curl -fsSL https://raw.githubusercontent.com/gosky2/marudeck/main/install.sh | sh
# Puts the code in ~/marudeck, a `marudeck` command in ~/.local/bin, starts the hub on http://localhost:4200 and
# adds the hub hooks to ~/.claude/settings.json (a backup is kept next to it). Run it again to update.
# Settings: MARUDECK_DIR (folder), MARUDECK_PORT (port, first install only), MARUDECK_REPO (git address)
set -eu
main() { # wrapped in a function so a half-downloaded script does nothing
  DIR=${MARUDECK_DIR:-$HOME/marudeck} REPO=${MARUDECK_REPO:-https://github.com/gosky2/marudeck.git} BIN=$HOME/.local/bin
  # an install from before the rename (AI Hub) stays where it is, with its data
  if [ -z "${MARUDECK_DIR:-}" ] && [ ! -e "$DIR" ] && [ -f "$HOME/ai-hub/cli/aihub.mjs" ]; then DIR=$HOME/ai-hub; fi
  need() { command -v "$1" >/dev/null 2>&1 || { echo "marudeck: $1 is required. $2" >&2; exit 1; }; }
  need git "Install git first."; need curl "Install curl first (the hooks use it)."; need npm "Install Node.js 22.13+ from https://nodejs.org"
  need node "Install Node.js 22.13+ from https://nodejs.org"
  node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' || { echo "marudeck: Node.js 22.13 or newer is required (found $(node -v)). https://nodejs.org" >&2; exit 1; }

  if [ -d "$DIR/.git" ]; then echo "Updating $DIR"; git -C "$DIR" pull --ff-only --quiet
  elif [ -e "$DIR" ]; then echo "marudeck: $DIR exists and is not a marudeck checkout. Set MARUDECK_DIR to another folder." >&2; exit 1
  else echo "Downloading to $DIR"; git clone --quiet --depth 1 "$REPO" "$DIR"; fi
  (cd "$DIR" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)

  mkdir -p "$BIN"
  printf '#!/bin/sh\nexec node "%s/cli/marudeck.mjs" "$@"\n' "$DIR" > "$BIN/marudeck"; chmod +x "$BIN/marudeck"
  hub() { "$BIN/marudeck" "$@"; }
  [ -f "$DIR/.env" ] || hub init ${MARUDECK_PORT:+--port "$MARUDECK_PORT"}
  hub stop >/dev/null; hub start; hub hook install
  echo; hub doctor || true
  case ":$PATH:" in *":$BIN:"*) ;; *) echo; echo "Add this to your shell profile so that \`marudeck\` works: export PATH=\"$BIN:\$PATH\"" ;; esac
  echo; echo "Next: marudeck session add pm --role pm --trust"
}
main
