// Road graph, search and routing on real Dubai streets.
const FACT = [1, .95, .86, .8, .72, .66, .6, .45];
export const clean = s => s.replace(/\s*\((north|south|east|west|[A-Z]{1,2}\s?\d+[^)]*)\)/gi, '').replace(/, [A-Z]\d+\b.*$/, '').trim();

export class Graph {
  constructor(j) {
    this.names = j.names; const n = this.n = j.nodes.length / 3;
    this.nx = new Float32Array(n); this.nz = new Float32Array(n); this.nh = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.nx[i] = j.nodes[i * 3] / 10; this.nz[i] = j.nodes[i * 3 + 1] / 10; this.nh[i] = j.nodes[i * 3 + 2] / 10; }
    this.sig = new Set(j.signals); this.ban = new Set(j.bans.map(b => b[0] + '_' + b[1]));
    this.out = Array.from({ length: n }, () => []); this.deg = new Uint8Array(n);
    this.e = j.edges.map(([a, b, k, nm, w, ln, one, sp, fl, ds, mid], id) => {
      const p = [this.nx[a], this.nz[a]]; let x = Math.round(p[0] * 10), z = Math.round(p[1] * 10);
      for (let i = 0; i < mid.length; i += 2) { x += mid[i]; z += mid[i + 1]; p.push(x / 10, z / 10); }
      p.push(this.nx[b], this.nz[b]);
      const s = [0]; for (let i = 2; i < p.length; i += 2) s.push(s.at(-1) + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
      this.deg[a]++; this.deg[b]++; this.out[a].push(id * 2); if (!one) this.out[b].push(id * 2 + 1);
      return { id, a, b, k: k % 10, link: k >= 10, nm, w: w / 10, ln, one, sp, priv: fl & 1, tun: fl & 2, ds, p, s, L: s.at(-1) || .1 };
    });
    // spatial index of edge vertices
    this.cell = new Map(); const C = 120;
    for (const e of this.e) { let last = ''; for (let i = 0; i < e.p.length - 2; i += 2) { const L = Math.hypot(e.p[i + 2] - e.p[i], e.p[i + 3] - e.p[i + 1]), m = Math.ceil(L / 60); for (let q = 0; q <= m; q++) { const t = m ? q / m : 0, k = Math.floor((e.p[i] + (e.p[i + 2] - e.p[i]) * t) / C) + '_' + Math.floor((e.p[i + 1] + (e.p[i + 3] - e.p[i + 1]) * t) / C); if (k !== last) { last = k; let l = this.cell.get(k); if (!l) this.cell.set(k, l = []); if (l.at(-1) !== e.id) l.push(e.id); } } } }
  }
  // is (x,z) within m metres of a carriageway other than `own`, whose surface lies between y0 and y1?
  onRoad(x, z, m = 0, own = -1, y1 = 1e9, y0 = -1e9) {
    const C = 24; if (!this.seg) { this.seg = new Map(); for (const e of this.e) { if (e.tun) continue; const r = e.w / 2 + 2; for (let i = 0; i < e.p.length - 2; i += 2) { const L = Math.hypot(e.p[i + 2] - e.p[i], e.p[i + 3] - e.p[i + 1]), q = Math.max(1, Math.ceil(L / 12)), seen = new Set(); for (let k = 0; k <= q; k++) { const u = e.p[i] + (e.p[i + 2] - e.p[i]) * k / q, v = e.p[i + 1] + (e.p[i + 3] - e.p[i + 1]) * k / q; for (let a = Math.floor((u - r - 6) / C); a <= (u + r + 6) / C; a++) for (let b = Math.floor((v - r - 6) / C); b <= (v + r + 6) / C; b++) { const c = a * 100003 + b; if (!seen.has(c)) { seen.add(c); let l = this.seg.get(c); if (!l) this.seg.set(c, l = []); l.push(e.id, i); } } } } } }
    const l = this.seg.get(Math.floor(x / C) * 100003 + Math.floor(z / C)); if (!l) return false;
    for (let k = 0; k < l.length; k += 2) { if (l[k] === own) continue; const e = this.e[l[k]], i = l[k + 1], ax = e.p[i], az = e.p[i + 1], dx = e.p[i + 2] - ax, dz = e.p[i + 3] - az, r = e.w / 2 + m; const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), a = ax + dx * u - x, b = az + dz * u - z; if (a * a + b * b >= r * r) continue; const y = this.nh[e.a] + (this.nh[e.b] - this.nh[e.a]) * (e.s[i / 2] + u * Math.hypot(dx, dz)) / e.L; if (y <= y1 && y >= y0) return true; }
    return false;
  }
  end(d) { return d & 1 ? this.e[d >> 1].a : this.e[d >> 1].b; }
  // nearest drivable edges: [{e,t(m along),d}]
  near(x, z, max = 8, filter = null) {
    const C = 120, cx = Math.floor(x / C), cz = Math.floor(z / C), seen = new Set(), o = [];
    for (let r = 0; r < 14; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r) for (const id of this.cell.get((cx + i) + '_' + (cz + j)) || []) if (!seen.has(id)) {
        seen.add(id); const e = this.e[id]; if (filter && !filter(e)) continue; let b = 1e9, t = 0;
        for (let k = 0; k < e.p.length - 2; k += 2) { const ax = e.p[k], az = e.p[k + 1], dx = e.p[k + 2] - ax, dz = e.p[k + 3] - az, l = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), d = Math.hypot(ax + dx * u - x, az + dz * u - z); if (d < b) { b = d; t = e.s[k / 2] + u * Math.sqrt(l); } }
        o.push({ e: id, t, d: b });
      }
      if (o.length && r > 0 && o.some(q => q.d < r * C)) break;
    }
    return o.sort((a, b) => a.d + (this.e[a.e].priv + (this.e[a.e].k > 6)) * 12 - b.d - (this.e[b.e].priv + (this.e[b.e].k > 6)) * 12).slice(0, max);
  }
  at(id, t) { const e = this.e[id]; let i = 1; while (i < e.s.length - 1 && e.s[i] < t) i++; const f = (t - e.s[i - 1]) / (e.s[i] - e.s[i - 1] || 1), k = i * 2; const dx = e.p[k] - e.p[k - 2], dz = e.p[k + 1] - e.p[k - 1]; return { x: e.p[k - 2] + dx * f, z: e.p[k - 1] + dz * f, a: Math.atan2(dz, dx), y: this.nh[e.a] + (this.nh[e.b] - this.nh[e.a]) * t / e.L }; }
  dir(d, end) { // heading entering/leaving a directed edge, sampled over ~14 m
    const e = this.e[d >> 1], L = e.L, s = Math.min(14, L), r = d & 1; let a, b;
    if (!end) { a = this.at(e.id, r ? L : 0); b = this.at(e.id, r ? L - s : s); } else { a = this.at(e.id, r ? s : L - s); b = this.at(e.id, r ? 0 : L); }
    return Math.atan2(b.z - a.z, b.x - a.x);
  }
  // edge-based A*; returns {edges:[directed ids], t0, t1}
  route(from, to, heading = null) {
    const E = this.e, goal = this.at(to.e, to.t), N = E.length * 2, g = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const hq = [], push = (f, d) => { let i = hq.length; hq.push([f, d]); while (i) { const p = (i - 1) >> 1; if (hq[p][0] <= hq[i][0]) break;[hq[p], hq[i]] = [hq[i], hq[p]]; i = p; } };
    const pop = () => { const t = hq[0], l = hq.pop(); if (hq.length) { hq[0] = l; let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= hq.length) break; if (c + 1 < hq.length && hq[c + 1][0] < hq[c][0]) c++; if (hq[i][0] <= hq[c][0]) break;[hq[c], hq[i]] = [hq[i], hq[c]]; i = c; } } return t; };
    const cost = e => e.L / (e.sp / 3.6 * FACT[e.k]) * (e.priv ? 4 : 1), H = n => Math.hypot(this.nx[n] - goal.x, this.nz[n] - goal.z) / 30.5;
    const fe = E[from.e], te = E[to.e];
    if (from.e === to.e) { if (to.t >= from.t) return { edges: [from.e * 2], t0: from.t, t1: to.t }; if (!fe.one) return { edges: [from.e * 2 + 1], t0: fe.L - from.t, t1: fe.L - to.t }; }
    const st = [[from.e * 2, fe.L - from.t]]; if (!fe.one) st.push([from.e * 2 + 1, from.t]);
    for (const [d, r] of st) { let c = r / 14; if (heading !== null) { const a = this.at(from.e, from.t).a + (d & 1 ? Math.PI : 0); if (Math.cos(a - heading) < 0) c += 120; } g[d] = c; push(c + H(this.end(d)), d); }
    while (hq.length) {
      const [, d] = pop(); if (done[d]) continue; done[d] = 1;
      if (d >> 1 === to.e) { const o = [d]; let q = d; while (prev[q] >= 0) { q = prev[q]; o.push(q); } o.reverse(); return { edges: o, t0: o[0] & 1 ? fe.L - from.t : from.t, t1: d & 1 ? te.L - to.t : to.t }; }
      const n = this.end(d), da = this.dir(d, true);
      for (const v of this.out[n]) {
        if (done[v]) continue; if (v >> 1 === d >> 1) { if (this.out[n].length > 1) continue; }
        if (this.ban.has((d >> 1) + '_' + (v >> 1))) continue;
        let c = g[d]; const e = E[v >> 1]; let t = this.dir(v, false) - da; t = Math.abs(Math.atan2(Math.sin(t), Math.cos(t)));
        c += (t > 2.6 ? 40 : t > .7 ? 5 : 0) + (this.sig.has(n) ? 6 : 0) + (v >> 1 === to.e ? e.L / 28 : cost(e));
        if (c < g[v]) { g[v] = c; prev[v] = d; push(c + H(this.end(v)), v); }
      }
    }
    return null;
  }
  plan(from, dest, heading = null) { // dest: {x,z,name}
    const F = from.e !== undefined ? [from] : this.near(from.x, from.z, 4, e => !e.tun), T = this.near(dest.x, dest.z, 6);
    for (const t of T) for (const f of F) { const r = this.route(f, t, heading); if (r) return new Route(this, r, dest); }
    return null;
  }
}

