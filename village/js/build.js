// The village in 3D: terrain, water, houses, the town hall, palms, ghaf trees, market and life.
// Layout units (16 per metre) come from layout.js; here they become metres: X = x / 16, Z = y / 16, Y up.
'use strict';
(() => {
const V = window.V, T = THREE, BGU = T.BufferGeometryUtils;
const B3 = V.B3 = {};
const m = v => v / 16;
const U = B3.U = { time: { value: 0 } };
const v2 = (a, b = a) => new T.Vector2(a, b);

/* ---------- materials ---------- */
const REG = B3.REG = {};
const std = o => new T.MeshStandardMaterial(o);
function reg(key, mat, world = 0, o = {}) { REG[key] = { mat, world, cast: o.cast !== false }; return mat; }
B3.col = (hex, rough = .8, metal = 0, o = {}) => { const k = 'c' + hex + rough + metal + (o.e || ''); if (!REG[k]) reg(k, std({ color: hex, roughness: rough, metalness: metal, ...(o.e ? { emissive: o.e, emissiveIntensity: o.ei || 1 } : {}) }), 0, o); return k; };
B3.glow = { lamp: [], winOut: [], winIn: [], ember: [] };
B3.materials = () => {
  const X = V.TEX;
  const set = (s, o = {}) => ({ map: s.map, normalMap: s.normalMap, ...o });
  reg('stone', std(set(X.stone, { roughness: .95, normalScale: v2(1.3) })), 3.2);
  reg('plaster', std(set(X.plaster, { roughness: .9, color: '#fbf1e2' })), 2.6);
  reg('plasterIn', std(set(X.plaster, { roughness: .92, color: '#ecd3b0' })), 2.6);
  reg('plinth', std(set(X.plinth, { roughness: .95 })), 2);
  reg('wood', std(set(X.wood, { roughness: .78 })), 1.2);
  reg('darkwood', std(set(X.darkwood, { roughness: .7 })), 1);
  reg('areesh', std(set(X.areesh, { roughness: .9, side: T.DoubleSide })), 1.4);
  reg('burlap', std(set(X.sand, { roughness: 1 })), .7);
  reg('terracotta', std(set(X.terracotta, { roughness: .85 })), .9);
  reg('brass', std({ map: X.brass.map, normalMap: X.brass.normalMap, metalness: .9, roughness: .3 }), .6);
  reg('iron', std({ color: '#3b2d27', metalness: .55, roughness: .5 }));
  reg('camel', std(set(X.camel, { roughness: .95 })), .7);
  reg('bark', std(set(X.bark, { roughness: .95, normalScale: v2(1.5) })));
  reg('ghafbark', std(set(X.ghafbark, { roughness: .95 })));
  reg('cloth', std({ color: '#efe4d2', normalMap: X.cloth.normalMap, roughness: .9 }), 1.2);
  reg('lattice', std(set(X.lattice, { alphaTest: .5, side: T.DoubleSide, roughness: .75 })));
  reg('books', std({ map: X.books.map, roughness: .8 }));
  reg('leaves', std({ map: X.leaves, alphaTest: .35, alphaToCoverage: true, side: T.DoubleSide, roughness: .85 }));
  reg('bloomC', std({ map: X.bloom, alphaTest: .35, alphaToCoverage: true, side: T.DoubleSide, roughness: .8 }));
  reg('grassC', std({ map: X.grass, alphaTest: .35, alphaToCoverage: true, side: T.DoubleSide, roughness: .9 }));
  X.sadu.forEach((s, k) => reg('sadu' + k, std(set(s, { roughness: .95 }))));
  X.stripes.forEach((s, k) => reg('stripes' + k, std(set(s, { roughness: .92, side: T.DoubleSide }))));
  Object.keys(X.door).forEach(k => reg('door_' + k, std(set(X['door_' + k], { roughness: .7 }))));
  ['wood', 'tile', 'plaster'].forEach(k => reg('floor_' + k, std(set(X.floor[k], { roughness: k === 'tile' ? .7 : .85, color: k === 'plaster' ? '#d9c09a' : '#ffffff' }))));
  // things that glow: lantern glass, windows at night, embers
  const glass = reg('glass', std({ color: '#ffd9a0', emissive: '#ffb45c', emissiveIntensity: 0, roughness: .25 }), 0, { cast: false }); B3.glow.lamp.push(glass);
  const wo = reg('winOut', std({ color: '#3a2618', emissive: '#ff9a48', emissiveIntensity: 0, roughness: .9 }), 0, { cast: false }); B3.glow.winOut.push(wo);
  const wi = reg('winIn', std({ color: '#000000', emissive: '#ffe3b8', emissiveIntensity: 1, roughness: 1 }), 0, { cast: false }); B3.glow.winIn.push(wi);
  const em = reg('ember', std({ color: '#200c06', emissive: '#ff6420', emissiveIntensity: 2.4, roughness: 1 }), 0, { cast: false }); B3.glow.ember.push(em);
  reg('roof', std(set(X.plinth, { roughness: 1, color: '#f2dcc0' })), 3);
};

/* ---------- geometry batching ---------- */
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _v = new T.Vector3(), _s = new T.Vector3(1, 1, 1);
class Batch {
  constructor() { this.g = {}; }
  add(key, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _m.compose(_v.set(x, y, z), _q, _s); geo.applyMatrix4(_m);
    for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') geo.deleteAttribute(n);
    if (!geo.index) geo = BGU.mergeVertices(geo);
    (this.g[key] || (this.g[key] = [])).push(geo); return geo; }
  build(parent) { const out = [];
    for (const key of Object.keys(this.g)) { const r = REG[key]; if (!r) { console.warn('no material', key); continue; } const geos = this.g[key]; if (r.world) geos.forEach(g => worldUV(g, r.world));
      for (let s = 0; s < geos.length; s += 1500) { const merged = BGU.mergeBufferGeometries(geos.slice(s, s + 1500)); if (!merged) continue; const mesh = new T.Mesh(merged, r.mat); mesh.castShadow = r.cast; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; parent.add(mesh); out.push(mesh); } }
    this.g = {}; return out; }
}
B3.Batch = Batch;
function worldUV(g, s) { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); } uv.setXY(i, u / s, v / s); } }
const uvScale = (g, su, sv = su) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return g; };
B3.uvScale = uvScale;
// primitive shorthands
const G = B3.G = {
  box: (w, h, d) => new T.BoxGeometry(w, h, d),
  cyl: (rt, rb, h, s = 12, open = false) => new T.CylinderGeometry(rt, rb, h, s, 1, open),
  sph: (r, sx = 1, sy = 1, sz = 1, ws = 14, hs = 10) => new T.SphereGeometry(r, ws, hs).scale(sx, sy, sz),
  lathe: (pts, s = 20) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), s),
  plane: (w, h) => new T.PlaneGeometry(w, h),
  tor: (r, t, rs = 8, ts = 24, arc = Math.PI * 2) => new T.TorusGeometry(r, t, rs, ts, arc),
  cone: (r, h, s = 12) => new T.ConeGeometry(r, h, s),
};
// a tube along a list of points with a radius that changes along it
B3.sweep = (pts, rad, seg = 8, vRep = 1, uRep = 1) => {
  const n = pts.length, pos = [], nor = [], uv = [], idx = [], L = [0];
  for (let i = 1; i < n; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
  let N = new T.Vector3(1, 0, 0); const Tg = new T.Vector3(), Bn = new T.Vector3(), d = new T.Vector3();
  for (let i = 0; i < n; i++) { Tg.subVectors(pts[Math.min(i + 1, n - 1)], pts[Math.max(i - 1, 0)]).normalize();
    N.sub(d.copy(Tg).multiplyScalar(N.dot(Tg))); if (N.lengthSq() < 1e-6) N.set(0, 0, 1).sub(d.copy(Tg).multiplyScalar(Tg.z)); N.normalize(); Bn.crossVectors(Tg, N);
    const r = rad(i / (n - 1));
    for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2, cx = Math.cos(a), sx = Math.sin(a); d.set(N.x * cx + Bn.x * sx, N.y * cx + Bn.y * sx, N.z * cx + Bn.z * sx);
      pos.push(pts[i].x + d.x * r, pts[i].y + d.y * r, pts[i].z + d.z * r); nor.push(d.x, d.y, d.z); uv.push(j / seg * uRep, L[i] / vRep); } }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; };

