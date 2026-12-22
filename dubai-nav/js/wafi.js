// Wafi: Raffles Dubai, The Obelisk, Wafi Mall's pyramids, pylons, obelisk and statues.
// Positions were measured by solving the camera of a hotel photograph against mapped landmarks.
import * as THREE from 'three';
import { paint, merge, boxAt, strut } from './geom.js';
import { propMaterial } from './materials.js';

const STONE = 0xd8c6a6, PALE = 0xe6d8bd, SHADE = 0xb9a482, DARK = 0x1a2a2c, GREEN = 0x5f7d74, SMOKE = 0x3d5653, GOLD = 0xd9a441, WARM = 0xffc27a;
const tri = (pts, hex, glow) => { // flat polygon fan
  const a = []; for (let i = 1; i < pts.length - 1; i++) a.push(...pts[0], ...pts[i], ...pts[i + 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.computeVertexNormals(); return paint(g, hex, glow);
};
const box = (w, h, d, hex, glow) => paint(new THREE.BoxGeometry(w, h, d), hex, glow);
const ell = (rx, ry, rz, x, y, z, hex) => paint(new THREE.SphereGeometry(1, 20, 14).scale(rx, ry, rz).translate(x, y, z), hex);
const cap = (r, l, x, y, z, hex, ax = 0, az = 0) => paint(new THREE.CapsuleGeometry(r, l, 4, 10).rotateX(ax).rotateZ(az).translate(x, y, z), hex);
// four-sided frustum, base half sizes a,b -> top half sizes c,d
const frustum = (a, b, c, d, h, hex, glow) => { const g = new THREE.BoxGeometry(2, h, 2).translate(0, h / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) > h / 2; p.setX(i, p.getX(i) * (t ? c : a)); p.setZ(i, p.getZ(i) * (t ? d : b)); } const n = g.toNonIndexed(); n.computeVertexNormals(); return paint(n, hex, glow); };
const put = (list, x, y, z, a = 0, s = 1) => { const m = new THREE.Matrix4().makeRotationY(-a).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z); return list.map(g => g.applyMatrix4(m)); };

// ---- carved reliefs, drawn once to canvas ----
function glyph(g, k, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s); g.beginPath();
  if (k === 0) { g.ellipse(0, 0, .42, .2, 0, 0, 7); g.moveTo(.1, 0); g.arc(0, 0, .1, 0, 7); }                                     // eye
  else if (k === 1) { g.moveTo(-.35, .3); g.quadraticCurveTo(-.3, -.2, 0, -.2); g.lineTo(.12, -.4); g.lineTo(.3, -.32); g.lineTo(.18, -.1); g.quadraticCurveTo(.3, .25, 0, .28); g.lineTo(-.5, .4); g.moveTo(0, .28); g.lineTo(0, .48); g.moveTo(.1, .26); g.lineTo(.14, .48); } // bird
  else if (k === 2) { g.arc(0, -.22, .16, 0, 7); g.moveTo(0, -.06); g.lineTo(0, .45); g.moveTo(-.25, .1); g.lineTo(.25, .1); }     // ankh
  else if (k === 3) { for (let i = -4; i < 4; i++) { g.moveTo(i * .11, i & 1 ? .08 : -.08); g.lineTo((i + 1) * .11, i & 1 ? -.08 : .08); } } // water
  else if (k === 4) { g.moveTo(0, .45); g.quadraticCurveTo(-.05, 0, .05, -.45); g.quadraticCurveTo(.3, -.2, .06, .1); }              // reed
  else if (k === 5) g.rect(-.4, -.12, .8, .24); else if (k === 6) g.arc(0, 0, .28, 0, 7); else { g.moveTo(-.3, .2); g.arc(0, .2, .3, Math.PI, 0); g.closePath(); }
  g.restore(); g.stroke();
}
const column = (g, x, y, h, s, seed, cart) => { g.lineWidth = Math.max(1.5, s * .07); g.strokeRect(x - s * .62, y, s * 1.24, h); for (let i = 0, q = y + s * .7; q < y + h - s * .5; q += s * .98, i++) glyph(g, (seed * 7 + i * 5 + (i * i * seed) % 3) % 8, x, q, s * .9); if (cart) { g.beginPath(); g.roundRect(x - s * .5, y + s * .3, s, s * 2.9, s * .45); g.stroke(); } };
function aten(g, w, h, queen, flip) { // Akhenaten or Nefertiti making offerings to the sun disc
  g.save(); if (flip) { g.translate(w, 0); g.scale(-1, 1); }
  const L = (n, ...p) => { g.lineWidth = n; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }, X = v => v * w, Y = v => v * h;
  g.lineWidth = 5; g.beginPath(); g.arc(X(.28), Y(.1), w * .075, 0, 7); g.stroke(); for (let i = 0; i < 11; i++) { const a = .16 + i * .125, l = h * (.46 + .05 * (i % 3)), x = X(.28) + Math.cos(a) * l * .92, y = Y(.1) + Math.sin(a) * l * .92; if (x > X(.97)) continue; L(4, X(.28) + Math.cos(a) * w * .1, Y(.1) + Math.sin(a) * w * .1, x, y); g.beginPath(); g.ellipse(x, y, 9, 5, a, 0, 7); g.stroke(); }
  for (let i = 0; i < 4; i++) column(g, X(.5 + i * .13), Y(.02), Y(.2 - i * .015), w * .075, i + 2, i < 2);
  const f = X(.66), lw = 6; g.lineWidth = lw; g.lineJoin = 'round';
  g.fillStyle = 'rgba(120,92,58,.22)'; g.beginPath(); // figure in profile, facing the disc
  g.moveTo(f - X(.055), Y(.385)); g.lineTo(f - X(.075), Y(.4)); g.lineTo(f - X(.05), Y(.415)); g.lineTo(f - X(.035), Y(.44)); g.lineTo(f - X(.1), Y(.47)); g.lineTo(f - X(.075), Y(.56)); g.quadraticCurveTo(f - X(.12), Y(.62), f - X(.1), Y(.66)); g.lineTo(f - X(queen ? .1 : .13), Y(.8)); g.lineTo(f - X(.09), Y(.9)); g.lineTo(f - X(.16), Y(.915)); g.lineTo(f + X(.1), Y(.915)); g.lineTo(f + X(.09), Y(.8)); g.quadraticCurveTo(f + X(.13), Y(.66), f + X(.06), Y(.57)); g.lineTo(f + X(.1), Y(.47)); g.lineTo(f + X(.035), Y(.44)); g.lineTo(f + X(.04), Y(.385)); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); if (queen) { g.moveTo(f - X(.055), Y(.385)); g.lineTo(f - X(.03), Y(.29)); g.lineTo(f + X(.12), Y(.3)); g.lineTo(f + X(.045), Y(.4)); } else { g.moveTo(f - X(.055), Y(.385)); g.quadraticCurveTo(f - X(.04), Y(.33), f + X(.01), Y(.28)); g.arc(f + X(.03), Y(.275), w * .02, 3.4, 7.6); g.quadraticCurveTo(f + X(.07), Y(.34), f + X(.045), Y(.4)); } g.closePath(); g.fill(); g.stroke();
  L(lw, f - X(.09), Y(.48), f - X(.2), Y(.53), f - X(.27), Y(.46)); L(lw, f - X(.08), Y(.52), f - X(.19), Y(.565), f - X(.27), Y(.5)); g.strokeRect(f - X(.33), Y(.42), X(.06), Y(.04)); g.strokeRect(f - X(.33), Y(.465), X(.06), Y(.04));
  for (let i = -5; i <= 5; i++) L(2.5, f + X(i * .008), Y(.64), f + X(i * .018), Y(.89)); L(3, f - X(.1), Y(.645), f + X(.085), Y(.645));
  for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) { g.lineWidth = 3; g.beginPath(); g.arc(X(.16 + c * .07), Y(.68 + r * .035), w * .026, 0, 7); g.stroke(); } L(5, X(.08), Y(.87), X(.4), Y(.87)); L(5, X(.23), Y(.87), X(.2), Y(.915)); L(5, X(.23), Y(.87), X(.28), Y(.915));
  L(5, X(.04), Y(.93), X(.96), Y(.93)); for (let i = 0; i < 24; i++) L(3, X(.06 + i * .038), Y(.945), X(.06 + i * .038), Y(.99)); g.restore();
}
function registers(g, w, h) { // offering scenes in bands
  for (let r = 0; r < 4; r++) { const y = h * (.05 + r * .235), H = h * .2; g.lineWidth = 4; g.strokeRect(w * .06, y, w * .88, H); for (let i = 0; i < 5; i++) { const x = w * (.14 + i * .18), s = H * .5; if ((i + r) % 5 === 2) { column(g, x, y + H * .06, H * .86, w * .05, i + r); continue; } g.beginPath(); g.arc(x, y + H * .2, H * .075, 0, 7); g.moveTo(x - s * .2, y + H * .32); g.lineTo(x + s * .2, y + H * .32); g.lineTo(x + s * .1, y + H * .56); g.lineTo(x + s * .22, y + H * .72); g.lineTo(x - s * .22, y + H * .72); g.lineTo(x - s * .1, y + H * .56); g.closePath(); g.moveTo(x - s * .1, y + H * .72); g.lineTo(x - s * .16, y + H * .95); g.moveTo(x + s * .1, y + H * .72); g.lineTo(x + s * .18, y + H * .95); g.moveTo(x + s * .2, y + H * .34); g.lineTo(x + s * .45, y + H * .48); g.lineTo(x + s * .5, y + H * .3); g.stroke(); } }
}
const canvasMat = (w, h, draw, o = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.strokeStyle = g.fillStyle = '#6d5231'; draw(g, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, ...o }); };

