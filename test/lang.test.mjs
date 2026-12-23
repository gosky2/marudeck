// An English hub (HUB_LANG=en): nothing a session, script or terminal reads is Korean. Uses the real scripts, join.sh included.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const KO = /[가-힣]/, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-lang-')), PORT = 20000 + Math.floor(Math.random() * 2e4), U = `http://127.0.0.1:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (home, id, file, args, input, more = {}) => new Promise((ok) => { // not spawnSync: join.sh waits for this process to approve it
  const c = spawn('sh', [file, ...args], { env: { PATH: process.env.PATH, HOME: home, TMPDIR: home, CLAUDE_CODE_SESSION_ID: id, ...more } });
  let out = ''; c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d)); c.on('close', (code) => ok({ code, out })); c.stdin.on('error', () => {}); c.stdin.end(input || '');
});

test('English hub', async (t) => {
  const srv = spawn(process.execPath, ['--no-warnings', 'server/index.mjs'], { env: { ...process.env, HUB_LANG: 'en', PORT, PUBLIC_URL: U, DB_PATH: `${dir}/hub.db`, FILES_DIR: `${dir}/files`, VIEW_PASSWORD: 'pw', EVENT_TOKEN: 'tok', COOKIE_SECRET: 's', GRACE_MS: 1, POLL_MS: 1, BOOT_MS: 1, LATE_TICK_MS: 200 }, stdio: ['ignore', 'ignore', 'inherit'] });
  t.after(() => { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 50; i++) { try { await fetch(U); break; } catch { await wait(100); } }
  const login = await fetch(`${U}/api/login`, { method: 'POST', body: '{"password":"pw"}' }), cookie = login.headers.get('set-cookie').split(';')[0];
  const web = async (p, body) => { const r = await fetch(`${U}/api/${p}`, { method: body ? 'POST' : 'GET', headers: { cookie }, body: body && JSON.stringify(body) }); return r.json(); };

  // join.sh: ask → approve on the page → token, scripts, hooks
  const home = path.join(dir, 'home'); fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
  const join = path.join(dir, 'join.sh'); fs.writeFileSync(join, await (await fetch(`${U}/join.sh`)).text());
  const joining = sh(home, '', join, ['laptop']);
  let pair; for (let i = 0; i < 50 && !pair; i++) { await wait(100); pair = (await web('todos')).todos[0]; }
  await web(`todos/${pair.id}/done`, {});
  const j = await joining; assert.equal(j.code, 0, j.out); assert.match(j.out, /Added 5 hooks/); assert.match(j.out, /Connected to the hub/); assert.doesNotMatch(j.out, KO);
  assert.match(fs.readFileSync(path.join(home, '.claude/ai-hub.env'), 'utf8'), /^AI_HUB_LANG=en$/m);

  const S = path.join(home, '.claude'), run = async (id, file, ...args) => { const r = await sh(home, id, path.join(S, file), args); assert.doesNotMatch(r.out, KO, `${file} ${args.join(' ')}`); return r.out; };
  const hook = (id, e) => sh(home, id, path.join(S, 'hub-hook.sh'), [], JSON.stringify({ session_id: id, cwd: id === 'pm-1' ? '/w/pm' : `/w/${id}`, ...e }));
  const wake = async (id) => { const r = await sh(home, id, path.join(S, 'hub-hook.sh'), ['wait'], JSON.stringify({ session_id: id }), { AI_HUB_WAIT_SECS: '5' }); assert.equal(r.code, 2, r.out); assert.doesNotMatch(r.out, KO); return r.out; };
  for (const id of ['api', 'web', 'pm-1']) { await hook(id, { hook_event_name: 'UserPromptSubmit', prompt: 'hi' }); await hook(id, { hook_event_name: 'Stop' }); }

  // usage and mistakes of every script
  for (const f of ['hub-todo.sh', 'hub-task.sh', 'hub-file.sh', 'hub-ask.sh']) assert.match(await run('api', f, ...(f === 'hub-ask.sh' ? [] : ['help'])), new RegExp(`sh ${f}`));
  for (const a of [['hub-todo.sh', 'add'], ['hub-todo.sh', 'ask'], ['hub-todo.sh', 'show'], ['hub-task.sh', 'new'], ['hub-task.sh', 'done'], ['hub-task.sh', 'done', 'T99'], ['hub-task.sh', 'handoff'], ['hub-file.sh', 'rm'], ['hub-file.sh', 'restore'], ['hub-file.sh', 'restore', '9'], ['hub-ask.sh', 'nobody', 'x'], ['hub-ask.sh', 'api', 'x'], ['hub-hook.sh', 'desc']]) assert.ok((await run('api', ...a)).trim(), a.join(' '));

  // approvals, to-dos and questions, there and back
  const add = async (...a) => JSON.parse(await run('api', 'hub-todo.sh', ...a)).id;
  const a1 = await add('add', 'Approve the deploy'), a2 = await add('add', '--approve', 'Delete the old logs'), d = await add('add', 'Sign in to the store'), q = await add('ask', 'Which color?', '--choices', '*Blue|Red'), q2 = await add('ask', 'Anything else?');
  assert.match(await run('api', 'hub-todo.sh', 'show', String(a1)), /Approval: Approve the deploy[\s\S]*Decision: none yet/); await run('api', 'hub-todo.sh', 'ls');
  await web(`todos/${a1}/done`, { note: 'only one' }); await web(`todos/${a2}/drop`, {}); await web(`todos/${d}/done`, {}); await web(`todos/${q}/answer`, { text: 'Blue' }); await web(`todos/${q2}/drop`, {});
  const got = await wake('api');
  for (const re of [/^\[Instruction from the user via MaruDeck\]\n\[Hub approval #\d+ go ahead\]/, /Note from the user: only one\nGo ahead\./, /#\d+ rejected\][\s\S]*Do not do it/, /to-do #\d+ done\]/, /Answer from the user: Blue/, /no answer\]/]) assert.match(got, re);
  assert.match(await run('api', 'hub-todo.sh', 'show', String(a1)), /Decision: Approved: only one\n[\s\S]*Pressed on: the hub page, signed in\nDelivered to the session: \d/);
  const w = await add('add', 'No longer needed'); await run('api', 'hub-todo.sh', 'drop', String(w)); assert.match(await run('api', 'hub-todo.sh', 'show', String(w)), /Withdrawn by the session/);

  // session to session: never marked as the user, with this hook or an older Korean-only one
  await run('api', 'hub-ask.sh', '[laptop] web', 'please review'); const relay = await wake('web'); assert.match(relay, /^\[Hub relay: from-name="\[laptop\] api"/); assert.doesNotMatch(relay, /Instruction from the user/);
  await run('api', 'hub-ask.sh', '[laptop] web', 'again'); const old = await (await fetch(`${U}/api/inbox?session=web&v=2`, { headers: { authorization: 'Bearer tok' } })).text(); assert.match(old, /^\[허브 전달: from-name=/);
  await run('api', 'hub-ask.sh', 'ls');

  // work board, card, wrap up and restart, wake-up, attachment, files
  await run('api', 'hub-task.sh', 'new', 'Add /health', '--start'); await run('api', 'hub-task.sh', 'ask', 'T1', 'which port?'); assert.match(await run('api', 'hub-task.sh', 'ls'), /Question: which port\?/); await wait(1100); await run('api', 'hub-task.sh', 'digest'); assert.match(await run('api', 'hub-task.sh', 'digest'), /no changes/);
  await run('api', 'hub-task.sh', 'card', '--now', 'a', '--decided', 'b', '--todo', 'c', '--files', 'd'); assert.match(await run('api', 'hub-task.sh', 'card'), /Doing now: a\nDecided: b/);
  await web('refresh', { key: 'laptop/api' }); assert.match(await wake('api'), /wrap up and restart/);
  const wk = (await web('state')).sessions.find((s) => s.session === 'api').state; if (wk === 'asleep') { await web('wake', { key: 'laptop/api' }); assert.match(await wake('pm-1'), /^\[Hub relay: notice from the hub/); }
  fs.writeFileSync(path.join(dir, 'a.txt'), 'x'); await run('api', 'hub-file.sh', 'put', path.join(dir, 'a.txt'), 'Attachments/1/abcd-a.txt');
  await web('ask', { to: 'laptop/api', text: 'look\n\n[Attachment] Attachments/1/abcd-a.txt (1B)' }); assert.match(await wake('api'), /saved: .*hub-inbox\/Attachments\/1\/abcd-a\.txt/);
  await run('api', 'hub-file.sh', 'rm', 'Attachments/1/abcd-a.txt'); assert.match(await run('api', 'hub-file.sh', 'trash'), /days left/); assert.match(await (await fetch(`${U}/s/abcdef`)).text(), /Link not found/);
});

test('scripts: Korean only next to its English', () => {
  for (const f of fs.readdirSync('web').filter((x) => x.endsWith('.sh'))) {
    const out = spawnSync('sh', ['-c', 'sed -n "s/^#en//p" "$0" | wc -l; sed -n "s/^#ko//p" "$0" | wc -l', `web/${f}`], { encoding: 'utf8' }).stdout.trim().split(/\s+/);
    assert.equal(out[0], out[1], f);
    for (const l of fs.readFileSync(`web/${f}`, 'utf8').split('\n')) if (KO.test(l) && !l.startsWith('#ko')) assert.match(l, /\b(t|die) ["']|\[첨부\\?\]|허브 전달/, `${f}: ${l}`);
  }
});
