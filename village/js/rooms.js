// Interiors in 3D: cut-away rooms with lime-plaster walls, lattice windows, light shafts and each man's furniture.
'use strict';
(() => {
const V = window.V, T = THREE, B3 = V.B3, G = B3.G, m = v => v / 16, col = B3.col, uvScale = B3.uvScale;
const WH = 3.7; // wall height
const r = () => V.rnd();

function cushionRow(B, x, z, W, D, k, side) { // floor seating: mattress, back cushions and round bolsters; side: 'back' | 'left' | 'right'
  const key = 'sadu' + (k % 8);
  if (side === 'back') { B.add(key, uvScale(G.box(W, .16, D * .72), W / 1.2, 1), x, .08, z + D * .14); B.add(key, uvScale(G.box(W, .5, .26), W / 1.2, 1), x, .4, z - D / 2 + .16, 0, -.12);
    for (let u = -W / 2 + .5; u < W / 2 - .2; u += 1.3) B.add(col('#7a2430', .9), G.cyl(.11, .11, .4, 12), x + u, .27, z + D * .2, Math.PI / 2, Math.PI / 2); }
  else { const s = side === 'left' ? -1 : 1; B.add(key, uvScale(G.box(W * .72, .16, D), 1, D / 1.2), x - s * W * .14, .08, z); B.add(key, uvScale(G.box(.26, .5, D), 1, D / 1.2), x + s * (W / 2 - .16), .4, z, 0, 0, s * .12); }
}
const FURN = {
  rug: (B, c, it) => B.add('sadu' + ((it.k || 0) % 8), uvScale(G.box(c.W, .02, c.D), c.W / 1.6, c.D / 1.6), c.x, .011, c.z),
  cushions: (B, c, it) => cushionRow(B, c.x, c.z, c.W, c.D, it.k || 0, 'back'),
  cushionsV: (B, c, it, S) => cushionRow(B, c.x, c.z, c.W, c.D, it.k || 0, c.x < m(S.w) / 2 ? 'left' : 'right'),
  hearth: (B, c, it, S, R) => { B.add('stone', G.box(c.W, .34, c.D), c.x, .17, c.z); B.add(col('#3a2a22', 1), G.box(c.W - .3, .05, c.D - .3), c.x, .345, c.z); B.add('ember', G.box(c.W - .5, .04, c.D - .55), c.x, .37, c.z);
    for (let k = 0; k < 3; k++) B.add('darkwood', G.cyl(.05, .05, c.W * .5, 6), c.x + (k - 1) * .12, .41, c.z + (k - 1) * .08, k * .7, 0, Math.PI / 2); R.fires.push([c.x, .55, c.z]); },
  dallah: (B, c, it) => { const y = it.on ? .36 : 0; B.add('brass', G.lathe([[0, 0], [.09, 0], [.1, .05], [.07, .14], [.05, .2], [.06, .24], [.035, .27], [.03, .32], [0, .34]], 16), c.x, y, c.z); B.add('brass', G.cone(.025, .18, 8), c.x + .1, y + .2, c.z, 0, 0, -1.0); B.add('brass', G.tor(.07, .01, 6, 12, Math.PI), c.x - .08, y + .17, c.z, Math.PI / 2, 0, Math.PI / 2); },
  falcon: (B, c) => { B.add('darkwood', G.cyl(.05, .07, .9, 8), c.x, .45, c.z); B.add('darkwood', G.cyl(.25, .3, .06, 12), c.x, .03, c.z); B.add('sadu1', G.cyl(.11, .11, .1, 12), c.x, .95, c.z);
    B.add(col('#6e4a2e', .85), G.sph(.13, .85, 1.35, .85), c.x, 1.18, c.z); B.add(col('#d8c4a0', .85), G.sph(.1, .7, 1.1, .5), c.x, 1.16, c.z + .06); B.add(col('#6e4a2e', .85), G.sph(.07), c.x, 1.37, c.z + .02); B.add(col('#7a2430', .6), G.sph(.068, 1, .9, 1), c.x, 1.4, c.z + .02); B.add(col('#d9a21e', .5), G.cone(.02, .05, 6), c.x, 1.36, c.z + .09, 0, Math.PI / 2 + .5);
    B.add(col('#4e3220', .85), G.box(.09, .2, .04), c.x, 1.0, c.z - .08, 0, .3); },
  chest: (B, c) => { B.add('wood', G.box(c.W, .5, c.D), c.x, .25, c.z); B.add('wood', G.box(c.W + .02, .08, c.D + .02), c.x, .5, c.z); [-.3, 0, .3].forEach(u => B.add('brass', G.box(.04, .52, c.D + .03), c.x + u * c.W, .26, c.z)); B.add('brass', G.box(.1, .1, .03), c.x, .38, c.z + c.D / 2 + .01); },
  mabkhara: (B, c, it, S, R) => { B.add('wood', G.cyl(.09, .12, .14, 4), c.x, .07, c.z, Math.PI / 4); B.add('wood', G.cyl(.06, .05, .12, 4), c.x, .2, c.z, Math.PI / 4); B.add('brass', G.cyl(.11, .08, .08, 4), c.x, .3, c.z, Math.PI / 4); B.add('ember', G.sph(.04, 1, .4, 1), c.x, .34, c.z); R.smoke.push([c.x, .36, c.z]); },
  tray: (B, c) => { B.add('brass', G.cyl(.42, .4, .03, 28), c.x, .03, c.z); B.add('brass', G.tor(.41, .012, 6, 28), c.x, .045, c.z, 0, Math.PI / 2);
    for (let k = 0; k < 4; k++) B.add(col('#f4eee4', .3), G.lathe([[0, 0], [.025, 0], [.035, .05], [.032, .05]], 10), c.x + Math.cos(k * 1.6) * .25, .045, c.z + Math.sin(k * 1.6) * .2);
    B.add(col('#f4eee4', .4), G.lathe([[0, 0], [.05, 0], [.11, .05], [.11, .06]], 14), c.x - .06, .045, c.z); for (let k = 0; k < 7; k++) B.add(col('#5a2814', .4), G.sph(.025, 1, 1.4, 1, 6, 4), c.x - .06 + (r() - .5) * .1, .1, c.z + (r() - .5) * .1); },
  plant: (B, c) => { B.add('terracotta', G.lathe([[0, 0], [.14, 0], [.2, .3], [.22, .34]], 14), c.x, 0, c.z); B.add(col('#3a2a1c', 1), G.cyl(.19, .19, .02, 14), c.x, .31, c.z);
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28; B.add('leaves', G.plane(.6, .6), c.x + Math.cos(a) * .12, .55 + (k % 3) * .14, c.z + Math.sin(a) * .12, a, -.6 - (k % 3) * .3); } },
  lantern: (B, c, it, S, R) => { const y = 2.35; B.add('iron', G.cyl(.008, .008, WH - y - .2, 4), c.x, (WH + y) / 2, c.z); B3.lanternAt(B, c.x, y, c.z, 1.3); R.lamps.push([c.x, y, c.z]); },
  shelf: (B, c, it) => { const H = 2.2; B.add('wood', G.box(c.W, H, .08), c.x, H / 2, c.z - c.D / 2 + .04); [-1, 1].forEach(s => B.add('wood', G.box(.06, H, c.D), c.x + s * (c.W / 2 - .03), H / 2, c.z)); B.add('wood', G.box(c.W + .06, .08, c.D + .04), c.x, H, c.z);
    [.05, .55, 1.05, 1.55].forEach((y, k) => { B.add('wood', G.box(c.W - .1, .04, c.D - .04), c.x, y, c.z); const bk = uvScale(G.plane(c.W - .14, .44), 1, 1); B.add('books', bk, c.x, y + .24, c.z + c.D / 2 - .14); });
    for (let k = 0; k < 3; k++) B.add('paper', G.cyl(.04, .04, .4, 8), c.x - .4 + k * .3, H + .06, c.z, .2 * k, 0, Math.PI / 2); },
  desk: (B, c, it) => { const h = .42; B.add('wood', G.box(c.W, .06, c.D), c.x, h, c.z); [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => B.add('wood', G.box(.08, h, .08), c.x + a * (c.W / 2 - .08), h / 2, c.z + b * (c.D / 2 - .08)));
    B.add('paper', G.box(.36, .02, .26), c.x - .3, h + .04, c.z, .2); B.add('paper', G.box(.3, .015, .4), c.x + .3, h + .04, c.z + .02, -.15, 0, .08); B.add('paper', G.box(.3, .015, .4), c.x + .62, h + .04, c.z + .02, .15, 0, -.08);
    B.add(col('#2a1a14', .3), G.cyl(.04, .05, .08, 10), c.x + .1, h + .07, c.z - .2); B.add(col('#e8dcc4', .8), G.cyl(.005, .003, .3, 4), c.x + .14, h + .2, c.z - .2, 0, 0, -.4);
    for (let k = 0; k < 3; k++) B.add('paper', G.cyl(.035, .035, .34, 8), c.x - .75 + k * .02, h + .06 + k * .06, c.z - .1, .3, 0, Math.PI / 2); },
  astrolabe: (B, c) => { B.add('darkwood', G.box(.4, .5, .4), c.x, .25, c.z); B.add('brass', G.cyl(.18, .18, .02, 24), c.x, .6, c.z, 0, Math.PI / 2 - .2); B.add('brass', G.tor(.2, .015, 6, 28), c.x, .62, c.z, 0, Math.PI / 2 - .2); B.add('brass', G.tor(.15, .01, 6, 24), c.x, .62, c.z, .8, Math.PI / 2 - .2); B.add('brass', G.box(.03, .3, .02), c.x, .62, c.z + .03, 0, -.2, .6); },
  crate: (B, c) => { B.add('wood', G.box(c.W * .9, c.W * .8, c.D * .9), c.x, c.W * .4, c.z, r() * .3); B.add('darkwood', G.box(c.W * .92, .05, c.D * .92), c.x, c.W * .8, c.z); },
  bed: (B, c) => { B.add('darkwood', G.box(c.W, .25, c.D), c.x, .125, c.z); B.add('cloth', G.box(c.W - .1, .14, c.D - .1), c.x, .32, c.z); B.add('sadu5', uvScale(G.box(c.W - .06, .03, c.D * .55), 1, 1), c.x, .4, c.z + c.D * .2); B.add('cloth', G.box(c.W * .6, .12, .3), c.x, .44, c.z - c.D / 2 + .3); },
  workbench: (B, c, it) => { const h = .85; B.add('wood', G.box(c.W, .1, c.D), c.x, h, c.z); [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => B.add('darkwood', G.box(.1, h, .1), c.x + a * (c.W / 2 - .1), h / 2, c.z + b * (c.D / 2 - .1))); B.add('darkwood', G.box(c.W - .2, .06, c.D - .2), c.x, .25, c.z);
    if (it.k) { B.add('brass', G.cyl(.15, .15, .05, 18), c.x - .6, h + .08, c.z, 0, Math.PI / 2); B.add('brass', G.cyl(.1, .1, .05, 14), c.x - .35, h + .06, c.z + .1, 0, Math.PI / 2); B.add('iron', G.box(.5, .2, .25), c.x + .4, h + .15, c.z); B.add('iron', G.cyl(.03, .03, .4, 8), c.x + .4, h + .45, c.z); }
    else { B.add('iron', G.box(.5, .02, .1), c.x - .5, h + .06, c.z, .3); B.add('wood', G.cyl(.02, .02, .3, 6), c.x + .1, h + .07, c.z, 1, 0, Math.PI / 2); B.add('iron', G.box(.08, .06, .12), c.x + .25, h + .08, c.z - .05, 1); for (let k = 0; k < 4; k++) B.add('brass', G.tor(.05 + k * .015, .012, 6, 14), c.x + .6 - k * .1, h + .07, c.z + .15 * (k % 2), 0, Math.PI / 2); B.add('wood', G.box(.4, .1, .25), c.x + .9, h + .1, c.z - .1); } },
  dhow: (B, c) => { B.add('darkwood', G.box(.9, .5, .3), c.x, .25, c.z); B.add('wood', new T.SphereGeometry(.5, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1.4, .5, .4), c.x, .82, c.z); B.add('darkwood', G.cyl(.02, .02, 1.1, 6), c.x + .1, 1.35, c.z, 0, 0, .25);
    const sail = new T.BufferGeometry(); sail.setAttribute('position', new T.Float32BufferAttribute([-.6, .1, 0, .7, .2, 0, .25, 1.15, 0], 3)); sail.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); sail.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, .6, 1], 2)); sail.setIndex([0, 1, 2]); B.add('sail', sail, c.x, .85, c.z + .02); },
  jar: (B, c) => B.add('terracotta', G.lathe([[0, 0], [.14, 0], [.24, .18], [.22, .42], [.1, .56], [.08, .62], [.11, .66]], 16), c.x, 0, c.z),
  oud: (B, c) => { B.add('sadu4', G.box(c.W, .1, c.D), c.x, .05, c.z); B.add('wood', G.sph(.2, 1.3, .55, 1, 16, 10), c.x - .12, .2, c.z, .1); B.add('darkwood', G.box(.46, .05, .07), c.x + .3, .22, c.z, .1); B.add('darkwood', G.box(.16, .05, .08), c.x + .58, .2, c.z - .03, .1, 0, -.5); B.add(col('#2a1a12', .5), G.cyl(.05, .05, .01, 12), c.x - .1, .3, c.z); },
  loom: (B, c, it) => { B.add('sadu6', uvScale(G.box(c.W - .4, .02, c.D * .7), 1.4, 1), c.x, .14, c.z); [-1, 1].forEach(s => { B.add('darkwood', G.cyl(.05, .05, c.D * .9, 8), c.x + s * (c.W / 2 - .2), .14, c.z, 0, Math.PI / 2); B.add('darkwood', G.cyl(.03, .03, .4, 6), c.x + s * (c.W / 2 - .05), .1, c.z - c.D * .4, 0, 0, s * .3); B.add('darkwood', G.cyl(.03, .03, .4, 6), c.x + s * (c.W / 2 - .05), .1, c.z + c.D * .4, 0, 0, s * .3); });
    for (let k = 0; k < 18; k++) B.add(col(k % 2 ? '#e8dcc4' : '#3a1e28', .9), G.box(.008, .008, c.D * .7), c.x + c.W * .1 + k * .04, .16, c.z); B.add('wood', G.box(.06, .04, c.D * .75), c.x + c.W * .08, .18, c.z); },
  fabrics: (B, c) => { ['#a63436', '#2e8f86', '#e3a83a', '#7a3a6a', '#f2ede3', '#3a6ea8'].forEach((cc, k) => B.add(k % 2 ? 'sadu' + k : col(cc, .95), G.box(c.W * .42, .1, c.D * .8), c.x + (k < 3 ? -1 : 1) * c.W * .24, .05 + (k % 3) * .1, c.z, (r() - .5) * .1)); },
  dyes: (B, c) => { ['#2a3a8a', '#a8241e', '#d9a21e', '#4a6a2a'].forEach((cc, k) => { const x = c.x - c.W / 2 + .3 + k * (c.W - .6) / 3; B.add('terracotta', G.lathe([[0, 0], [.12, 0], [.18, .12], [.19, .14]], 14), x, 0, c.z); B.add(col(cc, .15), G.cyl(.165, .165, .01, 16), x, .12, c.z); }); },
  yarn: (B, c) => { B.add('areesh', G.lathe([[0, 0], [.3, 0], [.38, .22], [.36, .24]], 16), c.x, 0, c.z); ['#a63436', '#e3a83a', '#f2ede3', '#3a1e28', '#2e8f86'].forEach((cc, k) => B.add(col(cc, 1), G.sph(.11), c.x + Math.cos(k * 1.3) * .16, .22 + (k % 2) * .06, c.z + Math.sin(k * 1.3) * .14)); },
  scales: (B, c) => { B.add('darkwood', G.box(.5, .06, .3), c.x, .03, c.z); B.add('brass', G.cyl(.015, .02, .7, 8), c.x, .38, c.z); B.add('brass', G.box(.8, .02, .02), c.x, .72, c.z, 0, 0, .05);
    [-1, 1].forEach(s => { B.add('brass', G.cyl(.012, .012, .32, 4), c.x + s * .38, .56, c.z); B.add('brass', G.lathe([[0, 0], [.11, .02], [.13, .05]], 14), c.x + s * .38, .38, c.z); }); B.add(col('#e0c070', .5), G.sph(.04, 1, .6, 1), c.x - .38, .42, c.z); },
  abacus: (B, c) => { B.add('darkwood', G.box(c.W * .9, .05, c.D * .8), c.x, .03, c.z); [-1, 1].forEach(s => B.add('darkwood', G.box(.04, .3, c.D * .8), c.x + s * c.W * .42, .17, c.z)); B.add('darkwood', G.box(c.W * .9, .04, .04), c.x, .3, c.z);
    for (let k = 0; k < 5; k++) { const y = .08 + k * .045; for (let b = 0; b < 6; b++) B.add(col(b < 2 ? '#a63436' : '#e3c48a', .5), G.sph(.02, 1.3, 1, 1, 8, 6), c.x - c.W * .35 + b * .07 + (b > 2 ? .15 : 0), y, c.z); } },
  pearls: (B, c) => { B.add('wood', G.box(c.W * .8, .05, c.D * .7), c.x, .03, c.z); B.add(col('#7a2430', .9), G.box(c.W * .6, .02, c.D * .5), c.x, .065, c.z); for (let k = 0; k < 30; k++) B.add('pearl', G.sph(.018, 1, 1, 1, 8, 6), c.x + (r() - .5) * c.W * .5, .09, c.z + (r() - .5) * c.D * .4); B.add('wood', G.box(.18, .1, .14), c.x + c.W * .35, .08, c.z - c.D * .2); },
  sack: (B, c) => { B.add('burlap', G.lathe([[0, 0], [.2, 0], [.24, .14], [.2, .36], [.08, .44], [.05, .5], [.09, .55]], 14), c.x, 0, c.z); B.add(col('#5a2814', .4), G.sph(.14, 1, .3, 1, 10, 6), c.x, .44, c.z); },
};