// ---- statues, after photographs of the originals ----
const WHITE = 0xece5d6, EDGE = 0xd9cdb4, GRANITE = 0x6d5550;
function nemes(p, y, hex) { // head with striped headdress, chin at y
  const sil = new THREE.Shape(); sil.moveTo(-.95, -.55); sil.lineTo(-.5, .75); sil.quadraticCurveTo(-.42, 1.12, 0, 1.16); sil.quadraticCurveTo(.42, 1.12, .5, .75); sil.lineTo(.95, -.55); sil.lineTo(.42, -.5); sil.lineTo(-.42, -.5); sil.closePath();
  p.push(paint(new THREE.ExtrudeGeometry(sil, { depth: .5, bevelEnabled: true, bevelSize: .06, bevelThickness: .1, bevelSegments: 2 }).rotateY(Math.PI / 2).translate(-.42, y, 0), hex));
  for (let k = 0; k < 9; k++) { const t = k / 8, w = .52 + (.75 - (.75 - t * 1.25)) * .36; for (const s of [-1, 1]) p.push(boxAt(.05, .05, .36, .17, y + .72 - t * 1.25, s * (w - .2), EDGE)); }
  p.push(ell(.36, .54, .42, .2, y + .36, 0, hex), ell(.1, .1, .08, .57, y + .36, 0, hex), ell(.06, .035, .16, .53, y + .17, 0, EDGE)); for (const s of [-1, 1]) p.push(ell(.05, .045, .1, .5, y + .5, s * .17, EDGE), boxAt(.05, .03, .22, .49, y + .6, s * .17, EDGE), ell(.05, .14, .08, .12, y + .42, s * .47, hex), frustum(.09, .2, .09, .24, .95, hex).translate(.42, y - 1.25, s * .42));
  p.push(paint(new THREE.CylinderGeometry(.1, .15, .75, 8).translate(.5, y - .45, 0), hex), boxAt(.12, .1, .92, .42, y + .82, 0, EDGE), ell(.09, .17, .06, .52, y + .95, 0, hex));
}
const torso = (p, y, hex) => p.push(paint(new THREE.CylinderGeometry(1.02, .66, 1.8, 16).scale(.55, 1, 1).translate(0, y + .9, 0), hex), ell(.13, .42, .52, .38, y + 1.32, .4, hex), ell(.13, .42, .52, .38, y + 1.32, -.4, hex), ell(.5, .36, 1.18, 0, y + 1.72, 0, hex), paint(new THREE.CylinderGeometry(.3, .38, .5, 10).translate(.05, y + 2.0, 0), hex));
export function pharaoh(seated, hex = WHITE) { // facing +x; about 7.4 m seated with crown, 6.9 m standing
  const p = [];
  if (seated) {
    p.push(boxAt(3.3, .35, 2.5, .3, .17, 0, hex), boxAt(1.9, 2.2, 2.35, -.5, 1.35, 0, hex), boxAt(.4, 1.0, 2.35, -1.25, 2.8, 0, hex)); torso(p, 2.55, hex); nemes(p, 5.05, hex);
    p.push(paint(new THREE.CylinderGeometry(.56, .44, .75, 18).translate(.02, 6.5, 0), hex), paint(new THREE.LatheGeometry([[.4, 0], [.42, .35], [.3, .8], [.17, 1.05], [.2, 1.2], [.13, 1.36], [0, 1.4]].map(q => new THREE.Vector2(...q)), 16).translate(.02, 6.8, 0), hex)); // double crown
    for (const s of [-1, 1]) p.push(paint(new THREE.CylinderGeometry(.36, .46, 2.0, 16).rotateZ(-Math.PI / 2).translate(.6, 2.7, s * .47), hex), paint(new THREE.CylinderGeometry(.37, .25, 2.3, 16).translate(1.42, 1.55, s * .47), hex), ell(.39, .36, .37, 1.44, 2.68, s * .47, hex), boxAt(1.05, .28, .46, 1.72, .48, s * .47, hex), cap(.26, 1.05, -.05, 3.55, s * 1.1, hex, s * -.06), cap(.22, 1.15, .62, 2.95, s * .84, hex, 0, Math.PI / 2 - .12), boxAt(.55, .14, .4, 1.38, 3.1, s * .58, hex));
    p.push(boxAt(1.6, .42, 1.3, .65, 2.78, 0, EDGE), boxAt(.1, .7, .5, 1.5, 2.6, 0, EDGE));
  } else {
    p.push(boxAt(2.3, .55, 2.2, .15, .27, 0, GRANITE), boxAt(.55, 5.4, .95, -.62, 3.2, 0, hex)); torso(p, 3.05, hex); nemes(p, 5.55, hex);
    p.push(paint(new THREE.CylinderGeometry(.68, .92, 1.3, 14).scale(.72, 1, 1).translate(0, 2.65, 0), EDGE), frustum(.12, .5, .1, .2, 1.1, EDGE).translate(.62, 2.0, 0), boxAt(1.0, .16, 1.42, 0, 3.24, 0, EDGE));
    for (const s of [-1, 1]) { const f = s > 0 ? .42 : -.08; p.push(cap(.29, 1.5, f, 1.55, s * .4, hex), ell(.33, .5, .3, f - .04, 1.5, s * .4, hex), boxAt(1.0, .26, .42, f + .28, .68, s * .4, hex), cap(.24, 1.75, 0, 3.75, s * 1.16, hex), ell(.24, .27, .2, .08, 2.65, s * 1.16, hex), paint(new THREE.CylinderGeometry(.27, .27, .18, 12).translate(0, 3.0, s * 1.16), EDGE)); }
  } return p;
}
export function queen(hex = WHITE) { // slender figure in a pleated gown under tall double plumes, 7.2 m
  const p = [boxAt(1.9, 1.1, 1.9, 0, .55, 0, STONE)]; p.push(paint(new THREE.LatheGeometry([[.42, 1.1], [.4, 1.5], [.34, 2.4], [.46, 3.1], [.3, 3.7], [.44, 4.2], [.36, 4.55], [.14, 4.7]].map(q => new THREE.Vector2(...q)), 18).scale(.85, 1, 1.12), hex), boxAt(.75, .16, .34, .25, 1.2, .17, hex), boxAt(.75, .16, .34, .25, 1.2, -.17, hex));
  for (let k = -4; k <= 4; k++) p.push(strut([.34 - Math.abs(k) * .03, 1.3, k * .07], [.3 - Math.abs(k) * .03, 3.0, k * .085], .02, EDGE, null, 4)); p.push(ell(.27, .33, .25, .06, 5.0, 0, hex), frustum(.26, .44, .24, .3, 1.0, hex).translate(-.08, 4.2, 0), ell(.32, .24, .34, -.02, 5.22, 0, hex), paint(new THREE.CylinderGeometry(.34, .3, .3, 16).translate(0, 5.5, 0), EDGE));
  for (const s of [-1, 1]) { p.push(cap(.1, 1.0, .02, 3.75, s * .5, hex), boxAt(.14, 1.75, .3, 0, 6.5, s * .16, 0x8c6b3a), ell(.08, .2, .15, 0, 7.35, s * .16, 0x8c6b3a)); for (let y = 5.8; y < 7.3; y += .18) p.push(boxAt(.17, .04, .28, 0, y, s * .16, 0xb48d4e)); } p.push(cap(.1, .7, .32, 3.95, 0, hex, Math.PI / 2)); return p;
}
export function jackal(hex = WHITE, gold = null) { // recumbent Anubis on its shrine, facing +x
  const b = gold ? 0xc99a3c : 0xe0d5bd, p = [frustum(1.6, .62, 1.45, .55, 1.5, b), boxAt(3.2, .2, 1.35, 0, 1.6, 0, b)];
  p.push(ell(1.05, .33, .34, -.25, 2.0, 0, hex), ell(.38, .5, .33, .62, 2.3, 0, hex), cap(.19, .5, .82, 2.75, 0, hex, 0, -.2), ell(.26, .2, .18, .95, 3.12, 0, hex), cap(.08, .38, 1.28, 3.05, 0, hex, 0, Math.PI / 2 - .12), cap(.07, .8, -1.35, 1.75, 0, hex, 0, -.5)); if (gold) p.push(paint(new THREE.CylinderGeometry(.22, .25, .14, 14).translate(.8, 2.72, 0), GOLD));
  for (const s of [-1, 1]) p.push(cap(.1, 1.0, 1.05, 1.82, s * .2, hex, 0, Math.PI / 2), ell(.45, .3, .13, -.85, 1.95, s * .3, hex), paint(new THREE.ConeGeometry(.09, .6, 8).scale(.7, 1, 1).translate(.82, 3.5, s * .12), gold ? GOLD : hex)); return p;
}
const palmColumn = h => { // bundled papyrus column, as at the Raffles gate
  const p = [paint(new THREE.CylinderGeometry(1.0, 1.05, .5, 20).translate(0, .25, 0), PALE)], N = 10, c = new THREE.LatheGeometry([[.62, .5], [.82, 1.3], [.8, 2.4], [.66, h * .62], [.62, h * .7], [.7, h * .72], [.92, h * .8], [.9, h * .86], [.7, h * .94], [.72, h]].map(q => new THREE.Vector2(...q)), 20); p.push(paint(c, STONE));
  for (let i = 0; i < N; i++) { const a = i / N * 6.2832; p.push(strut([Math.cos(a) * .78, 1, Math.sin(a) * .78], [Math.cos(a) * .6, h * .68, Math.sin(a) * .6], .13, STONE)); } for (const y of [.69, .71, .73]) p.push(paint(new THREE.CylinderGeometry(.72, .72, .1, 18).translate(0, h * y, 0), SHADE)); p.push(boxAt(1.5, .5, 1.5, 0, h + .2, 0, PALE)); return p;
};
const pylon = (w, d, h) => [frustum(w / 2, d / 2, w / 2 * .84, d / 2 * .8, h, STONE), frustum(w / 2 * .84, d / 2 * .8, w / 2 * .93, d / 2 * .98, .9, PALE).translate(0, h, 0), boxAt(w * .93, .35, d * .98, 0, h + 1.05, 0, PALE)]; // battered tower with cavetto cornice, width along x

