import { brandImages } from './brand-images.js';
import { showcaseVideo } from './showcase-video.js';
const _v=document.getElementById('vid'); if(_v){_v.muted=true;_v.loop=true;_v.autoplay=true;_v.src=showcaseVideo;_v.play().catch(()=>{});}
document.querySelectorAll('[data-brand-img]').forEach((el,i)=>{el.src=brandImages[i]});
import * as THREE from 'three';
import Lenis from 'lenis';

// Bind to window for compatibility with script-level checks
window.Lenis = Lenis;

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FINE = matchMedia('(hover:hover) and (pointer:fine)').matches;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const expo = x => x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);          // the one curve
const damp = (k, dt) => 1 - Math.exp(-k * dt);                       // frame-rate independent lerp
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ───── one shared ticker; semi-implicit spring at 1/120 s, dt clamp 64 ms ───── */
const subs = new Set(); let last = performance.now(), T = 0;
function tick(now) { const dt = Math.min(.064, (now - last) / 1000); last = now; T += dt; for (const f of subs) { try { f(dt, T, now); } catch (e) { console.warn(e); subs.delete(f); } } requestAnimationFrame(tick); }
requestAnimationFrame(tick);
class Spring {
  constructor(x = 0, k = 130, c = 30, m = 1) { this.x = x; this.t = x; this.v = 0; this.k = k; this.c = c; this.m = m; }
  step(dt) { const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { const a = (-this.k * (this.x - this.t) - this.c * this.v) / this.m; this.v += a * h; this.x += this.v * h; } return this.x; }
  get idle() { return Math.abs(this.v) < .0005 && Math.abs(this.x - this.t) < .0005; }
}

/* ───── text split: units are inline-blocks, plain copy kept for AT ───── */
function split(el) {
  const mode = el.dataset.split;
  const walk = (node, out) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        const parts = n.textContent.split(/(\s+)/);
        for (const p of parts) {
          if (!p) continue;
          if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); continue; }
          if (mode === 'chars') { const w = document.createElement('span'); w.className = 'w'; for (const ch of p) { const s = document.createElement('span'); s.className = 'u'; s.textContent = ch; w.appendChild(s); out.push(s); } frag.appendChild(w); }
          else { const s = document.createElement('span'); s.className = 'u'; s.textContent = p; frag.appendChild(s); out.push(s); }
        }
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n, out);
    }
  };
  const units = []; walk(el, units);
  if (el.dataset.rise) units.forEach(u => u.style.setProperty('--rise', el.dataset.rise));
  if (el.dataset.blur) units.forEach(u => u.style.setProperty('--blur', el.dataset.blur));
  el._units = units; return units;
}
$$('[data-split]').forEach(split);

/* ───── reveal engine: one expo-out curve, per-unit stagger; exits reverse the stagger ───── */
const active = new Set();
function play(units, { delay = 0, stagger = 40, dur = 1200, dir = 1 } = {}) {
  const now = performance.now(), n = units.length;
  units.forEach((u, i) => {
    const j = dir > 0 ? i : n - 1 - i;
    const from = u._p ?? (dir > 0 ? 0 : 1);
    u._a = { t0: now + delay + j * stagger, dur: dir > 0 ? dur : dur * .55, from, to: dir > 0 ? 1 : 0 };
    u.classList.remove('done'); active.add(u);
  });
}
subs.add(() => {
  if (!active.size) return; const now = performance.now();
  for (const u of active) {
    const a = u._a, x = clamp((now - a.t0) / a.dur, 0, 1);
    const p = a.from + (a.to - a.from) * expo(x); u._p = p; u.style.setProperty('--p', p.toFixed(4));
    if (x >= 1) { active.delete(u); if (a.to === 1) u.classList.add('done'); }
  }
});
function setAll(units, p) { units.forEach(u => { u._p = p; u.style.setProperty('--p', p); if (p === 1) u.classList.add('done'); }); }

/* counters: expo-out, tabular, never reflow */
function count(el, delay = 0) {
  const to = +el.dataset.count, pad = +(el.dataset.pad || 0), t0 = performance.now() + delay, dur = 1700;
  const fmt = v => { const s = Math.round(v).toLocaleString('en-US'); return pad ? s.padStart(pad, '0') : s; };
  if (RM) { el.textContent = fmt(to); return; }
  const f = () => { const x = clamp((performance.now() - t0) / dur, 0, 1); el.textContent = fmt(to * expo(x)); if (x >= 1) subs.delete(f); };
  subs.add(f);
}

/* blocks: rise 24px, no blur (block family) */
function playBlk(el, delay) { play([el], { delay, stagger: 0, dur: 1300 }); }

/* scroll reveals — replay on scroll-back, reversed */
const revealEls = $$('[data-reveal]');
if (RM) { revealEls.forEach(el => { setAll(el._units || [el], 1); }); $$('[data-count]').forEach(el => count(el)); }
else {
  const io = new IntersectionObserver(es => es.forEach(e => {
    const el = e.target, units = el._units || [el];
    if (e.isIntersecting) {
      if (el._shown) return; el._shown = true;
      play(units, { delay: +(el.dataset.d || 0), stagger: +(el.dataset.stagger || (el._units ? 60 : 0)), dur: el._units ? 1250 : 1300 });
      $$('[data-count]', el).forEach(c => count(c, +(el.dataset.d || 0) + 150));
    } else if (e.boundingClientRect.top > innerHeight && el._shown) {
      el._shown = false; play(units, { stagger: +(el.dataset.stagger || 40) * .5, dir: -1 });
    }
  }), { threshold: .18, rootMargin: '0px 0px -6% 0px' });
  revealEls.forEach(el => io.observe(el));
}

/* ───── Lenis (lerp .075) on the shared ticker ───── */
let lenis = null;
if (!RM && window.Lenis) { lenis = new Lenis({ lerp: .085, smoothWheel: true }); subs.add((dt, t, now) => lenis.raf(now)); }
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => { const id = a.getAttribute('href'); const t = id.length > 1 && $(id); if (!t) return; e.preventDefault(); lenis ? lenis.scrollTo(t, { offset: 0, duration: 1.6 }) : t.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' }); }));

/* ───── phone menu ───── */
{ const root = document.documentElement, btn = $('#mnav'), panel = $('#mpanel'), behind = [$('main'), $('.foot')];
  const isOpen = () => root.classList.contains('menu-open');
  const set = open => {
    root.classList.toggle('menu-open', open);
    btn.setAttribute('aria-expanded', open); btn.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
    panel.inert = !open; behind.forEach(el => el.inert = open);
    if (lenis) open ? lenis.stop() : lenis.start();
  };
  panel.inert = true;
  btn.addEventListener('click', () => { set(!isOpen()); if (isOpen()) $('a', panel).focus({ preventScroll: true }); });
  $$('a', panel).forEach(a => a.addEventListener('click', () => set(false), true));   // capture: restart Lenis before the anchor scroll
  addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) { set(false); btn.focus(); } });
  matchMedia('(min-width:768px)').addEventListener('change', e => { if (e.matches && isOpen()) set(false); });
}

