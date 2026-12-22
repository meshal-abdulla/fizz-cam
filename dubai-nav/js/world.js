// Streams the city around the camera: buildings, roads, bridges, trees, lamps, metro.
import * as THREE from 'three';
import * as M from './materials.js';
import { Facades, ringOf, triangulate, merge, paint, boxAt, strut } from './geom.js';
import { buildAirport } from './airport.js';
import { vegetation, lampGeometry, signalGeometry, trainCarGeometry, airlinerGeometry } from './props.js';
import { buildLandmarks } from './landmarks.js';
import { buildWafi } from './wafi.js';
import { buildGarhoud } from './garhoud.js';
import { buildParking } from './parking.js';
import { Kerbs } from './kerbs.js';

const hash = n => { n = Math.sin(n * 127.1) * 43758.5453; return n - Math.floor(n); };

// road ribbons ------------------------------------------------
class Ribbon {
  constructor() { this.p = []; this.r = []; this.e = []; this.x = []; this.n = 0; }
  // pts [x,z,..], cumulative s, half width drawn (dw), half width of carriageway (hw)
  strip(e, dw, y0, y1, flags) {
    const p = e.p, n = p.length / 2, hw = e.w / 2;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 2, c = Math.min(n - 1, i + 1) * 2, b = i * 2;
      let ux = p[b] - p[a], uz = p[b + 1] - p[a + 1], vx = p[c] - p[b], vz = p[c + 1] - p[b + 1], ul = Math.hypot(ux, uz), vl = Math.hypot(vx, vz);
      if (!ul) { ux = vx; uz = vz; ul = vl; } if (!vl) { vx = ux; vz = uz; vl = ul; } ul ||= 1; vl ||= 1;
      let tx = ux / ul + vx / vl, tz = uz / ul + vz / vl; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      const k = Math.min(1.6, 1 / Math.max(.4, tx * ux / ul + tz * uz / ul)), y = y0 + (y1 - y0) * e.s[i] / e.L;
      for (const sd of [-1, 1]) { this.p.push(p[b] - tz * sd * dw * k, y, p[b + 1] + tx * sd * dw * k); this.r.push(sd * dw, e.s[i], hw, e.ln); this.e.push(e.L, e.k, e.one, flags); }
      if (i) { const q = this.n; this.x.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); } this.n += 2;
    }
  }
  disc(x, y, z, r, hw, k) {
    const q = this.n, N = 14; const v = (a, b) => { this.p.push(a, y, b); this.r.push(r > hw ? r : 0, 0, hw, 1); this.e.push(0, k, 1, 15); this.n++; };
    v(x, z); for (let i = 0; i < N; i++) v(x + Math.cos(i / N * 6.2832) * r, z + Math.sin(i / N * 6.2832) * r);
    for (let i = 0; i < N; i++) this.x.push(q, q + 1 + (i + 1) % N, q + 1 + i);
  }
  mesh(mat, ro) {
    if (!this.n) return null; const g = new THREE.BufferGeometry(), nn = new Float32Array(this.n * 3); for (let i = 1; i < nn.length; i += 3) nn[i] = 1;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    g.setAttribute('aR', new THREE.Float32BufferAttribute(this.r, 4)); g.setAttribute('aE', new THREE.Float32BufferAttribute(this.e, 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.x), 1));
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = ro; return m;
  }
}

