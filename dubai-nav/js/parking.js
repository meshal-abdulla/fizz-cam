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
  const m = new THREE.Mesh(merge(S), propMaterial({ roughness: .8, metalness: .05, name: 'conc' })), f = new THREE.Mesh(merge(F), propMaterial({ roughness: .95, metalness: 0, side: THREE.DoubleSide, name: 'fabric' })); for (const o of [m, f]) { o.castShadow = o.receiveShadow = true; g.add(o); }
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sh = contactShadows(cars[0].length + cars[1].length); let k = 0;
  cars.forEach((l, i) => { const o = new THREE.InstancedMesh(vehicle(i ? 'suv' : 'sedan'), PARKED, l.length); l.forEach(([x, z, h, col], j) => { q.setFromAxisAngle(Y, -h); o.setMatrixAt(j, M4.compose(v.set(x, .045, z), q, one)); o.setColorAt(j, new THREE.Color(col)); sh.setMatrixAt(k++, M4.compose(v.set(x, .075, z), q, new THREE.Vector3(5.5, 1, 2.6))); }); o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); g.add(o); }); sh.count = k; g.add(sh);
  const blocks = (x, z) => rects.some(r => { const dx = x - r.x, dz = z - r.z, u = dx * r.c + dz * r.s, w = (-dx * r.s + dz * r.c) * r.sd; return u > r.u0 && u < r.u1 && w > r.v0 && w < r.v1; });
  return { g, blocks, cars: k };
}
const PARKED = carMaterial();   // parked: the shared body material, with lamps dark
PARKED.emissiveIntensity = 0;
