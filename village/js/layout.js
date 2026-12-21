// Village layout: where everything stands, what blocks walking, and the doors.
// Coordinates are in layout units (16 per metre); the 3D builders turn them into meshes.
'use strict';
(() => {
const V = window.V = window.V || {};
const CELL = 8; V.CELL = CELL; V.M = 1 / 16;

// small deterministic helpers
const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = t => t * t * (3 - 2 * t);
const noise = (x, y, s = 0) => { const xi = Math.floor(x), yi = Math.floor(y), xf = smooth(x - xi), yf = smooth(y - yi); const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s); return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf; };
const fbm = (x, y, s = 0, o = 3) => { let v = 0, a = .5, f = 1, t = 0; for (let i = 0; i < o; i++) { v += noise(x * f, y * f, s + i * 17) * a; t += a; a *= .5; f *= 2; } return v / t; };
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
Object.assign(V, { hash, noise, fbm, rnd, seed: s => seed = s });

function grid(w, h) { const gw = Math.ceil(w / CELL), gh = Math.ceil(h / CELL); return { gw, gh, g: new Uint8Array(gw * gh) }; }
function block(s, x, y, w, h, v = 1) { const x0 = Math.floor(x / CELL), y0 = Math.floor(y / CELL), x1 = Math.ceil((x + w) / CELL), y1 = Math.ceil((y + h) / CELL);
  for (let j = Math.max(0, y0); j < Math.min(s.gh, y1); j++) for (let i = Math.max(0, x0); i < Math.min(s.gw, x1); i++) s.g[j * s.gw + i] = v; }
V.blockAt = (s, x, y) => { const i = Math.floor(x / CELL), j = Math.floor(y / CELL); return i < 0 || j < 0 || i >= s.gw || j >= s.gh || s.g[j * s.gw + i] === 1; };
const chaikin = (pts, it = 2) => { for (let k = 0; k < it; k++) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } o.push(pts[pts.length - 1]); pts = o; } return pts; };
function stroke(f, W, H, pts, maxR) {
  for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - maxR)), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + maxR)), y0 = Math.max(0, Math.floor(Math.min(ay, by) - maxR)), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by) + maxR));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { let t = ((x - ax) * dx + (y - ay) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(x - ax - dx * t, y - ay - dy * t), k = y * W + x; if (d < f[k]) f[k] = d; } } }

// houses: x = left edge, base = front wall line; 112 wide, 96 deep
V.HOUSE = { w: 112, d: 96, h: 4.3 };
V.HOUSES = [
  { x: 328, base: 360, col: 'teal', towers: ['left'], pergola: 'right', bloom: 'right' },
  { x: 160, base: 520, col: 'wood', towers: ['right'], awning: 'teal' },
  { x: 1008, base: 520, col: 'blue', towers: ['left', 'rightSmall'], awning: 'gold' },
  { x: 840, base: 360, col: 'terra', towers: ['right'], pergola: 'left', bloom: 'left' },
  { x: 296, base: 760, col: 'red', towers: ['left'], awning: 'red', bloom: 'right' },
  { x: 872, base: 760, col: 'teal', towers: ['right'], pergola: 'left', bloom: 'left' },
];
V.HALL = { x: 528, base: 400, w: 224, d: 120, h: 6.2 };

