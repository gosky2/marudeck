// The deck: a WebGL2 shader for sky, sea and planks, a 2D canvas for the rail, lanterns and lights. No libraries.
// Full-canvas WebGL2 fragment shader. Returns draw(uniforms), or null when WebGL2 is missing or fails: plain() draws the deck then.
function glScene(canvas, frag) { try {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.),0,1);}'));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;\n' + frag));
  gl.linkProgram(p); gl.useProgram(p);
  const loc = {};
  return (u) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    for (const [k, v] of Object.entries(u)) { const l = loc[k] ??= gl.getUniformLocation(p, k); typeof v === 'number' ? gl.uniform1f(l, v) : v.length > 4 ? gl.uniform4fv(l, v) : gl['uniform' + v.length + 'f'](l, ...v); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
} catch { return null; } }
const EN = document.documentElement.lang === 'en', L = (ko, en) => EN ? en : ko, $ = (s) => document.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)');
const sky = $('.sky'), voyage = $('.voyage'), cGL = $('#sea'), c2 = $('#deck'), ctx = c2.getContext('2d');
const H = 1.9, BOW = 15; // eye height and deck length, metres
const half = (z) => 3.3 * Math.sqrt(Math.max(0, 1 - (z / BOW) ** 3));
const COL = { idle: [.50, .46, .66], busy: [1, .68, .22], ask: [1, .42, .50], done: [.30, .98, .72] };
const WORD = { idle: L('쉬는 중', 'idle'), busy: L('일하는 중', 'working'), ask: L('답을 기다림', 'needs you'), done: L('끝냄', 'done') };
const S = { pm: [-1.25, 5.3], api: [1.75, 6.6], docs: [-.42, 9.6], web: [2.05, 4.25], deploy: [.3, 3.95] };
for (const k in S) { const [x, z] = S[k]; S[k] = { x, z, st: 'idle', c: [...COL.idle], el: $(`[data-s=${k}]`) }; }
const ME = { x: 0, y: 3.15, z: 13 };
let W, HH, cx, hy, f, narrow, roll = 0, heave = 0, dawn = 0, quality = 1; const flights = [];
const P = (x, y, z) => { const s = f / z, X = x * s, Y = (H + heave - y) * s, c = Math.cos(roll), n = Math.sin(roll); return [cx + X * c - Y * n, hy + X * n + Y * c, s]; };