export function buildWafi(city, veg, graph) {
  const G = new THREE.Group(), S = [], Q = [], D = Math.PI / 180;
  const solid = propMaterial({ roughness: .88, metalness: 0, side: THREE.DoubleSide, name: 'wstone' }), glassM = propMaterial({ roughness: .14, metalness: .55, side: THREE.DoubleSide, envMapIntensity: 1.3, name: 'wglass' });
  const plane = (w, h, m, x, y, z, a, lean = 0) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.rotation.set(-lean, Math.PI / 2 - a, 0, 'YXZ'); q.position.set(x, y, z); q.renderOrder = 8; q.receiveShadow = true; G.add(q); return q; }; // faces direction a

  { // Raffles Dubai: three stepped wings under one glass pyramid, 101 m
    const C = [6096, -7239], T = 101, k = 1.403, W = 11.5, U = [-50.8, 68.4, 186.2].map(a => a * D), fl = 4, line = y => (T - y) / k;
    const wing = (a, fn) => { const c = Math.cos(a), s = Math.sin(a); return (u, y, v) => [C[0] + c * u - s * v, y, C[1] + s * u + c * v]; };
    U.forEach((a, wi) => {
      const P = wing(a), loc = (g, u, y, v) => { const q = P(u, y, v); return g.rotateY(-a).translate(q[0], q[1], q[2]); };
      for (const s of [-1, 1]) {
        const w = s * W; Q.push(tri([P(6, 0, w), P(line(0) - 4, 0, w), P(line(77) , 77, w), P(6, 77, w)], SMOKE, 0x2a2418));             // dark glazing
        for (let y = 8; y < 77; y += fl) S.push(loc(box(line(y) - 8, .16, .14, 0x31474a), (line(y) + 8) / 2, y, w + s * .06)); for (let u = 13; u < line(8); u += 3) S.push(loc(box(.12, T - u * k - 6, .14, 0x31474a), u, (T - u * k - 6) / 2, w + s * .06));
        const tops = [16, 15, 14, 12, 10, 8, 5], bw = 5.5, u0 = 13.5;                                                               // balcony grid, stepping down
        tops.forEach((n, i) => { const u = u0 + i * bw, y1 = n * fl + 2; for (let f = 1; f <= n; f++) { const y = f * fl + 2; S.push(loc(box(bw + .7, .95, 1.7, STONE), u + bw / 2, y - .2, w + s * .85), loc(box(bw - .7, .9, .1, 0x7f9a96), u + bw / 2, y - fl + 1.0, w + s * 1.55)); if ((f * 7 + i * 5 + wi * 3 + s) % 5 < 2) Q.push(loc(box(bw - .8, 2.4, .1, 0x2a3536, WARM), u + bw / 2, y - fl + 2, w + s * .12)); }
          for (const e of [0, 1]) if (!e || (tops[i + 1] ?? 0) < n) S.push(loc(box(.85, y1 + .3, 1.7, STONE), u + e * bw, y1 / 2, w + s * .85)); });
        const A = P(line(0), 0, w + s * 1.1), B = P(line(78), 78, w + s * 1.1), len = Math.hypot(78, 78 / k); S.push(loc(box(len + 2, 3.4, 2.6, PALE).rotateZ(-Math.atan(k)), (line(0) + line(78)) / 2 - 1.2, 39, w + s * .6)); // raking stone beam
        S.push(loc(box(8, 3, 2, PALE), line(77) - 3, 77, w + s * .6));
      }
      for (let y = 6; y < 78; y += fl) { const e = line(y); Q.push(loc(box(2, fl - 1, W * 2 - 1.5, SMOKE, (y / fl | 0) % 3 ? 0xa8763c : 0x2c241a), e - 4.2, y + 1.4, 0)); S.push(loc(box(6, .5, W * 2 + .5, STONE), e - 2.2, y - .4, 0), loc(box(.5, 1.2, W * 2 + .5, PALE), e + .6, y + .1, 0)); } // terraces
      const l2 = Math.hypot(56, 56 / k); S.push(loc(box(l2, 3, 2.4, PALE).rotateZ(-Math.atan(k)), (line(0) + line(56)) / 2 + 2.2, 28, 0)); S.push(loc(box(line(0) - 14, 6, W * 2 + 2, STONE), (line(0) + 6) / 2, 3, 0));
    });
    const ring = []; U.forEach((a, i) => { const P = wing(a), b = wing((U[(i + 1) % 3] + (i === 2 ? 2 * Math.PI : 0) + a) / 2); ring.push(P(line(78), 78, -W), P(line(78), 78, W), b(15.5, 78, 0));
      const g = b(14, 0, 0), am = (U[(i + 1) % 3] + (i === 2 ? 2 * Math.PI : 0) + a) / 2; Q.push(paint(new THREE.CylinderGeometry(4.2, 4.2, 82, 8).translate(g[0], 41, g[2]), GREEN, 0x3c4a34)); for (let y = 6; y < 82; y += 4) S.push(paint(new THREE.CylinderGeometry(4.3, 4.3, .18, 8).translate(g[0], y, g[2]), 0x3b524e)); // lift shafts
      Q.push(tri([b(18.5, 82, 3.4), b(18.5, 82, -3.4), b(3, 97, 0)], 0x86a89f), tri([b(18.5, 82, 3.4), b(10, 82, 5), b(3, 97, 0)], GREEN), tri([b(18.5, 82, -3.4), b(10, 82, -5), b(3, 97, 0)], GREEN)); });
    const mix = (p, t) => [C[0] + (p[0] - C[0]) * t, T + (p[1] - T) * t, C[1] + (p[2] - C[1]) * t];
    ring.forEach((p, i) => { const q = ring[(i + 1) % 9]; Q.push(tri([mix(p, .27), mix(q, .27), q, p], i % 3 ? 0xa3b8ae : 0x8ba59b, 0x101820)); S.push(tri([mix(p, .27), mix(q, .27), [C[0], T, C[1]]], 0xe9dcb4, 0xffb347)); for (let t = .36; t < 1; t += .16) S.push(strut(mix(p, t), mix(q, t), .07, 0xb7c6c0, null, 4)); S.push(strut(p, [C[0], T, C[1]], .16, 0xb7c6c0, null, 4)); });
    S.push(strut([C[0], T, C[1]], [C[0], T + 3, C[1]], .12, 0x8a8f92));

    // entrance gate on the avenue: Akhenaten and Nefertiti either side of four columns
    const a = Math.atan2(7, 45), n = [Math.cos(a), Math.sin(a)], t = [-n[1], n[0]], O = [6155.5, -7228.5], at = (f, r) => [O[0] + n[0] * f + t[0] * r, O[1] + n[1] * f + t[1] * r], turn = a + Math.PI / 2; // t points south, i.e. left when facing the gate
    for (const s of [-1, 1]) { const q = at(-3.5, s * 17.3); S.push(...put(pylon(11, 7.5, 15), q[0], 0, q[1], turn)); }
    const beam = at(-3.5, 0); S.push(...put([boxAt(24.5, 3.6, 5.6, 0, 10.8, 0, STONE), frustum(12.2, 2.8, 12.3, 3.4, .8, PALE).translate(0, 12.6, 0), boxAt(24.6, .3, 6.8, 0, 13.5, 0, PALE), boxAt(24, .5, 16, 0, 9.6, 10, STONE)], beam[0], 0, beam[1], turn));
    for (const r of [-8.1, -2.8, 2.8, 8.1]) { const q = at(-3.2, r); S.push(...put(palmColumn(8.5), q[0], 0, q[1])); }
    for (let i = -2; i <= 2; i++) { const q = at(-13, i * 4.6); Q.push(paint(new THREE.ConeGeometry(2.6, 1.6, 4).rotateY(Math.PI / 4 - a).translate(q[0], 13.6, q[1]), 0xbfcfc8, 0x554422)); } const q0 = at(-13, 0); S.push(...put([boxAt(24, 3, 13, 0, 11.4, 0, STONE)], q0[0], 0, q0[1], turn));
    const dr = at(-33, 0); Q.push(paint(new THREE.CylinderGeometry(20, 20, 6, 40, 1, true).translate(dr[0], 16.5, dr[1]), 0x55706a, WARM)); S.push(paint(new THREE.CylinderGeometry(20.6, 20.6, 4, 40).translate(dr[0], 21, dr[1]), PALE), paint(new THREE.CylinderGeometry(20.4, 20.4, 13.5, 40).translate(dr[0], 6.75, dr[1]), STONE)); // curved lobby drum
    const door = at(-18, 0); Q.push(...put([boxAt(22, 8, .5, 0, 4.6, 0, 0x2a2018, 0xffb860)], door[0], 0, door[1], turn)); for (let i = 0; i < 6; i++) { const q = at(1.5 - i * .5, 0); S.push(...put([boxAt(5, .22 * (i + 1), .6, 0, .11 * (i + 1), 0, PALE)], q[0], 0, q[1], turn)); }
    forecourt(at, turn);
    const M = [canvasMat(720, 1024, (g, w, h) => aten(g, w, h, false, false)), canvasMat(720, 1024, (g, w, h) => aten(g, w, h, true, true))], lean = Math.atan(.75 / 15);
    [1, -1].forEach((s, i) => { const q = at(.02, s * 17.3); plane(8.6, 12.2, M[1 - i], q[0], 7.2, q[1], a, lean); });
    const sign = canvasMat(2048, 200, (g, w, h) => { g.fillStyle = '#5a431f'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `600 ${h * .72}px Georgia,"Times New Roman",serif`; g.fillText('RAFFLES', w * .2, h * .55); g.font = `600 ${h * .8}px Arial,sans-serif`; g.fillText('رافلز', w * .8, h * .45); g.lineWidth = 9; g.strokeStyle = '#5a431f'; for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(w / 2, h * .95); g.quadraticCurveTo(w / 2 + i * 6, h * .4, w / 2 + i * 21, h * (.1 + Math.abs(i) * .09)); g.stroke(); } }); const sg = at(-.62, 0); plane(21.5, 2.1, sign, sg[0], 10.9, sg[1], a);
  }

  function forecourt(at, turn) { // planting from the hotel's own photographs: two date palms on the axis, clipped hedges, flags
    const hedge = 0x3f6b2c; for (const s of [-1, 1]) { for (const [f, r, w, d, h] of [[1.6, 17.3, 12, 1.4, 1], [-2.5, 5.6, 3, 2, 1.6], [2.6, 7, 8, 1, .8]]) { const q = at(f, s * r); S.push(...put([boxAt(w, h, d, 0, h / 2, 0, hedge)], q[0], 0, q[1], turn)); } for (const r of [1.2, 3.6]) { const q = at(1.8, s * r * 1.6); S.push(ell(.7, .95, .7, q[0], .9, q[1], hedge)); } 
      ['#c8102e', '#ffffff', '#00732f'].forEach((c, i) => { const q = at(3.5 - i * 1.4, s * (27 + i * 3.2)); S.push(strut([q[0], 0, q[1]], [q[0], 11, q[1]], .07, 0xdfe2e4), paint(new THREE.BoxGeometry(.05, 1.4, 2.3).rotateY(-.4).translate(q[0], 10, q[1] + 1.15), new THREE.Color(c))); }); }
    if (veg) for (const [ge, m] of veg.palm) { const i = new THREE.InstancedMesh(ge, m, 4), M = new THREE.Matrix4(); [[6, -9], [6, 9], [7, -25], [7, 25]].forEach(([f, r], k) => { const q = at(f, r); i.setMatrixAt(k, M.makeRotationY(k * 1.7).scale(new THREE.Vector3(1.05, 1.05, 1.05)).setPosition(q[0], 0, q[1])); }); i.castShadow = true; i.computeBoundingSphere(); G.add(i); }
  }
  { // Sofitel Dubai The Obelisk, 230 m
    const c = [5892, -7590], a = -35.4 * D, p = [], g = [], half = y => [20 * (1 - y * .00125), 21 * (1 - y * .00125)], fr = (y0, y1, l, grow = 0, hex = DARK, glow = null) => { const A = half(y0), B = half(y1); l.push(frustum(A[0] + grow, A[1] + grow, B[0] + grow, B[1] + grow, y1 - y0, hex, glow).translate(0, y0, 0)); };
    fr(0, 176, g, 0, 0x2c5272); { const A = half(176).map(v => v * .9), B = half(206).map(v => v * .88); g.push(frustum(A[0], A[1], B[0], B[1], 30, 0x2a4c69).translate(0, 176, 0)); } { const A = half(206).map(v => v * .88); g.push(frustum(A[0], A[1], A[0] * .62, A[1] * .62, 9, 0x18212e).translate(0, 206, 0)); p.push(paint(new THREE.ConeGeometry(A[0] * .62 * Math.SQRT2, 15, 4).rotateY(Math.PI / 4).scale(1, 1, A[1] / A[0]).translate(0, 222.5, 0), 0xe8cf94, 0xffb84d)); }
    for (let y = 5; y < 206; y += 4.2) { const A = half(y).map(v => v * (y > 176 ? .885 : 1)); p.push(boxAt(A[0] * 2 + .16, .14, A[1] * 2 + .16, 0, y, 0, 0x3a5f7c)); }
    for (const s of [-1, 1]) { // stone portal frame and louvred bands on the two broad faces
      const face = (w, h, d, x, y, hex, glow) => { const A = half(y); p.push(boxAt(w, h, d, x, y, s * (A[1] + d / 2 - .25), hex, glow)); };
      for (let y = 12; y < 176; y += 4.1) { const A = half(y); for (const e of [-1, 1]) face(3.4, 4.15, 1.5, e * (A[0] - 4.8), y, 0xe4dac6); if (y > 84 && y < 170) { face((A[0] - 6.4) * 2, 1.9, 1.0, 0, y, 0xe9e2d2); if (y % 3 < 1.6) face((A[0] - 7) * 2, 1.5, .3, 0, y + 2.1, 0x26303a, 0x7a5c38); } }
      face((half(174)[0] - 3.2) * 2, 6, 1.5, 0, 173, 0xcbbd9f); face((half(81)[0] - 3.2) * 2, 3.4, 1.5, 0, 82, 0xcfc2a6); face((half(14)[0] - 3.2) * 2, 5, 1.5, 0, 14, 0xcfc2a6);
    }
    for (const s of [-1, 1]) for (let y = 12; y < 174; y += 4.1) { const A = half(y); for (const e of [-1, 1]) p.push(boxAt(1.4, 4.15, 6 - y * .012, s * (A[0] + .1), y, e * (A[1] - 2.6), 0xe4dac6)); } // slab edges on the glass sides
    p.push(boxAt(46, 11, 48, 0, 5.5, 0, STONE), boxAt(47, .8, 49, 0, 11.2, 0, PALE)); S.push(...put(p, c[0], 0, c[1], a)); Q.push(...put(g, c[0], 0, c[1], a));
    const m = canvasMat(1024, 140, (k, w, h) => { k.fillStyle = '#b8862f'; k.font = `700 ${h * .9}px Arial,sans-serif`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('The Obelisk', w / 2, h / 2, w * .96); }, { emissive: 0xffb050, emissiveIntensity: .25 });
    for (const s of [0, 1]) { const q = a + Math.PI / 2 + s * Math.PI, r = half(82)[1] + 1.35; plane(23, 3.1, m, c[0] + Math.cos(q) * r, 82, c[1] + Math.sin(q) * r, q); }
  }

  { // Wafi Mall: granite obelisk on the roundabout, roof pyramids, relief pylons
    const pyr = (x, z, b, y0, y1, a, hex, list, tip, glow) => { const h = y1 - y0; list.push(paint(new THREE.ConeGeometry(b / Math.SQRT2, h, 4).rotateY(Math.PI / 4 - a).translate(x, y0 + h / 2, z), hex, glow)); const f = .16; S.push(paint(new THREE.ConeGeometry(b / Math.SQRT2 * f + .05, h * f + .05, 4).rotateY(Math.PI / 4 - a).translate(x, y1 - h * f / 2 + .05, z), tip, 0xffb347));
      for (let t = .25; t < 1; t += .12) { const r = b / Math.SQRT2 * t, y = y1 - h * t; for (let i = 0; i < 4; i++) { const p = i * Math.PI / 2 + a + Math.PI / 4, q = p + Math.PI / 2; S.push(strut([x + Math.cos(p) * r, y, z + Math.sin(p) * r], [x + Math.cos(q) * r, y, z + Math.sin(q) * r], .07, list === Q ? 0xd9e4e0 : SHADE, null, 4)); } } S.push(paint(frustum(b / 2 + 1, b / 2 + 1, b / 2 + 1, b / 2 + 1, 1.6, PALE).rotateY(-a).translate(x, y0 - 1.2, z), PALE)); };
    pyr(5950, -7466, 37, 15, 36, .94, 0xaec4ba, Q, 0xe9dcb4, 0x1e4038); pyr(6060.5, -7456.5, 36, 14.6, 32.5, .94, 0xe8ddc6, S, 0xe3c58a);
    const reg = canvasMat(640, 800, registers), rp = (x, z, a, w = 11, h = 17.5) => { S.push(...put(pylon(w, 6, h), x, 0, z, a + Math.PI / 2)); plane(w * .74, h * .8, reg, x + Math.cos(a) * 2.75, h * .53, z + Math.sin(a) * 2.75, a, Math.atan(.6 / h)); };
    const lane = (x, z) => graph.near(x, z, 2).some(c => c.d < graph.e[c.e].w / 2 + 2.6);
    // mall walls: plinth, cavetto cornice, slotted panels
    for (const r of city.custom.wafi || []) for (let i = 0; i < r.length - 2; i += 2) {
      const x = r[i], z = r[i + 1], dx = r[i + 2] - x, dz = r[i + 3] - z, l = Math.hypot(dx, dz); if (l < 1.5) continue; const cx = x + dx / 2, cz = z + dz / 2, plain = Math.hypot(cx - 6042, cz + 7444) < 27 || Math.hypot(cx - 5952, cz + 7415) < 14 || Math.hypot(cx - 6090, cz + 7395) < 6; const an = Math.atan2(dz, dx), mid = (h, w, d, y, u, hex) => S.push(paint(new THREE.BoxGeometry(w, h, d).rotateY(-an).translate(x + dx * u, y, z + dz * u), hex));
      mid(.9, l + .8, 1.3, 13.7, .5, PALE); mid(.3, l + .3, .8, 12.8, .5, SHADE); for (let k = 0, m = Math.max(1, Math.round(l / 3)); k < m; k++) if (!lane(x + dx * (k + .5) / m, z + dz * (k + .5) / m)) mid(1.1, l / m + .05, .7, .55, (k + .5) / m, SHADE);
      if (l > 7 && !plain) for (let k = 0, m = Math.floor(l / 5.5); k < m; k++) { const u = (k + .5) / m; if (lane(x + dx * u, z + dz * u)) continue; mid(6.2, 1.9, .5, 7.2, u, PALE); mid(5.5, 1.25, .62, 7.1, u, 0x8d7b60); }
    }
    statues(S, Q, G, rp, plane, graph); tennis(S, G); for (const h of city.custom.wafi.slice(1)) courtyard(G, h, graph);
  }
  const s = new THREE.Mesh(merge(S), solid), q = new THREE.Mesh(merge(Q), glassM); for (const m of [s, q]) { m.castShadow = m.receiveShadow = true; G.add(m); }
  return G;
}

