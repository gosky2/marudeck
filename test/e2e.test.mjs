// End to end: copy the repo to a temp dir, `marudeck init` → `start` → `hook install` (into a temp ~/.claude) →
// send a hook event → `session add` with a stub `claude` → `session list` → `tool add/list/rm` → `stop`.
// Needs Node 22.13+ and the ws dependency installed (npm ci).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'marudeck-e2e-'));
const repo = path.join(tmp, 'repo'), home = path.join(tmp, 'home'), claudeDir = path.join(home, '.claude'), ws = path.join(tmp, 'ws');
for (const p of ['server', 'web', 'cli', 'roles', 'package.json', '.env.example', 'marudeck.config.example.json']) fs.cpSync(path.join(SRC, p), path.join(repo, p), { recursive: true });
fs.symlinkSync(path.join(SRC, 'node_modules'), path.join(repo, 'node_modules'));
// stub claude: records its args and cwd, prints a background id like the real one
const stub = path.join(tmp, 'claude');
fs.writeFileSync(stub, `#!/bin/sh\nprintf '%s\\n' "$PWD :: $*" >> "${tmp}/claude.log"\ncase "$PWD" in *untrusted*) echo 'Workspace not trusted. Run claude there once.' >&2; exit 1;; esac\ncase "$1" in\n  agents) echo '[]';;\n  --version) echo '9.9.9 (stub)';;\n  *) echo 'started 1a2b3c4d';;\nesac\n`, { mode: 0o755 });
const port = 4300 + Math.floor(Math.random() * 500);
const env = { ...process.env, HOME: home, USERPROFILE: home, MARUDECK_CLAUDE_DIR: claudeDir, MARUDECK_CLAUDE_BIN: stub, MARUDECK_MACHINE: 'testbox', LC_ALL: 'en_US.UTF-8' };
let korean = false;
const marudeck = (...a) => {
  const r = spawnSync(process.execPath, [path.join(repo, 'cli/marudeck.mjs'), ...a], { cwd: repo, env, encoding: 'utf8' });
  if (!korean) assert.doesNotMatch(r.stdout + r.stderr, /[가-힣]/, a.join(' '));
  return { code: r.status, out: r.stdout + r.stderr };
};