/* ───── grain jitter (5 offsets / 80 ms) ───── */
{ const g = $('.grain'); let acc = 0; const off = [[0,0],[-8,4],[6,-9],[-3,-6],[9,7]]; let i = 0;
  if (!RM) subs.add(dt => { acc += dt; if (acc > .08) { acc = 0; i = (i + 1) % 5; g.style.transform = `translate(${off[i][0]}%,${off[i][1]}%)`; } }); }

/* ═════════════ LOADER — crown dial ═════════════ */
const rays = $('#rays'), NR = 60, rayEls = [];
for (let i = 0; i < NR; i++) {
  const a = i / NR * Math.PI * 2 - Math.PI / 2, long = i % 5 === 0, r0 = 62, r1 = long ? 98 : 84;
  const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  l.setAttribute('x1', Math.cos(a) * r0); l.setAttribute('y1', Math.sin(a) * r0); l.setAttribute('x2', Math.cos(a) * r1); l.setAttribute('y2', Math.sin(a) * r1);
  l.setAttribute('class', 'ray'); rays.appendChild(l); rayEls.push(l);
}
const milestones = { fonts: 0, figure: 0, feathers: 0, compiled: 0, frame: 0 };
const mark = k => { milestones[k] = 1; };
document.fonts.ready.then(() => mark('fonts'));
let shown = 0, revealed = false; const loadT0 = performance.now(), lc = $('#lc'), loader = $('#loader');
const curtain = new Spring(0, 58, 22);   // curtain {58,22}
function loaderTick(dt) {
  const vals = Object.values(milestones), real = vals.reduce((a, b) => a + b, 0) / vals.length;
  const el = (performance.now() - loadT0) / 1000;
  const creep = Math.min(.18, el / 2.4 * .18);
  let target = Math.max(creep, real < 1 ? real * .92 : 1);
  if (el > 9) target = 1;                                     // failsafe
  shown = Math.min(target, shown + .62 * dt);                 // rate cap .62/s
  lc.textContent = String(Math.floor(shown * 100)).padStart(3, '0');
  const lit = Math.floor(shown * NR); rayEls.forEach((r, i) => r.classList.toggle('on', i < lit));
  if (shown >= 1 && el > 1.8 && !revealed) { if (!loaderTick.hold) loaderTick.hold = performance.now(); if (performance.now() - loaderTick.hold > 260) { revealed = true; curtain.t = 1; startHero(); } }
  if (revealed) { const y = curtain.step(dt); loader.style.transform = `translate3d(0,${-y * 101}%,0)`; if (y > .995) { loader.remove(); subs.delete(loaderTick); } }
}
if (RM) { loader?.remove(); } else subs.add(loaderTick);

/* ═════════════ HERO — figure, wings, feathers ═════════════ */
const hero = $('.hero'), canvas = $('#fig'), wm = $('#wm'), pool = $('#pool');
const IMG_AR = 2200 / 2150;
let renderer, scene, camera, figMesh, shadowMesh, uni, featherBack, featherFront, figRect = { x: 0, y: 0, w: 1, h: 1 };
let W = innerWidth, H = innerHeight, heroVisible = true, glOK = true;
const wing = { sway: new Spring(0, 60, 9), lift: new Spring(-.16, 70, 9) }; // underdamped on purpose: feathers carry air
const ptr = { x: 0, y: 0, tx: 0, ty: 0, ax: 0, ay: 0, px: -1, py: -1, vx: 0, vy: 0, seen: false, sx: W / 2, sy: H / 2 };
const shadowOff = { x: 0, y: 0 };
let figIn = RM ? 1 : 0, figT0 = 0;

const texLoader = new THREE.TextureLoader();
function loadTex(url) { return new Promise((res, rej) => texLoader.load(url, res, undefined, rej)); }

const figVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`;
const figFS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex, uMask;
uniform float uAngL, uAngR, uBias, uAlpha, uShadow, uAR, uTime, uBreath, uFadePx;
uniform vec2 uPivL, uPivR, uLight;
vec2 rot(vec2 uv, vec2 p, float a){ vec2 d = (uv - p) * vec2(uAR, 1.); float c = cos(a), s = sin(a); d = vec2(c*d.x - s*d.y, s*d.x + c*d.y); return p + d / vec2(uAR, 1.); }
void main(){
  vec3 m = texture2D(uMask, vUv).rgb;
  vec2 suv = vUv;
  // wings: rotate about the shoulder roots, weighted by distance from the body (bounded sway)
  suv = rot(suv, uPivL, -uAngL * m.r);
  suv = rot(suv, uPivR, -uAngR * m.g);
  suv = mix(suv, uPivL + (suv - uPivL) * (1. - uBreath), m.r);
  suv = mix(suv, uPivR + (suv - uPivR) * (1. - uBreath), m.g);
  vec2 tx = vec2(1. / 2200., 1. / 2150.);
  if (uShadow > .5) {
    float a = 0.;
    for (int i = 0; i < 8; i++) { float an = float(i) * .785 + .3; a += texture2D(uTex, suv + vec2(cos(an), sin(an)) * tx * 22., 3.).a; }
    a = a / 8.;
    gl_FragColor = vec4(vec3(.33, .26, .19) * a * .2 * uAlpha, a * .2 * uAlpha);
    return;
  }
  vec4 c = texture2D(uTex, suv, uBias * .5);
  if (uBias > .02) {   // entrance defocus: a soft disc gather, never the blocky top mips
    vec4 acc = c;
    for (int i = 0; i < 8; i++) { float an = float(i) * .785; acc += texture2D(uTex, suv + vec2(cos(an), sin(an)) * tx * uBias * 4., uBias * .6); }
    c = acc / 9.;
  }
  if (suv.x < 0. || suv.x > 1. || suv.y < 0. || suv.y > 1.) c = vec4(0.);
  // pseudo-normal from luminance (relight, signed: lights toward the cursor, shades away)
  vec2 px = tx * 1.5;
  float lL = dot(texture2D(uTex, suv - vec2(px.x, 0.), uBias).rgb, vec3(.333));
  float lR = dot(texture2D(uTex, suv + vec2(px.x, 0.), uBias).rgb, vec3(.333));
  float lD = dot(texture2D(uTex, suv - vec2(0., px.y), uBias).rgb, vec3(.333));
  float lU = dot(texture2D(uTex, suv + vec2(0., px.y), uBias).rgb, vec3(.333));
  vec3 n = normalize(vec3((lL - lR) * 9., (lD - lU) * 9., 1.));
  vec2 ld = (uLight - vUv) * vec2(uAR, 1.);
  vec3 L = normalize(vec3(ld * 1.4, .7));
  float lam = dot(n, L);
  vec3 col = c.rgb;
  col *= 1. + (lam - .72) * .38;
  // gilt glint: only where the crown is (warm, saturated)
  float mx = max(col.r, max(col.g, col.b)), mn = min(col.r, min(col.g, col.b));
  float sat = (mx - mn) / (mx + 1e-4);
  float gold = smoothstep(.42, .6, sat) * smoothstep(.12, .22, col.g - col.b) * smoothstep(.25, .45, mx);
  vec3 Hh = normalize(L + vec3(0., 0., 1.));
  float spec = pow(max(dot(n, Hh), 0.), 28.);
  col += gold * spec * vec3(1., .88, .62) * .5;
  // grade, display space: contrast 1.06, split tone (shadows toward cool rim, highlights toward the warm key)
  col = (col - .5) * 1.06 + .5;
  float lu = dot(col, vec3(.299, .587, .114));
  col = mix(col, col * vec3(.9, .94, 1.05), (1. - smoothstep(.2, .7, lu)) * .45);
  col = mix(col, col * vec3(1.025, 1., .965), smoothstep(.55, .95, lu) * .6);
  float a = c.a * uAlpha;
  a *= smoothstep(0., .045, vUv.y) * smoothstep(0., uFadePx, gl_FragCoord.y);  // melt the hem into the next section, wherever the canvas edge is
  gl_FragColor = vec4(col * a, a);
}`;
const featherVS = `
attribute vec4 iA; attribute vec4 iB;   // iA: x, y, rot, size ; iB: cell, bias, alpha, flip
varying vec2 vUv; varying float vBias; varying float vAlpha;
void main(){
  vec2 p = position.xy; p.x *= iB.w;
  float c = cos(iA.z), s = sin(iA.z);
  p = vec2(c*p.x - s*p.y, s*p.x + c*p.y) * iA.w;
  float cell = iB.x; vec2 g = vec2(mod(cell, 3.), 2. - floor(cell / 3.));
  vUv = (g + uv) / 3.; vBias = iB.y; vAlpha = iB.z;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p + iA.xy, 0., 1.);
}`;
const featherFS = `
precision highp float; varying vec2 vUv; varying float vBias; varying float vAlpha; uniform sampler2D uTex;
void main(){ vec4 c = texture2D(uTex, vUv, vBias); float a = c.a * vAlpha; vec3 col = c.rgb * vec3(1., .985, .955); gl_FragColor = vec4(col * a, a); }`;

const FEATH = { back: 14, front: 12 };
const rnd = mulberry32(2241217);
const feathers = [];
function makeFeather(layer, spawnTop) {
  const f = { layer, cell: Math.floor(rnd() * 9), flip: rnd() < .5 ? -1 : 1, ph: rnd() * 6.28, w: .5 + rnd() * .6, sw: 30 + rnd() * 50 };
  resetFeather(f, spawnTop); return f;
}
function resetFeather(f, top) {
  const L = f.layer;
  f.size = L === 0 ? 34 + rnd() * 30 : 54 + rnd() * 40;
  f.bias = L === 0 ? .1 : 0.;
  f.alpha = L === 0 ? .7 + rnd() * .2 : .95;
  f.x = (rnd() - .5) * W * 1.1; f.y = top ? H / 2 + 60 + rnd() * H * .4 : (rnd() - .5) * H;
  f.vx = 0; f.vy = 0; f.fall = (L === 0 ? 14 : 22) + rnd() * 16; f.rot = rnd() * 6.28; f.age = 0; f.fade = top ? 0 : 1;
}
function burst(sx, sy, n) {
  // release feathers from the wing nearest the click
  for (let i = 0; i < n; i++) {
    const pool2 = feathers.filter(q => q.size < 96); const f = pool2[Math.floor(rnd() * pool2.length)];
    f.x = sx - W / 2 + (rnd() - .5) * 120; f.y = H / 2 - sy + (rnd() - .5) * 80;
    const a = rnd() * Math.PI * 2, s = 120 + rnd() * 240; f.vx = Math.cos(a) * s; f.vy = Math.abs(Math.sin(a)) * s * .9 + 60; f.fade = 1;
  }
}

function layoutFigure() {
  W = hero.clientWidth; H = hero.clientHeight;
  const port = W / H < .9;
  let fh, fw;
  if (port) { fw = W * 1.62; fh = fw / IMG_AR; if (fh > H * .78) { fh = H * .78; fw = fh * IMG_AR; } }
  else { fh = H * .985; fw = fh * IMG_AR; if (fw > W * .98) { fw = W * .98; fh = fw / IMG_AR; } }
  figRect = { w: fw, h: fh, x: (W - fw) / 2 + (port ? W * .07 : 0), y: H - fh };
  // wordmark: always keep on a single line, scaled to fit viewport width
  const stack = false;
  wm.classList.toggle('stack', stack);
  const lines = [$('.m1', wm)];
  wm.style.setProperty('--wm-size', '100px');
  const wmax = Math.max(...lines.map(l => l.getBoundingClientRect().width)) || 300;
  const size = 100 * (W * (port ? .92 : .955)) / wmax;
  wm.style.setProperty('--wm-size', size.toFixed(1) + 'px');
  wm.style.setProperty('--wm-top', (port ? H * .145 : Math.max(figRect.y + fh * .07, H * .085)).toFixed(1) + 'px');
  requestAnimationFrame(() => {
    const r = wm.getBoundingClientRect(), hr = hero.getBoundingClientRect(); hero.style.setProperty('--meta-top', (r.bottom - hr.top + 14).toFixed(0) + 'px');
    // never let the meta labels collide with the copy below them on short screens
    requestAnimationFrame(() => { const pairs = [['.hud .meta.l', '.hero-copy'], ['.hud .meta.r', '.hero-side']];
      for (const [a, b] of pairs) { const ea = $(a), eb = $(b); ea.style.visibility = ''; const ra = ea.getBoundingClientRect(), rb = eb.getBoundingClientRect(); if (ra.height && ra.bottom > rb.top - 18) ea.style.visibility = 'hidden'; } });
  });
  if (!renderer) return;
  const dpr = Math.min(devicePixelRatio, W < 768 ? 1.75 : 1.5);
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); if (uni) uni.uFadePx.value = H * dpr * .08;
  camera.left = -W / 2; camera.right = W / 2; camera.top = H / 2; camera.bottom = -H / 2; camera.updateProjectionMatrix();
}

