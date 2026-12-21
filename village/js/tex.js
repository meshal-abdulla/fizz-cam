// Procedural physically based textures. Each one is made from a prompt that begins with the style
// guide word for word; the guide's rules (warm palette, weathered materials, no text) shape every recipe.
'use strict';
(() => {
const V = window.V, T = THREE;
V.artLog = [];
V.prompt = subject => { const p = window.STYLE_GUIDE + ' Subject: ' + subject; V.artLog.push(p); return p; };
const { noise, fbm, hash } = V;
const cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
const hx = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
V.hx = hx;
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// paint a texture pixel by pixel: fn(x, y) -> [r, g, b, a?, height?]
function paint(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data, hgt = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = fn(i, j), k = j * w + i, o = k * 4; d[o] = cl(v[0]); d[o + 1] = cl(v[1]); d[o + 2] = cl(v[2]); d[o + 3] = v[3] == null ? 255 : cl(v[3]); hgt[k] = v[4] || 0; }
  x.putImageData(img, 0, 0); return { canvas: c, hgt, w, h };
}
// tangent-space normal map from a height field (wraps at the edges)
function normalFrom(p, strength = 2) {
  const { w, h, hgt } = p, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
  const H = (i, j) => hgt[((j + h) % h) * w + ((i + w) % w)];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const dx = (H(i + 1, j) - H(i - 1, j)) * strength, dy = (H(i, j + 1) - H(i, j - 1)) * strength, L = Math.hypot(dx, dy, 1), o = (j * w + i) * 4;
    d[o] = (-dx / L * .5 + .5) * 255; d[o + 1] = (dy / L * .5 + .5) * 255; d[o + 2] = (1 / L * .5 + .5) * 255; d[o + 3] = 255; }
  x.putImageData(img, 0, 0); return c;
}
const aniso = () => V.renderer ? V.renderer.capabilities.getMaxAnisotropy() : 4;
function tex(canvas, srgb = true, repeat = true) { const t = new T.CanvasTexture(canvas); if (srgb) t.encoding = T.sRGBEncoding; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = aniso(); t.needsUpdate = true; return t; }
V.tex = tex;
// a full material set from one painted field
function set(subject, w, h, fn, o = {}) { V.prompt(subject); const p = paint(w, h, fn); const r = { map: tex(p.canvas, true, o.repeat !== false) }; if (o.normal !== false) r.normalMap = tex(normalFrom(p, o.strength || 2), false, o.repeat !== false); r.canvas = p.canvas; return r; }
V.texSet = set;

