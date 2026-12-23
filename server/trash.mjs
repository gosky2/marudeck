// 휴지통: 지우거나 덮어쓴 파일은 data/trash/<번호>로 옮겨 두고 30일 뒤 정말 지움. files/ 밖이라 목록·찾기·옛 주소·공유 링크에 안 나옴
// batch = 한 번에 지운 것(지운 때 ms, 폴더째면 여러 파일). 표에 먼저 적고 옮기므로 중간에 꺼져도 어디 있는지 모르는 파일이 안 생김
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
export const DAYS = 30;
export function open(db, FILES, DIR = path.join(path.dirname(FILES), 'trash')) {
  fs.mkdirSync(DIR, { recursive: true });
  db.exec(`create table if not exists trash(id integer primary key autoincrement, batch integer not null, top text not null, over integer not null, path text not null, size integer not null, ts integer, machine text, session text, del_by text);
    create index if not exists trash_batch on trash(batch)`);
  const tx = (fn) => { db.exec('begin'); try { const r = fn(); db.exec('commit'); return r; } catch (e) { db.exec('rollback'); throw e; } };
  const at = (id) => path.join(DIR, String(id)), isFile = (f) => !!fs.statSync(f, { throwIfNoEntry: false })?.isFile();
  const under = db.prepare('select * from files where substr(path, 1, length(?1)) = ?1'), one = db.prepare('select * from files where path = ?');
  const drop = db.prepare('delete from trash where id = ?');
  let last = db.prepare('select max(batch) b from trash').get().b || 0;
  const taken = (p) => p.endsWith('/') ? !!under.get(p) || isFile(path.join(FILES, p.slice(0, -1))) : !!one.get(p) || fs.existsSync(path.join(FILES, p));
  const free = (p) => { let q = p; for (let n = 1; taken(q); n++) q = p.endsWith('/') ? `${p.slice(0, -1)} (${n})/` : p.replace(/(\.[^./]*)?$/, ` (${n})$1`); return q; };
  const purgeRows = (rows) => { for (const r of rows) { fs.rmSync(at(r.id), { force: true }); drop.run(r.id); } return rows.length; };
  return {
    // top = 파일 또는 '폴더/'. 없으면 null
    put(top, by, over = false) {
      const known = top.endsWith('/') ? under.all(top) : [one.get(top) || { path: top }];
      const rows = known.filter((r) => isFile(path.join(FILES, r.path))), lost = known.filter((r) => r.size != null && !rows.includes(r)); // lost = 목록에만 있고 파일은 없음
      if (!rows.length && !lost.length) return null;
      const batch = last = Math.max(last + 1, Date.now()), ins = db.prepare('insert into trash(batch,top,over,path,size,ts,machine,session,del_by) values(?,?,?,?,?,?,?,?,?)');
      const ids = tx(() => rows.map((r) => Number(ins.run(batch, top, over ? 1 : 0, r.path, fs.statSync(path.join(FILES, r.path)).size, r.ts ?? null, r.machine ?? null, r.session ?? null, by).lastInsertRowid)));
      let err; const moved = [...lost]; rows.forEach((r, i) => { try { fs.renameSync(path.join(FILES, r.path), at(ids[i])); moved.push(r); } catch (e) { err = e; drop.run(ids[i]); } });
      tx(() => { for (const r of moved) db.prepare('delete from files where path = ?').run(r.path); });
      if (err) throw err;
      return { trash: rows.length ? batch : null, n: moved.length };
    },
    list: () => db.prepare('select batch id, top path, max(over) over, count(*) n, sum(size) size, del_by "by" from trash group by batch order by batch desc').all().map((r) => ({ ...r, over: !!r.over, left: Math.max(0, Math.ceil((r.id + DAYS * 864e5 - Date.now()) / 864e5)) })),
    // 원래 자리로. 같은 이름이 있으면 번호를 붙임. 돌려주는 값 = 되돌린 자리(없으면 null)
    restore(batch) {
      const rows = db.prepare('select * from trash where batch = ? order by id').all(batch).filter((r) => isFile(at(r.id))); if (!rows.length) return null;
      const top = rows[0].top, to = free(top), ins = db.prepare('insert into files(path,size,ts,machine,session) values(?,?,?,?,?) on conflict(path) do nothing');
      for (const r of rows) { const p = free(to + r.path.slice(top.length)), f = path.join(FILES, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.renameSync(at(r.id), f); tx(() => { ins.run(p, r.size, r.ts || Date.now(), r.machine, r.session); drop.run(r.id); }); }
      return to;
    },
    purge: (batches) => batches.reduce((n, b) => n + purgeRows(db.prepare('select id from trash where batch = ?').all(b)), 0),
    sweep: () => purgeRows(db.prepare('select id from trash where batch < ?').all(Date.now() - DAYS * 864e5)),
  };
}
export async function selftest(assert) {
  const { DatabaseSync } = await import('node:sqlite'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trash-')), F = path.join(dir, 'files'), db = new DatabaseSync(':memory:');
  db.exec('create table files(path text primary key, size integer not null, ts integer not null, machine text, session text)'); const T = open(db, F);
  const add = (p, s) => { const f = path.join(F, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); db.prepare('insert or replace into files values(?,?,?,?,?)').run(p, s.length, 5, 'pc', 's'); }, read = (p) => fs.readFileSync(path.join(F, p), 'utf8'), names = () => db.prepare('select path from files order by path').all().map((r) => r.path);
  try {
    add('a/x.txt', '하나'); add('a/b/y.txt', 'y'); add('ab.txt', 'z'); const d = T.put('a/', '나'); assert.equal(d.n, 2); assert.deepEqual(names(), ['ab.txt']); assert.ok(!fs.existsSync(path.join(F, 'a/x.txt'))); // 비슷한 이름은 그대로
    assert.deepEqual([T.list().length, T.list()[0].path, T.list()[0].n, T.list()[0].left], [1, 'a/', 2, 30]); assert.equal(T.restore(d.trash), 'a/'); assert.equal(read('a/x.txt'), '하나'); assert.equal(db.prepare("select ts from files where path = 'a/x.txt'").get().ts, 5); assert.equal(T.restore(d.trash), null);
    const e = T.put('a/', '나'); add('a/x.txt', '새것'); assert.equal(T.restore(e.trash), 'a (1)/'); assert.equal(read('a/x.txt'), '새것'); assert.equal(read('a (1)/b/y.txt'), 'y'); // 같은 이름이면 번호
    const o = T.put('ab.txt', 's', true); add('ab.txt', 'new'); assert.equal(T.list()[0].over, true); assert.equal(T.restore(o.trash), 'ab (1).txt'); assert.equal(read('ab.txt'), 'new'); assert.equal(T.put('없음.txt', 's'), null);
    const p1 = T.put('ab.txt', 's'), p2 = T.put('ab (1).txt', 's'); assert.ok(p2.trash > p1.trash); assert.equal(T.purge([p1.trash]), 1); assert.equal(T.restore(p1.trash), null); assert.equal(fs.readdirSync(path.join(dir, 'trash')).length, 1);
    db.prepare('update trash set batch = batch - ?').run(DAYS * 864e5 - 6e4); assert.equal(T.sweep(), 0); assert.equal(T.list()[0].left, 1); db.exec('update trash set batch = batch - 120000'); assert.equal(T.sweep(), 1); assert.equal(fs.readdirSync(path.join(dir, 'trash')).length, 0);
  } finally { fs.rmSync(dir, { recursive: true }); }
}
