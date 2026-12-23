/* global EN, EN_PAGE */
// Page language: Korean is the source text, English comes from en.js. Only the page's own words are translated, never what people or sessions wrote.
const LANG = (() => { try { return localStorage.getItem('lang'); } catch { return null; } })() || (/^ko/i.test(navigator.language) ? 'ko' : 'en');
const LOCALE = LANG === 'ko' ? 'ko-KR' : /^ko/i.test(navigator.language) ? 'en-US' : undefined; // undefined = the browser's own format
// T('글') or T`글 ${값}`
function T(s, ...v) {
  const key = typeof s === 'string' ? s : s.reduce((a, x, i) => `${a}{${i - 1}}${x}`);
  return (LANG === 'en' && Object.hasOwn(EN, key) ? EN[key] : key).replace(/\{(\d+)\}/g, (m, i) => (i in v ? v[i] : m));
}
// Fixed phrases the server writes: event lines, notes, errors
const EN_SERVER = [
  [/^\[(.+)\] 홈$/, '[$1] home'], [/^\[(.+)\] 홈 · /, '[$1] home · '],
  [/^파일 올림: /, 'Uploaded: '], [/^파일 지움: (.*?)(?: \((\d+)개\))?$/, (_, p, n) => `Deleted: ${p}${n ? ` (${n} files)` : ''}`], [/^파일 지움\(완전히\): 휴지통에서 (\d+)개$/, 'Removed for good: $1 from the trash'], [/^파일 되돌림: /, 'Restored: '],
  [/^옮김: (.*) \((\d+)개(?:, 이미 있어 건너뜀 (\d+))?\)$/, (_, p, n, k) => `Moved: ${p} (${n}${k ? `, skipped ${k} already there` : ''})`], [/^공유 링크 만듦\((.+?)시간\): /, 'Share link ($1 h): '],
  [/^할 일 요청: 새 기기 "(.*)" 붙이기 승인 \(코드 (\w+)\)$/, 'To-do: connect new machine "$1" (code $2)'], [/^새 기기 붙이기 승인: "(.*)" \(코드 (\w+)\)$/, 'Connect new machine "$1" (code $2)'],
  [/^새 기기의 터미널에 뜬 코드가 \*\*(\w+)\*\*와 같으면 [\s\S]*$/, 'If the terminal on the new machine shows **$1**, press **Done** and it gets its own token.\nIf you did not ask for this, press **Not needed**. It expires in 15 minutes.'],
  [/^질문: /, 'Question: '], [/^할 일 요청: /, 'To-do: '], [/^승인 #(\d+) 진행/, 'Approval #$1: go ahead'], [/^승인 #(\d+) 거절/, 'Approval #$1: rejected'], [/^질문 #(\d+) 답 안 함$/, 'Question #$1: closed without an answer'], [/^질문 #(\d+) 답함$/, 'Question #$1: answered'],
  [/^할 일 #(\d+) 했음([\s\S]*) — 이어서 진행$/, 'To-do #$1 done$2 (carry on)'], [/^정리하고 새로 시작 요청$/, 'Asked to wrap up and restart'], [/^허브 지시 받음: /, 'got from hub: '], [/^허브로 받음\((.*?)\): /, 'got from $1: '], [/^허브 알림 받음: /, 'hub notice: '], [/^시작\((\w+)\)$/, 'started ($1)'],
  [/^답: /, 'Answer: '], [/^답 안 함$/, 'No answer'], [/^세션이 거둬들임/, 'Withdrawn by the session'], [/^필요 없어짐\(자동 확인: (.*) 훅 신호 들어옴\)$/, 'No longer needed ($1 is connected)'], [/^필요 없어짐: 거절함$/, 'Rejected'], [/^필요 없어짐/, 'Not needed'], [/^만료된 요청$/, 'Expired'], [/^승인함$/, 'Approved'],
  [/^나$/, 'You'], [/^허브$/, 'Hub'], [/(^| · )남은 것: /, '$1Left: '],
  [/^비밀번호가 맞지 않습니다$/, 'Wrong password'], [/^잠시 뒤 다시 입력하세요$/, 'Try again in a moment'], [/^로그인( 또는 토큰)? 필요$/, 'Sign in first'], [/^없는 세션.*$/, 'No such session'], [/^없는 파일$/, 'No such file'], [/^없는 도구$/, 'No such tool'], [/^없는 할 일$/, 'No such to-do'],
  [/^모델 이름이 이상함$/, 'Not a valid model name'], [/^이름을 적어 주세요\(@ 없이\)$/, 'Enter a name (without @)'], [/^같은 이름의 도구가 있어요: /, 'A tool with this name exists: '], [/^보낼 세션과 내용을 고르세요$/, 'Choose a session and write a message'], [/^답을 적어 주세요$/, 'Write an answer'],
  [/^같은 자리나 자기 폴더 안으로는 못 옮김$/, 'Cannot move it to the same place or into itself'], [/^경로가 올바르지 않음.*$/, 'Not a valid path'], [/^파일 경로가 올바르지 않음.*$/, 'Not a valid file path'], [/^첨부는 이미지.*$/, 'Attachments: images, PDF, text, code, zip and mp4 only'], [/^첨부는 파일당 50MB까지입니다$/, 'Attachments can be up to 50 MB each'], [/^받다가 끊김, 다시 올리세요$/, 'Upload was cut off, try again'], [/^15분이 지나 만료된 요청입니다.*$/, 'This request expired after 15 minutes. Run the command on the new machine again'],
];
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