/* ---------- instanced foliage cards with wind ---------- */
function windMat(base, amp, stiff) { const mt = base.clone(); mt.onBeforeCompile = sh => { sh.uniforms.uTime = U.time;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
    float ph = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .23;
    #else
    float ph = 0.;
    #endif
    float wk = pow(max(0., ${stiff}), 2.);
    transformed.y += sin(uTime * 1.6 + ph + position.x * 1.7) * ${amp} * wk;
    transformed.z += sin(uTime * 1.13 + ph * 1.3) * ${amp} * .8 * wk;`); };
  mt.customProgramCacheKey = () => 'wind' + amp + stiff; return mt; }
class Cards { // collects instance transforms for one card geometry and material
  constructor(geo, mat) { this.geo = geo; this.mat = mat; this.list = []; }
  push(x, y, z, ry, rz, rx, sx, sy = sx, sz = sx) { _e.set(rx, ry, rz, 'YZX'); _q.setFromEuler(_e); this.list.push(new T.Matrix4().compose(new T.Vector3(x, y, z), _q.clone(), new T.Vector3(sx, sy, sz))); }
  build(parent, shadow = true) { if (!this.list.length) return null; const im = new T.InstancedMesh(this.geo, this.mat, this.list.length); this.list.forEach((mm, i) => im.setMatrixAt(i, mm)); im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; parent.add(im); return im; }
}
B3.Cards = Cards;
// frond: a drooping strip from the trunk outward along +X, leaflets folded up in a shallow V
function frondGeo() { const g = new T.PlaneGeometry(1, .26, 12, 2); g.rotateX(-Math.PI / 2); g.translate(.5, 0, 0); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, -.42 * x * x + Math.abs(z) * .55 * Math.min(1, x * 3)); } g.computeVertexNormals(); return g; }
const crossGeo = (w, h) => { const a = new T.PlaneGeometry(w, h); a.translate(0, h / 2, 0); const b = a.clone().rotateY(Math.PI / 2); const c = BGU.mergeBufferGeometries([a, b]); return c; };
B3.crossGeo = crossGeo;
const cardGeo = (w, h) => new T.PlaneGeometry(w, h);

/* ---------- the ground ---------- */
const GLSL = `
uniform sampler2D uMask; varying vec3 vWP;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x), mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x), f.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*vn(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return v; }
vec3 vor(vec2 p){ vec2 i=floor(p), f=fract(p); float d1=8., d2=8., id=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)); vec2 o=vec2(h21(i+g),h21(i+g+17.13)); vec2 r=g+.12+o*.76-f; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; id=h21(i+g+3.71);} else if(d<d2) d2=d; }
  d1=sqrt(d1); d2=sqrt(d2); return vec3(d1, d2-d1, id); }
