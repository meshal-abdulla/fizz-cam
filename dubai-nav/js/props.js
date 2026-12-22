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
    p.push(boxAt(.28, 1, .34, 0, y, z, 0x101214), boxAt(.04, 1.24, .58, .1, y, z, 0x15181a), boxAt(.05, 1.3, .64, .13, y, z, 0xd8d6cc), boxAt(.03, .22, .22, -.16, y - .3, z, 0x06210f), boxAt(.03, .22, .22, -.16, y, z, 0x2b2208), boxAt(.03, .22, .22, -.16, y + .3, z, 0x2c0808));
  }
  return merge(p);
}

// ---------- vehicles: lofted bodies, +x forward, z right ----------
const lerpK = (K, t) => { for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const a = K[i - 1], b = K[i], f = (t - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * f; } return K.at(-1)[1]; };
const smooth = (K, t, w = .05) => (lerpK(K, t - w) + 2 * lerpK(K, t) + lerpK(K, t + w)) / 4;
const SHAPES = {
  sedan: { L: 4.72, W: 1.86, top: [[-1, .66], [-.96, .98], [-.8, 1.07], [-.5, 1.3], [-.15, 1.44], [.1, 1.43], [.28, 1.27], [.5, 1.0], [.8, .85], [.95, .7], [1, .52]], belt: [[-1, .64], [-.95, .95], [-.6, 1.0], [.45, .93], [.8, .83], [.95, .68], [1, .5]], wb: [-.6, .62], r: .345 },
  suv: { L: 4.9, W: 1.96, top: [[-1, .8], [-.97, 1.2], [-.86, 1.62], [-.6, 1.76], [.05, 1.78], [.25, 1.62], [.48, 1.18], [.85, 1.05], [.96, .85], [1, .6]], belt: [[-1, .78], [-.96, 1.08], [-.6, 1.14], [.45, 1.1], [.85, 1.02], [.96, .83], [1, .58]], wb: [-.6, .62], r: .39 },
  lx: { L: 5.1, W: 1.99, box: 1, top: [[-1, 1.12], [-.975, 1.22], [-.865, 1.79], [-.6, 1.865], [0, 1.875], [.15, 1.83], [.4, 1.25], [.47, 1.2], [.88, 1.12], [.965, 1.05], [1, .92]], belt: [[-1, 1.04], [-.97, 1.17], [.38, 1.17], [.88, 1.08], [.965, 1.0], [1, .88]], wb: [-.575, .543], r: .41 },
  van: { L: 5.3, W: 1.98, top: [[-1, .9], [-.985, 1.9], [-.9, 2.08], [.35, 2.1], [.55, 1.85], [.78, 1.2], [.93, 1.02], [1, .6]], belt: [[-1, .88], [-.98, 1.2], [.55, 1.18], [.8, 1.1], [.94, .95], [1, .58]], wb: [-.6, .66], r: .37 },
};
export function vehicle(kind, { paintC = 0xffffff, roof = null, hi = false } = {}) {
  const S = SHAPES[kind], bx = !!S.box, N = bx ? 110 : hi ? 64 : 26, sw = bx ? .012 : .05, hl = S.L / 2, P = [], prof = [];
  for (let i = 0; i <= N; i++) {
    const t = -1 + 2 * i / N, top = smooth(S.top, t, sw), bl = Math.min(smooth(S.belt, t, sw), top), e = Math.abs(t);
    const w = S.W / 2 * (1 - (bx ? .1 : .22) * Math.max(0, (e - .72) / .28) ** (bx ? 3.4 : 2.2)), yb = (bx ? .33 : .2) + .14 * Math.max(0, (e - .82) / .18), cab = Math.max(0, top - bl);
    const gw = w * (.93 - (bx ? Math.min(.12, cab * .17) : Math.min(.3, cab * .52)));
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
    if (bx) { // glasshouse with body-coloured roof, black B/C pillars and a painted D pillar
      col = j === 0 ? trim : pc; glow = 0;
      if (cab > .05 && j >= 5) { if (j <= 6) col = t > -.79 && t < .39 ? (Math.abs(t + .07) < .012 || Math.abs(t + .44) < .014 || t > .2 && j === 6 ? 0x0a0b0c : glass) : pc; else if (t > .15 && t < .405) col = j === 7 ? pc : glass; else if (t < -.868) col = j === 7 ? pc : glass; else if (j === 8 && t > -.34 && t < .04) col = glass; }
    } else if (t > .9 && j === 3 || t > .93 && j === 4) { col = 0xf4f7fa; glow = 0xfff2dc; }
    if (!bx && t < -.93 && (j === 3 || j === 4)) { col = 0x8a0a0c; glow = 0xff1a12; }
    const f = sd ? [[a, b + 1, b], [a, a + 1, b + 1]] : [[a, b, b + 1], [a, b + 1, a + 1]];
    for (const q of f) { idx.push(...q); faces.push([col, glow]); }
  }
  const caps = [];                             // close the nose and tail
  for (const [i, dir] of [[0, -1], [N, 1]]) for (let j = 0; j < M - 1; j++) {
    const p = P[i][j], q = P[i][j + 1], y = j < (bx ? 1 : 3) ? 0x16181a : paintC, t = [], A = [p[0], p[1], p[2]], B = [q[0], q[1], q[2]], A2 = [p[0], p[1], -p[2]], B2 = [q[0], q[1], -q[2]];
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
    if (hi) { parts.push(cyl(S.r * .74, .02, .118, 0x2a2d31, 28)); for (let k = 0; k < (bx ? 20 : 10); k++) parts.push(paint(new THREE.BoxGeometry(bx ? .024 : .045, S.r * .68, .02).translate(0, S.r * .36, 0).rotateZ(bx ? Math.floor(k / 2) * Math.PI / 5 + (k & 1 ? .13 : -.13) : k * Math.PI / 5).translate(x, S.r, z + sd * .132), 0x9aa0a6)); }
    else parts.push(cyl(S.r * .66, .02, .115, 0x7d8388, 10));
  }
  if (bx) lxDetails(parts, S, hl, paintC, P); else for (const sd of [-1, 1]) parts.push(boxAt(.16, .11, .2, .26 * hl, S.belt[3][1] + .06, sd * (S.W / 2 + .05), hi ? 0x16181a : paintC));
  if (hi && !bx) {
    parts.push(boxAt(.02, .035, S.W * .74, -hl * .972, .93, 0, 0xb01012, 0xff1a10), boxAt(.02, .12, .5, -hl * .985, .62, 0, 0xe8e8e4),
      boxAt(.05, .1, S.W * .72, -hl * .955, .3, 0, 0x0c0d0e));
    for (const sd of [-1, 1]) for (const x of [-.02, -.36]) parts.push(boxAt(.2, .022, .012, x * hl + .5, .84, sd * (S.W / 2 - .012), 0x8b9095));
  }
  return merge(parts);
}
// Lexus LX 600 (2025): spindle grille, L-shaped lamps, full-width rear light bar, roof rails, side steps
function lxDetails(p, S, hl, grey, P) {
  const at = (t, j, sd) => { const q = P[Math.round((t + 1) / 2 * (P.length - 1))][j]; return [q[0], q[1], sd * (q[2] + .008)]; };
  const flat = (pts, d, x, hex, glow) => { const s = new THREE.Shape(pts.map(q => new THREE.Vector2(...q))); return paint(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x, 0, 0), hex, glow); };
  const half = y => y > .78 ? .37 + (y - .78) * .5 : .37 + (.78 - y) * .72, ol = o => [[-half(.42) - o, .42 - o], [half(.42) + o, .42 - o], [half(.78) + o, .78], [half(1.02) + o, 1.02 + o], [-half(1.02) - o, 1.02 + o], [-half(.78) - o, .78]];
  p.push(flat(ol(.022), .1, hl - .09, 0xaeb3b7), flat(ol(0), .1, hl - .08, 0x08090a));
  for (let i = 0; i < 9; i++) { const y = .465 + i * .065; p.push(boxAt(.035, .036, half(y) * 2 + .02, hl + .03, y, 0, 0xb9bfc3)); }
  p.push(boxAt(.26, .27, 1.74, hl - .16, .46, 0, grey), boxAt(.3, .07, 1.66, hl - .12, .34, 0, 0x17191b), boxAt(.03, .035, 1.2, hl + .035, .365, 0, 0x9ba0a4));
  p.push(paint(new THREE.TorusGeometry(.075, .011, 6, 24).scale(1.25, .9, 1).rotateY(Math.PI / 2).translate(hl + .045, .8, 0), 0xd5dadd), boxAt(.02, .07, .012, hl + .045, .8, .02, 0xd5dadd), boxAt(.02, .012, .06, hl + .045, .77, -.01, 0xd5dadd));
  p.push(boxAt(.02, .19, .64, -hl - .004, .74, 0, 0x2b2e32), boxAt(.03, .02, .66, -hl - .012, .845, 0, 0xb4b9bd),
    boxAt(.03, .125, 1.8, -hl - .006, 1.0, 0, 0x2a0507, 0x1a0202), boxAt(.024, .05, 1.8, -hl - .02, 1.012, 0, 0xff1a14, 0xe00300),
    boxAt(.12, .13, 1.76, -hl + .01, .54, 0, grey), boxAt(.16, .12, 1.7, -hl + .04, .42, 0, 0x121416), flat([[-.66, .37], [.66, .37], [.52, .485], [-.52, .485]], .03, -hl - .07, 0xa4a9ad),
    boxAt(.34, .035, 1.36, -hl * .855, 1.82, 0, grey), boxAt(.012, .012, .5, -hl * .985, 1.27, .18, 0x0b0c0d));
  for (const sd of [-1, 1]) {
    const M = pts => pts.map(([z, y]) => [-sd * z, y]);
    p.push(flat(M([[.5, .9], [.88, .915], [.885, 1.025], [.56, .985]]), .06, hl - .045, 0x2b3238), ...[.6, .69, .78].map(z => boxAt(.02, .045, .06, hl + .014, .955 + (z - .6) * .1, sd * z, 0xcfd8de, 0x6a6458)), flat(M([[.5, .895], [.87, .905], [.87, .92], [.5, .912]]), .066, hl - .045, 0xf2f6f8, 0xffffff),
      strut(at(.17, 7, sd), at(-.56, 7, sd), .011, 0xc3c8cb, null, 5), strut(at(-.56, 7, sd), at(-.6, 6, sd), .013, 0xc3c8cb, null, 5), strut(at(-.6, 6, sd), at(-.645, 5, sd), .013, 0xc3c8cb, null, 5), ...[-.07, -.44].flatMap(t => [strut(at(t, 5, sd), at(t, 6, sd), .012, 0x2f3439, null, 5), strut(at(t, 6, sd), at(t, 7, sd), .012, 0x2f3439, null, 5)]), boxAt(.08, .3, .22, hl - .08, .56, sd * .78, 0x0e1012), boxAt(.03, .05, .15, hl - .03, .46, sd * .78, 0xf4f7fa, 0xffe9c8));
    p.push(boxAt(.34, .125, .03, 0, 0, 0, 0x2a0507, 0x1a0202).rotateY(-.2 * sd).translate(-hl + .155, 1.0, sd * .925), boxAt(.34, .05, .03, 0, 0, 0, 0xff1a14, 0xe00300).rotateY(-.2 * sd).translate(-hl + .155, 1.012, sd * .933),
      paint(new THREE.ExtrudeGeometry(new THREE.Shape([[.42, .985], [.9, .9], [.9, 1.06], [.42, 1.06]].map(q => new THREE.Vector2(...q))), { depth: .03, bevelEnabled: false }).rotateY(Math.PI / 2).scale(1, 1, -sd).translate(-hl - .03, 0, 0), 0x4a0709, 0x3a0202), boxAt(.024, .13, .045, -hl - .02, .93, sd * .87, 0xff1a14, 0xe00300), boxAt(.024, .035, .2, -hl - .02, .885, sd * .79, 0xff1a14, 0xe00300), boxAt(.02, .04, .24, -hl - .055, .55, sd * .72, 0x7a0d10, 0x400606));
    p.push(boxAt(2.05, .045, .05, -hl * .32, 1.93, sd * .72, 0xb4b9bd)); for (const x of [-1.8, -.82, .18]) p.push(boxAt(.12, .07, .05, x, 1.885, sd * .72, 0x888d91));
    p.push(boxAt(1.9, .055, .2, -.05, .37, sd * .98, 0x15171a), boxAt(2.96, .02, .012, -.52, 1.165, sd * .935, 0xc3c8cb));
    for (const x of [.98, -.18, -1.1]) p.push(boxAt(.012, .66, .006, x, .8, sd * .997, 0x2c2f32)); for (const x of [-.0, -.95]) p.push(boxAt(.22, .032, .03, x, 1.02, sd * 1.0, 0xc3c8cb));
    p.push(paint(new THREE.SphereGeometry(1, 18, 12).scale(.1, .085, .13).translate(.82, 1.25, sd * 1.09), grey), boxAt(.05, .03, .14, .83, 1.18, sd * .99, 0x15171a), paint(new THREE.SphereGeometry(1, 16, 10).scale(.02, .066, .105).translate(.73, 1.25, sd * 1.09), 0x5b6670));
    for (const w of S.wb) for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI, r = S.r + .075; p.push(paint(new THREE.BoxGeometry(.16, .05, .05).rotateZ(a + Math.PI / 2).translate(w * hl + Math.cos(a) * r, S.r + Math.sin(a) * r, sd * .985), grey)); }
  }
}
export function lexusLX() {
  const m = new THREE.Mesh(vehicle('lx', { paintC: 0x666b70, roof: 0x666b70, hi: true }), propMaterial({ roughness: .3, metalness: .5, envMapIntensity: 1.25, name: 'lexus' })); m.castShadow = m.receiveShadow = true;
  const label = (w, h, x, y, z, draw) => { const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); draw(c.getContext('2d'), c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(-Math.PI / 2).translate(x, y, z), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2 })); m.add(q); };
  const text = (s, sp) => (g, w, h) => { g.fillStyle = '#e4e8ea'; g.font = `600 ${h * .9}px Arial,sans-serif`; g.textBaseline = 'middle'; [...s].forEach((ch, i) => { g.textAlign = 'center'; g.fillText(ch, w * (i + .5) / s.length * sp + w * (1 - sp) / 2, h * .55); }); };
  label(.72, .075, -2.572, .905, 0, text('LEXUS', 1)); label(.26, .05, -2.572, .8, .6, text('LX600', 1));
  // Dubai private plate, long format: code letter, Dubai mark, number
  const plate = (g, w, h) => {
    g.fillStyle = '#f7f7f4'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 10); g.fill(); g.strokeStyle = '#15181a'; g.lineWidth = 3; g.stroke(); g.fillStyle = '#101214'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 ${h * .8}px "Arial Narrow",Arial,sans-serif`; g.fillText('Q', w * .1, h * .55); g.font = `700 ${h * .8}px Arial,sans-serif`; g.fillText('89990', w * .66, h * .55, w * .6);
    g.font = `700 ${h * .46}px Arial,sans-serif`; g.fillText('دبي', w * .26, h * .32); g.font = `700 ${h * .27}px Arial,sans-serif`; g.fillText('DUBAI', w * .26, h * .76);
  };
  label(.52, .11, -2.58, .74, 0, plate); label(.52, .11, -2.64, .5, 0, plate); const f = m.children.at(-1); f.rotation.y = Math.PI;
  return m;
}
// soft occlusion under a vehicle: this is what visually plants it on the road
export function contactShadows(n) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.filter = 'blur(6px)'; g.fillStyle = '#000'; for (let i = 0; i < 2; i++) g.fillRect(13, 10, 102, 44);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: .82, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -60 }), n);
  m.frustumCulled = false; m.renderOrder = 7; m.count = 0; return m;
}
export function airlinerGeometry() {
  const w = 0xf1f2f2, p = [], cy = (a, b, l, x, y, z, hex) => p.push(paint(new THREE.CylinderGeometry(a, b, l, 18).rotateZ(-Math.PI / 2).translate(x, y, z), hex));
  cy(3, 3, 44, 2, 5.4, 0, w); cy(.9, 3, 17, -28.5, 6.1, 0, w); p[1].applyMatrix4(new THREE.Matrix4()); p.push(paint(new THREE.SphereGeometry(3, 18, 12).scale(2.4, 1, 1).translate(24, 5.4, 0), w), boxAt(1.6, .7, 3.2, 29, 6.4, 0, 0x14181c));
  p[1] = paint(new THREE.CylinderGeometry(3, .7, 17, 18).rotateZ(-Math.PI / 2).translate(-28.5, 5.9, 0), w);
  const wing = (pts, t, tf, hex) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(...q))), { depth: t, bevelEnabled: false }); tf(g); p.push(paint(g, hex)); };
  for (const s of [-1, 1]) { wing([[8, 2 * s], [-4, 2 * s], [-15, 31 * s], [-11.5, 31 * s]], .5, g => g.rotateX(Math.PI / 2).translate(0, 4.6, 0), 0xd5d9dc); wing([[-29, 1 * s], [-35, 1 * s], [-38, 10 * s], [-35.5, 10 * s]], .3, g => g.rotateX(Math.PI / 2).translate(0, 7, 0), 0xd5d9dc);
    cy(1.7, 1.4, 5.5, 4, 2.7, s * 10, 0xe4e6e7); cy(1.45, 1.45, .1, 6.8, 2.7, s * 10, 0x15181b); p.push(boxAt(42, .55, .06, 2, 6.2, s * 2.92, 0x1c2227, 0x6a5a40)); }
  [0xc4202b, 0x15171a, 0xf2f2f0, 0x157a45].forEach((hex, i) => { const e = (t, y) => [(y > 7 ? -34.5 : -27) + ((y > 7 ? -39 : -36) - (y > 7 ? -34.5 : -27)) * t, y]; wing([e(i / 4, 7), e((i + 1) / 4, 7), e((i + 1) / 4, 18), e(i / 4, 18)], .5, g => g.translate(0, 0, -.25), hex); });
  for (const [x, z] of [[21, 0], [-2, 5], [-2, -5]]) p.push(boxAt(1.4, 1.6, 1, x, .8, z, 0x1a1c1e), boxAt(.4, 2.4, .4, x, 2.2, z, 0x9a9fa3));
  return merge(p);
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
