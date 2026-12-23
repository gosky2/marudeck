// A throwaway hub filled with made-up sessions, for screenshots and for looking around before installing.
//   node test/demo.mjs [ko|en] [port]     → open the printed address, password: demo. Ctrl+C removes everything.
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const en = process.argv[2] === 'en', PORT = process.argv[3] || '4299', t = (ko, e) => (en ? e : ko);
const root = path.resolve(import.meta.dirname, '..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'marudeck-demo-')), U = `http://localhost:${PORT}`;
const env = { ...process.env, PORT, HOST: '127.0.0.1', PUBLIC_URL: U, DB_PATH: `${dir}/hub.db`, FILES_DIR: `${dir}/files`, VIEW_PASSWORD: 'demo', EVENT_TOKEN: 'demo-token', COOKIE_SECRET: 'demo-secret' };
let srv, stopping = false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function up() {
  srv = spawn(process.execPath, ['--no-warnings', 'server/index.mjs'], { cwd: root, env, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { if (await fetch(U).catch(() => null)) return; await sleep(100); }
  throw new Error('demo hub did not start');
}
const down = () => new Promise((r) => { srv.once('exit', r); srv.kill(); });
const S = { pm: ['laptop', 'PM'], api: ['laptop', 'api'], web: ['desktop', 'web'], docs: ['desktop', 'docs'], deploy: ['server', 'deploy'] };
const name = (k) => `[${S[k][0]}] ${S[k][1]}`;
const head = (k) => ({ authorization: 'Bearer demo-token', 'x-hub-machine': S[k][0], 'x-hub-session': `demo-${k}` });
const call = async (p, h, body, method = 'POST') => { const r = await fetch(U + p, { method, headers: h, body: typeof body === 'string' ? body : JSON.stringify(body) }); if (!r.ok) throw new Error(`${p} ${r.status} ${await r.text()}`); return r; };
const hook = (k, ev, x = {}) => call('/api/hook', head(k), { hook_event_name: ev, session_id: `demo-${k}`, cwd: `/home/me/shop/${S[k][1].toLowerCase()}`, hub_title: name(k), ...x });
const prompt = (k, text) => hook(k, 'UserPromptSubmit', { prompt: text });
const reply = (k, text, model = 'claude-sonnet-5-6') => hook(k, 'Stop', { last_assistant_message: text, model });
async function send(a, b, message) {
  await hook(a, 'PostToolUse', { tool_name: 'SendMessage', tool_input: { to: name(b), message } });
  await prompt(b, `<cross-session-message from="demo" from-name="${name(a)}">\n${message}\n</cross-session-message>`);
}

try {
  await up();
  for (const k of Object.keys(S)) await hook(k, 'SessionStart', { source: 'startup' });
  const cookie = (await call('/api/login', {}, { password: 'demo' })).headers.get('set-cookie').split(';')[0], me = { cookie };
  const task = (title, k, when) => call('/api/tasks', head('pm'), { op: 'new', title, owner: name(k), done_when: when });
  const op = (o, id, note, k, paths) => call('/api/tasks', head(k), { op: o, id: `T${id}`, note, paths });

  await prompt('pm', t('책방 사이트에 검색을 넣고 싶어. 이번 주에 시험판까지 부탁해.', 'I want search on the bookshop site. Can we get it to staging this week?'));
  await task(t('검색 API: 제목·지은이로 찾기', 'Search API: by title and author'), 'api', t('시험 통과', 'tests pass'));
  await task(t('검색 창과 결과 화면', 'Search box and results page'), 'web', t('폰에서도 보임', 'works on a phone'));
  await task(t('검색 도움말 쓰기', 'Write the search help page'), 'docs', t('초안 공유', 'draft shared'));
  await task(t('시험 서버에 올리기', 'Deploy to staging'), 'deploy', t('승인 뒤 배포', 'after approval'));
  await send('pm', 'api', t('@task T1 → [laptop] api | 우선:높음 / 제목·지은이 검색 / 시험 통과 / @done으로 보고', '@task T1 → [laptop] api | priority: high / search by title and author / tests pass / report with @done'));
  await send('pm', 'web', t('@task T2 → [desktop] web | 우선:보통 / 검색 창과 결과 화면 / 폰에서도 보임 / @done으로 보고', '@task T2 → [desktop] web | priority: normal / search box and results / works on a phone / report with @done'));
  await op('start', 2, t('결과 목록 만드는 중', 'building the results list'), 'web');
  await reply('pm', t('넷으로 나눴습니다.\n\n1. **api** — 제목·지은이 검색\n2. **web** — 검색 창과 결과 화면\n3. **docs** — 도움말\n4. **deploy** — 시험 서버(승인받은 뒤)\n\n먼저 되는 것부터 알려 드릴게요.', 'I split it into four.\n\n1. **api** — search by title and author\n2. **web** — search box and results\n3. **docs** — help page\n4. **deploy** — staging, after you approve\n\nI will report as each one lands.'), 'claude-opus-5-6');
  await hook('api', 'PostToolUse', { tool_name: 'SendMessage', tool_input: { to: name('pm'), message: t('@done T1 | 검색 API 추가, 시험 12개 통과 | server/search.js | 오타 허용은 다음에', '@done T1 | search API added, 12 tests pass | server/search.js | typo tolerance is next') } });
  await reply('api', t('검색 API를 넣었고 시험 12개가 통과했습니다.', 'The search API is in and 12 tests pass.'));
  await send('pm', 'docs', t('@task T3 → [desktop] docs | 우선:낮음 / 검색 도움말 / 초안 공유 / @done으로 보고', '@task T3 → [desktop] docs | priority: low / search help page / share a draft / report with @done'));
  await reply('pm', t('검색 API가 끝났습니다(시험 12개 통과). 화면은 **web**이 만드는 중이에요.\n\n시험 서버에 올려도 되는지 **내 할 일**에 올려 두었습니다.', 'The search API is done (12 tests pass). **web** is building the page now.\n\nI put a staging approval in your to-do list.'), 'claude-opus-5-6');
  await prompt('deploy', t('시험 서버 상태 확인해 줘', 'Check that staging is healthy'));
  await reply('deploy', t('시험 서버는 정상입니다. 검색을 올릴 준비가 됐고, 승인을 기다립니다.', 'Staging is healthy. Search is ready to deploy; waiting for approval.'));
  await call('/api/todos', head('deploy'), { kind: 'approve', text: t('시험 서버에 검색을 올릴까요?', 'Deploy search to staging?'), detail: t('바뀌는 것: 검색 API와 결과 화면. 되돌리기: 이전 판으로 1분.', 'Changes: search API and results page. Rollback: previous build, one minute.') });
  await call('/api/todos', head('web'), { kind: 'ask', text: t('결과가 없을 때 무엇을 보여 줄까요?', 'What should an empty result show?'), choices: t('*많이 찾는 책|안내 글만', '*Popular books|Just a message') });
  await call('/api/card', head('web'), { now: t('검색 결과 화면', 'Search results page'), decided: t('폰은 한 줄에 한 권', 'One book per row on phones'), todo: t('빈 결과 화면', 'Empty state'), files: 'web/search.jsx' });
  for (const [f, k] of [[t('시안/검색-화면.md', 'design/search-page.md'), 'web'], [t('검색-일정.md', 'search-plan.md'), 'pm'], [t('시험-결과.txt', 'test-results.txt'), 'api'], [t('문서/검색-도움말.md', 'docs/search-help.md'), 'docs'], [t('문서/검색-API.md', 'docs/search-api.md'), 'api']]) await call(`/api/files/${f.split('/').map(encodeURIComponent).join('/')}`, head(k), `# ${path.basename(f, '.md')}\n`, 'PUT');
  const old = `/api/files/${encodeURIComponent(t('문서', 'docs'))}/${encodeURIComponent(t('옛-초안.md', 'old-draft.md'))}`; await call(old, head('docs'), '# old\n', 'PUT'); await call(old, head('docs'), undefined, 'DELETE');
  await call('/api/tools', me, { name: 'staging', desc: t('시험 서버에 올리는 법', 'How to deploy to staging'), how: 'make staging' });

  // Spread the events over the last 40 minutes, then restart so that the hub rebuilds its state from them.
  await down();
  const db = new DatabaseSync(`${dir}/hub.db`), n = db.prepare('select max(id) m from events').get().m;
  db.prepare('update events set ts = ts - (? - id) * 80000').run(n); db.close();
  await up();
  await hook('web', 'PostToolUse', { tool_name: 'Edit', tool_input: { file_path: 'web/search.jsx' } });
  for (const k of ['pm', 'api', 'deploy']) (async () => { while (!stopping) await fetch(`${U}/api/inbox?session=demo-${k}&v=2`, { headers: head(k) }).catch(() => sleep(500)); })(); // idle sessions wait for instructions
  console.log(`demo hub: ${U}  (password: demo)`);
} catch (e) { console.error(e.message); await stop(1); }
async function stop(code = 0) { stopping = true; srv?.kill(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(code); }
process.on('SIGINT', () => stop()); process.on('SIGTERM', () => stop());
