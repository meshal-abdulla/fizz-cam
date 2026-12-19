import { VERT, frag, EFFECTS, COLORS } from './fx.js';
import { LENSES, OVERLAYS, Parts, emo } from './lenses.js';
import { Editor } from './editor.js';
import { Memories } from './memories.js';

const $ = (id) => document.getElementById(id);
const view = $('view'), vctx = view.getContext('2d');
const video = $('video');

// ---------- state ----------
const TABS = { lens: LENSES, effect: EFFECTS, color: COLORS };
const sel = { lens: 0, effect: 0, color: 0 };
let tab = 'lens';
let facing = 'user', stream = null, src = null, srcKind = null, mirror = true, zoom = 1;
let timer = 0, flash = false, recording = null;
let W = 0, H = 0, crop = [0, 0, 1, 1], lastKey = '';
const parts = new Parts();
const lensState = {};
let faces = [], smooth = [], photoFacesDone = false;

// ---------- WebGL ----------
const glc = document.createElement('canvas');
const gl = glc.getContext('webgl', { premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: true });
const buf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
const tex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, tex);
for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
const progs = new Map();
function compile(type, s) {
  const sh = gl.createShader(type); gl.shaderSource(sh, s); gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}
function program(w, b, g) {
  const key = w + '|' + b + '|' + g;
  if (progs.has(key)) return progs.get(key);
  let p = null;
  try {
    p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag(w, b, g)));
    gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (const n of ['uTex', 'uCrop', 'uMirror', 'uTime', 'uAsp', 'uZoom', 'uHasFace', 'uRes', 'uFS', 'uEyes', 'uMC']) u[n] = gl.getUniformLocation(p, n);
    p = { p, u };
  } catch (e) { console.warn('shader', key, e); p = key === 'none|normal|none' ? null : program('none', 'normal', 'none'); }
  progs.set(key, p);
  return p;
}