// Columns never stand in a carriageway: slide the pier along the deck to the next gap, or straddle the road below with a portal.
// at(d) gives {x,z,a}; y is the deck height, r the clearance around a column, max how far along the pier may move.
export function pier(G, at, d, y, r, max = 14, own = -1) {
  const bad = (x, z) => G.onRoad(x, z, r, own, y - 2.6), try1 = o => { const p = at(d + o); return p && !bad(p.x, p.z) ? p : null; };
  for (let o = 0; o <= max; o += 2) for (const s of o ? [1, -1] : [1]) { const p = try1(o * s); if (p) return { p }; }
  for (const o of [0, 4, -4, 8, -8]) { const p = at(d + o); if (!p) continue; const leg = s => { for (let t = 2.5; t <= 17; t += .75) { const x = p.x - Math.sin(p.a) * t * s, z = p.z + Math.cos(p.a) * t * s; if (!bad(x, z)) return t * s; } return null; }, a = leg(1), b = leg(-1); if (a !== null && b !== null && a - b < 30) return { p, a, b }; }
  return null;
}
export class World {
  constructor(scene, D, G, opt) {
    Object.assign(this, { scene, D, G, opt }); this.city = D.city; const [x0, z0, x1, z1] = this.city.bounds; this.x0 = x0; this.z0 = z0; this.TS = this.city.tile;
    M.U.uBounds.value.set(x0, z0, x1, z1);
    this.mat = { fac: M.facadeMaterial(), road: M.roadMaterial(), deck: M.deckMaterial(), walk: M.sidewalkMaterial(), zebra: M.zebraMaterial(), prop: M.propMaterial({ roughness: .6, metalness: .2, name: 'prop' }), conc: M.propMaterial({ roughness: .9, metalness: 0, name: 'conc' }) };
    this.veg = vegetation(); this.lampG = lampGeometry(); this.sigG = signalGeometry();
    this.has = new Set(this.city.tiles.map(t => t[0] + '_' + t[1])); this.tiles = new Map(); this.loading = new Set(); this.ready = []; this.data = new Map();
    this.edgesBy = new Map(); for (const e of G.e) { const p = G.at(e.id, e.L / 2), k = this.key(p.x, p.z); (this.edgesBy.get(k) || this.edgesBy.set(k, []).get(k)).push(e); }
    this.crossBy = new Map(); const c = D.land.cross; for (const q of c) { const k = this.key(q[0] / 10, q[1] / 10); (this.crossBy.get(k) || this.crossBy.set(k, []).get(k)).push(q); }
    this.skyBy = new Map(); for (const b of D.sky) { const r = ringOf(b[4][0])[0], k = this.key(r[0], r[1]); (this.skyBy.get(k) || this.skyBy.set(k, []).get(k)).push(b); }
    this.base();
  }
  key(x, z) { return Math.floor((x - this.x0) / this.TS) + '_' + Math.floor((z - this.z0) / this.TS); }
  base() {
    const s = this.scene, add = (m, ro) => { m.renderOrder = ro; s.add(m); return m; };
    const gp = new THREE.PlaneGeometry(90000, 90000, 60, 60).rotateX(-Math.PI / 2); this.ground = add(new THREE.Mesh(gp, M.groundMaterial()), -10); this.ground.receiveShadow = true; this.ground.frustumCulled = false;
    // land-use and water polygons
    const K = { sand: [0xcdb68c, 2], scrub: [0x7c7a4a, 1], grass: [0x50722f, 1], fairway: [0x5f8a36, 1], paving: [0xb3a690, 3], parking: [0x4b4a48, 5], track: [0xa5532f, 2], pitch: [0x3f7a34, 4], apron: [0x8f8c84, 5], taxiway: [0x4a4a4a, 5], runway: [0x37383a, 5], water: [0x000000, 0], pool: [0xffffff, 0] };
    const mk = () => ({ p: [], c: [], k: [], x: [] }), L = mk(), W = mk(), col = new THREE.Color();
    for (const [kind, rs] of this.D.land.polys) {
      const o = kind === 'water' || kind === 'pool' ? W : L, r = rs.map(ringOf), b = o.p.length / 3, [hx, pt] = K[kind]; col.set(hx);
      const f = triangulate(r); if (!f.length) continue;
      for (const p of r.flat()) { o.p.push(p[0], 0, p[1]); o.c.push(col.r, col.g, col.b); o.k.push(pt); } for (const q of f) o.x.push(b + q);
    }
    { // runway paint
      const q = (x, z, a, l, w) => { const b = L.p.length / 3, c = Math.cos(a), s = Math.sin(a); for (const [u, v] of [[-l, -w], [l, -w], [l, w], [-l, w]]) { L.p.push(x + c * u - s * v, 0, z + s * u + c * v); L.c.push(.62, .62, .6); L.k.push(0); } L.x.push(b, b + 2, b + 1, b, b + 3, b + 2); };
      for (const [x0, z0, x1, z1] of this.D.land.runways) { const n = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0), c = Math.cos(a), s = Math.sin(a), at = (d, o, l, w) => q(x0 + c * d - s * o, z0 + s * d + c * o, a, l, w);
        for (let d = 120; d < n - 120; d += 50) at(d, 0, 15, .45); for (const e of [-28, 28]) at(n / 2, e, n / 2, .45); for (const d of [30, n - 30]) for (let o = -24; o <= 24; o += 3.7) if (Math.abs(o) > 2) at(d, o, 15, .9); for (const d of [400, n - 400]) for (const o of [-9, 9]) at(d, o, 25, 3); }
    }
    for (const [o, m, ro] of [[L, M.landMaterial(), -9], [W, M.waterMaterial(), -8]]) {
      const g = new THREE.BufferGeometry(), nn = new Float32Array(o.p.length); for (let i = 1; i < nn.length; i += 3) nn[i] = 1;
      g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(o.k, 1)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(o.x), 1));
      const q = add(new THREE.Mesh(g, m), ro); q.receiveShadow = true; q.frustumCulled = false;
    }
    // the skyline is always loaded, in 3 km blocks so off-screen towers are culled
    const bl = new Map(); for (const b of this.D.sky) { const r = ringOf(b[4][0])[0], k = Math.floor(r[0] / 3000) + '_' + Math.floor(r[1] / 3000); if (!bl.has(k)) bl.set(k, new Facades()); bl.get(k).building(b); }
    for (const f of bl.values()) { const m = new THREE.Mesh(f.geometry(), this.mat.fac); m.castShadow = m.receiveShadow = true; s.add(m); }
    this.landmarks = buildLandmarks(this.city, this.mat.fac); s.add(this.landmarks, buildWafi(this.city, this.veg, this.G), buildAirport(this.D.land.gates), buildGarhoud(this.G)); this.parking = buildParking(this.G); s.add(this.parking.g); this.kerbs = new Kerbs(s, this.G); this.kerbs.skip.push(this.parking.blocks, (x, z) => Math.hypot(x - 5953.2, z + 7549) < 12.7);
    this.metro();
    const gates = this.D.land.gates, pl = new THREE.InstancedMesh(airlinerGeometry(), this.mat.prop, gates.length), M4 = new THREE.Matrix4(); gates.forEach((g, i) => pl.setMatrixAt(i, M4.makeRotationY(-g[2]).setPosition(g[0], 0, g[1]))); pl.castShadow = pl.receiveShadow = true; pl.computeBoundingSphere(); s.add(pl);
  }
  metro() {
    const parts = [], con = 0xc2bdb2; this.lines = [];
    const sweep = (P, prof, hex) => { // profile [[side,up]...] closed, along P[[x,y,z]]
      const pos = [], F = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return prof.map(([s, u]) => [p[0] - dz / l * s, p[1] + u, p[2] + dx / l * s]); });
      for (let i = 1; i < F.length; i++) for (let j = 0; j < prof.length; j++) { const k = (j + 1) % prof.length, a = F[i - 1][j], b = F[i][j], c = F[i][k], d = F[i - 1][k]; pos.push(...a, ...b, ...c, ...a, ...c, ...d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return paint(g, hex);
    };
    for (const r of this.D.land.rail) {
      if (r.k === 'tram') continue; const y = r.k === 'monorail' ? 8 : r.l >= 3 ? 10.5 : 4 + r.l * 2.6, P = [], S = [0];
      for (let i = 0; i < r.p.length; i += 2) { const q = [r.p[i] / 10, y, r.p[i + 1] / 10]; if (P.length) S.push(S.at(-1) + Math.hypot(q[0] - P.at(-1)[0], q[2] - P.at(-1)[2])); P.push(q); }
      const L = S.at(-1); if (L < 60) continue;
      { // climb over ramps and flyovers: resample, lift to clear the highest road underneath, then ease the grades
        const n = Math.ceil(L / 15), q = []; for (let i = 0; i <= n; i++) q.push(this.along({ P, S, L }, L * i / n)); const G = this.G, h = q.map(p => { let t = y; for (let r = 3; r < 14; r += .5) if (G.onRoad(p.x, p.z, 2.5, -1, 99, r)) t = Math.max(t, r + .5 + 7.4); else break; return t; });
        if (h.some(v => v > y + .01)) { const st = L / n * .035; for (let i = 1; i <= n; i++) h[i] = Math.max(h[i], h[i - 1] - st); for (let i = n - 1; i >= 0; i--) h[i] = Math.max(h[i], h[i + 1] - st); P.length = S.length = 0; q.forEach((p, i) => { P.push([p.x, h[i], p.z]); S.push(L * i / n); }); }
      }
      const mono = r.k === 'monorail';
      parts.push(sweep(P, mono ? [[-.5, -1.4], [.5, -1.4], [.5, 0], [-.5, 0]] : [[-1.4, -2.2], [1.4, -2.2], [2.7, -.6], [2.75, .75], [2.45, .75], [2.4, 0], [-2.4, 0], [-2.45, .75], [-2.75, .75], [-2.7, -.6]], mono ? 0xd0cdc6 : con));
      const line = { P, S, L, mono }; this.lines.push(line);
      for (let d = 15; d < L; d += mono ? 28 : 34) { const w = pier(this.G, u => u > 2 && u < L - 2 ? this.along(line, u) : null, d, this.along(line, d).y, mono ? .9 : 1.35), p = w && w.a === undefined ? w.p : null, y = w ? w.p.y : 0;
        if (w && !p) { const { a, b, p: q } = w, l = a - b + 2.6, o = (a + b) / 2, yb = y - (mono ? 1.4 : 2.2) - .75; parts.push(paint(new THREE.BoxGeometry(2, 1.5, l).rotateY(-q.a).translate(q.x - Math.sin(q.a) * o, yb, q.z + Math.cos(q.a) * o), con)); for (const t of [a, b]) parts.push(paint(new THREE.CylinderGeometry(.85, .95, yb, 12).translate(q.x - Math.sin(q.a) * t, yb / 2, q.z + Math.cos(q.a) * t), con)); }
        if (!p) continue; parts.push(paint(new THREE.CylinderGeometry(mono ? .6 : .95, mono ? .7 : 1.05, y - 1.5, 10).translate(p.x, (y - 1.5) / 2, p.z), con)); if (!mono) parts.push(paint(new THREE.CylinderGeometry(2.4, .95, 1.6, 10).translate(p.x, y - 2.4, p.z), con)); }
    }
    const gold = 0xb89a5a;
    for (const st of this.D.land.stations) { // golden shell stations
      const q = [], shell = new THREE.SphereGeometry(1, 44, 14, 0, 6.2832, 0, Math.PI / 2).scale(62, 11.5, 14).translate(0, 9.5, 0);
      q.push(paint(shell, gold), paint(new THREE.SphereGeometry(1, 44, 8, 0, 6.2832, Math.PI / 2, Math.PI / 2).scale(60, 4, 13.4).translate(0, 9.5, 0), 0x8f8a80), boxAt(112, 1.8, 27, 0, 9.6, 0, 0x1a2329, 0xffc878));
      for (let x = -52; x <= 52; x += 8) { const w = Math.sqrt(Math.max(0, 1 - (x / 62) ** 2)); let pr = null; for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI, c = [x, 9.5 + Math.sin(a) * 11.7 * w, Math.cos(a) * 14.2 * w]; if (pr) q.push(strut(pr, c, .22, 0x8d7440, null, 4)); pr = c; } }
      { const ca = Math.cos(st.a), sa = Math.sin(st.a), clear = (u, v, r) => !this.G.onRoad(st.x + ca * u - sa * v, st.z + sa * u + ca * v, r); for (let u = -21; u <= 21; u += 6) if ([-3, 3].every(e => [-4.5, 0, 4.5].every(v => clear(u + e, v, 1)))) q.push(boxAt(6.02, 7, 9, u, 3.5, 0, 0xbab3a4)); for (let u = -48; u <= 48; u += 12) for (const v of [-6, 6]) for (const o of [0, 2, -2, 4, -4]) if (clear(u + o, v, 1.2)) { q.push(paint(new THREE.CylinderGeometry(.7, .8, 8.8, 12).translate(u + o, 4.4, v), 0xbab3a4)); break; } } for (const g of q) parts.push(g.rotateY(-st.a).translate(st.x, 0, st.z));
    }
    const m = new THREE.Mesh(merge(parts), M.propMaterial({ roughness: .62, metalness: .15, side: THREE.DoubleSide, name: 'metro' })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.scene.add(m);
    this.lines = this.lines.filter(l => l.L > 700); this.trains = [];
    for (const l of this.lines) for (let d = 200; d < l.L; d += l.mono ? 2600 : 1900) this.trains.push({ l, d, n: l.mono ? 3 : 5, v: l.mono ? 11 : 19 });
    this.trainM = new THREE.InstancedMesh(trainCarGeometry(), this.mat.prop, this.trains.reduce((s, t) => s + t.n, 0)); this.trainM.castShadow = true; this.trainM.frustumCulled = false; this.scene.add(this.trainM);
  }
  along(l, d) { let i = 1; while (i < l.S.length - 1 && l.S[i] < d) i++; const a = l.P[i - 1], b = l.P[i], f = (d - l.S[i - 1]) / (l.S[i] - l.S[i - 1] || 1); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, a: Math.atan2(b[2] - a[2], b[0] - a[0]) }; }
  tickTrains(dt) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(); let k = 0;
    for (const t of this.trains) { t.d = (t.d + t.v * dt) % (t.l.L - 100); for (let i = 0; i < t.n; i++) { const p = this.along(t.l, t.d + i * 17.7); this.trainM.setMatrixAt(k++, m.compose(v.set(p.x, p.y + .1, p.z), q.setFromAxisAngle(Y, -p.a), one)); } }
    this.trainM.instanceMatrix.needsUpdate = true;
  }

  // ---- streaming ----
  update(x, z, R, budget = 1) {
    const T = this.TS, ci = (x - this.x0) / T, cj = (z - this.z0) / T, want = [];
    for (let i = Math.floor(ci - R / T); i <= ci + R / T; i++) for (let j = Math.floor(cj - R / T); j <= cj + R / T; j++) {
      const k = i + '_' + j, d = Math.hypot(Math.max(0, Math.abs(i + .5 - ci) - .5), Math.max(0, Math.abs(j + .5 - cj) - .5)) * T; if (d < R && (this.has.has(k) || this.edgesBy.has(k))) want.push([d, k]);
    }
    want.sort((a, b) => a[0] - b[0]); const keep = new Set(want.map(w => w[1]));
    for (const [k, t] of this.tiles) { if (!keep.has(k)) { const [i, j] = k.split('_').map(Number); if (Math.hypot(i + .5 - ci, j + .5 - cj) * T > R + T * 1.3) { this.drop(t); this.tiles.delete(k); } } }
    for (const [, k] of want) { if (this.tiles.has(k) || this.loading.has(k) || this.loading.size > 5) continue; this.fetchTile(k); }
    for (let b = 0; b < budget && this.ready.length; b++) { const [k, d] = this.ready.shift(); this.loading.delete(k); if (keep.has(k)) { this.tiles.set(k, this.build(k, d)); this.changed = true; } }
    // detail (trees, lamps) only close to the viewer
    for (const [k, t] of this.tiles) { const [i, j] = k.split('_').map(Number), d = Math.hypot(Math.max(0, Math.abs(i + .5 - ci) - .5), Math.max(0, Math.abs(j + .5 - cj) - .5)) * T; t.det.visible = d < (this.hideDetail ? 0 : this.opt.detail); }
    this.pending = want.filter(w => !this.tiles.has(w[1])).length; return this.pending;
  }
  async fetchTile(k) {
    this.loading.add(k); let d = this.data.get(k);
    if (!d) { d = { b: [], t: [] }; if (this.has.has(k)) try { d = (await this.block(k))[k]; } catch { setTimeout(() => this.loading.delete(k), 4000); return; } this.data.set(k, d); if (this.data.size > 70) this.data.delete(this.data.keys().next().value); }
    this.ready.push([k, d]);
  }
  // tiles are stored in 4 x 4 blocks
  block(k) {
    const n = k.split('_').map(v => v >> 2).join('_'); this.blocks ??= new Map(); let p = this.blocks.get(n);
    if (!p) { p = fetch(`data/blocks/${n}.json`).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }); p.catch(() => this.blocks.delete(n)); this.blocks.set(n, p); if (this.blocks.size > 9) this.blocks.delete(this.blocks.keys().next().value); }
    return p;
  }
  drop(t) { this.scene.remove(t.g); t.g.traverse(o => { if (o.geometry && !o.isInstancedMesh) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); }

  build(k, d) {
    const g = new THREE.Group(), det = new THREE.Group(); g.add(det); const [ti, tj] = k.split('_').map(Number), T = this.TS, ox = this.x0 + ti * T, oz = this.z0 + tj * T, G = this.G;
    // occupancy grid (2.5 m) keeps trees and lamps off roads and out of buildings
    const C = 2, B = 24, N = (T + 2 * B) / C, occ = new Uint8Array(N * N), gx = ox - B, gz = oz - B, mark = (x, z, v = 1) => { const i = (x - gx) / C | 0, j = (z - gz) / C | 0; if (x >= gx && z >= gz && i < N && j < N) occ[j * N + i] |= v; };
    const inside = (x, z) => x >= ox && z >= oz && x < ox + T && z < oz + T, free = (x, z) => inside(x, z) && !occ[((z - gz) / C | 0) * N + ((x - gx) / C | 0)];
    // a tree needs a clear verge: no carriageway within 2 m, and never a strip with traffic on both sides (medians, islands)
    const plant = (x, z) => {
      if (!free(x, z) || this.parking.blocks(x, z)) return false; const i = (x - gx) / C | 0, j = (z - gz) / C | 0, road = (a, b) => a >= 0 && b >= 0 && a < N && b < N && occ[b * N + a] & 2;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (road(i + a, j + b)) return false;
      for (const [dx, dz] of [[1, 0], [0, 1], [.7, .7], [.7, -.7], [.92, .38], [.38, .92], [.92, -.38], [.38, -.92]]) { let p = 0, q = 0; for (let r = 2; r <= 11 && !(p && q); r++) { p ||= road(Math.round(i + dx * r), Math.round(j + dz * r)); q ||= road(Math.round(i - dx * r), Math.round(j - dz * r)); } if (p && q) return false; }
      return true;
    };
    const fill = r => { let a = 1e9, b = -1e9; for (const p of r) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); } for (let j = Math.max(0, (a - gz) / C - 1 | 0); j <= Math.min(N - 1, (b - gz) / C + 1); j++) { const z = gz + (j + .5) * C, xs = []; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; if (p[1] > z !== q[1] > z) xs.push(p[0] + (z - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); } xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = xs[i] - C; x <= xs[i + 1] + C; x += C) mark(x, z); } };
    // buildings
    const F = new Facades(); for (const b of d.b) { F.building(b); fill(ringOf(b[4][0])); } for (const b of this.skyBy.get(k) || []) fill(ringOf(b[4][0]));
    if (F.k) { const m = new THREE.Mesh(F.geometry(), this.mat.fac); m.castShadow = m.receiveShadow = true; g.add(m); }
    // every carriageway that touches this tile, including those that belong to a neighbour
    const near = new Set(); for (let i = Math.floor((ox - 60) / 120); i <= (ox + T + 60) / 120; i++) for (let j = Math.floor((oz - 60) / 120); j <= (oz + T + 60) / 120; j++) for (const id of G.cell.get(i + '_' + j) || []) near.add(id);
    for (const id of near) { const e = G.e[id]; for (let i = 0; i < e.p.length - 2; i += 2) { const x = e.p[i], z = e.p[i + 1], dx = e.p[i + 2] - x, dz = e.p[i + 3] - z, l = Math.hypot(dx, dz) || 1, m = Math.ceil(l / 1.6), h = e.w / 2 - .2, c = Math.max(2, Math.ceil(h * 2 / 1.6)); for (let q = 0; q <= m; q++) for (let k = 0; k <= c; k++) { const w = -h + 2 * h * k / c; mark(x + dx * q / m - dz / l * w, z + dz * q / m + dx / l * w, 2); } } }
    // roads, minor first so major markings stay on top
    const E = (this.edgesBy.get(k) || []).slice().sort((a, b) => (b.k + b.link * .5) - (a.k + a.link * .5)), walk = new Ribbon(), flat = new Ribbon(), deck = new Ribbon(), conc = [], H = G.nh, seen = new Set();
    const top = n => { let m = 9; for (const id of this.inc(n)) m = Math.min(m, G.e[id].k); return m; };
    const flag = (e, n, d) => { if (G.signals.by.has(d)) return 2; if (G.signals.nodes.has(n)) return 1; if (G.deg[n] < 3 || e.k < 2) return 0; const m = top(n); let c = 0; for (const id of this.inc(n)) if (G.e[id].k === m) c++; return e.k > m || c > 2 ? 1 : 0; };
    for (const e of E) {
      const y0 = H[e.a], y1 = H[e.b], up = y0 > .35 || y1 > .35, fl = flag(e, e.a, e.one ? -1 : e.id * 2 + 1) + 4 * flag(e, e.b, e.id * 2);
      if (!up) { if (e.k < 7 && !(e.link && e.k > 1)) walk.strip(e, e.w / 2 + (e.k < 2 ? 6 : e.k < 5 ? 2.6 : 1.7), 0, 0, fl); }
      for (const n of [e.a, e.b]) { const id = n + (H[n] > .35 ? 'u' : ''); if (G.deg[n] < 2 || seen.has(id)) continue; seen.add(id); let r = 0; for (const i of this.inc(n)) r = Math.max(r, G.e[i].k > 6 && G.deg[n] > 2 ? 0 : G.e[i].w / 2); if (H[n] > .35) deck.disc(G.nx[n], H[n] - .02, G.nz[n], r * .98, r, e.k); else { if (e.k < 7 && e.k > 1) walk.disc(G.nx[n], 0, G.nz[n], r + 1.6, r, e.k); flat.disc(G.nx[n], 0, G.nz[n], r, r, e.k); } }
      if (!up) { flat.strip(e, e.w / 2, 0, 0, fl); continue; }
      deck.strip(e, e.w / 2, y0 + .01 * (8 - e.k) * .5, y1 + .01 * (8 - e.k) * .5, fl);
      // parapets, deck edge, piers
      const n = e.p.length / 2;
      for (const sd of [-1, 1]) for (let i = 1; i < n; i++) {
        const sa = e.s[i - 1], sb = e.s[i], len = sb - sa; if (len < .3) continue; const m = Math.max(1, Math.ceil(len / 12));
        for (let q = 0; q < m; q++) {
          const a = sa + len * q / m, b = sa + len * (q + 1) / m; if ((G.deg[e.a] > 2 && a < 34) || (G.deg[e.b] > 2 && e.L - b < 34)) continue;
          const f = s => (s - sa) / len, X = s => e.p[i * 2 - 2] + (e.p[i * 2] - e.p[i * 2 - 2]) * f(s), Z = s => e.p[i * 2 - 1] + (e.p[i * 2 + 1] - e.p[i * 2 - 1]) * f(s), ya = y0 + (y1 - y0) * a / e.L, yb = y0 + (y1 - y0) * b / e.L; if (Math.max(ya, yb) < .5) continue;
          { const x0 = (X(a) + X(b)) / 2, z0 = (Z(a) + Z(b)) / 2, hd = Math.hypot(e.p[i * 2] - e.p[i * 2 - 2], e.p[i * 2 + 1] - e.p[i * 2 - 1]) || 1, o = sd * (e.w / 2 + .12), y = (ya + yb) / 2, wx = x0 - (e.p[i * 2 + 1] - e.p[i * 2 - 1]) / hd * o, wz = z0 + (e.p[i * 2] - e.p[i * 2 - 2]) / hd * o; if (G.near(wx, wz, 6).some(c => c.e !== e.id && c.d < G.e[c.e].w / 2 + .3 && Math.abs(G.at(c.e, c.t).y - y) < 2.6)) continue; } // never a wall inside another carriageway
          const dx = (e.p[i * 2] - e.p[i * 2 - 2]) / len, dz = (e.p[i * 2 + 1] - e.p[i * 2 - 1]) / len, w = sd * (e.w / 2 + .12), low = Math.min(ya, yb) < 4.2, bot = low ? Math.min(ya, yb) : 1.3, h = .85 + bot, L = b - a + .1;
          const bx = new THREE.BoxGeometry(L, h, .28); bx.rotateZ(Math.atan2(yb - ya, b - a)); bx.rotateY(-Math.atan2(dz, dx)); bx.translate((X(a) + X(b)) / 2 - dz * w, (ya + yb) / 2 + .85 - h / 2, (Z(a) + Z(b)) / 2 + dx * w); conc.push(paint(bx, 0xc7c1b4));
        }
      }
      for (let s = 12; s < e.L - 5; s += 32) { const p0 = G.at(e.id, s); if (p0.y <= 4.2) continue; const l = Math.min(e.w * .7, 9), wide = p => [-.5, -.25, 0, .25, .5].every(f => !G.onRoad(p.x - Math.sin(p.a) * l * f, p.z + Math.cos(p.a) * l * f, 1, e.id, p.y - 2.6)); let p = null; for (const o of [0, 3, -3, 6, -6, 9, -9, 12, -12]) { const u = s + o; if (u < 2 || u > e.L - 2) continue; const q = G.at(e.id, u); if (q.y > 3.6 && wide(q)) { p = q; break; } }
        if (p) { conc.push(paint(new THREE.BoxGeometry(1.3, p.y - 1.2, l).rotateY(-p.a).translate(p.x, (p.y - 1.2) / 2, p.z), 0xb9b3a6)); continue; }
        const w = pier(G, u => u > 2 && u < e.L - 2 ? G.at(e.id, u) : null, s, p0.y, 1.1, 14, e.id); if (!w) continue; const q = w.p, yb = q.y - 1.95; if (yb < 2.5) continue;
        if (w.a === undefined) conc.push(paint(new THREE.CylinderGeometry(.8, .9, q.y - 1.2, 12).translate(q.x, (q.y - 1.2) / 2, q.z), 0xb9b3a6)); else { const o = (w.a + w.b) / 2; conc.push(paint(new THREE.BoxGeometry(1.7, 1.3, w.a - w.b + 2.2).rotateY(-q.a).translate(q.x - Math.sin(q.a) * o, yb, q.z + Math.cos(q.a) * o), 0xb9b3a6)); for (const t of [w.a, w.b]) conc.push(paint(new THREE.CylinderGeometry(.75, .85, yb, 12).translate(q.x - Math.sin(q.a) * t, yb / 2, q.z + Math.cos(q.a) * t), 0xb9b3a6)); } }
      if (Math.max(y0, y1) > 4.2) for (let i = 1; i < n; i++) { const a = G.at(e.id, e.s[i - 1] + .01), b = G.at(e.id, e.s[i] - .01), l = e.s[i] - e.s[i - 1]; if (l < .5) continue; const c = new THREE.BoxGeometry(l + .2, 1.1, e.w * .8).rotateZ(Math.atan2(b.y - a.y, l)).rotateY(-b.a).translate((a.x + b.x) / 2, (a.y + b.y) / 2 - .75, (a.z + b.z) / 2); conc.push(paint(c, 0xa9a398)); }
    }
    for (const [r, m, ro] of [[walk, this.mat.walk, -7], [flat, this.mat.road, -6], [deck, this.mat.deck, 0]]) { const o = r.mesh(m, ro); if (o) { if (r === deck) o.castShadow = true; g.add(o); } }
    if (conc.length) { const m = new THREE.Mesh(merge(conc), this.mat.conc); m.castShadow = m.receiveShadow = true; g.add(m); }
    // zebra crossings
    const cr = this.crossBy.get(k); if (cr) {
      const p = [], u = [], x = [], nn = []; cr.forEach((c, i) => { const [cx, cz, a, w] = [c[0] / 10, c[1] / 10, c[2] / 100, c[3] / 20 - .4], ca = Math.cos(a), sa = Math.sin(a); for (const [s, t] of [[-1.7, -w], [1.7, -w], [1.7, w], [-1.7, w]]) { p.push(cx + ca * s - sa * t, 0, cz + sa * s + ca * t); u.push(t / 1.1, s); nn.push(0, 1, 0); } const b = i * 4; x.push(b, b + 2, b + 1, b, b + 3, b + 2); });
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); q.setAttribute('aUv', new THREE.Float32BufferAttribute(u, 2)); q.setIndex(x); const m = new THREE.Mesh(q, this.mat.zebra); m.receiveShadow = true; m.renderOrder = -5; g.add(m);
    }
    // planting and lighting
    const palms = [], trees = [], lamps = [], sig = []; let h = ti * 31 + tj * 17;
    for (let i = 0; i < d.t.length; i += 2) { const x = d.t[i] / 10, z = d.t[i + 1] / 10; if (plant(x, z)) (hash(++h) < .6 ? palms : trees).push([x, z, 0, hash(h + .3) * 6.28, .8 + hash(h + .7) * .4]); }
    for (const e of E) {
      if (e.k > 6 || e.tun || (e.link && e.k > 1)) continue; const up = H[e.a] > .35 || H[e.b] > .35;
      const put = (l, s, o, a, f, sc = 1) => { const p = G.at(e.id, s), x = p.x - Math.sin(p.a) * o, z = p.z + Math.cos(p.a) * o; if (l === lamps ? !up && (!free(x, z) || this.parking.blocks(x, z)) : up || !plant(x, z)) return; l.push([x, z, p.y, a === null ? hash(++h) * 6.28 : -p.a + a, sc]); };
      if (e.k < 6 || e.id % 2) for (let s = 17; s < e.L; s += 35) { put(lamps, s, e.w / 2 + 1.5, 0); if (!e.one && e.k < 5) put(lamps, s, -e.w / 2 - 1.5, Math.PI); }
      if (e.k < 5 && !up) for (let s = 6; s < e.L; s += e.k < 2 ? 15 : 11) for (const sd of e.one ? [1] : [1, -1]) { const r = hash(++h); if (r < .72) put(r < .5 ? palms : trees, s + r * 2, sd * (e.w / 2 + (e.k < 2 ? 6 : 4.6)), null, 0, .8 + hash(h + .5) * .35); }
      if (e.k >= 5 && !up) for (let s = 9; s < e.L; s += 16) { const r = hash(++h); if (r < .4) put(r < .2 ? palms : trees, s, (r * 10 & 1 ? 1 : -1) * (e.w / 2 + 4.2), null, 0, .6 + r); }
      if (e.k < 6) for (const [d, s, sd] of [[e.id * 2, Math.max(1, e.L - 8), 1], [e.id * 2 + 1, Math.min(e.L - 1, 8), -1]]) if (G.signals.by.has(d)) { const p = G.at(e.id, s); for (let q = .9; q < 3.4; q += .4) { const o = sd * (e.w / 2 + q), sx = p.x - Math.sin(p.a) * o, sz = p.z + Math.cos(p.a) * o; if (G.onRoad(sx, sz, .25, e.id, p.y + 2, p.y - 2)) continue; sig.push([sx, sz, p.y, -p.a + (sd < 0 ? Math.PI : 0), 1, d]); break; } }
    }
    const inst = (l, geo, mat, shadow = true) => { if (!l.length) return; const m = new THREE.InstancedMesh(geo, mat, l.length), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3(); l.forEach((p, i) => m.setMatrixAt(i, M4.compose(v.set(p[0], p[2], p[1]), q.setFromAxisAngle(Y, p[3]), s.setScalar(p[4])))); m.computeBoundingSphere(); m.castShadow = shadow; m.receiveShadow = true; det.add(m); };
    // split into quarters so culling works at street level
    const quarter = l => { const o = Array.from({ length: 9 }, () => []); for (const p of l) o[Math.min(2, Math.max(0, (p[0] - ox) / T * 3 | 0)) + 3 * Math.min(2, Math.max(0, (p[1] - oz) / T * 3 | 0))].push(p); return o; };
    for (const q of quarter(palms)) for (const [ge, m] of this.veg.palm) inst(q, ge, m);
    for (const q of quarter(trees)) for (const [ge, m] of this.veg.tree) inst(q, ge, m);
    for (const q of quarter(lamps)) inst(q, this.lampG, this.mat.prop, false); inst(sig, this.sigG, this.mat.prop);
    this.scene.add(g); return { g, det, sig };
  }
  inc(n) { if (!this._inc) { this._inc = Array.from({ length: this.G.n }, () => []); for (const e of this.G.e) { this._inc[e.a].push(e.id); this._inc[e.b].push(e.id); } } return this._inc[n]; }
}