const ICON = a => a > 2.6 || a < -2.6 ? 'uturn' : a > 1.9 ? 'sharp-right' : a > .7 ? 'right' : a > .15 ? 'slight-right' : a < -1.9 ? 'sharp-left' : a < -.7 ? 'left' : a < -.15 ? 'slight-left' : 'straight';

export class Route {
  constructor(G, r, dest) {
    this.dest = dest; this.edges = r.edges; const P = [], n = r.edges.length; let S = 0; this.legs = [];
    r.edges.forEach((d, i) => {
      const e = G.e[d >> 1], a = i ? 0 : r.t0, b = i === n - 1 ? r.t1 : e.L, L = Math.max(.1, b - a), m = Math.max(1, Math.round(L / 3));
      this.legs.push({ d, e, s0: S, s1: S + L });
      for (let q = i ? 1 : 0; q <= m; q++) { const u = a + L * q / m, p = G.at(e.id, d & 1 ? e.L - u : u); P.push([p.x, p.z, p.y, i]); }
      S += L;
    });
    // lane choice: keep right of centre, move towards the side of the next turn
    this.man = this.maneuvers(G);
    const off = P.map(p => { const e = this.legs[p[3]].e, lw = (e.w - 1) / e.ln; if (!e.one) { const h = e.ln / 2; return Math.min(e.w / 2 - 1.4, lw * (h > 1 ? h - 1 + .5 : .5)); } const l = e.ln <= 1 ? 0 : e.ln === 2 ? 1 : e.ln - 2; return -e.w / 2 + .5 + lw * (l + .5); });
    const sm = (A, w) => { const o = A.slice(), c = [0]; for (const v of A) c.push(c.at(-1) + v); for (let i = 0; i < A.length; i++) { const k = Math.min(w, i, A.length - 1 - i); o[i] = (c[i + k + 1] - c[i - k]) / (2 * k + 1); } return o; };
    const of2 = sm(sm(off, 9), 9), X = [], Z = [];
    for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; X.push(P[i][0] - dz / l * of2[i]); Z.push(P[i][1] + dx / l * of2[i]); }
    this.X = sm(sm(X, 2), 1); this.Z = sm(sm(Z, 2), 1); this.Y = sm(P.map(p => G.near(p[0], p[1], 6).reduce((y, c) => { const e = G.e[c.e], v = c.d < e.w / 2 && c.t > .1 && c.t < e.L - .1 ? G.at(e.id, c.t).y : -9; return v > y && v - p[2] < 1 ? v : y; }, p[2])), 1); this.leg = P.map(p => p[3]);
    this.S = [0]; for (let i = 1; i < P.length; i++) this.S.push(this.S[i - 1] + Math.hypot(this.X[i] - this.X[i - 1], this.Z[i] - this.Z[i - 1]));
    this.L = this.S.at(-1); const N = P.length;
    // leg / manoeuvre distances in smoothed arc length
    const first = [], last = []; this.leg.forEach((l, i) => { first[l] ??= i; last[l] = i; });
    this.legs.forEach((l, i) => { l.s0 = this.S[first[i] ?? 0] || 0; l.s1 = this.S[last[i] ?? 0] || 0; }); for (const m of this.man) m.s = this.legs[m.i].s0;
    this.man.push({ s: this.L, icon: 'arrive', text: dest.name, arrive: true });
    // speed profile (m/s): limit, curvature, then braking and acceleration passes
    const V = this.V = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = Math.max(0, i - 3), b = Math.min(N - 1, i + 3); let h = this.head(b) - this.head(a); h = Math.abs(Math.atan2(Math.sin(h), Math.cos(h))); const k = h / Math.max(3, this.S[b] - this.S[a]);
      V[i] = Math.min(this.legs[this.leg[i]].e.sp / 3.6, Math.sqrt(2.6 / Math.max(k, 1e-4)));
    }
    V[N - 1] = 0; for (let i = N - 2; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[i + 1] ** 2 + 2 * 2 * (this.S[i + 1] - this.S[i])));
    this.T = new Float32Array(N); for (let i = N - 2; i >= 0; i--) this.T[i] = this.T[i + 1] + (this.S[i + 1] - this.S[i]) / Math.max(2.5, (V[i] + V[i + 1]) / 2 * .9);
  }
  head(i) { const a = Math.max(0, i - 1), b = Math.min(this.X.length - 1, i + 1); return Math.atan2(this.Z[b] - this.Z[a], this.X[b] - this.X[a]); }
  idx(s) { let lo = 0, hi = this.S.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; this.S[m] <= s ? lo = m : hi = m; } return lo; }
  pose(s) { s = Math.max(0, Math.min(this.L, s)); const i = this.idx(s), j = Math.min(i + 1, this.S.length - 1), f = (s - this.S[i]) / (this.S[j] - this.S[i] || 1), L = (A) => A[i] + (A[j] - A[i]) * f; const a = this.head(i); let b = this.head(j) - a; b = Math.atan2(Math.sin(b), Math.cos(b)); return { x: L(this.X), z: L(this.Z), y: L(this.Y), a: a + b * f, v: L(this.V), t: L(this.T), pitch: Math.atan2(this.Y[j] - this.Y[i], this.S[j] - this.S[i] || 1), leg: this.legs[this.leg[i]] }; }
  project(x, z, hint = null) { let b = 1e9, k = 0; const i0 = hint === null ? 0 : Math.max(0, hint - 60), i1 = hint === null ? this.X.length : Math.min(this.X.length, hint + 400); for (let i = i0; i < i1; i++) { const d = Math.hypot(this.X[i] - x, this.Z[i] - z); if (d < b) { b = d; k = i; } } return { i: k, s: this.S[k], d: b }; }
  next(s) { return this.man.find(m => m.s > s + 3) || this.man.at(-1); }
  maneuvers(G) {
    const o = [];
    for (let i = 1; i < this.legs.length; i++) {
      const A = this.legs[i - 1], B = this.legs[i], n = G.end(A.d), alt = G.out[n].filter(v => v >> 1 !== A.d >> 1 && v !== B.d); let t = G.dir(B.d, false) - G.dir(A.d, true); t = Math.atan2(Math.sin(t), Math.cos(t));
      const nm = clean(G.names[B.e.nm]), pn = clean(G.names[A.e.nm]), to = G.names[B.e.ds]; let m = null;
      if (B.e.link && !A.e.link && B.e.k <= 2) { const od = alt.length ? G.dir(alt[0], false) - G.dir(B.d, false) : -t; m = { icon: Math.atan2(Math.sin(od), Math.cos(od)) < 0 ? 'exit-right' : 'exit-left', text: to ? 'Exit toward ' + clean(to.split(',')[0]) : 'Take the exit' }; }
      else if (Math.abs(t) > .7 && alt.length) m = { icon: ICON(t), text: nm || (to ? 'Toward ' + clean(to) : Math.abs(t) > 2.6 ? 'Make a U-turn' : t > 0 ? 'Turn right' : 'Turn left') };
      else if (A.e.link && !B.e.link && B.e.k <= 2 && nm) m = { icon: 'merge', text: nm, verb: 'Merge onto ' };
      else if (alt.length && B.e.link && A.e.link) { const od = alt.map(v => { const q = G.dir(v, false) - G.dir(B.d, false); return Math.atan2(Math.sin(q), Math.cos(q)); }); if (od.some(q => Math.abs(q) < 1)) m = { icon: od[0] < 0 ? 'slight-right' : 'slight-left', text: to ? 'Keep ' + (od[0] < 0 ? 'right' : 'left') + ' toward ' + clean(to.split(',')[0]) : 'Keep ' + (od[0] < 0 ? 'right' : 'left') }; }
      if (!m) continue; m.i = i; m.turn = t; m.s = B.s0; m.nm = nm;
      const p = o.at(-1);                         // two half-turns across a dual carriageway are one turn
      if (p && m.s - p.s < 38 && p.turn !== undefined && !p.icon.startsWith('exit') && m.icon !== 'merge') { const sum = p.turn + t; if (Math.abs(sum) > .5) { p.turn = sum; p.icon = ICON(sum); if (nm) p.text = nm; else if (/^(Turn|Make|Keep)/.test(p.text)) p.text = Math.abs(sum) > 2.6 ? 'Make a U-turn' : sum > 0 ? 'Turn right' : 'Turn left'; continue; } }
      o.push(m);
    }
    return o;
  }
}
