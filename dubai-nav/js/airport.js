// Dubai International's concourses, after photographs: silver tubes with fin-shaped glazing, oval glass ends,
// gate towers with air bridges, and the control tower. Axes and widths follow the mapped footprints.
import * as THREE from 'three';
import { paint, merge, boxAt, strut } from './geom.js';
import { propMaterial, U } from './materials.js';

// centre x,z, direction, half length, crown height, [position along axis, sideways offset, half width]
const HALLS = [
  { n: 'B', x: 10260, z: -9512, a: .5224, L: 458, h: 40, k: [[-458, -10, 34], [-414, -11, 38], [0, 0, 47], [414, 11, 38], [458, 10, 34]] },
  { n: 'A', x: 11331, z: -8933, a: .554, L: 326, h: 40, k: [[-326, 0, 40], [-200, 0, 45], [200, 0, 45], [326, 0, 40]] },
  { n: 'C', x: 9480, z: -9985, a: .5506, L: 394, h: 27, k: [[-394, -5, 25], [-200, 0, 32], [0, 0, 34], [200, -2, 32], [394, -1, 25]] },
];
const DIP = .35, SEG = 36, BAY = 27;
const lerpK = (k, s) => { let i = 1; while (i < k.length - 1 && k[i][0] < s) i++; const [a, b] = [k[i - 1], k[i]]; let t = Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0]))); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
const section = (hw, h, j) => { const t = -DIP + (Math.PI + 2 * DIP) * j / SEG, yc = h * .36; return [Math.cos(t) * hw, yc + (h - yc) * Math.sin(t)]; };