V.buildOutdoor = () => {
  const W = 1280, H = 960, S = { id: 'out', outdoor: true, w: W, h: H, items: [], lights: [], doors: [], spawn: [640, 900], rects: [], ...grid(W, H) };
  const PLAZA = [640, 540, 100]; S.plaza = PLAZA;
  const paths = [
    [[640, 960], [644, 880], [632, 760], [640, 640]], [[640, 402], [640, 450]],
    [[384, 362], [388, 410], [470, 460], [560, 490]], [[896, 362], [892, 410], [810, 460], [720, 490]],
    [[216, 522], [228, 566], [380, 566], [545, 550]], [[1064, 522], [1052, 566], [900, 566], [735, 550]],
    [[352, 762], [364, 706], [470, 650], [565, 605]], [[928, 762], [916, 706], [810, 650], [715, 605]],
    [[1052, 566], [1130, 600], [1166, 636]], [[364, 706], [290, 758], [262, 786]]].map(p => chaikin(p, 3));
  const falaj = chaikin([[1250, 40], [1170, 130], [1040, 185], [880, 212], [700, 204], [520, 214], [360, 198], [210, 226], [112, 300], [82, 420], [86, 560], [100, 700], [140, 800]], 3);
  const POND = [150, 852, 118, 68];
  const dP = new Float32Array(W * H).fill(1e9), dF = new Float32Array(W * H).fill(1e9);
  paths.forEach(p => stroke(dP, W, H, p, 30)); stroke(dF, W, H, falaj, 40);
  Object.assign(S, { paths, falaj, pond: POND, dP, dF });

  // ground mask for the terrain shader: R path distance, G grass, B desert edge, A water distance
  const MW = 640, MH = 480, mask = new Uint8ClampedArray(MW * MH * 4);
  for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) { const x = i * 2 + 1, y = j * 2 + 1, k = y * W + x;
    const pr = Math.sqrt(((x - POND[0]) / POND[2]) ** 2 + ((y - POND[1]) / POND[3]) ** 2), dw = Math.min(dF[k], (pr - 1) * 70);
    const n1 = fbm(x / 90, y / 90, 1), ex = Math.min(x, y, W - x, H - y);
    const grass = (dw < 70 + (n1 - .5) * 110 || (n1 > .66 && ex > 120)) ? 1 : 0;
    const o = (j * MW + i) * 4; mask[o] = Math.min(255, dP[k] / 30 * 255); mask[o + 1] = grass * 255; mask[o + 2] = Math.max(0, 1 - ex / 130) * 255; mask[o + 3] = Math.min(255, Math.max(0, dw) / 40 * 255); }
  S.mask = { w: MW, h: MH, data: mask };

  // collision: edges and water
  for (let j = 0; j < S.gh; j++) for (let i = 0; i < S.gw; i++) { const x = i * CELL + 4, y = j * CELL + 4, k = (y | 0) * W + (x | 0);
    const pe = ((x - POND[0]) / (POND[2] - 4)) ** 2 + ((y - POND[1]) / (POND[3] - 4)) ** 2;
    if (x < 44 || y < 36 || x > W - 44 || y > H - 20 || dF[k] < 9 || pe < 1) S.g[j * S.gw + i] = 1; }
  block(S, 620, H - 40, 40, 40, 0);

  const add = o => { S.items.push(o); return o; };
  const free = (x, y, r) => { if (x < 0 || y < 0 || x >= W || y >= H) return false; if (dP[(y | 0) * W + (x | 0)] < r + 6 || dF[(y | 0) * W + (x | 0)] < r + 5) return false; if (Math.hypot(x - PLAZA[0], y - PLAZA[1]) < PLAZA[2] + r) return false;
    if (((x - POND[0]) / (POND[2] + r)) ** 2 + ((y - POND[1]) / (POND[3] + r)) ** 2 < 1) return false;
    for (const b of S.rects) if (x > b[0] - r && x < b[0] + b[2] + r && y > b[1] - r && y < b[1] + b[3] + r) return false;
    for (const o of S.items) if (o.r && Math.hypot(o.x - x, o.y - y) < r + o.r) return false; return true; };

  // houses and the town hall
  V.HOUSES.forEach((h, i) => { const { w, d } = V.HOUSE;
    S.rects.push([h.x - 6, h.base - d - 6, w + 12, d + 10]); block(S, h.x, h.base - d, w, d);
    const dx = h.x + w / 2; block(S, dx - 8, h.base - 8, 16, 8, 0);
    S.doors.push({ x: dx - 8, y: h.base - 8, w: 16, h: 8, to: 'house' + i, out: [dx, h.base + 12] });
    h.door = [dx, h.base]; S.rects.push([dx - 26, h.base, 52, 44]);
    S.lights.push({ x: dx + 22, y: h.base + 2, hgt: 2.3, kind: 'lamp' });
  });
  { const T = V.HALL; S.rects.push([T.x - 6, T.base - T.d - 6, T.w + 12, T.d + 10]); block(S, T.x, T.base - T.d, T.w, T.d); block(S, 640 - 12, T.base - 10, 24, 10, 0);
    S.doors.push({ x: 640 - 12, y: T.base - 10, w: 24, h: 10, to: 'hall', out: [640, T.base + 14] }); S.hallDoor = [640, T.base]; S.rects.push([640 - 30, T.base, 60, 44]);
    [-40, 40].forEach(dx => S.lights.push({ x: 640 + dx, y: T.base + 2, hgt: 2.6, kind: 'lamp' })); }

  // the square
  add({ kind: 'fountain', x: 640, y: 548, r: 30 }); block(S, 640 - 30, 530, 60, 36); S.fountain = [640, 548];
  [[-54, -24], [54, -24], [-54, 44], [54, 44]].forEach(([bx, by]) => { add({ kind: 'bench', x: 640 + bx, y: 552 + by, rot: 0 }); block(S, 640 + bx - 13, 546 + by, 26, 10); });
  [[-120, 0, 78], [-60, 1, 78], [0, 2, 0], [0, 3, 0]].forEach(([a, k, r], idx) => { let x = 640 + Math.cos(a * Math.PI / 180) * r, y = 540 + Math.sin(a * Math.PI / 180) * r * .95; if (!r) { x = idx === 2 ? 592 : 688; y = 772; }
    add({ kind: 'stall', x, y: y + 12, k }); block(S, x - 22, y - 4, 44, 20); S.rects.push([x - 24, y - 16, 48, 36]); });
  const lampAt = (x, y) => { add({ kind: 'lamppost', x, y }); block(S, x - 3, y - 3, 6, 6); S.lights.push({ x, y, hgt: 2.6, kind: 'lamp' }); };
  [-150, -30, 30, 150, 90].forEach(a => { const x = 640 + Math.cos(a * Math.PI / 180) * 106, y = 540 + Math.sin(a * Math.PI / 180) * 106; if (dP[(y | 0) * W + (x | 0)] > 14) lampAt(x, y); });
  paths.forEach((p, i) => { if (i === 1) return; for (let k = 10; k < p.length - 6; k += 16) { const [x, y] = p[k], [x2, y2] = p[k + 1], nx = -(y2 - y), ny = x2 - x, L = Math.hypot(nx, ny) || 1, side = (k / 16) % 2 ? 1 : -1, lx = x + nx / L * 17 * side, ly = y + ny / L * 17 * side;
    if (dP[(ly | 0) * W + (lx | 0)] > 13 && !V.blockAt(S, lx, ly) && Math.hypot(lx - 640, ly - 540) > 116) lampAt(lx, ly); } });

  // camel pen
  const PEN = [1120, 648, 112, 88]; S.pen = PEN; add({ kind: 'pen', x: PEN[0], y: PEN[1], w: PEN[2], h: PEN[3] });
  block(S, PEN[0] + 16, PEN[1] - 4, PEN[2] - 16, 6); block(S, PEN[0], PEN[1] + PEN[3] - 4, PEN[2] + 6, 6); block(S, PEN[0] - 4, PEN[1] + 8, 6, PEN[3]); block(S, PEN[0] + PEN[2] - 3, PEN[1] - 4, 6, PEN[3] + 6);
  S.rects.push([PEN[0] - 10, PEN[1] - 20, PEN[2] + 20, PEN[3] + 24]);
  add({ kind: 'trough', x: PEN[0] + 80, y: PEN[1] + 26 }); [[PEN[0] + 34, PEN[1] + 44, .4], [PEN[0] + 76, PEN[1] + 68, 2.6]].forEach(([x, y, rot], k) => { add({ kind: 'camel', x, y, rot, k }); block(S, x - 14, y - 8, 28, 14); });

  // a caravan resting by the south road: couched camels under saddlebags, one standing in its riding saddle
  [[770, 884, 2.9, 2], [828, 902, 3.5, 2], [890, 878, .25, 3]].forEach(([x, y, rot, k]) => { add({ kind: 'camel', x, y, rot, k }); block(S, x - 16, y - 9, 32, 16); S.rects.push([x - 28, y - 22, 56, 42]); });
  S.rects.push([730, 836, 210, 96]); add({ kind: 'bags', x: 800, y: 866 }); block(S, 790, 860, 20, 10);
  // the stable: Arabian horses under a palm-frond shade, with hay and a trough
  const ST = [1004, 232, 132, 36]; S.stable = ST; add({ kind: 'stable', x: ST[0], y: ST[1], w: ST[2], h: ST[3] }); block(S, ST[0], ST[1], ST[2], 10); block(S, ST[0], ST[1], 8, ST[3]); block(S, ST[0] + ST[2] - 8, ST[1], 8, ST[3]); block(S, ST[0], ST[1] + ST[3] - 3, ST[2], 6);
  S.rects.push([ST[0] - 40, ST[1] - 22, ST[2] + 100, 170]);
  [[1032, 292, -1.57, 0], [1070, 296, -1.45, 1], [1108, 290, -1.7, 2]].forEach(([x, y, rot, k]) => { add({ kind: 'horse', x, y, rot, k }); block(S, x - 8, y - 22, 16, 40); });
  add({ kind: 'trough', x: 1150, y: 300 }); block(S, 1138, 295, 24, 10); add({ kind: 'hay', x: 1150, y: 262 }); block(S, 1142, 256, 16, 12);
  // pasture by the oasis where the flock grazes, with a brushwood fold for the night
  S.flock = [272, 796, 200, 104]; S.rects.push([250, 784, 250, 176]);
  add({ kind: 'fold', x: 436, y: 872, r: 30 });

  // trees
  V.seed(4242);
  const palm = (x, y) => { if (!free(x, y, 13)) return; add({ kind: 'palm', x, y, r: 15, k: (hash(x | 0, y | 0, 3) * 1000) | 0 }); block(S, x - 4, y - 4, 8, 8); };
  const reed = (x, y) => add({ kind: 'reeds', x, y });
  for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2; reed(POND[0] + Math.cos(a) * POND[2] * 1.03, POND[1] + Math.sin(a) * POND[3] * 1.03); }
  for (let i = 0; i < 40; i++) { const a = rnd() * Math.PI * 2, r = 1.15 + rnd() * .5; palm(POND[0] + Math.cos(a) * POND[2] * r, POND[1] + Math.sin(a) * POND[3] * r); }
  for (let k = 0; k < falaj.length; k += 6) { const [x, y] = falaj[k]; palm(x + (rnd() - .5) * 20, y + 26 + rnd() * 16); if (rnd() < .6) palm(x + (rnd() - .5) * 30, y - 20 - rnd() * 12); }
  for (let i = 0; i < 240; i++) { const side = i % 4, t = rnd(); let x, y; if (side === 0) { x = 50 + rnd() * 60; y = t * H; } else if (side === 1) { x = W - 50 - rnd() * 60; y = t * H; } else if (side === 2) { x = t * W; y = 44 + rnd() * 50; } else { x = t * W; y = H - 30 - rnd() * 50; } palm(x, y); }
  for (let i = 0; i < 60; i++) { const x = 120 + rnd() * (W - 240), y = 120 + rnd() * (H - 200); if (Math.hypot(x - 640, y - 560) > 200 && rnd() < .55) palm(x, y); }
  [[512, 706], [772, 708], [1160, 430], [252, 330], [600, 860], [1010, 860], [1214, 400]].forEach(([x, y], k) => { add({ kind: 'ghaf', x, y, r: 34, k }); block(S, x - 6, y - 6, 12, 10); });
  for (let i = 0; i < 160; i++) { const x = 60 + rnd() * (W - 120), y = 60 + rnd() * (H - 100); if (!free(x, y, 9)) continue; const rock = rnd() < .25; add({ kind: rock ? 'rock' : 'shrub', x, y, r: 9, k: i }); }

  // doorstep life
  const dec = (kind, x, y) => { add({ kind, x, y }); block(S, x - 5, y - 5, 10, 8); };
  V.HOUSES.forEach((h, i) => { dec('jar', h.x + 24, h.base + 9); if (i === 5) { dec('sack', h.x + 86, h.base + 9); dec('sack', h.x + 98, h.base + 11); } if (i === 2) { dec('crate', h.x + 86, h.base + 9); dec('crate', h.x + 99, h.base + 10); } if (i === 1) dec('jar', h.x + 90, h.base + 9); });
  return S;
};