// ---------- face tracking ----------
let landmarker = null, lmLoading = null;
function loadFaces() {
  if (lmLoading) return lmLoading;
  setStatus('Loading face magic…');
  lmLoading = (async () => {
    // Local copy first (hosted app), then the public CDN (previews).
    const cdn = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0';
    const sources = [
      { js: './vendor/vision_bundle.mjs', wasm: new URL('./vendor/wasm', location.href).href, model: new URL('./vendor/face_landmarker.task', location.href).href },
      { js: cdn + '/vision_bundle.mjs', wasm: cdn + '/wasm', model: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task' },
    ];
    let err;
    for (const s of sources) {
      try {
        const { FilesetResolver, FaceLandmarker } = await import(s.js);
        const fs = await FilesetResolver.forVisionTasks(s.wasm);
        const opts = (delegate) => ({ baseOptions: { modelAssetPath: s.model, delegate }, runningMode: 'VIDEO', numFaces: 3 });
        try { landmarker = await FaceLandmarker.createFromOptions(fs, opts('GPU')); }
        catch (e) { console.warn('GPU face tracking failed, using CPU', e); landmarker = await FaceLandmarker.createFromOptions(fs, opts('CPU')); }
        setStatus('');
        return;
      } catch (e) { err = e; console.warn('face tracking source failed', s.js, e); }
    }
    throw err;
  })().catch((e) => { console.warn(e); setStatus('Face lenses need the full app. Effects and colors work here.', 5000); });
  return lmLoading;
}
const needFace = () => sel.lens > 0;
let lastVideoTime = -1;
function detect() {
  if (!landmarker || !needFace() || !src) return;
  if (srcKind === 'video') {
    if (video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;
  } else if (photoFacesDone) return;
  let res;
  try { res = landmarker.detectForVideo(src, performance.now()); } catch (e) { return; }
  photoFacesDone = srcKind === 'photo';
  const lists = res.faceLandmarks || [];
  // map to screen px and smooth
  smooth = lists.map((lm, i) => {
    const prev = smooth[i];
    const pts = lm.map((q, j) => {
      let x = (q.x - crop[0]) / crop[2], y = (q.y - crop[1]) / crop[3];
      if (mirror) x = 1 - x;
      x = (0.5 + (x - 0.5) * zoom) * W; y = (0.5 + (y - 0.5) * zoom) * H;
      if (prev && prev[j] && srcKind === 'video') { const a = Math.min(0.85, 0.35 + Math.hypot(x - prev[j].x, y - prev[j].y) / (W * 0.04)); x = prev[j].x + (x - prev[j].x) * a; y = prev[j].y + (y - prev[j].y) * a; }
      return { x, y };
    });
    return pts;
  });
  faces = smooth.map(toFace);
}
function toFace(P) {
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const top = P[10], chin = P[152];
  let ux = top.x - chin.x, uy = top.y - chin.y; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
  const a = Math.atan2(ux, -uy);
  const w = d(P[234], P[454]);
  const ea = P[468] || P[33], eb = P[473] || P[263];
  const c = mid(ea, eb);
  const ca = Math.cos(-a), sa = Math.sin(-a);
  const loc = (p) => ({ x: (p.x - c.x) * ca - (p.y - c.y) * sa, y: (p.x - c.x) * sa + (p.y - c.y) * ca });
  let e1 = loc(ea), e2 = loc(eb); if (e1.x > e2.x) [e1, e2] = [e2, e1];
  const mouthC = mid(P[13], P[14]);
  return {
    P, w, a, c, mo: d(P[13], P[14]) / w, mouthC,
    L: { e1, e2, nose: loc(P[1]), mouth: loc(mouthC), top_lip: loc(P[13]), chin: loc(chin), top: loc(top) },
  };
}

// ---------- sizing ----------
function layout() {
  const sw = srcKind === 'video' ? video.videoWidth : src?.width, sh = srcKind === 'video' ? video.videoHeight : src?.height;
  if (!sw || !sh) return false;
  const aspect = srcKind === 'photo' ? sw / sh : innerWidth / innerHeight;
  const key = [sw, sh, aspect.toFixed(3)].join();
  if (key === lastKey) return true;
  lastKey = key;
  let cw = sw, ch = sh;
  if (sw / sh > aspect) cw = sh * aspect; else ch = sw / aspect;
  crop = [(sw - cw) / 2 / sw, (sh - ch) / 2 / sh, cw / sw, ch / sh];
  const k = Math.min(1, 1440 / Math.max(cw, ch));
  W = Math.round(cw * k); H = Math.round(ch * k);
  view.width = glc.width = W; view.height = glc.height = H;
  view.classList.toggle('contain', srcKind === 'photo');
  smooth = []; faces = []; parts.clear();
  return true;
}
addEventListener('resize', () => { lastKey = ''; });

// ---------- render loop ----------
let t0 = performance.now(), tPrev = t0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!src || (srcKind === 'video' && video.readyState < 2) || !layout()) return;
  const t = (now - t0) / 1000, dt = Math.min(0.05, (now - tPrev) / 1000); tPrev = now;
  detect();
  const lens = LENSES[sel.lens], eff = EFFECTS[sel.effect], col = COLORS[sel.color];
  const hasFace = needFace() && faces.length > 0;
  const prog = program(lens.warp || eff.warp || 'none', eff.base || 'normal', lens.grade && sel.color === 0 ? lens.grade : col.id);
  if (!prog) return;
  gl.viewport(0, 0, W, H);
  gl.useProgram(prog.p);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); } catch (e) { return; }
  const u = prog.u;
  gl.uniform1i(u.uTex, 0);
  gl.uniform4f(u.uCrop, ...crop);
  gl.uniform1f(u.uMirror, mirror ? 1 : 0);
  gl.uniform1f(u.uTime, t);
  gl.uniform1f(u.uAsp, W / H);
  gl.uniform1f(u.uZoom, zoom);
  gl.uniform2f(u.uRes, W, H);
  gl.uniform1f(u.uHasFace, hasFace ? 1 : 0);
  if (hasFace) {
    const f = faces[0], P = f.P;
    const ea = P[468] || P[33], eb = P[473] || P[263];
    const n = (p) => [p.x / W, p.y / H];
    gl.uniform4f(u.uEyes, ...n(ea), ...n(eb));
    const ctr = { x: (P[10].x + P[152].x) / 2, y: (P[10].y + P[152].y) / 2 };
    gl.uniform4f(u.uMC, ...n(f.mouthC), ...n(ctr));
    gl.uniform2f(u.uFS, f.w / H, f.mo);
  }
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  vctx.setTransform(1, 0, 0, 1, 0, 0);
  vctx.globalAlpha = 1; vctx.globalCompositeOperation = 'source-over';
  vctx.drawImage(glc, 0, 0);
  const k = { t, dt, W, H, parts, st: lensState[lens.id] || (lensState[lens.id] = {}) };
  if (eff.overlay && OVERLAYS[eff.overlay] && !['polaroid', 'film', 'neonframe', 'loveframe'].includes(eff.overlay)) OVERLAYS[eff.overlay](vctx, k);
  if (hasFace && lens.draw) for (const f of faces) { vctx.save(); try { lens.draw(vctx, f, k); } catch (e) { console.warn(e); } vctx.restore(); }
  parts.step(vctx, dt);
  if (eff.overlay && ['polaroid', 'film', 'neonframe', 'loveframe'].includes(eff.overlay)) OVERLAYS[eff.overlay](vctx, k);
  if (needFace() && !hasFace && landmarker) hintFace(true); else hintFace(false);
}
requestAnimationFrame(frame);

