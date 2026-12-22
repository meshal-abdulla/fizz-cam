// Geometry builders shared by the tile loader and the landmarks.
import * as THREE from 'three';
const V2 = THREE.Vector2;

// delta-coded decimetre ring -> metres
export function ringOf(a) {
  const r = []; let x = 0, z = 0;
  for (let i = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; r.push([x / 10, z / 10]); }
  return r;
}
export function triangulate(rings) {
  const c = rings.map(r => r.map(p => new V2(p[0], p[1])));
  let f; try { f = THREE.ShapeUtils.triangulateShape(c[0], c.slice(1)); } catch { return []; }
  const p = c.flat(), o = [];
  for (const [a, b, d] of f) {
    const s = (p[b].x - p[a].x) * (p[d].y - p[a].y) - (p[b].y - p[a].y) * (p[d].x - p[a].x);
    s < 0 ? o.push(a, b, d) : o.push(a, d, b);      // face up
  }
  return o;
}

const PAL = [
  [0xe6dccb, 0xddd0ba, 0xf0ebe0, 0xd2c2a8, 0xe9e2d4, 0xcdb99b, 0xf3efe8],
  [0xe2d9c9, 0xd6cab4, 0xefece5, 0xc9b99f, 0xdedad2, 0xb9a88f, 0xe8e4dc],
  [0xb8bec2, 0xaeb6bb, 0xc8ccce], [0xd9d4ca, 0xc6c3bd, 0xe5e1d8, 0xb8aea0],
  [0xc9c8c4, 0xd9d5cc, 0xb3b8bb, 0xcdbfa8], [0xe9e7e2, 0xd8d4cb]].map(l => l.map(c => new THREE.Color(c)));
const tmp = new THREE.Color();

export class Facades {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; this.c = []; this.x = []; this.k = 0; }
  vert(x, y, z, nx, ny, nz, u, v, st, sd, H, L, c) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.i.push(st, sd, H, L); this.c.push(c.r, c.g, c.b); return this.k++;
  }
  color(st, sd, hex) { return hex ? tmp.set(hex) : PAL[st][sd % PAL[st].length]; }
  // rings: outer (interior on the left in x,z) then holes; top may be a second ring for tapered forms
  prism(rings, y0, y1, st, sd, { hex = 0, roof = true, top = null, base = y0 } = {}) {
    const c = this.color(st, sd, hex), H = y1 - base;
    for (let ri = 0; ri < rings.length; ri++) {
      const r = rings[ri], t = top && !ri ? top : r;
      for (let i = 0; i < r.length; i++) {
        const j = (i + 1) % r.length, a = r[i], b = r[j], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
        if (L < .05) continue;
        const nx = dz / L, nz = -dx / L, A = t[i], B = t[j], v0 = y0 - base, v1 = y1 - base;
        const k = this.vert(a[0], y0, a[1], nx, 0, nz, 0, v0, st, sd, H, L, c);
        this.vert(b[0], y0, b[1], nx, 0, nz, L, v0, st, sd, H, L, c);
        this.vert(B[0], y1, B[1], nx, 0, nz, L, v1, st, sd, H, L, c); this.vert(A[0], y1, A[1], nx, 0, nz, 0, v1, st, sd, H, L, c);
        this.x.push(k, k + 3, k + 2, k, k + 2, k + 1);
      }
    }
    if (roof) {
      const R = top ? [top] : rings, f = triangulate(R), k = this.k;
      for (const p of R.flat()) this.vert(p[0], y1, p[1], 0, 1, 0, 0, 0, st, sd, H, -1, c);
      for (const q of f) this.x.push(k + q);
    }
    if (y0 > 2.9 && y0 < 8) {                          // soffit over a street passage
      const f = triangulate(rings), k = this.k, d = tmp.set(0x8f8878); for (const p of rings.flat()) this.vert(p[0], y0, p[1], 0, -1, 0, 0, 0, st, sd, 1, -1, d);
      for (let i = 0; i < f.length; i += 3) this.x.push(k + f[i], k + f[i + 2], k + f[i + 1]);
    }
  }
  building(b) {
    const [h0, h1, st, sd, rs, hex] = b, y0 = h0 / 10, y1 = h1 / 10, H = y1 - y0, rings = rs.map(ringOf);
    this.prism(rings, y0, y1, st, sd, { hex });
    const o = rings[0]; let cx = 0, cz = 0; for (const p of o) { cx += p[0]; cz += p[1]; } cx /= o.length; cz /= o.length;
    const sh = k => [o.map(p => [cx + (p[0] - cx) * k, cz + (p[1] - cz) * k])];
    if (st === 5 || rings.length > 1) return;
    if (H > 110) {                                   // stepped crown on tall towers
      this.prism(sh(.74), y1, y1 + 5, 5, sd, { hex: st === 2 ? 0x9aa3a8 : 0 });
      if (sd % 3 === 0) this.prism(sh(.42), y1 + 5, y1 + 13, 2, sd);
    } else if (H > 17) this.prism(sh(.4), y1, y1 + 3.4, 5, sd);
    else if (sd % 2 && H > 6 && st === 0) this.prism(sh(.3), y1, y1 + 2.4, 0, sd);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s));
    F('position', this.p, 3); F('normal', this.n, 3); F('aUv', this.u, 2); F('aI', this.i, 4); F('color', this.c, 3);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.x), 1)); g.computeBoundingSphere();
    this.p = this.n = this.u = this.i = this.c = this.x = null; return g;
  }
}

// ---- small painted-part builder (cars, lamps, trains, landmarks) ----
export function paint(g, hex, glow = null) {
  if (g.index) g = g.toNonIndexed();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const n = g.attributes.position.count, c = new THREE.Color(hex), e = new THREE.Color(glow ?? 0), a = new Float32Array(n * 3), b = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a.set([c.r, c.g, c.b], i * 3); b.set([e.r, e.g, e.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('aG', new THREE.BufferAttribute(b, 3)); return g;
}
export function merge(list) {
  const n = list.reduce((s, g) => s + g.attributes.position.count, 0), o = new THREE.BufferGeometry();
  for (const [k, s] of [['position', 3], ['normal', 3], ['color', 3], ['aG', 3]]) {
    const a = new Float32Array(n * s); let i = 0; for (const g of list) { a.set(g.attributes[k].array, i); i += g.attributes[k].array.length; }
    o.setAttribute(k, new THREE.BufferAttribute(a, s));
  }
  o.computeBoundingSphere(); return o;
}
export const boxAt = (w, h, d, x, y, z, hex, glow) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, glow);

// straight strut between two points
export function strut(a, b, r, hex, glow, seg = 6) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
  const g = new THREE.CylinderGeometry(r, r, L, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return paint(g, hex, glow);
}