async function initGL() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  } catch (e) { glOK = false; document.documentElement.classList.add('no-webgl'); mark('figure'); mark('feathers'); mark('compiled'); mark('frame'); return; }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;       // pass plates through untouched; grade by hand in display space
  renderer.setClearColor(0x000000, 0);
  scene = new THREE.Scene(); camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  const [tex, mask, ftex] = await Promise.all([loadTex('/assets/hero-figure.webp'), loadTex('/assets/wingmask.png'), loadTex('/assets/feathers.webp')]);
  for (const t of [tex, ftex]) { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); }
  mask.colorSpace = THREE.NoColorSpace; mask.generateMipmaps = false; mask.minFilter = THREE.LinearFilter;
  mark('figure');
  uni = { uTex: { value: tex }, uMask: { value: mask }, uAngL: { value: 0 }, uAngR: { value: 0 }, uBias: { value: 0 }, uAlpha: { value: 0 }, uShadow: { value: 0 }, uAR: { value: IMG_AR }, uTime: { value: 0 }, uBreath: { value: 0 }, uFadePx: { value: 60 }, uPivL: { value: new THREE.Vector2(.37, .47) }, uPivR: { value: new THREE.Vector2(.625, .49) }, uLight: { value: new THREE.Vector2(.3, .8) } };
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: figVS, fragmentShader: figFS, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  figMesh = new THREE.Mesh(geo, mat); figMesh.renderOrder = 2;
  const smat = mat.clone(); smat.uniforms = { ...uni, uShadow: { value: 1 } };
  shadowMesh = new THREE.Mesh(geo, smat); shadowMesh.renderOrder = 1;
  scene.add(shadowMesh, figMesh);
  // feathers: two instanced layers, one behind the figure, one in front
  const mk = (n, order) => {
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(geo.index); g.setAttribute('position', geo.attributes.position); g.setAttribute('uv', geo.attributes.uv);
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ uniforms: { uTex: { value: ftex } }, vertexShader: featherVS, fragmentShader: featherFS, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = order; mesh.frustumCulled = false; scene.add(mesh); return mesh;
  };
  featherBack = mk(FEATH.back, 0); featherFront = mk(FEATH.front, 3);
  for (let i = 0; i < FEATH.back; i++) feathers.push(makeFeather(0, false));
  for (let i = 0; i < FEATH.front; i++) feathers.push(makeFeather(1, false));
  mark('feathers');
  layoutFigure(); placeMeshes(0);
  renderer.initTexture(tex); renderer.initTexture(ftex); renderer.initTexture(mask);
  try { await renderer.compileAsync(scene, camera); } catch (e) { renderer.compile(scene, camera); }
  mark('compiled');
  renderer.render(scene, camera); requestAnimationFrame(() => mark('frame'));
  subs.add(heroTick);
}

function placeMeshes(scrollP) {
  const { w, h, x, y } = figRect;
  const sink = scrollP * H * .22;                                  // the figure lags the page: depth
  const cx = x + w / 2 - W / 2 + ptr.ax * -10, cy = H / 2 - (y + h / 2) - sink + ptr.ay * 6;
  const sIn = 1.06 - .06 * expo(figIn), sc = sIn * (1 + scrollP * .04);
  figMesh.position.set(cx, cy, 0); figMesh.scale.set(w * sc, h * sc, 1);
  shadowMesh.position.set(cx + shadowOff.x, cy + shadowOff.y, 0); shadowMesh.scale.set(w * sc * 1.012, h * sc * 1.012, 1);
}

function writeFeathers(dt, t) {
  const A0 = featherBack.geometry.attributes.iA, B0 = featherBack.geometry.attributes.iB, A1 = featherFront.geometry.attributes.iA, B1 = featherFront.geometry.attributes.iB;
  let i0 = 0, i1 = 0;
  const pxw = ptr.sx - W / 2, pyw = H / 2 - ptr.sy, speed = Math.hypot(ptr.vx, ptr.vy);
  const vis = clamp((T - figT0 - .9) / 1.6, 0, 1);
  for (const f of feathers) {
    if (!RM) {
      f.age += dt;
      // falling-leaf: pendulum sway + slow descent; the wake of the cursor pushes them (memory through velocity + drag)
      const sway = Math.sin(t * f.w + f.ph);
      const dx = f.x - pxw, dy = f.y - pyw, d2 = dx * dx + dy * dy, R = f.layer ? 170 : 120;
      if (ptr.seen && d2 < R * R && speed > 40) { const k = (1 - Math.sqrt(d2) / R) * Math.min(speed, 1600) * .9 * dt * (f.layer ? 1.2 : .7); f.vx += ptr.vx / speed * k * 60 * dt + dx * .02; f.vy += -ptr.vy / speed * k * 60 * dt + dy * .02; }
      f.vx *= Math.exp(-1.4 * dt); f.vy *= Math.exp(-1.4 * dt);
      f.x += (f.vx + sway * f.sw * .9) * dt; f.y += (f.vy - f.fall * (1 + .4 * Math.cos(t * f.w * 2 + f.ph))) * dt;
      f.rot += (sway * .55 * dt) + f.vx * .0008 * dt;
      f.fade = Math.min(1, f.fade + dt * .6);
      if (f.y < -H / 2 - 160 || f.x < -W / 2 - 240 || f.x > W / 2 + 240) resetFeather(f, true);
    }
    const rot = f.rot + Math.sin(t * f.w + f.ph) * .35;
    const a = f.alpha * f.fade * vis * heroFade;
    if (f.layer === 0) { A0.array.set([f.x, f.y, rot, f.size], i0 * 4); B0.array.set([f.cell, f.bias, a, f.flip], i0 * 4); i0++; }
    else { A1.array.set([f.x, f.y, rot, f.size], i1 * 4); B1.array.set([f.cell, f.bias, a, f.flip], i1 * 4); i1++; }
  }
  A0.needsUpdate = B0.needsUpdate = A1.needsUpdate = B1.needsUpdate = true;
}

