// Working traffic lights. Mapped signals are grouped into junctions; every approach to a junction
// gets a stop line, a pole with an overhead arm, and a phase shared with the opposite direction.
import * as THREE from 'three';
import { merge, paint } from './geom.js';
const GREEN = 17, AMBER = 3, CLEAR = 2, CYCLE = 2 * (GREEN + AMBER + CLEAR);

export class Signals {
  constructor(G) {
    this.G = G; this.t = 0; this.by = new Map(); this.nodes = new Set(); const S = [...G.sig], cl = [], used = new Set(), far = (a, b) => Math.hypot(G.nx[a] - G.nx[b], G.nz[a] - G.nz[b]);
    const cell = new Map(), key = (x, z) => Math.floor(x / 60) + '_' + Math.floor(z / 60), put = (m, k, v) => (m.get(k) || m.set(k, []).get(k)).push(v); for (const n of S) put(cell, key(G.nx[n], G.nz[n]), n);
    const around = (m, n) => { const o = [], a = Math.floor(G.nx[n] / 60), b = Math.floor(G.nz[n] / 60); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) o.push(...(m.get((a + i) + '_' + (b + j)) || [])); return o; };
    for (const s of S) { if (used.has(s)) continue; const c = [s]; used.add(s); for (let i = 0; i < c.length && c.length < 14; i++) for (const n of around(cell, c[i])) if (!used.has(n) && far(n, c[i]) < 48) { used.add(n); c.push(n); } cl.push(c); }
    const inc = Array.from({ length: G.n }, () => []); for (const e of G.e) { if (e.tun) continue; inc[e.b].push(e.id * 2); if (!e.one) inc[e.a].push(e.id * 2 + 1); }
    const grid = new Map(); for (let n = 0; n < G.n; n++) if (G.deg[n] > 2) put(grid, key(G.nx[n], G.nz[n]), n);
    cl.forEach((c, q) => {
      // signals are mapped beside the road, so carriageways that cross within a few metres belong to the junction too
      const N = new Set(c); for (const s of c) for (const n of around(grid, s)) { if (N.has(n) || far(n, s) > 30 || Math.abs(G.nh[n] - G.nh[s]) > .5) continue; const h = inc[n].filter(d => { const e = G.e[d >> 1]; return e.k > 1 && e.k < 7; }).map(d => G.dir(d, true)); if (h.length && G.out[n].some(v => { const e = G.e[v >> 1]; return e.k < 7 && h.some(a => Math.abs(Math.sin(G.dir(v, false) - a)) > .6); })) N.add(n); }
      const A = []; for (const n of N) { this.nodes.add(n); for (const d of inc[n]) { const e = G.e[d >> 1], from = d & 1 ? e.b : e.a; if (e.k > 6 || e.k < 2 || e.L < 6 || N.has(from) && e.L < 45) continue; A.push([d, G.dir(d, true), e.k]); } }
      if (!A.length) return; A.sort((a, b) => a[2] - b[2]); const base = A[0][1]; for (const [d, h] of A) this.by.set(d, { g: Math.abs(Math.cos(h - base)) > .72 ? 0 : 1, o: q * 7.3 % CYCLE });
    });
    const lens = paint(new THREE.CylinderGeometry(.125, .125, .05, 14).rotateZ(Math.PI / 2), 0xffffff);
    this.m = new THREE.InstancedMesh(merge([lens]), new THREE.MeshBasicMaterial({ toneMapped: false }), 400); this.m.count = 0; this.m.frustumCulled = false; this.m.setColorAt(0, new THREE.Color()); this.C = [new THREE.Color(.1, 2.2, .75), new THREE.Color(2.6, 1.35, .1), new THREE.Color(2.8, .1, .06)];
  }
  // 0 green, 1 amber, 2 red, null where there is no signal
  state(d) { const s = this.by.get(d); if (!s) return null; const t = (this.t + s.o + (s.g ? CYCLE / 2 : 0)) % CYCLE; return t < GREEN ? 0 : t < GREEN + AMBER ? 1 : 2; }
  // metres along the directed edge at which a front bumper has to stop
  line(d) { const L = this.G.e[d >> 1].L; return Math.max(L - 10.2, L * .45); }
  // must something with its front bumper `f` metres along edge d, going at v, hold here? returns the distance left
  hold(d, f, v) { const s = this.state(d); if (!s) return null; const g = this.line(d) - f; if (g < -1.2 || s === 1 && g < v * v / 7) return null; return Math.max(0, g); }
  tick(dt) { this.t += dt; }
  draw(tiles, x, z) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1); let n = 0;
    for (const t of tiles) for (const p of t.sig || []) { if (Math.abs(p[0] - x) + Math.abs(p[1] - z) > 520) continue; const s = this.state(p[5]); if (s === null) continue; const c = Math.cos(p[3]), w = Math.sin(p[3]); for (const [lz, ly] of [[-4.2, 5.6], [0, 3.6]]) { if (n >= 400) break; const lx = -.185; this.m.setMatrixAt(n, M.compose(v.set(p[0] + c * lx + w * lz, p[2] + ly + (s - 1) * .31, p[1] - w * lx + c * lz), q.setFromAxisAngle(Y, p[3]), one)); this.m.setColorAt(n++, this.C[s]); } }
    this.m.count = n; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true;
  }
}
