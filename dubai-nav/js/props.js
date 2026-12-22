// Street furniture, vegetation and vehicles, all modelled in code.
import * as THREE from 'three';
import { paint, merge, boxAt, strut } from './geom.js';
import { propMaterial } from './materials.js';

// ---------- vegetation ----------
function leafTexture(kind) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  if (kind === 'frond') {                       // date-palm frond: x = along the rib
    g.lineCap = 'round';
    for (let i = 0; i < 34; i++) for (const sd of [-1, 1]) {
      const x = 6 + i * 7, t = i / 34, l = 118 * Math.sin(Math.PI * Math.min(1, .16 + t * .86)) ** .7, v = 105 + R() * 75;
      g.strokeStyle = `rgb(${v * .85 | 0},${v * 1.12 | 0},${v * .5 | 0})`; g.lineWidth = 3.4;
      g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + 14, 128 + sd * l * .5, x + 34 * (1 - t) + 8, 128 + sd * l); g.stroke();
    }
    g.strokeStyle = '#a29a5e'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 128); g.lineTo(250, 128); g.stroke();
  } else for (let i = 0; i < 430; i++) {        // leaf clump
    const a = R() * 6.28, r = Math.sqrt(R()) * 108, v = 85 + R() * 85;
    g.fillStyle = `rgb(${v * .75 | 0},${v | 0},${v * .42 | 0})`; g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(R() * 6.28);
    g.beginPath(); g.ellipse(0, 0, 12, 4.6, 0, 0, 7); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function cards(list) { // [{p:[4 verts], n:[4 normals]}] with uv
  const p = [], n = [], u = [], x = []; let k = 0;
  for (const q of list) {
    for (let i = 0; i < 4; i++) { p.push(...q.p[i]); n.push(...(q.n[i] || q.n[0])); }
    u.push(...q.u); x.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(x); return g;
}
export function vegetation() {
  const frond = [], N = 24;
  for (let i = 0; i < N; i++) {
    const a = i * 2.39996, up = 1.05 - i / N * 1.25, L = 3.5, ca = Math.cos(a), sa = Math.sin(a); let px = .1, py = 0; const pt = [[px, py]];
    for (let s = 0; s < 4; s++) { const an = up - s * .42; px += Math.cos(an) * L / 4; py += Math.sin(an) * L / 4; pt.push([px, py]); }
    for (let s = 0; s < 4; s++) for (const sd of [-1, 1]) {
      const w = .7, dr = .26, P = (q, o) => [q[0] * ca - o * sa * sd, 7.3 + q[1] - (o ? dr : 0), q[0] * sa + o * ca * sd];
      const u0 = s / 4, u1 = (s + 1) / 4, v = .5 + sd * .5;
      frond.push({ p: [P(pt[s], 0), P(pt[s + 1], 0), P(pt[s + 1], w), P(pt[s], w)], n: [[ca * .35, .9, sa * .35]], u: [u0, .5, u1, .5, u1, v, u0, v] });
    }
  }
  const trunk = new THREE.CylinderGeometry(.17, .25, 7.4, 7, 6).translate(0, 3.7, 0);
  const clump = []; let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 30; i++) {
    const th = R() * 6.28, ph = Math.acos(1 - 1.5 * R()), r = 1.75, c = [Math.cos(th) * Math.sin(ph) * r, 4.3 + Math.cos(ph) * r * .8, Math.sin(th) * Math.sin(ph) * r];
    const n = new THREE.Vector3(c[0], c[1] - 3.7, c[2]).normalize(), t = new THREE.Vector3(R() - .5, R() - .5, R() - .5).cross(n).normalize(), b = n.clone().cross(t), w = 1.15;
    const q = (x, y) => [c[0] + (t.x * x + b.x * y) * w, c[1] + (t.y * x + b.y * y) * w, c[2] + (t.z * x + b.z * y) * w];
    clump.push({ p: [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], n: [[n.x, n.y * .7 + .4, n.z]], u: [0, 0, 1, 0, 1, 1, 0, 1] });
  }
  const leaf = k => new THREE.MeshStandardMaterial({ map: leafTexture(k), alphaTest: .42, side: THREE.DoubleSide, roughness: .8, envMapIntensity: .7 });
  const bark = new THREE.MeshStandardMaterial({ color: 0xa38b6d, roughness: 1 });
  return {
    palm: [[trunk, bark], [cards(frond), leaf('frond')]],
    tree: [[new THREE.CylinderGeometry(.09, .16, 3.4, 6).translate(0, 1.7, 0), bark], [cards(clump), leaf('clump')]],
  };
}

// ---------- lamp ----------
export function lampGeometry() {
  return merge([
    paint(new THREE.CylinderGeometry(.07, .13, 10, 6).translate(0, 5, 0), 0x8d9296),
    strut([0, 10, 0], [0, 10.5, -2.6], .05, 0x8d9296), boxAt(.3, .1, .95, 0, 10.5, -2.9, 0xb9bdc0),
    boxAt(.24, .03, .8, 0, 10.43, -2.9, 0xffffff, 0xffc98a),
  ]);
}
export function signalGeometry() {
  const p = [paint(new THREE.CylinderGeometry(.08, .1, 5.6, 6).translate(0, 2.8, 0), 0x3a3d40), strut([0, 5.5, 0], [0, 5.7, -4.4], .06, 0x3a3d40)];
  for (const z of [-4.2, 0]) {
    const y = z ? 5.6 : 3.6;
    p.push(boxAt(.28, 1, .34, 0, y, z, 0x101214), boxAt(.03, .22, .22, -.16, y - .3, z, 0x27e08a, 0x18e07a), boxAt(.03, .22, .22, -.16, y, z, 0x2b2208), boxAt(.03, .22, .22, -.16, y + .3, z, 0x2c0808));
  }
  return merge(p);
}

// ---------- vehicles: lofted bodies, +x forward, z right ----------
const lerpK = (K, t) => { for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const a = K[i - 1], b = K[i], f = (t - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * f; } return K.at(-1)[1]; };
const smooth = (K, t) => (lerpK(K, t - .05) + 2 * lerpK(K, t) + lerpK(K, t + .05)) / 4;
const SHAPES = {
  sedan: { L: 4.72, W: 1.86, top: [[-1, .66], [-.96, .98], [-.8, 1.07], [-.5, 1.3], [-.15, 1.44], [.1, 1.43], [.28, 1.27], [.5, 1.0], [.8, .85], [.95, .7], [1, .52]], belt: [[-1, .64], [-.95, .95], [-.6, 1.0], [.45, .93], [.8, .83], [.95, .68], [1, .5]], wb: [-.6, .62], r: .345 },
  suv: { L: 4.9, W: 1.96, top: [[-1, .8], [-.97, 1.2], [-.86, 1.62], [-.6, 1.76], [.05, 1.78], [.25, 1.62], [.48, 1.18], [.85, 1.05], [.96, .85], [1, .6]], belt: [[-1, .78], [-.96, 1.08], [-.6, 1.14], [.45, 1.1], [.85, 1.02], [.96, .83], [1, .58]], wb: [-.6, .62], r: .39 },
  van: { L: 5.3, W: 1.98, top: [[-1, .9], [-.985, 1.9], [-.9, 2.08], [.35, 2.1], [.55, 1.85], [.78, 1.2], [.93, 1.02], [1, .6]], belt: [[-1, .88], [-.98, 1.2], [.55, 1.18], [.8, 1.1], [.94, .95], [1, .58]], wb: [-.6, .66], r: .37 },
};
export function vehicle(kind, { paintC = 0xffffff, roof = null, hi = false } = {}) {
  const S = SHAPES[kind], N = hi ? 64 : 26, hl = S.L / 2, P = [], prof = [];
  for (let i = 0; i <= N; i++) {
    const t = -1 + 2 * i / N, top = smooth(S.top, t), bl = Math.min(smooth(S.belt, t), top), e = Math.abs(t);
    const w = S.W / 2 * (1 - .22 * Math.max(0, (e - .72) / .28) ** 2.2), yb = .2 + .14 * Math.max(0, (e - .82) / .18), cab = Math.max(0, top - bl);
    const gw = w * (.93 - Math.min(.3, cab * .52));
    prof.push(cab);
    P.push([[w * .86, yb], [w * .96, yb + .1], [w, yb + (bl - yb) * .45], [w * .99, yb + (bl - yb) * .72], [w * .955, bl - .035], [w * .925, bl], [(w * .93 + gw) / 2 + .02, bl + cab * .55], [gw, bl + cab * .93], [gw * .8, top - .005 + (cab < .03 ? .015 : 0)], [0, top + (cab < .03 ? .035 : .02)]].map(q => [t * hl, q[1], q[0]]));
  }
  const M = P[0].length, pos = [], idx = [];
  for (const r of P) for (const q of r) pos.push(...q);
  for (const r of P) for (const q of r) pos.push(q[0], q[1], -q[2]);
  const faces = [];                            // [a,b,c,colour,glow]
  const pc = new THREE.Color(paintC), glass = 0x0b0f13, trim = 0x16181a;
  for (let sd = 0; sd < 2; sd++) for (let i = 0; i < N; i++) for (let j = 0; j < M - 1; j++) {
    const o = sd * (N + 1) * M, a = o + i * M + j, b = a + M, t = -1 + 2 * (i + .5) / N, cab = (prof[i] + prof[i + 1]) / 2, slope = Math.abs(prof[i + 1] - prof[i]) * N;
    let col = pc, glow = 0;
    if (j === 0) col = trim;
    if (cab > .05 && j >= 5) { const ends = slope > (kind === 'sedan' ? 5 : 9); if (j <= 6) col = ends && cab < .3 ? pc : glass; else col = j === 7 && !ends ? (roof ?? pc) : ends || (kind === 'sedan' && roof === null) ? glass : (roof ?? pc); }
    if (t > .9 && j === 3 || t > .93 && j === 4) { col = 0xf4f7fa; glow = 0xfff2dc; }
    if (t < -.93 && (j === 3 || j === 4)) { col = 0x8a0a0c; glow = 0xff1a12; }
    const f = sd ? [[a, b + 1, b], [a, a + 1, b + 1]] : [[a, b, b + 1], [a, b + 1, a + 1]];
    for (const q of f) { idx.push(...q); faces.push([col, glow]); }
  }
  const caps = [];                             // close the nose and tail
  for (const [i, dir] of [[0, -1], [N, 1]]) for (let j = 0; j < M - 1; j++) {
    const p = P[i][j], q = P[i][j + 1], y = j < 3 ? 0x16181a : paintC, t = [], A = [p[0], p[1], p[2]], B = [q[0], q[1], q[2]], A2 = [p[0], p[1], -p[2]], B2 = [q[0], q[1], -q[2]];
    for (const v of dir > 0 ? [A, A2, B2, A, B2, B] : [A, B2, A2, A, B, B2]) t.push(...v);
    const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); c.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 6 }, () => [dir, 0, 0]).flat(), 3)); caps.push(paint(c, y));
  }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // weld the centre seam normals
  const nn = g.attributes.normal; for (let i = 0; i <= N; i++) for (const o of [0, (N + 1) * M]) { const k = o + i * M + M - 1; const v = new THREE.Vector3(nn.getX(k), nn.getY(k), 0).normalize(); nn.setXYZ(k, v.x, v.y, 0); }
  g = g.toNonIndexed(); const c = new Float32Array(faces.length * 9), e = c.slice(), C = new THREE.Color(), E = new THREE.Color();
  faces.forEach(([col, gl], i) => { C.set(col); E.set(gl); for (let k = 0; k < 3; k++) { c.set([C.r, C.g, C.b], i * 9 + k * 3); e.set([E.r, E.g, E.b], i * 9 + k * 3); } });
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aG', new THREE.BufferAttribute(e, 3));
  const parts = [g, ...caps];
  for (const wb of S.wb) for (const sd of [-1, 1]) {
    const x = wb * hl, z = sd * (S.W / 2 - .1), cyl = (r, w, o, hex, n = 20) => paint(new THREE.CylinderGeometry(r, r, w, n).rotateX(Math.PI / 2).translate(x, S.r, z + sd * o), hex);
    parts.push(cyl(S.r + .055, .16, .0, 0x08090a), cyl(S.r, .2, .015, 0x141517));
    if (hi) { parts.push(cyl(S.r * .74, .02, .118, 0x2a2d31, 28)); for (let k = 0; k < 10; k++) parts.push(paint(new THREE.BoxGeometry(.045, S.r * .68, .02).translate(0, S.r * .36, 0).rotateZ(k * Math.PI / 5).translate(x, S.r, z + sd * .132), 0x9aa0a6)); }
    else parts.push(cyl(S.r * .66, .02, .115, 0x7d8388, 10));
  }
  for (const sd of [-1, 1]) parts.push(boxAt(.16, .11, .2, .26 * hl, S.belt[3][1] + .06, sd * (S.W / 2 + .05), hi ? 0x16181a : paintC));
  if (hi) {
    parts.push(boxAt(.02, .035, S.W * .74, -hl * .972, .93, 0, 0xb01012, 0xff1a10), boxAt(.02, .12, .5, -hl * .985, .62, 0, 0xe8e8e4),
      boxAt(.05, .1, S.W * .72, -hl * .955, .3, 0, 0x0c0d0e));
    for (const sd of [-1, 1]) for (const x of [-.02, -.36]) parts.push(boxAt(.2, .022, .012, x * hl + .5, .84, sd * (S.W / 2 - .012), 0x8b9095));
  }
  return merge(parts);
}
export function busGeometry() {
  const p = [boxAt(11.8, 2.6, 2.5, 0, 1.72, 0, 0xf2f2ee), boxAt(11.84, 1.05, 2.54, 0, 2.05, 0, 0x0c1115), boxAt(11.86, .28, 2.56, 0, .78, 0, 0xb5121b),
    boxAt(.05, .16, 2, -5.92, .95, 0, 0x8a0a0c, 0xff1a12), boxAt(.05, .16, 2, 5.92, .8, 0, 0xffffff, 0xfff0d8), boxAt(5, .3, 1.8, -1, 3.15, 0, 0xd5d6d4)];
  for (const x of [-3.6, 3.9]) p.push(paint(new THREE.CylinderGeometry(.5, .5, 2.52, 16).rotateX(Math.PI / 2).translate(x, .5, 0), 0x111214));
  return merge(p);
}
export function trainCarGeometry() {
  const p = [boxAt(17.4, 2.9, 2.7, 0, 1.9, 0, 0xe9eef2), boxAt(17.45, 1, 2.74, 0, 2.25, 0, 0x0d1318, 0x5a4a32), boxAt(17.45, .45, 2.74, 0, .8, 0, 0x1597c4), boxAt(17, .25, 2, 0, 3.4, 0, 0xc6ccd0)];
  return merge(p);
}
export const carMaterial = () => propMaterial({ roughness: .28, metalness: .35, envMapIntensity: 1.15, name: 'car' });
