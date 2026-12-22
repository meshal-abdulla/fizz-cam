// Shaded car park along the service road beside the hospital: marked bays, fabric canopies on steel posts, parked cars.
// It follows the mapped service road from the tennis courts round the corner toward Raffles.
import * as THREE from 'three';
import { paint, merge, boxAt, strut } from './geom.js';
import { propMaterial } from './materials.js';
import { vehicle, carMaterial, contactShadows } from './props.js';
const LINES = [[6094, -7587, 6166, -7576.4], [6207.6, -7516, 6198.6, -7469]], HW = 2.7, BAY = 2.65, DEEP = 5.1;
const BLOCK = [[6075.8, -7576], [6080, -7576.5], [6125.4, -7569], [6130, -7571], [6145.4, -7568.3], [6193, -7502.3], [6182, -7428], [6167, -7431], [6174.6, -7497.5], [6164, -7513], [6146, -7540], [6135.6, -7551], [6119, -7551], [6115.5, -7554.4], [6077, -7561]]; // hospital wing behind the bays
const COL = [0xf2f2f0, 0xf2f2f0, 0xe4e4e0, 0x141618, 0x9ea3a7, 0xb9bdc0, 0x54595d, 0x7a1518, 0x1c3354, 0xc8b894, 0x3a3f43];
const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const rnd = n => { n = Math.sin(n * 91.7) * 43758.5453; return n - Math.floor(n); };