let faceHintT = 0;
function hintFace(on) {
  const el = $('facehint');
  if (on) { if (!faceHintT) faceHintT = performance.now(); if (performance.now() - faceHintT > 900) el.classList.add('on'); }
  else { faceHintT = 0; el.classList.remove('on'); }
}

// ---------- camera ----------
async function startCamera() {
  stopCamera();
  $('start').classList.add('busy');
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    video.srcObject = stream;
    await video.play();
    src = video; srcKind = 'video'; mirror = facing === 'user'; lastKey = ''; zoom = 1;
    document.body.classList.add('live'); document.body.classList.remove('photomode');
    $('start').hidden = true;
    loadFaces();
  } catch (e) {
    console.warn(e);
    $('start').hidden = false;
    $('starterr').textContent = window.self !== window.top ? 'The camera is switched off in this preview. Try every lens on a photo instead — on iPhone you can take one now.' : 'Camera is not available. Allow camera access in Settings → Safari → Camera, or use a photo instead.';
  }
  $('start').classList.remove('busy');
}
function stopCamera() { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; }
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (srcKind === 'video') stopCamera(); }
  else if (srcKind === 'video' && !editor.isOpen) startCamera();
});

function usePhoto(file) {
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(img.src);
    stopCamera();
    src = c; srcKind = 'photo'; mirror = false; zoom = 1; lastKey = ''; photoFacesDone = false; smooth = [];
    document.body.classList.add('live', 'photomode');
    $('start').hidden = true;
    loadFaces().then(() => { photoFacesDone = false; });
    toast('Photo loaded — swipe through the lenses!');
  };
  img.src = URL.createObjectURL(file);
}

