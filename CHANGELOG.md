# Changelog

## [Unreleased]

### Changed
- Introduction site: the page is now one night on a ship's deck. Sessions are lanterns, the approval in the scene can be pressed, and the night turns to dawn as you scroll. No libraries; it draws a still picture when the system asks for reduced motion.
- `marudeck hook uninstall` says where the backup of `settings.json` is, instead of a count that did not match the one from install.

## [0.1.2] - 2026-12-23

### Renamed
- AI Hub is now **MaruDeck** (maru: the wooden floor where everyone gathers in a Korean house; deck: where a ship is run from). The command is `marudeck` and the repository is `gosky2/marudeck`; the old address redirects.
- Nothing to do on an existing install: after `git pull` (or running `install.sh`) your data, password, hooks and connected machines stay as they are. The `aihub` command from `npm link`, `aihub.config.json`, `.aihub/` and `AIHUB_*` variables keep working. `~/.claude/ai-hub.env`, `AI_HUB_*` and the `hub-*.sh` script names did not change.

### Added
- `install.sh`: one-line install and update without sudo.
- Trash: deleted and overwritten files are kept for 30 days. "휴지통" in the files tab, `hub-file.sh trash` / `restore <n>`.
- Questions with choices from a session to the user: `hub-todo.sh ask "…" --choices "*a|b"`. `hub-todo.sh show <n>` tells what was decided and when it was delivered.
- English as well as Korean. The web page follows the browser language and has a button. What the hub writes to sessions, the scripts, role files and the join script follow `HUB_LANG` in `.env` (`en` or `ko`), set on install from your computer's language; change it with `marudeck init --lang en|ko`.
- `hub-ask.sh`: a session can write to a session on another machine through the hub; the receiver sees who sent it and that it is not a user instruction.
- Session names set with `/rename` or `--name` show up in the hub, plus one line of recent tool activity.
- `test/demo.mjs`: a throwaway hub with made-up data. `site/`: the introduction site.

### Changed
- Answers and approvals are delivered before other queued instructions, several at once; late ones are reported to the PM once.
- Messages the hub writes itself (wake requests, notices) are no longer labelled as user instructions.
- `marudeck start` stops with a clear message when something else already answers on the port.

### Fixed
- Running the hook install again no longer overwrites the backup of your original `~/.claude/settings.json`.
- Files moved earlier no longer capture a new file uploaded at the old path; file names with control characters or only spaces are refused.
- Docker: a `PORT` other than 4200 in `.env` made the container unreachable.
- Long session names, long commands and the full-message window no longer break the layout; a hub file path in a message opens the file.

### Security
- Approving, ticking and answering work only from the signed-in page. A session token can only withdraw its own request.
- `ws` 8.18.0 → 8.23.4 (three advisories: memory disclosure, two memory exhaustion).

## [0.1.1] - 2026-11-24

### Added
- Work board (T-numbered tasks: owner, state todo/doing/block/done, done-when, result, paths): `~/.claude/hub-task.sh new|start|done|block|ask|ls|digest`, `aihub task …`, API `/api/tasks` with `since`, a "작업" tab with a changed-since-last-view badge. The to-do tab is now "내 할 일" (user to-dos) to keep the two apart.
- One-line message format `@task T12 → session | priority / goal / done-when / report` and `@done|@block|@ask T12 | result | where | left`: the hub updates the board from session messages and shows them as cards.
- The same message sent twice by one session through two routes (name and bridge address) within two minutes is shown once.
- Session cards (now / decided / todo / files) and "refresh" (web button after confirmation, or `aihub session refresh`): the session updates its card and runs `hub-task.sh handoff`, which starts a fresh background session with the same name and folder and hands it the card; the hub moves name, queued instructions, to-dos, card and task ownership over.
- Context bar per session (last request's context / 200k, 1M for `[1m]` models) with a refresh hint past 75%.
- Default `model` / `effort` per role in `roles/roles.json`, applied by `session add` and `wake`; `role add --model --effort`.
- Role rules for the work board and message format (`roles/_base.md`, `roles/pm.md`), docs/tasks.md.

### Security
- The hook and helper scripts passed the hub token as a curl argument, so other local accounts on the same machine could read it with `ps`. It now goes through `~/.claude/.hub-auth` (mode 600). Run the join command again on each machine to get the new scripts, and rotate the token if other people have accounts there.

## [0.1.0] - 2026-11-24

First public cut, generalized from a private single-user hub.

### Added
- Hub server (Node 22, `node:sqlite`, `ws`): session state from Claude Code hooks, instruction queue with long-poll delivery, to-dos with approve/reject and auto-checks, file server with share links, tools, token usage estimates, device pairing with per-device tokens.
- Web page: map, chat (attachments, `@tool`), files (preview, drag-and-drop upload, context menu, move), to-do, progress, agents and tools panels.
- `aihub` CLI: `init`, `start`/`stop` (node or `--docker`), `status`, `doctor`, `hook install|uninstall`, `join-command`, `session add|list|send|wake|stop|rm` (Claude Code background sessions with a role), `role list|show|add`, `tool list|add|rm`.
- Role templates: shared rules (`roles/_base.md`: no bypassing permission checks, production/external actions only on explicit instruction, no secrets) and `pm`, `dev`, `ops`, `design`, `video`, `docs`.
- Docs (Korean with English summaries), README in Korean and English, CI (lint, tests, gitleaks), Dockerfile and compose file.

### Changed (from the private hub)
- All hosts, paths, names and project folders removed; everything is configured through `.env` / `aihub.config.json`, defaulting to `http://localhost:4200`.
- Server listens on `127.0.0.1` by default; `Secure` cookie only on https/localhost; cookie path defaults to `/`.
- Hook and join scripts are served with the hub's own `PUBLIC_URL` filled in.
- "Today" for token usage follows the server time zone.

### Removed
- The desktop/mobile app wrapper and its signing/upload scripts (personal), and personal operating notes.
