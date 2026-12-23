// 할 일·승인: 임시 DB로 진짜 서버를 띄워 봄. 사용자 결정은 로그인 쿠키로만, 세션(토큰)은 거둬들이기만
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-todos-')), PORT = 20000 + Math.floor(Math.random() * 2e4), U = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ['--no-warnings', 'server/index.mjs'], { env: { ...process.env, PORT, DB_PATH: `${dir}/hub.db`, FILES_DIR: `${dir}/files`, VIEW_PASSWORD: 'test-pw', EVENT_TOKEN: 'test-token', COOKIE_SECRET: 'test-secret', HUB_LANG: 'ko', LATE_TICK_MS: 200, GRACE_MS: 1, POLL_MS: 1, BOOT_MS: 1 }, stdio: ['ignore', 'ignore', 'inherit'] });
const T = { authorization: 'Bearer test-token', 'x-hub-machine': 'box', 'x-hub-session': 'sess-1' }, call = async (p, h, body) => { const r = await fetch(U + p, { method: body === undefined ? 'GET' : 'POST', headers: h, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(5e3) }); return { s: r.status, d: await r.json().catch(() => ({})), h: r.headers }; };
try {
  for (let i = 0; i < 50; i++) { try { await fetch(U + '/api/todos'); break; } catch { await new Promise((f) => setTimeout(f, 100)); } }
  const C = { cookie: (await call('/api/login', {}, { password: 'test-pw' })).h.get('set-cookie').split(';')[0] };
  const add = async (o) => (await call('/api/todos', T, o)).d.id, get = async (id) => (await call('/api/todos', C)).d.todos.find((t) => t.id === id);
  const { DatabaseSync } = await import('node:sqlite'), asks = () => { const d = new DatabaseSync(`${dir}/hub.db`, { readOnly: true }), l = d.prepare('select text from asks where session = ? order by id').all('sess-1').map((x) => x.text); d.close(); return l; };
  // 세션 토큰으로는 진행·되돌리기가 안 됨
  const a = await add({ text: '운영 배포할까요', kind: 'approve' }), b = await add({ text: '설정 바꾸기', kind: 'do' });
  for (const id of [a, b]) assert.equal((await call(`/api/todos/${id}/done`, T, {})).s, 403); assert.equal((await get(a)).done_ts, null); assert.equal(asks().length, 0);
  // 종류를 바꿔도 마찬가지
  await call(`/api/todos/${a}/kind`, T, { kind: 'do' }); assert.equal((await call(`/api/todos/${a}/done`, T, {})).s, 403); await call(`/api/todos/${a}/kind`, T, { kind: 'approve' });
  // 세션이 거둬들이면 사용자가 거절했다는 글이 안 감
  assert.equal((await call(`/api/todos/${a}/drop`, T, {})).s, 200); assert.match((await get(a)).note, /^세션이 거둬들임/); assert.equal(asks().length, 0); assert.equal((await call(`/api/todos/${a}/undo`, T, {})).s, 403);
  // 사용자가 누른 것은 그대로, 정한 뒤 세션이 drop해도 기록이 안 바뀜
  const c = await add({ text: '지울까요', kind: 'approve' }), e = await add({ text: '올릴까요', kind: 'approve' });
  await call(`/api/todos/${c}/drop`, C, { note: '아직' }); assert.match(asks().at(-1), /^\[허브 승인 #\d+ 거절\][\s\S]*사용자가 거절했습니다[\s\S]*아직/); await call(`/api/todos/${c}/drop`, T, {}); assert.match((await get(c)).note, /^거절: 아직/);
  await call(`/api/todos/${e}/done`, C, {}); assert.match(asks().at(-1), /^\[허브 승인 #\d+ 진행\][\s\S]*사용자가 진행하라고/); await call(`/api/todos/${b}/done`, C, {}); assert.match(asks().at(-1), /^\[허브 할 일 #\d+ 완료\]/); assert.equal(asks().length, 3);
  // 질문: 답은 사용자만, 세션에 그대로, 허브 기록에는 답 글이 안 남음
  const q = await add({ text: '어느 쪽으로 할까요', kind: 'ask', choices: '*파랑 | 빨강|', detail: '단추 색' }); assert.deepEqual((await get(q)).choices, [{ t: '파랑', rec: true }, { t: '빨강', rec: false }]);
  assert.equal((await call(`/api/todos/${q}/answer`, T, { text: '몰래' })).s, 403); assert.equal((await call(`/api/todos/${q}/kind`, T, { kind: 'do' })).s, 400);
  assert.equal((await call(`/api/todos/${q}/answer`, C, { text: '  ' })).s, 400); assert.equal((await call(`/api/todos/${q}/done`, C, {})).s, 400); assert.equal((await get(q)).done_ts, null);
  const n = asks().length; assert.ok((await call(`/api/todos/${q}/answer`, C, { text: '초록비밀' })).d.ok); assert.equal((await call(`/api/todos/${q}/answer`, C, { text: '또' })).d.already, true); assert.equal(asks().length, n + 1); assert.match(asks().at(-1), /^\[허브 질문 #\d+ 답\]\n질문: 어느 쪽으로 할까요\n사용자 답: 초록비밀\n허브 기록 보기: sh ~\/\.claude\/hub-todo\.sh show \d+$/);
  assert.ok(!JSON.stringify((await call('/api/state', C)).d.events).includes('초록비밀')); assert.equal((await call(`/api/todos/${e}/answer`, C, { text: 'x' })).s, 400);
  const g = await add({ text: '더 물어볼 것', kind: 'ask' }), g2 = await add({ text: '필요 없어진 질문', kind: 'ask' }); await call(`/api/todos/${g}/drop`, C, {}); assert.match(asks().at(-1), /답 안 함[\s\S]*여기지 마세요/); const k = asks().length; await call(`/api/todos/${g2}/drop`, T, {}); assert.equal(asks().length, k); assert.match((await get(g2)).note, /^세션이 거둬들임/);
  // 쌓인 답은 한 번에, 다른 지시보다 먼저. 받아 가면 got, 늦으면 late와 PM 알림 한 번. show는 기록만 보여 줌
  const text = async (p, h) => (await fetch(`http://127.0.0.1:${PORT}${p}`, { headers: h })), hook = (session, x) => call('/api/hook', T, { session_id: session, cwd: '/x', ...x }), box = async () => { const r = await text('/api/inbox?session=sess-1&v=2', T); return r.status === 200 ? r.text() : ''; };
  const w = new DatabaseSync(`${dir}/hub.db`); w.exec('pragma busy_timeout = 3000'); while (w.prepare("select count(*) n from asks where session = 'sess-1' and delivered is null").get().n) await box();
  w.prepare('insert into asks(ts,session,text) values(?,?,?)').run(Date.now(), 'sess-1', '먼저 쌓인 다른 지시');
  const x1 = await add({ text: '하나', kind: 'approve' }), x2 = await add({ text: '둘', kind: 'ask' }), x3 = await add({ text: '셋', kind: 'approve' }); assert.match(await (await text(`/api/todos/${x1}`, T)).text(), /결정: 아직 없음/);
  await call(`/api/todos/${x1}/done`, C, {}); await call(`/api/todos/${x2}/answer`, C, { text: '파랑' }); assert.equal((await get(x1)).told.got, null); assert.match(await (await text(`/api/todos/${x1}`, T)).text(), /결정: 진행\n시각: .*\n누른 곳: 허브에 로그인한 화면\n세션에 전달: 아직/);
  const got = await box(); assert.match(got, /#\d+ 진행\] 하나[\s\S]*질문: 둘\n사용자 답: 파랑/); assert.ok(!got.includes('다른 지시')); assert.ok((await get(x1)).told.got && (await get(x2)).told.got); assert.equal(await box(), '먼저 쌓인 다른 지시');
  await call(`/api/todos/${x3}/drop`, T, {}); assert.match(await (await text(`/api/todos/${x3}`, T)).text(), /결정: 세션이 거둬들임\n시각: .*\n누른 곳: 세션\(기기 토큰\)/); assert.equal((await text(`/api/todos/${x3}`, {})).status, 401); assert.equal((await text('/api/todos/99999', T)).status, 404);
  const y = await add({ text: '늦는 것', kind: 'approve' }); await call(`/api/todos/${y}/done`, C, {}); await hook('pm-1', { hook_event_name: 'UserPromptSubmit', prompt: 'x', hub_title: '[시험] PM' }); await hook('pm-1', { hook_event_name: 'Stop', hub_title: '[시험] PM' }); await new Promise((r) => setTimeout(r, 500));
  const pmAsks = () => w.prepare("select text from asks where session = 'pm-1' and text like '[허브 알림]%'").all(); assert.equal((await get(y)).told.late, null); assert.equal(pmAsks().length, 0);
  w.prepare('update asks set ts = ts - 1900000 where todo = ?').run(y); await new Promise((r) => setTimeout(r, 900)); assert.ok((await get(y)).told.late); assert.equal(pmAsks().length, 1); assert.match(pmAsks()[0].text, new RegExp(`못 받은 것 1개\\n- #${y} → `)); assert.match(await box(), /늦는 것/); assert.equal((await get(y)).told.late, null); w.close();
  // 다른 컴퓨터의 끊긴 세션은 그 컴퓨터의 살아 있는 세션이 깨움
  const pc = { ...T, 'x-hub-machine': 'PC' }, ev = (id, e) => call('/api/hook', pc, { session_id: id, cwd: '/x', hook_event_name: e }); for (const id of ['pc-sleep', 'pc-live']) { await ev(id, 'UserPromptSubmit'); await ev(id, 'Stop'); }
  const live = fetch(`http://127.0.0.1:${PORT}/api/inbox?session=pc-live&v=2`, { headers: pc }), k1 = (await call('/api/state', C)).d.sessions.find((s) => s.session === 'pc-sleep'); assert.equal(k1.state, 'asleep');
  await call('/api/wake', C, { key: k1.key }); assert.match(await (await live).text(), /^\[허브 전달: 허브 알림, 사용자 지시 아님\]\n\[허브 깨우기\] 대상: .*세션 pc-sleep/);

  console.log('todos ok');
} finally { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
