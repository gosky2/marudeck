/* global EN, EN_PAGE, EN_SERVER */
// Page language: Korean is the source text, English comes from en.js. Only the page's own words are translated, never what people or sessions wrote.
const LANG = (() => { try { return localStorage.getItem('lang'); } catch { return null; } })() || (/^ko/i.test(navigator.language) ? 'ko' : 'en');
const LOCALE = LANG === 'ko' ? 'ko-KR' : /^ko/i.test(navigator.language) ? 'en-US' : undefined; // undefined = the browser's own format
// T('글') or T`글 ${값}`
function T(s, ...v) {
  const key = typeof s === 'string' ? s : s.reduce((a, x, i) => `${a}{${i - 1}}${x}`);
  return (LANG === 'en' && Object.hasOwn(EN, key) ? EN[key] : key).replace(/\{(\d+)\}/g, (m, i) => (i in v ? v[i] : m));
}
function S(text) {
  if (LANG === 'ko' || !text) return text;
  const s = String(text), hit = EN_SERVER.find(([re]) => re.test(s));
  return hit ? s.replace(hit[0], hit[1]) : s;
}
if (LANG === 'en') {
  const en = (s) => { const k = s.trim(); return Object.hasOwn(EN_PAGE, k) ? s.replace(k, () => EN_PAGE[k]) : Object.hasOwn(EN, k) ? s.replace(k, () => EN[k]) : s; };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) if (w.currentNode.nodeValue.trim()) w.currentNode.nodeValue = en(w.currentNode.nodeValue);
  for (const el of document.querySelectorAll('[title], [aria-label], [placeholder]')) for (const a of ['title', 'aria-label', 'placeholder']) if (el.hasAttribute(a)) el.setAttribute(a, en(el.getAttribute(a)));
  document.title = en(document.title);
}
document.documentElement.lang = LANG;
for (const b of document.querySelectorAll('[data-lang]')) {
  b.textContent = LANG === 'ko' ? 'English' : '한국어'; b.lang = LANG === 'ko' ? 'en' : 'ko';
  b.onclick = () => { try { localStorage.setItem('lang', LANG === 'ko' ? 'en' : 'ko'); } catch { /* private mode: keep the browser language */ } location.reload(); };
}
