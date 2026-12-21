// Engine: three.js renderer, golden-hour sky and night, camera, movement, agents' routines, the majlis and village life.
'use strict';
(() => {
const V = window.V, T = THREE, CELL = V.CELL, B3 = V.B3, m = v => v / 16;
const G = V.game = { t: 0, hour: 16.25, speed: 1 / 40, started: false };
let renderer, scene, camera, composer, bloomPass, finalPass, sun, hemi, pmrem, skyScene, skyMesh, skyGround, envOut = null, envIn = null, lastEnvH = -99;
let S = null, fps = { acc: 0, n: 0, pr: 1, t: 0 };
const scenes = {}, worlds = {}, keys = new Set(), pool = [];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fmtTime = h => { const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 60), ap = hh >= 12 ? 'pm' : 'am', h12 = hh % 12 || 12; return `${h12}:${String(mm).padStart(2, '0')} ${ap}`; };
G.fmtTime = () => fmtTime(G.hour);
G.partOfDay = () => { const h = G.hour; return h < 5 ? 'late at night' : h < 7 ? 'dawn' : h < 11 ? 'morning' : h < 14 ? 'midday' : h < 17 ? 'afternoon' : h < 19 ? 'sunset' : h < 21.5 ? 'evening' : 'night'; };
G.portraits = [];

/* ---------- light through the day: the sun always rakes in from the upper left ---------- */
const SUN_DIR = new T.Vector3(-1, 0, -.62).normalize();
const C = h => new T.Color(h);
const PAL = { noon: C('#fff0d8'), gold: C('#ffb262'), moon: C('#7f9cff'), skyDay: C('#c9d8f0'), skyGold: C('#ffc996'), skyNight: C('#26366c'), gDay: C('#b0875a'), gNight: C('#1e1820'),
  fogDay: C('#e2cfb0'), fogGold: C('#e9b98a'), fogNight: C('#161d36') };
function lightState(h) {
  const elev = Math.sin((h - 6.1) / 12.2 * Math.PI) * 64, day = smooth(-5, 7, elev), gold = day * (1 - smooth(7, 32, elev)), night = 1 - smooth(-12, 1, elev);
  const sunC = PAL.noon.clone().lerp(PAL.gold, gold); sunC.lerp(PAL.moon, night);
  const sunI = day * (2.05 + gold * .45) + night * .34;
  const keyElev = lerp(38, Math.max(elev, 13), day);
  const hs = PAL.skyDay.clone().lerp(PAL.skyGold, gold).lerp(PAL.skyNight, night), hg = PAL.gDay.clone().lerp(PAL.gNight, night);
  const fog = PAL.fogDay.clone().lerp(PAL.fogGold, gold).lerp(PAL.fogNight, night);
  return { elev, day, gold, night, sunC, sunI, keyElev, hs, hg, hemiI: .42 + day * .14 - night * .1, fog, exposure: lerp(.8, .98, gold) + night * .12, lamp: clamp(night * 1.25 + gold * .25 - .05, 0, 1) };
}
G.nightF = () => lightState(G.hour).night;

/* ---------- renderer and post ---------- */
const FinalShader = { uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: .42 }, uLift: { value: new T.Vector3(.018, .013, .02) }, uFade: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVig, uFade; uniform vec3 uLift; varying vec2 vUv;
    float hs(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    vec3 toS(vec3 c){ c = max(c, 0.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; vec2 d = vUv - .5; c *= 1. - dot(d, d) * uVig * 1.6;
      c = c + uLift * (1. - c); vec3 s = toS(c); s += (hs(vUv * 917. + uTime) - .5) / 255. * 1.5; s = mix(s, vec3(.08, .05, .07), uFade); gl_FragColor = vec4(s, 1.); }` };
function makeRenderer() {
  const cv = document.getElementById('game');
  renderer = new T.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); V.renderer = renderer;
  G.fixedQuality = /[?&]fixed/.test(location.search); fps.pr = G.fixedQuality ? 1 : Math.min(window.devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.6 : 1.75); renderer.setPixelRatio(fps.pr);
  renderer.setSize(innerWidth, innerHeight, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; renderer.outputEncoding = T.sRGBEncoding;
  scene = new T.Scene(); scene.fog = new T.Fog('#e9b98a', 60, 190); scene.background = new T.Color('#e9b98a');
  camera = new T.PerspectiveCamera(30, innerWidth / innerHeight, .5, 600);
  sun = new T.DirectionalLight('#ffb262', 2.6); sun.castShadow = true; const big = !matchMedia('(pointer: coarse)').matches; sun.shadow.mapSize.set(big ? 4096 : 2048, big ? 4096 : 2048);
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 2.5; scene.add(sun, sun.target);
  hemi = new T.HemisphereLight('#ffc996', '#b0875a', .6); scene.add(hemi);
  for (let i = 0; i < 8; i++) { const l = new T.PointLight('#ffb058', 0, 9, 2); l.position.set(0, -50, 0); scene.add(l); pool.push(l); }
  pmrem = new T.PMREMGenerator(renderer);
  skyScene = new T.Scene(); skyMesh = new T.Sky(); skyMesh.scale.setScalar(400); skyScene.add(skyMesh);
  skyGround = new T.Mesh(new T.CircleGeometry(300, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#b8905e' })); skyGround.position.y = -2; skyScene.add(skyGround);
  const rt = new T.WebGLRenderTarget(innerWidth * fps.pr, innerHeight * fps.pr, { type: T.HalfFloatType, samples: renderer.capabilities.isWebGL2 ? 4 : 0 });
  composer = new T.EffectComposer(renderer, rt); composer.setPixelRatio(fps.pr); composer.setSize(innerWidth, innerHeight);
  composer.addPass(new T.RenderPass(scene, camera));
  bloomPass = new T.UnrealBloomPass(new T.Vector2(innerWidth, innerHeight), .5, .6, .84); composer.addPass(bloomPass);
  finalPass = new T.ShaderPass(FinalShader); composer.addPass(finalPass);
}
function makeEnv(st) {
  const u = skyMesh.material.uniforms, el = Math.max(st.elev, -8) * Math.PI / 180;
  u.turbidity.value = lerp(4, 9, st.gold); u.rayleigh.value = lerp(1.2, 3, st.gold) + st.night * 1.5; u.mieCoefficient.value = .006; u.mieDirectionalG.value = .86;
  u.sunPosition.value.set(SUN_DIR.x * Math.cos(el), Math.sin(el), SUN_DIR.z * Math.cos(el));
  skyGround.material.color.set('#c09466').multiplyScalar(.05 + st.day * .55);
  const prev = envOut; envOut = pmrem.fromScene(skyScene, 0, .1, 1000); prev && prev.dispose();
}
function makeEnvIn() { // a warm, dim room for reflections indoors
  const sc = new T.Scene(), box = new T.Mesh(new T.BoxGeometry(20, 8, 20), new T.MeshBasicMaterial({ color: '#6a4a34', side: T.BackSide })); sc.add(box);
  [[-6, 2, -9.9], [6, 2, -9.9]].forEach(p => { const w = new T.Mesh(new T.PlaneGeometry(2, 2.6), new T.MeshBasicMaterial({ color: '#ffd8a0' })); w.position.set(...p); sc.add(w); });
  const l = new T.Mesh(new T.SphereGeometry(.6), new T.MeshBasicMaterial({ color: '#ffb060' })); l.position.set(0, 3, 0); sc.add(l);
  envIn = pmrem.fromScene(sc, .03, .1, 100);
}

/* ---------- entities ---------- */
const player = G.player = { x: 640, y: 905, dir: 1, moving: false, path: null, seated: false, onArrive: null, yaw: Math.PI };
const npcs = G.npcs = [];
const animals = { cats: [], doves: [], birds: [], flock: null, sheep: [] };
let parts = [];
const fade = { a: 0, dir: 0, cb: null };
const DIRYAW = [0, Math.PI, -Math.PI / 2, Math.PI / 2];
const faceDir = (dx, dy) => Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : (dy < 0 ? 1 : 0);
G.faceDir = faceDir;

const mats = {}; const sm = (c, r = .8) => mats[c + r] || (mats[c + r] = new T.MeshStandardMaterial({ color: c, roughness: r }));
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) { const me = new T.Mesh(geo, mat); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; parent && parent.add(me); return me; }
function makeDove() { V.prompt('a pale grey rock dove pecking on the paving');
  const g = new T.Group(), b = sm('#cdc6c0', .7), w = sm('#a59d98', .7);
  mesh(new T.SphereGeometry(.09, 12, 8).scale(.8, .75, 1.5), b, 0, .12, 0, g); mesh(new T.SphereGeometry(.048, 10, 8), sm('#9a9aa8', .6), 0, .2, .12, g); mesh(new T.ConeGeometry(.012, .04, 6).rotateX(Math.PI / 2), sm('#e0a080', .5), 0, .195, .17, g);
  mesh(new T.BoxGeometry(.08, .015, .13), w, 0, .13, -.15, g); g.userData.wings = [-1, 1].map(s => { const p = new T.Group(); p.position.set(s * .05, .16, .01); const wm = mesh(new T.PlaneGeometry(.22, .12).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#b3aba6', roughness: .7, side: T.DoubleSide }), s * .11, 0, 0, p); p.add(wm); g.add(p); return p; });
  return g; }
function makeCat(k) { const c = ['#c98a4a', '#857a72', '#dcc8a6'][k]; V.prompt('a lean village cat, ' + ['ginger', 'grey tabby', 'cream'][k]);
  const g = new T.Group(), M = sm(c, .9); mesh(new T.SphereGeometry(.1, 12, 10).scale(.95, .9, 2.2), M, 0, .22, 0, g); const head = mesh(new T.SphereGeometry(.075, 12, 10), M, 0, .32, .25, g);
  [-1, 1].forEach(s => mesh(new T.ConeGeometry(.025, .06, 5), M, s * .04, .39, .25, g)); [-1, 1].forEach(s => mesh(new T.SphereGeometry(.012, 6, 6), sm('#c8b040', .3), s * .03, .335, .315, g));
  g.userData.legs = [[-.05, .14], [.05, .14], [-.05, -.14], [.05, -.14]].map(([x, z]) => mesh(new T.CylinderGeometry(.018, .015, .2, 6), M, x, .1, z, g));
  mesh(B3.sweep([new T.Vector3(0, .25, -.2), new T.Vector3(0, .32, -.33), new T.Vector3(.04, .45, -.38), new T.Vector3(.06, .52, -.33)], t => .022 - t * .008, 5), M, 0, 0, 0, g); g.userData.head = head; return g; }
function makeSheep(t) { V.prompt(['a fat-tailed sheep with cream fleece and a brown face', 'a black Najdi sheep with a pale face and long ears', 'a black desert goat with long drooping ears, small horns and a beard'][t]);
  const g = new T.Group(), body = new T.Group(); g.add(body); const goat = t === 2;
  const W = new T.MeshStandardMaterial({ color: ['#efe4d2', '#2e2723', '#221c19'][t], map: t === 0 ? V.TEX.wool.map : null, normalMap: goat ? null : V.TEX.wool.normalMap, normalScale: new T.Vector2(1.4, 1.4), roughness: goat ? .7 : 1 });
  const Hm = sm(['#7a4a2c', '#ddd2c4', '#221c19'][t], .8), Lm = sm(['#5a3a24', '#2a2220', '#1a1614'][t], .8);
  if (goat) mesh(new T.SphereGeometry(.2, 14, 10).scale(.75, .85, 1.75), W, 0, .56, 0, body);
  else { mesh(new T.SphereGeometry(.24, 14, 10).scale(.9, .85, 1.5), W, 0, .52, 0, body); [[.12, .58, .14], [-.12, .58, .14], [.12, .56, -.16], [-.12, .56, -.16], [0, .68, 0]].forEach(([x, y, z]) => mesh(new T.SphereGeometry(.15, 10, 8), W, x, y, z, body)); mesh(new T.SphereGeometry(.13, 10, 8).scale(1, .9, .8), W, 0, .45, -.36, body); }
  const head = new T.Group(); head.position.set(0, goat ? .7 : .62, goat ? .34 : .36); body.add(head);
  mesh(new T.SphereGeometry(.085, 12, 10).scale(.75, .85, 1.5), Hm, 0, 0, .07, head);
  [-1, 1].forEach(s => { const ear = mesh(new T.SphereGeometry(.05, 8, 6).scale(.35, goat ? 2.2 : 1.4, .7), Hm, s * .075, goat ? -.06 : 0, .02, head); ear.rotation.z = s * (goat ? .25 : 1.2); mesh(new T.SphereGeometry(.013, 6, 6), sm('#120c0a', .2), s * .045, .03, .1, head); });
  if (goat) { [-1, 1].forEach(s => { const h = mesh(new T.ConeGeometry(.018, .14, 6), sm('#6a5a48', .6), s * .03, .1, -.01, head); h.rotation.x = -.7; }); const bd = mesh(new T.ConeGeometry(.02, .08, 6), Lm, 0, -.08, .13, head); bd.rotation.x = Math.PI; }
  const legs = [[-.1, .2], [.1, .2], [-.1, -.2], [.1, -.2]].map(([x, z]) => { const p = new T.Group(); p.position.set(x, .4, z); body.add(p); mesh(new T.CylinderGeometry(.03, .022, .4, 6), Lm, 0, -.2, 0, p); return p; });
  g.userData = { head, legs, body }; return g; }
function makeBird() { const g = new T.Group(), M = new T.MeshStandardMaterial({ color: '#3a302c', roughness: .8, side: T.DoubleSide }); mesh(new T.SphereGeometry(.12, 8, 6).scale(.7, .6, 1.8), M, 0, 0, 0, g);
  g.userData.wings = [-1, 1].map(s => { const p = new T.Group(); mesh(new T.PlaneGeometry(.5, .18).rotateX(-Math.PI / 2), M, s * .25, 0, 0, p); g.add(p); return p; }); return g; }

function initEntities() {
  V.AGENTS.forEach((a, i) => { const w = scenes['house' + i].work; const n = { i, scene: 'house' + i, x: w.x, y: w.y, dir: w.dir, path: null, state: 'home', wait: 0, talk: false, bubble: null, chatDots: 0, sit: false, seat: null, man: new V.Man(a.look, a.name), yaw: DIRYAW[w.dir] };
    scene.add(n.man.root); npcs.push(n); });
  player.man = new V.Man(V.PLAYER_LOOK, 'the visitor'); scene.add(player.man.root);
  V.seed(777);
  for (let k = 0; k < 3; k++) { const c = { x: 560 + V.rnd() * 160, y: 600 + V.rnd() * 60, tx: 0, ty: 0, wait: 2, k, yaw: 0, moving: false, o: makeCat(k), ph: 0 }; c.tx = c.x; c.ty = c.y; worlds.out.root.add(c.o); animals.cats.push(c); }
  for (let k = 0; k < 11; k++) { const d = { x: 600 + V.rnd() * 80, y: 590 + V.rnd() * 40, z: 0, fly: 0, hop: V.rnd() * 3, yaw: V.rnd() * 6, o: makeDove() }; worlds.out.root.add(d.o); animals.doves.push(d); }
  { const F = scenes.out.flock; for (let k = 0; k < 15; k++) { const t = k < 7 ? 0 : k < 11 ? 1 : 2; let x, y, n = 0; do { x = F[0] + V.rnd() * F[2]; y = F[1] + V.rnd() * F[3]; } while (V.blockAt(scenes.out, x, y) && n++ < 30);
    const sh = { x, y, tx: x, ty: y, wait: V.rnd() * 6, yaw: V.rnd() * 6, ty2: 0, moving: false, t, o: makeSheep(t), ph: V.rnd() * 6, graze: V.rnd() < .6, sp: 8, voice: 3 + V.rnd() * 20 }; sh.o.rotation.y = sh.yaw; worlds.out.root.add(sh.o); animals.sheep.push(sh); } }
  animals.flock = new T.Group(); for (let k = 0; k < 6; k++) { const b = makeBird(); b.position.set(-k * 1.4, (k % 2) * .6, k * 1.1 * (k % 2 ? 1 : -1)); b.userData.ph = k; animals.flock.add(b); } animals.flock.visible = false; worlds.out.root.add(animals.flock); animals.flockT = 20;
  // the visitor's cushion in the majlis
  const vs = scenes.hall.visitorSeat; const cush = new T.Mesh(B3.uvScale(new T.BoxGeometry(1.1, .16, .9), 1, 1), B3.REG.sadu0.mat); cush.position.set(m(vs[0]), .08, m(vs[1]) + .05); cush.castShadow = cush.receiveShadow = true; worlds.hall.root.add(cush);
}

/* ---------- path finding (grid A* with string pulling) ---------- */
function astar(Sc, sx, sy, tx, ty, ignoreBlockedTarget) {
  const gw = Sc.gw, gh = Sc.gh, g = Sc.g, N = gw * gh;
  const cell = (x, y) => clamp(Math.floor(y / CELL), 0, gh - 1) * gw + clamp(Math.floor(x / CELL), 0, gw - 1);
  let s = cell(sx, sy), t = cell(tx, ty);
  if (g[t] === 1) { let best = -1, bd = 1e9; const ti = t % gw, tj = t / gw | 0; for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const ii = ti + i, jj = tj + j; if (ii < 0 || jj < 0 || ii >= gw || jj >= gh) continue; const k = jj * gw + ii; if (g[k] !== 1 && i * i + j * j < bd) { bd = i * i + j * j; best = k; } } if (best < 0) return null; t = best; }
  if (g[s] === 1) { const si = s % gw, sj = s / gw | 0; outer: for (let r = 1; r < 4; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const k = (sj + j) * gw + si + i; if (k >= 0 && k < N && g[k] !== 1) { s = k; break outer; } } }
  const gs = new Float32Array(N).fill(1e9), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = [], push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let mm = i; if (l < heap.length && heap[l][0] < heap[mm][0]) mm = l; if (r < heap.length && heap[r][0] < heap[mm][0]) mm = r; if (mm === i) break; [heap[mm], heap[i]] = [heap[i], heap[mm]]; i = mm; } } return top; };
  const ti = t % gw, tj = t / gw | 0, H = k => { const dx = Math.abs(k % gw - ti), dy = Math.abs((k / gw | 0) - tj); return dx + dy - .59 * Math.min(dx, dy); };
  gs[s] = 0; push(H(s), s); let it = 0;
  while (heap.length && it++ < 40000) { const [, k] = pop(); if (k === t) break; if (closed[k]) continue; closed[k] = 1; const ki = k % gw, kj = k / gw | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ni = ki + di, nj = kj + dj; if (ni < 0 || nj < 0 || ni >= gw || nj >= gh) continue; const n = nj * gw + ni; if (g[n] === 1) continue;
      if (di && dj && (g[kj * gw + ni] === 1 || g[nj * gw + ki] === 1)) continue; const c = gs[k] + (di && dj ? 1.414 : 1); if (c < gs[n]) { gs[n] = c; came[n] = k; push(c + H(n), n); } } }
  if (came[t] < 0 && t !== s) return null;
  const pts = []; for (let k = t; k !== s && k >= 0; k = came[k]) pts.push([(k % gw) * CELL + 4, (k / gw | 0) * CELL + 4]); pts.reverse();
  const los = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3); for (let i = 1; i < n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n; if (V.blockAt(Sc, x - 3, y) || V.blockAt(Sc, x + 3, y) || V.blockAt(Sc, x, y - 2)) return false; } return true; };
  const out = []; let cur = [sx, sy];
  for (let i = 0; i < pts.length; i++) { if (i + 1 < pts.length && los(cur, pts[i + 1])) continue; out.push(pts[i]); cur = pts[i]; }
  if (!ignoreBlockedTarget && !V.blockAt(Sc, tx, ty) && los(cur, [tx, ty])) out.push([tx, ty]);
  return out;
}
G.astar = astar;
const hit = (Sc, x, y) => V.blockAt(Sc, x - 3.5, y - 3) || V.blockAt(Sc, x + 3.5, y - 3) || V.blockAt(Sc, x - 3.5, y + 1) || V.blockAt(Sc, x + 3.5, y + 1);

/* ---------- scenes ---------- */
G.sceneId = () => S.id;
G.sceneName = () => S.id === 'out' ? 'Fereej Al Nakheel' : S.id === 'hall' ? 'The town hall' : `${V.AGENTS[S.owner].name}'s house`;
function showScene(id) { S = scenes[id]; Object.keys(worlds).forEach(k => worlds[k].root.visible = k === id); scene.environment = S.outdoor ? envOut : envIn; }
function goScene(id, at) {
  fade.dir = 1; fade.cb = () => { const from = S.id; showScene(id); player.path = null; player.onArrive = null;
    if (id === 'out') { const d = S.doors.find(d => d.to === from); const o = at || (d ? d.out : S.spawn); player.x = o[0]; player.y = o[1]; player.dir = 0; player.yaw = 0; }
    else { player.x = S.spawn[0]; player.y = S.spawn[1]; player.dir = 1; player.yaw = Math.PI; }
    snapCam(); V.audio?.door(); V.ui?.onScene(id); };
}
G.goScene = goScene;
function checkDoors() {
  if (fade.dir) return; for (const d of S.doors) if (player.x > d.x && player.x < d.x + d.w && player.y > d.y && player.y < d.y + d.h + 2) {
    if (S.id === 'out' && player.dir !== 1 && !player.path) continue; goScene(d.to); return; }
}

/* ---------- agents' daily routine ---------- */
const phaseOf = (i, h) => { const hh = (h + ((i * .37) % 1) - .5 + 24) % 24; return hh < 6.5 ? 'home' : hh < 9 ? 'out' : hh < 12 ? 'home' : hh < 14 ? 'out' : hh < 16.5 ? 'home' : hh < 21.2 ? 'out' : 'home'; };
G.whereIs = i => { const n = npcs[i]; if (G.meeting.on) return 'in the town hall majlis'; if (n.scene.startsWith('house')) return phaseOf(i, G.hour) === 'home' && (G.hour < 6.5 || G.hour > 21.2) ? 'at home, resting for the night' : 'at home, working in his house'; const p = scenes.out.plaza; return Math.hypot(n.x - p[0], n.y - p[1]) < 130 ? 'out in the town square' : 'out walking around the village'; };
let spots;
const SPOTS = () => { const p = scenes.out.plaza, r = []; for (let a = 0; a < 12; a++) r.push([p[0] + Math.cos(a / 12 * Math.PI * 2) * 66, p[1] + 8 + Math.sin(a / 12 * Math.PI * 2) * 56]);
  r.push([520, 730], [770, 730], [1150, 625], [300, 800], [640, 430], [470, 600], [810, 600], [600, 680], [690, 680]); return r; };
function npcPick(n) { const s = spots[Math.floor(Math.random() * spots.length)]; n.path = astar(scenes.out, n.x, n.y, s[0] + (Math.random() - .5) * 10, s[1] + (Math.random() - .5) * 8); n.wait = 0; }
function npcUpdate(n, dt) {
  const ph = phaseOf(n.i, G.hour), O = scenes.out, home = V.HOUSES[n.i].door;
  if (n.talk) { n.path = null; return; }
  if (G.meeting.on) { meetingNpc(n, dt); return; }
  if (n.state === 'leaving') {
    if (!n.path || !n.path.length) { n.scene = 'out'; n.x = O.hallDoor[0] + (n.i - 2.5) * 8; n.y = O.hallDoor[1] + 14; n.state = 'out'; n.sit = false; n.wait = 1 + Math.random() * 3; n.idleSet = true; }
  } else if (n.scene.startsWith('house')) {
    if (ph === 'out') {
      if (S.id === n.scene && n.state !== 'exiting') { n.state = 'exiting'; n.sit = false; n.path = [[S.w / 2, S.h - 30], [S.w / 2, S.h - 2]]; }
      if (S.id !== n.scene || (n.state === 'exiting' && (!n.path || !n.path.length))) { n.scene = 'out'; n.x = home[0]; n.y = home[1] + 8; n.dir = 0; n.state = 'out'; n.wait = .3 + Math.random(); n.idleSet = true; n.sit = false; }
    } else { const w = scenes[n.scene].work; if (!n.path || !n.path.length) { if (Math.hypot(n.x - w.x, n.y - w.y) > 2) { n.sit = false; n.path = [[w.x, w.y]]; } else { n.dir = w.dir; n.face = null; n.sit = w.sit; n.state = 'home'; } } }
  } else if (n.scene === 'out') {
    if (ph === 'home') { if (n.state !== 'going') { n.state = 'going'; n.sit = false; n.path = astar(O, n.x, n.y, home[0], home[1] - 2, true); if (n.path) n.path.push([home[0], home[1] - 4]); }
      if (!n.path || !n.path.length) { n.scene = 'house' + n.i; const sc = scenes[n.scene]; n.x = sc.spawn[0]; n.y = sc.spawn[1] + 6; n.state = 'home'; n.dir = 1; } }
    else if (!n.path || !n.path.length) { n.wait -= dt; if (n.wait <= 0) { if (n.idleSet) { n.idleSet = false; npcPick(n); } else { n.idleSet = true; n.wait = 5 + Math.random() * 10;
      const near = npcs.find(k => k !== n && k.scene === 'out' && Math.hypot(k.x - n.x, k.y - n.y) < 56); if (near) { n.face = Math.atan2(near.x - n.x, near.y - n.y); n.chatDots = 4 + Math.random() * 4; } else { n.face = null; n.dir = 0; } } } }
  }
}
function followPath(e, dt, sp) {
  if (!e.path || !e.path.length) { e.moving = false; return false; }
  const [tx, ty] = e.path[0], dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
  if (d < 1.5) { e.path.shift(); if (!e.path.length) { e.moving = false; return true; } return false; }
  const k = Math.min(d, sp * dt); e.x += dx / d * k; e.y += dy / d * k; e.dir = faceDir(dx, dy); e.yaw = Math.atan2(dx, dy); e.face = null; e.moving = true; e.spd = sp; return false;
}

/* ---------- the majlis ---------- */
G.meeting = { on: false, t: 0, ready: false };
G.callMeeting = () => {
  if (G.meeting.on || S.id !== 'hall') return; const H = scenes.hall; G.meeting = { on: true, t: 0, ready: false };
  npcs.forEach((n, k) => { n.talk = false; n.sit = false; n.state = 'meeting'; n.seat = H.seats[k]; n.enterAt = .4 + k * .85; n.scene = 'pending'; n.face = null; });
  player.path = astar(H, player.x, player.y, H.visitorSeat[0], H.visitorSeat[1]) || [[H.visitorSeat[0], H.visitorSeat[1]]]; player.onArrive = () => { player.seated = true; player.dir = 1; player.yaw = Math.PI; };
  V.audio?.gather(); G.relayout();
};
G.endMeeting = () => {
  if (!G.meeting.on) return; G.meeting.on = false; player.seated = false; const H = scenes.hall;
  npcs.forEach((n, k) => { n.sit = false; n.bubble = null; n.face = null; n.seat = null; if (n.scene === 'hall') { n.state = 'leaving'; n.path = [[H.w / 2 + (k - 2.5) * 6, Math.min(n.y + 20, H.h - 40)], [H.w / 2, H.h - 30], [H.w / 2, H.h + 4]]; } else { n.scene = 'out'; n.state = 'out'; n.x = scenes.out.hallDoor[0]; n.y = scenes.out.hallDoor[1] + 14; } });
  G.relayout();
};
function meetingNpc(n) {
  const H = scenes.hall;
  if (n.scene === 'pending') { if (G.meeting.t >= n.enterAt) { n.scene = 'hall'; n.x = H.w / 2; n.y = H.h - 4; const [sx, sy, sd] = n.seat; n.path = sd === 0 ? [[H.w / 2, 120], [sx, 120], [sx, sy]] : [[H.w / 2, H.h - 34], [H.w / 2 + (sx < H.w / 2 ? -60 : 60), sy + 8], [sx, sy]]; V.audio?.step(); } return; }
  if (n.scene !== 'hall' || (n.path && n.path.length)) return;
  if (!n.sit) { n.sit = true; n.dir = n.seat[2]; }
  if (!G.meeting.ready && npcs.every(k => k.scene === 'hall' && k.sit) && player.seated) { G.meeting.ready = true; V.ui?.meetingReady(); }
}
G.lookAt = i => { if (!G.meeting.on) return; npcs.forEach(k => { if (k.scene !== 'hall' || !k.sit) return; if (i == null || k.i === i) k.face = null; else { const s2 = npcs[i]; k.face = Math.atan2(s2.x - k.x, s2.y - k.y); } }); };

/* ---------- talking ---------- */
G.bubble = (i, text, dur) => { const n = npcs[i]; n.bubble = text ? { text, until: G.t + (dur || 6) } : null; };
G.startTalk = i => { const n = npcs[i]; n.talk = true; n.path = null; n.moving = false; n.face = Math.atan2(player.x - n.x, player.y - n.y); player.yaw = Math.atan2(n.x - player.x, n.y - player.y); n.sitBefore = n.sit; if (!G.meeting.on && n.scene === 'out') n.sit = false; };
G.endTalk = i => { const n = npcs[i]; if (!n) return; n.talk = false; n.bubble = null; n.face = null; if (n.scene !== 'out') n.sit = n.sitBefore; };
G.nearestAgent = (r = 34) => { let best = null, bd = r; npcs.forEach(n => { if (n.scene !== S.id) return; const d = Math.hypot(n.x - player.x, (n.y - player.y) * 1.15); if (d < bd) { bd = d; best = n; } }); return best; };

/* ---------- camera ---------- */
const cam = { t: new T.Vector3(40, 0, 52), dist: 30, pitch: .84, yaw: 0, zoom: 1, want: new T.Vector3() };
G.inset = { r: 0, b: 0 };
function camGoal(out) {
  const asp = innerWidth / innerHeight, tv = Math.tan(camera.fov * Math.PI / 360);
  if (!G.started) { const a = G.t * .045; out.set(40 + Math.cos(a) * 9, 0, 38 + Math.sin(a * 1.3) * 7); return Math.max(24, 30 / Math.min(1, asp)); }
  if (S.outdoor) { out.set(clamp(m(player.x), 6, 74), 0, clamp(m(player.y) - .6, 6, 57)); return clamp(31 / Math.min(1.25, Math.max(.62, asp)) * cam.zoom, 14, 60); }
  const W = m(S.w), D = m(S.h);
  if (G.meeting.on && S.id === 'hall') { const fx = m(S.focus[0]), fz = m(S.focus[1]) + .4; const aw = (innerWidth - G.inset.r) / innerWidth, ah = (innerHeight - G.inset.b) / innerHeight;
    const dW = 13.5 / (2 * tv * asp * aw), dD = 10.5 * Math.sin(cam.pitch) / (2 * tv * ah); out.set(fx, 0, fz); return clamp(Math.max(dW, dD), 14, 60); }
  const dW = (W + .8) / (2 * tv * asp), dD = (D + 1.2) * Math.sin(cam.pitch) / (2 * tv), d = clamp(Math.max(dD, Math.min(dW, 34)), 14, 40);
  const visW = 2 * d * tv * asp, half = Math.max(0, (W - visW) / 2 + 1);
  out.set(clamp(m(player.x), W / 2 - half, W / 2 + half), 0, D / 2 + .3); return d;
}
function placeCam() { const c = Math.cos(cam.pitch); camera.position.set(cam.t.x + Math.sin(cam.yaw) * c * cam.dist, cam.t.y + Math.sin(cam.pitch) * cam.dist, cam.t.z + Math.cos(cam.yaw) * c * cam.dist); camera.lookAt(cam.t.x, cam.t.y + .6, cam.t.z); }
function snapCam() { cam.dist = camGoal(cam.t); applyInset(); placeCam(); }
G.snapCam = snapCam;
function applyInset() { const on = G.meeting.on && S && S.id === 'hall'; const W = innerWidth, H = innerHeight;
  if (on && (G.inset.r || G.inset.b)) camera.setViewOffset(W, H, G.inset.r / 2, G.inset.b / 2, W, H); else camera.clearViewOffset(); }
function updateCam(dt) { const d = camGoal(cam.want), k = Math.min(1, dt * (G.started ? 4 : .8)); cam.t.lerp(cam.want, k); cam.dist = lerp(cam.dist, d, Math.min(1, dt * 3)); cam.yaw = G.started ? lerp(cam.yaw, 0, Math.min(1, dt * 2)) : Math.sin(G.t * .05) * .35; placeCam(); }

/* ---------- input ---------- */
G.typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'); };
function onKey(e, down) {
  if (G.typing()) return; const k = e.key.toLowerCase();
  if (down && (k === 'e' || k === ' ' || k === 'enter')) { if (G.started) { e.preventDefault(); V.ui?.interact(); } return; }
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'shift'].includes(k)) { if (down) keys.add(k); else keys.delete(k); if (k.startsWith('arrow')) e.preventDefault(); if (down && k !== 'shift') player.path = null; }
  if (down && (k === '=' || k === '+')) cam.zoom = clamp(cam.zoom * .88, .55, 1.8); if (down && (k === '-' || k === '_')) cam.zoom = clamp(cam.zoom / .88, .55, 1.8);
}
const ray = new T.Raycaster(), ndc = new T.Vector2(), _p = new T.Vector3(), ground0 = new T.Plane(new T.Vector3(0, 1, 0), 0);
const toScreen = (x, y, z) => { _p.set(x, y, z).project(camera); return [(_p.x + 1) / 2 * innerWidth, (1 - _p.y) / 2 * innerHeight, _p.z]; };
G.headScreen = i => { const n = npcs[i]; const sc = toScreen(m(n.x), n.sit ? 1.45 : 2.12, m(n.y)); return sc[2] < 1 ? sc : null; };
G.worldToScreen = (x, y, h = 0) => toScreen(m(x), h, m(y));
G.walkTo = (x, y, cb) => { if (player.seated) return; player.path = astar(S, player.x, player.y, x, y); player.onArrive = cb || null; };
function onTap(e) {
  if (!G.started || player.seated || fade.dir || pinch.on) return; const px = e.clientX, py = e.clientY;
  // an agent under the pointer?
  const n = npcs.find(k => { if (k.scene !== S.id) return false; const top = toScreen(m(k.x), k.sit ? 1.5 : 2.2, m(k.y)), bot = toScreen(m(k.x), 0, m(k.y)), w = Math.max(18, (bot[1] - top[1]) * .32); return Math.abs(px - (top[0] + bot[0]) / 2) < w && py > top[1] - 6 && py < bot[1] + 6; });
  if (n) { G.walkTo(n.x + (player.x < n.x ? -20 : 20), n.y + 4, () => V.ui?.talkTo(n.i)); return; }
  ndc.set(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  if (S.outdoor) { let best = null, bd = 1e9; worlds.out.proxies.forEach(p => { const h2 = ray.ray.intersectBox(p.box, _p); if (h2) { const d = h2.distanceTo(ray.ray.origin); if (d < bd) { bd = d; best = p; } } });
    if (best) { const d = best.kind === 'hall' ? S.hallDoor : V.HOUSES[best.agent].door; G.walkTo(d[0], d[1] + 8, () => { player.dir = 1; player.path = [[d[0], d[1] - 5]]; }); return; } }
  if (ray.ray.intersectPlane(ground0, _p)) { G.walkTo(_p.x * 16, _p.z * 16); ring(_p.x, _p.z); }
}
const pinch = { on: false, pts: new Map(), d0: 0, z0: 1 };
function onPointerDown(e) { pinch.pts.set(e.pointerId, [e.clientX, e.clientY]); if (pinch.pts.size === 2) { const [a, b] = [...pinch.pts.values()]; pinch.on = true; pinch.d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); pinch.z0 = cam.zoom; return; } if (pinch.pts.size === 1) onTap(e); }
function onPointerMove(e) { if (!pinch.pts.has(e.pointerId)) return; pinch.pts.set(e.pointerId, [e.clientX, e.clientY]); if (pinch.on && pinch.pts.size === 2) { const [a, b] = [...pinch.pts.values()]; cam.zoom = clamp(pinch.z0 * pinch.d0 / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), .55, 1.8); } }
function onPointerUp(e) { pinch.pts.delete(e.pointerId); if (!pinch.pts.size) setTimeout(() => pinch.on = false, 50); }