B3.room = S => {
  const root = new T.Group(); root.name = S.id; const B = new B3.Batch(), R = { lamps: [], fires: [], smoke: [], shafts: [], windows: [] };
  if (!B3.REG.paper) { B3.REG.paper = { mat: new T.MeshStandardMaterial({ color: '#efe2c6', roughness: .9 }), world: 0, cast: true }; B3.REG.sail = { mat: new T.MeshStandardMaterial({ color: '#efe4d0', roughness: .9, side: T.DoubleSide }), world: 0, cast: true }; B3.REG.pearl = { mat: new T.MeshStandardMaterial({ color: '#f6f0ea', roughness: .15, metalness: .1 }), world: 0, cast: true }; }
  V.seed(S.id.length * 31 + (S.owner || 0) * 7);
  const W = m(S.w), D = m(S.h), wz = m(S.WB - 2), sx = m(10);
  V.prompt(`the inside of ${S.id === 'hall' ? 'the town hall majlis' : V.AGENTS[S.owner].name + '\'s house'}: lime-plaster walls, a ${S.floor} floor, lattice windows and warm lantern light`);
  // floor and walls
  B.add('floor_' + S.floor, uvScale(G.plane(W, D), W / 3.2, D / 3.2), W / 2, 0, D / 2, 0, -Math.PI / 2);
  B.add('plasterIn', G.box(W + .6, WH, .4), W / 2, WH / 2, wz - .2); [0, 1].forEach(s => B.add('plasterIn', G.box(.4, WH, D + .4), s ? W - sx + .2 : sx - .2, WH / 2, D / 2 - .2));
  B.add(col('#b98c62', .9), G.box(W - 2 * sx, .45, .04), W / 2, .225, wz + .02); [0, 1].forEach(s => B.add(col('#b98c62', .9), G.box(.04, .45, D - wz), s ? W - sx - .02 : sx + .02, .225, (D + wz) / 2));
  B.add('plasterIn', G.box(W - 2 * sx, .18, .14), W / 2, WH - .3, wz + .07); for (let u = sx + .3; u < W - sx; u += .55) B.add('darkwood', G.cyl(.06, .06, .22, 7), u, WH - .55, wz + .1, 0, Math.PI / 2);
  [0, 1].forEach(s => { B.add('plasterIn', G.box(.12, .22, D - wz), s ? W - sx - .06 : sx + .06, WH - .3, (D + wz) / 2); });
  const gap = m(S.gap), fy = D - m(10) / 2; [[sx, W / 2 - gap / 2], [W / 2 + gap / 2, W - sx]].forEach(([a, b]) => { B.add('plasterIn', G.box(b - a, .8, m(10)), (a + b) / 2, .4, fy); B.add('plaster', G.box(b - a + .04, .06, m(10) + .04), (a + b) / 2, .82, fy); });
  B.add('stone', G.box(gap, .05, m(10)), W / 2, .025, fy);
  // back wall: windows with light shafts, niches, tapestries
  const Fb = { at: (u, y, w = 0) => [u, y, wz + w], ry: 0 };
  S.windows.forEach(x => { B3.windowOn(B, Fb, m(x), 2.0, 1.0, 1.3, 'winIn'); R.windows.push([m(x), 2.0, wz]); R.shafts.push(m(x)); });
  S.niches.forEach(x => { const u = m(x), sh = new T.Shape(); sh.moveTo(-.34, 0); sh.lineTo(-.34, .7); sh.absarc(0, .7, .34, Math.PI, 0, true); sh.lineTo(.34, 0); sh.lineTo(-.34, 0);
    B.add(col('#cfae86', .95), new T.ShapeGeometry(sh, 10), u, 1.1, wz + .02); B.add('plasterIn', G.box(.8, .06, .2), u, 1.1, wz + .1); const kind = (x * 7) % 3 | 0;
    if (kind === 0) FURN.jar(B, { x: u, z: wz + .12 }); else if (kind === 1) { B.add('brass', G.lathe([[0, 0], [.07, 0], [.08, .04], [.05, .11], [.04, .16], [.02, .2], [0, .21]], 14), u, 1.13, wz + .12); } else B3.lanternAt(B, u, 1.3, wz + .14, .8); });
  S.hangings.forEach((x, k) => { const u = m(x); B.add('sadu' + ((k + 3) % 8), uvScale(G.box(1.1, 1.6, .02), 1, 1.4), u, 2.05, wz + .02); B.add('darkwood', G.cyl(.025, .025, 1.3, 6), u, 2.88, wz + .05, 0, 0, Math.PI / 2); });
  // the furniture, lit by its own lanterns
  S.items.forEach(it => { const f = FURN[it.kind]; if (!f) return; const c = { x: m(it.x + it.w / 2), z: m(it.y + it.d / 2), W: m(it.w), D: m(it.d) }; f(B, c, it, S, R); });
  B.build(root);
  // light shafts through the lattice windows and the pools of light they cast
  const shaftMat = new T.MeshBasicMaterial({ map: V.TEX.shaft, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: .4, color: '#ffd59a', side: T.DoubleSide });
  const poolMat = new T.MeshBasicMaterial({ map: V.TEX.glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: .35, color: '#ffcf90' });
  R.shaftMeshes = R.shafts.map(x => { const g = new T.BufferGeometry(), top = 2.55, bot = 1.45, run = 2.9, side = 1.8;
    g.setAttribute('position', new T.Float32BufferAttribute([x - .48, top, wz + .1, x + .48, top, wz + .1, x + .48 + side, .02, wz + run + .1, x - .48 + side, .02, wz + run + .1, x - .48, bot, wz + .1, x + .48, bot, wz + .1], 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0], 2)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 2, 4, 2, 3]);
    const sm = new T.Mesh(g, shaftMat); sm.renderOrder = 6; root.add(sm);
    const pool = new T.Mesh(new T.PlaneGeometry(1.8, 2.3).rotateX(-Math.PI / 2), poolMat); pool.position.set(x + side - .1, .025, wz + run - .4); pool.rotation.y = -.5; pool.renderOrder = 6; root.add(pool); return sm; });
  R.shaftMat = shaftMat; R.poolMat = poolMat;
  R.lights = S.lights.map(l => ({ x: m(l.x), y: l.hgt, z: m(l.y), kind: 'lamp' }));
  R.fires.forEach(([x, y, z]) => R.lights.push({ x, y, z, kind: 'fire' }));
  const lampPts = new T.BufferGeometry(); lampPts.setAttribute('position', new T.Float32BufferAttribute([...R.lamps.flat(), ...R.fires.flat()], 3));
  const halo = new T.Points(lampPts, new T.PointsMaterial({ map: V.TEX.glow, size: 1.3, transparent: true, depthWrite: false, blending: T.AdditiveBlending, color: '#ffb868', opacity: .6, sizeAttenuation: true })); halo.renderOrder = 7; root.add(halo); R.halo = halo;
  return { root, R, lights: R.lights };
};
})();