/* ---------------- interiors ---------------- */
// rooms: back wall at the top, low front wall with a doorway; furniture as data
function room(id, w, h, o) {
  const S = { id, outdoor: false, w, h, items: [], lights: [], doors: [], windows: o.windows || [], niches: o.niches || [], hangings: o.hangings || [], floor: o.floor, ...grid(w, h) };
  const WB = 30, side = 10, bot = 10, gap = o.gap || 28;
  block(S, 0, 0, w, WB); block(S, 0, 0, side, h); block(S, w - side, 0, side, h); block(S, 0, h - bot, (w - gap) / 2, bot); block(S, (w + gap) / 2, h - bot, (w - gap) / 2, bot);
  S.doors.push({ x: (w - gap) / 2, y: h - 6, w: gap, h: 6, to: 'out' });
  Object.assign(S, { spawn: [w / 2, h - 20], WB, gap });
  return S;
}
// a piece of furniture: kind, rectangle (x, y = top-left, w, d in layout units), blocks walking unless block:false
const put = (S, kind, x, y, w, d, o = {}) => { const it = { kind, x, y, w, d, ...o }; S.items.push(it); if (o.block !== false) block(S, x + 1, y + 1, w - 2, d - 2); return it; };

V.buildInterior = i => {
  const k = V.AGENTS[i].id;
  const cfg = { obaid: { floor: 'plaster', windows: [60, 180], niches: [104, 128] }, rashid: { floor: 'wood', windows: [190], niches: [150] }, saeed: { floor: 'tile', windows: [44, 190] },
    hamad: { floor: 'plaster', windows: [120], niches: [44, 176], hangings: [80, 150] }, khalid: { floor: 'tile', windows: [44, 190], hangings: [104, 124] }, majid: { floor: 'wood', windows: [120], niches: [36, 196] } }[k];
  const S = room('house' + i, 240, 192, cfg); S.owner = i;
  const L = (x, y, hgt = 2.2) => S.lights.push({ x, y, hgt, kind: 'lamp' });
  put(S, 'rug', 70, 100, 100, 60, { block: false, k: i });
  if (k === 'obaid') {
    put(S, 'cushions', 64, 32, 112, 22, { k: 0 }); put(S, 'cushionsV', 12, 64, 22, 80, { k: 0 });
    put(S, 'hearth', 176, 104, 36, 24); put(S, 'dallah', 186, 98, 12, 12, { block: false, on: 'hearth' }); put(S, 'falcon', 194, 40, 16, 16); put(S, 'chest', 146, 34, 26, 18);
    put(S, 'mabkhara', 30, 158, 12, 12); put(S, 'tray', 104, 120, 30, 20, { block: false }); put(S, 'plant', 206, 154, 18, 18); put(S, 'lantern', 120, 80, 10, 10, { block: false, hang: true });
    S.work = { x: 120, y: 64, dir: 0, sit: true }; L(120, 80); L(194, 116, 1.2);
  } else if (k === 'rashid') {
    [14, 50, 86, 122].forEach((x, n) => put(S, 'shelf', x, 30, 34, 14, { k: n }));
    put(S, 'desk', 100, 128, 40, 22, { k: 1 }); put(S, 'astrolabe', 196, 40, 18, 16); put(S, 'crate', 204, 150, 18, 18); put(S, 'plant', 14, 152, 18, 18); put(S, 'bed', 196, 74, 30, 46);
    S.work = { x: 120, y: 120, dir: 0, sit: false }; L(120, 132); L(196, 60);
  } else if (k === 'saeed') {
    put(S, 'workbench', 64, 32, 52, 22); put(S, 'workbench', 124, 32, 52, 22, { k: 1 }); put(S, 'dhow', 188, 120, 28, 18); put(S, 'crate', 16, 116, 18, 18); put(S, 'crate', 16, 136, 18, 18);
    put(S, 'chest', 196, 40, 26, 18); put(S, 'desk', 36, 150, 40, 22); put(S, 'jar', 212, 152, 14, 14);
    S.work = { x: 118, y: 66, dir: 1, sit: false }; L(118, 60); L(56, 150);
  } else if (k === 'hamad') {
    put(S, 'cushions', 74, 32, 112, 22, { k: 3 }); put(S, 'cushionsV', 206, 64, 22, 80, { k: 3 }); put(S, 'oud', 36, 110, 28, 18); put(S, 'desk', 118, 138, 40, 22);
    put(S, 'mabkhara', 196, 154, 12, 12); put(S, 'dallah', 20, 152, 12, 12); put(S, 'plant', 14, 40, 18, 18); put(S, 'lantern', 60, 80, 10, 10, { block: false, hang: true });
    S.work = { x: 138, y: 132, dir: 0, sit: false }; L(138, 144); L(60, 86);
  } else if (k === 'khalid') {
    put(S, 'loom', 84, 34, 52, 26); put(S, 'fabrics', 146, 32, 32, 18); put(S, 'dyes', 18, 128, 40, 16); put(S, 'yarn', 186, 118, 24, 16); put(S, 'yarn', 196, 150, 24, 16, { k: 1 });
    put(S, 'cushionsV', 12, 60, 22, 60, { k: 4 }); put(S, 'plant', 206, 44, 18, 18);
    S.work = { x: 110, y: 72, dir: 1, sit: true }; L(110, 70); L(196, 132);
  } else {
    put(S, 'scales', 104, 110, 22, 18); put(S, 'abacus', 136, 112, 24, 16); put(S, 'pearls', 66, 112, 24, 18); put(S, 'sack', 18, 40, 14, 14); put(S, 'sack', 34, 44, 14, 14); put(S, 'sack', 22, 58, 14, 14);
    put(S, 'chest', 186, 36, 26, 18); put(S, 'jar', 160, 36, 14, 14); put(S, 'crate', 204, 140, 18, 18); put(S, 'bed', 14, 110, 30, 46);
    S.work = { x: 120, y: 98, dir: 0, sit: false }; L(118, 104); L(196, 60);
  }
  return S;
};