/* ---------- particles: dust in the sun, fountain spray, fireflies, incense, footstep puffs ---------- */
const PMAX = 1600; let pGeo, pPos, pCol, pSize, pts3;
function makeParticles() {
  pGeo = new T.BufferGeometry(); pPos = new Float32Array(PMAX * 3); pCol = new Float32Array(PMAX * 4); pSize = new Float32Array(PMAX);
  pGeo.setAttribute('position', new T.BufferAttribute(pPos, 3)); pGeo.setAttribute('rgba', new T.BufferAttribute(pCol, 4)); pGeo.setAttribute('size', new T.BufferAttribute(pSize, 1));
  const mt = new T.ShaderMaterial({ uniforms: { map: { value: V.TEX.glow }, scale: { value: 400 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute float size; attribute vec4 rgba; varying vec4 vC; uniform float scale; void main(){ vC = rgba; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = size * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vC.rgb * a * vC.a, 1.); }' });
  pts3 = new T.Points(pGeo, mt); pts3.frustumCulled = false; pts3.renderOrder = 9; scene.add(pts3);
}
const P = (o) => { if (parts.length < PMAX) parts.push(o); };
function ring(x, z) { for (let k = 0; k < 10; k++) { const a = k / 10 * 6.28; P({ x: x + Math.cos(a) * .15, y: .05, z: z + Math.sin(a) * .15, vx: Math.cos(a) * .9, vy: 0, vz: Math.sin(a) * .9, life: .45, max: .45, s: .22, c: [1, .9, .6], a: .7, g: 0 }); } }
function spawnParticles(dt, st) {
  const cx = cam.t.x, cz = cam.t.z;
  if (S.outdoor) {
    if (st.day > .2 && Math.random() < dt * 40) P({ x: cx + (Math.random() - .5) * 34, y: .3 + Math.random() * 4, z: cz + (Math.random() - .5) * 26, vx: .5 + Math.random() * .4, vy: (Math.random() - .5) * .1, vz: .1, life: 5, max: 5, s: .07, c: [1, .82, .5], a: .5 * (st.gold * .7 + .3), g: 0, tw: 1 });
    if (st.night > .3 && Math.random() < dt * 14 * st.night) { const p = scenes.out.pond, near = Math.random() < .5; const x = near ? m(p[0]) + (Math.random() - .5) * 18 : cx + (Math.random() - .5) * 30, z = near ? m(p[1]) + (Math.random() - .5) * 12 : cz + (Math.random() - .5) * 22; P({ x, y: .3 + Math.random() * 1.6, z, vx: 0, vy: 0, vz: 0, life: 6, max: 6, s: .16, c: [.75, 1, .45], a: 1.4, g: 0, ff: Math.random() * 6 }); }
    const f = worlds.out.anim.spray; if (Math.hypot(f[0] - cx, f[2] - cz) < 30) { for (let k = 0; k < 3; k++) { const a = Math.random() * 6.28, sp = .5 + Math.random() * .4; P({ x: f[0], y: 2.42, z: f[2], vx: Math.cos(a) * sp, vy: 1.6 + Math.random() * .6, vz: Math.sin(a) * sp, life: 1.4, max: 1.4, s: .06, c: [.75, .95, 1], a: .45, g: -9.8, floor: 1.8 }); }
      for (let k = 0; k < 2; k++) { const a = Math.random() * 6.28; P({ x: f[0] + Math.cos(a) * .9, y: 1.82, z: f[2] + Math.sin(a) * .9, vx: Math.cos(a) * .3, vy: 0, vz: Math.sin(a) * .3, life: 1, max: 1, s: .05, c: [.75, .95, 1], a: .35, g: -9.8, floor: .62 }); } }
  } else { const R = worlds[S.id].R, day = 1 - st.night;
    R.smoke.forEach(([x, y, z]) => { if (Math.random() < dt * 7) P({ x, y, z, vx: (Math.random() - .5) * .05, vy: .25 + Math.random() * .1, vz: (Math.random() - .5) * .05, life: 4, max: 4, s: .22, grow: .5, c: [.9, .82, .78], a: .12, g: 0, curl: Math.random() * 6 }); });
    R.fires.forEach(([x, y, z]) => { if (Math.random() < dt * 6) P({ x: x + (Math.random() - .5) * .4, y: y - .1, z: z + (Math.random() - .5) * .3, vx: 0, vy: .8 + Math.random() * .5, vz: 0, life: .9, max: .9, s: .05, c: [1, .55, .2], a: 2, g: 0 }); });
    if (day > .2) R.shafts.forEach(x => { if (Math.random() < dt * 10) { const t = Math.random(); P({ x: x + t * 1.8 + (Math.random() - .5) * .9, y: 2.5 - t * 2.3, z: m(S.WB) + t * 2.9, vx: .02, vy: .01, vz: .02, life: 4, max: 4, s: .04, c: [1, .9, .7], a: .8 * day, g: 0, tw: 1 }); } });
  }
}
function updateParticles(dt) {
  let n = 0;
  for (const p of parts) { p.life -= dt; if (p.g) p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.floor != null && p.y < p.floor && p.vy < 0) p.life = 0;
    if (p.ff != null) { p.x += Math.sin(G.t * 1.3 + p.ff) * .3 * dt; p.y += Math.cos(G.t * 1.1 + p.ff * 2) * .2 * dt; } if (p.curl != null) p.x += Math.sin(G.t * 2 + p.curl + p.y * 3) * .08 * dt;
    if (p.life <= 0 || n >= PMAX) continue; const t = p.life / p.max; let a = p.a * (p.tw || p.ff != null ? Math.sin(t * Math.PI) : t); if (p.ff != null) a *= .5 + Math.sin(G.t * 6 + p.ff * 3) * .5;
    pPos[n * 3] = p.x; pPos[n * 3 + 1] = p.y; pPos[n * 3 + 2] = p.z; pCol[n * 4] = p.c[0]; pCol[n * 4 + 1] = p.c[1]; pCol[n * 4 + 2] = p.c[2]; pCol[n * 4 + 3] = a; pSize[n] = p.s * (p.grow ? 1 + (1 - t) * p.grow * 4 : 1); n++; }
  parts = parts.filter(p => p.life > 0);
  pGeo.setDrawRange(0, n); pGeo.attributes.position.needsUpdate = pGeo.attributes.rgba.needsUpdate = pGeo.attributes.size.needsUpdate = true;
  pts3.material.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
}

/* ---------- update ---------- */
let stepT = 0;
function update(dt) {
  G.t += dt; U3(dt); if (G.started && !G.meeting.on) G.hour = (G.hour + dt * G.speed) % 24;
  if (fade.dir === 1) { fade.a += dt * 3.5; if (fade.a >= 1) { fade.a = 1; fade.cb && fade.cb(); fade.cb = null; fade.dir = -1; } } else if (fade.dir === -1) { fade.a -= dt * 2.5; if (fade.a <= 0) { fade.a = 0; fade.dir = 0; } }
  if (G.started && !player.seated && !fade.dir && !V.ui?.blocking()) {
    let ix = 0, iy = 0; if (keys.has('arrowleft') || keys.has('a')) ix--; if (keys.has('arrowright') || keys.has('d')) ix++; if (keys.has('arrowup') || keys.has('w')) iy--; if (keys.has('arrowdown') || keys.has('s')) iy++;
    const sp = keys.has('shift') ? 76 : 42;
    if (ix || iy) { const L = Math.hypot(ix, iy), ox = player.x, oy = player.y; const nx = player.x + ix / L * sp * dt; if (!hit(S, nx, player.y)) player.x = nx; const ny = player.y + iy / L * sp * dt; if (!hit(S, player.x, ny)) player.y = ny;
      player.dir = faceDir(ix, iy); player.yaw = Math.atan2(ix, iy); player.moving = Math.hypot(player.x - ox, player.y - oy) > .01; player.spd = sp;
      if (!player.moving) for (const s of [-1, 1]) { if (iy && !hit(S, player.x + s * 2, player.y + iy * 2)) { player.x += s * sp * dt * .6; break; } if (ix && !hit(S, player.x + ix * 2, player.y + s * 2)) { player.y += s * sp * dt * .6; break; } } }
    else if (player.path) { if (followPath(player, dt, 44)) { player.path = null; const cb = player.onArrive; player.onArrive = null; cb && cb(); } }
    else player.moving = false;
    checkDoors();
  } else if (player.path && G.started && !fade.dir) { if (followPath(player, dt, 40)) { player.path = null; const cb = player.onArrive; player.onArrive = null; cb && cb(); } }
  else player.moving = false;
  if (player.moving) { stepT += dt; if (stepT > (player.spd > 60 ? .26 : .36)) { stepT = 0; V.audio?.step(S.outdoor); if (S.outdoor) for (let k = 0; k < 3; k++) P({ x: m(player.x) + (Math.random() - .5) * .2, y: .05, z: m(player.y) + (Math.random() - .5) * .2, vx: (Math.random() - .5) * .3, vy: .15, vz: (Math.random() - .5) * .3, life: .8, max: .8, s: .3, grow: .4, c: [.95, .8, .6], a: .1, g: 0 }); } }
  if (G.meeting.on) G.meeting.t += dt;
  npcs.forEach(n => { npcUpdate(n, dt); const sp = n.state === 'meeting' ? 30 : 22; if (n.path && n.path.length && !n.talk) followPath(n, dt, sp); else n.moving = false; if (n.chatDots > 0) n.chatDots -= dt; if (n.bubble && G.t > n.bubble.until) n.bubble = null; });
  if (S.outdoor) animalsUpdate(dt);
  updateCam(dt);
}
function animalsUpdate(dt) {
  const O = scenes.out;
  animals.cats.forEach(c => { if (c.wait > 0) { c.wait -= dt; c.moving = false; return; } const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy);
    if (d < 2) { c.wait = 2 + Math.random() * 6; const a = Math.random() * 6.28; c.tx = clamp(c.x + Math.cos(a) * 70, 300, 1000); c.ty = clamp(c.y + Math.sin(a) * 50, 440, 820); if (V.blockAt(O, c.tx, c.ty)) { c.tx = c.x; c.ty = c.y; } return; }
    const nx = c.x + dx / d * 16 * dt, ny = c.y + dy / d * 16 * dt; if (V.blockAt(O, nx, ny)) { c.tx = c.x; c.ty = c.y; } else { c.x = nx; c.y = ny; } c.yaw = Math.atan2(dx, dy); c.moving = true; });
  animals.doves.forEach(d => { const pd = Math.hypot(d.x - player.x, d.y - player.y);
    if (!d.fly && pd < 44 && player.moving) { let tx, ty, k = 0; do { tx = 560 + Math.random() * 160; ty = 570 + Math.random() * 90; } while ((Math.hypot(tx - player.x, ty - player.y) < 90 || Math.hypot(tx - 640, ty - 548) < 40) && k++ < 14);
      d.fly = 1; d.sx = d.x; d.sy = d.y; d.tx = tx; d.ty = ty; d.p = 0; d.dur = .9 + Math.hypot(tx - d.x, ty - d.y) / 90; d.yaw = Math.atan2(tx - d.x, ty - d.y); V.audio?.flap(); }
    if (d.fly) { d.p += dt / d.dur; const t = Math.min(1, d.p); d.x = d.sx + (d.tx - d.sx) * t; d.y = d.sy + (d.ty - d.sy) * t; d.z = Math.sin(t * Math.PI) * 50; if (t >= 1) { d.fly = 0; d.z = 0; } }
    else { d.hop -= dt; if (d.hop < 0) { d.hop = .8 + Math.random() * 2.5; const a = Math.random() * 6.28; d.x += Math.cos(a) * 5; d.y += Math.sin(a) * 4; d.yaw = Math.atan2(Math.cos(a), Math.sin(a)); } } });
  { const F = O.flock, night = st.night > .55, fx = 436, fy = 872; let cx = 0, cy = 0; animals.sheep.forEach(s => { cx += s.x; cy += s.y; }); cx /= animals.sheep.length; cy /= animals.sheep.length;
    animals.sheep.forEach(s => { const pd = Math.hypot(s.x - player.x, s.y - player.y);
      if (pd < 46 && player.moving && !s.flee) { const a = Math.atan2(s.y - player.y, s.x - player.x) + (Math.random() - .5); s.tx = clamp(s.x + Math.cos(a) * 60, F[0], F[0] + F[2]); s.ty = clamp(s.y + Math.sin(a) * 50, F[1], F[1] + F[3]); s.wait = 0; s.flee = 1.5; s.sp = 34; s.graze = false; if (Math.random() < .4) V.audio?.bleat(.25 * clamp(1 - pd / 300, 0, 1), s.t === 2); }
      if (s.flee) { s.flee -= dt; if (s.flee <= 0) s.flee = 0; }
      const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy);
      if (d < 2 || s.wait > 0) { s.moving = false; if (s.wait > 0) { s.wait -= dt; return; }
        s.graze = !night && Math.random() < .75; s.wait = s.graze ? 3 + Math.random() * 8 : 1 + Math.random() * 3; s.sp = 7 + Math.random() * 4;
        const bx = night ? fx : cx * .5 + (F[0] + F[2] / 2) * .5, by = night ? fy : cy * .5 + (F[1] + F[3] / 2) * .5, r = night ? 16 : 70; s.tx = clamp(bx + (Math.random() - .5) * r * 2, F[0], F[0] + F[2] + 30); s.ty = clamp(by + (Math.random() - .5) * r * 1.4, F[1], F[1] + F[3]); return; }
      const nx = s.x + dx / d * s.sp * dt, ny = s.y + dy / d * s.sp * dt; if (V.blockAt(O, nx, ny)) { s.tx = s.x; s.ty = s.y; s.wait = .5; return; } s.x = nx; s.y = ny; s.yaw = Math.atan2(dx, dy); s.moving = true; s.graze = false; });
    animals.sheep.forEach(s => { s.voice -= dt; if (s.voice < 0) { s.voice = 8 + Math.random() * 25; const pd = Math.hypot(s.x - player.x, s.y - player.y); V.audio?.bleat(.22 * clamp(1 - pd / 420, 0, 1), s.t === 2); } }); }
  animals.horseT = (animals.horseT ?? 6) - dt; if (animals.horseT < 0) { animals.horseT = 7 + Math.random() * 14; const st2 = O.stable, pd = Math.hypot(st2[0] + 60 - player.x, st2[1] + 40 - player.y); V.audio?.snort(.3 * clamp(1 - pd / 380, 0, 1)); }
  animals.flockT -= dt; const f = animals.flock; if (animals.flockT < 0 && !f.visible) { f.visible = true; f.position.set(-20, 13, 10 + Math.random() * 40); f.userData.v = 7 + Math.random() * 2; }
  if (f.visible) { f.position.x += f.userData.v * dt; f.position.z += Math.sin(G.t * .3) * dt * .5; if (f.position.x > 110) { f.visible = false; animals.flockT = 30 + Math.random() * 40; } }
}

