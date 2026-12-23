// Dubai 3D navigation: scene, lighting, driving loop, cameras.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { U, skyMaterial, routeMaterial } from './materials.js';
import { World } from './world.js';
import { Graph } from './nav.js';
import { Traffic } from './traffic.js';
import { Signals } from './signals.js';
import { contactShadows } from './props.js';
import { CARS } from './cars.js';
import { UI } from './ui.js';

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), D2R = Math.PI / 180;
const phone = matchMedia('(pointer:coarse)').matches && Math.min(innerWidth, innerHeight) < 820;
const opt = { phone, detail: phone ? 350 : 700, traffic: phone ? 45 : 90, shadow: phone ? 2048 : 4096, near: phone ? 1900 : 3000, far: phone ? 3000 : 5200, dpr: Math.min(devicePixelRatio, phone ? 1.6 : 1.75) };

// ---------- loading ----------
const FILES = { city: 'city.json', roads: 'roads.json', land: 'land.json', sky: 'skyline.json', places: 'places.json' }, TOTAL = 11.6e6; let got = 0;
const prog = (t, f) => { $('bar').style.width = Math.round(clamp(f, 0, 1) * 100) + '%'; $('loadmsg').textContent = t; };
async function load(name) {
  const r = await fetch('data/' + name); if (!r.ok) throw Error(name + ' ' + r.status); const rd = r.body.getReader(), c = [];
  for (; ;) { const { done, value } = await rd.read(); if (done) break; c.push(value); got += value.length; prog(`Loading the city, ${(got / 1e6).toFixed(1)} MB`, got / TOTAL * .8); }
  return JSON.parse(await new Blob(c).text());
}
const breathe = () => new Promise(r => setTimeout(r, 20));

async function boot() {
  let gl; try { gl = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); } catch { throw Error('This map needs WebGL 2. Turn on hardware acceleration in your browser, then reload.'); }
  const data = {}; const img = new THREE.TextureLoader().loadAsync('data/ground.jpg'); await Promise.all(Object.entries(FILES).map(async ([k, f]) => { data[k] = await load(f); }));
  U.uSat.value = await img; U.uSat.value.colorSpace = THREE.SRGBColorSpace; U.uSat.value.anisotropy = 8;
  prog('Connecting 141,000 road segments', .84); await breathe(); const G = new Graph(data.roads);
  prog('Raising the skyline', .9); await breathe();
  window.app = new App(gl, data, G);
}

const TOD = {
  day: { el: 47, az: 222, sun: 0xfff0da, si: 4.2, zen: 0x4a86c8, hor: 0xd3dfe6, amb: 1.08, exp: .8, night: 0, glow: 1, cl: .5, bloom: .1 },
  sunset: { el: 7.5, az: 268, sun: 0xffa45e, si: 3.6, zen: 0x3c5f9a, hor: 0xf3bd92, amb: 1.3, exp: .85, night: .3, glow: 1.8, cl: .8, bloom: .24 },
  night: { el: 38, az: 150, sun: 0x9db6e6, si: .32, zen: 0x05080f, hor: 0x1d2130, amb: 1.9, exp: 1.1, night: 1, glow: .25, cl: .22, bloom: .42 },
};

