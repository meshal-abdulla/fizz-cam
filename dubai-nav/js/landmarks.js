// Hand-modelled Dubai landmarks, placed on their real footprints.
import * as THREE from 'three';
import { Facades, paint, merge, boxAt, strut } from './geom.js';
import { propMaterial } from './materials.js';

export function buildLandmarks(city, facadeMat) {
  const G = new THREE.Group(), F = new Facades(), P = [], C = city.custom, at = (g, c) => g.translate(c.x, 0, c.z);
  const D = Math.PI / 180;

  { // Burj Khalifa: hexagonal core, three wings stepping back in a spiral, spire to 828 m
    const c = C['burj khalifa'], hex = 0xb4bcc2;
    const cap = (a, L, w) => { // rounded wing, interior-left winding
      const r = [], ca = Math.cos(a), sa = Math.sin(a), T = (u, v) => r.push([c.x + u * ca - v * sa, c.z + u * sa + v * ca]);
      T(0, -w); for (let k = -3; k <= 3; k++) { const t = k / 3 * Math.PI / 2; T(L - w + Math.cos(t) * w, Math.sin(t) * w); } T(0, w); return r;
    };
    const tiers = [[58, 11.5], [51, 11], [44, 10.6], [37.5, 10], [31, 9.4], [25, 8.6], [19.5, 7.6], [15, 6.6]];
    for (let w = 0; w < 3; w++) {
      const a = (97 + w * 120) * D; let y = 0;
      tiers.forEach(([L, r], i) => {
        const y1 = 95 + (i * 3 + w) * 21.2;
        F.prism([cap(a, L, r)], y, y1, 2, 40 + w, { hex, base: 0 });
        F.prism([cap(a, L - 6, r - 3)], y1, y1 + 4, 5, 3, { hex: 0x8f989e }); y = y1 - .01;
      });
      F.prism([cap(a, 72, 15)], 0, 14, 3, 9, { hex: 0xcfc8bb });
    }
    const ngon = (n, r, o = 0) => Array.from({ length: n }, (_, i) => [c.x + Math.cos(i / n * 6.2832 + o) * r, c.z + Math.sin(i / n * 6.2832 + o) * r]);
    [[0, 586, 13], [586, 622, 9.5], [622, 660, 6.8], [660, 706, 4.6]].forEach(([a, b, r]) => F.prism([ngon(12, r)], a, b, 2, 41, { hex, base: 0 }));
    P.push(at(paint(new THREE.CylinderGeometry(.7, 2.6, 122, 10).translate(0, 767, 0), 0xc3cace, 0x332a20), c), at(boxAt(1.2, 1.2, 1.2, 0, 828, 0, 0xff4030, 0xff2010), c));
    for (const [r, y] of [[40, .3]]) P.push(at(paint(new THREE.CylinderGeometry(r, r, .4, 40).translate(0, y, 0), 0xb9b2a4), c));
  }
  { // Burj Al Arab: mast at the seaward apex, sail of white fabric between the wings
    const c = C['burj al arab'], A = [c.x - 54.7, c.z - 41.9], B = [c.x - 3.8, c.z + 46], E = [c.x + 42.2, c.z - 16.5], N = 26, H = 270;
    const cut = t => 1 - .93 * t ** 2.5, L = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    const tri = t => { const k = cut(t), b = L(A, B, k), e = L(A, E, k); return { b, e }; };
    const sail = [], band = [];
    for (let i = 0; i < N; i++) {
      const y0 = 6 + i / N * H, y1 = 6 + (i + 1) / N * H, p = tri(i / N), q = tri((i + 1) / N);
      F.prism([[A, p.e, p.b].map(v => [...v])], y0, y1, 2, 12, { hex: 0xe8ecee, base: 6, roof: i === N - 1, top: [A, q.e, q.b].map(v => [...v]) });
      const ox = (c.x + 22 - A[0]) / 90 * 1, oz = (c.z + 15 - A[1]) / 90;
      const M = 8; for (let k = 0; k < M; k++) {
        const pt = (s, u) => { const v = L(s.b, s.e, u), o = Math.sin(u * Math.PI) * 13 * cut((i + .5) / N); return [v[0] + ox * o, v[1] + oz * o]; };
        const a0 = pt(p, k / M), a1 = pt(p, (k + 1) / M), b0 = pt(q, k / M), b1 = pt(q, (k + 1) / M);
        sail.push(a0[0], y0, a0[1], a1[0], y0, a1[1], b1[0], y1, b1[1], a0[0], y0, a0[1], b1[0], y1, b1[1], b0[0], y1, b0[1]);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sail, 3)); g.computeVertexNormals();
    const s = new THREE.Mesh(paint(g, 0xf3f1ec, 0x3a2f5a), propMaterial({ side: THREE.DoubleSide, roughness: .7, name: 'sail' })); s.castShadow = s.receiveShadow = true; G.add(s);
    P.push(strut([A[0], 0, A[1]], [A[0], 300, A[1]], 2.2, 0xe9ecee), strut([A[0], 300, A[1]], [A[0], 321, A[1]], .6, 0xe9ecee, 0x40404a));
    for (const Q of [B, E]) for (let i = 0; i < 18; i++) { // external bow trusses
      const w = t => { const k = cut(t) + .1 * Math.sin(Math.PI * Math.min(1, t * 1.02)); return [A[0] + (Q[0] - A[0]) * k, 4 + t * 284, A[1] + (Q[1] - A[1]) * k]; };
      P.push(strut(w(i / 18), w((i + 1) / 18), 1.5, 0xf0f1f0));
      if (i % 4 === 2) P.push(strut(w(i / 18), [A[0], 4 + (i / 18) * 284 - 26, A[1]], .9, 0xe8eaea));
    }
    const h = L(A, [c.x + 18, c.z + 14], -.25); P.push(paint(new THREE.CylinderGeometry(12, 9, 2.4, 28).translate(h[0], 212, h[1]), 0xdfe3e2), strut([h[0], 211, h[1]], [A[0], 196, A[1]], 2, 0xe8eaea));
    P.push(paint(new THREE.CylinderGeometry(76, 82, 6, 40).translate(c.x - 6, 1.5, c.z), 0xcdbf9f));
  }
  { // Museum of the Future: stainless torus with Arabic calligraphy windows
    const c = C['museum of the future'], cv = document.createElement('canvas'); cv.width = 2048; cv.height = 1024; const g = cv.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 1024); g.fillStyle = '#fff'; g.direction = 'rtl'; g.textAlign = 'center';
    const T = ['لن نعيش مئات السنين ولكن يمكن أن نبدع', 'المستقبل سيكون لمن يستطيع تخيله', 'وتصميمه وتنفيذه', 'المستقبل لا ينتظر المستقبل'];
    for (let i = 0; i < 7; i++) { g.font = `bold ${120 + (i * 37) % 50}px "Noto Naskh Arabic","Geeza Pro","Traditional Arabic",serif`; g.fillText(T[i % 4], 1024, 110 + i * 142, 2040); }
    const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = 8;
    const geo = new THREE.TorusGeometry(1, .36, 36, 96), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * 38 * (1 + .06 * y), y * 27 + 41, z * 38); }
    geo.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0xc9ced2, metalness: .95, roughness: .22, roughnessMap: null, emissiveMap: tx, emissive: 0xdfeaff, emissiveIntensity: 0, map: null });
    m.onBeforeCompile = s => { s.uniforms.uT = { value: tx }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=uv;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;uniform sampler2D uT;').replace('#include <color_fragment>', 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.04,.05),texture2D(uT,vQ*vec2(3.,1.)).r);'); };
    const o = new THREE.Mesh(geo, m); o.rotation.y = -c.a; o.position.set(c.x, 0, c.z); o.castShadow = o.receiveShadow = true; o.userData.museum = m; tx.repeat.set(3, 1); G.add(o);
    const hill = paint(new THREE.SphereGeometry(1, 40, 14, 0, 6.2832, 0, Math.PI / 2).scale(62, 15, 34).rotateY(-c.a), 0x4c6a2c); P.push(at(hill, c));
    G.userData.museum = m;
  }
  { // Dubai Frame
    const c = C['dubai frame'], R = (g) => g.rotateY(-c.a).translate(c.x, 0, c.z), gold = 0xc59a45, L = 46.5;
    const q = [];
    for (const s of [-1, 1]) { q.push(boxAt(15, 150, 7, s * (L - 7.5), 75, 0, 0x7d8a90, 0x2a2116)); for (const z of [-1, 1]) for (const x of [-6.6, 6.6]) q.push(boxAt(1.8, 150, 1.4, s * (L - 7.5) + x, 75, z * 3.4, gold, 0x6b4a14)); }
    q.push(boxAt(93, 9.5, 7.4, 0, 145, 0, 0x7d8a90, 0x4a3a20)); for (const y of [150, 140.4]) q.push(boxAt(93, 1.6, 9, 0, y, 0, gold, 0x8a5f1a));
    for (let y = 8; y < 140; y += 8) for (const s of [-1, 1]) q.push(boxAt(15.4, .6, 7.6, s * (L - 7.5), y, 0, gold, 0x503808));
    for (let x = -28; x <= 28; x += 7) for (const z of [-1, 1]) q.push(strut([x - 3.5, 141, z * 3.9], [x, 149, z * 3.9], .35, gold), strut([x, 149, z * 3.9], [x + 3.5, 141, z * 3.9], .35, gold));
    q.push(boxAt(96, 9, 22, 0, 4.5, 0, 0xcdb98a)); q.forEach(g => P.push(R(g)));
  }
  { // Cayan Tower: 90-degree twist over 75 floors
    const c = C['cayan tower'], N = 75, fh = 306 / N; let prev;
    const sq = a => Array.from({ length: 12 }, (_, i) => { const t = i / 12 * 6.2832, k = 1 / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t))) * .86 + .14, r = 18.5 * k; return [c.x + Math.cos(t + a) * r, c.z + Math.sin(t + a) * r]; });
    for (let i = 0; i < N; i++) { const a = c.a - i / N * Math.PI / 2; prev = sq(a); F.prism([prev], i * fh, (i + 1) * fh, 1, 23, { base: 0, hex: 0xd9d4ca, top: sq(c.a - (i + 1) / N * Math.PI / 2), roof: i === N - 1 }); }
  }
  { // Ain Dubai wheel on Bluewaters
    const c = C['ain dubai'], ang = c.f, W = new THREE.Group(), q = [], R = 122, Y = 131;
    for (const z of [-3.2, 3.2]) q.push(paint(new THREE.TorusGeometry(R, 1.5, 8, 120).translate(0, Y, z), 0xf1f3f4, 0x35506e));
    for (let i = 0; i < 48; i++) { const a = i / 48 * 6.2832, x = Math.cos(a), y = Math.sin(a); q.push(strut([x * R, Y + y * R, -3.2], [x * R, Y + y * R, 3.2], .6, 0xf1f3f4)); if (i % 2) q.push(strut([x * 6, Y + y * 6, (i % 4 - 2) * 4], [x * R, Y + y * R, 0], .22, 0xdfe3e6)); if (i % 1 === 0) q.push(paint(new THREE.SphereGeometry(1, 10, 8).scale(3.4, 2.2, 2.2).translate(x * (R + 5), Y + y * (R + 5), 0), 0x28343d, 0x3a3022)); }
    q.push(paint(new THREE.CylinderGeometry(6, 6, 26, 24).rotateX(Math.PI / 2).translate(0, Y, 0), 0xe6e9eb));
    for (const s of [-1, 1]) for (const x of [-46, 46]) q.push(strut([x, 0, s * 34], [0, Y, s * 12], 3.2, 0xeef0f1, null, 12));
    q.forEach(g => P.push(g.rotateY(-ang).translate(c.x, 0, c.z)));
  }
  const f = new THREE.Mesh(F.geometry(), facadeMat), p = new THREE.Mesh(merge(P), propMaterial({ roughness: .35, metalness: .25, name: 'lm' }));
  for (const m of [f, p]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; G.add(m); }
  return G;
}