let draw = glScene(cGL, `
uniform vec2 res, vp; uniform float f, t, roll, eye, dawn; uniform vec4 L[8], C[8]; out vec4 o;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);return mix(mix(h1(i),h1(i+vec2(1,0)),q.x),mix(h1(i+vec2(0,1)),h1(i+1.),q.x),q.y);}
float fb(vec2 p){return n2(p)*.5+n2(p*2.1+3.)*.27+n2(p*4.3+7.)*.15;}
void main(){
  vec2 q=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)-vp; float a=cos(roll),b=sin(roll); q=vec2(q.x*a+q.y*b,-q.x*b+q.y*a);
  vec3 d=normalize(vec3(q.x/f,-q.y/f,1.)), E=vec3(0,eye,0), me=L[0].xyz, col;
  float g=length(q/f-vec2(me.x,eye-me.y)/me.z);
  float up=clamp(-q.y/f,0.,1.);
  vec3 night=mix(vec3(.15,.115,.25),vec3(.030,.030,.085),smoothstep(0.,.55,up));
  vec3 morn=mix(mix(vec3(1.,.66,.38),vec3(.93,.50,.45),smoothstep(0.,.16,up)),vec3(.22,.42,.55),smoothstep(.10,.62,up));
  vec3 sky=mix(night,morn,dawn);
  sky+=C[0].rgb*(.20*exp(-g*5.)+.10*exp(-g*1.7))*C[0].a;
  vec2 sg=q/f*70.; vec2 si=floor(sg); float sr=h1(si); vec2 sp=fract(sg)-.5-(vec2(h1(si+7.),h1(si+3.))-.5)*.7;
  sky+=step(.955,sr)*smoothstep(.13,.0,length(sp))*(.35+.65*h1(si+9.))*(.75+.25*sin(t*1.3+sr*900.))*smoothstep(.03,.2,up)*(1.-smoothstep(.15,.6,dawn));
  if(q.y<0.){col=sky;}
  else{
    float z=eye*f/max(q.y,.001), x=q.x*z/f, w=3.3*sqrt(max(0.,1.-pow(z/${BOW}.,3.)));
    if(abs(x)<w && z<${BOW}.){
      vec3 p=vec3(x,0,z); float pw=.33, id=floor(x/pw), fx=fract(x/pw), aa=fwidth(x/pw);
      float joint=fract((z+h1(vec2(id,4.))*5.)/5.), jid=floor((z+h1(vec2(id,4.))*5.)/5.);
      float tone=.72+.5*h1(vec2(id,jid+11.));
      float grain=fb(vec2(x*26.+id*9.,z*1.5+jid*7.)), fine=n2(vec2(x*150.,z*5.+id));
      vec3 wood=mix(mix(vec3(.21,.13,.17),vec3(.48,.32,.33),grain),mix(vec3(.38,.23,.15),vec3(.72,.50,.33),grain),dawn)*tone*(.86+.22*fine);
      float seam=smoothstep(.0,.045+aa,fx)*smoothstep(1.,.955-aa,fx)*smoothstep(0.,.006,joint)*smoothstep(1.,.994,joint);
      seam=mix(seam,.86,smoothstep(.25,.8,aa));
      vec3 lit=mix(vec3(.15,.13,.25),vec3(1.02,.80,.68),dawn), sp3=vec3(0); vec3 N=normalize(vec3((grain-.45)*.10+(fx-.5)*.05,1.,(fine-.5)*.05)), R=reflect(d,N);
      for(int i=0;i<8;i++){ vec3 l=L[i].xyz-p; float r2=dot(l,l); vec3 u=l/sqrt(r2);
        lit+=C[i].rgb*C[i].a*L[i].w*max(u.y,0.)/(r2+.12);
        sp3+=C[i].rgb*C[i].a*pow(max(dot(R,u),0.),i==0?46.:90.)*(i==0?.55:.5)*(.55+.6*grain); }
      col=(wood*lit+sp3*.55)*mix(.12,1.,seam);
      col*=smoothstep(0.,.35,w-abs(x))*.6+.4;
      col=mix(col,sky*.9,smoothstep(7.,17.,z)*.35);
    } else {
      float zs=(eye+1.5)*f/max(q.y,.001), xs=q.x*zs/f; vec2 u=vec2(xs*.55,zs*.8);
      float e=.35, n0=fb(u+vec2(t*.10,t*.32)), nx=fb(u+vec2(e,0)+vec2(t*.10,t*.32))-n0, nz=fb(u+vec2(0,e)+vec2(t*.10,t*.32))-n0;
      float far=1./(1.+zs*.05); vec3 N=normalize(vec3(-nx*.9*far-nx*.12,1.,-nz*1.1*far-nz*.12)), R=reflect(d,N);
      vec3 m=normalize(me*vec3(1,1,3.)-vec3(xs,-1.5,zs)*vec3(1,1,.2));
      col=mix(mix(vec3(.012,.035,.075),vec3(.10,.13,.25),pow(1.-max(R.y,0.),5.)*.8),mix(vec3(.05,.24,.30),vec3(.86,.62,.52),pow(1.-max(R.y,0.),4.)*.9),dawn);
      float gl=pow(max(dot(R,m),0.),150.); col+=C[0].rgb*gl*1.5+C[0].rgb*.13*pow(max(dot(R,m),0.),9.);
      col=mix(col,sky,smoothstep(40.,260.,zs));
    }
  }
  col+=(h1(gl_FragCoord.xy)-.5)/200.; o=vec4(col,1);
}`);