const W = V.TEX = {};
V.makeTextures = () => {
  // coral stone and lime mortar: irregular courses, plaster patches, weathering
  W.stone = set('coral-stone wall of irregular hand-laid blocks in lime mortar, patched with sun-bleached plaster', 512, 512, (x, y) => {
    const row = Math.floor(y / 32), off = hash(row, 3) * 64, bx = Math.floor((x + off) / (40 + hash(row, 4) * 30)), by = (y % 32), bxx = ((x + off) % (40 + hash(row, 4) * 30));
    const m = by < 3 || bxx < 3; const st = hash(bx, row, 7);
    const base = lerp3([238, 222, 196], [214, 186, 150], st * .8 + fbm(x / 40, y / 40, 2) * .4);
    const pl = fbm(x / 70, y / 70, 9) > .58; const pits = noise(x / 3, y / 3, 5) > .82 ? -14 : 0;
    let c = m ? [196, 176, 148] : pl ? lerp3([240, 230, 210], [226, 212, 188], noise(x / 9, y / 9, 3)) : base; c = c.map(v => v + (noise(x / 2, y / 2, 1) - .5) * 18 + pits);
    const hgt = m ? -.6 : pl ? .1 + noise(x / 10, y / 10) * .1 : .3 + noise(x / 6, y / 6, 2) * .5 + (noise(x / 2, y / 2, 4) - .5) * .25;
    return [...c, 255, hgt]; }, { strength: 2.4 });
  W.plaster = set('smooth gypsum lime plaster, faintly mottled', 256, 256, (x, y) => { const n = fbm(x / 30, y / 30, 4), f = noise(x / 2, y / 2, 8); const c = lerp3([244, 232, 210], [226, 208, 178], n); return [...c.map(v => v + (f - .5) * 10), 255, n * .4 + f * .08]; }, { strength: 1.2 });
  W.plinth = set('sand-stained base of a plastered wall', 256, 256, (x, y) => { const n = fbm(x / 20, y / 20, 6); return [...lerp3([206, 176, 136], [180, 146, 106], n), 255, n * .5]; });
  W.wood = set('sun-bleached hardwood with open grain', 256, 256, (x, y) => { const g = Math.sin(x * .35 + fbm(x / 30, y / 6, 2) * 8) * .5 + .5, n = noise(x / 3, y / 40, 3); return [...lerp3([170, 122, 80], [120, 80, 50], g * .6 + n * .4), 255, g * .4]; });
  W.darkwood = set('dark oiled mangrove-wood beams', 256, 256, (x, y) => { const g = Math.sin(x * .5 + fbm(x / 20, y / 5, 4) * 6) * .5 + .5; return [...lerp3([110, 74, 48], [72, 46, 30], g), 255, g * .5]; });
  W.lattice = set('mashrabiya lattice of turned wooden spindles', 256, 256, (x, y) => { const u = x % 32, v = y % 32, d1 = Math.abs(((u + v) % 32) - 16), d2 = Math.abs(((u - v + 64) % 32) - 16), bar = Math.min(Math.abs(u - 16), Math.abs(v - 16));
    const on = d1 > 13 || d2 > 13 || bar < 2.4 || x < 10 || y < 10 || x > 245 || y > 245; const g = noise(x / 3, y / 3); return [...lerp3([150, 102, 62], [110, 72, 42], g), on ? 255 : 0, on ? 1 : 0]; }, { strength: 3, repeat: false });
  W.areesh = set('woven palm-frond areesh matting', 256, 256, (x, y) => { const s = Math.sin(x * .8) * .5 + .5, b = Math.floor(y / 10) % 2; const t = b ? s : 1 - s; return [...lerp3([214, 176, 104], [158, 118, 64], t * .7 + noise(x / 4, y / 4) * .3), 255, t]; }, { strength: 3 });
  W.bark = set('date palm trunk with stacked diamond leaf-base scars', 128, 256, (x, y) => { const r = Math.floor(y / 16), ox = (r % 2) * 16, u = ((x + ox) % 32) - 16, v = (y % 16) - 8, d = Math.abs(u) / 16 + Math.abs(v) / 8;
    const ridge = d > .85 ? 1 - (d - .85) * 4 : 0, n = noise(x / 3, y / 2, 2); return [...lerp3([152, 110, 70], [96, 66, 42], d * .7 + n * .3).map(c => c + ridge * 30), 255, (1 - d) * .8 + n * .2]; }, { strength: 3 });
  W.ghafbark = set('gnarled grey-brown ghaf bark', 128, 128, (x, y) => { const n = fbm(x / 8, y / 30, 3), f = Math.abs(Math.sin(x * .4 + n * 6)); return [...lerp3([138, 116, 92], [92, 74, 58], f), 255, f]; }, { strength: 3 });
  W.sand = set('fine burlap weave', 128, 128, (x, y) => { const w = (Math.sin(x * 1.6) * Math.sin(y * 1.6)) * .5 + .5; return [...lerp3([196, 166, 118], [160, 128, 84], w * .6 + noise(x / 3, y / 3) * .4), 255, w]; });
  W.brass = set('polished brass with faint hammer marks', 128, 128, (x, y) => { const n = noise(x / 6, y / 6, 2); return [...lerp3([232, 184, 96], [190, 138, 60], n), 255, n * .3]; }, { strength: 1 });
  W.terracotta = set('hand-thrown terracotta clay', 128, 128, (x, y) => { const n = fbm(x / 16, y / 16, 3), r = Math.sin(y * .6) * .5 + .5; return [...lerp3([206, 120, 78], [168, 88, 56], n * .7 + r * .2), 255, r * .2 + n * .2]; });
  W.camel = set('short tawny camel hair', 128, 128, (x, y) => { const n = fbm(x / 10, y / 4, 3); return [...lerp3([214, 170, 118], [176, 130, 84], n), 255, noise(x, y * .3) * .5]; }, { strength: 1.5 });
  W.wool = set('thick curly sheep fleece', 128, 128, (x, y) => { const n = noise(x / 3, y / 3, 61), c = Math.abs(Math.sin(x * .7 + noise(x / 6, y / 6, 62) * 6) * Math.sin(y * .7 + noise(x / 5, y / 7, 63) * 6)); const v = 200 + c * 40 + n * 15; return [v, v * .96, v * .9, 255, c * .8 + n * .3]; }, { strength: 3 });
  W.water = (() => { V.prompt('clear oasis water surface with small wind ripples, as a normal map'); const p = paint(256, 256, (x, y) => { const h = fbm(x / 24, y / 24, 11, 4) * .7 + noise(x / 6, y / 6, 3) * .3; return [0, 0, 0, 255, h]; }); const t = tex(normalFrom(p, 6), false); return { normalMap: t }; })();
  // Al Sadu weaving: bands of diamonds, teeth and stripes in red, black, cream and saffron
  W.sadu = [0, 1, 2, 3, 4, 5, 6, 7].map(k => set('hand-woven Al Sadu wool with bands of diamonds, teeth and stripes in red, deep plum, cream and saffron', 256, 256, (x, y) => {
    const Y = (y + k * 37) % 64, X = x + k * 13, weave = ((x >> 1) + (y >> 1)) & 1, f = noise(x / 2, y / 2, k) * 16 - 8;
    const R = [176, 46, 50], D = [58, 30, 40], C = [236, 222, 196], G = [214, 154, 58], T2 = [150, 70, 48];
    let c; if (Y < 6 || Y > 59) c = D; else if (Y < 10) c = ((X >> 2) & 1) ? C : D; else if (Y < 30) { const cx = (X % 28) - 14, cy = Y - 20, d = Math.abs(cx) + Math.abs(cy) * 1.4; c = d < 4 ? C : d < 8 ? G : d < 11 ? D : R; }
    else if (Y < 34) c = ((X >> 2) & 1) ? C : D; else if (Y < 50) c = (X % 16) < (Y - 34) ? D : R; else c = (X % 8 < 4) ? R : T2;
    return [...c.map(v => v + f + weave * 6), 255, weave * .5 + noise(x / 2, y, 2) * .2]; }, { strength: 2 }));
  W.check = set('red and white checked cotton shemagh cloth', 256, 256, (x, y) => { const u = x % 32, v = y % 32, a = u < 12, b = v < 12; const r = a && b ? [178, 36, 44] : a || b ? (((x + y) & 3) < 2 ? [178, 36, 44] : [236, 228, 216]) : [240, 234, 224]; return [...r.map(c => c + (noise(x / 2, y / 2) - .5) * 10), 255, ((x + y) & 1) * .3]; }, { strength: 1 });
  W.cloth = set('fine woven cotton with soft vertical folds', 256, 256, (x, y) => { const f = Math.sin(x * .09 + fbm(x / 60, y / 90, 5) * 5) * .5 + .5, wv = ((x + y) & 1) * .04; const v = 236 + f * 16; return [v, v, v, 255, f * .8 + wv]; }, { strength: 3 });
  W.stripes = ['#c43a3e', '#2e8f86', '#e3a83a', '#cf6a3d'].map(cx => { const c = hx(cx); return set('striped canvas awning cloth', 128, 128, (x, y) => { const on = Math.floor(x / 16) % 2; const n = noise(x / 3, y / 3) * 10; return [...(on ? c : [238, 226, 204]).map(v => v + n), 255, n * .02]; }, { strength: .5 }); });
  W.door = { teal: '#2f8a83', wood: '#9a6238', blue: '#3a6ea8', terra: '#c0623a', red: '#a63436' };
  Object.keys(W.door).forEach(k => { const col = hx(W.door[k]); W['door_' + k] = set('a carved Emirati double door with raised panels and brass studs', 256, 512, (x, y) => {
    const u = x % 128, v = y; const inPanel = (u > 18 && u < 110) && ((v > 30 && v < 220) || (v > 260 && v < 480)); const edge = inPanel && (u < 26 || u > 102 || (v > 30 && v < 38) || (v > 212 && v < 220) || (v > 260 && v < 268) || (v > 472 && v < 480));
    const stud = ((u % 24) - 12) ** 2 + ((v % 40) - 20) ** 2 < 14 && !inPanel; const mid = x > 124 && x < 132; const g = Math.sin(y * .2 + noise(x / 10, y / 40) * 4) * .5 + .5;
    let c = lerp3(col, col.map(v2 => v2 * .7), g * .5 + (inPanel ? .25 : 0)); if (edge) c = c.map(v2 => v2 * .75); if (stud) c = [226, 180, 92]; if (mid) c = [60, 38, 26];
    return [...c.map(v2 => v2 + (noise(x / 2, y / 2) - .5) * 12), 255, stud ? 1 : edge ? .1 : inPanel ? .45 : .6]; }, { strength: 3, repeat: false }); });
  W.trim = set('a black wool bisht cloak with a hand-stitched gold zari border', 256, 64, (x, y) => { const edge = x < 18 || x > 238, g = edge && (y % 6 < 4); return edge ? [g ? 230 : 190, g ? 176 : 140, 70, 255, g ? 1 : .5] : [255, 255, 255, 255, (x & 1) * .1]; }, { strength: 1, repeat: false });
  W.books = set('a shelf of leather-bound books and rolled manuscripts, plain spines', 256, 64, (x, y) => { const b = Math.floor(x / 9); const c = [[146, 40, 44], [40, 110, 104], [196, 144, 60], [120, 70, 44], [92, 110, 52], [70, 52, 70]][Math.floor(hash(b, 2) * 6)]; const top = 64 - (40 + hash(b, 5) * 22); const on = y > top && (x % 9) > 0; return on ? [...c.map(v => v * (.8 + ((x % 9) / 9) * .3)), 255, .6] : [40, 26, 22, 255, 0]; }, { repeat: false });
  // alpha cards for foliage
  const card = (subject, w, h, fn) => { V.prompt(subject); const p = paint(w, h, fn); const t = tex(p.canvas, true, false); return t; };
  W.frond = card('a single date palm frond: a pale midrib with dense, tapering leaflets swept toward the tip', 512, 128, (x, y) => {
    const u = x / 512, cy = 64, dy = y - cy, half = Math.sin(Math.PI * Math.min(1, u * 1.05)) ** .6 * 60 * (1 - u * .35);
    const rib = Math.abs(dy) < 2.2 * (1 - u * .7); if (rib) return [210, 196, 120, 255];
    if (Math.abs(dy) > half) return [0, 0, 0, 0];
    const t = Math.abs(dy) / half, lf = (x + Math.abs(dy) * 1.4) % 9; if (lf > 5.2 && t > .12) return [0, 0, 0, 0];
    const g = lerp3([132, 150, 58], [82, 104, 36], t * .6 + noise(x / 20, y / 5) * .4); return [...g.map(v => v + (dy < 0 ? 16 : -10)), 255]; });
  W.deadfrond = card('a dry brown palm frond', 512, 128, (x, y) => { const u = x / 512, dy = Math.abs(y - 64), half = Math.sin(Math.PI * Math.min(1, u * 1.05)) ** .6 * 50; if (dy < 2) return [150, 112, 70, 255]; if (dy > half || (x + dy * 1.4) % 9 > 4.6) return [0, 0, 0, 0]; return [...lerp3([168, 124, 74], [120, 84, 50], noise(x / 10, y / 4)), 255]; });
  // foliage drawn as real shapes so cards read as leaves, not noise
  const drawn = (subject, w, h, fn) => { V.prompt(subject); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); fn(x, w, h); return tex(c, true, false); };
  W.leaves = drawn('a spray of feathery ghaf twigs with tiny paired leaflets', 256, 256, (x) => { x.save(); x.beginPath(); x.arc(128, 128, 124, 0, 7); x.clip();
    const gr = ['#6c7b33', '#84913e', '#5a6828', '#97a04a', '#4c5a22', '#7a8a3a'];
    for (let k = 0; k < 26; k++) { const a = hash(k, 1) * 6.283, r0 = hash(k, 3) * 46, len = 50 + hash(k, 2) * 64, sx = 128 + Math.cos(a) * r0, sy = 128 + Math.sin(a) * r0, bend = (hash(k, 4) - .5) * .8;
      let px = sx, py = sy, ang = a; x.strokeStyle = '#5c4a2c'; x.lineWidth = 1.3;
      for (let t = 0; t < 1; t += .06) { const nx = px + Math.cos(ang) * len * .06, ny = py + Math.sin(ang) * len * .06; x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke();
        for (const sd of [-1, 1]) { const la = ang + sd * (1.05 + hash(k, t * 99 | 0) * .3), ll = 6.5 * (1 - t * .45); x.fillStyle = gr[(k * 3 + (t * 40 | 0) + (sd > 0 ? 1 : 0)) % gr.length]; x.beginPath(); x.ellipse(nx + Math.cos(la) * ll * .6, ny + Math.sin(la) * ll * .6, ll * .62, 1.7, la, 0, 6.283); x.fill(); }
        px = nx; py = ny; ang += bend * .06; } }
    x.restore(); });
  W.grass = card('a tuft of oasis grass blades', 128, 128, (x, y) => { for (let k = 0; k < 14; k++) { const bx = 10 + hash(k, 1) * 108, lean = (hash(k, 2) - .5) * 60, t = 1 - y / 128, cx = bx + lean * t * t, wdt = 3.5 * (1 - t * .9); if (Math.abs(x - cx) < wdt && t < .55 + hash(k, 3) * .45) return [...lerp3([90, 110, 40], [170, 170, 80], t + hash(k, 4) * .3), 255]; } return [0, 0, 0, 0]; });
  W.drygrass = card('a tuft of dry desert grass', 128, 128, (x, y) => { for (let k = 0; k < 12; k++) { const bx = 20 + hash(k, 5) * 88, lean = (hash(k, 6) - .5) * 80, t = 1 - y / 128, cx = bx + lean * t, wdt = 2.6 * (1 - t * .8); if (Math.abs(x - cx) < wdt && t < .4 + hash(k, 7) * .5) return [...lerp3([170, 140, 90], [220, 196, 140], t), 255]; } return [0, 0, 0, 0]; });
  W.bloom = drawn('a spray of magenta bougainvillea bracts among small green leaves', 128, 128, (x) => { x.save(); x.beginPath(); x.arc(64, 64, 62, 0, 7); x.clip();
    for (let k = 0; k < 16; k++) { const lx = 10 + hash(k, 41) * 108, ly = 10 + hash(k, 42) * 108, la = hash(k, 43) * 6.28; x.fillStyle = ['#56702a', '#6a8434', '#465c22'][k % 3]; x.beginPath(); x.ellipse(lx, ly, 9, 4.5, la, 0, 6.283); x.fill(); }
    for (let k = 0; k < 34; k++) { const bx = 12 + hash(k, 51) * 104, by = 12 + hash(k, 52) * 104; if (Math.hypot(bx - 64, by - 64) > 56) continue; const rot = hash(k, 53) * 6.28;
      for (let p = 0; p < 3; p++) { const a = rot + p * 2.094; x.fillStyle = ['#d93a8a', '#e85aa2', '#c22a78', '#f07ab6'][(k + p) % 4]; x.beginPath(); x.ellipse(bx + Math.cos(a) * 3.6, by + Math.sin(a) * 3.6, 4.6, 3.2, a, 0, 6.283); x.fill(); }
      x.fillStyle = '#f4e8c0'; x.beginPath(); x.arc(bx, by, .9, 0, 6.283); x.fill(); }
    x.restore(); });
  W.glow = (() => { V.prompt('a soft round glow of warm lantern light'); const p = paint(64, 64, (x, y) => { const r = Math.hypot(x - 32, y - 32) / 32; const a = Math.max(0, 1 - r) ** 2.2; return [255, 200, 130, a * 255]; }); return tex(p.canvas, true, false); })();
  W.shaft = (() => { V.prompt('a beam of sunlight through a lattice window, fading to nothing'); const p = paint(64, 256, (x, y) => { const t = y / 256, e = Math.min(x, 63 - x) / 32; const a = Math.max(0, (1 - t) ** 1.2 * Math.min(1, e * 3)) * (.6 + .4 * (Math.floor(x / 6) % 2)); return [255, 214, 150, a * 255]; }); return tex(p.canvas, true, false); })();
  W.floor = {
    wood: set('worn wide-plank wooden floor', 512, 512, (x, y) => { const row = Math.floor(y / 48), off = hash(row, 1) * 300, seam = y % 48 < 2 || (x + off) % 300 < 2, g = Math.sin(x * .12 + fbm(x / 40, y / 8, row) * 6) * .5 + .5; return [...(seam ? [70, 44, 30] : lerp3([176, 124, 80], [130, 86, 54], g * .6 + hash(row, Math.floor((x + off) / 300)) * .4)), 255, seam ? 0 : .5 + g * .2]; }),
    tile: set('square terracotta floor tiles with lime grout', 512, 512, (x, y) => { const u = x % 64, v = y % 64, grout = u < 3 || v < 3; const t = hash(Math.floor(x / 64), Math.floor(y / 64), 2), n = fbm(x / 20, y / 20, 3); return [...(grout ? [200, 178, 150] : lerp3([200, 112, 72], [160, 82, 52], t * .5 + n * .5)), 255, grout ? 0 : .6 + n * .2]; }, { strength: 3 }),
    plaster: set('smooth pale gypsum floor', 512, 512, (x, y) => { const n = fbm(x / 60, y / 60, 8); return [...lerp3([236, 220, 192], [214, 194, 160], n), 255, n * .2]; }, { strength: 1 }),
  };
};
})();
