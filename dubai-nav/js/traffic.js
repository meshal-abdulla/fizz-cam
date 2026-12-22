// Simulated traffic on the real road graph. Vehicles are solid: a move that would make
// two bodies touch is never taken, so nothing can drive through anything else.
import * as THREE from 'three';
import { vehicle, busGeometry, carMaterial, contactShadows } from './props.js';
const COL = [0xffffff, 0xf4f4f2, 0xe9e9e6, 0x111315, 0x1b1d20, 0x9ea3a7, 0xb9bdc0, 0x5b6064, 0x7a1518, 0x1c3354, 0xc8b894];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const EGO = { L: 5.12, W: 2.2 };

// oriented boxes {x,z,h,L,W,y}, separated by at least m metres?
export function touch(a, b, m = .2) {
  if (Math.abs(a.y - b.y) > 3) return false; const dx = b.x - a.x, dz = b.z - a.z, r = (a.L + b.L + a.W + b.W) / 2 + m; if (dx * dx + dz * dz > r * r) return false;
  const ca = Math.cos(a.h), sa = Math.sin(a.h), cb = Math.cos(b.h), sb = Math.sin(b.h), c = Math.abs(ca * cb + sa * sb), s = Math.abs(ca * sb - sa * cb);
  return Math.abs(dx * ca + dz * sa) < (a.L + b.L * c + b.W * s) / 2 + m && Math.abs(-dx * sa + dz * ca) < (a.W + b.W * c + b.L * s) / 2 + m
    && Math.abs(dx * cb + dz * sb) < (b.L + a.L * c + a.W * s) / 2 + m && Math.abs(-dx * sb + dz * cb) < (b.W + a.W * c + a.L * s) / 2 + m;
}