const obelisk = (h, b, hex) => [boxAt(b * 1.9, .5, b * 1.9, 0, .25, 0, hex), boxAt(b * 1.45, 1.0, b * 1.45, 0, 1, 0, hex), frustum(b / 2, b / 2, b * .34, b * .34, h - 1.5 - b, hex).translate(0, 1.5, 0), paint(new THREE.ConeGeometry(b * .34 * Math.SQRT2, b * 1.05, 4).rotateY(Math.PI / 4).translate(0, h - b * .5, 0), hex)];
function wallScene(g, w, h) { // gods and king in sunk relief, as on the courtyard front
  g.strokeStyle = '#a07a42'; g.fillStyle = 'rgba(176,136,74,.2)'; g.lineJoin = 'round';
  const fig = (x, y, H, dir, crown) => { g.save(); g.translate(x, y); g.scale(dir * H, H); g.lineWidth = 5 / H; const P = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); };
    g.beginPath(); g.arc(.01, -.86, .05, 0, 7); g.fill(); g.stroke(); P(-.13, -.75, .13, -.75, .07, -.54, .11, -.33, .02, -.3, -.12, -.33, -.07, -.54); g.closePath(); g.fill(); g.stroke(); P(-.08, -.33, -.13, -.02, -.02, -.02); g.stroke(); P(.06, -.33, .11, -.02, .22, -.02); g.stroke(); P(-.03, -.3, -.05, -.02); g.stroke(); P(.13, -.74, .24, -.6, .36, -.7); g.stroke(); P(-.13, -.74, -.18, -.55, -.12, -.42); g.stroke();
    if (crown) { P(-.05, -.9, -.045, -1.0, .0, -1.1, .03, -1.0, .06, -.9); g.stroke(); } else { g.beginPath(); g.arc(.01, -1.0, .055, 0, 7); g.stroke(); P(-.07, -.94, -.09, -1.05); g.stroke(); P(.08, -.94, .11, -1.05); g.stroke(); } g.restore(); };
  fig(w * .16, h * .86, h * .66, 1, 1); fig(w * .5, h * .86, h * .66, -1, 0); fig(w * .82, h * .86, h * .66, -1, 1);
  for (const [x, n] of [[.32, 3], [.66, 3], [.96, 2]]) for (let i = 0; i < n; i++) column(g, w * x + i * h * .055 - h * .06, h * .1, h * .26, h * .045, i + n, i < 2);
  g.lineWidth = 4; g.beginPath(); g.moveTo(0, h * .875); g.lineTo(w, h * .875); g.stroke(); for (let i = 0; i < 60; i++) { g.beginPath(); g.moveTo(w * (i + .5) / 60, h * .89); g.lineTo(w * (i + .5) / 60, h * .97); g.stroke(); }
}
function tennis(S, G) { // Pharaohs' Club: three courts side by side, wrapped in green netting
  const X = 6036.4, Z = -7576.4, a = Math.atan2(-33.4, 5), W = 54.4, L = 34.6, H = 5.2, c = Math.cos(a), s = Math.sin(a), P = (u, v) => [X + c * u - s * v, Z + s * u + c * v]; // u along a court, v across
  const cv = document.createElement('canvas'); cv.width = 1740; cv.height = 1108; const g = cv.getContext('2d'), k = 32; g.fillStyle = '#2f6b45'; g.fillRect(0, 0, 1740, 1108); // a third-size bay per court
  for (let i = 0; i < 3; i++) { g.save(); g.translate(1740 * (i + .5) / 3, 554); const w = 10.97 * k, l = 23.77 * k; g.fillStyle = '#2b5f93'; g.fillRect(-w / 2, -l / 2, w, l); g.strokeStyle = '#f3f3ee'; g.lineWidth = 2.6; const r = (x, y, p, q) => g.strokeRect(x * k, y * k, p * k, q * k); r(-5.485, -11.885, 10.97, 23.77); r(-4.115, -11.885, 8.23, 23.77); r(-4.115, -6.4, 8.23, 12.8); g.beginPath(); g.moveTo(0, -6.4 * k); g.lineTo(0, 6.4 * k); g.stroke(); g.restore(); }
  const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 8;
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, L).rotateX(-Math.PI / 2).rotateY(-(a - Math.PI / 2)).translate(X, 0, Z), new THREE.MeshStandardMaterial({ map: ct, roughness: .95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); fl.renderOrder = -8; fl.receiveShadow = true; G.add(fl);
  // woven net: solid enough to screen the courts, open enough to see through close up
  const nc = document.createElement('canvas'); nc.width = nc.height = 128; const n = nc.getContext('2d'); n.fillStyle = 'rgba(22,104,58,.72)'; n.fillRect(0, 0, 128, 128); n.strokeStyle = 'rgba(12,74,40,.98)'; n.lineWidth = 3; for (let i = 0; i < 128; i += 8) { n.beginPath(); n.moveTo(i, 0); n.lineTo(i, 128); n.moveTo(0, i); n.lineTo(128, i); n.stroke(); }
  const net = (w, h, op) => { const t = new THREE.CanvasTexture(nc); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 2, h / 2); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: op, roughness: 1, side: THREE.DoubleSide, depthWrite: false }); };
  const side = (u0, v0, u1, v1) => { const A = P(u0, v0), B = P(u1, v1), l = Math.hypot(B[0] - A[0], B[1] - A[1]), an = Math.atan2(B[1] - A[1], B[0] - A[0]), N = Math.round(l * 1.2), ge = new THREE.PlaneGeometry(l, H, N, 4), p = ge.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 1.9) * .07 * (1 - Math.abs(p.getY(i)) / H)); ge.computeVertexNormals(); const m = new THREE.Mesh(ge.rotateY(-an).translate((A[0] + B[0]) / 2, H / 2 + .05, (A[1] + B[1]) / 2), net(l, H, 1)); m.renderOrder = 9; m.castShadow = m.receiveShadow = true; G.add(m);
    for (let i = 0, q = Math.round(l / 4.5); i <= q; i++) { const x = A[0] + (B[0] - A[0]) * i / q, z = A[1] + (B[1] - A[1]) * i / q; S.push(paint(new THREE.CylinderGeometry(.06, .06, H + .15, 6).translate(x, H / 2, z), 0x2a5a3c)); } for (const y of [.1, H]) S.push(strut([A[0], y, A[1]], [B[0], y, B[1]], .045, 0x2a5a3c, null, 5)); };
  const u = L / 2, v = W / 2; side(-u, -v, u, -v); side(u, -v, u, v); side(u, v, -u, v); side(-u, v, -u, -v);
  { const ge = new THREE.PlaneGeometry(W, L, 24, 16).rotateX(-Math.PI / 2), p = ge.attributes.position; for (let i = 0; i < p.count; i++) { const fx = Math.abs(((p.getX(i) / W + .5) * 3) % 1 - .5) * 2; p.setY(i, -.9 * (1 - fx * fx) * (1 - (2 * p.getZ(i) / L) ** 2)); } ge.computeVertexNormals(); const m = new THREE.Mesh(ge.rotateY(-(a - Math.PI / 2)).translate(X, H + .1, Z), net(W, L, .55)); m.renderOrder = 10; G.add(m); } // light net overhead
  for (let i = -1; i <= 1; i++) { const q = P(0, i * W / 3), e = r => P(0, i * W / 3 + r), A = e(-6.4), B = e(6.4); for (const w of [A, B]) S.push(paint(new THREE.CylinderGeometry(.05, .05, 1.1, 6).translate(w[0], .55, w[1]), 0x1d2124)); S.push(strut([A[0], 1.0, A[1]], [B[0], 1.0, B[1]], .045, 0xf2f2ee, null, 4), paint(new THREE.BoxGeometry(.03, .85, 12.8).rotateY(-a).translate(q[0], .52, q[1]), 0x20282a)); }
  for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const q = P(e * (u - .35), -v + W * i / 3 + (i === 0 ? .4 : i === 3 ? -.4 : 0)); S.push(paint(new THREE.CylinderGeometry(.09, .13, 10, 8).translate(q[0], 5, q[1]), 0x8c9296), paint(new THREE.BoxGeometry(.5, .35, 1.5).rotateY(-a).translate(q[0] - c * e * .3, 10, q[1] - s * e * .3), 0xdfe4e6, 0xfff1d0)); }
}
function courtyard(G, ring, graph) { // block paving, planted islands and cycads
  const sh = new THREE.Shape(); for (let i = 0; i < ring.length; i += 2) i ? sh.lineTo(ring[i], -ring[i + 1]) : sh.moveTo(ring[i], -ring[i + 1]);
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#7d7972'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) { const v = 142 + ((x * 37 + y * 53) % 11) * 4; g.fillStyle = `rgb(${v + 6},${v},${v - 9})`; g.fillRect(x * 32 + (y & 1) * 16 + 1, y * 16 + 1, 30, 14); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(.4, .4); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: .92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.renderOrder = -8; m.receiveShadow = true; m.name = 'paving'; G.add(m);
  const inside = (x, z) => { let k = false; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) { const a = ring[i], b = ring[i + 1], p = ring[j], q = ring[j + 1]; if (b > z !== q > z && x < (p - a) * (z - b) / (q - b) + a) k = !k; } return k; };
  const L = []; for (let i = 0; i < 11; i++) for (const e of [0, 1, 2]) { const a = i * 2.4, r0 = e * .42, r1 = r0 + .5, y = [.45, .95, 1.1, .8]; L.push(tri([[Math.cos(a) * r0, y[e], Math.sin(a) * r0], [Math.cos(a + .16) * r1, y[e + 1], Math.sin(a + .16) * r1], [Math.cos(a) * (r1 + .1), y[e + 1] - .06, Math.sin(a) * (r1 + .1)], [Math.cos(a - .16) * r1, y[e + 1], Math.sin(a - .16) * r1]], e & 1 ? 0x4c6b2c : 0x3f5c26)); } L.push(paint(new THREE.CylinderGeometry(.16, .22, .6, 7).translate(0, .3, 0), 0x5b4a34));
  const cy = merge(L), bed = paint(new THREE.IcosahedronGeometry(1, 1).scale(1.05, .34, 1.05).translate(0, .12, 0), 0x4a6a2c), P = [], B = [];
  for (let x = 5930; x < 6080; x += 1.3) for (let z = -7478; z < -7340; z += 1.3) { if (!inside(x, z) || Math.hypot(x - 6042, z + 7444) < 25 || Math.hypot(x - 5952, z + 7415) < 17) continue; const d = Math.min(...graph.near(x, z, 6).map(c => c.d - graph.e[c.e].w / 2)); if (d > 2.6 && d < 7) { B.push([x, z]); if (B.length % 13 === 0) P.push([x, z]); } }
  for (const [ge, l] of [[bed, B], [cy, P]]) { const mt = propMaterial({ roughness: 1, metalness: 0, envMapIntensity: .35 }); mt.side = THREE.DoubleSide; const I = new THREE.InstancedMesh(ge, mt, l.length), M = new THREE.Matrix4(); l.forEach(([x, z], i) => I.setMatrixAt(i, M.makeRotationY(i * 1.3).setPosition(x, ge === cy ? .2 : 0, z).multiply(new THREE.Matrix4().makeScale(1, ge === cy ? 1 : .75 + (i * 7 % 5) * .12, 1)))); I.castShadow = I.receiveShadow = true; I.frustumCulled = false; G.add(I); }
}
function statues(S, Q, G, rp, plane, graph) {
  const ok = (x, z, m = .8) => graph.near(x, z, 3).every(c => c.d > graph.e[c.e].w / 2 + m), frame = (x, z, a) => { const n = [Math.cos(a), Math.sin(a)], e = [-n[1], n[0]]; return (f, r) => [x + n[0] * f + e[0] * r, z + n[1] * f + e[1] * r]; };
  const add = (list, q, a, s = 1, m) => { for (const g of list) { const b = g.attributes.aG; for (let i = 0; i < b.count; i++) b.setXYZ(i, .05, .035, .019); } if (ok(q[0], q[1], m)) S.push(...put(list, q[0], 0, q[1], a, s)); else console.info('statue skipped, too close to a lane', q); };
  const glyphs = (hex, w, h) => canvasMat(256, 2048, (g, W, H) => { g.strokeStyle = hex; column(g, W * .28, 30, H - 60, W * .36, 3, true); column(g, W * .72, 30, H - 60, W * .36, 5, true); });
  const needle = (x, z, a, h, b, hex, ink) => { S.push(...put(obelisk(h, b, hex), x, 0, z, a)); const L = h - 3 - b, m = glyphs(ink); for (let i = 0; i < 4; i++) { const q = a + i * Math.PI / 2, r = b * .425 + .03; plane(b * .62, L * .94, m, x + Math.cos(q) * r, 1.7 + L / 2, z + Math.sin(q) * r, q, Math.atan(b * .16 / (h - 1.5 - b))); } };
  { // courtyard front: granite portal between two obelisks, a seated and a standing king either side
    const a = Math.atan2(.59, -.81), at = frame(6042.5, -7443.5, a), t = a + Math.PI / 2, P = (l, f, r) => { const q = at(f, r); S.push(...put(l, q[0], 0, q[1], t)); }, V = (l, f, r) => { const q = at(f, r); Q.push(...put(l, q[0], 0, q[1], t)); };
    P([boxAt(2.4, 10.6, 1.2, -3.7, 5.3, 0, GRANITE), boxAt(2.4, 10.6, 1.2, 3.7, 5.3, 0, GRANITE), boxAt(9.8, 3, 1.2, 0, 9.4, 0, GRANITE), boxAt(.8, 10.6, 5, -4.7, 5.3, 2.4, GRANITE), boxAt(.8, 10.6, 5, 4.7, 5.3, 2.4, GRANITE), boxAt(10.4, .8, 1.9, 0, 11.3, 0, 0xc99f4a), boxAt(10.2, .5, 5, 0, 10.8, 2.2, GRANITE)], .2, 0); V([boxAt(5.1, 8, .3, 0, 4, 0, 0x6d7a7c, 0xffc27a)], .1, 0); for (const x of [-1.7, 0, 1.7]) P([boxAt(.12, 8, .4, x, 4, 0, 0x30302e)], .15, 0); P([boxAt(5.1, .15, .4, 0, 3.2, 0, 0x30302e)], .15, 0);
    const pr = canvasMat(256, 1024, (g, w, h) => { g.strokeStyle = '#d9c3ae'; registers(g, w * 1.9, h); }); for (const r of [-3.7, 3.7]) { const q = at(.84, r); plane(2.1, 9.6, pr, q[0], 5.4, q[1], a); }
    const ws = canvasMat(2048, 1280, wallScene); for (const s of [-1, 1]) {
      const ob = at(1.8, s * 7.4); if (ok(...ob)) needle(ob[0], ob[1], a, 17.5, 2.7, GRANITE, '#d8bfae');
      add(pharaoh(true), at(-.6, s * 12.6), a, 1.22); add(pharaoh(false), at(-1.9, s * 18.8), a, 1.12);
      const w = at(-4.05, s * 15.3); plane(14.5, 9.8, ws, w[0], 7.2, w[1], a); for (const r of [9.6, 15.8]) V([boxAt(1.2, 8, .5, 0, 4.6, 0, 0x181a1a, 0x8a5a28)], -4.15, s * r);
      const f = at(1.6, s * 9.9); for (const [dy, h, c, z, w2] of [[12.6, 1.6, 0xd01f2a, 0, 2.1], [6.9, 9.8, 0x111111, .7, .7], [6.9, 9.8, 0xf4f4f0, 0, .7], [6.9, 9.8, 0x0a7a3a, -.7, .7]]) S.push(...put([boxAt(w2, h, .06, z, dy, 0, c)], f[0], 0, f[1], t)); for (const e of [-1.2, 1.2]) S.push(...put([boxAt(.12, 14, .12, e, 7, 0, 0x5a4a3c)], f[0], 0, f[1], t));
      for (const r of [1.3, 3.7]) add(jackal(), at(3.1, s * r), a, .72, .3);
    }
    // round window in the pyramid above the portal
    const y = 24, k = (32.5 - 14.6) / 18, f = -22.2 + (32.5 - y) / k, q = at(f + .3, 0), tilt = Math.PI / 2 - Math.atan(k), W = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-tilt, Math.PI / 2 - a, 0, 'YXZ')).setPosition(q[0], y, q[1]); Q.push(paint(new THREE.CircleGeometry(1.9, 32).scale(1.25, 1, 1), 0x27343c, 0x6a4a20).applyMatrix4(W)); S.push(paint(new THREE.TorusGeometry(1.9, .12, 6, 40).scale(1.25, 1, 1), 0x7a6a52).applyMatrix4(W));
  }
  { // second courtyard door: two striding colossi beside tall glazing, jackals along the kerb
    const a = Math.atan2(.75, .67), at = frame(5952.5, -7415.5, a), t = a + Math.PI / 2, q = at(.15, 0); Q.push(...put([boxAt(8, 11, .5, 0, 5.5, 0, 0x4a5c5e, 0xffc27a)], q[0], 0, q[1], t)); for (let x = -4; x <= 4; x += 1.6) S.push(...put([boxAt(.12, 11, .6, x, 5.5, 0, 0x5b5648)], q[0], 0, q[1], t));
    const m = canvasMat(700, 1280, (g, w, h) => { g.strokeStyle = '#a07a42'; g.fillStyle = 'rgba(176,136,74,.25)'; aten(g, w, h, false, false); }); for (const s of [-1, 1]) { add(pharaoh(false), at(1.7, s * 5.6), a, 1.25, .2); const p = at(.1, s * 10); plane(5.2, 10, m, p[0], 6.8, p[1], a); }
    for (const [f, r] of [[2.2, -9], [2.2, 9], [2.2, -11.5], [2.2, 11.5]]) add(jackal(), at(f, r), a, .75, .2);
  }
  { // east drive-through: queens on the piers, tall relief pylon beside it
    const a = Math.atan2(-.76, .65), at = frame(6093, -7393, a); for (const s of [-1, 1]) add(queen(), at(1.2, s * 5.2), a, .95, .3); const p = at(.6, -13); rp(p[0], p[1], a); const reg = canvasMat(640, 800, registers), q = at(.6, -13 + 5.05); plane(4, 13, reg, q[0], 9.2, q[1], a + Math.PI / 2, Math.atan(.9 / 17.5));
  }
  { // the roundabout between the mall and the Sofitel: replica of the Luxor obelisk of Paris, gold tip, gold-painted island
    const x = 5953.2, z = -7549, a = -.64, r = 12, P = l => S.push(...put(l, x, 0, z, a)), GILT = 0xdc9a14, W = 0x8f8a80;
    const isl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .22, 72).translate(x, .1, z), new THREE.MeshStandardMaterial({ color: GILT, roughness: .4, metalness: .3, emissive: 0x3a2400, envMapIntensity: 1 })); isl.receiveShadow = true; isl.name = 'gold roundabout'; G.add(isl);
    for (let i = 0; i < 48; i++) { const q = i / 48 * Math.PI * 2; S.push(paint(new THREE.BoxGeometry(.32, .3, r * Math.PI * 2 / 48 + .02).rotateY(-q).translate(x + Math.cos(q) * r, .15, z + Math.sin(q) * r), i & 1 ? 0x1d1d1c : 0xe9c23a)); }
    P([boxAt(8.4, .45, 8.4, 0, .4, 0, W), boxAt(7.2, .45, 7.2, 0, .85, 0, W), boxAt(6, .5, 6, 0, 1.3, 0, W), frustum(2.1, 2.1, 1.95, 1.95, 4.6, 0xa39d92).translate(0, 1.5, 0), boxAt(4.7, .5, 4.7, 0, 6.3, 0, W), boxAt(4, .6, 4, 0, 6.8, 0, W),
      frustum(1.5, 1.5, 1.02, 1.02, 23, 0x86602a, 0x3a2408).translate(0, 7.1, 0), paint(new THREE.ConeGeometry(1.02 * Math.SQRT2, 3, 4).rotateY(Math.PI / 4).translate(0, 31.6, 0), 0xf0b640, 0x5a3a0c)]);
    const m = canvasMat(384, 3072, (g, w, h) => { g.strokeStyle = '#f0c56c'; for (let i = 0; i < 3; i++) column(g, w * (.18 + i * .32), 20, h - 40, w * .27, i * 2 + 3, i === 1); }); for (let i = 0; i < 4; i++) { const q = a + i * Math.PI / 2, d = 1.26 + .03; plane(2.05, 22.2, m, x + Math.cos(q) * d, 18.6, z + Math.sin(q) * d, q, Math.atan(.48 / 23)); }
    for (let i = 0; i < 4; i++) { const q = a + Math.PI / 4 + i * Math.PI / 2; S.push(paint(new THREE.CylinderGeometry(.25, .3, .4, 10).translate(x + Math.cos(q) * 7.5, .4, z + Math.sin(q) * 7.5), 0x2a2c2e, 0xffd9a0)); }
  }
  needle(6171, -7323, -.79, 28, 3.3, 0x86695a, '#7a5548');                       // the obelisk on the corner by Raffles
  const sg = canvasMat(1536, 420, (g, w, h) => { g.fillStyle = '#9a7434'; g.font = `800 ${h * .98}px "Gill Sans","Futura","Century Gothic",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; [...'WAFI'].forEach((c, i) => g.fillText(c, w * [.18, .47, .73, .93][i], h * .54)); });
  for (const [x, z, a] of [[6183, -7331, -.79], [6235, -7386, -.79]]) { const n = [Math.cos(a), Math.sin(a)]; S.push(...put([boxAt(.35, 1.7, 5.8, 0, 2, 0, 0xf1ede2), frustum(1.5, 3.1, 1.6, 3.2, .85, 0xe9e4d8)], x, 0, z, a)); for (const s of [1, -1]) plane(5.4, 1.48, sg, x + n[0] * s * .19, 2, z + n[1] * s * .19, a + (s < 0 ? Math.PI : 0)); }
  for (const s of [-1, 1]) add(jackal(0x14161f, true), frame(5915, -7554, -.64)(3, s * 3), -.64, .8, .3);      // black and gold pair at the Sofitel door
}
