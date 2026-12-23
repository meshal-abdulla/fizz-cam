// The cars you can choose to drive. Each new one is a lofted body in metres (+x forward, y up, z right) whose
// side, top, tail and nose are painted from drawings made here, after photographs and published dimensions.
import * as THREE from 'three';
import { paint, merge, boxAt } from './geom.js';
import { propMaterial, U } from './materials.js';
import { lexusLX, plate } from './props.js';

// L and W are the space the car takes in traffic, mirrors partly included
export const CARS = [
  { id: 'lx', name: 'Lexus LX 600', note: 'Grey', dot: '#666b70', L: 5.12, W: 2.2, build: lexusLX },
  { id: 'eqs', name: 'Mercedes EQS', note: 'White', dot: '#f4f5f5', L: 5.24, W: 2.12, build: () => build(EQS) },
  { id: 'patrol', name: 'Nissan Patrol', note: 'White', dot: '#f4f5f5', L: 5.24, W: 2.24, build: () => build(PATROL) },
  { id: 'modely', name: 'Tesla Model Y', note: 'White', dot: '#f4f5f5', L: 4.82, W: 2.12, build: () => build(MODELY) },
  { id: 'cyber', name: 'Tesla Cybertruck', note: 'Black', dot: '#15171a', L: 5.7, W: 2.24, build: () => build(CYBER) },
];

const lerp = (K, x) => { if (x <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (x <= K[i][0]) { const a = K[i - 1], b = K[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return K.at(-1)[1]; };
const soft = (K, x, w) => w ? [-1, -.6, 0, .6, 1].reduce((s, k, i) => s + lerp(K, x + k * w) * [1, 2, 3, 2, 1][i], 0) / 9 : lerp(K, x);
const step = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const WHITE = '#eceeee', HS = 2.1, GLASS = '#0d1216';

// ---------- drawing in metres ----------
class Sheet { // a colour canvas and a glow canvas that share one metric frame
  constructor(w, h, px, x0, flip, base) {
    this.k = px / w; this.w = w; this.h = h; this.x0 = x0; this.f = flip ? -1 : 1; this.c = document.createElement('canvas'); this.c.width = px; this.c.height = Math.round(h * this.k); this.e = document.createElement('canvas'); this.e.width = this.c.width >> 1; this.e.height = this.c.height >> 1;
    this.g = this.c.getContext('2d'); this.q = this.e.getContext('2d'); this.g.fillStyle = base; this.g.fillRect(0, 0, px, this.c.height); this.q.fillStyle = base === WHITE ? '#453f39' : '#0b0b0c'; this.q.fillRect(0, 0, px, this.c.height);   // paint picks up a little street light at night
    this.g.setTransform(this.k * this.f, 0, 0, -this.k, -x0 * this.k * this.f + (flip ? 0 : 0), this.c.height); this.q.setTransform(this.k / 2 * this.f, 0, 0, -this.k / 2, -x0 * this.k / 2 * this.f, this.e.height);
  }
  path(g, p, open) { g.beginPath(); p.forEach((v, i) => i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1])); if (!open) g.closePath(); }
  fill(p, hex, glow) { this.path(this.g, p); this.g.fillStyle = hex; this.g.fill(); this.path(this.q, p); this.q.fillStyle = glow || '#000'; this.q.fill(); }
  line(p, w, hex, glow, close) { for (const [g, s] of [[this.g, hex], [this.q, glow]]) if (s) { this.path(g, p, !close); g.lineWidth = w; g.lineJoin = 'round'; g.strokeStyle = s; g.stroke(); } }
  disc(x, y, r, hex) { this.q.beginPath(); this.q.arc(x, y, r, 0, 7); this.q.fillStyle = '#000'; this.q.fill(); this.g.beginPath(); this.g.arc(x, y, r, 0, 7); this.g.fillStyle = hex; this.g.fill(); }
  ring(x, y, r, w, hex) { this.g.beginPath(); this.g.arc(x, y, r, 0, 7); this.g.lineWidth = w; this.g.strokeStyle = hex; this.g.stroke(); }
  box(x, y, w, h, hex, glow) { this.fill([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], hex, glow); }
  text(s, x, y, h, w, hex, font = '600 100px Arial,sans-serif') { const g = this.g; g.save(); g.translate(x, y); g.scale(this.f, -1); g.font = font; const m = g.measureText(s).width; g.scale(w / m, h / 72); g.fillStyle = hex; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, 4); g.restore(); }
  plate(x, y, w = .52, h = .115) { for (const g of [this.g, this.q]) { g.save(); g.translate(x, y); g.scale(this.f, -1); g.scale(w / 1024, h / 226); g.translate(-512, -113); plate(g, 1024, 226); if (g === this.q) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, 1024, 226); } g.restore(); } }
  map(material) { const T = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }; return new THREE.MeshStandardMaterial({ map: T(this.c), emissive: 0xffffff, emissiveMap: T(this.e), side: THREE.DoubleSide, ...material }); }
}
const both = f => { f(1); f(-1); }, mir = (p, s) => p.map(([x, y]) => [x * s, y]);