test('init → start → hooks → sessions → tools → stop', async (t) => {
  t.after(() => { marudeck('stop'); fs.rmSync(tmp, { recursive: true, force: true }); });

  let r = marudeck('init', '--port', String(port), '--workspace', ws);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Web password: \S{12,}/);
  assert.equal(fs.statSync(path.join(repo, '.env')).mode & 0o777, 0o600);
  assert.match(marudeck('init').out, /already exists/); // second run keeps secrets

  r = marudeck('start'); assert.equal(r.code, 0, r.out); assert.match(r.out, /hub started/);
  assert.match(marudeck('start').out, /already running/);

  fs.mkdirSync(claudeDir, { recursive: true }); fs.writeFileSync(path.join(claudeDir, 'settings.json'), '{"model":"mine"}');
  r = marudeck('hook', 'install'); assert.equal(r.code, 0, r.out);
  const settings = JSON.parse(fs.readFileSync(path.join(claudeDir, 'settings.json'), 'utf8'));
  assert.equal(Object.keys(settings.hooks).length, 5);
  assert.match(fs.readFileSync(path.join(claudeDir, 'ai-hub.env'), 'utf8'), new RegExp(`AI_HUB_URL=http://localhost:${port}`));
  assert.match(marudeck('hook', 'install').out, /already present/);
  assert.equal(fs.readFileSync(path.join(claudeDir, 'settings.json.bak-ai-hub'), 'utf8'), '{"model":"mine"}'); // a second install keeps the original backup

  // the installed hook script talks to the hub: a SessionStart from a folder named "pm" becomes "[testbox] PM"
  fs.mkdirSync(path.join(ws, 'pm'), { recursive: true });
  const hook = spawnSync('sh', [path.join(claudeDir, 'hub-hook.sh')], { env, input: JSON.stringify({ hook_event_name: 'SessionStart', session_id: 'abc-123', cwd: path.join(ws, 'pm'), source: 'startup' }), encoding: 'utf8' });
  assert.equal(hook.status, 0, hook.stderr);

  r = marudeck('session', 'add', 'pm', '--role', 'pm'); assert.equal(r.code, 0, r.out);
  assert.match(r.out, /started "\[testbox\] pm".*id 1a2b3c4d/s);
  const md = fs.readFileSync(path.join(ws, 'pm', 'CLAUDE.md'), 'utf8');
  assert.match(md, /^# \[testbox\] pm — PM/);
  assert.match(md, /No workarounds/);
  assert.doesNotMatch(md, /\{\{\w+\}\}/);
  const log = fs.readFileSync(path.join(tmp, 'claude.log'), 'utf8');
  assert.doesNotMatch(md + log, /[가-힣]/);
  assert.match(log, new RegExp(`${path.join(ws, 'pm')} :: --bg -n \\[testbox\\] pm --model opus --effort high`)); // role defaults from roles/roles.json
  assert.equal(marudeck('session', 'add', 'pm').code, 1); // no duplicates
  assert.equal(marudeck('session', 'add', 'x', '--role', 'nope').code, 1);
  // re-adding rewrites a CLAUDE.md marudeck wrote, but never the user's own
  assert.equal(marudeck('session', 'add', 'pm', '--role', 'pm', '--force').code, 0);
  fs.mkdirSync(path.join(ws, 'mine'), { recursive: true });
  fs.writeFileSync(path.join(ws, 'mine', 'CLAUDE.md'), '# my own rules\n');
  r = marudeck('session', 'add', 'mine', '--role', 'dev'); assert.equal(r.code, 0, r.out);
  assert.equal(fs.readFileSync(path.join(ws, 'mine', 'CLAUDE.md'), 'utf8'), '# my own rules\n');
  assert.match(fs.readFileSync(path.join(ws, 'mine', 'CLAUDE.marudeck.md'), 'utf8'), /development/);
  // a folder Claude Code does not trust yet: explain how, do not touch Claude's trust settings
  r = marudeck('session', 'add', 'untrusted', '--role', 'dev');
  assert.equal(r.code, 1); assert.match(r.out, /accept the trust question/);

  r = marudeck('session', 'list'); assert.equal(r.code, 0, r.out); assert.match(r.out, /pm\tpm\tstopped/); assert.doesNotMatch(r.out, /untrusted/);
  r = marudeck('status'); assert.match(r.out, /up/); assert.match(r.out, /sessions 1 online/);

  r = marudeck('tool', 'add', 'deploy-dev', '--desc', 'ship to dev', '--how', 'run make dev'); assert.equal(r.code, 0, r.out);
  assert.match(marudeck('tool', 'list').out, /@deploy-dev\s+ship to dev/);
  assert.match(marudeck('tool', 'add', 'deploy-dev', '--desc', 'ship it').out, /updated/);
  assert.match(marudeck('tool', 'rm', 'deploy-dev').out, /removed/);

  // work board: CLI, session script, and an @done line in a session message
  r = marudeck('task', 'new', 'Add /health', '--to', 'pm', '--when', 'test passes'); assert.equal(r.code, 0, r.out); assert.match(r.out, /^T1/);
  const task = (...a) => spawnSync('sh', [path.join(claudeDir, 'hub-task.sh'), ...a], { env: { ...env, CLAUDE_CODE_SESSION_ID: 'abc-123' }, encoding: 'utf8' });
  let ts = task('start', 'T1', 'on it'); assert.equal(ts.status, 0, ts.stderr); assert.match(ts.stdout, /T1 \[doing\]/);
  ts = task('card', '--now', 'adding endpoint', '--todo', 'docs'); assert.equal(ts.status, 0, ts.stderr);
  assert.match(marudeck('card', 'pm').out, /now\s+adding endpoint/);
  const say = (to, message) => spawnSync('sh', [path.join(claudeDir, 'hub-hook.sh')], { env, encoding: 'utf8', input: JSON.stringify({ hook_event_name: 'PostToolUse', session_id: 'abc-123', tool_name: 'SendMessage', tool_input: { to, message } }) });
  say('[testbox] api', '@done T1 | endpoint added | server/health.js | docs');
  say('bridge:session_x', '@done T1 | endpoint added | server/health.js | docs'); // same message, second route
  r = marudeck('task', 'ls'); assert.match(r.out, /T1 \[done\] Add \/health — \[testbox\] PM \| endpoint added · Left: docs \| server\/health\.js/);
  assert.match(marudeck('task', 'digest').out, /T1 \[done\]/);
  assert.match(marudeck('task', 'digest').out, /no changes/);
  assert.equal(marudeck('task', 'done', 'T99').code, 1);

  r = marudeck('role', 'add', 'qa', '--from', 'dev', '--effort', 'medium'); assert.equal(r.code, 0, r.out);
  assert.match(marudeck('role', 'list').out, /^qa\s+opus\s+medium/m);
  
  // Korean hub: roles, first prompt and scripts switch, and a CLAUDE.md written in English is still recognized
  korean = true;
  fs.writeFileSync(path.join(repo, '.env'), fs.readFileSync(path.join(repo, '.env'), 'utf8').replace(/^HUB_LANG=.*\n/m, '')); // an install from before HUB_LANG
  assert.match(marudeck('init', '--lang', 'ko').out, /set HUB_LANG=ko/); assert.doesNotMatch(marudeck('init').out, /HUB_LANG/);
  assert.equal(marudeck('session', 'add', 'pm', '--role', 'pm', '--force').code, 0);
  assert.match(fs.readFileSync(path.join(ws, 'pm', 'CLAUDE.md'), 'utf8'), /우회하지 않습니다/);
  assert.match(fs.readFileSync(path.join(tmp, 'claude.log'), 'utf8'), /CLAUDE\.md를 읽고/);
  marudeck('hook', 'install'); assert.match(fs.readFileSync(path.join(claudeDir, 'ai-hub.env'), 'utf8'), /^AI_HUB_LANG=ko$/m);
  assert.match(task('digest').stdout + task('start').stderr, /작업 번호를 적으세요/);
  assert.equal(marudeck('init', '--lang', 'fr').code, 1);

  r = marudeck('hook', 'uninstall'); assert.equal(r.code, 0, r.out);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(claudeDir, 'settings.json'), 'utf8')).hooks, {});
  assert.match(marudeck('stop').out, /hub stopped/);
});