let heroFade = 1, lastBeat = 0; const heroChrome = $$('.hero-copy, .hero-side, .hud .meta, .cue');
function heroTick(dt, t) {
  if (!heroVisible) return;
  const scrollY = lenis ? lenis.scroll : window.scrollY, p = clamp(scrollY / H, 0, 1);
  heroFade = 1 - clamp((p - .55) / .45, 0, 1);
  // pointer: two cascaded lerps — a lean, not a snap; amplitude bounded by tanh
  ptr.ax += (ptr.tx - ptr.ax) * damp(5.5, dt); ptr.ay += (ptr.ty - ptr.ay) * damp(5.5, dt);
  ptr.vx *= Math.exp(-6 * dt); ptr.vy *= Math.exp(-6 * dt);
  if (figT0 && !RM) figIn = clamp((T - figT0) / 2.5, 0, 1);
  // wings: sway toward the cursor side, lift from cursor height + pace, breathe at rest, fold as you leave
  wing.sway.t = .05 * Math.tanh(ptr.ax * 1.3) / Math.tanh(1.3);
  const idle = Math.sin(t * 1.15) * .012 + Math.sin(t * .53 + 1.3) * .006;
  if (figT0) wing.lift.t = .018 * ptr.ay + idle - p * .09;
  const pace = Math.min(1, Math.hypot(ptr.vx, ptr.vy) / 2600);
  wing.lift.v += pace * 1.6 * dt;
  wing.sway.step(dt); wing.lift.step(dt);
  const lift = .13 * Math.tanh(wing.lift.x / .13), sway = .06 * Math.tanh(wing.sway.x / .06);
  uni.uAngL.value = sway - lift; uni.uAngR.value = sway + lift;
  uni.uBreath.value = Math.sin(t * 1.15) * .004 + lift * .05;
  uni.uAlpha.value = (RM ? 1 : expo(clamp((T - figT0) / 1.1, 0, 1)) * (figT0 ? 1 : 0));
  uni.uBias.value = RM ? 0 : (1 - expo(clamp((T - figT0) / 1.8, 0, 1))) * 3;
  uni.uTime.value = t;
  // the key light follows the cursor (with memory); shadow is thrown away from it
  const lx = (ptr.sx - figRect.x) / figRect.w, ly = 1 - (ptr.sy - figRect.y) / figRect.h;
  const lt = ptr.seen ? [lx, ly] : [.18, .95];
  uni.uLight.value.x += (lt[0] - uni.uLight.value.x) * damp(3, dt); uni.uLight.value.y += (lt[1] - uni.uLight.value.y) * damp(3, dt);
  const sdx = (.5 - uni.uLight.value.x) * 40 + 18, sdy = (.55 - uni.uLight.value.y) * 26 - 10;
  shadowOff.x += (clamp(sdx, -40, 46) - shadowOff.x) * damp(3, dt); shadowOff.y += (clamp(sdy, -30, 16) - shadowOff.y) * damp(3, dt);
  placeMeshes(p);
  writeFeathers(dt, t);
  // the wordmark is the far plane: it drifts against the cursor and sinks slower than the figure
  wm.style.setProperty('--wmx', (ptr.ax * 14).toFixed(2) + 'px'); wm.style.setProperty('--wmy', (scrollY * .42 + ptr.ay * -5).toFixed(2) + 'px');
  pool.style.transform = `translate3d(${ptr.sx}px,${ptr.sy}px,0)`;
  const fo = (1 - clamp(p * 2.6, 0, 1)).toFixed(3); for (const el of heroChrome) el.style.opacity = fo;
  renderer.render(scene, camera);
}

/* pointer — snap to the first event (a discovery, not a journey from 0,0) */
function onMove(e) {
  const r = hero.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  const now = performance.now();
  if (!ptr.seen) { ptr.seen = true; ptr.sx = sx; ptr.sy = sy; ptr.tx = ptr.ax = (sx / W) * 2 - 1; ptr.ty = ptr.ay = -((sy / H) * 2 - 1); ptr.lt = now; return; }
  const dt = Math.max(8, now - (ptr.lt || now)) / 1000; ptr.lt = now;
  const vx = (sx - ptr.sx) / dt, vy = (sy - ptr.sy) / dt; ptr.vx += (vx - ptr.vx) * .35; ptr.vy += (vy - ptr.vy) * .35;
  ptr.sx = sx; ptr.sy = sy; ptr.tx = (sx / W) * 2 - 1; ptr.ty = -((sy / H) * 2 - 1);
}
hero.addEventListener('pointermove', onMove, { passive: true });
hero.addEventListener('pointerdown', e => {
  if (e.target.closest('a,button') || !uni) return;
  onMove(e);
  if (T - lastBeat < .35) return; lastBeat = T;
  wing.lift.v += 1.9;                       // a wing beat: the spring carries it, overshoots once and settles
  burst(ptr.sx, ptr.sy, 7);
});
new IntersectionObserver(es => es.forEach(e => { heroVisible = e.isIntersecting; }), { threshold: 0 }).observe(hero);

let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { layoutFigure(); if (uni) placeMeshes(0); }, 80); });
layoutFigure();
document.fonts.ready.then(layoutFigure);
initGL().catch(e => { console.warn('WebGL figure failed', e); glOK = false; document.documentElement.classList.add('no-webgl'); ['figure', 'feathers', 'compiled', 'frame'].forEach(mark); });

/* ═════════════ the gated entrance timeline (fires as the curtain starts to leave) ═════════════ */
const heroBlk = $$('.hero .blk'), heroSplits = $$('.hero [data-split]');
function startHero() {
  figT0 = T + .3;
  setTimeout(() => { wing.lift.t = 0; }, 300);                     // wings open as the figure settles
  const wmUnits = [...$$('.wm-line', wm)].filter(l => getComputedStyle(l).display !== 'none').flatMap(l => l._units);
  play(wmUnits, { delay: 520, stagger: 75, dur: 1500 });
  heroSplits.filter(el => !el.classList.contains('wm-line')).forEach(el => play(el._units, { delay: +(el.dataset.d || 0), stagger: +(el.dataset.stagger || 110), dur: 1300 }));
  heroBlk.forEach(el => playBlk(el, +(el.dataset.d || 0)));
  $$('.hero [data-count]').forEach(c => count(c, 1800));
  // nav drops in
  $$('.nav > *').forEach((n, i) => { n.animate([{ opacity: 0, transform: n.classList.contains('links') ? 'translate(-50%,-14px)' : 'translateY(-14px)', filter: 'blur(6px)' }, { opacity: 1, transform: n.classList.contains('links') ? 'translate(-50%,0)' : 'translateY(0)', filter: 'blur(0)' }], { duration: 1100, delay: 120 + i * 90, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }); });
}
if (RM) {
  figT0 = .0001; wing.lift.x = wing.lift.t = 0; figIn = 1;
  $$('.hero [data-split]').forEach(el => setAll(el._units, 1)); setAll(heroBlk, 1); $$('.hero [data-count]').forEach(c => count(c));
} else {
  $$('.hero .blk[data-bx]').forEach(el => el.style.setProperty('--bx', el.dataset.bx));
}