// ---------- bodies ----------
function loft(S) { // smooth body: sections along x, closed by a rounded tail and nose; returns triangles sorted by drawing
  const hl = S.L / 2 - S.crown, N = 96, rows = [], U1 = [0, .04, .12, .24, .38, .52, .66, .78, .88, .95, 1], U2 = [.12, .3, .5, .72, .93], U3 = [.985, .94, .84, .68, .48, .24, 0], cut = U1.length + U2.length, wEnd = {};
  const half = e => S.W / 2 * (1 - S.taper[0] * Math.max(0, (e - S.taper[1]) / (1 - S.taper[1])) ** S.taper[2]);
  const end = (x, y, z, t) => { const s = Math.sign(t), k = step(.72, 1, Math.abs(t)), w = half(1); return x + s * k * (lerp(s < 0 ? S.tail : S.nose, y) + S.crown * (1 - Math.min(1, z * z / w / w))); };
  S.sec = x => { const t = x / hl, w = half(Math.abs(t)), top = soft(S.top, x, S.soft), bl = Math.min(soft(S.belt, x, S.soft), top - .015), cab = top - bl; return { w, top, bl, cab, gw: w * (.94 - Math.min(S.lean[0], cab * S.lean[1])) }; };
  for (let i = 0; i <= N; i++) {
    const t = -1 + 2 * i / N, x = t * hl, { w, top, bl, cab, gw } = S.sec(x), yb = S.yb + .1 * step(.8, 1, Math.abs(t)), r = [];
    for (const u of U1) r.push([yb + (bl - yb) * u, w * (u < .38 ? .92 + .08 * step(0, .38, u) : 1 - .06 * step(.5, 1.05, u) * 1.06)]);
    for (const u of U2) r.push([bl + cab * u, w * .94 + (gw - w * .94) * u ** 1.12]);
    const ye = bl + cab * .93; for (const f of U3) r.push([ye + (top - ye) * (1 - f ** 3.2), gw * f]);
    rows.push(r.map(([y, z]) => [end(x, y, z, t), y, z]));
  }
  const pos = [], idx = [], grp = [], M = rows[0].length, V = (i, j, s) => (s * (N + 1) + i) * M + j;
  for (const s of [1, -1]) for (const r of rows) for (const q of r) pos.push(q[0], q[1], q[2] * s);
  const tri = (a, b, c, g) => { idx.push(a, b, c); grp.push(g); };
  for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) for (let j = 0; j < M - 1; j++) {
    const t = -1 + 2 * (i + .5) / N, a = V(i, j, s), b = V(i + 1, j, s), c = V(i + 1, j + 1, s), d = V(i, j + 1, s), g = j >= cut - 1 ? 'top' : t < -S.wrap ? 'rear' : t > S.wrap ? 'front' : 'side';
    if (s) { tri(a, c, b, g); tri(a, d, c, g); } else { tri(a, b, c, g); tri(a, c, d, g); }
  }
  for (const [i, t, g] of [[0, -1, 'rear'], [N, 1, 'front']]) { // the end faces, sharing their rim with the body so the corners shade round
    const K = 12, line = []; for (let j = 0; j < M; j++) { const p = rows[i][j], l = [V(i, j, 0)]; for (let k = 1; k < K; k++) { const z = p[2] * (1 - 2 * k / K); l.push(pos.length / 3); pos.push(end(t * hl, p[1], z, t), p[1], z); } l.push(V(i, j, 1)); line.push(l); }
    for (let j = 0; j < M - 2; j++) for (let k = 0; k < K; k++) { const a = line[j][k], b = line[j][k + 1], c = line[j + 1][k + 1], d = line[j + 1][k]; if (t > 0) { tri(a, b, c, g); tri(a, c, d, g); } else { tri(a, c, b, g); tri(a, d, c, g); } }
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setIndex(idx); G.computeVertexNormals();
  const n = G.attributes.normal; for (let i = 0; i <= N; i++) for (let s = 0; s < 2; s++) { const k = V(i, M - 1, s), l = Math.hypot(n.getX(k), n.getY(k)) || 1; n.setXYZ(k, n.getX(k) / l, n.getY(k) / l, 0); }
  return { pos, nor: n.array, idx, grp };
}
function facets(S) { // flat steel panels: list of [drawing, corner, corner, corner, ...], mirrored
  const pos = [], nor = [], idx = [], grp = [];
  for (const [g, ...p] of S.panels) for (const s of [1, -1]) {
    const q = p.map(v => new THREE.Vector3(v[0], v[1], v[2] * s)), n = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize(), m = new THREE.Vector3(); for (const v of q) m.add(v); m.multiplyScalar(1 / q.length); if (n.dot(m.sub(new THREE.Vector3(0, .8, 0))) < 0) { n.negate(); q.reverse(); }
    const o = pos.length / 3; for (const v of q) { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); } for (let i = 1; i < q.length - 1; i++) { idx.push(o, o + i, o + i + 1); grp.push(g); }
  }
  return { pos, nor, idx, grp };
}
function wheels(S) {
  const p = []; for (const x of S.axles) for (const sd of [-1, 1]) {
    const z = sd * (S.W / 2 - .115), r = S.r, cyl = (R, w, o, hex, n = 36) => paint(new THREE.CylinderGeometry(R, R, w, n).rotateX(Math.PI / 2).translate(x, r, z + sd * o), hex), spoke = (a, w, l, o, hex) => paint(new THREE.BoxGeometry(w, l, .02).translate(0, l / 2 + r * .1, 0).rotateZ(a).translate(x, r, z + sd * o), hex);
    p.push(cyl(r, .22, 0, 0x131416), cyl(r * .93, .01, .112, 0x1b1d1f), cyl(r * .78, .012, .115, S.rim[0]), cyl(r * .73, .014, .117, 0x101214), cyl(r * .17, .03, .122, S.rim[1]));
    for (let k = 0; k < S.rim[2]; k++) { const a = k / S.rim[2] * Math.PI * 2; if (S.rim[3] === 'pair') for (const d of [-.1, .1]) p.push(spoke(a + d, .03, r * .64, .124, S.rim[1])); else if (S.rim[3] === 'aero') p.push(spoke(a, r * .3, r * .62, .122, S.rim[1]), spoke(a + .16, .02, r * .6, .13, S.rim[0])); else p.push(spoke(a, .036, r * .64, .124, S.rim[1])); }
  }
  return p;
}
function build(S) {
  const B = S.panels ? facets(S) : loft(S), D = { side: new Sheet(S.L + .1, HS, 2048, -(S.L + .1) / 2, false, S.paint), top: new Sheet(S.L + .1, 2.2, 2048, -(S.L + .1) / 2, false, S.paint), rear: new Sheet(2.2, HS, 2048, -1.1, false, S.paint), front: new Sheet(2.2, HS, 1024, 1.1, true, S.paint) };
  D.top.g.translate(0, 1.1); D.top.q.translate(0, 1.1); for (const k in D) S.draw[k](D[k], S);
  const m = new THREE.Group();
  for (const k in D) {
    const P = [], N = [], T = [], d = D[k]; B.grp.forEach((g, i) => { if (g !== k) return; for (let j = 0; j < 3; j++) { const v = B.idx[i * 3 + j], x = B.pos[v * 3], y = B.pos[v * 3 + 1], z = B.pos[v * 3 + 2]; P.push(x, y, z); N.push(B.nor[v * 3], B.nor[v * 3 + 1], B.nor[v * 3 + 2]); T.push(k === 'side' || k === 'top' ? (x - d.x0) / d.w : k === 'rear' ? (z + 1.1) / 2.2 : (1.1 - z) / 2.2, k === 'top' ? (z + 1.1) / d.h : y / d.h); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); const o = new THREE.Mesh(g, d.map(S.finish)); o.castShadow = o.receiveShadow = true; o.onBeforeRender = () => { o.material.emissiveIntensity = .3 + U.uNight.value * 1.1; }; m.add(o);
  }
  const parts = new THREE.Mesh(merge([...wheels(S), boxAt(S.L * .8, .1, S.W * .78, 0, S.yb + .06, 0, 0x0b0c0d), ...S.parts(S)]), propMaterial({ roughness: .4, metalness: .25, envMapIntensity: 1 })); parts.castShadow = parts.receiveShadow = true; m.add(parts);
  if (S.tag) { const c = document.createElement('canvas'); c.width = 1024; c.height = 226; plate(c.getContext('2d'), 1024, 226); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m.add(new THREE.Mesh(new THREE.PlaneGeometry(.52, .115).rotateY(-Math.PI / 2).translate(S.tag[0], S.tag[1], 0), new THREE.MeshStandardMaterial({ map: t, emissive: 0x3a3a38, emissiveMap: t, transparent: true, roughness: .4 }))); }
  return m;
}

// ---------- shared pieces ----------
const SEAM = 'rgba(60,66,70,.55)', gloss = { roughness: .24, metalness: .05, envMapIntensity: 1 };
function sideGlass(d, S, x0, x1, pad, trim, w) { // the window band follows the belt and roof lines of the body
  const lo = [], hi = []; for (let x = x0; x <= x1 + 1e-6; x += (x1 - x0) / 60) { const q = S.sec(x), a = q.bl + pad[0], b = q.bl + q.cab * .93 - pad[1]; if (b > a) { lo.push([x, a]); hi.push([x, b]); } }
  const p = [...lo, ...hi.reverse()]; d.fill(p, GLASS); d.line(p, w, trim, null, true); return p;
}
const pillar = (d, S, x, lean, w, hex) => { const q = S.sec(x), a = q.bl + .02, b = q.bl + q.cab * .9; d.line([[x, a], [x + lean, b]], w, hex); };
const roofGlass = (d, S, x0, x1, a, b, hex = GLASS) => { const p = []; for (let i = 0; i <= 24; i++) { const x = x0 + (x1 - x0) * i / 24; p.push([x, S.sec(x).gw - a - (b - a) * i / 24]); } d.fill([...p, ...p.slice().reverse().map(([x, z]) => [x, -z])], hex); };
const arches = (d, S, trim, w) => { for (const x of S.axles) { if (trim) d.disc(x, S.r, S.r + .05 + w, trim); d.disc(x, S.r, S.r + .05, '#08090a'); } };
const mirror = (x, y, z, hex, s = [.1, .07, .12]) => [-1, 1].flatMap(k => [paint(new THREE.SphereGeometry(1, 18, 12).scale(...s).translate(x, y, k * z), hex), boxAt(.05, .025, .16, x + .02, y - s[1] * .8, k * (z - .12), 0x15171a), boxAt(.012, s[1] * 1.3, s[2] * 1.5, x - s[0] * .86, y, k * z, 0x39434b)]);

// ---------- Mercedes-Benz EQS (V297): one-bow roofline, red band joining spiral rear lamps ----------
const EQS = {
  L: 5.216, W: 1.926, yb: .2, crown: .11, soft: .16, taper: [.2, .6, 2.3], lean: [.27, .52], wrap: .955, axles: [1.72, -1.49], r: .365, rim: [0x7d8387, 0xa9afb3, 10, 'one'], paint: WHITE, finish: gloss,
  top: [[-2.6, 1.05], [-2.4, 1.1], [-2.05, 1.16], [-1.3, 1.38], [-.7, 1.485], [0, 1.52], [.45, 1.47], [1.0, 1.26], [1.5, 1.04], [1.9, .93], [2.3, .82], [2.6, .66]], belt: [[-2.6, 1.0], [-2.2, 1.04], [-1.5, 1.05], [0, .98], [1.4, .92], [1.9, .87], [2.3, .77], [2.6, .6]],
  tail: [[.2, -.16], [.42, -.03], [.6, 0], [.82, -.05], [.95, -.07], [1.06, -.01]], nose: [[.2, -.12], [.35, -.02], [.55, 0], [.75, -.1]],
  draw: {
    side(d, S) {
      d.box(0, .16, 6, .26, '#141618'); d.fill([[-2.7, .1], [-1.9, .1], [-2.0, .3], [-2.7, .37]], '#17191b'); d.fill([[2.7, .1], [2.0, .1], [2.1, .28], [2.7, .26]], '#17191b'); d.line([[-1.05, .305], [1.3, .305]], .014, '#b9bec1'); arches(d, S);
      sideGlass(d, S, -1.72, 1.3, [.03, .035], '#c9ced1', .022); pillar(d, S, -.06, -.07, .055, '#07090a'); pillar(d, S, -1.06, -.05, .03, '#07090a'); pillar(d, S, .92, -.12, .02, '#07090a');
      for (const p of [[[1.12, .32], [1.17, .6], [1.02, .93]], [[-.06, .32], [-.05, .97]], [[-1.0, .45], [-1.14, .72], [-1.2, 1.03]]]) d.line(p, .009, SEAM); d.line([[-2.1, .87], [-.6, .86], [1.4, .8]], .012, 'rgba(120,128,132,.35)'); for (const x of [.14, -.92]) { d.box(x, .845, .24, .045, '#d5d9da'); d.line([[x - .12, .822], [x + .12, .822]], .008, SEAM); }
      d.fill([[-2.7, .86], [-2.36, .9], [-2.2, .955], [-2.4, .985], [-2.7, .985]], '#4a0a10', '#3c0205'); d.line([[-2.7, .935], [-2.3, .95]], .014, '#ff2a20', '#ff1408'); d.fill([[2.7, .62], [2.28, .66], [1.98, .78], [2.2, .8], [2.7, .74]], '#23292e'); d.line([[2.62, .73], [2.1, .79]], .014, '#fff', '#dfe8ff'); d.box(1.42, .75, .2, .1, 'rgba(120,128,132,.25)');
    },
    top(d, S) {
      roofGlass(d, S, .52, 1.52, .035, .02); roofGlass(d, S, -.82, .4, .07, .07); roofGlass(d, S, -2.02, -1.08, .11, .05); d.fill([[1.46, -.72], [1.62, -.6], [1.62, .6], [1.46, .72]], '#0a0c0e'); d.line([[-.2, -.62], [-.2, .62]], .02, '#222a30');
      both(s => { d.line([[1.62, s * .78], [2.2, s * .66], [2.42, s * .5]], .008, SEAM); d.line([[1.7, s * .4], [2.4, s * .24]], .02, 'rgba(120,128,132,.18)'); }); d.line([[-2.16, -.72], [-2.2, 0], [-2.16, .72]], .008, SEAM); d.line([[-2.46, -.78], [-2.5, 0], [-2.46, .78]], .03, '#d3d7d8');
    },
    rear(d) {
      d.box(0, .1, 2.4, .54, '#17191b'); d.fill([[-.52, .36], [.52, .36], [.46, .6], [-.46, .6]], '#c9cdce'); d.fill([[-.47, .36], [.47, .36], [.42, .575], [-.42, .575]], '#1b1d1f'); d.plate(0, .475); d.line([[-.84, .3], [-.74, .25], [.74, .25], [.84, .3]], .018, '#d4d8da');
      d.line([[-.62, .62], [-.66, .84], [-.6, .87]], .009, SEAM); d.line([[.62, .62], [.66, .84], [.6, .87]], .009, SEAM); d.line([[-.62, .62], [.62, .62]], .009, SEAM); both(s => d.line(mir([[.56, .56], [.82, .575]], s), .026, '#a01218', '#300103'));
      d.fill([[-1.1, .84], [-.62, .845], [-.5, .905], [.5, .905], [.62, .845], [1.1, .84], [1.1, .985], [.5, .975], [-.5, .975], [-1.1, .985]], '#3d070c', '#2a0103'); d.line([[-1.1, .955], [1.1, .955]], .022, '#ff2a20', '#ff1408');
      both(s => { for (let i = 0; i < 4; i++) { const x = s * (.6 + i * .085); d.line(Array.from({ length: 9 }, (_, k) => [x + Math.cos(k * .8) * .038 * s, .897 + Math.sin(k * .8) * .03]), .01, '#ff3a2c', '#e01006'); } });
      d.ring(0, .765, .062, .012, '#8d9498'); for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + k * Math.PI * 2 / 3; d.line([[0, .765], [Math.cos(a) * .06, .765 + Math.sin(a) * .06]], .014, '#8d9498'); } d.text('EQS 450+', -.44, .8, .042, .27, '#7d8488');
    },
    front(d) {
      d.box(0, .08, 2.4, .36, '#17191b'); d.fill([[-.62, .42], [.62, .42], [.72, .66], [.5, .73], [-.5, .73], [-.72, .66]], '#0b0d10'); for (let y = .45; y < .72; y += .03) for (let x = -.6 + (Math.round(y / .03) % 2) * .03; x < .62; x += .06) d.box(x, y, .01, .01, '#5b636a'); d.ring(0, .575, .1, .016, '#dfe4e7'); for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + k * Math.PI * 2 / 3; d.line([[0, .575], [Math.cos(a) * .1, .575 + Math.sin(a) * .1]], .02, '#dfe4e7'); }
      both(s => { d.fill(mir([[.56, .6], [1.1, .62], [1.1, .76], [.62, .74]], s), '#23292e'); d.line(mir([[.5, .745], [1.1, .765]], s), .018, '#fff', '#dfe8ff'); d.box(s * .78, .67, .1, .05, '#fff', '#fff3df'); d.fill(mir([[.68, .3], [1.0, .34], [1.0, .46], [.74, .42]], s), '#14171a'); }); d.fill([[-.6, .28], [.6, .28], [.55, .37], [-.55, .37]], '#111315'); d.plate(0, .37, .52, .11);
    },
  },
  parts: () => mirror(1.0, 1.02, 1.0, 0xe4e6e6),
};