/* ---------- sync the 3D scene with the simulation ---------- */
function syncMan(e, dt, inScene, extra = {}) {
  const r = e.man.root; r.visible = inScene; if (!inScene) return;
  let x = m(e.x), z = m(e.y), yaw = e.face != null ? e.face : e.moving ? e.yaw : DIRYAW[e.dir] ?? e.yaw;
  if (extra.sit) { const back = extra.back ? .5 : 0, sy = DIRYAW[e.dir]; x -= Math.sin(sy) * back; z -= Math.cos(sy) * back; }
  if (e.man.sit !== !!extra.sit) e.man.setSit(!!extra.sit, extra.seatH ?? .16);
  r.position.set(x, 0, z); e.man.update(dt, { moving: e.moving && !extra.sit, speed: (e.spd || 22) / 16, talking: extra.talking, yaw });
}
let st = lightState(G.hour);
function U3(dt) { U.time.value = G.t; }
const U = B3.U;
function sync(dt) {
  st = lightState(G.hour);
  const out = S.outdoor;
  // characters
  syncMan(player, dt, true, { sit: player.seated, back: false });
  npcs.forEach(n => { const wk = S.id === n.scene && n.scene.startsWith('house') ? scenes[n.scene].work : null;
    syncMan(n, dt, n.scene === S.id, { sit: n.sit && !n.moving, back: !!n.seat || (wk && wk.dir === 0 && n.sit), seatH: n.i === 4 && !n.seat ? .08 : .16, talking: !!n.bubble || (n.talk && V.ui?.speaking?.()) }); });
  if (out) {
    animals.cats.forEach(c => { c.o.position.set(m(c.x), 0, m(c.y)); c.o.rotation.y = c.yaw; c.ph += dt * (c.moving ? 10 : 0); c.o.userData.legs.forEach((l, k) => l.rotation.x = c.moving ? Math.sin(c.ph + (k % 2 ? 0 : Math.PI) + (k > 1 ? Math.PI : 0)) * .5 : 0); c.o.userData.head.rotation.y = Math.sin(G.t * .7 + c.k) * .3; });
    animals.doves.forEach(d => { d.o.position.set(m(d.x), m(d.z), m(d.y)); d.o.rotation.y = d.yaw; const fl = d.fly ? Math.sin(G.t * 28) * 1.1 : .0; d.o.userData.wings.forEach((w, k) => w.rotation.z = (k ? -1 : 1) * fl); d.o.rotation.x = d.fly ? 0 : Math.max(0, Math.sin(G.t * 3 + d.hop * 5)) * .5; });
    animals.flock.children.forEach(b => b.userData.wings.forEach((w, k) => w.rotation.z = (k ? -1 : 1) * Math.sin(G.t * 7 + b.userData.ph) * .7));
    animals.flock.children.forEach(b => b.rotation.y = Math.PI / 2);
    animals.sheep.forEach(s => { const o = s.o, u = o.userData; o.position.set(m(s.x), 0, m(s.y)); let d = s.yaw - o.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; o.rotation.y += d * Math.min(1, dt * 5);
      s.ph += dt * (s.moving ? s.sp * .9 : 0); u.legs.forEach((l, k) => l.rotation.x = s.moving ? Math.sin(s.ph + ((k === 0 || k === 3) ? 0 : Math.PI)) * .5 : 0); u.body.position.y = s.moving ? Math.abs(Math.sin(s.ph)) * .02 : 0;
      const hx = s.graze ? .95 + Math.sin(G.t * 3 + s.ph) * .08 : Math.sin(G.t * .5 + s.ph) * .1; u.head.rotation.x += (hx - u.head.rotation.x) * Math.min(1, dt * 3); u.head.rotation.y = s.graze ? Math.sin(G.t * 1.3 + s.ph) * .2 : Math.sin(G.t * .4 + s.ph) * .3; });
    worlds.out.anim.horses.forEach((h, k) => { const u = h.userData; u.tail.rotation.y = Math.sin(G.t * 1.7 + k * 2) * .35 * (Math.sin(G.t * .3 + k) > .2 ? 1 : .15); u.neck.rotation.z = Math.sin(G.t * .45 + k * 1.7) * .08 - (Math.sin(G.t * .17 + k) > .6 ? .35 : 0); u.head.rotation.x = Math.sin(G.t * .8 + k) * .08; });
    worlds.out.anim.camels.forEach((c, k) => { c.userData.neck.rotation.z = Math.sin(G.t * .6 + k * 2) * .06; c.userData.neck.rotation.y = Math.sin(G.t * .25 + k) * .25; });
  }
  // light
  const tgt = cam.t; const el = st.keyElev * Math.PI / 180;
  const ld = new T.Vector3(SUN_DIR.x * Math.cos(el), Math.sin(el), SUN_DIR.z * Math.cos(el));
  const R = clamp(cam.dist * .78, 11, 34), texel = 2 * R / sun.shadow.mapSize.x;
  const right = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), ld).normalize(), up = new T.Vector3().crossVectors(ld, right);
  const c0 = tgt.clone(); const a = Math.round(c0.dot(right) / texel) * texel, b = Math.round(c0.dot(up) / texel) * texel, cc = c0.dot(ld); const snapped = right.multiplyScalar(a).add(up.multiplyScalar(b)).add(ld.clone().multiplyScalar(cc));
  sun.target.position.copy(snapped); sun.position.copy(snapped).addScaledVector(ld, 70);
  const sc = sun.shadow.camera; if (sc.right !== R) { sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 20; sc.far = 130; sc.updateProjectionMatrix(); }
  if (out) {
    sun.color.copy(st.sunC); sun.intensity = st.sunI; hemi.color.copy(st.hs); hemi.groundColor.copy(st.hg); hemi.intensity = st.hemiI * .7;
    scene.fog.color.copy(st.fog); scene.background.copy(st.fog); scene.fog.near = 55; scene.fog.far = 170 + st.night * -40; renderer.toneMappingExposure = st.exposure;
    if (Math.abs(G.hour - lastEnvH) > .12 || !envOut) { lastEnvH = G.hour; makeEnv(st); scene.environment = envOut; }
    B3.glow.lamp.forEach(mt => mt.emissiveIntensity = st.lamp * 4.5); B3.glow.winOut.forEach(mt => mt.emissiveIntensity = st.lamp * 1.8 * (.92 + Math.sin(G.t * 1.7) * .04));
    worlds.out.halo.material.opacity = st.lamp * .75;
  } else {
    const day = 1 - st.night;
    sun.color.set('#ffcf98').lerp(PAL.moon, st.night); sun.intensity = .35 + day * .75; hemi.color.set('#ffd8b0').lerp(C('#4a4a70'), st.night); hemi.groundColor.set('#6a4630'); hemi.intensity = .22 + day * .18;
    scene.fog.near = 400; scene.fog.far = 900; scene.background.set('#1a110e'); renderer.toneMappingExposure = .95;
    B3.glow.lamp.forEach(mt => mt.emissiveIntensity = 3.6 + st.night * 1.4); B3.glow.winIn.forEach(mt => { mt.emissive.set('#ffe0b0').lerp(C('#2a3c78'), st.night); mt.emissiveIntensity = lerp(2.2, .6, st.night); });
    const R2 = worlds[S.id].R; R2.shaftMat.opacity = .24 * day * (st.gold > .2 ? 1.2 : 1); R2.poolMat.opacity = .22 * day; R2.shaftMat.color.set(st.gold > .3 ? '#ffb870' : '#ffdcaa'); R2.halo.material.opacity = .45 + st.night * .3;
  }
  B3.glow.ember.forEach(mt => mt.emissiveIntensity = 2.2 + Math.sin(G.t * 9) * .3 + Math.sin(G.t * 23) * .2);
  // nearest lanterns get real point lights
  const L = worlds[S.id].lights, on = out ? st.lamp : 1;
  const sorted = L.map(l => [l, (l.x - tgt.x) ** 2 + (l.z - tgt.z) ** 2]).sort((p, q) => p[1] - q[1]);
  pool.forEach((pl, k) => { const s = sorted[k]; if (!s || on < .02) { pl.intensity = 0; return; } const l = s[0]; pl.position.set(l.x, l.y, l.z + (out ? 0 : 0)); const fl = .92 + Math.sin(G.t * 9 + l.x * 3) * .05 + Math.sin(G.t * 23 + l.z) * .03;
    pl.color.set(l.kind === 'fire' ? '#ff8a3a' : '#ffad5c'); pl.distance = out ? 10 : 8; pl.intensity = (out ? 2.4 : 1.6 + st.night * 1.2) * on * fl * (l.kind === 'fire' ? 1.3 : 1); });
  finalPass.uniforms.uTime.value = G.t % 100; finalPass.uniforms.uFade.value = fade.a;
  const fadeEl = document.getElementById('fade'); if (fadeEl) fadeEl.style.opacity = 0;
}