/* scroll cue: a gaussian band down a 1px track (no keyframes) */
{ const i = $('#cueI'); if (!RM) subs.add((dt, t) => { const x = (t * .45) % 1; i.style.transform = `translateX(${(-40 + x * 290).toFixed(1)}%)`; i.style.opacity = Math.sin(x * Math.PI).toFixed(3); }); }

/* ═════════════ LOOKBOOK BELT — drag, throw, snap ═════════════ */
const LOOKS = [
  { img: 'look1', name: 'Music', hr: 'vocal & recording', mat: 'Vocal coaching · songwriting · studio production · label release strategy' },
  { img: 'look2', name: 'Acting', hr: 'screen & stage', mat: 'Camera technique · character work · commercial casting · dramatic coaching' },
  { img: 'look4', name: 'Hosting', hr: 'live & broadcast', mat: 'Emcee mastery · brand storytelling · red carpet · live audience command' },
  { img: 'look3', name: 'Dancing', hr: 'choreography', mat: 'Stage movement · music video performance · tour choreography · live formations' },
  { img: 'look5', name: 'Instruments', hr: 'live musicianship', mat: 'Session mastery · arrangement · live band direction · multi-instrumentalism' },
];
const belt = $('#belt'), cards = [];
LOOKS.forEach((l, i) => {
  const c = document.createElement('figure'); c.className = 'card';
  c.innerHTML = `<div class="ph"><img src="/assets/${l.img}.webp" alt="Discipline ${String(i + 1).padStart(2, '0')}, ${l.name}: ${l.mat}" loading="lazy" draggable="false"><div class="spot"></div></div><span class="no mono">Discipline ${String(i + 1).padStart(2, '0')}</span><span class="tg mono">${l.hr}</span>`;
  belt.appendChild(c); cards.push(c);
});
const beltS = new Spring(0, 120, 24); let drag = null, activeLook = -1, beltVisible = false, dragMoved = false;
const spacing = () => cards[0].offsetWidth * 1.1;
function setLook(i) {
  if (i === activeLook) return; activeLook = i; const l = LOOKS[i];
  const ln = $('#lookname'); ln.innerHTML = `${l.name}<em>${l.hr}</em>`; ln.dataset.split = 'chars'; split(ln); RM ? setAll(ln._units, 1) : play(ln._units, { stagger: 26, dur: 900 });
  const lm = $('#lookmat'); lm.textContent = l.mat; lm.dataset.split = 'words'; split(lm); RM ? setAll(lm._units, 1) : play(lm._units, { stagger: 22, dur: 900, delay: 80 });
  $('#lookno').textContent = String(i + 1).padStart(2, '0');
}
function layoutBelt() {
  const off = beltS.x, sp = spacing();
  cards.forEach((c, i) => {
    const d = i - off, ad = Math.abs(d);
    const x = Math.sign(d) * (Math.min(ad, 1) * sp + Math.max(ad - 1, 0) * sp * 1.1), z = -Math.min(ad, 3) * 70, ry = clamp(-d * 7, -14, 14), s = 1 - Math.min(ad, 2) * .05;
    c.style.transform = `translate3d(${x.toFixed(1)}px,${(ad * ad * 6).toFixed(1)}px,${z}px) rotateY(${ry.toFixed(2)}deg) scale(${s.toFixed(3)})`;
    c.style.zIndex = 10 - Math.round(ad);
    c.style.opacity = clamp(1.25 - ad * .22, 0, 1);
  });
  $('#lookbar').style.transform = `translateX(${(clamp(off, 0, 4) * 100).toFixed(1)}%)`;
  setLook(clamp(Math.round(off), 0, 4));
}
const go = i => { beltS.t = clamp(i, 0, LOOKS.length - 1); };
belt.addEventListener('pointerdown', e => { dragMoved = false; drag = { x0: e.clientX, o0: beltS.x, lx: e.clientX, lt: performance.now(), v: 0 }; belt.setPointerCapture(e.pointerId); belt.classList.add('drag'); });
belt.addEventListener('pointermove', e => {
  if (!drag) return; const now = performance.now(), sp = spacing(); if (Math.abs(e.clientX - drag.x0) > 6) dragMoved = true;
  const o = drag.o0 - (e.clientX - drag.x0) / sp; beltS.x = beltS.t = clamp(o, -.4, LOOKS.length - .6); beltS.v = 0;
  const dt = Math.max(1, now - drag.lt) / 1000; drag.v = drag.v * .6 + (-(e.clientX - drag.lx) / sp / dt) * .4; drag.lx = e.clientX; drag.lt = now;
});
const endDrag = () => { if (!drag) return; const proj = beltS.x + clamp(drag.v * .22, -1.6, 1.6); go(Math.round(proj)); beltS.v = drag.v * .5; drag = null; belt.classList.remove('drag'); };
belt.addEventListener('pointerup', endDrag); belt.addEventListener('pointercancel', endDrag);
belt.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { go(Math.round(beltS.t) + 1); e.preventDefault(); } if (e.key === 'ArrowLeft') { go(Math.round(beltS.t) - 1); e.preventDefault(); } });
$('#prev').onclick = () => go(Math.round(beltS.t) - 1); $('#next').onclick = () => go(Math.round(beltS.t) + 1);
cards.forEach((c, i) => c.addEventListener('click', () => { if (!dragMoved && Math.abs(beltS.x - i) > .3) go(i); }));
// spotlight + tilt on the front card (tilt 6.5° on 170/26 → here a 4° lean)
cards.forEach(c => {
  c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%'); c.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%'); c.style.setProperty('--so', 1); });
  c.addEventListener('pointerleave', () => c.style.setProperty('--so', 0));
});
new IntersectionObserver(es => es.forEach(e => beltVisible = e.isIntersecting)).observe(belt);
layoutBelt();
subs.add(dt => { if (!beltVisible) return; if (!drag) beltS.step(dt); layoutBelt(); });