// ---------- Tesla Model Y (2025): glass roof, full-width front strip and reflected rear light ----------
const MODELY = {
  L: 4.79, W: 1.92, yb: .22, crown: .1, soft: .13, taper: [.17, .62, 2.5], lean: [.27, .46], wrap: .95, axles: [1.5, -1.39], r: .355, rim: [0x2a2d30, 0x3b3f43, 5, 'aero'], paint: WHITE, finish: gloss,
  top: [[-2.4, 1.15], [-2.25, 1.17], [-2.08, 1.17], [-1.5, 1.4], [-.8, 1.57], [-.1, 1.63], [.35, 1.6], [.8, 1.41], [1.4, 1.1], [1.8, 1.0], [2.15, .88], [2.4, .72]], belt: [[-2.4, 1.1], [-2.0, 1.1], [-1.4, 1.13], [0, 1.05], [1.3, 1.0], [1.8, .94], [2.15, .82], [2.4, .66]],
  tail: [[.2, -.13], [.42, 0], [.56, .0], [.62, -.05], [.86, -.09], [1.0, -.1], [1.07, -.02], [1.15, .02]], nose: [[.2, -.1], [.4, 0], [.6, 0], [.85, -.1]],
  draw: {
    side(d, S) {
      d.box(0, .16, 6, .3, '#17191b'); arches(d, S, '#1b1d1f', .035); sideGlass(d, S, -1.72, 1.2, [.03, .035], '#0b0d0f', .03); pillar(d, S, -.1, -.08, .07, '#050607'); pillar(d, S, -1.02, -.14, .035, '#1c2023'); pillar(d, S, .8, -.1, .02, '#1c2023');
      for (const p of [[[.98, .33], [1.0, .7], [.9, 1.0]], [[-.1, .33], [-.1, 1.05]], [[-.92, .42], [-1.06, .78], [-1.3, 1.12]]]) d.line(p, .009, SEAM); for (const x of [.1, -.86]) d.line([[x - .1, .92], [x + .1, .925]], .026, '#101214'); d.fill([[1.18, .88], [1.05, .9], [1.14, .84]], '#101214'); d.line([[-2.0, .92], [1.2, .84]], .012, 'rgba(120,128,132,.3)');
      d.fill([[-2.6, .86], [-2.2, .93], [-1.98, 1.03], [-2.3, 1.06], [-2.6, 1.06]], '#1a1c1f'); d.fill([[-2.24, .95], [-2.02, 1.02], [-2.24, 1.045]], '#6a0d12', '#700503'); d.fill([[2.6, .7], [2.1, .8], [1.92, .87], [2.2, .85], [2.6, .77]], '#20262b'); d.line([[2.6, .775], [2.0, .865]], .014, '#fff', '#e4ecff');
      d.fill([[-2.6, .2], [-1.86, .2], [-2.0, .42], [-2.2, .55], [-2.6, .55]], '#1a1c1e');
    },
    top(d, S) {
      roofGlass(d, S, -2.02, 1.42, .06, .02); d.fill([[1.38, -.8], [1.52, -.66], [1.52, .66], [1.38, .8]], '#0a0c0e'); d.line([[-1.02, -.6], [-1.02, .6]], .03, '#20272c'); d.line([[.42, -.64], [.42, .64]], .014, '#1a2025'); d.line([[-2.06, -.76], [-2.1, 0], [-2.06, .76]], .008, SEAM);
      both(s => { d.line([[1.55, s * .8], [2.1, s * .7], [2.26, s * .56]], .008, SEAM); d.line([[1.6, s * .46], [2.2, s * .34]], .02, 'rgba(120,128,132,.2)'); });
    },
    rear(d) {
      d.fill([[-1.1, .1], [1.1, .1], [1.1, .3], [.86, .36], [.74, .56], [-.74, .56], [-.86, .36], [-1.1, .3]], '#1a1c1e'); d.fill([[-.6, .24], [.6, .24], [.48, .34], [-.48, .34]], '#34383b'); d.box(0, .455, .6, .15, '#101214'); d.plate(0, .455); both(s => d.line(mir([[.56, .5], [.7, .5]], s), .024, '#a01218', '#300103'));
      d.fill([[-1.1, .84], [-.58, .88], [-.5, .94], [.5, .94], [.58, .88], [1.1, .84], [1.1, 1.07], [-1.1, 1.07]], '#17191c'); const g = [['#7c0d10', '#6a0503', .945, 1.03], ['#d8201a', '#c80c06', .96, 1.0]]; for (const [c, e, a, b] of g) d.fill([[-.84, a], [.84, a], [.84, b], [-.84, b]], c, e); d.text('T E S L A', 0, .985, .034, .42, '#2a0506', '700 100px Arial,sans-serif');
      both(s => { d.fill(mir([[.62, .89], [1.1, .86], [1.1, 1.05], [.7, 1.045]], s), '#3a080b', '#280102'); d.line(mir([[1.1, .89], [.68, .915], [.74, 1.03], [1.1, 1.035]], s), .022, '#ff2a20', '#ff1408'); }); d.line([[-.7, .6], [-.8, .86]], .009, SEAM); d.line([[.7, .6], [.8, .86]], .009, SEAM); d.line([[-.74, .575], [.74, .575]], .009, SEAM);
    },
    front(d) {
      d.box(0, .1, 2.4, .4, '#17191b'); d.fill([[-.6, .3], [.6, .3], [.5, .42], [-.5, .42]], '#0c0e10'); d.line([[-1.1, .775], [-.6, .765], [0, .76], [.6, .765], [1.1, .775]], .02, '#fff', '#e4ecff'); d.line([[-.9, .735], [.9, .735]], .008, SEAM); both(s => { d.fill(mir([[.68, .72], [1.1, .7], [1.1, .77], [.66, .755]], s), '#20262b', '#40444c'); d.fill(mir([[.62, .54], [.92, .55], [.92, .62], [.66, .61]], s), '#101316'); d.box(s * .8, .585, .1, .03, '#fff', '#fff3df'); }); d.plate(0, .5, .52, .11);
    },
  },
  parts: () => mirror(.86, 1.07, 1.0, 0xe4e6e6),
};