/* ---------- loop ---------- */
function resize() { const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false); composer.setSize(w, h); applyInset(); }
G.relayout = () => { const wide = innerWidth > 700; G.inset = G.meeting.on && S && S.id === 'hall' ? (wide ? { r: Math.min(420, innerWidth - 24) + 24, b: 0 } : { r: 0, b: innerHeight * .52 + 24 }) : { r: 0, b: 0 }; applyInset(); };
G.scale = () => 1;
let last = 0;
function frame(ts) {
  const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
  if (S) { update(dt); sync(dt); spawnParticles(dt, st); updateParticles(dt); composer.render(); V.audio?.tick(dt, S, player, st.night); V.ui?.frame(); adapt(dt); }
  requestAnimationFrame(frame);
}
function adapt(dt) { // keep the frame rate smooth on slower devices by lowering the resolution
  if (G.fixedQuality) return; fps.acc += dt; fps.n++; fps.t += dt; if (fps.t < 2.5) return; const avg = fps.acc / fps.n; fps.acc = 0; fps.n = 0; fps.t = 0;
  if (avg > 1 / 40 && fps.pr > .8) { fps.pr = Math.max(.8, fps.pr - .25); renderer.setPixelRatio(fps.pr); composer.setPixelRatio(fps.pr); resize(); }
}