export class Traffic {
  constructor(scene, G, max) {
    this.G = G; this.max = max; this.a = []; this.id = 0; this.tries = 0; const mat = carMaterial();
    this.kinds = [['sedan', vehicle('sedan'), .36, 4.75, 1.98], ['suv', vehicle('suv'), .33, 4.95, 2.08], ['taxi', vehicle('sedan', { paintC: 0xeadfc4, roof: 0xb3131b }), .15, 4.75, 1.98], ['van', vehicle('van'), .11, 5.35, 2.1], ['bus', busGeometry(), .05, 11.95, 2.56]]
      .map(([n, g, p, L, W]) => { const m = new THREE.InstancedMesh(g, mat, max); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color(1, 1, 1)); scene.add(m); return { n, m, p, L, W }; });
    this.shade = contactShadows(max); scene.add(this.shade); this.ego = { x: 0, z: 0, y: 0, h: 0, v: 0, ...EGO };
  }
  setEgo(e) { Object.assign(this.ego, { x: e.x, z: e.z, y: e.y, h: e.a, v: e.v }); return this.ego; }
  // make room when the car is placed somewhere new
  clear(e) { const o = this.setEgo(e); this.a = this.a.filter(a => !touch(a, o, 2)); }
  hits(x, z, h, y) { const o = { x, z, h, y, ...EGO }, c = this.ego; return this.a.some(a => touch(a, o) && !(touch(a, c) && Math.hypot(a.x - x, a.z - z) >= Math.hypot(a.x - c.x, a.z - c.z))); }
  lane(e, l) { const lw = (e.w - 1) / e.ln; if (e.one) return -e.w / 2 + .5 + lw * (Math.min(l, e.ln - 1) + .5); const h = Math.max(1, e.ln / 2); return lw * (Math.min(l, h - 1) + .5); }
  spawn(near) {
    const G = this.G, ego = this.ego, th = Math.random() * 6.283, r = near ? 25 + Math.random() * 400 : 230 + Math.random() * 210, x = ego.x + Math.cos(th) * r, z = ego.z + Math.sin(th) * r;
    const c = G.near(x, z, 3, e => e.k <= 6 && !e.tun && !e.priv && e.L > 12); if (!c.length || c[0].d > 90) return;
    const q = c[0], e = G.e[q.e]; if (e.k > 4 && Math.random() < .75) return; const back = !e.one && Math.random() < .5; let u = Math.random(), k = 0; while (k < 4 && u > this.kinds[k].p) u -= this.kinds[k++].p;
    if (k === 4 && (e.k > 4 || e.link)) k = 0; const n = e.one ? e.ln : Math.max(1, e.ln / 2), l = k === 4 ? n - 1 : Math.floor(Math.random() * n), K = this.kinds[k];
    const a = { id: ++this.id, d: q.e * 2 + (back ? 1 : 0), s: back ? e.L - q.t : q.t, l, k, c: new THREE.Color(k === 2 || k === 4 ? 0xffffff : COL[Math.random() * COL.length | 0]), v: e.sp / 3.6 * .6, f: .76 + Math.random() * .2, off: 0, x: 0, z: 0, y: 0, h: null, p: 0, ex: 0, ez: 0, L: K.L, W: K.W, stuck: 0 };
    a.off = this.lane(e, l); this.place(a, 0); const probe = { ...a, L: a.L + 12 }; if (touch(probe, ego, 2) || this.a.some(b => touch(probe, b, .5))) return; this.a.push(a);
  }
  place(a, dt) {
    const e = this.G.e[a.d >> 1], r = a.d & 1, p = this.G.at(e.id, r ? e.L - a.s : a.s), h = p.a + (r ? Math.PI : 0), t = this.lane(e, a.l);
    a.off += (t - a.off) * (1 - Math.exp(-dt * Math.min(1.2, a.v * .12))); const k = Math.exp(-a.v * dt * .22); a.ex *= k; a.ez *= k; a.x = p.x - Math.sin(h) * a.off + a.ex; a.z = p.z + Math.cos(h) * a.off + a.ez; a.y = p.y;
    a.p = Math.atan2((this.G.nh[e.b] - this.G.nh[e.a]) * (r ? -1 : 1), e.L);
    a.h = a.h === null ? h : a.h + wrap(h - a.h) * (1 - Math.exp(-a.v * dt * .32));
  }
  // free road ahead of `a`: bumper gap and speed of whatever is in its path
  ahead(a) {
    const ca = Math.cos(a.h), sa = Math.sin(a.h); let gap = 1e9, gv = 0, by = null;
    const see = b => {
      const dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx) + Math.abs(dz) > 85 || Math.abs(a.y - b.y) > 3) return; const f = dx * ca + dz * sa, l = -dx * sa + dz * ca; if (f < -a.L) return;
      const D = wrap(b.h - a.h), c = Math.abs(Math.cos(D)), s = Math.abs(Math.sin(D)), hl = (b.L * c + b.W * s) / 2, hw = (b.W * c + b.L * s) / 2, g = f - a.L / 2 - hl, side = Math.abs(l) - a.W / 2 - hw, ego = b === this.ego;
      if (Math.cos(D) < -.4) { if (g > 0 && g < 14 && side < -.6 && g < gap) { gap = g; gv = 0; } return; }
      if (b.d === a.d) { if (b.l !== a.l && side > -.2) return; }
      if (s > .55) { if (g > -hl && g < 26 && side < .7 && (ego || b.id < a.id || b.v < .5 && g < 9) && g < gap) { gap = Math.max(0, g); gv = 0; } return; }   // crossing: one side yields
      if (g > 0) { if (side < .25 && g < gap) { gap = g; gv = b.v * Math.max(0, Math.cos(D)); } }
      else if (side < .55 && (ego || (Math.abs(f) < .5 ? b.id < a.id : f > 0))) { gap = Math.min(gap, 2); gv = Math.max(0, b.v - 3); }   // side by side in a merge: drop back
    };
    see(this.ego); for (const b of this.a) if (b !== a) { const g = gap; see(b); if (gap < g) by = b; } return [gap, gv, by];
  }
  tick(dt, E, route) {
    const G = this.G, ego = this.setEgo(E); for (let i = 0; i < 3 && this.a.length < this.max; i++) this.spawn(!this.full); if (this.a.length >= this.max * .9 || ++this.tries > 160) this.full = true;
    for (const a of this.a) {
      const e = G.e[a.d >> 1]; let [gap, gv, by] = this.ahead(a); const hold = G.signals.hold(a.d, a.s + a.L / 2, a.v); a.red = hold !== null && hold < 3 || !!(by && by.red && gap < 9); if (hold !== null && hold + 2.8 < gap) { gap = hold + 2.8; gv = 0; } if (a.nx === undefined) this.pick(a);
      let vt = e.sp / 3.6 * a.f * (e.link ? .8 : 1); if (a.turn) vt = Math.min(vt, (a.L > 9 ? 4 : 5.5) + Math.max(0, e.L - a.s) * .25); if (a.nx === null) vt = Math.min(vt, Math.max(.5, (e.L - a.s) * .4)); if (a.bend > 0) { vt = Math.min(vt, 7); a.bend -= a.v * dt; }
      vt = Math.min(vt, Math.max(0, gv + (gap - 2.8 - a.v * 1.15) * .6)); a.v = Math.max(0, a.v + Math.max(-7.5 * dt, Math.min(2.1 * dt, vt - a.v)));
      const o = { d: a.d, s: a.s, nx: a.nx, turn: a.turn, off: a.off, h: a.h, x: a.x, z: a.z, y: a.y, l: a.l, p: a.p, bend: a.bend, ex: a.ex, ez: a.ez };
      a.s += a.v * dt;
      if (a.s >= e.L) {
        if (a.nx === null) { a.dead = 1; continue; } const t = a.s - e.L, ox = a.x, oz = a.z; if (a.turn) a.bend = 14; a.d = a.nx; a.s = t; a.nx = undefined; a.turn = false;
        const n = G.e[a.d >> 1], r = a.d & 1, p = G.at(n.id, r ? n.L - t : t), h = p.a + (r ? Math.PI : 0); a.off = Math.max(-14, Math.min(14, -(ox - p.x) * Math.sin(h) + (oz - p.z) * Math.cos(h))); a.ex = ox - (p.x - Math.sin(h) * a.off); a.ez = oz - (p.z + Math.cos(h) * a.off);
        const N = n.one ? n.ln : Math.max(1, n.ln / 2); let b = 0, bd = 1e9; for (let i = 0; i < N; i++) { const q = Math.abs(this.lane(n, i) - a.off); if (q < bd) { bd = q; b = i; } } a.l = b;   // keep the lane it is already in
      }
      this.place(a, dt);
      if (touch(a, ego) || this.a.some(b => b !== a && !b.dead && touch(a, b))) { Object.assign(a, o); a.v *= .4; }
      a.stuck = a.red ? 0 : a.v < .3 ? a.stuck + dt : 0; const d = Math.hypot(a.x - ego.x, a.z - ego.z), behind = (a.x - ego.x) * Math.cos(ego.h) + (a.z - ego.z) * Math.sin(ego.h) < -20;
      if (d > 480 || a.stuck > 7 && (d > 130 || behind) || a.stuck > 25) a.dead = 1;
    }
    this.a = this.a.filter(a => !a.dead);
    // what is in front of the car along its own route, bends included
    let lead = 1e9, lv = 0, who = null; if (route) { const i0 = route.idx(E.s); for (const a of this.a) { if (Math.abs(a.x - E.x) + Math.abs(a.z - E.z) > 110 || Math.abs(a.y - E.y) > 3) continue; let b = 1e9, k = i0; for (let i = i0; i < Math.min(route.X.length, i0 + 32); i++) { const d = Math.hypot(route.X[i] - a.x, route.Z[i] - a.z); if (d < b) { b = d; k = i; } } if (k === i0 && (a.x - E.x) * Math.cos(E.a) + (a.z - E.z) * Math.sin(E.a) < 0) continue;
      const D = Math.abs(wrap(a.h - route.head(k))), c = Math.abs(Math.cos(D)), s = Math.sin(D), side = b - (EGO.W + a.W * c + a.L * s) / 2; if (side > .25) continue; const g = route.S[k] - E.s - (EGO.L + a.L * c + a.W * s) / 2; if (g < lead) { lead = g; lv = a.v * Math.max(0, Math.cos(D)); who = a; } } }
    this.wait = E.v < .3 && who && lead < 7 && !who.red ? (this.wait || 0) + dt : 0; if (this.wait > 9) { who.dead = 1; this.a = this.a.filter(a => !a.dead); this.wait = 0; }
    this.draw(); return { lead, lv };
  }
  pick(a) {
    const G = this.G, n = G.end(a.d), h = G.dir(a.d, true), o = G.out[n].filter(v => v >> 1 !== a.d >> 1 && !G.e[v >> 1].priv && !G.ban.has((a.d >> 1) + '_' + (v >> 1))); if (!o.length) { a.nx = null; return; }
    let b = null, bw = -1; for (const v of o) { const t = Math.abs(wrap(G.dir(v, false) - h)), e = G.e[v >> 1], w = Math.random() * (t < .4 ? 1 : t < 1.9 ? (a.L > 9 ? .05 : .3) : .01) * (e.k > 6 ? .1 : 1) * (e.link ? .4 : 1); if (w > bw) { bw = w; b = v; } }
    a.nx = b; a.turn = Math.abs(wrap(G.dir(b, false) - h)) > .5;
  }
  draw() {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), o = new THREE.Vector3(1, 1, 1), z = new THREE.Vector3(), c = [0, 0, 0, 0, 0]; let n = 0;
    for (const a of this.a) { const m = this.kinds[a.k].m, i = c[a.k]++; q.setFromEuler(E.set(0, -a.h, a.p)); m.setMatrixAt(i, M.compose(v.set(a.x, a.y, a.z), q, o)); m.setColorAt(i, a.c); v.y += .025; this.shade.setMatrixAt(n++, M.compose(v, q, z.set(a.L * 1.17, 1, a.W * 1.32))); }
    this.kinds.forEach((k, i) => { k.m.count = c[i]; k.m.instanceMatrix.needsUpdate = true; k.m.instanceColor.needsUpdate = true; }); this.shade.count = n; this.shade.instanceMatrix.needsUpdate = true;
  }
}