// ---------- carousel ----------
const track = $('track'), car = $('carousel');
function renderCarousel() {
  const items = TABS[tab];
  track.innerHTML = items.map((it, i) => {
    const inner = it.sw ? `<span class="sw" style="background:${it.sw}"></span>` : `<span class="em">${it.icon}</span>`;
    return `<button class="it${i === sel[tab] ? ' on' : ''}" data-i="${i}" aria-label="${it.name}">${inner}</button>`;
  }).join('');
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  requestAnimationFrame(() => centerOn(sel[tab], 'instant'));
  updateChips();
}
function centerOn(i, behavior = 'smooth') {
  const el = track.children[i]; if (!el) return;
  car.scrollTo({ left: el.offsetLeft + el.offsetWidth / 2 - car.clientWidth / 2, behavior });
}
let scrollRaf = 0, programmatic = false;
car.addEventListener('scroll', () => {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0;
    const mid = car.scrollLeft + car.clientWidth / 2;
    let best = 0, bd = 1e9;
    [...track.children].forEach((el, i) => { const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
    if (best !== sel[tab]) choose(best);
  });
}, { passive: true });
function choose(i) {
  sel[tab] = i;
  [...track.children].forEach((el, j) => el.classList.toggle('on', j === i));
  const it = TABS[tab][i];
  if (tab === 'lens') { parts.clear(); if (i > 0) loadFaces(); }
  if (tab === 'effect') parts.clear();
  showName(it.name + (it.hint ? ' · ' + it.hint : ''));
  updateChips();
}
let nameT;
function showName(s) { const el = $('lensname'); el.textContent = s; el.classList.add('on'); clearTimeout(nameT); nameT = setTimeout(() => el.classList.remove('on'), 1800); }
function updateChips() {
  const c = [];
  if (sel.lens) c.push(['lens', LENSES[sel.lens].icon + ' ' + LENSES[sel.lens].name]);
  if (sel.effect) c.push(['effect', EFFECTS[sel.effect].icon + ' ' + EFFECTS[sel.effect].name]);
  if (sel.color) c.push(['color', COLORS[sel.color].name]);
  $('chips').innerHTML = c.map(([t, n]) => `<button data-t="${t}">${n} <b>×</b></button>`).join('');
}
$('chips').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const t = b.dataset.t; sel[t] = 0; if (t === tab) renderCarousel(); else updateChips(); parts.clear();
});
$('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.tab; renderCarousel(); } });

// shutter: tap the centred item = photo, hold = video
let pressT = 0, holdTimer = 0, pressIdx = -1;
track.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.it'); if (!b) return;
  pressIdx = +b.dataset.i;
  if (pressIdx !== sel[tab]) return;
  pressT = performance.now();
  holdTimer = setTimeout(() => { holdTimer = 0; startRec(); }, 380);
});
const release = (e) => {
  const b = e.target.closest?.('.it');
  if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; if (pressIdx === sel[tab]) shoot(); }
  else if (recording) stopRec();
  else if (b && pressIdx === +b.dataset.i && pressIdx !== sel[tab]) centerOn(pressIdx);
  pressIdx = -1;
};
track.addEventListener('pointerup', release);
let downX = 0;
track.addEventListener('pointerdown', (e) => { downX = e.clientX; }, true);
track.addEventListener('pointermove', (e) => { if (holdTimer && Math.abs(e.clientX - downX) > 10) { clearTimeout(holdTimer); holdTimer = 0; pressIdx = -1; } });
track.addEventListener('pointercancel', () => { if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; } if (recording) stopRec(); });
track.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- capture ----------
let audioCtx;
function click() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const n = audioCtx.sampleRate * 0.08, b = audioCtx.createBuffer(1, n, audioCtx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3) * 0.5;
    const s = audioCtx.createBufferSource(); s.buffer = b; s.connect(audioCtx.destination); s.start();
  } catch (e) {}
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let busy = false;
async function shoot() {
  if (busy || !src) return; busy = true;
  try {
    if (timer) await countdown(timer);
    const front = srcKind === 'video' && facing === 'user';
    if (flash && front) { $('flash').className = 'ring'; await wait(350); }
    if (flash && !front) await torch(true);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    c.getContext('2d').drawImage(view, 0, 0);
    if (flash && !front) torch(false);
    $('flash').className = 'blink'; setTimeout(() => ($('flash').className = ''), 300);
    click();
    editor.openPhoto(c);
  } finally { busy = false; }
}
async function countdown(n) {
  const el = $('countdown');
  for (let i = n; i > 0; i--) { el.textContent = i; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); await wait(1000); }
  el.textContent = ''; el.classList.remove('pop');
}
async function torch(on) {
  try { await stream?.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }); if (on) await wait(300); } catch (e) {}
}

