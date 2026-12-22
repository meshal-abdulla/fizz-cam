// Simulated traffic around the car, driving the real road graph in lane.
import * as THREE from 'three';
import { vehicle, busGeometry, carMaterial } from './props.js';
const COL = [0xffffff, 0xf4f4f2, 0xe9e9e6, 0x111315, 0x1b1d20, 0x9ea3a7, 0xb9bdc0, 0x5b6064, 0x7a1518, 0x1c3354, 0xc8b894];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class Traffic {
  constructor(scene, G, max) {
    this.G = G; this.max = max; this.a = []; const mat = carMaterial();
    this.kinds = [['sedan', vehicle('sedan'), .36, 4.7], ['suv', vehicle('suv'), .33, 4.9], ['taxi', vehicle('sedan', { paintC: 0xeadfc4, roof: 0xb3131b }), .14, 4.7], ['van', vehicle('van'), .11, 5.3], ['bus', busGeometry(), .06, 11.8]]
      .map(([n, g, p, L]) => { const m = new THREE.InstancedMesh(g, mat, max); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(m); return { n, m, p, L }; });
    this.mat = mat;
  }
  lane(e, d, l) { const lw = (e.w - 1) / e.ln; if (e.one) return -e.w / 2 + .5 + lw * (Math.min(l, e.ln - 1) + .5); const h = Math.max(1, e.ln / 2); return lw * (Math.min(l, h - 1) + .5) * 1; }
  spawn(ego, near) {
    const G = this.G, th = Math.random() * 6.283, r = near ? 25 + Math.random() * 400 : 230 + Math.random() * 210, x = ego.x + Math.cos(th) * r, z = ego.z + Math.sin(th) * r;
    const c = G.near(x, z, 3, e => e.k <= 6 && !e.tun && !e.priv && e.L > 12); if (!c.length || c[0].d > 90) return;
    const q = c[0], e = G.e[q.e]; if (e.k > 4 && Math.random() < .75) return; const back = !e.one && Math.random() < .5; let u = Math.random(), k = 0; while (k < 4 && u > this.kinds[k].p) u -= this.kinds[k++].p;
    if (k === 4 && e.k > 4) k = 0; const n = e.one ? e.ln : Math.max(1, e.ln / 2), l = k === 4 ? n - 1 : Math.floor(Math.random() * n), s = back ? e.L - q.t : q.t;
    const a = { d: q.e * 2 + (back ? 1 : 0), s, l, k, c: new THREE.Color(k === 2 || k === 4 ? 0xffffff : COL[Math.random() * COL.length | 0]), v: e.sp / 3.6 * .7, f: .74 + Math.random() * .24, off: 0, x: 0, z: 0, y: 0, h: null, L: this.kinds[k].L };
    a.off = this.lane(e, a.d, l); this.place(a, 0);
    if (Math.hypot(a.x - ego.x, a.z - ego.z) < 16 || this.a.some(b => Math.abs(b.x - a.x) + Math.abs(b.z - a.z) < 14)) return; this.a.push(a);
  }
  place(a, dt) {
    const e = this.G.e[a.d >> 1], r = a.d & 1, p = this.G.at(e.id, r ? e.L - a.s : a.s), h = p.a + (r ? Math.PI : 0), t = this.lane(e, a.d, a.l);
    a.off += (t - a.off) * (1 - Math.exp(-dt * Math.max(.6, a.v * .12))); a.x = p.x - Math.sin(h) * a.off; a.z = p.z + Math.cos(h) * a.off; a.y = p.y;
    a.h = a.h === null ? h : a.h + wrap(h - a.h) * (1 - Math.exp(-dt * Math.max(2, a.v * .45)));
  }
  tick(dt, ego, R = 470) {
    const G = this.G; for (let i = 0; i < 3 && this.a.length < this.max; i++) this.spawn(ego, !this.full); if (this.a.length >= this.max * .9 || ++this.tries > 160) this.full = true; this.tries ??= 0;
    const ce = Math.cos(ego.a), se = Math.sin(ego.a); let lead = 1e9, lv = 0; const by = new Map(); for (const a of this.a) { let l = by.get(a.d); if (!l) by.set(a.d, l = []); l.push(a); }
    for (const a of this.a) {
      const e = G.e[a.d >> 1]; let gap = 1e9, gv = 0; for (const b of by.get(a.d)) if (b !== a && b.l === a.l && b.s > a.s) { const g = b.s - a.s - (a.L + b.L) / 2; if (g < gap) { gap = g; gv = b.v; } }
      if (a.nx !== undefined && e.L - a.s < 45) for (const b of by.get(a.nx) || []) if (b.l === a.l) { const g = e.L - a.s + b.s - (a.L + b.L) / 2; if (g > 0 && g < gap) { gap = g; gv = b.v; } }
      const dx = ego.x - a.x, dz = ego.z - a.z, ch = Math.cos(a.h), sh = Math.sin(a.h), f = dx * ch + dz * sh, l = -dx * sh + dz * ch;
      if (Math.abs(a.y - ego.y) < 3) { if (f > 0 && f < 45 && Math.abs(l) < 1.9) { const g = f - (a.L + 4.7) / 2; if (g < gap) { gap = g; gv = ego.v * Math.max(0, Math.cos(ego.a - a.h)); } }
        const ef = -dx * ce - dz * se, el = dx * se - dz * ce; if (ef > 0 && ef < 90 && Math.abs(el) < 1.7 && Math.cos(a.h - ego.a) > .3) { const g = ef - (a.L + 4.7) / 2; if (g < lead) { lead = g; lv = a.v; } } }
      let vt = e.sp / 3.6 * a.f * (e.link ? .8 : 1); if (a.turn && e.L - a.s < 30) vt = Math.min(vt, 5 + (e.L - a.s) * .25);
      vt = Math.min(vt, Math.max(0, gv + (gap - 4 - a.v * .7) * .6)); a.v += Math.max(-7 * dt, Math.min(2.2 * dt, vt - a.v)); a.v = Math.max(0, a.v); a.s += a.v * dt;
      if (a.nx === undefined) this.pick(a);
      if (a.s >= e.L) { if (a.nx === null) { a.dead = 1; continue; } const t = a.s - e.L, ox = a.x, oz = a.z; a.d = a.nx; a.s = t; a.nx = undefined; const n = G.e[a.d >> 1], r = a.d & 1, p = G.at(n.id, r ? n.L - t : t), h = p.a + (r ? Math.PI : 0); a.off = Math.max(-14, Math.min(14, -(ox - p.x) * Math.sin(h) + (oz - p.z) * Math.cos(h))); a.l = Math.min(a.l, (n.one ? n.ln : Math.max(1, n.ln / 2)) - 1); }
      this.place(a, dt); if (Math.hypot(a.x - ego.x, a.z - ego.z) > R || Math.hypot(a.x - ego.x, a.z - ego.z) < 2.6) a.dead = 1;
    }
    this.a = this.a.filter(a => !a.dead); this.draw(); return { lead, lv };
  }
  pick(a) {
    const G = this.G, n = G.end(a.d), h = G.dir(a.d, true), o = G.out[n].filter(v => v >> 1 !== a.d >> 1 && !G.e[v >> 1].priv && !G.ban.has((a.d >> 1) + '_' + (v >> 1))); if (!o.length) { a.nx = null; return; }
    let b = null, bw = -1; for (const v of o) { const t = Math.abs(wrap(G.dir(v, false) - h)), e = G.e[v >> 1], w = Math.random() * (t < .4 ? 1 : t < 1.9 ? .35 : .02) * (e.k > 6 ? .1 : 1) * (e.link ? .4 : 1); if (w > bw) { bw = w; b = v; } }
    a.nx = b; a.turn = Math.abs(wrap(G.dir(b, false) - h)) > .5;
  }
  draw() {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), o = new THREE.Vector3(1, 1, 1), c = [0, 0, 0, 0, 0];
    for (const a of this.a) { const m = this.kinds[a.k].m, i = c[a.k]++; m.setMatrixAt(i, M.compose(v.set(a.x, a.y, a.z), q.setFromAxisAngle(Y, -a.h), o)); m.setColorAt(i, a.c); }
    this.kinds.forEach((k, i) => { k.m.count = c[i]; k.m.instanceMatrix.needsUpdate = true; k.m.instanceColor.needsUpdate = true; });
  }
}
