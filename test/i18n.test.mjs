import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (f) => fs.readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8');
const page = (lang) => vm.runInNewContext(`${read('en.js')}\n${read('i18n.js')}\n;({ T, S, EN, EN_PAGE })`, {
  localStorage: { getItem: () => lang }, navigator: { language: 'en-US' }, NodeFilter: { SHOW_TEXT: 4 },
  document: { title: '', body: null, documentElement: {}, createTreeWalker: () => ({ nextNode: () => null }), querySelectorAll: () => [] },
});

test('page text: values, missing keys, Korean unchanged', () => {
  const en = page('en'), ko = page('ko');
  assert.equal(en.T`${3}분 전`, '3m ago');
  assert.equal(ko.T`${3}분 전`, '3분 전');
  assert.equal(en.T`할 일 ${'{0} $& '}`, 'to-do {0} $& '); // a value is never read as a pattern
  assert.equal(en.T('없는 글'), '없는 글');
  for (const [k, v] of Object.entries(en.EN)) assert.deepEqual([...new Set(v.match(/\{\d\}/g))].filter((x) => !k.includes(x)), [], k);
});

test('server phrases: only fixed forms are translated', () => {
  const en = page('en'), ko = page('ko');
  assert.equal(en.S('파일 지움: a/b/ (3개)'), 'Deleted: a/b/ (3 files)');
  assert.equal(en.S('승인 #4 진행: 하나만'), 'Approval #4: go ahead: 하나만');
  assert.equal(en.S('[laptop] 홈'), '[laptop] home');
  assert.equal(en.S('배포해 줘'), '배포해 줘');
  assert.equal(ko.S('파일 올림: a'), '파일 올림: a');
});

test('index.html: every Korean phrase has English', () => {
  const { EN, EN_PAGE } = page('en'), html = read('index.html').replace(/<!--[\s\S]*?-->/g, '');
  const found = [...html.matchAll(/>([^<>]*[가-힣][^<>]*)<|="([^"]*[가-힣][^"]*)"/g)].map((m) => (m[1] ?? m[2]).trim());
  assert.ok(found.length > 80);
  assert.deepEqual(found.filter((k) => !(k in EN) && !(k in EN_PAGE)), []);
});

test('server errors: every fixed one has English', () => {
  const { S } = page('en'), src = read('../server/index.mjs').split('if (!VIEW_PASSWORD')[1];
  const found = [...src.matchAll(/error(?: = |: )(?:[^'`{}]*\? )?(['`])((?:(?!\1).)*[가-힣](?:(?!\1).)*)\1(?: : '([^']*[가-힣][^']*)')?/g)].flatMap((m) => [m[2], m[3]]).filter(Boolean).map((e) => e.replace(/T\$\{[^}]*\}/g, 'T9').replace(/\$\{[^}]*\}/g, 'x'));
  assert.ok(found.length > 60);
  assert.deepEqual([...new Set(found)].filter((e) => /[가-힣]/.test(S(e))), []);
});

test('roles: the same files, placeholders and sections in both languages', () => {
  const dir = new URL('../roles/', import.meta.url), md = (d) => fs.readdirSync(d).filter((f) => f.endsWith('.md')).sort(), ko = new URL('ko/', dir);
  assert.deepEqual(md(dir), md(ko));
  for (const f of md(dir)) {
    const [e, k] = [dir, ko].map((d) => fs.readFileSync(new URL(f, d), 'utf8')), shape = (t) => [t.match(/\{\{\w+\}\}/g).sort(), t.match(/^#+/gm)];
    assert.doesNotMatch(e, /[가-힣]/, f); assert.deepEqual(shape(e), shape(k), f);
  }
});