function size() {
  W = sky.clientWidth; HH = sky.clientHeight; narrow = W < 900;
  cx = W * (narrow ? .5 : .70); hy = HH * (narrow ? .22 : .41); f = narrow ? Math.min(HH * .62, W * 1.12) : Math.min(HH * .84, W * .64);
  S.web.x = Math.min(2.05, (W - cx - (narrow ? 42 : 72)) * S.web.z / f); S.api.z = narrow ? 8.2 : 6.6; // keep both name tags on screen
  const dpr = Math.min(devicePixelRatio, 2); c2.width = W * dpr; c2.height = HH * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = Math.min(devicePixelRatio, 1.5, Math.sqrt((narrow ? 5e5 : 1.6e6) / (W * HH))) * quality; cGL.width = W * g; cGL.height = HH * g;
}
const mix = (a, b) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * dawn))})`;
const rgb = (c, a = 1) => `rgba(${c.map((v) => Math.round(v * 255)).join()},${a})`;
function glow(x, y, r, c, a) { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgb(c, a)); g.addColorStop(.35, rgb(c, a * .32)); g.addColorStop(1, rgb(c, 0)); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
function rail(side) { // bulwark: low planked wall with a cap that follows the hull to the bow
  const n = 44, z = (i) => 1.5 * (BOW / 1.5) ** (i / n), top = [], bot = [];
  for (let i = 0; i <= n; i++) { const k = Math.min(z(i), BOW - .001), x = i === n ? 0 : side * half(k); bot.push(P(x, 0, k)); top.push(P(x * 1.03, .62, k)); }
  ctx.beginPath(); top.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1])); bot.reverse().forEach((p) => ctx.lineTo(p[0], p[1])); ctx.closePath();
  const g = ctx.createLinearGradient(0, hy, 0, HH); g.addColorStop(0, mix([87, 62, 104], [176, 98, 78])); g.addColorStop(.3, mix([52, 38, 72], [132, 74, 66])); g.addColorStop(1, mix([26, 19, 46], [84, 50, 58])); ctx.fillStyle = g; ctx.fill();
  bot.reverse(); ctx.strokeStyle = 'rgba(12,6,22,.55)'; ctx.lineWidth = 1.2;
  for (let i = 0; i < n; i += 2) { ctx.beginPath(); ctx.moveTo(bot[i][0], bot[i][1]); ctx.lineTo(top[i][0], top[i][1]); ctx.stroke(); }
  for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(top[i][0], top[i][1]); ctx.lineTo(top[i + 1][0], top[i + 1][1]); ctx.lineWidth = Math.max(1.6, top[i][2] * .075); { const q = (i / n) ** 2; ctx.strokeStyle = mix([70 + 120 * q, 52 + 104 * q, 92 + 104 * q], [196 + 50 * q, 126 + 70 * q, 92 + 60 * q]); } ctx.lineCap = 'butt'; ctx.stroke(); }
}
function lantern(s, t) {
  const [bx, by, k] = P(s.x, 0, s.z), [tx, ty] = P(s.x, .78, s.z), w = k * .15, h = k * .3, on = s.st === 'idle' ? .45 : s.st === 'ask' ? .85 + .15 * Math.sin(t * 4) : 1;
  ctx.fillStyle = 'rgba(8,3,15,.5)'; ctx.beginPath(); ctx.ellipse(bx, by, w * 1.1, w * .3, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#120a1d'; ctx.lineWidth = Math.max(2, k * .035); ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
  glow(tx, ty - h / 2, k * 1.05, s.c, .62 * on * (1 - dawn * .45));
  const g = ctx.createLinearGradient(0, ty - h, 0, ty); g.addColorStop(0, rgb(s.c, .55)); g.addColorStop(.55, rgb(s.c.map((v) => Math.min(1, v * .55 + .5 * on)), 1)); g.addColorStop(1, rgb(s.c, .8));
  ctx.fillStyle = '#1b1029'; ctx.beginPath(); ctx.roundRect(tx - w, ty - h, w * 2, h, w * .45); ctx.fill(); ctx.fillStyle = g; ctx.globalAlpha = .35 + .65 * on; ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#170d24'; for (const [yy, ww] of [[ty - h - k * .03, w * .8], [ty - k * .012, w * 1.05]]) { ctx.beginPath(); ctx.roundRect(tx - ww, yy, ww * 2, k * .045, 2); ctx.fill(); }
  ctx.lineWidth = Math.max(1, k * .011); ctx.strokeStyle = 'rgba(23,13,36,.75)'; ctx.beginPath(); ctx.moveTo(tx, ty - h); ctx.lineTo(tx, ty); ctx.stroke();
  s.el.style.transform = `translate(${tx}px,${ty + k * .05 + 3}px) translateX(-50%)`;
}
function at(o) { return o === ME ? [ME.x, ME.y, ME.z] : [o.x, .95, o.z]; }
let last = 0, slow = .016, late = 0, tuned = 0; // last 0: just (re)started, no gap to measure
const dawnTo = () => { const e = voyage.offsetHeight - innerHeight, p = Math.min(1, Math.max(0, (scrollY - voyage.offsetTop) / e)), x = Math.min(1, Math.max(0, (p - .42) / .54)); return x * x * (3 - 2 * x); };
function plain() { // no WebGL2: flat planks, same boat
  const z = Array.from({ length: 30 }, (_, i) => 1.5 * (BOW / 1.5) ** (i / 29)); ctx.beginPath(); for (const k of z) ctx.lineTo(...P(-half(k), 0, k).slice(0, 2)); for (const k of z.reverse()) ctx.lineTo(...P(half(k), 0, k).slice(0, 2)); ctx.fillStyle = mix([58, 38, 58], [168, 112, 78]); ctx.fill();
  ctx.strokeStyle = 'rgba(12,6,22,.5)'; for (let x = -3; x <= 3; x += .33) { const e = BOW * Math.cbrt(Math.max(0, 1 - (x / 3.3) ** 2)); ctx.beginPath(); ctx.moveTo(...P(x, 0, 1.5).slice(0, 2)); ctx.lineTo(...P(x, 0, e).slice(0, 2)); ctx.stroke(); }
}
function frame(ms) {
  const t = ms / 1000, last0 = last, gap = t - last, dt = Math.min(.25, Math.max(0, gap)); last = t;
  if (last0) { // weak GPU: fewer pixels, same picture; none at all: flat planks
    late = gap > .2 ? late + 1 : 0; if (gap < .2) slow = slow * .95 + gap * .05;
    if (draw && late > 2) { late = 0; if (quality < .7) { draw = null; sky.classList.add('flat'); } else { quality *= .6; size(); } }
    else if (slow > .03 && quality > .5 && t - tuned > 2) { quality *= .8; tuned = t; size(); }
  }
  dawn = still.matches ? dawnTo() : dawn + (dawnTo() - dawn) * Math.min(1, dt * 4);
  if (!still.matches) { roll = Math.sin(t * .42) * .011; heave = Math.sin(t * .6 + 1) * .05; }
  ctx.clearRect(0, 0, W, HH);
  const LP = new Float32Array(32), C = new Float32Array(32); LP.set([ME.x, ME.y, ME.z, 9]); C.set([.95, .80 - .04 * dawn, 1 - .5 * dawn, 1 + dawn * .5]);
  Object.values(S).forEach((s, i) => { const to = COL[s.st]; s.c = s.c.map((v, j) => v + (to[j] - v) * Math.min(1, dt * 5)); LP.set([s.x, .9, s.z, 1.15], 4 + i * 4); C.set([...s.c, s.st === 'idle' ? .42 : 1.15], 4 + i * 4); });
  for (const fl of flights) fl.p = Math.min(1, fl.p + dt / fl.dur);
  const pos = (fl, p) => { const a = at(fl.a), b = at(fl.b), e = p * p * (3 - 2 * p); return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e + Math.sin(e * Math.PI) * .5, a[2] + (b[2] - a[2]) * e]; };
  flights.slice(0, 2).forEach((fl, i) => { const p = pos(fl, fl.p); LP.set([p[0], p[1], p[2], .9], 24 + i * 4); C.set([...fl.c, 1], 24 + i * 4); });
  if (!draw) plain(); else draw({ res: [cGL.width, cGL.height], vp: [cx * cGL.width / W, hy * cGL.width / W], f: f * cGL.width / W, t: still.matches ? 3 : t, dawn, roll, eye: H + heave, L: LP, C });
  const [mx, my, mk] = P(ME.x, ME.y, ME.z), R = Math.max(30, mk * .72);
  rail(-1); rail(1);
  glow(mx, my, R * (2.6 + dawn * 1.6), [1, .82, 1 - .5 * dawn], .5 + dawn * .2); const g = ctx.createRadialGradient(mx - R * .28, my - R * .34, 0, mx, my, R); g.addColorStop(0, '#fffdf6'); g.addColorStop(.6, mix([242, 210, 255], [255, 224, 148])); g.addColorStop(1, mix([199, 158, 226], [255, 170, 84])); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, R, 0, 7); ctx.fill();
  $('.me').style.transform = `translate(${mx}px,${my}px) translate(-50%,-50%)`;
  Object.values(S).sort((a, b) => b.z - a.z).forEach((s) => lantern(s, t));
  for (const fl of flights) for (let i = 14; i >= 0; i--) { const p = fl.p - i * .016; if (p < 0) continue; const q = P(...pos(fl, p)); glow(q[0], q[1], q[2] * (i ? .12 : .34) + 3, fl.c, i ? .5 * (1 - i / 15) : 1); if (!i) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(2.2, q[2] * .035), 0, 7); ctx.fill(); } }
  for (let i = flights.length; i--;) if (flights[i].p >= 1) flights.splice(i, 1)[0].ok();
  if (seen && !still.matches) requestAnimationFrame(frame); else running = false;
}

// One night on deck. Chapter 0 plays by itself and stops at the approval; the others follow the scroll.
const say = (s) => { $('.say').textContent = s; };
const set = (k, st) => { S[k].st = st; const e = S[k].el; e.dataset.st = st; e.querySelector('span').textContent = WORD[st]; if (still.matches) { S[k].c = [...COL[st]]; paint(); } };
const all = (o) => { for (const k in S) set(k, o[k] || 'idle'); };
const wait = (n) => new Promise((r) => setTimeout(r, still.matches ? 0 : n));
const send = (a, b, c, dur = 1.25) => still.matches ? Promise.resolve() : new Promise((ok) => flights.push({ a: a === 'me' ? ME : S[a], b: b === 'me' ? ME : S[b], c: COL[c], dur, p: 0, ok }));
let run = 0, chapter = -1;
const fresh = () => { flights.length = 0; const me = ++run; return () => me === run; };
async function story() {
  const on = fresh(); $('.ask').hidden = true; $('.again').hidden = true; all({});
  say(L('나: 책방 사이트에 검색을 넣고 싶어', 'You: I want search on the bookshop site')); await wait(900); if (!on()) return; await send('me', 'pm', 'ask', 1.7); if (!on()) return;
  set('pm', 'busy'); say(L('PM이 일을 넷으로 나눕니다', 'The PM splits it into four')); await wait(1100); if (!on()) return;
  say(L('PM이 세션마다 하나씩 맡깁니다', 'It hands one part to each session'));
  await Promise.all(['api', 'web', 'docs'].map(async (k, i) => { await wait(i * 320); if (!on()) return; await send('pm', k, 'busy'); if (on()) set(k, 'busy'); })); if (!on()) return;
  set('pm', 'idle'); await wait(1500); if (!on()) return;
  set('api', 'done'); say(L('api가 끝냈다고 알립니다', 'api reports that it is done')); await send('api', 'pm', 'done'); await wait(500); if (!on()) return;
  await send('pm', 'deploy', 'busy'); if (!on()) return;
  set('deploy', 'ask'); say(L('deploy가 멈추고 나에게 묻습니다', 'deploy stops and asks you')); $('.ask').hidden = false;
}
async function finish(on) { // what an approval sets off
  await send('me', 'deploy', 'done', 1.5); if (!on()) return; set('deploy', 'busy'); await wait(1700); if (!on()) return;
  set('web', 'done'); set('docs', 'done'); set('deploy', 'done'); await send('deploy', 'pm', 'done'); if (!on()) return; await send('pm', 'me', 'done', 1.7);
}
async function answer(go) {
  const on = fresh(); $('.ask').hidden = true; $('.again').hidden = false; $('.again').focus({ preventScroll: true });
  if (!go) { set('deploy', 'idle'); say(L('거절했습니다. deploy는 올리지 않습니다', 'You rejected it. deploy does not deploy')); return; }
  say(L('진행을 눌렀습니다. deploy가 이어서 일합니다', 'You approved it. deploy carries on')); await finish(on); if (on()) say(L('끝났습니다. 결과가 돌아왔습니다', 'Done. The result is back with you'));
}
$('.go').onclick = () => answer(true); $('.no').onclick = () => answer(false); $('.again').onclick = story;

const pick = document.querySelectorAll('.pick button'), phone = $('.phone');
function phoneState(st) { phone.dataset.st = st; $('.phone .told').textContent = { ask: '', go: L('진행을 눌렀습니다', 'You approved it'), no: L('거절했습니다', 'You rejected it') }[st]; }
const CH = [story,
  async (on) => { all({}); await wait(300); if (!on()) return; await send('me', 'pm', 'ask', 1.7); if (on()) set('pm', 'busy'); },
  async (on) => { all({ pm: 'busy' }); await Promise.all(['api', 'web', 'docs'].map(async (k, i) => { await wait(300 + i * 380); if (!on()) return; await send('pm', k, 'busy'); if (on()) set(k, 'busy'); })); if (!on()) return; set('pm', 'idle'); await wait(900); if (on()) await send('api', 'web', 'busy'); if (on()) await send('web', 'api', 'busy'); },
  async (on) => { pick.forEach((b) => b.setAttribute('aria-pressed', false)); $('.picked').textContent = ''; all({ api: 'done', docs: 'busy', web: 'busy' }); await wait(500); if (!on()) return; set('web', 'ask'); await send('web', 'me', 'ask', 1.7); },
  async (on) => { phoneState('ask'); all({ api: 'done', docs: 'busy', web: 'busy' }); await wait(300); if (!on()) return; await send('pm', 'deploy', 'busy'); if (!on()) return; set('deploy', 'ask'); await send('deploy', 'me', 'ask', 1.7); },
  async (on) => { all({ api: 'done', web: 'done', docs: 'done', deploy: 'done' }); for (const k of ['api', 'web', 'docs', 'deploy']) { await wait(260); if (!on()) return; send(k, 'pm', 'done'); } await wait(1300); if (on()) await send('pm', 'me', 'done', 1.7); }];
pick.forEach((b) => b.onclick = async () => { const on = fresh(); pick.forEach((x) => x.setAttribute('aria-pressed', x === b)); $('.picked').textContent = L('web이 이 답을 받아 이어서 만듭니다.', 'web gets this answer and carries on.'); await send('me', 'web', 'busy', 1.5); if (on()) set('web', 'busy'); });
document.querySelectorAll('.phone button').forEach((b) => b.onclick = async () => { const on = fresh(), go = b.value === 'go'; phoneState(b.value); $('.phone .told').focus({ preventScroll: true }); if (go) await finish(on); else set('deploy', 'idle'); });

const chapters = [...document.querySelectorAll('.ch')];
function follow() {
  let n = 0; chapters.forEach((c, i) => { if (c.getBoundingClientRect().top < innerHeight * .55) n = i; });
  if (n !== chapter) { chapter = n; sky.dataset.ch = n; if (n) CH[n](fresh()); else story(); }
  if (still.matches) paint();
}
let seen = true, running = false;
const paint = () => { if (!running) { running = true; last = 0; requestAnimationFrame(frame); } };
new ResizeObserver(() => { size(); paint(); }).observe(sky);
new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) paint(); }).observe(sky);
addEventListener('scroll', follow, { passive: true });
size(); paint(); follow();