// ---------- Nissan Patrol (Y63): upright body, C-shaped lamps, blacked-out pillars ----------
const PATROL = {
  L: 5.205, W: 2.03, yb: .4, crown: .07, soft: .055, taper: [.13, .74, 3], lean: [.13, .17], wrap: .965, axles: [1.7, -1.375], r: .415, rim: [0x8b9094, 0xb0b5b8, 10, 'pair'], paint: WHITE, finish: gloss,
  top: [[-2.6, 1.86], [-2.4, 1.9], [-1.2, 1.945], [0, 1.94], [.32, 1.88], [.98, 1.36], [1.1, 1.31], [1.9, 1.27], [2.3, 1.2], [2.6, 1.08]], belt: [[-2.6, 1.27], [.9, 1.25], [1.9, 1.2], [2.3, 1.13], [2.6, 1.0]],
  tail: [[.4, -.08], [.55, .02], [.74, .02], [.8, -.04], [1.25, -.07], [1.86, -.3]], nose: [[.4, -.12], [.55, 0], [.72, .02], [1.05, -.06]],
  draw: {
    side(d, S) {
      d.box(0, .4, 6, .16, '#17191b'); d.box(.1, .5, 2.0, .05, '#aeb3b6'); arches(d, S); for (const x of S.axles) d.ring(x, S.r, S.r + .1, .012, 'rgba(120,128,132,.5)');
      { const lo = [], hi = []; for (let x = -2.36; x <= .86; x += .046) { const q = S.sec(x), a = q.bl + .03, b = q.bl + q.cab * .93 - .02; if (b > a) { lo.push([x, a]); hi.push([x, b]); } } d.fill([...lo.filter(p => p[0] > -1.62), ...hi.slice().reverse(), [-2.36, 1.7], [-1.98, 1.66]], '#07090a'); }
      const win = (a, b, l, r) => { const q = S.sec(a), p = S.sec(b); d.fill([[a, q.bl + .05], [b, p.bl + .05], [b + r, p.bl + p.cab * .93 - .06], [a + l, q.bl + q.cab * .93 - .06]], '#1a2228'); }; win(-.04, .74, 0, -.4); win(-1.0, -.16, 0, 0); d.fill([[-1.62, 1.31], [-1.12, 1.31], [-1.12, 1.78], [-2.2, 1.77], [-2.0, 1.68]], '#1a2228');
      d.line([[.86, 1.265], [-1.62, 1.285], [-1.98, 1.665], [-2.42, 1.7]], .024, '#c6cbce'); for (const p of [[[.94, .54], [.96, 1.24]], [[-.1, .52], [-.1, 1.26]], [[-.92, .62], [-1.08, .86], [-1.1, 1.27]]]) d.line(p, .01, SEAM); for (const x of [.12, -.86]) { d.box(x, 1.1, .24, .042, '#c6cbce'); } d.fill([[1.12, .92], [1.2, .94], [1.22, 1.17], [1.14, 1.15]], '#15181a'); d.line([[1.22, 1.17], [1.18, .93]], .014, '#c6cbce'); d.line([[-2.4, 1.02], [1.1, 1.0]], .012, 'rgba(120,128,132,.3)');
      d.fill([[-2.7, .9], [-2.44, .92], [-2.34, 1.3], [-2.7, 1.34]], '#5a0b10', '#3a0305'); d.line([[-2.7, .94], [-2.47, .95], [-2.4, 1.28], [-2.7, 1.3]], .024, '#ff2a20', '#ff1408'); d.fill([[2.7, .78], [2.42, .8], [2.3, 1.1], [2.7, 1.08]], '#22282d'); d.line([[2.7, 1.06], [2.36, 1.075], [2.45, .82], [2.7, .81]], .022, '#fff', '#e4ecff'); d.fill([[-2.7, .5], [-2.3, .5], [-2.42, .74], [-2.7, .74]], '#191b1d');
    },
    top(d, S) {
      roofGlass(d, S, .28, .98, .05, .03); roofGlass(d, S, -1.5, .06, .2, .2, '#12181c'); d.fill([[.96, -.84], [1.1, -.76], [1.1, .76], [.96, .84]], '#0b0d0e'); both(s => { d.line([[-2.2, s * .74], [.02, s * .76]], .03, 'rgba(110,118,122,.35)'); d.line([[1.1, s * .84], [2.4, s * .8]], .009, SEAM); d.line([[1.15, s * .5], [2.3, s * .44]], .03, 'rgba(120,128,132,.3)'); }); d.fill([[-2.62, -.8], [-2.36, -.8], [-2.36, .8], [-2.62, .8]], '#111315');
    },
    rear(d) {
      d.fill([[-.84, 1.27], [.84, 1.27], [.74, 1.86], [-.74, 1.86]], '#07090a'); d.fill([[-.74, 1.36], [.74, 1.36], [.66, 1.78], [-.66, 1.78]], '#1a2228'); d.box(0, 1.79, .5, .018, '#8a0f12', '#7a0604'); d.fill([[-.86, 1.2], [.86, 1.2], [.85, 1.29], [-.85, 1.29]], '#0c0e0f'); d.line([[-.8, 1.215], [.8, 1.215]], .012, '#ff2a20', '#c80c06');
      d.disc(0, 1.3, .07, '#0c0e0f'); d.ring(0, 1.3, .06, .012, '#c6cbce'); d.box(0, 1.3, .16, .026, '#c6cbce'); d.text('P A T R O L', 0, 1.135, .05, .74, '#6f777c', '700 100px Arial,sans-serif'); d.box(0, .985, .62, .17, '#c9cdce'); d.box(0, .985, .59, .15, '#24282b'); d.plate(0, .985);
      both(s => { d.fill(mir([[.8, .9], [1.1, .88], [1.1, 1.34], [.86, 1.3]], s), '#4a090d', '#2c0203'); d.line(mir([[1.1, .93], [.845, .94], [.89, 1.27], [1.1, 1.29]], s), .034, '#ff2a20', '#ff1408'); d.fill(mir([[.93, 1.0], [1.03, .99], [1.03, 1.2], [.95, 1.2]], s), '#d9dfe2'); d.line(mir([[.83, .76], [.84, .9]], s), .01, SEAM); });
      d.fill([[-1.1, .47], [1.1, .47], [1.1, .73], [.7, .75], [.6, .68], [-.6, .68], [-.7, .75], [-1.1, .73]], '#191b1d'); both(s => d.line(mir([[.66, .655], [.92, .66]], s), .034, '#c01a1e', '#4a0204')); d.fill([[-.62, .4], [.62, .4], [.56, .49], [-.56, .49]], '#aeb3b6'); d.box(0, .3, 2.2, .2, '#121416'); d.line([[-.82, .76], [.82, .76]], .01, SEAM);
    },
    front(d) {
      d.fill([[-.6, .7], [.6, .7], [.66, .9], [.62, 1.07], [-.62, 1.07], [-.66, .9]], '#0b0d0e'); for (let r = 0; r < 8; r++) for (let x = -.56 + (r % 2) * .04; x < .6; x += .08) d.ring(x, .735 + r * .035, .018, .006, '#4a5156'); for (const y of [.96, 1.03]) d.line([[-.63, y], [.63, y]], .022, '#d2d6d8'); d.disc(0, .98, .085, '#0b0d0e'); d.ring(0, .98, .075, .014, '#dfe3e5'); d.box(0, .98, .2, .03, '#dfe3e5');
      both(s => { d.fill(mir([[.7, .78], [1.1, .8], [1.1, 1.08], [.68, 1.06]], s), '#22282d'); d.line(mir([[1.1, 1.05], [.72, 1.04]], s), .024, '#fff', '#e4ecff'); d.line(mir([[.95, 1.03], [.97, .82], [.76, .81]], s), .024, '#fff', '#e4ecff'); d.box(s * .84, .93, .13, .05, '#fff', '#fff3df'); d.fill(mir([[.42, .54], [.96, .54], [.96, .65], [.42, .65]], s), '#14171a'); d.line(mir([[.5, .595], [.92, .595]], s), .018, '#e8ecee', '#6a6458'); }); d.fill([[-.8, .36], [.8, .36], [.62, .5], [-.62, .5]], '#aeb3b6'); d.plate(0, .6, .52, .11);
    },
  },
  parts: () => [...mirror(.72, 1.33, 1.1, 0x121416, [.1, .1, .12]), ...[-1, 1].flatMap(s => [boxAt(2.35, .035, .045, -1.02, 1.97, s * .74, 0x1a1c1e), ...[-2.1, -1.0, .1].map(x => boxAt(.14, .05, .05, x, 1.945, s * .74, 0x1a1c1e)), boxAt(1.9, .05, .2, .16, .43, s * .97, 0x1a1c1e)]), boxAt(.34, .045, 1.36, -2.33, 1.885, 0, 0x101214), boxAt(.07, .05, .02, -1.9, 1.98, 0, 0x101214)],
};