/* ═════════════ MARQUEE — scroll-linked ═════════════ */
{ const m = $('#marq'), ray = `<svg viewBox="-12 -12 24 24" fill="none" stroke="currentColor" stroke-width=".8">${Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2, r = i % 2 ? 6.5 : 11; return `<line x1="${(Math.cos(a) * 3).toFixed(2)}" y1="${(Math.sin(a) * 3).toFixed(2)}" x2="${(Math.cos(a) * r).toFixed(2)}" y2="${(Math.sin(a) * r).toFixed(2)}"/>`; }).join('')}</svg>`;
  const words = ['Music', 'Acting', 'Hosting', 'Dancing', 'Musical Instruments', 'Brand Talent'];
  const seq = words.map(w => `<span>${w}${ray}</span>`).join('');
  m.innerHTML = seq + seq + seq;
  let x = 0, w = 0, mv = false; new IntersectionObserver(es => es.forEach(e => mv = e.isIntersecting)).observe(m);
  let lastY = 0;
  subs.add(dt => { if (!mv && !RM) return; w = w || m.scrollWidth / 3; const y = lenis ? lenis.scroll : scrollY; const v = y - lastY; lastY = y; x -= (RM ? 0 : 22 * dt) + v * .35; x = ((x % w) - w) % w; m.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`; });
}

/* ═════════════ ATELIER plates — clip wipe, inner zoom, parallax, spotlight tilt ═════════════ */
const plates = $$('.plate');
plates.forEach(pl => {
  const fr = $('.frame', pl), img = $('img', fr);
  pl._tilt = { x: new Spring(0, 170, 26), y: new Spring(0, 170, 26) };
  fr.addEventListener('pointermove', e => { const r = fr.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height; fr.style.setProperty('--mx', u * 100 + '%'); fr.style.setProperty('--my', v * 100 + '%'); fr.style.setProperty('--so', 1); pl._tilt.x.t = (v - .5) * -5; pl._tilt.y.t = (u - .5) * 5; });
  fr.addEventListener('pointerleave', () => { fr.style.setProperty('--so', 0); pl._tilt.x.t = pl._tilt.y.t = 0; });
  pl._wipe = RM ? 1 : 0; pl._wt0 = 0;
  if (!RM) new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && !pl._wt0) pl._wt0 = performance.now(); }), { threshold: .2 }).observe(pl);
  pl._fr = fr; pl._img = img;
});
subs.add(dt => {
  const vh = innerHeight;
  for (const pl of plates) {
    const r = pl.getBoundingClientRect(); if (r.bottom < -200 || r.top > vh + 200) continue;
    if (pl._wt0) pl._wipe = expo(clamp((performance.now() - pl._wt0) / 1800, 0, 1));
    const rel = (r.top + r.height / 2 - vh / 2) / vh;
    const par = RM ? 0 : rel * +pl.dataset.speed * vh;
    pl._tilt.x.step(dt); pl._tilt.y.step(dt);
    pl._fr.style.setProperty('--ci', ((1 - pl._wipe) * 100).toFixed(2) + '%');
    pl._fr.style.transform = `perspective(1200px) translate3d(0,${par.toFixed(1)}px,0) rotateX(${pl._tilt.x.x.toFixed(2)}deg) rotateY(${pl._tilt.y.x.toFixed(2)}deg)`;
    pl._img.style.setProperty('--is', (1.15 - .15 * pl._wipe + rel * .03).toFixed(4));
  }
});

/* ═════════════ FILM — the room opens; the panel plays in view ═════════════ */
const room = $('.film .room'), vid = $('#vid'), screen = $('#screen'), tc = $('#tc');
let userPaused = false, filmVis = false;
function setPlaying(on) {
  if (on) { vid.play().then(() => screen.classList.add('playing')).catch(() => {}); }
  else vid.pause();
  $('#playlab').textContent = on ? 'Pause the film' : 'Play the film';
}
new IntersectionObserver(es => es.forEach(e => { filmVis = e.isIntersecting; if (filmVis && !userPaused && !RM) { vid.preload = 'auto'; setPlaying(true); } else if (!filmVis) vid.pause(); }), { threshold: .25 }).observe(screen);
const toggleFilm = e => { e.preventDefault(); userPaused = !vid.paused; setPlaying(vid.paused); };
screen.addEventListener('click', toggleFilm); $('#playbtn').addEventListener('click', toggleFilm);
if (RM) $('#playlab').textContent = 'Play the film';
subs.add(() => {
  const r = room.getBoundingClientRect(), vh = innerHeight;
  if (r.bottom < 0 || r.top > vh) return;
  const p = RM ? 1 : clamp((vh - r.top) / (vh * .85), 0, 1), e = expo(p);
  room.style.setProperty('--fi', ((1 - e) * 5).toFixed(3) + '%'); room.style.setProperty('--fx', ((1 - e) * 4).toFixed(3) + '%'); room.style.setProperty('--fr', ((1 - e) * 2).toFixed(3) + 'rem');
  const s = vid.currentTime || 0, cc = Math.floor((s % 1) * 100);
  tc.textContent = `00 : ${String(Math.floor(s)).padStart(2, '0')} : ${String(cc).padStart(2, '0')}`;
  $('#recdot').style.opacity = vid.paused ? .35 : (.55 + .45 * Math.sin(T * 4));
});

/* ═════════════ MAISONS — live local time, hover peek ═════════════ */
const rowsEl = $$('.row');
function clocks() {
  rowsEl.forEach(r => {
    const tz = r.dataset.tz, d = new Date();
    const hm = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
    const h = +hm.slice(0, 2); const open = h >= 10 && h < 19;
    $('.time', r).textContent = hm; const st = $('.st', r); st.classList.toggle('open', open); $('span', st).textContent = open ? 'Desk open' : 'By appointment';
  });
}
clocks(); setInterval(clocks, 20000);
{ const peek = $('#peek'), imgs = $$('img', peek), px = new Spring(0, 175, 26), py = new Spring(0, 175, 26), op = new Spring(0, 175, 26), rot = new Spring(0, 120, 20); let on = false, lx = 0;
  rowsEl.forEach(r => { r.addEventListener('pointerenter', e => { const w = peek.offsetWidth, h = peek.offsetHeight; px.t = e.clientX + 48; py.t = e.clientY - h * .62; if (op.x < .02) { px.x = px.t; py.x = py.t; } on = true; op.t = 1; imgs.forEach((im, i) => im.classList.toggle('on', i === +r.dataset.img)); }); r.addEventListener('pointerleave', () => { on = false; op.t = 0; }); });
  $('#rows').addEventListener('pointermove', e => { const w = peek.offsetWidth, h = peek.offsetHeight; px.t = e.clientX + 48; py.t = e.clientY - h * .62; if (!op.x || op.x < .01) { px.x = px.t; py.x = py.t; } rot.t = clamp((e.clientX - lx) * .25, -8, 8); lx = e.clientX; });
  subs.add(dt => { if (op.idle && !on && op.x < .002) { peek.style.opacity = 0; return; } px.step(dt); py.step(dt); op.step(dt); rot.t *= Math.exp(-6 * dt); rot.step(dt); peek.style.opacity = op.x.toFixed(3); peek.style.transform = `translate3d(${px.x.toFixed(1)}px,${py.x.toFixed(1)}px,0) rotate(${rot.x.toFixed(2)}deg) scale(${(.9 + .1 * op.x).toFixed(3)})`; });
}

/* ═════════════ COMMISSION — spring toggle, accordion on springs ═════════════ */
{ const knob = $('#knob'), ks = new Spring(0, 320, 22), btns = $$('.toggle button');
  const data = [
    { v: [5, 48, 360], fmt: ['5', '48h', '360°'], labels: ['Talent disciplines', 'Shortlist turnaround', 'Marketing & casting'] },
    { v: [5, 12, 100], fmt: ['5', '12w', '1:1'], labels: ['Core tracks', 'Grooming programme', 'Label mentorship'] },
  ];
  const nums = [$('#t0'), $('#t1'), $('#t2')];
  const labs = [$('#t0k'), $('#t1k'), $('#t2k')];
  let cur = [5, 48, 360], from = cur.slice(), to = cur.slice(), activeMode = 0, t0 = 0;
  btns.forEach(b => b.addEventListener('click', () => {
    const k = +b.dataset.k; activeMode = k;
    btns.forEach(x => x.setAttribute('aria-pressed', x === b));
    ks.t = k; from = cur.slice(); to = data[k].v.slice(); t0 = performance.now();
    data[k].labels.forEach((lbl, idx) => { if (labs[idx]) labs[idx].textContent = lbl; });
  }));
  subs.add(dt => {
    ks.step(dt); knob.style.transform = `translateX(${(ks.x * 100).toFixed(2)}%)`;
    if (t0) {
      const x = clamp((performance.now() - t0) / 900, 0, 1), e = RM ? 1 : expo(x);
      cur = from.map((f, i) => f + (to[i] - f) * e);
      if (x >= 1) {
        t0 = 0;
        data[activeMode].fmt.forEach((txt, i) => { nums[i].textContent = txt; });
      } else {
        nums[0].textContent = Math.round(cur[0]);
        nums[1].textContent = Math.round(cur[1]) + (activeMode === 0 ? 'h' : 'w');
        nums[2].textContent = activeMode === 0 ? Math.round(cur[2]) + '°' : Math.round(cur[2]) + '%';
      }
    }
  });
}
$$('.qa').forEach(qa => {
  const b = $('button', qa), ans = $('.ans', qa), s = new Spring(0, 175, 26); qa._s = s;
  b.addEventListener('click', () => { const open = s.t === 0; $$('.qa').forEach(o => { if (o !== qa && o._s.t) { o._s.t = 0; $('button', o).setAttribute('aria-expanded', 'false'); } }); s.t = open ? 1 : 0; b.setAttribute('aria-expanded', open); });
  subs.add(dt => { if (s.idle && !qa._live) return; qa._live = !s.idle; s.step(dt); if (RM) s.x = s.t; const h = $('p', ans).offsetHeight; ans.style.height = (Math.max(0, s.x) * h).toFixed(1) + 'px'; qa.style.setProperty('--o', clamp(s.x, 0, 1).toFixed(3)); $('p', ans).style.opacity = clamp(s.x * 1.4 - .2, 0, 1).toFixed(3); });
});
$('#fitting').addEventListener('submit', e => { e.preventDefault(); const c = $('#city').value; const m = $('#fmsg'); m.textContent = `Received — our ${c} desk will respond within 24 hours.`; m.dataset.split = 'words'; split(m); RM ? setAll(m._units, 1) : play(m._units, { stagger: 40, dur: 900 }); e.target.reset(); });

/* ═════════════ nav theme + active link ═════════════ */
{ const nav = $('#nav'), cur = $('#cur'), secs = $$('[data-theme]'), links = $$('.links a');
  subs.add(() => {
    const y = 40; let theme = 'light', id = '';
    for (const s of secs) { const r = (s.classList.contains('film') ? $('.room', s) : s).getBoundingClientRect(); if (r.top <= y && r.bottom > y) { theme = s.dataset.theme; } if (r.top <= innerHeight * .45 && r.bottom > innerHeight * .45 && s.id) id = s.id; }
    nav.classList.toggle('night', theme === 'night');
    nav.style.setProperty('--veil', clamp(((lenis ? lenis.scroll : scrollY) - innerHeight * .6) / 200, 0, 1).toFixed(3));
    links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + id));
    const fr = $('.film .room').getBoundingClientRect(); cur.classList.toggle('night', ptrY > fr.top && ptrY < fr.bottom);
  });
}

/* ═════════════ cursor (double ring; label pill for drag/film) ═════════════ */
let ptrX = -100, ptrY = -100;
{ const cur = $('#cur'), dot = $('.dot', cur), ring = $('.ring', cur), tag = $('.tag', cur); const rx = new Spring(-100, 170, 26), ry = new Spring(-100, 170, 26), ts = new Spring(0, 320, 22); let label = '';
  addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; if (ptrX < -50) { rx.x = e.clientX; ry.x = e.clientY; } ptrX = e.clientX; ptrY = e.clientY; rx.t = ptrX; ry.t = ptrY;
    relabel(e.target); }, { passive: true });
  function relabel(t) { if (!t || !t.closest) return; const l = t.closest('#belt') ? 'Drag' : t.closest('#screen') ? (vid.paused ? 'Play' : 'Pause') : t.closest('.hero') && !t.closest('a,button') ? 'Click — beat' : '';
    if (l !== label) { label = l; if (l) tag.textContent = l; ts.t = l ? 1 : 0; } }
  addEventListener('scroll', () => { if (ptrX > -50) relabel(document.elementFromPoint(ptrX, ptrY)); }, { passive: true });
  if (FINE) subs.add(dt => { rx.step(dt); ry.step(dt); ts.step(dt); dot.style.transform = `translate3d(${ptrX}px,${ptrY}px,0)`; ring.style.transform = `translate3d(${rx.x.toFixed(1)}px,${ry.x.toFixed(1)}px,0) scale(${(1 - ts.x * .4).toFixed(3)})`; tag.style.transform = `translate3d(calc(${rx.x.toFixed(1)}px - 50%),calc(${(ry.x + 34).toFixed(1)}px - 50%),0) scale(${Math.max(0, ts.x).toFixed(3)})`; });
}
