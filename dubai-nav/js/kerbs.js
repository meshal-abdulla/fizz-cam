// Raised pavements around the car: a 16 cm kerb with black and white blocks and a paved top on both
// sides of every street, interrupted wherever another carriageway, a car park bay or the route itself passes.
import * as THREE from 'three';
import { kerbMaterial } from './materials.js';
const H = .16, STEP = 2, CELL = 120, R = 330;

export class Kerbs {
  constructor(scene, G) { this.G = G; this.g = new THREE.Group(); scene.add(this.g); this.mat = kerbMaterial(); this.c = new Map(); this.by = new Map(); this.skip = []; this.path = new Map(); for (const e of G.e) { if (e.tun || G.nh[e.a] > .35 || G.nh[e.b] > .35) continue; const seen = new Set(); for (let s = 0; s <= e.L; s += 60) { const p = G.at(e.id, s), k = Math.floor(p.x / CELL) + '_' + Math.floor(p.z / CELL); if (!seen.has(k)) { seen.add(k); (this.by.get(k) || this.by.set(k, []).get(k)).push(e); } } } }
  // the route's own wheel tracks are kept clear, corner cutting included
  setRoute(r) { this.path.clear(); if (r) for (let i = 0; i < r.X.length; i++) { const k = (r.X[i] >> 3) + '_' + (r.Z[i] >> 3); (this.path.get(k) || this.path.set(k, []).get(k)).push(r.X[i], r.Z[i]); } for (const m of this.c.values()) if (m) this.drop(m); this.c.clear(); }
  drop(m) { this.g.remove(m); m.geometry.dispose(); }
  onPath(x, z) { const a = x >> 3, b = z >> 3; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = this.path.get((a + i) + '_' + (b + j)); if (l) for (let k = 0; k < l.length; k += 2) if (Math.abs(l[k] - x) < 1.55 && Math.abs(l[k + 1] - z) < 1.55 && Math.hypot(l[k] - x, l[k + 1] - z) < 1.55) return true; } return false; }
  clear(x, z, id) { return !this.G.onRoad(x, z, -.12, id, 1.5) && !this.onPath(x, z) && !this.skip.some(f => f(x, z)); }
  update(x, z, on = true) {
    this.g.visible = on; if (!on) return; const a = Math.floor(x / CELL), b = Math.floor(z / CELL), n = Math.ceil(R / CELL), want = [];
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const k = (a + i) + '_' + (b + j), d = Math.hypot((a + i + .5) * CELL - x, (b + j + .5) * CELL - z); if (d < R && !this.c.has(k) && this.by.has(k)) want.push([d, k]); }
    for (const [k, m] of this.c) { const [i, j] = k.split('_').map(Number); if (Math.hypot((i + .5) * CELL - x, (j + .5) * CELL - z) > R + 130) { if (m) this.drop(m); this.c.delete(k); } }
    this.pending = want.length; want.sort((p, q) => p[0] - q[0]); for (const [d, k] of want.slice(0, want.length && want[0][0] < 130 ? 3 : 1)) this.c.set(k, this.build(k));
  }
  build(k) {
    const G = this.G, P = [], N = [], A = [], E = [], X = []; let n = 0; const [ci, cj] = k.split('_').map(Number);
    for (const e of this.by.get(k)) {
      const hw = e.w / 2, dw = e.k < 2 ? 3 : e.k < 5 ? 2.6 : e.k < 7 ? 1.7 : 1.5, W = e.link && e.k > 1 ? 1.3 : dw, top = H + (7 - e.k) * .004 + e.id % 3 * .0012, m = Math.max(1, Math.ceil(e.L / STEP));
      for (const sd of [-1, 1]) {
        let run = []; const flush = () => { if (run.length > 1) strip(run); run = []; };
        const strip = r => { // profile: road level, kerb face, top edge, back edge, ground
          const L = r.length - 1, base = n; r.forEach((q, i) => { const y = i === 0 || i === L ? .03 : top, w = q.w; for (const [o, h, nx, ny] of [[.02, 0, -1, 0], [.03, y, -1, 0], [.03, y, 0, 1], [w, y, 0, 1], [w + .25, 0, .6, .8]]) { P.push(q.x + q.nx * (hw + o), h, q.z + q.nz * (hw + o)); N.push(q.nx * nx, ny, q.nz * nx); A.push(sd * (hw + o), q.s, hw, e.ln); E.push(e.L, e.k, e.one, 0); n++; } });
          for (let i = 0; i < L; i++) for (const j of [0, 2, 3]) { const a = base + i * 5 + j, b = a + 5; sd > 0 ? X.push(a, a + 1, b + 1, a, b + 1, b) : X.push(a, b + 1, a + 1, a, b, b + 1); }
        };
        for (let i = 0; i <= m; i++) {
          const s = e.L * i / m, p = G.at(e.id, s); if (Math.floor(p.x / CELL) !== ci || Math.floor(p.z / CELL) !== cj) { if (run.length) { run.push(this.sample(e, s, sd, hw, W, p) || run.pop()); flush(); } continue; }
          const q = this.sample(e, s, sd, hw, W, p); if (!q) { flush(); continue; } run.push(q);
        }
        flush();
      }
    }
    if (!n) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('aE', new THREE.Float32BufferAttribute(E, 4)); g.setIndex(X);
    const o = new THREE.Mesh(g, this.mat); o.receiveShadow = true; o.name = 'kerbs'; this.g.add(o); return o;
  }
  sample(e, s, sd, hw, W, p) { // how much of the pavement is free here, or null where the kerb has to stop
    const nx = -Math.sin(p.a) * sd, nz = Math.cos(p.a) * sd, at = o => [p.x + nx * (hw + o), p.z + nz * (hw + o)]; if (!this.clear(...at(.1), e.id)) return null;
    let w = .1; while (w < W) { const o = Math.min(W, w + .5); if (!this.clear(...at(o), e.id)) break; w = o; } return w < .55 ? null : { x: p.x, z: p.z, nx, nz, s, w };
  }
}