// ---------- Tesla Cybertruck: flat panels, one peak, light strips across nose and tail ----------
const CYBER = (() => {
  const BLACK = '#26292c', T = [-2.78, 1.37, .84], A = [.1, 1.79, .63], F = [2.5, 1.09, .93], ct = [-2.8, 1.25, .985], ca = [.1, 1.15, 1.005], cf = [2.42, 1.04, .985], bt = [-2.7, .6, .95], ba = [.1, .5, .965], bf = [2.38, .6, .955], N = [2.74, 1.05, .6], n = [2.7, .7, .58];
  return {
    L: 5.683, W: 2.032, yb: .36, axles: [1.93, -1.705], r: .445, rim: [0x26292c, 0x3a3e42, 7, 'aero'], paint: BLACK, finish: { roughness: .34, metalness: .55, envMapIntensity: 1.35 },
    panels: [['side', bt, ba, ca, ct], ['side', ba, bf, cf, ca], ['side', ct, ca, A, T], ['side', ca, cf, F, A], ['side', [-2.6, .36, .9], [2.3, .36, .9], bf, ba, bt],
      ['top', T, A, [.1, 1.79, 0], [-2.8, 1.37, 0]], ['top', A, F, [2.52, 1.09, 0], [.1, 1.79, 0]], ['top', F, N, [2.78, 1.05, 0], [2.52, 1.09, 0]], ['rear', ct, T, [-2.8, 1.37, 0], [-2.7, .6, 0], bt], ['front', cf, F, N], ['front', bf, cf, N, n], ['front', n, N, [2.78, 1.05, 0], [2.74, .7, 0]], ['front', [2.3, .36, .9], bf, n, [2.6, .36, .55]], ['front', [2.6, .36, .55], n, [2.74, .7, 0], [2.64, .36, 0]]],
    draw: {
      side(d, S) {
        const at = x => 1.79 + (x - .1) * (1.09 - 1.79) / 2.4, back = x => 1.79 + (x - .1) * .42 / 2.88; d.box(0, .2, 6, .68, '#0c0d0e');
        const gl = [[2.02, 1.115], [.12, 1.7], [-1.0, 1.55], [-1.02, 1.195], [.1, 1.17]]; d.fill(gl, GLASS); d.line(gl, .014, '#07080a', null, true); d.line([[.02, 1.17], [.02, 1.68]], .05, '#07080a'); for (const p of [[[.98, .55], [1.04, 1.12]], [[.02, .54], [.02, 1.17]], [[-1.02, .54], [-1.02, 1.55]]]) d.line(p, .012, '#050607'); d.line([[-2.8, 1.25], [.1, 1.15], [2.42, 1.04]], .012, 'rgba(150,158,164,.35)'); d.line([[.1, at(.1)], [2.5, at(2.5)]], .012, 'rgba(150,158,164,.25)'); d.line([[.1, back(.1)], [-2.78, back(-2.78)]], .012, 'rgba(150,158,164,.25)');
        for (const x of S.axles) { d.fill([[x - .74, .3], [x - .6, .74], [x - .34, 1.0], [x + .34, 1.0], [x + .6, .74], [x + .74, .3]], '#0a0b0c'); d.line([[x - .72, .34], [x - .58, .73], [x - .33, .98], [x + .33, .98], [x + .58, .73], [x + .72, .34]], .07, '#34383c'); d.disc(x, S.r, S.r + .05, '#030404'); }
        d.line([[-2.9, 1.3], [-2.7, 1.3]], .02, '#ff2a20', '#ff1408');
      },
      top(d) {
        d.fill([[1.98, -.78], [.12, -.585], [.12, .585], [1.98, .78]], GLASS); d.fill([[.08, -.585], [-.98, -.62], [-.98, .62], [.08, .585]], '#10161a'); d.line([[1.9, -.35], [.7, -.64]], .03, '#050607'); d.fill([[-1.02, -.66], [-2.7, -.74], [-2.7, .74], [-1.02, .66]], '#0b0c0d'); for (let x = -1.08; x > -2.68; x -= .075) d.line([[x, -.66], [x, .66]], .01, '#26292c');
        both(s => d.line([[.1, s * .62], [2.5, s * .92]], .014, 'rgba(150,158,164,.3)')); d.line([[2.44, -1], [2.44, 1]], .008, '#050607');
      },
      rear(d) {
        d.line([[-.9, 1.3], [.9, 1.3]], .055, '#0a0b0c'); d.line([[-.9, 1.3], [.9, 1.3]], .026, '#ff2a20', '#ff1408'); d.line([[-.82, 1.25], [-.82, .74]], .012, '#050607'); d.line([[.82, 1.25], [.82, .74]], .012, '#050607'); d.line([[-.82, 1.22], [.82, 1.22]], .008, 'rgba(150,158,164,.3)'); d.box(0, .55, 2.2, .36, '#0b0c0d'); d.fill([[-.8, .75], [.8, .75], [.8, 1.21], [-.8, 1.21]], '#2a2d31');
      },
      front(d) {
        d.box(0, .52, 2.2, .38, '#0c0d0e'); d.line([[-1.1, 1.035], [1.1, 1.035]], .028, '#fff', '#f2f6ff'); both(s => { d.box(s * .78, .74, .3, .035, '#fff', '#fff3df'); }); d.fill([[-.5, .42], [.5, .42], [.54, .52], [-.54, .52]], '#050607'); d.plate(0, .6, .52, .11);
      },
    },
    parts: () => { // black bumpers and wing mirrors
      const tag = new THREE.BoxGeometry(.05, .16, .62).translate(-2.835, .56, 0);
      return [boxAt(.26, .3, 1.86, -2.7, .56, 0, 0x101214), boxAt(.1, .05, 1.2, -2.8, .725, 0, 0x202326), paint(tag, 0x070808), ...[-1, 1].flatMap(s => [boxAt(.5, .3, .12, -2.56, .56, s * .94, 0x101214), boxAt(.04, .035, .24, -2.825, .67, s * .78, 0xd01a16, 0xe01006), boxAt(.14, .035, .03, -2.7, .67, s * 1.005, 0xd01a16, 0xa00a04), paint(new THREE.ConeGeometry(.12, .3, 4).rotateX(s * Math.PI / 2).scale(1, .7, 1).translate(1.02, 1.2, s * 1.06), 0x0c0d0e)])];
    },
    tag: [-2.865, .56],
  };
})();
