# MaruDeck

**A free tool you install on your own computer or server to watch, instruct and share files with many Claude Code sessions from one page.**
[한국어](README.md)

> License: [MIT](LICENSE)

![map and chat](docs/images/map.en.png)
Made-up example data. Try it yourself: `npm ci && node test/demo.mjs en`

When you run several Claude Code sessions with different jobs (PM, dev, ops, design…) on several machines, it gets hard to tell who is doing what, who handed work to whom, and where something is stuck. MaruDeck collects the signals each session's Claude Code **hooks** send, shows them on one page, and lets you **send instructions** to a session from the browser, receive **to-dos** a session needs from you, and pass **files** around.

- **Map**: session cards and the work moving between them (instructions, hand-offs, reports)
- **Chat**: your conversation with the selected session (PM by default), attachments, `@tool` mentions
- **Progress**: one line per job (sent / in progress / done) and estimated token usage per session
- **To-do**: things a session needs from you (approvals, questions, logins…). Answer and the session continues. Approving only works from the signed-in page
- **Work board**: T-numbered tasks sessions hand each other, updated by one-line `@task` / `@done` messages; the PM reads only what changed
- **Session cards**: now / decided / todo / key files per session; "refresh" hands a long conversation over to a fresh session with the same name and folder
- **Files**: folders, previews, drag-and-drop upload, move, expiring share links, 30-day trash
- **Tools**: write down how-tos and commands once, attach them to instructions
- **`marudeck` CLI**: set up the hub, install hooks, and start / wake / stop background sessions that carry a role (CLAUDE.md)

## Quick start

You need **Node.js 22.13+**, **git**, **curl** and **Claude Code** (on Windows, run this in Git Bash).

```sh
curl -fsSL https://raw.githubusercontent.com/gosky2/marudeck/main/install.sh | sh
```

This downloads to `~/marudeck`, puts `marudeck` in `~/.local/bin` (no sudo), starts the hub, and merges the hooks into `~/.claude/settings.json` (keeping a backup). It prints the web password once. Run the same line again to update. For the manual steps see [install](docs/install.md).

```sh
claude auth login           # if you have not signed in yet
marudeck session add pm --role pm --trust   # PM session in the background (~/marudeck-sessions/pm); Claude asks once to trust a new folder
marudeck session add api --role dev --dir ~/code/my-api
marudeck doctor                # checks everything
```

Open http://localhost:4200, log in with the password the installer printed, and tell the PM what you need in the chat. The PM hands work to the other sessions.

With Docker (no Node.js on the machine needed): see [install](docs/install.md#docker).

Other machines: make the hub reachable (`PUBLIC_URL` and `HOST` in `.env`, ideally behind HTTPS), run the one-liner from `marudeck join-command` on that machine, and approve its code in the hub's to-do tab.

## Docs

The detailed docs are in Korean, each with an English summary at the top: [install](docs/install.md), [usage](docs/usage.md), [concepts](docs/concepts.md), [work board](docs/tasks.md), [architecture](docs/architecture.md), [Claude integration](docs/claude-integration.md), [security](docs/security.md), [FAQ](docs/faq.md), [contributing](CONTRIBUTING.md), [changelog](CHANGELOG.md), [third-party licenses](THIRD_PARTY_LICENSES.md).

## Status

0.1 — the first public cut of a hub one person used to run sessions across their own machines, now generalized. The web page is in English and Korean (it follows your browser; a button switches it). What the hub writes to sessions, the role files and the script that connects a machine are in both languages too, set on install from your computer's language (`marudeck init --lang en|ko`). MaruDeck used to be called AI Hub; existing installs keep working after an update ([changelog](CHANGELOG.md)). There is no desktop or mobile app yet (use the browser or "add to home screen").

This is a community tool, not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic.