function skins() { // one bay of cladding: colour, roughness/metalness, night glow
  const W = 512, H = 1024, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
  const [c, g] = mk(), [o, m] = mk(), [e, n] = mk(), Y = v => H * (1 - v);
  const fin = q => { q.beginPath(); q.moveTo(W * .05, Y(0)); q.bezierCurveTo(W * .1, Y(.38), W * .3, Y(.68), W * .8, Y(.8)); q.bezierCurveTo(W * .68, Y(.55), W * .68, Y(.25), W * .76, Y(0)); q.closePath(); };
  g.fillStyle = '#b4b8ba'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(70,76,80,.35)'; g.lineWidth = 2; for (let i = 0; i < 32; i++) { g.beginPath(); g.moveTo(0, i * 32); g.lineTo(W, i * 32); g.stroke(); }
  m.fillStyle = 'rgb(0,105,120)'; m.fillRect(0, 0, W, H); n.fillStyle = '#000'; n.fillRect(0, 0, W, H);
  g.save(); fin(g); g.fillStyle = '#d9dcdd'; g.lineWidth = 26; g.strokeStyle = '#d4d8da'; g.stroke(); g.clip(); const gr = g.createLinearGradient(0, H, 0, Y(.8)); gr.addColorStop(0, '#1d4a52'); gr.addColorStop(1, '#3c737b'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(12,30,34,.75)'; g.lineWidth = 3; for (let x = 0; x < W; x += 34) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } g.restore();
  fin(m); m.fillStyle = 'rgb(0,40,90)'; m.fill(); n.save(); fin(n); n.clip(); const ng = n.createLinearGradient(0, H, 0, Y(.8)); ng.addColorStop(0, '#ffd9a0'); ng.addColorStop(1, '#6d7f7c'); n.fillStyle = ng; n.fillRect(0, 0, W, H); n.strokeStyle = '#1a1206'; n.lineWidth = 3; for (let x = 0; x < W; x += 34) { n.beginPath(); n.moveTo(x, 0); n.lineTo(x, H); n.stroke(); } for (let y = 0; y < H; y += 34) { n.beginPath(); n.moveTo(0, y); n.lineTo(W, y); n.stroke(); } n.restore();
  return [c, o, e].map((q, i) => { const t = new THREE.CanvasTexture(q); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; if (i !== 1) t.colorSpace = THREE.SRGBColorSpace; return t; });
}
const night = m => { m.onBeforeRender = () => { m.emissiveIntensity = U.uNight.value * m.userData.k; }; return m; };

export function buildAirport(gates) {
  const G = new THREE.Group(), S = [], [map, orm, glow] = skins();
  const skin = night(new THREE.MeshStandardMaterial({ map, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, emissive: 0xffffff, emissiveMap: glow, emissiveIntensity: 0, side: THREE.DoubleSide })); skin.userData.k = .75;
  const ec = document.createElement('canvas'); ec.width = 512; ec.height = 256; const eg = ec.getContext('2d'); eg.fillStyle = '#28575f'; eg.fillRect(0, 0, 512, 256); eg.strokeStyle = '#9fb0b3'; eg.lineWidth = 2; for (let x = 0; x <= 512; x += 32) { eg.beginPath(); eg.moveTo(x, 0); eg.lineTo(x, 256); eg.stroke(); } for (let y = 0; y <= 256; y += 32) { eg.beginPath(); eg.moveTo(0, y); eg.lineTo(512, y); eg.stroke(); }
  const et = new THREE.CanvasTexture(ec); et.colorSpace = THREE.SRGBColorSpace; const endM = night(new THREE.MeshStandardMaterial({ map: et, roughness: .15, metalness: .5, emissive: 0xffc988, emissiveMap: et, emissiveIntensity: 0, side: THREE.DoubleSide })); endM.userData.k = 1.5;
  for (const H of HALLS) {
    const c = Math.cos(H.a), s = Math.sin(H.a), W = (u, y, v) => [H.x + c * u - s * v, y, H.z + s * u + c * v], N = Math.round(H.L * 2 / BAY), pos = [], uv = [], ix = [], M = SEG + 1, hm = Math.max(...H.k.map(q => q[2]));
    const at = u => { const [o, hw] = lerpK(H.k, u); return [o, hw, H.h * (.82 + .18 * hw / hm)]; };
    for (let i = 0; i <= N * 2; i++) { const u = -H.L + H.L * i / N, [o, hw, h] = at(u); for (let j = 0; j < M; j++) { const [v, y] = section(hw, h, j); pos.push(...W(u, y, o + v)); uv.push(i / 2, 1 - Math.abs(j / SEG * 2 - 1)); } }
    for (let i = 0; i < N * 2; i++) for (let j = 0; j < SEG; j++) { const a = i * M + j; ix.push(a, a + 1, a + M, a + 1, a + M + 1, a + M); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
    // keep normals pointing outwards so the shell is lit from the sky side
    { const n = g.attributes.normal, k = (SEG >> 1) + M * N; if (n.getY(k) < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; g.setIndex(ix); g.computeVertexNormals(); } }
    const m = new THREE.Mesh(g, skin); m.castShadow = m.receiveShadow = true; m.name = 'Concourse ' + H.n; G.add(m);
    for (const e of [-1, 1]) { // recessed oval glass end inside a silver rim
      const u = e * (H.L - 7), [o, hw, h] = at(u), P = [], V = [0, 0], I = []; P.push(...W(u, h * .45, o)); V[0] = .5; V[1] = .45;
      for (let j = 0; j < M; j++) { const [v, y] = section(hw - .3, h - .3, j); P.push(...W(u, y, o + v)); V.push(v / hw * .5 + .5, y / h); if (j) I.push(0, j, j + 1); } I.push(0, M, 1);
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(V, 2)); q.setIndex(I); q.computeVertexNormals(); G.add(new THREE.Mesh(q, endM));
      const [o2, hw2, h2] = at(e * H.L); for (let j = 0; j < SEG; j++) { const [a, b] = section(hw2, h2, j), [a2, b2] = section(hw2, h2, j + 1); S.push(strut(W(e * H.L, b, o2 + a), W(e * H.L, b2, o2 + a2), .75, 0xc3c7c9, null, 6)); }
    }
    for (let i = 0; i < N; i++) { // apron level: pale concrete with dark service openings
      const u0 = -H.L + 4 + (H.L - 4) * 2 * i / N, u1 = u0 + (H.L - 4) * 2 / N, um = (u0 + u1) / 2, [o, hw, h] = at(um), y = h * .17, p = W(um, y / 2, o);
      S.push(paint(new THREE.BoxGeometry(u1 - u0 + .3, y + 1, hw * 1.82).rotateY(-H.a).translate(p[0], p[1], p[2]), 0xb6ada0)); for (const e of [-1, 1]) for (const d of [-.25, .25]) { const q = W(um + d * BAY, 2, o + e * hw * .915); S.push(paint(new THREE.BoxGeometry(8, 3.2, .3).rotateY(-H.a).translate(...q), 0x24282b, 0x4a3318)); }
    }
  }
  for (const [x, z, a] of gates) { // gate towers and air bridges reach the parked aircraft
    const c = Math.cos(a), s = Math.sin(a), P = (f, r, y) => [x + c * f - s * r, y, z + s * f + c * r];
    const near = HALLS.some(H => { const dx = x - H.x, dz = z - H.z, u = dx * Math.cos(H.a) + dz * Math.sin(H.a), v = -dx * Math.sin(H.a) + dz * Math.cos(H.a); return Math.abs(u) < H.L + 5 && Math.abs(v) < 115; }); if (!near) continue;
    const B = (w, h, d, f, r, y, hex, gl) => { const p = P(f, r, y); S.push(paint(new THREE.BoxGeometry(w, h, d).rotateY(-a).translate(...p), hex, gl)); };
    B(8, 5, 8, 39, -15, 2.5, 0xcfc6b6); B(7.4, 9, 7.4, 39, -15, 9.5, 0x2c6268, 0x5a4a2c); B(7.8, .6, 7.8, 39, -15, 14.2, 0xc9ccce); B(.3, 1.8, 2.6, 34.9, -15, 12.6, 0xf2b81c, 0x6a4c08);
    B(14, 3, 3, 49, -15, 7, 0xd5d7d8, 0x3a2c18); S.push(strut(P(36, -14, 6.6), P(19, -4.6, 5.6), 1.6, 0xdfe1e2, null, 4)); B(1.2, 5, 1.2, 25, -8, 2.5, 0x8d9296);
  }
  { // control tower, 87 m: tapered shaft inside a cage of slender legs, beside the west end of Concourse B
    const x = 9922, z = -9818, C = (a, b, h, y, hex, gl) => S.push(paint(new THREE.CylinderGeometry(a, b, h, 24).translate(x, y + h / 2, z), hex, gl));
    C(3.6, 4.8, 60, 0, 0xb9bdc0); C(6.4, 3.8, 6, 58, 0xa9aeb1); C(6.6, 6.6, 7, 64, 0x98a4a8); C(6.8, 6.8, .8, 67, 0xd3d6d8); C(8.6, 7, 4.6, 72, 0x203a42, 0x3c4a48); C(9.2, 9.2, 1, 76.6, 0xd3d6d8); C(4, 5, 2.2, 77.6, 0xb9bdc0); C(.16, .3, 9, 79, 0x9aa0a4);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, p = (r, y) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r], R = [[11, 0], [12.5, 18], [11.6, 38], [8.6, 56], [6.6, 67]]; for (let k = 1; k < R.length; k++) S.push(strut(p(...R[k - 1]), p(...R[k]), .55, 0xe2e4e5, null, 6)); for (const [r, y] of R.slice(1, 4)) { const b = a + Math.PI / 3; S.push(strut(p(r, y), [x + Math.cos(b) * r, y - 9, z + Math.sin(b) * r], .28, 0xe2e4e5, null, 5), strut(p(r, y), [x + Math.cos(a) * 4.2, y - 6, z + Math.sin(a) * 4.2], .28, 0xe2e4e5, null, 5)); } }
  }
  const p = new THREE.Mesh(merge(S), propMaterial({ roughness: .55, metalness: .25, name: 'airport' })); p.castShadow = p.receiveShadow = true; G.add(p); return G;
}