V.buildHall = () => {
  const S = room('hall', 320, 240, { floor: 'plaster', windows: [52, 268], niches: [110, 196], hangings: [144, 162], gap: 36 });
  put(S, 'rug', 84, 104, 152, 92, { block: false, k: 7 });
  put(S, 'cushions', 64, 32, 96, 22, { k: 3 }); put(S, 'cushions', 160, 32, 96, 22, { k: 4 });
  [[12, 70], [12, 140], [286, 70], [286, 140]].forEach(([x, y], n) => put(S, 'cushionsV', x, y, 22, 66, { k: n }));
  put(S, 'hearth', 28, 196, 36, 24); put(S, 'dallah', 38, 190, 12, 12, { block: false, on: 'hearth' }); put(S, 'mabkhara', 272, 202, 12, 12); put(S, 'plant', 254, 200, 18, 18); put(S, 'plant', 66, 204, 18, 18);
  put(S, 'tray', 120, 140, 30, 20, { block: false }); put(S, 'tray', 170, 140, 30, 20, { block: false });
  [[84, 84], [236, 84], [160, 92]].forEach(([x, y]) => put(S, 'lantern', x, y, 10, 10, { block: false, hang: true }));
  [[84, 100], [236, 100], [84, 186], [236, 186], [46, 206]].forEach(([x, y]) => S.lights.push({ x, y, hgt: 2.2, kind: 'lamp' }));
  // three along the back, two on the left, one on the right; the visitor sits facing them
  S.seats = [[160, 62, 0], [112, 62, 0], [208, 62, 0], [24, 112, 3], [296, 112, 2], [24, 176, 3]];
  S.visitorSeat = [160, 200, 1]; S.focus = [160, 124];
  return S;
};
})();