G.boot = async (onProgress, restore) => {
  const tick = () => new Promise(r => setTimeout(r, 16));
  makeRenderer(); addEventListener('resize', () => { resize(); G.relayout(); });
  onProgress(.04); await tick(); V.makeTextures(); B3.materials(); onProgress(.18); await tick();
  scenes.out = V.buildOutdoor(); onProgress(.28); await tick();
  worlds.out = B3.outdoor(scenes.out, p => onProgress(.28 + p * .32)); scene.add(worlds.out.root); onProgress(.62); await tick();
  V.AGENTS.forEach((a, i) => { scenes['house' + i] = V.buildInterior(i); }); scenes.hall = V.buildHall();
  for (const id of [...V.AGENTS.map((a, i) => 'house' + i), 'hall']) { worlds[id] = B3.room(scenes[id]); scene.add(worlds[id].root); }
  onProgress(.75); await tick();
  makeEnvIn(); makeEnv(lightState(G.hour)); lastEnvH = G.hour;
  G.portraits.push(...V.portraits(V.AGENTS.map(a => [a.look, a.name]))); onProgress(.82); await tick();
  initEntities(); makeParticles(); spots = SPOTS();
  scene.traverse(o => { const mt = o.material; if (mt && mt.isMeshStandardMaterial) mt.envMapIntensity = mt.userData.env ?? .4; });
  showScene('out');
  if (restore && restore.scene && scenes[restore.scene]) { showScene(restore.scene); player.x = restore.x; player.y = restore.y; G.hour = restore.hour ?? G.hour; }
  addEventListener('keydown', e => onKey(e, true)); addEventListener('keyup', e => onKey(e, false)); addEventListener('blur', () => keys.clear());
  const cv = renderer.domElement; cv.addEventListener('pointerdown', onPointerDown); cv.addEventListener('pointermove', onPointerMove); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => cv.addEventListener(t, onPointerUp));
  cv.addEventListener('wheel', e => { e.preventDefault(); cam.zoom = clamp(cam.zoom * (e.deltaY > 0 ? 1.08 : 1 / 1.08), .55, 1.8); }, { passive: false });
  // warm up every shader before the first frame
  Object.values(worlds).forEach(w => w.root.visible = true); sync(0); spawnParticles(0, st); updateParticles(0); try { renderer.compile(scene, camera); } catch (e) {} showScene(S.id);
  onProgress(1); snapCam(); resize(); requestAnimationFrame(frame);
};
G.start = () => { G.started = true; snapCam(); };
G.snapshot = () => ({ scene: S?.id, x: player.x, y: player.y, hour: G.hour, started: G.started });
G.scene = () => S;
G.npcScene = i => npcs[i].scene;
G.debug = { scenes, worlds, cam, get renderer() { return renderer; }, get scene() { return scene; }, get camera() { return camera; }, lightState };
})();