vec3 bumpN(vec3 sp, vec3 sn, vec2 dh, float fd){ vec3 sx=dFdx(sp), sy=dFdy(sp); vec3 r1=cross(sy,sn), r2=cross(sn,sx); float det=dot(sx,r1)*fd; vec3 g=sign(det)*(dh.x*r1+dh.y*r2); return normalize(abs(det)*sn-g); }
void ground(vec3 p, out vec3 col, out float h, out float rough){
  vec2 q = p.xz; vec2 uv = q/vec2(80.,60.);
  float ins = step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
  vec4 mk = mix(vec4(1.,0.,1.,1.), texture2D(uMask, clamp(uv,0.,1.)), ins);
  float n1=fbm(q*.21), n2=vn(q*2.3), n3=vn(q*11.), n4=fbm(q*.05+3.);
  float edge = clamp(mk.b + (1.-ins), 0., 1.);
  float rp = sin(dot(q, vec2(.42,1.65))*2.6 + n1*10. + n4*6.);
  vec3 sand = mix(vec3(.80,.62,.42), vec3(.90,.75,.54), clamp(n1*.8+n4*.5-.15,0.,1.)) * (.95+.08*n3);
  sand = mix(sand, vec3(.86,.58,.36), edge*n4*.8);
  h = rp*.012*(.35+.65*edge) + n2*.008 + n3*.003;
  col = sand*(1.+rp*.04*(.4+edge)); rough = 1.;
  float gr = smoothstep(.36,.64, mk.g + (n2-.5)*.35 + (n1-.5)*.3) * ins;
  vec3 gc = mix(vec3(.25,.31,.10), vec3(.43,.45,.16), n2) * (.8+.35*n3);
  col = mix(col, gc, gr); h = mix(h, n3*.03, gr);
  float wet = (1.-smoothstep(.02,.4,mk.a)) * ins;
  col = mix(col, col*vec3(.55,.5,.46), wet*(1.-gr*.5)); rough = mix(rough, .5, wet*(1.-gr));
  float pd = mk.r*30.; float pw = 13. + (n1-.5)*7.;
  float onP = (1.-smoothstep(pw-4., pw+1.5, pd)) * ins;
  vec3 cv = vor(q*2.5);
  float sv = step(cv.z*.95, onP*1.6-.35);
  float st = smoothstep(.03,.12, cv.y) * sv;
  vec3 sc = mix(vec3(.64,.55,.45), vec3(.84,.74,.60), h21(vec2(cv.z*91.,3.))) * (.86+.22*n3);
  vec3 earth = mix(vec3(.70,.55,.40), vec3(.77,.63,.47), n2);
  col = mix(col, earth, onP*.85); col = mix(col, sc, st);
  h = mix(h, n3*.004, onP) + smoothstep(0., .3, cv.y)*.035*sv; rough = mix(rough, .85, st);
  vec2 dv = q-vec2(40.,33.75); float pr = length(dv);
  float onS = 1.-smoothstep(6.1, 6.3, pr);
  if (onS > 0.) {
    float rw = .62; float ring = floor(pr/rw); float segs = max(6., floor(ring*6.2832*rw/.55+.5));
    float a = (atan(dv.y, dv.x)/6.2832 + .5)*segs + h21(vec2(ring,1.))*7.;
    float e = min(min(fract(pr/rw), 1.-fract(pr/rw))*rw, min(fract(a),1.-fract(a))*6.2832*max(pr,.3)/segs);
    float tid = h21(vec2(ring, floor(a)));
    vec3 tc = mod(ring, 4.) < 1. ? vec3(.72,.48,.34) : mix(vec3(.85,.77,.63), vec3(.93,.86,.73), tid);
    tc *= .9+.15*n3;
    float mm = smoothstep(.012,.035,e);
    vec3 pc = mix(vec3(.55,.46,.36), tc, mm); float ph = mm*.02 + tid*.004 + n3*.002;
    float kerb = smoothstep(5.72,5.78,pr)*(1.-smoothstep(6.04,6.1,pr));
    pc = mix(pc, vec3(.62,.54,.44)*(.9+.2*n2), kerb); ph = mix(ph, .03, kerb);
    col = mix(col, pc, onS); h = mix(h, ph, onS); rough = mix(rough, .8, onS);
  }
  col = col*col;
}`;
function groundMat(maskTex) { const mt = std({ color: '#ffffff', roughness: 1 }); mt.extensions = { derivatives: true };
  mt.onBeforeCompile = sh => { sh.uniforms.uMask = { value: maskTex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <map_fragment>', 'vec3 gCol; float gH, gR; ground(vWP, gCol, gH, gR); diffuseColor.rgb *= gCol;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumpN(-vViewPosition, normal, vec2(dFdx(gH), dFdy(gH)), faceDirection);'); };
  mt.customProgramCacheKey = () => 'ground'; return mt; }

// water that mirrors the sky: two drifting ripple layers, turquoise shallows and a deep centre
B3.waterMat = (mode, deep, shallow, c = [0, 0], r = [1, 1]) => { const mt = std({ color: '#ffffff', roughness: .13, metalness: 0, normalMap: V.TEX.water.normalMap, normalScale: v2(.55), transparent: true });
  mt.userData.env = 1.25;
  mt.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uTime: U.time, uDeep: { value: new T.Color(deep) }, uShallow: { value: new T.Color(shallow) }, uC: { value: v2(...c) }, uR: { value: v2(...r) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform float uTime; uniform vec3 uDeep, uShallow; uniform vec2 uC, uR;')
      .replace('#include <map_fragment>', `float shl = ${mode === 'pond' ? 'smoothstep(.45, 1.02, length((vWP.xz - uC) / uR))' : 'pow(abs(vUv.y - .5) * 2., 1.5)'};
        diffuseColor.rgb = mix(uDeep, uShallow, shl); diffuseColor.a = mix(.94, .72, shl);`)
      .replace('#include <normal_fragment_maps>', `vec2 wq = ${mode === 'pond' ? 'vWP.xz' : 'vec2(vUv.x - uTime * .5, vUv.y * .9)'};
        vec3 wn1 = texture2D(normalMap, wq * .19 + vec2(uTime * .021, uTime * .013)).xyz * 2. - 1.;
        vec3 wn2 = texture2D(normalMap, wq * .33 - vec2(uTime * .016, -uTime * .02)).xyz * 2. - 1.;
        vec3 mapN = normalize(vec3((wn1.xy + wn2.xy) * .5 * normalScale, 1.));
        normal = perturbNormal2Arb(-vViewPosition, normal, mapN, faceDirection);`); };
  mt.customProgramCacheKey = () => 'water' + mode + deep; return mt; };

/* ---------- buildings ---------- */
// a face of a box building: u runs along the face left to right as seen from outside, w points outward
function face(x0, z1, W, D, f) {
  if (f === 'front') return { at: (u, y, w = 0) => [x0 + u, y, z1 + w], ry: 0, len: W };
  if (f === 'back') return { at: (u, y, w = 0) => [x0 + W - u, y, z1 - D - w], ry: Math.PI, len: W };
  if (f === 'left') return { at: (u, y, w = 0) => [x0 - w, y, z1 - D + u], ry: -Math.PI / 2, len: D };
  return { at: (u, y, w = 0) => [x0 + W + w, y, z1 - u], ry: Math.PI / 2, len: D };
}
// mashrabiya window: frame, lattice, warm glow behind; ws/hs = size
function windowOn(B, F, u, y, ws = .9, hs = 1.15, glowKey = 'winOut') {
  const [x, yy, z] = F.at(u, y, .012); B.add(glowKey, G.box(ws - .06, hs - .06, .02), x, yy, z, F.ry);
  const [lx, , lz] = F.at(u, y, .07); B.add('lattice', G.plane(ws - .04, hs - .04), lx, y, lz, F.ry);
  [[0, hs / 2, ws + .12, .1], [0, -hs / 2, ws + .2, .12]].forEach(([du, dy, w2, h2]) => { const p = F.at(u, y + dy, .1); B.add('darkwood', G.box(w2, h2, .16), p[0], p[1], p[2], F.ry); });
  [-1, 1].forEach(s => { const p = F.at(u + s * ws / 2, y, .09); B.add('darkwood', G.box(.08, hs, .12), p[0], p[1], p[2], F.ry); });
  const l = F.at(u, y + hs / 2 + .2, .04); B.add('plaster', G.box(ws + .36, .16, .1), l[0], l[1], l[2], F.ry);
}
B3.windowOn = windowOn; B3.face = face;
// stepped crenellations (shurfa) along a line
function merlons(B, F, y, from, to, step = .62, key = 'plaster') { for (let u = from; u <= to + 1e-6; u += step) { const p = F.at(u, y + .15, -.11); B.add(key, G.box(.24, .3, .2), p[0], p[1], p[2], F.ry); const q = F.at(u, y + .37, -.11); B.add(key, G.box(.12, .14, .18), q[0], q[1], q[2], F.ry); } }
// barjeel wind tower standing on a roof at height y0
function tower(B, cx, cz, y0, s = 1) {
  const W = 1.7 * s; B.add('stone', G.box(W, 2 * s, W), cx, y0 + s, cz); B.add('plaster', G.box(W + .06, .16, W + .06), cx, y0 + 2 * s, cz);
  const vy = y0 + 2 * s + .8 * s; B.add(B3.col('#2a1c16', 1), G.box(W - .34, 1.6 * s, W - .34), cx, vy, cz);
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => B.add('plaster', G.box(.3 * s, 1.6 * s, .3 * s), cx + a * (W / 2 - .15 * s), vy, cz + b * (W / 2 - .15 * s)));
  [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([a, b]) => { B.add('plaster', G.box(a ? .1 : .13 * s, 1.6 * s, a ? .13 * s : .1), cx + a * (W / 2 - .05), vy, cz + b * (W / 2 - .05)); });
  [.35, -.25].forEach(dy => { B.add('plaster', G.box(W, .08, .08), cx, vy + dy * s, cz + W / 2 - .04); B.add('plaster', G.box(.08, .08, W), cx + W / 2 - .04, vy + dy * s, cz); B.add('plaster', G.box(.08, .08, W), cx - W / 2 + .04, vy + dy * s, cz); });
  const py = y0 + 2.2 * s; B.add('darkwood', G.cyl(.045, .045, W + .7, 6), cx, py, cz, 0, 0, Math.PI / 2); B.add('darkwood', G.cyl(.045, .045, W + .7, 6), cx, py + .35 * s, cz, 0, Math.PI / 2, 0);
  const cy = y0 + 3.6 * s; B.add('plaster', G.box(W + .2, .22 * s, W + .2), cx, cy + .11 * s, cz);
  const F = face(cx - W / 2 - .1, cz + W / 2 + .1, W + .2, W + .2, 'front');
  ['front', 'back', 'left', 'right'].forEach(f => merlons(B, face(cx - W / 2 - .1, cz + W / 2 + .1, W + .2, W + .2, f), cy + .22 * s, .2, W, (W - .2) / 3));
  return F;
}
function lanternAt(B, x, y, z, s = 1) { // brass cage lantern with glowing glass
  B.add('glass', G.box(.16 * s, .24 * s, .16 * s), x, y, z);
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => B.add('brass', G.box(.025 * s, .28 * s, .025 * s), x + a * .09 * s, y, z + b * .09 * s));
  B.add('brass', G.cone(.15 * s, .16 * s, 4), x, y + .22 * s, z, Math.PI / 4); B.add('brass', G.box(.22 * s, .04 * s, .22 * s), x, y - .14 * s, z); B.add('brass', G.tor(.035 * s, .01 * s, 6, 10), x, y + .33 * s, z);
}
B3.lanternAt = lanternAt;

function house(B, P, h, i) {
  const { w, d } = V.HOUSE, W = m(w), D = m(d), H = V.HOUSE.h, x0 = m(h.x), z1 = m(h.base), cx = x0 + W / 2, cz = z1 - D / 2; V.seed(100 + i);
  B.add('plinth', G.box(W + .14, .55, D + .14), cx, .275, cz);
  B.add('stone', G.box(W, H, D), cx, H / 2, cz);
  B.add('plaster', G.box(W + .08, .3, D + .08), cx, H - .15, cz);
  B.add('roof', G.box(W - .3, .06, D - .3), cx, H + .03, cz);
  const faces = ['front', 'back', 'left', 'right'].map(f => face(x0, z1, W, D, f));
  faces.forEach((F, k) => { const L = F.len; const p = F.at(L / 2, H + .3, -.1); B.add('plaster', G.box(L, .6, .2), p[0], p[1], p[2], F.ry);
    merlons(B, F, H + .6, .3, L - .3, (L - .6) / Math.round((L - .6) / .62));
    for (let u = .5; u < L - .3; u += .55) { const b = F.at(u, H - .55, .08); B.add('darkwood', G.cyl(.06, .06, .2, 7), b[0], b[1], b[2], F.ry, Math.PI / 2); }
    // wall pilasters and plaster corner bands give the walls rhythm
    [.18, L - .18].forEach(u => { const c = F.at(u, H / 2, .04); B.add('plaster', G.box(.36, H, .08), c[0], c[1], c[2], F.ry); }); });
  const Fr = faces[0], du = W / 2;
  // the carved door, its arch and the step
  const dk = 'door_' + h.col, dz = z1;
  B.add(dk, G.plane(1.04, 2.18), x0 + du, 1.09 + .12, dz + .015);
  [-1, 1].forEach(s => B.add('plaster', G.box(.24, 2.35, .18), x0 + du + s * .64, 1.175, dz + .09));
  const arch = new T.CylinderGeometry(.76, .76, .18, 20, 1, false, -Math.PI / 2, Math.PI); B.add('plaster', arch, x0 + du, 2.3, dz + .09, 0, Math.PI / 2);
  const tym = new T.CircleGeometry(.52, 16, 0, Math.PI); B.add('lattice', tym, x0 + du, 2.32, dz + .19);
  B.add('stone', G.box(1.7, .16, .6), x0 + du, .08, dz + .3);
  B.add('darkwood', G.box(1.2, .1, .14), x0 + du, 2.27, dz + .14);
  // windows
  windowOn(B, Fr, 1.35, 2.05); windowOn(B, Fr, W - 1.35, 2.05);
  windowOn(B, faces[2], D / 2, 2.1, .8, 1.05); windowOn(B, faces[3], D / 2, 2.1, .8, 1.05);
  windowOn(B, Fr, 1.35, 3.55, .55, .45); windowOn(B, Fr, W - 1.35, 3.55, .55, .45);
  // water spouts
  [1.0, W - 1.0].forEach(u => { const p = Fr.at(u, H - .2, .3); B.add('darkwood', G.box(.12, .12, .65), p[0], p[1], p[2]); });
  // the lantern by the door
  const lx = m(h.x + w / 2 + 22); B.add('iron', G.box(.04, .04, .3), lx, 2.5, dz + .15); B.add('iron', G.cyl(.012, .012, .2, 4), lx, 2.42, dz + .3); lanternAt(B, lx, 2.2, dz + .3, 1);
  P.lamps.push([lx, 2.2, dz + .3]);
  // wind towers
  (h.towers || []).forEach(t => { const s = t === 'rightSmall' ? .72 : 1, tx = t === 'left' ? x0 + 1.15 : x0 + W - 1.15 * s, tz = z1 - D + 1.15 * s + (t === 'rightSmall' ? 2.2 : 0); tower(B, tx, tz, H, s); });
  // palm-frond pergola on the roof
  if (h.pergola) { const px = h.pergola === 'left' ? x0 + 1.6 : x0 + W - 1.6, pz = z1 - 1.5;
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => B.add('darkwood', G.cyl(.06, .07, 1.9, 7), px + a * 1.1, H + .95, pz + b * .9));
    [-1, 1].forEach(b => B.add('darkwood', G.box(2.5, .1, .1), px, H + 1.9, pz + b * .9)); for (let k = -5; k <= 5; k++) B.add('darkwood', G.cyl(.03, .03, 2.1, 5), px + k * .22, H + 1.97, pz, 0, Math.PI / 2);
    B.add('areesh', G.box(2.6, .05, 2.2), px, H + 2.03, pz, 0, 0, .03);
    B.add('sadu' + (i % 8), uvScale(G.box(1.6, .14, .7), 2, 1), px, H + .1, pz - .5); B.add(B3.col('#7a2a2a', .9), G.cyl(.12, .12, 1.5, 10), px, H + .28, pz - .78, 0, 0, Math.PI / 2); }
  // striped awning over the left window
  if (h.awning) { const k = { red: 0, teal: 1, gold: 2 }[h.awning]; const ax = x0 + 1.35; B.add('stripes' + k, uvScale(G.plane(1.5, 1.0), 2, 1), ax, 2.95, z1 + .45, 0, -1.05);
    [-1, 1].forEach(s => B.add('darkwood', G.cyl(.02, .02, .95, 5), ax + s * .72, 2.55, z1 + .88, 0, .4)); B.add('darkwood', G.box(1.55, .05, .05), ax, 2.72, z1 + .9); }
  // bougainvillea over a front corner
  if (h.bloom) { const bx = h.bloom === 'right' ? x0 + W : x0, dir = h.bloom === 'right' ? -1 : 1;
    B.add('darkwood', B3.sweep([new T.Vector3(bx + dir * .2, 0, z1 + .2), new T.Vector3(bx + dir * .3, 1.4, z1 + .18), new T.Vector3(bx + dir * .5, 2.8, z1 + .16), new T.Vector3(bx + dir * .9, H, z1 + .14)], t => .07 - t * .04, 6));
    for (let k = 0; k < 110; k++) { const t = Math.pow(V.rnd(), .7), u = V.rnd() * 2.2 * (1 - t * .3), y = H + .5 - t * (H - .6) * (.5 + V.rnd() * .5) * (1 - u / 3);
      const sc = .45 + V.rnd() * .35; P.bloom.push(bx + dir * (u * (1 - t * .5) + .05), y, z1 + .1 + V.rnd() * .3, V.rnd() * 6, V.rnd() * 6, V.rnd() * 6, sc, sc); }
    for (let k = 0; k < 30; k++) { const sc = .5 + V.rnd() * .3; P.bloom.push(bx + dir * (V.rnd() * 2.5), H + .55 + V.rnd() * .3, z1 - V.rnd() * 1.2, V.rnd() * 6, V.rnd() * 6, V.rnd() * 6, sc, sc); } }
  P.proxies.push({ box: new T.Box3(new T.Vector3(x0, 0, z1 - D), new T.Vector3(x0 + W, H + 1, z1)), kind: 'house', agent: i });
}

function hall(B, P) {
  const Hl = V.HALL, x0 = m(Hl.x), W = m(Hl.w), z1 = m(Hl.base), D = m(Hl.d), H = Hl.h, cx = x0 + W / 2, zi = z1 - 1.7, Dm = D - 1.7, cz = zi - Dm / 2;
  B.add('plinth', G.box(W + .14, .6, Dm + .14), cx, .3, cz); B.add('stone', G.box(W, H, Dm), cx, H / 2, cz); B.add('plaster', G.box(W + .08, .34, Dm + .08), cx, H - .17, cz); B.add('roof', G.box(W - .3, .06, Dm - .3), cx, H + .03, cz);
  const faces = ['front', 'back', 'left', 'right'].map(f => face(x0, zi, W, Dm, f));
  faces.forEach(F => { const L = F.len, p = F.at(L / 2, H + .35, -.1); B.add('plaster', G.box(L, .7, .2), p[0], p[1], p[2], F.ry); merlons(B, F, H + .7, .3, L - .3, (L - .6) / Math.round((L - .6) / .62));
    for (let u = .5; u < L - .3; u += .55) { const b = F.at(u, H - .6, .08); B.add('darkwood', G.cyl(.065, .065, .22, 7), b[0], b[1], b[2], F.ry, Math.PI / 2); } });
  // the arcade: a deep veranda with five pointed-round arches
  const AH = 4.4, bays = [[-5.3, 1.7], [-2.7, 1.8], [0, 2.4], [2.7, 1.8], [5.3, 1.7]];
  const sh = new T.Shape(); sh.moveTo(-W / 2, 0);
  bays.forEach(([c, bw]) => { const spring = c === 0 ? 2.75 : 2.45; sh.lineTo(c - bw / 2, 0); sh.lineTo(c - bw / 2, spring); sh.absarc(c, spring, bw / 2, Math.PI, 0, true); sh.lineTo(c + bw / 2, 0); });
  sh.lineTo(W / 2, 0); sh.lineTo(W / 2, AH); sh.lineTo(-W / 2, AH); sh.lineTo(-W / 2, 0);
  const arc = new T.ExtrudeGeometry(sh, { depth: .5, bevelEnabled: false, curveSegments: 14 }); B.add('plaster', arc, cx, 0, z1 - .5);
  B.add('plaster', G.box(W + .1, .3, 1.8), cx, AH + .15, z1 - .9); B.add('stone', G.box(W, .1, 1.7), cx, .05, z1 - .85);
  const Fa = face(x0, z1, W, 1.8, 'front'); { const p = Fa.at(W / 2, AH + .55, -.1); B.add('plaster', G.box(W, .5, .2), p[0], p[1], p[2]); } merlons(B, Fa, AH + .8, .3, W - .3, (W - .6) / Math.round((W - .6) / .62));
  [faces[2], faces[3]].forEach((F, k) => { const x = k ? x0 + W - .1 : x0 + .1; B.add('plaster', G.box(.2, .5, 1.8), x, AH + .55, z1 - .9); });
  for (let u = .4; u < W - .2; u += .5) B.add('darkwood', G.cyl(.05, .05, .2, 6), x0 + u, AH - .25, z1 + .06, 0, Math.PI / 2);
  bays.forEach(([c]) => { if (c === 0) return; B.add('iron', G.cyl(.01, .01, .5, 4), cx + c, 3.6, z1 - .25); lanternAt(B, cx + c, 3.25, z1 - .25, 1.1); });
  // the raised centre bay
  { const p = faces[0].at(W / 2, H + 1.1, -.12); B.add('plaster', G.box(4.6, 1.5, .26), p[0], p[1], p[2]); merlons(B, face(cx - 2.3, zi + .02, 4.6, 1, 'front'), H + 1.85, .3, 4.3, .5); }
  // the great door and windows behind the arcade
  B.add('door_wood', G.plane(1.7, 2.9), cx, 1.45 + .12, zi + .015);
  [-1, 1].forEach(s => B.add('plaster', G.box(.28, 3.1, .2), cx + s * 1.0, 1.55, zi + .1)); B.add('plaster', new T.CylinderGeometry(1.14, 1.14, .2, 22, 1, false, -Math.PI / 2, Math.PI), cx, 3.05, zi + .1, 0, Math.PI / 2);
  B.add('lattice', new T.CircleGeometry(.86, 16, 0, Math.PI), cx, 3.07, zi + .21);
  [-5.3, -2.7, 2.7, 5.3].forEach(u => windowOn(B, faces[0], W / 2 + u, 2.1, 1.0, 1.4));
  windowOn(B, faces[2], Dm / 2, 2.3, 1.0, 1.4); windowOn(B, faces[3], Dm / 2, 2.3, 1.0, 1.4);
  [[x0 + 1.4, zi - Dm + 1.4], [x0 + W - 1.4, zi - Dm + 1.4]].forEach(([tx, tz]) => tower(B, tx, tz, H, 1.3));
  [-1, 1].forEach(s => { const x = 40 + s * 2.5; B.add('iron', G.box(.04, .04, .32), x, 2.75, z1 + .12); lanternAt(B, x, 2.45, z1 + .28, 1.1); P.lamps.push([x, 2.45, z1 + .28]); });
  bays.forEach(([c]) => { if (c) P.lamps.push([cx + c, 3.25, z1 - .25]); });
  P.proxies.push({ box: new T.Box3(new T.Vector3(x0, 0, z1 - D), new T.Vector3(x0 + W, H + 2, z1)), kind: 'hall' });
}

/* ---------- outdoor objects ---------- */
function palm(B, P, x, z, seed, big = 1) {
  V.seed(seed); const r = V.rnd, hgt = (4.6 + r() * 4.6) * big, a = r() * Math.PI * 2, lean = .4 + r() * 1.6, pts = [];
  for (let k = 0; k <= 14; k++) { const t = k / 14, l = lean * Math.pow(t, 1.7); pts.push(new T.Vector3(x + Math.cos(a) * l, hgt * t, z + Math.sin(a) * l)); }
  B.add('bark', B3.sweep(pts, t => (.25 - .09 * t + Math.max(0, .08 - t) * 2.2) * (.85 + big * .15), 9, .5, 2));
  const top = pts[pts.length - 1]; B.add('bark', G.sph(.3, 1, .8, 1, 10, 8), top.x, top.y - .05, top.z);
  const n = 15 + (r() * 7 | 0);
  for (let k = 0; k < n; k++) { const az = k / n * Math.PI * 2 + r() * .4, tier = k % 3, pitch = [.55, .05, -.5][tier] + (r() - .5) * .3, len = (2.5 + r() * 1.5) * (tier === 0 ? .8 : 1) * (.8 + big * .2);
    P.fronds.push(top.x, top.y, top.z, az, pitch, (r() - .5) * .5, len, len * (.85 + r() * .3), len); }
  const dead = r() * 4 | 0; for (let k = 0; k < dead; k++) P.dead.push(top.x, top.y - .25, top.z, r() * 6.28, -1.15 - r() * .3, 0, 2.1, 2, 2.1);
  if (r() < .55) for (let c = 0; c < 3 + (r() * 3 | 0); c++) { const ca = r() * 6.28, cxp = top.x + Math.cos(ca) * .32, czp = top.z + Math.sin(ca) * .32; B.add(B3.col('#b8742a', .6), B3.sweep([new T.Vector3(cxp, top.y - .1, czp), new T.Vector3(cxp + Math.cos(ca) * .25, top.y - .6, czp + Math.sin(ca) * .25)], () => .025, 4));
    for (let k = 0; k < 9; k++) B.add(B3.col(k % 3 ? '#a8571e' : '#c98a2e', .45), G.sph(.055, 1, 1.3, 1, 6, 5), cxp + Math.cos(ca) * .25 + (r() - .5) * .22, top.y - .55 - r() * .35, czp + Math.sin(ca) * .25 + (r() - .5) * .22); }
}
function ghaf(B, P, x, z, seed) {
  V.seed(seed); const r = V.rnd, trunk = [new T.Vector3(x, 0, z), new T.Vector3(x + .2, 1, z - .1), new T.Vector3(x + .1, 2.1, z + .1)];
  B.add('ghafbark', B3.sweep(trunk, t => .34 - t * .12 + (t < .1 ? .2 * (.1 - t) * 10 : 0), 10, .8));
  for (let b = 0; b < 5; b++) { const a = b / 5 * 6.28 + r() * .6, l = 2 + r() * 1.4, pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push(new T.Vector3(x + .1 + Math.cos(a) * l * t, 2.0 + t * (1.6 + r() * .3) - t * t * .6, z + .1 + Math.sin(a) * l * t)); }
    B.add('ghafbark', B3.sweep(pts, t => .18 - t * .13, 7, .7)); }
  for (let k = 0; k < 190; k++) { const a = r() * 6.28, rr = Math.sqrt(r()) * 3.9, y = 4.1 + Math.sqrt(Math.max(0, 1 - (rr / 4.1) ** 2)) * 1.3 * (r() * .8 + .4) - (rr > 3 ? (rr - 3) * .9 : 0);
    const sc = 1.0 + r() * .7; P.leaves.push(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr * .85, r() * 6.28, (r() - .5) * .9, -Math.PI / 2 + (r() - .5) * .9, sc, sc); }
  for (let k = 0; k < 40; k++) { const a = r() * 6.28, rr = 3 + r() * 1.3; P.leaves.push(x + Math.cos(a) * rr, 2.6 + r() * 1.4, z + Math.sin(a) * rr * .85, a, 0, (r() - .5) * .4, .8 + r() * .5, 1.4 + r() * .6); }
}
function camel(k) {
  const g = new T.Group(), M = REG.camel.mat, dark = REG[B3.col('#3a2618', .6)].mat, mk = (geo, x, y, z, mat = M) => { const me = new T.Mesh(geo, mat); me.position.set(x, y, z); me.castShadow = me.receiveShadow = true; g.add(me); return me; };
  const sit = k === 1 || k === 2, by = sit ? .78 : 1.55;
  mk(G.sph(1, 1.05, .5, .44, 20, 14), 0, by, 0); mk(G.sph(1, .42, .4, .32, 14, 10), -.08, by + .38, 0);
  const neck = new T.Group(); neck.position.set(.85, by + .05, 0); g.add(neck);
  const np = [[0, 0], [.35, .1], [.58, .5], [.64, .85]].map(([a, b]) => new T.Vector3(a, b, 0)); const nm = new T.Mesh(B3.sweep(np, t => .2 - t * .08, 10), M); nm.castShadow = true; neck.add(nm);
  const head = new T.Mesh(G.sph(1, .3, .14, .13, 14, 10), M); head.position.set(.82, .92, 0); head.castShadow = true; neck.add(head);
  [-1, 1].forEach(s => { const e = new T.Mesh(G.sph(.022), dark); e.position.set(.76, .98, s * .1); neck.add(e); const ear = new T.Mesh(G.cone(.03, .08, 6), M); ear.position.set(.62, 1.05, s * .07); neck.add(ear); });
  if (!sit) { [[.62, .2], [.62, -.2], [-.62, .2], [-.62, -.2]].forEach(([x, z]) => { mk(G.cyl(.08, .06, .8, 8), x, 1.0, z); mk(G.cyl(.05, .045, .75, 8), x, .38, z); mk(G.sph(.09, 1.2, .5, 1, 8, 6), x + .04, .03, z); });
    mk(B3.sweep([new T.Vector3(-1.02, by + .1, 0), new T.Vector3(-1.1, by - .3, 0), new T.Vector3(-1.08, by - .6, .02)], t => .04 - t * .02, 5), 0, 0, 0);
    const sad = new T.Mesh(uvScale(G.box(.9, .06, 1.0), 1.5, 1), REG.sadu2.mat); sad.position.set(-.08, by + .52, 0); sad.rotation.z = .05; sad.castShadow = true; g.add(sad); }
  else { [[.5, .3], [.5, -.3], [-.5, .3], [-.5, -.3]].forEach(([x, z]) => mk(G.sph(.2, 1.4, .5, .6, 8, 6), x, .12, z)); }
  if (k === 2) { // a load of woven saddlebags and a water skin
    const bl = new T.Mesh(uvScale(G.box(1.1, .05, 1.05), 1.6, 1), REG.sadu6.mat); bl.position.set(-.05, by + .5, 0); bl.castShadow = true; g.add(bl);
    [-1, 1].forEach(s => { const bag = new T.Mesh(uvScale(G.box(.62, .5, .22), 1, 1), REG['sadu' + (s > 0 ? 0 : 3)].mat); bag.position.set(-.05, by + .12, s * .5); bag.rotation.x = s * .12; bag.castShadow = true; g.add(bag); });
    const skin = new T.Mesh(G.sph(.2, 1.4, .8, .8, 12, 8), REG[B3.col('#5a3a22', .55)].mat); skin.position.set(-.55, by + .3, .46); skin.castShadow = true; g.add(skin); }
  if (k === 3) { // the riding saddle: a wooden frame over a fleece, tasselled bags behind
    const fl = new T.Mesh(G.sph(.42, 1, .2, 1, 12, 8), REG[B3.col('#e8dcc4', 1)].mat); fl.position.set(-.08, by + .62, 0); g.add(fl);
    [-1, 1].forEach(s => { const a = new T.Mesh(G.tor(.26, .035, 6, 12, Math.PI), REG.darkwood.mat); a.position.set(-.08 + s * .26, by + .62, 0); a.rotation.y = Math.PI / 2; a.castShadow = true; g.add(a); });
    const bags = new T.Mesh(uvScale(G.box(.5, .4, 1.15), 1, 1.5), REG.sadu2.mat); bags.position.set(-.62, by + .3, 0); bags.castShadow = true; g.add(bags);
    for (let t = 0; t < 6; t++) { const ts = new T.Mesh(G.cyl(.02, .005, .3, 5), REG[B3.col(['#c22a2a', '#e3a83a', '#2e8f86'][t % 3], .9)].mat); ts.position.set(-.62 - .2 + t * .08, by + .02, .6); g.add(ts); }
    const rope = new T.Mesh(B3.sweep([new T.Vector3(.75, 2.55, 0), new T.Vector3(.4, 2.0, .2), new T.Vector3(.1, 1.4, .3), new T.Vector3(0, .9, .4)], () => .012, 4), REG[B3.col('#6a4a2a', .9)].mat); g.add(rope); }
  g.userData.neck = neck; return g;
}
function horse(k) {
  const coat = ['#6b3a1f', '#d9d3ca', '#2e1d14'][k], hair = ['#1a120e', '#9a948e', '#120c0a'][k], low = ['#231610', '#bdb6ae', '#1a120e'][k];
  const g = new T.Group(), M = std({ color: coat, roughness: .5, normalMap: V.TEX.camel.normalMap, normalScale: v2(.3) }), Hm = REG[B3.col(hair, .85)].mat, Lm = REG[B3.col(low, .6)].mat;
  const mk = (geo, x, y, z, mat = M, parent = g) => { const me = new T.Mesh(geo, mat); me.position.set(x, y, z); me.castShadow = me.receiveShadow = true; parent.add(me); return me; };
  mk(G.sph(1, .82, .4, .32, 22, 14), 0, 1.36, 0); mk(G.sph(.36, 1, 1.05, .9, 14, 10), .6, 1.36, 0); mk(G.sph(.38, 1.05, 1, .95, 14, 10), -.62, 1.42, 0);
  const neck = new T.Group(); neck.position.set(.72, 1.5, 0); g.add(neck);
  const np = [[0, 0], [.2, .28], [.36, .58], [.44, .76]].map(([a, b]) => new T.Vector3(a, b, 0));
  mk(B3.sweep(np, t => .21 - t * .1, 12), 0, 0, 0, M, neck);
  mk(B3.sweep(np.map(p => new T.Vector3(p.x - .1, p.y + .08, 0)), t => .05 - t * .02, 6), 0, 0, 0, Hm, neck);
  const head = new T.Group(); head.position.set(.46, .8, 0); head.rotation.z = -1.0; neck.add(head);
  mk(G.sph(1, .3, .12, .1, 16, 10), .22, 0, 0, M, head); mk(G.sph(.075, 1, .9, 1, 10, 8), .48, -.02, 0, M, head);
  [-1, 1].forEach(s => { mk(G.cone(.03, .12, 6), -.02, .12, s * .05, M, head).rotation.z = .3; mk(G.sph(.018), .14, .06, s * .085, REG[B3.col('#0e0a08', .2)].mat, head); });
  mk(G.tor(.11, .012, 6, 16), .2, 0, 0, REG[B3.col('#9a2a24', .7)].mat, head).rotation.y = Math.PI / 2;
  [[.55, .16], [.55, -.16], [-.66, .16], [-.66, -.16]].forEach(([x, z], i) => { mk(G.cyl(.075, .05, .55, 8), x, .98, z); mk(G.cyl(.04, .035, .55, 8), x + (i > 1 ? -.04 : 0), .4, z, Lm); mk(G.cyl(.05, .055, .09, 8), x + (i > 1 ? -.04 : 0), .045, z, REG[B3.col('#1a1410', .5)].mat); });
  const tail = new T.Group(); tail.position.set(-.98, 1.52, 0); g.add(tail);
  mk(B3.sweep([new T.Vector3(0, 0, 0), new T.Vector3(-.16, .08, 0), new T.Vector3(-.3, -.15, 0), new T.Vector3(-.34, -.55, 0), new T.Vector3(-.3, -.85, 0)], t => .05 + t * .03, 7), 0, 0, 0, Hm, tail);
  if (k !== 1) { const bl = new T.Mesh(uvScale(G.box(.7, .04, .8), 1, 1), REG['sadu' + (k ? 5 : 1)].mat); bl.position.set(-.05, 1.74, 0); bl.rotation.x = 0; bl.castShadow = true; g.add(bl); }
  g.userData.neck = neck; g.userData.tail = tail; g.userData.head = head; return g;
}
function stable(B, S0) { const [sx, sy, sw, sh] = S0, x0 = m(sx), z0 = m(sy), W = m(sw), D = m(sh);
  [[0, 0], [W, 0], [0, D], [W, D], [W / 2, 0], [W / 2, D]].forEach(([a, b]) => B.add('darkwood', G.cyl(.08, .1, 2.6, 7), x0 + a, 1.3, z0 + b));
  B.add('darkwood', G.box(W + .3, .12, .12), x0 + W / 2, 2.6, z0); B.add('darkwood', G.box(W + .3, .12, .12), x0 + W / 2, 2.5, z0 + D);
  for (let u = 0; u <= W; u += .35) B.add('darkwood', G.cyl(.03, .03, D + .5, 5), x0 + u, 2.62, z0 + D / 2, 0, Math.PI / 2);
  B.add('areesh', G.box(W + .6, .06, D + .7), x0 + W / 2, 2.7, z0 + D / 2, 0, -.05);
  B.add('areesh', G.box(W, 1.3, .08), x0 + W / 2, .65, z0); [0, W].forEach(a => B.add('areesh', G.box(.08, 1.3, D * .6), x0 + a, .65, z0 + D * .3));
  // tethering rail along the open front, where the horses stand in the sun
  B.add('darkwood', G.box(W - .2, .09, .09), x0 + W / 2, 1.05, z0 + D + .05); for (let u = .1; u < W; u += W / 4) B.add('darkwood', G.cyl(.06, .07, 1.1, 6), x0 + u, .55, z0 + D + .05);
  for (let u = W / 4 - .2; u < W - .3; u += W / 3.4) B.add(B3.col('#b8a078', 1), B3.sweep([new T.Vector3(0, 0, 0), new T.Vector3(.02, -.25, .3), new T.Vector3(0, -.1, .6)], () => .012, 4), x0 + u, 1.05, z0 + D + .05); }
function hay(B, x, z) { V.prompt('a heap of dry fodder and hay for the horses'); B.add(B3.col('#c9a85a', 1), G.sph(.55, 1.2, .55, 1, 12, 8), x, .12, z); B.add(B3.col('#b89448', 1), G.sph(.35, 1, .6, 1.1, 10, 8), x + .4, .1, z + .2);
  for (let k = 0; k < 14; k++) B.add(B3.col('#d8b868', 1), G.cyl(.006, .006, .5, 3), x + (V.rnd() - .5) * 1.1, .32, z + (V.rnd() - .5) * .8, V.rnd() * 6, 0, Math.PI / 2 + (V.rnd() - .5) * .6); }
function bags(B, x, z) { V.prompt('saddlebags, a water skin and a brass coffee pot left by resting travellers');
  [[0, 0, 0], [.55, .1, 2], [.25, .5, 5]].forEach(([dx, dz, k], i) => B.add('sadu' + k, uvScale(G.box(.6, .3, .4), 1, 1), x + dx, .15 + (i === 2 ? .3 : 0), z + dz, i * .5));
  B.add(B3.col('#5a3a22', .55), G.sph(.22, 1.5, .7, .8, 12, 8), x - .55, .16, z + .2); B.add('brass', G.lathe([[0, 0], [.09, 0], [.1, .05], [.07, .14], [.05, .2], [.06, .24], [.035, .27], [.03, .32], [0, .34]], 16), x + .9, 0, z + .5);
  B.add('stone', G.box(.5, .08, .5), x + 1.2, .04, z - .1); B.add(B3.col('#2a1a12', 1), G.sph(.18, 1, .25, 1, 10, 6), x + 1.2, .1, z - .1); }
function fold(B, x, z, r) { V.prompt('a low fold of piled thorny brushwood for the sheep at night');
  for (let a = 0; a < Math.PI * 2; a += .09) { if (a > 4.3 && a < 5.0) continue; const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; B.add(B3.col(['#4e3a26', '#5c4630', '#3c2c1c'][(a * 10 | 0) % 3], 1), G.sph(.32 + V.rnd() * .12, 1.3, .55 + V.rnd() * .3, 1, 7, 5), px, .2, pz, a);
    for (let t = 0; t < 3; t++) B.add(B3.col('#3a2a1a', 1), G.cyl(.008, .008, .7, 3), px + (V.rnd() - .5) * .4, .35, pz + (V.rnd() - .5) * .4, V.rnd() * 6, V.rnd() - .5, V.rnd() * 1.4 - .7); } }
function lamppost(B, P, x, z) { B.add('stone', G.box(.3, .3, .3), x, .15, z); B.add('iron', G.cyl(.05, .065, 2.4, 8), x, 1.5, z); B.add('iron', G.box(.08, .08, .5), x, 2.68, z + .18); lanternAt(B, x, 2.45, z + .38, 1.15); B.add('iron', G.cyl(.012, .012, .1, 4), x, 2.66, z + .38); P.lamps.push([x, 2.45, z + .38]); }
function fountain(B, x, z) {
  const oct = (r1, r2, h) => new T.CylinderGeometry(r1, r2, h, 8);
  B.add('stone', oct(2.05, 2.15, .55), x, .275, z, Math.PI / 8); B.add('plaster', new T.LatheGeometry([[1.9, .52], [2.2, .52], [2.2, .7], [1.9, .7], [1.9, .52]].map(([a, b]) => new T.Vector2(a, b)), 8), x, 0, z, Math.PI / 8);
  B.add('stone', G.cyl(.32, .4, 1.25, 14), x, .9, z); B.add('stone', G.lathe([[0, 0], [.18, 0], [.9, .25], [.95, .38], [.86, .36], [0, .2]], 24), x, 1.45, z); B.add('stone', G.lathe([[0, 0], [.12, 0], [.1, .3], [.2, .45], [.06, .6], [0, .62]], 16), x, 1.75, z);
  B.add('brass', G.sph(.07), x, 2.4, z);
}
function bench(B, x, z) { [-1, 1].forEach(s => B.add('stone', G.box(.28, .42, .5), x + s * .62, .21, z)); B.add('wood', G.box(1.7, .1, .55), x, .47, z); B.add('wood', G.box(1.7, .4, .08), x, .78, z - .25, 0, -.12); }
function stall(B, it) { const x = m(it.x), z = m(it.y), k = it.k, rnd = V.rnd; V.seed(31 + k);
  B.add('wood', G.box(2.4, .08, 1.0), x, .82, z); B.add('wood', G.box(2.3, .7, .9), x, .44, z); [[-1.15, -.45], [1.15, -.45], [-1.15, .45], [1.15, .45]].forEach(([a, b]) => B.add('darkwood', G.cyl(.04, .045, 2.3, 6), x + a, 1.15, z + b));
  B.add('stripes' + (k % 4), uvScale(G.plane(2.7, 1.5), 3, 1), x, 2.22, z + .1, 0, -1.25); B.add('darkwood', G.box(2.4, .05, .05), x, 2.32, z - .45);
  B.add('sadu' + (k + 3), uvScale(G.box(2.32, .01, .92), 2, 1), x, .87, z);
  if (k === 0) for (let b = 0; b < 4; b++) { const bx = x - .9 + b * .6; B.add('areesh', G.lathe([[0, 0], [.22, .02], [.26, .16], [.24, .18]], 14), bx, .88, z); for (let i = 0; i < 16; i++) B.add(B3.col(['#5a2814', '#7a3a1a', '#3e1c10'][b % 3], .4), G.sph(.035, 1, 1.4, 1, 6, 4), bx + (rnd() - .5) * .3, 1.0 + rnd() * .08, z + (rnd() - .5) * .3); }
  if (k === 1) ['#d9a21e', '#b8341e', '#6a7a2a', '#8a4a22', '#e0c070'].forEach((c, b) => { const bx = x - 1 + b * .5; B.add('brass', G.lathe([[0, 0], [.18, .01], [.2, .1]], 14), bx, .88, z); B.add(B3.col(c, .95), G.cone(.17, .2, 14), bx, 1.06, z); });
  if (k === 2) for (let b = 0; b < 5; b++) B.add('terracotta', G.lathe([[0, 0], [.12, 0], [.18, .12], [.15, .3], [.07, .38], [.08, .44]], 14), x - 1 + b * .5, .88, z + (b % 2) * .2 - .1);
  if (k === 3) ['#2e8f86', '#a63436', '#e3a83a', '#3a6ea8', '#7a3a6a'].forEach((c, b) => B.add(B3.col(c, .95), G.cyl(.1, .1, .85, 12), x - .95 + b * .47, .98, z, 0, Math.PI / 2 + (b % 2) * .1, 0));
}
function pen(B, PEN) { const [px, py, pw, ph] = PEN.map(m), posts = [];
  const line = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.3)); for (let i = 0; i <= n; i++) posts.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]);
    [.55, 1.0].forEach(y => B.add('darkwood', G.box(L, .08, .06), (x0 + x1) / 2, y, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0))); };
  line(px + 1, py, px + pw, py); line(px + pw, py, px + pw, py + ph); line(px, py + ph, px + pw, py + ph); line(px, py + .4, px, py + ph);
  posts.forEach(([x, z]) => B.add('darkwood', G.cyl(.07, .08, 1.25, 6), x, .62, z)); }

/* ---------- build the whole outdoor village ---------- */
B3.outdoor = (S, progress) => {
  const root = new T.Group(); root.name = 'out'; const B = new Batch();
  const P = { lamps: [], proxies: [], fronds: [], dead: [], leaves: [], bloom: [], grass: [], dry: [], reeds: [] };
  // ground mask, softened so grass and lanes melt into the sand
  const { w: MW, h: MH, data } = S.mask; const md = new Uint8ClampedArray(data); { const src = new Float32Array(MW * MH); for (let i = 0; i < MW * MH; i++) src[i] = data[i * 4 + 1];
    const tmp = new Float32Array(MW * MH), R = 3; for (let pass = 0; pass < 2; pass++) { for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { let s = 0, c = 0; for (let k = -R; k <= R; k++) { const ii = i + k; if (ii >= 0 && ii < MW) { s += src[j * MW + ii]; c++; } } tmp[j * MW + i] = s / c; }
      for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { let s = 0, c = 0; for (let k = -R; k <= R; k++) { const jj = j + k; if (jj >= 0 && jj < MH) { s += tmp[jj * MW + i]; c++; } } src[j * MW + i] = s / c; } }
    for (let i = 0; i < MW * MH; i++) md[i * 4 + 1] = src[i]; }
  const maskTex = new T.DataTexture(md, MW, MH, T.RGBAFormat); maskTex.magFilter = maskTex.minFilter = T.LinearFilter; maskTex.needsUpdate = true;
  V.prompt('the desert ground of the village: fine wind-rippled sand, packed-earth lanes with worn cobbles, a ring-paved square, oasis grass and damp earth by the water');
  const gg = new T.PlaneGeometry(320, 280, 256, 224); gg.rotateX(-Math.PI / 2); gg.translate(40, 0, 30); const gp = gg.attributes.position;
  const pond = S.pond;
  for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i), dx = Math.max(0 - x, x - 80, 0), dz = Math.max(0 - z, z - 60, 0), d = Math.hypot(dx, dz);
    let y = 0; if (d > 0) { const k = Math.min(1, d / 30); y = k * k * (3 - 2 * k) * (V.fbm(x / 22, z / 22, 5) * 11 + Math.abs(Math.sin(x * .05 + V.noise(x / 40, z / 40) * 4)) * 4 - 3); }
    const e = ((x * 16 - pond[0]) / pond[2]) ** 2 + ((z * 16 - pond[1]) / pond[3]) ** 2; if (e < 1.1) y = -.75 * Math.min(1, (1.1 - e) / .5);
    gp.setY(i, y); }
  gg.computeVertexNormals(); const ground = new T.Mesh(gg, groundMat(maskTex)); ground.receiveShadow = true; ground.name = 'ground'; root.add(ground);
  // the oasis pond and the falaj
  V.prompt('a small turquoise oasis pond, clear water over pale sand, mirroring the sky');
  const pw = new T.Mesh(new T.CircleGeometry(1, 64).rotateX(-Math.PI / 2), B3.waterMat('pond', '#0e4a4c', '#3fb5a6', [m(pond[0]), m(pond[1])], [m(pond[2]), m(pond[3])])); pw.scale.set(m(pond[2]) * 1.05, 1, m(pond[3]) * 1.05); pw.position.set(m(pond[0]), -.12, m(pond[1])); pw.receiveShadow = true; root.add(pw);
  V.seed(55); for (let k = 0; k < 16; k++) { const a = V.rnd() * 6.28, rr = .45 + V.rnd() * .45; const lx = m(pond[0]) + Math.cos(a) * m(pond[2]) * rr, lz = m(pond[1]) + Math.sin(a) * m(pond[3]) * rr; B.add(B3.col('#4f7a2a', .6), new T.CircleGeometry(.22 + V.rnd() * .16, 14, .4, 5.9).rotateX(-Math.PI / 2), lx, -.105, lz, V.rnd() * 6); if (k % 3 === 0) B.add(B3.col('#f2a0c0', .6), G.sph(.06, 1, .6, 1, 8, 6), lx + .05, -.07, lz); }
  { const fp = S.falaj.map(([x, y]) => new T.Vector2(m(x), m(y))), pos = [], uv = [], nor = [], idx = []; let L = 0;
    fp.forEach((p, i) => { const a = fp[Math.max(0, i - 1)], b = fp[Math.min(fp.length - 1, i + 1)], t = new T.Vector2().subVectors(b, a).normalize(), n = new T.Vector2(-t.y, t.x); if (i) L += p.distanceTo(fp[i - 1]);
      pos.push(p.x + n.x * .46, .05, p.y + n.y * .46, p.x - n.x * .46, .05, p.y - n.y * .46); uv.push(L, 0, L, 1); nor.push(0, 1, 0, 0, 1, 0); if (i) { const o = (i - 1) * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      if (i < fp.length - 1) { const q = fp[i + 1], sl = p.distanceTo(q), ang = -Math.atan2(q.y - p.y, q.x - p.x), mx = (p.x + q.x) / 2, mz = (p.y + q.y) / 2, tn = new T.Vector2(q.x - p.x, q.y - p.y).normalize(), nn = new T.Vector2(-tn.y, tn.x);
        [-1, 1].forEach(s => B.add('stone', G.box(sl + .06, .24, .26), mx + nn.x * .6 * s, .1, mz + nn.y * .6 * s, ang)); B.add(B3.col('#7a6650', 1), G.box(sl + .05, .02, .95), mx, -.0, mz, ang); } });
    const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); fg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); fg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); fg.setIndex(idx);
    const fw = new T.Mesh(fg, B3.waterMat('falaj', '#1d5c58', '#4aa79a')); fw.receiveShadow = true; root.add(fw); }
  progress(.15);
  // buildings
  V.HOUSES.forEach((h, i) => house(B, P, h, i)); hall(B, P); progress(.3);
  // square, market and lamps
  const anim = { camels: [], horses: [], spray: [m(S.fountain[0]), 1.2, m(S.fountain[1])] };
  S.items.forEach(it => { const x = m(it.x), z = m(it.y);
    if (it.kind === 'fountain') { fountain(B, x, z); const fw2 = new T.Mesh(new T.CircleGeometry(1.88, 40).rotateX(-Math.PI / 2), B3.waterMat('pond', '#155a5a', '#46b3a4', [x, z], [2, 2])); fw2.position.set(x, .62, z); root.add(fw2); const tw = fw2.clone(); tw.scale.setScalar(.44); tw.position.y = 1.78; root.add(tw); }
    else if (it.kind === 'bench') bench(B, x, z); else if (it.kind === 'stall') stall(B, it); else if (it.kind === 'lamppost') lamppost(B, P, x, z);
    else if (it.kind === 'pen') pen(B, [it.x, it.y, it.w, it.h]);
    else if (it.kind === 'trough') { B.add('stone', G.box(1.5, .5, .62), x, .25, z); const tw = new T.Mesh(new T.PlaneGeometry(1.3, .44).rotateX(-Math.PI / 2), B3.waterMat('pond', '#1d5c58', '#3a9a8c', [x, z], [.7, .3])); tw.position.set(x, .46, z); root.add(tw); }
    else if (it.kind === 'camel') { V.prompt('a dromedary camel, ' + ['standing under a woven Sadu saddle blanket', 'couched on the sand', 'couched under a load of woven saddlebags and a water skin', 'standing in a wooden riding saddle with tasselled bags'][it.k]); const c = camel(it.k); c.position.set(x, 0, z); c.rotation.y = -it.rot; root.add(c); anim.camels.push(c); }
    else if (it.kind === 'horse') { V.prompt('an Arabian horse, ' + ['bay with a black mane', 'grey', 'dark brown'][it.k] + ', with a dished face and high tail, tethered in the shade'); const h = horse(it.k); h.position.set(x, 0, z); h.rotation.y = -it.rot; root.add(h); anim.horses.push(h); }
    else if (it.kind === 'stable') { V.prompt('a palm-frond shade on mangrove poles where the horses are kept'); stable(B, [it.x, it.y, it.w, it.h]); }
    else if (it.kind === 'hay') hay(B, x, z); else if (it.kind === 'bags') bags(B, x, z); else if (it.kind === 'fold') fold(B, x, z, m(it.r));
    else if (it.kind === 'palm') palm(B, P, x, z, it.k * 13 + 7);
    else if (it.kind === 'ghaf') { V.prompt('a wide old ghaf tree with gnarled grey bark and a soft, drooping canopy of tiny leaves'); ghaf(B, P, x, z, 900 + it.k * 31); }
    else if (it.kind === 'reeds') { for (let k = 0; k < 4; k++) P.reeds.push(x + (V.rnd() - .5) * .8, -.05, z + (V.rnd() - .5) * .6, V.rnd() * 6, 0, 0, 1.1 + V.rnd() * .7, 1.3 + V.rnd() * .9); }
    else if (it.kind === 'shrub') { V.seed(it.k * 7 + 3); const dry = V.rnd() < .5; for (let k = 0; k < 5; k++) (dry ? P.dry : P.grass).push(x + (V.rnd() - .5) * .7, 0, z + (V.rnd() - .5) * .6, V.rnd() * 6, 0, 0, .9 + V.rnd() * .6, .8 + V.rnd() * .5); if (!dry) for (let k = 0; k < 4; k++) P.leaves.push(x + (V.rnd() - .5) * .5, .35 + V.rnd() * .3, z + (V.rnd() - .5) * .5, V.rnd() * 6, (V.rnd() - .5), -Math.PI / 2 + (V.rnd() - .5), .7, .7); }
    else if (it.kind === 'rock') { V.seed(it.k * 5 + 1); const g = new T.IcosahedronGeometry(.25 + V.rnd() * .35, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = .8 + V.noise(p.getX(i) * 4 + it.k, p.getZ(i) * 4) * .4; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * .6, p.getZ(i) * f); } g.computeVertexNormals(); B.add('stone', g, x, .05, z, V.rnd() * 6); }
    else if (it.kind === 'jar') B.add('terracotta', G.lathe([[0, 0], [.16, 0], [.26, .2], [.24, .45], [.12, .6], [.1, .66], [.13, .7]], 16), x, 0, z);
    else if (it.kind === 'sack') { B.add('burlap', G.lathe([[0, 0], [.24, 0], [.28, .15], [.24, .4], [.1, .5], [.06, .56], [.1, .62]], 14), x, 0, z); B.add(B3.col('#5a2814', .4), G.sph(.17, 1, .3, 1, 10, 6), x, .5, z); }
    else if (it.kind === 'crate') B.add('wood', G.box(.6, .55, .55), x, .275, z, V.rnd()); });
  progress(.5);
  // oasis grass, reeds and dry tufts
  V.seed(77); const W = S.w, Hh = S.h;
  for (let k = 0; k < 9000 && P.grass.length < 2600 * 9; k++) { const x = 40 + V.rnd() * (W - 80), y = 30 + V.rnd() * (Hh - 50), i = (y / 2 | 0) * MW + (x / 2 | 0); const g = md[i * 4 + 1] / 255;
    if (S.dP[(y | 0) * W + (x | 0)] < 15 || V.blockAt(S, x, y) || Math.hypot(x - 640, y - 540) < 104) continue; const e = ((x - pond[0]) / pond[2]) ** 2 + ((y - pond[1]) / pond[3]) ** 2; if (e < 1.02) continue;
    if (g > .55 && V.rnd() < g) P.grass.push(m(x), 0, m(y), V.rnd() * 6, 0, 0, .7 + V.rnd() * .6, .6 + V.rnd() * .6); else if (g < .2 && V.rnd() < .09) P.dry.push(m(x), 0, m(y), V.rnd() * 6, 0, 0, .7 + V.rnd() * .5, .5 + V.rnd() * .4); }
  for (let k = 0; k < 220; k++) { const x = -40 + V.rnd() * 160, z = -40 + V.rnd() * 140; if (x > -2 && x < 82 && z > -2 && z < 62) continue; P.dry.push(x, 0, z, V.rnd() * 6, 0, 0, .9, .7); }
  // a few palms on the far dunes
  for (let k = 0; k < 60; k++) { const a = V.rnd() * 6.28, rr = 52 + V.rnd() * 30, x = 40 + Math.cos(a) * rr, z = 30 + Math.sin(a) * rr * .9; palm(B, P, x, z, 5000 + k, 1); }
  progress(.65);
  const meshes = B.build(root);
  // instanced foliage
  const pack = (arr, st, geo, mat, shadow = true) => { const c = new Cards(geo, mat); for (let i = 0; i < arr.length; i += st) c.push(arr[i], arr[i + 1], arr[i + 2], arr[i + 3], arr[i + 4], arr[i + 5], arr[i + 6], arr[i + 7], st > 8 ? arr[i + 8] : arr[i + 6]); return c.build(root, shadow); };
  const X = V.TEX; V.prompt('date palm crowns of long arching fronds');
  const frondM = windMat(std({ map: X.frond, alphaTest: .35, alphaToCoverage: true, side: T.DoubleSide, roughness: .8 }), .09, 'position.x'), deadM = windMat(std({ map: X.deadfrond, alphaTest: .35, alphaToCoverage: true, side: T.DoubleSide, roughness: .9 }), .03, 'position.x');
  pack(P.fronds, 9, frondGeo(), frondM); pack(P.dead, 9, frondGeo(), deadM);
  pack(P.leaves, 8, cardGeo(1, 1), windMat(REG.leaves.mat, .05, '1.'));
  pack(P.bloom, 8, cardGeo(1, 1), windMat(REG.bloomC.mat, .02, '1.'));
  const grassPack = (arr, mapTex, tint) => { const c = new Cards(crossGeo(.55, .5), windMat(std({ map: mapTex, alphaTest: .35, alphaToCoverage: true, side: T.DoubleSide, roughness: .9, color: tint }), .06, 'position.y * 2.')); for (let i = 0; i < arr.length; i += 8) c.push(arr[i], arr[i + 1], arr[i + 2], arr[i + 3], 0, 0, arr[i + 6], arr[i + 7], arr[i + 6]); return c.build(root, false); };
  grassPack(P.grass, X.grass, '#ffffff'); grassPack(P.dry, X.drygrass, '#ffffff'); grassPack(P.reeds, X.grass, '#c8d0a0');
  // lantern halos
  const lampPts = new T.BufferGeometry(); lampPts.setAttribute('position', new T.Float32BufferAttribute(P.lamps.flat(), 3));
  const halo = new T.Points(lampPts, new T.PointsMaterial({ map: X.glow, size: 1.5, transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: '#ffb868', opacity: 0, sizeAttenuation: true })); halo.renderOrder = 5; root.add(halo);
  progress(.8);
  return { root, P, halo, anim, lights: P.lamps.map(([x, y, z]) => ({ x, y, z, kind: 'lamp' })), proxies: P.proxies };
};
})();