function startRec() {
  if (recording || !view.captureStream || !window.MediaRecorder) { if (!window.MediaRecorder) toast('Video recording is not supported here'); return; }
  const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const st = view.captureStream(30);
  const rec = new MediaRecorder(st, mime ? { mimeType: mime, videoBitsPerSecond: 6e6 } : {});
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = () => {
    document.body.classList.remove('rec');
    const blob = new Blob(chunks, { type: rec.mimeType || mime || 'video/mp4' });
    if (blob.size > 1000) editor.openVideo(blob); else toast('Hold a little longer to record');
  };
  rec.start(250);
  recording = { rec, t: performance.now(), max: setTimeout(stopRec, 30000) };
  document.body.classList.add('rec');
  const ring = $('recring'); ring.style.transition = 'none'; ring.style.strokeDashoffset = 0; void ring.getBoundingClientRect();
  ring.style.transition = 'stroke-dashoffset 30s linear'; ring.style.strokeDashoffset = -283;
}
function stopRec() {
  if (!recording) return;
  clearTimeout(recording.max);
  try { recording.rec.stop(); } catch (e) {}
  recording = null;
}

// ---------- top controls ----------
$('flip').addEventListener('click', flip);
async function flip() {
  if (srcKind === 'photo') return;
  facing = facing === 'user' ? 'environment' : 'user';
  view.classList.add('flipping'); setTimeout(() => view.classList.remove('flipping'), 400);
  await startCamera();
}
$('timer').addEventListener('click', () => { timer = timer === 0 ? 3 : timer === 3 ? 10 : 0; $('timer').dataset.v = timer || ''; toast(timer ? `Timer: ${timer} seconds` : 'Timer off'); });
$('flashbtn').addEventListener('click', () => { flash = !flash; $('flashbtn').classList.toggle('on', flash); toast(flash ? 'Flash on' : 'Flash off'); });
$('dice').addEventListener('click', () => {
  const r = (n) => (Math.random() * n) | 0;
  sel.lens = 1 + r(LENSES.length - 1);
  sel.effect = Math.random() < 0.5 ? 0 : 1 + r(EFFECTS.length - 1);
  sel.color = Math.random() < 0.4 ? 0 : 1 + r(COLORS.length - 1);
  parts.clear(); loadFaces(); renderCarousel();
  showName('🎲 ' + [LENSES[sel.lens].name, sel.effect && EFFECTS[sel.effect].name, sel.color && COLORS[sel.color].name].filter(Boolean).join(' + '));
  $('dice').animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: 450, easing: 'ease-out' });
});
$('pickbtn').addEventListener('click', () => $('pick').click());
$('pick').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) usePhoto(f); e.target.value = ''; });
$('backcam').addEventListener('click', () => startCamera());
$('opencam').addEventListener('click', () => startCamera());
$('startphoto').addEventListener('click', () => $('pick').click());

// double-tap to flip, pinch to zoom
let lastTap = 0; const pts = new Map(); let pinch0 = null;
view.addEventListener('pointerdown', (e) => {
  pts.set(e.pointerId, e);
  if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z: zoom }; }
  const n = performance.now(); if (pts.size === 1 && n - lastTap < 300) { flip(); lastTap = 0; } else lastTap = n;
});
view.addEventListener('pointermove', (e) => {
  if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e);
  if (pinch0 && pts.size === 2) { const [a, b] = [...pts.values()]; zoom = Math.max(1, Math.min(4, pinch0.z * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch0.d)); smooth = []; }
});
const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null; };
view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);

// ---------- misc UI ----------
let statusT;
function setStatus(s, ms) { const el = $('status'); el.textContent = s; el.classList.toggle('on', !!s); clearTimeout(statusT); if (ms) statusT = setTimeout(() => el.classList.remove('on'), ms); }
let toastT;
export function toast(s) { const el = $('toast'); el.textContent = s; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2000); }

const memories = new Memories({ toast });
const editor = new Editor({ toast, memories, onClose: () => { if (srcKind === 'video' && !stream) startCamera(); } });
$('memories').addEventListener('click', () => memories.open());

// iPhone tip
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone) $('a2hs').hidden = false;

// warm emoji sprites in the background
setTimeout(() => LENSES.forEach((l) => l.icon && emo(l.icon)), 500);

renderCarousel();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
// Start straight away when camera permission was already given
navigator.permissions?.query({ name: 'camera' }).then((p) => { if (p.state === 'granted') startCamera(); }).catch(() => {});