export function buildParking(G) {
  const g = new THREE.Group(), S = [], F = [], cars = [[], []], rects = []; let id = 0; g.name = 'parking';
  for (const [x0, z0, x1, z1] of LINES) {
    const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0), c = Math.cos(a), s = Math.sin(a), n = Math.floor(L / BAY);
    for (const sd of [-1, 1]) {
      const P = (u, v) => [x0 + c * u - s * v * sd, z0 + s * u + c * v * sd], ok = i => [0, .5, 1].every(f => [HW + .5, HW + 2.8, HW + DEEP + .5].every(v => { const [x, z] = P((i + f) * BAY, v); return !G.onRoad(x, z, .35, -1) && !inside(BLOCK, x, z); }));
      let run = []; const flush = () => { if (run.length > 1) lot(run); run = []; }; for (let i = 0; i < n; i++) ok(i) ? run.push(i) : flush(); flush();
      function lot(r) {
        const box = (w, h, d, u, v, y, hex) => { const p = P(u, v); S.push(paint(new THREE.BoxGeometry(w, h, d).rotateY(-a).translate(p[0], y, p[1]), hex)); }, u0 = r[0] * BAY, u1 = (r.at(-1) + 1) * BAY, um = (u0 + u1) / 2;
        box(u1 - u0, .05, DEEP + .5, um, HW + .2 + DEEP / 2, .02, 0x57565a); box(u1 - u0 + .6, .16, .22, um, HW + DEEP + .55, .08, 0xb8b2a6); rects.push({ x: x0, z: z0, c, s, sd, u0: u0 - .5, u1: u1 + .5, v0: HW - .6, v1: HW + DEEP + .9 });
        for (const i of [...r, r.at(-1) + 1]) box(.1, .02, DEEP, i * BAY, HW + .2 + DEEP / 2, .05, 0xe8e6df);
        for (let q = 0; q < r.length; q += 3) { // one canopy over three bays: fabric held up at the back, reaching over the cars
          const k = Math.min(3, r.length - q), a0 = r[q] * BAY + .06, a1 = (r[q] + k) * BAY - .06, N = 8, M = 5, V = [], I = [], y = (u, v) => 2.62 + .5 * v + .34 * Math.sin(v * Math.PI) - .22 * Math.sin(u * Math.PI) * (1 - v * .6);
          for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const p = P(a0 + (a1 - a0) * i / N, HW + .1 + (DEEP + .3) * j / M); V.push(p[0], y(i / N, j / M), p[1]); if (i && j) { const b = i * (M + 1) + j; I.push(b, b - 1, b - M - 2, b, b - M - 2, b - M - 1); } }
          const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); f.setIndex(I); f.computeVertexNormals(); F.push(paint(f, 0xe6dcc4));
          for (const u of [a0 + .1, a1 - .1]) { const b = P(u, HW + DEEP + .3), t = P(u, HW + .15); S.push(paint(new THREE.CylinderGeometry(.075, .09, 3.1, 8).translate(b[0], 1.55, b[1]), 0xd9d6cc), strut([b[0], 3.05, b[1]], [t[0], 2.62, t[1]], .05, 0xd9d6cc, null, 6), strut([b[0], 1.9, b[1]], [(b[0] * 1.3 + t[0] * .7) / 2, 2.98, (b[1] * 1.3 + t[1] * .7) / 2], .04, 0xd9d6cc, null, 6)); }
          for (const v of [0, 1]) { const A = P(a0, HW + .1 + (DEEP + .3) * v), B = P(a1, HW + .1 + (DEEP + .3) * v); S.push(strut([A[0], y(0, v), A[1]], [B[0], y(1, v), B[1]], .045, 0xd9d6cc, null, 5)); }
        }
        for (const i of r) { const h = ++id; if (rnd(h) > .84) continue; const p = P((i + .5) * BAY, HW + .3 + 2.5 + rnd(h + .3) * .2), out = rnd(h + .6) < .25 ? Math.PI : 0; cars[rnd(h + .1) < .55 ? 1 : 0].push([p[0], p[1], a + sd * Math.PI / 2 + out + (rnd(h + .9) - .5) * .04, COL[rnd(h + .4) * COL.length | 0]]); }
      }
    }
  }
  const sign = gymParking(S, cars, rects); g.add(sign);
  const m = new THREE.Mesh(merge(S), propMaterial({ roughness: .8, metalness: .05, name: 'conc' })), f = new THREE.Mesh(merge(F), propMaterial({ roughness: .95, metalness: 0, side: THREE.DoubleSide, name: 'fabric' })); for (const o of [m, f]) { o.castShadow = o.receiveShadow = true; g.add(o); }
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sh = contactShadows(cars[0].length + cars[1].length); let k = 0;
  cars.forEach((l, i) => { const o = new THREE.InstancedMesh(vehicle(i ? 'suv' : 'sedan'), PARKED, l.length); l.forEach(([x, z, h, col], j) => { q.setFromAxisAngle(Y, -h); o.setMatrixAt(j, M4.compose(v.set(x, .045, z), q, one)); o.setColorAt(j, new THREE.Color(col)); sh.setMatrixAt(k++, M4.compose(v.set(x, .075, z), q, new THREE.Vector3(5.5, 1, 2.6))); }); o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); g.add(o); }); sh.count = k; g.add(sh);
  const blocks = (x, z) => rects.some(r => { const dx = x - r.x, dz = z - r.z, u = dx * r.c + dz * r.s, w = (-dx * r.s + dz * r.c) * r.sd; return u > r.u0 && u < r.u1 && w > r.v0 && w < r.v1; });
  return { g, blocks, cars: k };
}
// Pharaohs' Club members' car park: under the Pyramids building, open to the drive on its right just before the gold roundabout.
// Same frame as GYM in tools/build_city.py: u along the drive, v to its right.
function gymParking(S, cars, rects) {
  const x0 = 6003.3, z0 = -7461.8, a = Math.atan2(-58.1, -50.1), c = Math.cos(a), s = Math.sin(a), P = (u, v) => [x0 + c * u - s * v, z0 + s * u + c * v], U0 = 7, U1 = 72, V0 = 3.6, V1 = 16.7, IN = [9.5, 16.5], OUT = [62.5, 69.5];
  const box = (w, h, d, u, v, y, hex, glow) => { const p = P(u, v); S.push(paint(new THREE.BoxGeometry(w, h, d).rotateY(-a).translate(p[0], y, p[1]), hex, glow)); }, um = (U0 + U1) / 2;
  box(U1 - U0, .04, V1 - V0, um, (V0 + V1) / 2, .025, 0x8b8a86); for (const [p, q] of [IN, OUT]) box(q - p, .04, 1.4, (p + q) / 2, 3.1, .03, 0x77767a);   // painted concrete, dropped kerbs at both gates
  box(U1 - U0, 5, .12, um, V1 + .1, 2.5, 0xd9cdb2); box(U1 - U0, .3, .06, um, V1, 1.1, 0x9b7a2c);
  const post = (u, v) => { box(.5, 5, .5, u, v, 2.5, 0xd9cdb2); box(.64, .3, .64, u, v, 4.8, 0xc9a24a); box(.54, .9, .54, u, v, .5, 0x1d1d1f); box(.56, .22, .56, u, v, .62, 0xf0c020); };
  // one row of bays on each side of a single lane; the side to the drive is open, with columns only
  const row = (b0, n, v0, seed, nose) => { for (let i = 0; i <= n; i++) box(.1, .02, 4.8, b0 + i * W, v0 + 2.4, .055, 0xf2f0e8);
    for (let i = 0; i < n; i++) { box(1.7, .1, .16, b0 + (i + .5) * W, nose < 0 ? v0 + .45 : v0 + 4.35, .1, 0xe8c12a); if (rnd(i + seed) > .84) continue; cars[rnd(i + seed + .3) < .62 ? 1 : 0].push([...P(b0 + (i + .5) * W, v0 + 2.45), a + (rnd(i + seed + .6) < .3 ? -nose : nose) * Math.PI / 2, COL[rnd(i + seed + 1.4) * COL.length | 0]]); } };
  const W = 2.72, FA = 17.6, NF = 16, BA = 8.3; row(FA, NF, V0, 700.2, -1); row(BA, 23, V1 - 4.85, 400.2, 1);
  // the front to the courtyard is open: the car park runs out to it under a high ceiling
  box(10.4, .04, 13.1, 1.8, 12.35, .024, 0x8b8a86); box(.5, .05, 13.1, -3.6, 12.35, .03, 0xb9b1a0); row(-3.1, 3, 13.95, 512.9, 1); box(10.6, 10.1, .1, 1.7, 18.82, 5.05, 0x83847f); box(9.9, 10.1, .1, 2, 5.88, 5.05, 0x83847f); box(.1, 5.15, 13, 6.93, 12.35, 7.6, 0x83847f); box(10.6, .3, .06, 1.7, 18.74, 1.1, 0xf0c020); box(10.5, .05, 13, 1.75, 12.35, 10.16, 0x6d6e6a); for (const v of [9.5, 14]) box(1.5, .07, .16, 2, v, 10.12, 0xffffff, 0xfff3da); rects.push({ x: x0, z: z0, c, s, sd: 1, u0: -5, u1: 7, v0: 5.8, v1: 18.9 });
  for (let i = 0; i <= NF; i += 4) post(FA + i * W, V0 + .45); for (const u of [U0 + .3, U1 - .3]) post(u, V0 + .45); for (let i = 4; i < 23; i += 4) post(BA + i * W, V1 - .3);
  for (const [p, q] of [IN, OUT]) { // barrier gate: kiosk, housing, striped arm
    const g0 = p + .9, v = V0 + .5; box(.75, 1.1, .5, g0, v, .6, 0xe9e9e6); box(.79, .12, .54, g0, v, 1.18, 0x1f5fc4); for (let k = 0; k < 9; k++) box(.52, .11, .06, g0 + .6 + k * .52, v - .05, 1, k % 2 ? 0xc8202b : 0xf6f6f2, k % 2 ? 0x601010 : null); box(.1, 1, .1, g0 + 5.1, v, .5, 0x2a2c2f);
    box(.36, 1.35, .3, p + .5, v - .9, .7, 0x2a2c2f); box(.3, .3, .32, p + .5, v - .9, 1.15, 0x4fa3ff, 0x2f6fc0); }
  for (let u = 11; u < U1 - 2; u += 5) box(1.5, .07, .16, u, 10, 4.94, 0xffffff, 0xfff3da); // strip lights
  for (const u of [22, 40, 56]) { const p = P(u, 10.1); S.push(paint(new THREE.BoxGeometry(1.6, .02, .16).rotateY(-a).translate(p[0], .055, p[1]), 0xf2f0e8)); for (const k of [-1, 1]) { const q = P(u + .55, 10.1 + k * .28); S.push(paint(new THREE.BoxGeometry(.8, .02, .16).rotateY(-a + k * .7).translate(q[0], .055, q[1]), 0xf2f0e8)); } }
  { // mall car park facing it on the left: walled off from the drive, seen only through the opening at its exit barrier
    const A0 = 10, A1 = 66, D = -30.1, E0 = 11, E1 = 17.6, F = 18.8, n = 17; box(A1 - A0, .04, 25.8, (A0 + A1) / 2, -17.2, .025, 0x85847f); box(8, .04, 1.3, 14.4, -3.8, .02, 0x85847f); box(E1 - E0, .04, 1.4, (E0 + E1) / 2, -3.1, .03, 0x77767a);
    row(F, n, -9.3, 900.2, 1); row(F, n, -19.3, 930.7, -1); row(F - 3 * W, n + 3, D + .1, 960.4, -1);
    for (let i = 0; i <= n; i += 4) post(F + i * W, -19.5); for (const u of [A0 + .7, 18.15]) post(u, -4);
    const v = -4.3, g0 = E1 - .5; box(.75, 1.1, .5, g0, v, .6, 0xe9e9e6); box(.79, .12, .54, g0, v, 1.18, 0x1f5fc4); for (let k = 0; k < 9; k++) box(.52, .11, .06, g0 - .6 - k * .52, v + .05, 1, k % 2 ? 0xc8202b : 0xf6f6f2, k % 2 ? 0x601010 : null); box(.1, 1, .1, g0 - 5.1, v, .5, 0x2a2c2f);
    box(.36, 1.35, .3, E1 - .2, v - 2.6, .7, 0x2a2c2f); box(.3, .3, .32, E1 - .2, v - 2.6, 1.15, 0x4fa3ff, 0x2f6fc0);
    for (let u = 14; u < A1 - 2; u += 6) for (const w of [-11.6, -22.3]) box(1.5, .07, .16, u, w, 4.94, 0xffffff, 0xfff3da);
    rects.push({ x: x0, z: z0, c, s, sd: -1, u0: A0, u1: A1, v0: 3.9, v1: 30 }, { x: x0, z: z0, c, s, sd: -1, u0: E0, u1: E1, v0: 2, v1: 6 }); }
  rects.push({ x: x0, z: z0, c, s, sd: 1, u0: U0, u1: U1, v0: V0 + .1, v1: V1 }); for (const [p, q] of [IN, OUT]) rects.push({ x: x0, z: z0, c, s, sd: 1, u0: p, u1: q, v0: 2, v1: 6 });
  const g = new THREE.Group(), face = (w, h, u, v, y, dir, draw) => { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024 * h / w; draw(cv.getContext('2d'), 1024, cv.height); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .35, roughness: .6 })), p = P(u, v); m.rotation.y = Math.PI / 2 - dir; m.position.set(p[0], y, p[1]); g.add(m); };
  const pbox = (x, w, h, r) => { x.fillStyle = '#1f5fc4'; x.fillRect(r[0], r[1], r[2], r[2]); x.fillStyle = '#fff'; x.font = `700 ${r[2] * .82}px Arial`; x.textAlign = 'center'; x.fillText('P', r[0] + r[2] / 2, r[1] + r[2] * .8); };
  const name = (x, w, h) => { x.fillStyle = '#16181b'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c9a24a'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20); pbox(x, w, h, [32, h * .18, h * .64]); x.fillStyle = '#e8c674'; x.textAlign = 'center'; const m = (w + h * .75) / 2; x.font = `700 ${h * .3}px "Times New Roman",serif`; x.fillText('نادي الفراعنة', m, h * .4); x.font = `700 ${h * .29}px "Times New Roman",serif`; x.fillText('PHARAOHS’ CLUB', m, h * .78, w - h - 40); };
  face(5.4, .98, (IN[0] + IN[1]) / 2, 2.93, 5.6, a - Math.PI / 2, name);                                       // above the gateway, facing the drive
  face(3.6, .9, 14.3, -2.93, 5.6, a + Math.PI / 2, (x, w, h) => { x.fillStyle = '#0d6b3c'; x.fillRect(0, 0, w, h); x.strokeStyle = '#fff'; x.lineWidth = 8; x.strokeRect(10, 10, w - 20, h - 20); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${h * .52}px Arial`; x.fillText('EXIT', w * .3, h * .53); x.fillText('مخرج', w * .72, h * .48); });
  return g;
}
const PARKED = carMaterial();   // parked: the shared body material, with lamps dark
PARKED.emissiveIntensity = 0;