const WAFI = { x: 6041, z: -7407.5 };   // courtyard of Wafi Mall, in front of the pharaohs
class App {
  constructor(gl, data, G) {
    Object.assign(this, { gl, data, G, mode: 'reality', simSpeed: 1, playing: true, ego: { x: 0, y: 0, z: 0, a: 0, v: 0, s: 0 }, route: null, orbit: { yaw: 0, pitch: 0, dist: 1, t: 0 }, map: { x: 0, z: 0, d: 1300, yaw: 0, pitch: 52, follow: true, north: false }, heading: 0 });
    gl.setPixelRatio(opt.dpr); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.info.autoReset = false;
    const s = this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(46, 1, .5, 45000); s.fog = new THREE.FogExp2(0xffffff, .0001);
    this.skyM = skyMaterial(); const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.skyM); sky.frustumCulled = false; sky.renderOrder = 5; this.skyM.depthTest = true; this.skyM.depthFunc = THREE.LessEqualDepth; s.add(sky);
    const L = this.sun = new THREE.DirectionalLight(0xffffff, 3); L.castShadow = true; L.shadow.mapSize.set(opt.shadow, opt.shadow); L.shadow.radius = 2.2; s.add(L, L.target);
    this.pm = new THREE.PMREMGenerator(gl); this.envScene();
    G.signals = new Signals(G); this.world = new World(s, data, G, opt); s.add(G.signals.m);
    this.traffic = new Traffic(s, G, opt.traffic);
    this.car = new THREE.Group(); s.add(this.car); this.carShade = contactShadows(1); this.carShade.count = 1; this.car.add(this.carShade);
    let kept = null; try { kept = localStorage.getItem('dxb-car'); } catch { } this.setCar(kept);
    const hl = this.head = new THREE.SpotLight(0xfff1dc, 0, 95, .42, .7, 1.1); hl.position.set(2.7, .93, 0); hl.target.position.set(30, -1.2, 0); this.car.add(hl, hl.target);
    this.routeM = routeMaterial(); this.ribbon = null;
    this.pin = this.makePin(); s.add(this.pin);
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.comp = new EffectComposer(gl, rt); this.comp.addPass(new RenderPass(s, this.cam)); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .2, .6, .95); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass());
    this.tod = 'day'; this.cur = this.preset('day'); this.applyTod(this.cur); this.bakeEnv();
    this.ui = new UI(this, data, G); this.input();
    addEventListener('resize', () => this.size()); new ResizeObserver(() => this.size()).observe($('stage')); this.size();
    // open already driving: Wafi to Dubai International Airport over Al Garhoud Bridge
    this.setDest({ ...this.ll(55.3595, 25.245), name: 'DXB Airport, Terminal 3', cat: 'Airport' }, { from: WAFI, heading: null }); this.ego.v = 1;
    prog('Streaming nearby streets', .95); this.last = performance.now(); this.fT = 0; this.fN = 0; this.booting = true;
    this.frame = this.frame.bind(this); requestAnimationFrame(this.frame);
  }
  // swap the model; traffic keeps its distance from the new size as soon as there is room for it
  setCar(id) {
    const c = CARS.find(k => k.id === id) || CARS[0]; if (this.carId === c.id) return c; const old = this.carModel; this.carModel = c.build(); this.car.add(this.carModel); if (old) { this.car.remove(old); old.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.emissiveMap?.dispose(); o.material.dispose(); } }); }
    this.carId = c.id; this.carShade.setMatrixAt(0, new THREE.Matrix4().makeScale(c.L + .78, 1, c.W + .55).setPosition(0, .025, 0)); this.carShade.instanceMatrix.needsUpdate = true; this.traffic.resize(c.L, c.W); try { localStorage.setItem('dxb-car', c.id); } catch { } return c;
  }
  ll(lon, lat) { const c = this.data.city; return { x: (lon - c.origin[0]) * c.k[0], z: -(lat - c.origin[1]) * c.k[1] }; }
  size() { const r = $('stage').getBoundingClientRect(), w = Math.max(2, r.width), h = Math.max(2, r.height); if (w === this.w && h === this.h && this.dpr === opt.dpr) return; this.w = w; this.h = h; this.dpr = opt.dpr; this.gl.setPixelRatio(opt.dpr); this.gl.setSize(w, h, false); this.comp.setPixelRatio(opt.dpr); this.comp.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  // ---- light ----
  preset(k) { const t = TOD[k], c = h => new THREE.Color(h), e = t.el * D2R, a = t.az * D2R; return { dir: new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)), sun: c(t.sun), zen: c(t.zen), hor: c(t.hor), si: t.si, amb: t.amb, exp: t.exp, night: t.night, glow: t.glow, cl: t.cl, bloom: t.bloom }; }
  setTod(k) { this.tod = k; this.from = { ...this.cur, dir: this.cur.dir.clone(), sun: this.cur.sun.clone(), zen: this.cur.zen.clone(), hor: this.cur.hor.clone() }; this.to = this.preset(k); this.tt = 0; document.documentElement.dataset.tod = k; }
  applyTod(c) {
    U.uSun.value.copy(c.dir); U.uSunC.value.copy(c.sun).multiplyScalar(c.night > .6 ? .5 : 1); U.uZen.value.copy(c.zen); U.uHor.value.copy(c.hor); U.uNight.value = c.night; U.uGlow.value = c.glow; U.uClouds.value = c.cl;
    this.sun.color.copy(c.sun); this.sun.intensity = c.si; this.scene.fog.color.copy(c.hor); this.scene.environmentIntensity = c.amb; this.gl.toneMappingExposure = c.exp; this.bloom.strength = c.bloom; this.head.intensity = c.night > .25 ? 260 * c.night : 0;
    for (const k of ['palm', 'tree']) for (const [, m] of this.world.veg[k]) { m.emissive.set(0xffb878); m.emissiveMap = m.map; m.emissiveIntensity = c.night * .1; }
    const mu = this.world.landmarks.userData.museum; if (mu) mu.emissiveIntensity = c.night * 1.5;
  }
  envScene() { // sky plus a ring of blurred towers, so glass has a city to reflect
    const e = this.env = new THREE.Scene(), sk = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), this.skyEnv = skyMaterial()); sk.frustumCulled = false; e.add(sk);
    const g = new THREE.Mesh(new THREE.CircleGeometry(40, 32).rotateX(-Math.PI / 2).translate(0, -1.2, 0), this.envG = new THREE.MeshBasicMaterial({ color: 0x8d8069, fog: false })); e.add(g); this.envB = [];
    for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283 + (i % 3) * .05, r = 14 + (i * 7) % 11, h = 1.2 + ((i * 13) % 7) * .75, m = new THREE.Mesh(new THREE.BoxGeometry(1.3, h, 1.3), new THREE.MeshBasicMaterial({ fog: false })); m.position.set(Math.cos(a) * r, h / 2 - 1.2, Math.sin(a) * r); m.userData.k = .32 + ((i * 5) % 8) * .06; this.envB.push(m); e.add(m); }
  }
  bakeEnv() { const c = this.cur; U.uZen.value.copy(c.zen).lerp(c.hor, c.night > .6 ? .1 : .42); const l = c.hor.clone().lerp(c.zen, .35); for (const b of this.envB) { b.material.color.copy(l).multiplyScalar(b.userData.k * 1.3); if (c.night > .5) b.material.color.add(new THREE.Color(.10, .07, .035).multiplyScalar(c.night)); } this.envG.color.set(0xb8a684).multiply(c.hor).multiplyScalar(c.night > .6 ? 1 : .8); const t = this.pm.fromScene(this.env, 0, .1, 100); U.uZen.value.copy(c.zen); this.envRT?.dispose(); this.envRT = t; this.scene.environment = t.texture; }

  // ---- navigation ----
  setDest(dest, { from = null, heading = this.ego.a } = {}) {
    const r = this.G.plan(from || { x: this.ego.x, z: this.ego.z }, dest, heading); if (!r) { this.ui.toast('No drivable route found to ' + dest.name); return false; }
    this.route = r; this.dest = dest; this.stops = r.legs.filter(l => l.s1 - l.s0 > 3 && this.G.signals.by.has(l.d)).map(l => ({ d: l.d, s: l.s1 - (l.e.L - this.G.signals.line(l.d)) })); this.world.kerbs.setRoute(r); const p = r.pose(0), keep = Math.hypot(p.x - this.ego.x, p.z - this.ego.z) < 25; Object.assign(this.ego, { s: 0, x: p.x, z: p.z, y: p.y, a: p.a }); if (!keep) { this.ego.v = 0; this.heading = p.a; this.traffic.a = []; this.traffic.full = false; this.traffic.tries = 0; }
    this.traffic.clear(this.ego); this.playing = true; this.arrived = false; this.drawRoute(); const q = r.pose(r.L); this.pin.position.set(q.x, q.y, q.z); this.pin.visible = true; this.map.follow = true; this.said = new Set(); this.ui.onRoute(r); return true;
  }
  endRoute() { this.route = null; this.dest = null; if (this.ribbon) this.ribbon.visible = false; this.pin.visible = false; this.ego.v = 0; this.ui.onRoute(null); }
  drawRoute() {
    const r = this.route, n = r.X.length, P = new Float32Array(n * 6), N = new Float32Array(n * 6), S = new Float32Array(n * 2), X = new Float32Array(n * 2), I = [];
    for (let i = 0; i < n; i++) { const a = r.head(i), nx = -Math.sin(a), nz = Math.cos(a); for (const k of [0, 1]) { const j = i * 2 + k, sd = k ? 1 : -1; P.set([r.X[i], r.Y[i] + (r.Y[i] > .3 ? .09 : .02), r.Z[i]], j * 3); N.set([nx * sd, 0, nz * sd], j * 3); S[j] = r.S[i]; X[j] = sd; } if (i) { const q = i * 2; I.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.BufferAttribute(N, 3)); g.setAttribute('aS', new THREE.BufferAttribute(S, 1)); g.setAttribute('aX', new THREE.BufferAttribute(X, 1)); g.setIndex(I);
    if (this.ribbon) { this.ribbon.geometry.dispose(); this.scene.remove(this.ribbon); } this.ribbon = new THREE.Mesh(g, this.routeM); this.ribbon.frustumCulled = false; this.ribbon.renderOrder = 6; this.scene.add(this.ribbon);
  }
  makePin() { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x1a63ff, emissive: 0x1a63ff, emissiveIntensity: .5, roughness: .3 }); const a = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), m), b = new THREE.Mesh(new THREE.ConeGeometry(.82, 2, 28).rotateX(Math.PI).translate(0, -1.45, 0), m), c = new THREE.Mesh(new THREE.SphereGeometry(.42, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff })); c.position.set(0, .1, 0); c.scale.setScalar(1.6); g.add(a, b); const o = new THREE.Group(); g.position.y = 2.5; o.add(g); o.visible = false; return o; }

  // live GPS: snap the fix to the route, or move the car freely without one
  gps(on) {
    if (!on) { navigator.geolocation.clearWatch(this.gw); this.live = null; return; }
    this.gw = navigator.geolocation.watchPosition(p => {
      const { longitude, latitude, speed, heading } = p.coords, q = this.ll(longitude, latitude), b = this.data.city.bounds;
      if (q.x < b[0] || q.x > b[2] || q.z < b[1] || q.z > b[3]) { this.ui.toast('Your location is outside the mapped part of Dubai'); this.gps(false); this.ui.gpsOff(); return; }
      this.live = { ...q, v: speed || 0, a: heading === null || Number.isNaN(heading) ? null : (heading - 90) * D2R, t: performance.now() };
      if (this.route) { const j = this.route.project(q.x, q.z); if (j.d > 60 && performance.now() - (this.rr || 0) > 8000) { this.rr = performance.now(); Object.assign(this.ego, { x: q.x, z: q.z }); this.setDest(this.dest, { heading: this.live.a }); } else this.live.s = j.s; }
      else { const e = this.G.near(q.x, q.z, 1)[0], c = e && this.G.at(e.e, e.t); Object.assign(this.ego, e && e.d < 30 ? { x: c.x, z: c.z, y: c.y } : q); if (this.live.a !== null) this.ego.a = this.live.a; }
    }, e => { if (e.code !== 1) { this.ui.toast('Weak GPS signal'); return; } this.ui.toast('Location permission was declined'); this.gps(false); this.ui.gpsOff(); }, { enableHighAccuracy: true, maximumAge: 1000 });
  }
  setMode(m) { this.mode = m; document.documentElement.dataset.mode = m; if (m === 'map') { this.map.follow = true; this.map.yaw = this.heading; } this.orbit = { yaw: 0, pitch: 0, dist: this.orbit.dist, t: 0 }; this.snap = true; this.ui.onMode(m); }

  // ---- input ----
  input() {
    const c = $('view'), pt = new Map(); let moved = 0, pd = 0, pa = 0, pm = null; const M = this.map;
    const pan = (dx, dy) => { const k = M.d * 1.05 / this.h, ca = Math.cos(M.yaw), sa = Math.sin(M.yaw), f = dy * k / Math.max(.4, Math.sin(M.pitch * D2R)), r = -dx * k; M.x += ca * f - sa * r; M.z += sa * f + ca * r; M.follow = false; };
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); pt.set(e.pointerId, [e.clientX, e.clientY, e.button]); if (pt.size === 1) moved = 0; pd = 0; });
    c.addEventListener('pointermove', e => {
      const p = pt.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy); p[0] = e.clientX; p[1] = e.clientY; const O = this.orbit;
      if (pt.size === 2) { const [a, b] = [...pt.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), an = Math.atan2(a[1] - b[1], a[0] - b[0]), my = (a[1] + b[1]) / 2; if (pd) { if (this.mode === 'map') { M.d = clamp(M.d * pd / d, 140, 34000); M.yaw -= wrap(an - pa); M.pitch = clamp(M.pitch + (pm - my) * .12, 18, 88); } else O.dist = clamp(O.dist * pd / d, .55, 6); O.t = performance.now(); } pd = d; pa = an; pm = my; return; }
      if (this.mode === 'map') { if (p[2] === 2 || e.shiftKey) { M.yaw += dx * .006; M.pitch = clamp(M.pitch + dy * .25, 18, 88); M.free = true; } else pan(dx, dy); }
      else { O.yaw += dx * .006; O.pitch = clamp(O.pitch + dy * .004, -.16, 1.2); O.t = performance.now(); O.hold = true; }
    });
    const up = e => { const p = pt.get(e.pointerId); pt.delete(e.pointerId); pd = 0; this.orbit.hold = false; this.orbit.t = performance.now(); if (p && moved < 7 && e.type === 'pointerup' && p[2] === 0) { if (this.ui.cleared) this.ui.clear(false); else if (!$('show').hidden) this.ui.menu(false); else if (!$('cars').hidden) this.ui.garage(false); else if (this.mode === 'map') this.tap(e); } };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('wheel', e => { e.preventDefault(); const k = Math.exp(e.deltaY * .0012); if (this.mode === 'map') M.d = clamp(M.d * k, 140, 34000); else { this.orbit.dist = clamp(this.orbit.dist * k, .55, 6); } }, { passive: false });
    addEventListener('keydown', e => { if (e.target.matches('input')) return; const k = e.key; if (k === 'h' || k === 'H') { this.ui.clear(!this.ui.cleared); return; } if (k === 'Escape') { if (this.ui.cleared) this.ui.clear(false); else if (!$('show').hidden) { this.ui.menu(false); $('eye').focus(); } else if (!$('cars').hidden) { this.ui.garage(false); $('garage').focus(); } return; } if (this.ui.cleared && (k === '/' || k === '3')) this.ui.clear(false); if (k === ' ') { if (e.target.matches('button')) return; e.preventDefault(); this.ui.play(); } else if (k === '1' || k === '2' || k === '3') this.setMode(['reality', 'map', 'calm'][k - 1]); else if (k === '/') { e.preventDefault(); this.ui.openSearch(); } else if (this.mode === 'map' && k.startsWith('Arrow')) { pan(k === 'ArrowLeft' ? 60 : k === 'ArrowRight' ? -60 : 0, k === 'ArrowUp' ? 60 : k === 'ArrowDown' ? -60 : 0); } else if (k === '+' || k === '=') M.d = clamp(M.d * .8, 140, 34000); else if (k === '-') M.d = clamp(M.d * 1.25, 140, 34000); });
  }
  tap(e) {
    const r = $('view').getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.cam);
    const p = new THREE.Vector3(); if (!rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p)) return; const n = this.G.near(p.x, p.z, 1)[0]; if (!n || n.d > 600) return; this.ui.offer({ x: p.x, z: p.z, ...this.ui.nameAt(p.x, p.z, n) });
  }

  // ---- frame ----
  drive(dt) {
    const E = this.ego, r = this.route; const env = this.playing || this.live || !r ? this.traffic.tick(dt, E, r) : { lead: 1e9, lv: 0 };
    if (!r) { E.v = this.live ? this.live.v : 0; return; }
    if (this.live) { if (this.live.s !== undefined) { const pred = this.live.s + this.live.v * Math.min(8, (performance.now() - this.live.t) / 1000); E.s += (pred - E.s) * (1 - Math.exp(-dt * 2.5)); E.v = this.live.v; } }
    else if (this.playing) {
      let v = r.pose(E.s).v; if (r.L - E.s < 1.5) v = 0; else v = Math.max(v, 1.2);
      v = Math.min(v, Math.max(0, env.lv + (env.lead - 3.5 - E.v * 1.1) * .55)); E.v += clamp(v - E.v, -7 * dt, 2.4 * dt); E.v = Math.max(0, E.v);
      if (this.stops) { const f = E.s + 2.56, q = this.stops.find(q => q.s > f - 1.2); if (q && q.s - f < 90 && this.G.signals.hold(q.d, this.G.signals.line(q.d) - (q.s - f), E.v) !== null) { const v1 = Math.sqrt(2 * 2.3 * Math.max(0, q.s - f - .4)); if (v1 < E.v) E.v = Math.max(v1, E.v - 7 * dt); if (q.s - f < .41 || E.v < .12) E.v = 0; this.red = true; } else this.red = false; }
      const n = r.pose(E.s + E.v * dt); if (this.traffic.hits(n.x, n.z, n.a, n.y)) { E.v = 0; this.held = (this.held || 0) + dt; if (this.held > 2) this.traffic.hurry(n.x, n.z, n.a, n.y); } else { E.s += E.v * dt; this.held = 0; }
    }
    if (r.L - E.s < 4 && !this.arrived) { this.arrived = true; this.playing = false; E.v = 0; this.ui.arrive(this.dest); }
    const p = r.pose(E.s); E.x = p.x; E.y = p.y; E.z = p.z; E.a = p.a; E.pitch = p.pitch; E.p = p;
  }
  frame(now) {
    requestAnimationFrame(this.frame); let dt = Math.min(.1, (now - this.last) / 1000); this.last = now; if (document.hidden) return;
    const n = this.simSpeed; for (let i = 0; i < n; i++) { if (this.playing || !this.route) this.G.signals.tick(dt); this.drive(dt); } this.world.tickTrains(this.playing ? dt * n : 0); U.uTime.value += dt;
    this.heading += wrap(this.ego.a - this.heading) * (1 - Math.exp(-dt * 2.6 * Math.max(1, n * .7)));
    if (this.to) { this.tt = Math.min(1, this.tt + dt / 1.4); const f = this.tt * this.tt * (3 - 2 * this.tt), a = this.from, b = this.to, c = this.cur; c.dir.copy(a.dir).lerp(b.dir, f).normalize(); for (const k of ['sun', 'zen', 'hor']) c[k].copy(a[k]).lerp(b[k], f); for (const k of ['si', 'amb', 'exp', 'night', 'glow', 'cl', 'bloom']) c[k] = a[k] + (b[k] - a[k]) * f; this.applyTod(c); if (this.tt === 1 || (this.ec = (this.ec || 0) + 1) % 12 === 0) this.bakeEnv(); if (this.tt === 1) this.to = null; }
    this.ui.tick(this, now); if (this.mode === 'calm' && !this.booting) return;
    this.camera(dt); this.render(dt);
  }
  camera(dt) {
    const E = this.ego, C = this.cam, car = this.car; car.position.set(E.x, E.y, E.z); car.rotation.set(0, -E.a, E.pitch || 0, 'YXZ'); const R = this.routeM.uniforms; R.uS.value = E.s; let cx, cz, box, view;
    if (this.mode === 'map') {
      const M = this.map; if (M.follow) { const k = this.snap ? 1 : 1 - Math.exp(-dt * 5), ah = M.d * (this.w <= 620 ? .1 : .2); M.x += (E.x + Math.cos(this.heading) * ah - M.x) * k; M.z += (E.z + Math.sin(this.heading) * ah - M.z) * k; if (!M.free) M.yaw += wrap((M.north ? -Math.PI / 2 : this.heading) - M.yaw) * k; }
      const pi = Math.min(88, Math.max(M.pitch, M.d > 5000 ? 52 + (M.d - 5000) / 350 : 0)) * D2R, h = Math.sin(pi) * M.d, b = Math.cos(pi) * M.d;
      C.position.set(M.x - Math.cos(M.yaw) * b, h, M.z - Math.sin(M.yaw) * b); C.up.set(0, 1, 0); C.lookAt(M.x, 0, M.z); C.near = Math.max(1, M.d * .02); C.fov = 40; car.scale.setScalar(clamp(M.d / 130, 1, 60)); car.position.y += .1;
      this.scene.fog.density = .00009 * Math.min(1, 1300 / M.d); R.uMap.value = 1; R.uW.value = Math.max(3.2, M.d * .0062); this.routeM.depthTest = M.d < 700; this.pin.scale.setScalar(M.d * .016);
      cx = M.x; cz = M.z; box = clamp(M.d * .95, 260, 3200); view = M.d > 9500 ? 1500 : clamp(M.d * 1.7, opt.near, opt.far); this.world.hideDetail = M.d > 2200;
    } else {
      const O = this.orbit; if (!O.hold && performance.now() - O.t > 3500) { const k = Math.exp(-dt * 1.8); O.yaw = wrap(O.yaw) * k; O.pitch *= k; }
      
      // passing the airport the camera rises and glances at the concourses, unless it is being steered by hand
      const past = E.x > 9110 && E.x < 9930 && E.z > -9640 && E.z < -8950 && Math.abs(wrap(this.heading - .54)) < .5 && this.route && !this.ui.off.has('glance') && !O.hold && Math.abs(O.yaw) < .05 ? 1 : 0; this.gl_ = (this.gl_ || 0) + (past - (this.gl_ || 0)) * (1 - Math.exp(-dt * .8)); const gz = this.gl_;
      // the trip opens on the pyramid entrance and its statues, then the camera swings in behind the car
      const ps = Math.hypot(E.x - 6042.5, E.z + 7443.5), open = ps < 38 && E.z > -7424 && E.x < 6048 && Math.abs(wrap(this.heading + 2.6)) < .7 && !this.ui.off.has('glance') && !O.hold && Math.abs(O.yaw) < .05 ? 1 - THREE.MathUtils.smoothstep(-E.z, 7411, 7422) : 0; this.op_ = this.snap ? open : (this.op_ || 0) + (open - (this.op_ || 0)) * (1 - Math.exp(-dt * 2.2)); const oz = this.op_, sw = this.w < this.h ? 15 - 34 * THREE.MathUtils.smoothstep(6042 - E.x, 2, 14) : 0; // a narrow screen pans from one pair of statues to the other
      const a = this.heading + O.yaw - .46 * gz + oz * wrap(Math.atan2(-7443.5 + sw * .81 - E.z, 6042.5 + sw * .59 - E.x) - this.heading), el = .2 + O.pitch + .22 * gz, d = 16.5 * O.dist * (1 + .75 * gz), tx = E.x + Math.cos(this.heading) * 3.6 * Math.cos(O.yaw), tz = E.z + Math.sin(this.heading) * 3.6 * Math.cos(O.yaw), ty = E.y + 1.7 + .5 * O.dist;
      C.position.set(tx - Math.cos(a) * d * Math.cos(el), Math.max(.6, ty + d * Math.sin(el)), tz - Math.sin(a) * d * Math.cos(el)); const tilt = (this.w < this.h ? .13 : .012) * (1 - clamp(O.pitch, 0, 1)) + .1 * gz + (this.w < this.h ? .2 : .06) * oz; C.lookAt(C.position.x + Math.cos(a) * 10, C.position.y + (tilt - Math.tan(el)) * 10, C.position.z + Math.sin(a) * 10); C.near = .5; C.fov = this.w < this.h ? 64 : 50;
      car.scale.setScalar(1); this.scene.fog.density = .0001; R.uMap.value = 0; R.uW.value = 1.05; this.routeM.depthTest = true; this.pin.scale.setScalar(1.6);
      cx = E.x + Math.cos(a) * 170; cz = E.z + Math.sin(a) * 170; box = 250; view = opt.near; this.world.hideDetail = false;
    }
    this.snap = false; C.setViewOffset(this.w, this.h, 0, this.w <= 620 ? Math.min(150, this.h * .19) : 26, this.w, this.h); C.updateMatrixWorld(); this.pin.rotation.y += dt;
    // one tight shadow map, snapped to texels so edges stay still while driving
    const L = this.sun, q = L.shadow.camera, tx = box * 2 / opt.shadow, d = U.uSun.value; if (this.box !== box) { this.box = box; Object.assign(q, { left: -box, right: box, top: box, bottom: -box, near: 1, far: 2 * (this.sd = box * 1.25 + 1100) }); q.updateProjectionMatrix(); L.shadow.normalBias = tx * .7; L.shadow.bias = -tx * .5 / q.far; }
    const z = d, x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x), c = new THREE.Vector3(cx, 0, cz), u = Math.round(c.dot(x) / tx) * tx, v = Math.round(c.dot(y) / tx) * tx, w = c.dot(z); L.target.position.set(0, 0, 0).addScaledVector(x, u).addScaledVector(y, v).addScaledVector(z, w); L.position.copy(L.target.position).addScaledVector(z, this.sd); L.target.updateMatrixWorld();
    this.gl.shadowMap.autoUpdate = this.mode !== 'map' || (this.sf = (this.sf || 0) + 1) % 3 === 0;
    this.world.kerbs.update(E.x, E.z, this.mode !== 'map' || this.map.d < 900); this.G.signals.draw(this.world.tiles.values(), E.x, E.z);
    const pend = this.world.update(this.mode === 'map' ? cx : E.x, this.mode === 'map' ? cz : E.z, view, this.booting ? 3 : 1);
    if (this.booting && (pend < 2 || (this.bootT = (this.bootT || 0) + dt) > 9)) { this.booting = false; $('load').classList.add('done'); setTimeout(() => $('load').remove(), 700); }
  }
  render(dt) {
    this.gl.info.reset(); this.comp.render(); this.ui.labels(this);
    // keep it smooth: trade resolution for frame rate on slower GPUs
    if (!this.booting) { this.fT += dt; if (++this.fN >= 45) { const f = this.fT / this.fN; this.fps = 1 / f; if (f > .03 && opt.dpr > .75 && !this.lock) { opt.dpr = Math.max(.75, opt.dpr * .85); this.size(); } this.fT = this.fN = 0; } }
  }
}
window.addEventListener('unhandledrejection', e => fail(e.reason)); const fail = e => { console.error(e); const m = $('loadmsg'); if (m) m.textContent = /WebGL/.test(e?.message) ? e.message : 'The city could not be loaded. Check your connection and reload.'; };
boot().then(() => { }, fail);
