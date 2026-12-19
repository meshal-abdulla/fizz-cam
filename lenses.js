// Face lenses and 2D overlays.
// A face `f` has: c (between the eyes, px), a (head angle), w (face width px),
// L = feature positions in the face's own frame (x right, y down, px, origin at c),
// mo = mouth openness (0..~0.4), P = all landmarks in screen px.

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

// ---- emoji sprites -------------------------------------------------------
const cache = new Map();
export function emo(ch) {
  let c = cache.get(ch);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.font = '100px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(ch, 64, 70);
  cache.set(ch, c);
  return c;
}
export function E(ctx, ch, x, y, s, r = 0, a = 1) {
  const c = emo(ch);
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.translate(x, y);
  if (r) ctx.rotate(r);
  ctx.drawImage(c, -s / 2, -s / 2, s, s);
  ctx.restore();
}

// ---- particles (screen space) ------------------------------------------
export class Parts {
  constructor() { this.a = []; }
  add(p) { if (this.a.length < 400) this.a.push(Object.assign({ vx: 0, vy: 0, ax: 0, ay: 0, r: 0, vr: 0, age: 0 }, p)); }
  clear() { this.a.length = 0; }
  step(ctx, dt) {
    this.a = this.a.filter((p) => {
      p.age += dt;
      if (p.age >= p.life) return false;
      p.vx += p.ax * dt; p.vy += p.ay * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      p.draw(ctx, p, p.age / p.life);
      return true;
    });
  }
}
const emoP = (ch) => (ctx, p, k) => E(ctx, ch, p.x, p.y, p.s * (p.grow ? 0.4 + k * 0.9 : 1), p.r, p.fade ? 1 - k : Math.min(1, (1 - k) * 4));

// ---- drawing helpers -----------------------------------------------------
function ell(ctx, x, y, rx, ry, fill, rot = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, TAU); ctx.fillStyle = fill; ctx.fill();
}
function face(ctx, f, fn) {
  ctx.save(); ctx.translate(f.c.x, f.c.y); ctx.rotate(f.a); fn(f.w, f.L); ctx.restore();
}
// local face coords -> screen px
function S(f, x, y) {
  const c = Math.cos(f.a), s = Math.sin(f.a);
  return { x: f.c.x + x * c - y * s, y: f.c.y + x * s + y * c };
}
function rg(ctx, x, y, r, c0, c1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c0); g.addColorStop(1, c1); return g;
}
function glasses(ctx, w, L, o) {
  const [l, r] = [L.e1, L.e2];
  ctx.lineWidth = w * (o.lw || 0.035); ctx.strokeStyle = o.frame;
  for (const e of [l, r]) {
    ctx.beginPath();
    if (o.round) ctx.arc(e.x, e.y, w * 0.16, 0, TAU);
    else ctx.roundRect(e.x - w * 0.17, e.y - w * 0.11, w * 0.34, w * 0.24, w * 0.07);
    if (o.fill) { ctx.fillStyle = o.fill; ctx.fill(); }
    ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(l.x + w * 0.16, l.y - w * 0.02); ctx.quadraticCurveTo(0, l.y - w * 0.07, r.x - w * 0.16, r.y - w * 0.02); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(l.x - w * 0.17, l.y - w * 0.03); ctx.lineTo(-w * 0.5, l.y - w * 0.05);
  ctx.moveTo(r.x + w * 0.17, r.y - w * 0.03); ctx.lineTo(w * 0.5, r.y - w * 0.05); ctx.stroke();
}
function cone(ctx, w, cols, y0 = -0.62, h = 0.75, tilt = 0.18) {
  ctx.save(); ctx.translate(0, y0 * w); ctx.rotate(tilt);
  ctx.beginPath(); ctx.moveTo(-w * 0.26, 0); ctx.lineTo(0, -h * w); ctx.lineTo(w * 0.26, 0); ctx.closePath();
  ctx.fillStyle = cols[0]; ctx.fill(); ctx.save(); ctx.clip();
  for (let i = 0; i < 6; i++) { ctx.fillStyle = cols[1 + (i % (cols.length - 1))]; ctx.fillRect(-w, -h * w + i * w * 0.15, w * 2, w * 0.06); }
  ctx.restore(); ctx.restore();
}
function ears(ctx, w, x, y, rx, ry, rot, outer, inner) {
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * x * w, y * w); ctx.rotate(s * rot);
    ell(ctx, 0, 0, rx * w, ry * w, outer); ell(ctx, 0, ry * w * 0.12, rx * w * 0.55, ry * w * 0.65, inner);
    ctx.restore();
  }
}
function mouthOpen(f, th = 0.13) { return f.mo > th; }
function spawnAround(k, f, ch, n = 1, o = {}) {
  for (let i = 0; i < n; i++) {
    const p = S(f, rnd(-0.6, 0.6) * f.w, rnd(-0.9, 0.2) * f.w);
    k.parts.add({ x: p.x, y: p.y, vx: rnd(-20, 20), vy: rnd(-90, -40), s: f.w * rnd(0.1, 0.2), life: rnd(1, 2), vr: rnd(-1, 1), draw: emoP(ch), ...o });
  }
}

// ---- lenses --------------------------------------------------------------
export const LENSES = [
  { id: 'none', name: 'No lens', icon: '⭕' },
  { id: 'puppy', name: 'Puppy', icon: '🐶', draw(ctx, f, k) {
    face(ctx, f, (w, L) => {
      for (const s of [-1, 1]) {
        ctx.save(); ctx.translate(s * w * 0.5, -w * 0.5); ctx.rotate(s * (0.45 + Math.sin(k.t * 3) * 0.06));
        ell(ctx, 0, w * 0.12, w * 0.17, w * 0.34, '#8a5a35'); ell(ctx, 0, w * 0.16, w * 0.1, w * 0.24, '#c98e5e'); ctx.restore();
      }
      if (mouthOpen(f)) {
        const m = L.mouth, len = w * (0.15 + f.mo * 0.9);
        ctx.beginPath(); ctx.moveTo(m.x - w * 0.09, m.y); ctx.lineTo(m.x - w * 0.09, m.y + len); ctx.arc(m.x, m.y + len, w * 0.09, Math.PI, 0, true); ctx.lineTo(m.x + w * 0.09, m.y); ctx.fillStyle = '#ff6f91'; ctx.fill();
        ctx.strokeStyle = '#e0466e'; ctx.lineWidth = w * 0.012; ctx.beginPath(); ctx.moveTo(m.x, m.y + w * 0.02); ctx.lineTo(m.x, m.y + len * 0.8); ctx.stroke();
      }
      const n = L.nose; ell(ctx, n.x, n.y - w * 0.02, w * 0.12, w * 0.08, '#2b1b14'); ell(ctx, n.x - w * 0.04, n.y - w * 0.05, w * 0.035, w * 0.02, 'rgba(255,255,255,.6)');
    });
  } },
  { id: 'kitty', name: 'Kitty', icon: '🐱', draw(ctx, f) {
    face(ctx, f, (w, L) => {
      for (const s of [-1, 1]) {
        ctx.save(); ctx.translate(s * w * 0.36, -w * 0.62); ctx.rotate(s * 0.3);
        ctx.beginPath(); ctx.moveTo(-w * 0.17, w * 0.1); ctx.lineTo(0, -w * 0.25); ctx.lineTo(w * 0.17, w * 0.1); ctx.closePath(); ctx.fillStyle = '#3a3a3a'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(-w * 0.09, w * 0.06); ctx.lineTo(0, -w * 0.14); ctx.lineTo(w * 0.09, w * 0.06); ctx.closePath(); ctx.fillStyle = '#ff9ec4'; ctx.fill(); ctx.restore();
      }
      const n = L.nose;
      ctx.beginPath(); ctx.moveTo(n.x - w * 0.06, n.y - w * 0.04); ctx.lineTo(n.x + w * 0.06, n.y - w * 0.04); ctx.lineTo(n.x, n.y + w * 0.03); ctx.closePath(); ctx.fillStyle = '#ff7aa8'; ctx.fill();
      ctx.strokeStyle = 'rgba(30,30,30,.85)'; ctx.lineWidth = w * 0.012; ctx.lineCap = 'round';
      for (const s of [-1, 1]) for (const d of [-0.06, 0, 0.06]) {
        ctx.beginPath(); ctx.moveTo(n.x + s * w * 0.14, n.y + w * 0.04 + d * w * 0.5); ctx.quadraticCurveTo(n.x + s * w * 0.35, n.y + d * w, n.x + s * w * 0.55, n.y + w * 0.02 + d * w * 2); ctx.stroke();
      }
    });
  } },
  { id: 'bunny', name: 'Bunny', icon: '🐰', draw(ctx, f, k) {
    face(ctx, f, (w, L) => {
      for (const s of [-1, 1]) {
        ctx.save(); ctx.translate(s * w * 0.22, -w * 0.75); ctx.rotate(s * (0.15 + Math.sin(k.t * 2 + s) * 0.06));
        ell(ctx, 0, -w * 0.3, w * 0.13, w * 0.42, '#fafafa'); ell(ctx, 0, -w * 0.28, w * 0.07, w * 0.32, '#ffb3cf'); ctx.restore();
      }
      const n = L.nose; ell(ctx, n.x, n.y - w * 0.01, w * 0.06, w * 0.045, '#ff7aa8');
      const m = L.top_lip; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#ccc'; ctx.lineWidth = w * 0.006;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(m.x + (s < 0 ? -w * 0.055 : w * 0.003), m.y, w * 0.052, w * 0.09, w * 0.015); ctx.fill(); ctx.stroke(); }
    });
  } },
  { id: 'bear', name: 'Teddy', icon: '🐻', draw(ctx, f) {
    face(ctx, f, (w, L) => {
      for (const s of [-1, 1]) { ell(ctx, s * w * 0.45, -w * 0.6, w * 0.17, w * 0.17, '#7b4a26'); ell(ctx, s * w * 0.45, -w * 0.58, w * 0.1, w * 0.1, '#d79a6b'); }
      const n = L.nose; ell(ctx, n.x, n.y + w * 0.02, w * 0.17, w * 0.13, 'rgba(215,154,107,.75)'); ell(ctx, n.x, n.y - w * 0.02, w * 0.08, w * 0.055, '#2b1b14');
    });
  } },
  { id: 'lion', name: 'Lion', icon: '🦁', draw(ctx, f, k) {
    face(ctx, f, (w, L) => {
      const cy = (L.nose.y) * 0.6;
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU, r = w * 0.78;
        ctx.save(); ctx.translate(Math.cos(a) * r, cy + Math.sin(a) * r * 1.15); ctx.rotate(a + Math.PI / 2 + Math.sin(k.t * 2 + i) * 0.05);
        ell(ctx, 0, 0, w * 0.13, w * 0.24, i % 2 ? '#c86b16' : '#e8902a'); ctx.restore();
      }
      for (const s of [-1, 1]) ell(ctx, s * w * 0.42, -w * 0.62, w * 0.12, w * 0.12, '#d98a2b');
      const n = L.nose; ell(ctx, n.x, n.y - w * 0.01, w * 0.09, w * 0.06, '#4a2a14');
    });
  } },
  { id: 'sunflower', name: 'Sunflower', icon: '🌻', draw(ctx, f, k) {
    face(ctx, f, (w, L) => {
      const cy = L.nose.y * 0.6;
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU + k.t * 0.2, r = w * 0.82;
        ctx.save(); ctx.translate(Math.cos(a) * r, cy + Math.sin(a) * r * 1.12); ctx.rotate(a + Math.PI / 2);
        ell(ctx, 0, 0, w * 0.11, w * 0.26, '#ffd21f'); ell(ctx, 0, w * 0.04, w * 0.05, w * 0.14, '#ffb300'); ctx.restore();
      }
    });
  } },
  { id: 'crown', name: 'Royalty', icon: '👑', draw(ctx, f, k) {
    face(ctx, f, (w) => { E(ctx, '👑', 0, -w * 0.88, w * 0.95, Math.sin(k.t * 2) * 0.04); });
    if (Math.random() < 0.15) spawnAround(k, f, '✨', 1, { vy: rnd(-30, 10) });
  } },
  { id: 'flowers', name: 'Flower crown', icon: '🌸', draw(ctx, f, k) {
    face(ctx, f, (w) => {
      const fl = ['🌸', '🌼', '🌺', '🌷', '🌸', '🌼', '🌺', '🌷', '🌸'];
      fl.forEach((ch, i) => { const a = Math.PI * (1.08 + (i / (fl.length - 1)) * 0.84); E(ctx, ch, Math.cos(a) * w * 0.62, -w * 0.18 + Math.sin(a) * w * 0.62, w * 0.27, Math.sin(k.t * 2 + i) * 0.15); });
    });
    if (Math.random() < 0.06) spawnAround(k, f, '🦋', 1, { vy: -60, life: 2.5 });
  } },
  { id: 'butterfly', name: 'Butterflies', icon: '🦋', draw(ctx, f, k) {
    for (let i = 0; i < 4; i++) {
      const a = k.t * 1.3 + (i * TAU) / 4, p = S(f, Math.cos(a) * f.w * 0.85, -f.w * 0.55 + Math.sin(a) * f.w * 0.25);
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(0.55 + 0.45 * Math.abs(Math.sin(k.t * 9 + i)), 1); E(ctx, '🦋', 0, 0, f.w * (0.22 + 0.06 * Math.sin(a)), f.a); ctx.restore();
    }
  } },
  { id: 'devil', name: 'Little devil', icon: '😈', grade: 'devil', draw(ctx, f, k) {
    face(ctx, f, (w) => {
      for (const s of [-1, 1]) {
        ctx.save(); ctx.translate(s * w * 0.3, -w * 0.62);
        const g = ctx.createLinearGradient(0, 0, 0, -w * 0.35); g.addColorStop(0, '#8b0000'); g.addColorStop(1, '#ff3b2f');
        ctx.beginPath(); ctx.moveTo(-s * w * 0.1, 0); ctx.quadraticCurveTo(s * w * 0.02, -w * 0.12, s * w * 0.14, -w * 0.36); ctx.quadraticCurveTo(s * w * 0.12, -w * 0.08, s * w * 0.1, 0); ctx.closePath(); ctx.fillStyle = g; ctx.fill(); ctx.restore();
      }
    });
    if (Math.random() < 0.3) spawnAround(k, f, '🔥', 1, { vy: rnd(-120, -60), life: 0.9, s: f.w * 0.12, grow: 1, fade: 1 });
  } },
  { id: 'angel', name: 'Angel', icon: '😇', grade: 'glam', draw(ctx, f, k) {
    face(ctx, f, (w) => {
      ctx.save(); ctx.shadowColor = '#ffe680'; ctx.shadowBlur = w * 0.15; ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = w * 0.06;
      ctx.beginPath(); ctx.ellipse(0, -w * (0.95 + Math.sin(k.t * 2) * 0.03), w * 0.36, w * 0.09, 0, 0, TAU); ctx.stroke(); ctx.restore();
    });
    if (Math.random() < 0.2) spawnAround(k, f, '✨', 1, { vy: rnd(-40, 0) });
  } },
  { id: 'shades', name: 'Cool shades', icon: '😎', draw(ctx, f) {
    face(ctx, f, (w, L) => {
      const g = ctx.createLinearGradient(0, L.e1.y - w * 0.1, 0, L.e1.y + w * 0.12); g.addColorStop(0, '#222'); g.addColorStop(0.45, '#444'); g.addColorStop(0.5, '#111'); g.addColorStop(1, '#000');
      glasses(ctx, w, L, { frame: '#000', fill: g, lw: 0.04 });
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      for (const e of [L.e1, L.e2]) { ctx.beginPath(); ctx.ellipse(e.x - w * 0.07, e.y - w * 0.05, w * 0.05, w * 0.02, -0.4, 0, TAU); ctx.fill(); }
    });
  } },
  { id: 'nerd', name: 'Nerd', icon: '🤓', draw(ctx, f) {
    face(ctx, f, (w, L) => {
      glasses(ctx, w, L, { frame: '#3b2414', fill: 'rgba(200,230,255,.18)', round: 1, lw: 0.045 });
      ctx.fillStyle = '#fff'; ctx.fillRect(-w * 0.04, L.e1.y - w * 0.08, w * 0.08, w * 0.07);
      const m = L.top_lip; ctx.strokeStyle = '#bbb'; ctx.lineWidth = w * 0.006;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(m.x + (s < 0 ? -w * 0.05 : w * 0.003), m.y, w * 0.047, w * 0.08, w * 0.012); ctx.fill(); ctx.stroke(); }
    });
  } },
  { id: 'heart', name: 'Heart eyes', icon: '😍', draw(ctx, f, k) {
    face(ctx, f, (w, L) => { const s = w * 0.34 * (1 + 0.12 * Math.sin(k.t * 9)); E(ctx, '❤️', L.e1.x, L.e1.y, s); E(ctx, '❤️', L.e2.x, L.e2.y, s); });
    if (Math.random() < 0.12) spawnAround(k, f, pick(['💕', '💗', '💖']));
  } },
  { id: 'stars', name: 'Star struck', icon: '🤩', draw(ctx, f, k) {
    face(ctx, f, (w, L) => { E(ctx, '⭐', L.e1.x, L.e1.y, w * 0.32, k.t * 2); E(ctx, '⭐', L.e2.x, L.e2.y, w * 0.32, -k.t * 2); });
    if (Math.random() < 0.12) spawnAround(k, f, '🌟');
  } },
  { id: 'money', name: 'Rich', icon: '🤑', draw(ctx, f, k) {
    face(ctx, f, (w, L) => {
      ctx.font = `900 ${w * 0.3}px Fredoka, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = w * 0.03; ctx.strokeStyle = '#0b5e1f'; ctx.fillStyle = '#4cff7a';
      for (const e of [L.e1, L.e2]) { ctx.strokeText('$', e.x, e.y); ctx.fillText('$', e.x, e.y); }
    });
    if (Math.random() < 0.25) k.parts.add({ x: rnd(0, k.W), y: -40, vy: rnd(120, 220), vr: rnd(-2, 2), s: f.w * 0.2, life: 6, draw: emoP(pick(['💵', '💸', '💰'])) });
  } },
  { id: 'clown', name: 'Clown', icon: '🤡', draw(ctx, f) {
    face(ctx, f, (w, L) => {
      const cols = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#007aff', '#af52de'];
      for (let i = 0; i < 14; i++) { const a = Math.PI * (1.02 + (i / 13) * 0.96); ell(ctx, Math.cos(a) * w * 0.62, -w * 0.25 + Math.sin(a) * w * 0.62, w * 0.16, w * 0.16, cols[i % 6]); }
      for (const s of [-1, 1]) ell(ctx, s * w * 0.27, L.nose.y + w * 0.05, w * 0.09, w * 0.07, 'rgba(255,40,80,.55)');
      const n = L.nose; ell(ctx, n.x, n.y - w * 0.02, w * 0.11, w * 0.11, rg(ctx, n.x - w * 0.03, n.y - w * 0.05, w * 0.13, '#ff7b7b', '#d0001a'));
    });
  } },
  { id: 'gent', name: 'Gentleman', icon: '🎩', draw(ctx, f) {
    face(ctx, f, (w, L) => {
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.roundRect(-w * 0.32, -w * 1.25, w * 0.64, w * 0.6, w * 0.04); ctx.fill();
      ell(ctx, 0, -w * 0.64, w * 0.55, w * 0.09, '#111'); ctx.fillStyle = '#b3122e'; ctx.fillRect(-w * 0.32, -w * 0.8, w * 0.64, w * 0.1);
      const m = L.top_lip, n = L.nose, y = (m.y + n.y) / 2 + w * 0.01;
      ctx.fillStyle = '#2a1a10';
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(0, y - w * 0.03);
        ctx.bezierCurveTo(s * w * 0.12, y - w * 0.07, s * w * 0.22, y + w * 0.03, s * w * 0.3, y - w * 0.07);
        ctx.bezierCurveTo(s * w * 0.25, y + w * 0.08, s * w * 0.1, y + w * 0.06, 0, y + w * 0.02); ctx.fill();
      }
      ctx.strokeStyle = '#d4af37'; ctx.lineWidth = w * 0.025; ctx.beginPath(); ctx.arc(L.e2.x, L.e2.y, w * 0.15, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(L.e2.x + w * 0.1, L.e2.y + w * 0.11); ctx.quadraticCurveTo(L.e2.x + w * 0.25, L.e2.y + w * 0.5, L.e2.x + w * 0.2, L.e2.y + w * 0.8); ctx.lineWidth = w * 0.01; ctx.stroke();
    });
  } },
  { id: 'cowboy', name: 'Cowboy', icon: '🤠', draw(ctx, f) {
    face(ctx, f, (w) => {
      ctx.fillStyle = '#8b5a2b'; ctx.beginPath(); ctx.moveTo(-w * 0.85, -w * 0.55); ctx.quadraticCurveTo(0, -w * 0.4, w * 0.85, -w * 0.55); ctx.quadraticCurveTo(w * 0.7, -w * 0.72, 0, -w * 0.7); ctx.quadraticCurveTo(-w * 0.7, -w * 0.72, -w * 0.85, -w * 0.55); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-w * 0.36, -w * 0.68); ctx.bezierCurveTo(-w * 0.38, -w * 1.15, -w * 0.12, -w * 1.05, 0, -w * 1.0); ctx.bezierCurveTo(w * 0.12, -w * 1.05, w * 0.38, -w * 1.15, w * 0.36, -w * 0.68); ctx.fillStyle = '#a0692f'; ctx.fill();
      ctx.fillStyle = '#4a2c12'; ctx.fillRect(-w * 0.36, -w * 0.8, w * 0.72, w * 0.08);
    });
  } },
  { id: 'wizard', name: 'Wizard', icon: '🧙', draw(ctx, f, k) {
    face(ctx, f, (w) => {
      ctx.save(); ctx.translate(0, -w * 0.6); ctx.rotate(-0.12);
      ctx.beginPath(); ctx.moveTo(-w * 0.42, 0); ctx.quadraticCurveTo(-w * 0.1, -w * 0.6, w * 0.25, -w * 1.1); ctx.quadraticCurveTo(w * 0.15, -w * 0.5, w * 0.42, 0); ctx.closePath(); ctx.fillStyle = '#3b2a8f'; ctx.fill();
      ell(ctx, 0, 0, w * 0.62, w * 0.1, '#2c1f6e'); E(ctx, '⭐', -w * 0.05, -w * 0.35, w * 0.16); E(ctx, '🌙', w * 0.12, -w * 0.7, w * 0.13); ctx.restore();
    });
    if (Math.random() < 0.25) spawnAround(k, f, '✨', 1, { vy: rnd(-50, 30) });
  } },
  { id: 'party', name: 'Party time', icon: '🥳', draw(ctx, f, k) {
    face(ctx, f, (w) => { cone(ctx, w, ['#ff3d7f', '#ffd400', '#00d1ff']); });
    const top = S(f, Math.sin(0.18) * f.w * 0.75, -f.w * 1.33); E(ctx, '⭐', top.x, top.y, f.w * 0.16, k.t);
    if (Math.random() < 0.6) confetti(k);
  } },
  { id: 'santa', name: 'Santa', icon: '🎅', draw(ctx, f, k) {
    face(ctx, f, (w, L) => {
      const ch = L.chin.y, m = L.mouth;
      ctx.fillStyle = '#fff';
      for (let i = 0; i <= 16; i++) { const a = Math.PI * (i / 16); ell(ctx, Math.cos(a) * w * 0.42, m.y + Math.sin(a) * (ch - m.y + w * 0.18), w * 0.12, w * 0.12, '#f4f4f4'); }
      for (const s of [-1, 1]) ell(ctx, s * w * 0.1, (m.y + L.nose.y) / 2 + w * 0.02, w * 0.12, w * 0.05, '#fff', s * -0.25);
      ctx.save(); ctx.translate(0, -w * 0.62);
      ctx.beginPath(); ctx.moveTo(-w * 0.45, 0); ctx.quadraticCurveTo(-w * 0.1, -w * 0.9, w * 0.55, -w * 0.45); ctx.quadraticCurveTo(w * 0.2, -w * 0.4, w * 0.45, 0); ctx.closePath(); ctx.fillStyle = '#d4202b'; ctx.fill();
      ctx.beginPath(); ctx.roundRect(-w * 0.52, -w * 0.08, w * 1.04, w * 0.17, w * 0.08); ctx.fillStyle = '#fff'; ctx.fill(); ell(ctx, w * 0.56, -w * 0.45, w * 0.1, w * 0.1, '#fff'); ctx.restore();
    });
    if (Math.random() < 0.5) snow(k);
  } },
  { id: 'reindeer', name: 'Reindeer', icon: '🦌', draw(ctx, f, k) {
    face(ctx, f, (w, L) => {
      ctx.strokeStyle = '#7a4b22'; ctx.lineCap = 'round'; ctx.lineWidth = w * 0.06;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(s * w * 0.25, -w * 0.6); ctx.quadraticCurveTo(s * w * 0.35, -w * 1.0, s * w * 0.6, -w * 1.15);
        ctx.moveTo(s * w * 0.32, -w * 0.88); ctx.lineTo(s * w * 0.18, -w * 1.08); ctx.moveTo(s * w * 0.45, -w * 1.05); ctx.lineTo(s * w * 0.42, -w * 1.25); ctx.stroke();
        ctx.save(); ctx.translate(s * w * 0.52, -w * 0.48); ctx.rotate(s * 0.9); ell(ctx, 0, 0, w * 0.07, w * 0.15, '#9b6a3c'); ctx.restore();
      }
      const n = L.nose; ctx.save(); ctx.shadowColor = '#ff2a2a'; ctx.shadowBlur = w * (0.15 + 0.1 * Math.sin(k.t * 5)); ell(ctx, n.x, n.y - w * 0.02, w * 0.1, w * 0.1, rg(ctx, n.x - w * 0.03, n.y - w * 0.05, w * 0.12, '#ff8080', '#e0001b')); ctx.restore();
    });
  } },
  { id: 'unicorn', name: 'Unicorn', icon: '🦄', draw(ctx, f, k) {
    face(ctx, f, (w) => {
      ctx.save(); ctx.translate(0, -w * 0.62);
      ctx.beginPath(); ctx.moveTo(-w * 0.11, 0); ctx.lineTo(0, -w * 0.6); ctx.lineTo(w * 0.11, 0); ctx.closePath();
      const g = ctx.createLinearGradient(-w * 0.1, 0, w * 0.1, -w * 0.6); g.addColorStop(0, '#ffd36b'); g.addColorStop(1, '#fff3c4'); ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = '#e0a42a'; ctx.lineWidth = w * 0.015; for (let i = 1; i < 5; i++) { const y = -i * w * 0.12, hw = w * 0.11 * (1 - i / 5); ctx.beginPath(); ctx.moveTo(-hw, y + w * 0.03); ctx.lineTo(hw, y - w * 0.03); ctx.stroke(); }
      ['🌸', '🌼', '🌺'].forEach((c, i) => E(ctx, c, (i - 1) * w * 0.18, w * 0.03, w * 0.17));
      ctx.restore();
    });
    if (Math.random() < 0.2) spawnAround(k, f, pick(['✨', '🌈', '💖']));
  } },
  { id: 'rainbow', name: 'Rainbow mouth', icon: '🌈', hint: 'Open your mouth!', draw(ctx, f, k) {
    const st = k.st; st.len = Math.max(0, Math.min(1, (st.len || 0) + (mouthOpen(f) ? 2.5 : -3) * k.dt));
    if (st.len <= 0) return;
    face(ctx, f, (w, L) => {
      const m = L.mouth, cols = ['#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7be', '#007aff', '#af52de'], bw = w * 0.05, n = 30, len = st.len * w * 4;
      ctx.lineCap = 'round';
      cols.forEach((c, i) => {
        ctx.beginPath();
        for (let j = 0; j <= n; j++) { const t = j / n, y = m.y + t * len, x = m.x + (i - 3) * bw * (1 + t * 1.5) + Math.sin(t * 8 - k.t * 8) * w * 0.08 * t; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.strokeStyle = c; ctx.lineWidth = bw * 1.15; ctx.stroke();
      });
    });
  } },
  { id: 'fire', name: 'Dragon breath', icon: '🐉', hint: 'Open your mouth!', draw(ctx, f, k) {
    if (!mouthOpen(f)) return;
    const m = S(f, f.L.mouth.x, f.L.mouth.y);
    for (let i = 0; i < 3; i++) {
      const a = f.a + Math.PI / 2 + rnd(-0.35, 0.35), v = rnd(250, 420) * (f.w / 200);
      k.parts.add({ x: m.x, y: m.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: f.w * 0.14, life: rnd(0.6, 1), vr: rnd(-3, 3), grow: 1, fade: 1, draw: emoP('🔥') });
    }
  } },
  { id: 'robot', name: 'Robot', icon: '🤖', hint: 'Open your mouth for lasers', draw(ctx, f, k) {
    face(ctx, f, (w, L) => {
      ctx.save(); ctx.shadowColor = '#ff0033'; ctx.shadowBlur = w * 0.2;
      for (const e of [L.e1, L.e2]) { ell(ctx, e.x, e.y, w * 0.11, w * 0.11, 'rgba(40,40,50,.9)'); ell(ctx, e.x, e.y, w * 0.07, w * 0.07, rg(ctx, e.x, e.y, w * 0.07, '#fff', '#ff0033')); }
      if (mouthOpen(f)) {
        ctx.strokeStyle = 'rgba(255,40,60,.9)'; ctx.lineCap = 'round';
        for (const [e, s] of [[L.e1, -1], [L.e2, 1]]) { ctx.lineWidth = w * (0.05 + 0.02 * Math.sin(k.t * 30)); ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + s * w * 3, e.y + w * 4); ctx.stroke(); ctx.lineWidth = w * 0.015; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.strokeStyle = 'rgba(255,40,60,.9)'; }
      }
      ctx.restore();
      ctx.strokeStyle = '#9aa3ad'; ctx.lineWidth = w * 0.02; ctx.beginPath(); ctx.moveTo(0, -w * 0.62); ctx.lineTo(0, -w * 0.95); ctx.stroke(); ell(ctx, 0, -w * 0.97, w * 0.05, w * 0.05, Math.sin(k.t * 6) > 0 ? '#ff3b30' : '#ffd60a');
    });
  } },
  { id: 'vampire', name: 'Vampire', icon: '🧛', grade: 'vampire', draw(ctx, f, k) {
    face(ctx, f, (w, L) => {
      const m = L.top_lip; ctx.fillStyle = '#fff';
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(m.x + s * w * 0.06, m.y - w * 0.005); ctx.lineTo(m.x + s * w * 0.11, m.y - w * 0.005); ctx.lineTo(m.x + s * w * 0.085, m.y + w * 0.1); ctx.closePath(); ctx.fill(); }
    });
    if (Math.random() < 0.04) { const fromL = Math.random() < 0.5; k.parts.add({ x: fromL ? -30 : k.W + 30, y: rnd(0, k.H * 0.4), vx: fromL ? rnd(150, 250) : -rnd(150, 250), vy: rnd(-20, 20), s: k.H * 0.06, life: 5, draw: (c, p) => { c.save(); c.translate(p.x, p.y); c.scale(1, 0.6 + 0.4 * Math.abs(Math.sin(p.age * 14))); E(c, '🦇', 0, 0, p.s); c.restore(); } }); }
  } },
  { id: 'zombie', name: 'Zombie', icon: '🧟', grade: 'zombie', draw(ctx, f) {
    face(ctx, f, (w, L) => {
      for (const e of [L.e1, L.e2]) ell(ctx, e.x, e.y + w * 0.02, w * 0.16, w * 0.13, rg(ctx, e.x, e.y, w * 0.16, 'rgba(40,0,30,.55)', 'rgba(40,0,30,0)'));
      ctx.strokeStyle = '#3a1020'; ctx.lineWidth = w * 0.015; ctx.lineCap = 'round';
      const x0 = w * 0.18, y0 = L.nose.y + w * 0.02;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + w * 0.22, y0 + w * 0.12); ctx.stroke();
      for (let i = 0; i < 5; i++) { const t = i / 4, x = x0 + t * w * 0.22, y = y0 + t * w * 0.12; ctx.beginPath(); ctx.moveTo(x - w * 0.02, y + w * 0.04); ctx.lineTo(x + w * 0.02, y - w * 0.04); ctx.stroke(); }
    });
  } },
  { id: 'cry', name: 'Cry baby', icon: '😭', draw(ctx, f, k) {
    face(ctx, f, (w, L) => {
      for (const e of [L.e1, L.e2]) {
        const g = ctx.createLinearGradient(0, e.y, 0, L.chin.y); g.addColorStop(0, 'rgba(120,200,255,.85)'); g.addColorStop(1, 'rgba(120,200,255,.2)');
        ctx.beginPath(); const n = 16;
        for (let j = 0; j <= n; j++) { const t = j / n, x = e.x + Math.sin(t * 6 + k.t * 6) * w * 0.02, y = e.y + w * 0.08 + t * (L.chin.y - e.y); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.strokeStyle = g; ctx.lineWidth = w * 0.07; ctx.lineCap = 'round'; ctx.stroke();
      }
    });
    if (Math.random() < 0.3) { const p = S(f, (Math.random() < 0.5 ? f.L.e1.x : f.L.e2.x), f.L.chin.y); k.parts.add({ x: p.x, y: p.y, vx: rnd(-30, 30), vy: rnd(40, 100), ay: 900, s: f.w * 0.08, life: 1.2, draw: emoP('💧') }); }
  } },
  { id: 'hero', name: 'Superhero', icon: '🦸', draw(ctx, f) {
    face(ctx, f, (w, L) => {
      const y = (L.e1.y + L.e2.y) / 2; ctx.beginPath();
      ctx.moveTo(-w * 0.5, y - w * 0.05); ctx.quadraticCurveTo(-w * 0.25, y - w * 0.22, 0, y - w * 0.12); ctx.quadraticCurveTo(w * 0.25, y - w * 0.22, w * 0.5, y - w * 0.05);
      ctx.quadraticCurveTo(w * 0.35, y + w * 0.2, w * 0.05, y + w * 0.08); ctx.quadraticCurveTo(0, y + w * 0.03, -w * 0.05, y + w * 0.08); ctx.quadraticCurveTo(-w * 0.35, y + w * 0.2, -w * 0.5, y - w * 0.05); ctx.closePath();
      for (const e of [L.e1, L.e2]) { ctx.moveTo(e.x + w * 0.1, e.y); ctx.ellipse(e.x, e.y, w * 0.1, w * 0.065, 0, 0, TAU); }
      ctx.fillStyle = '#d61f3c'; ctx.fill('evenodd');
    });
  } },
  { id: 'pirate', name: 'Pirate', icon: '🏴‍☠️', draw(ctx, f, k) {
    face(ctx, f, (w, L) => {
      const e = L.e2; ctx.strokeStyle = '#111'; ctx.lineWidth = w * 0.025;
      ctx.beginPath(); ctx.moveTo(-w * 0.5, -w * 0.25); ctx.lineTo(e.x, e.y); ctx.lineTo(w * 0.5, e.y + w * 0.1); ctx.stroke(); ell(ctx, e.x, e.y, w * 0.14, w * 0.12, '#111');
      ctx.beginPath(); ctx.moveTo(-w * 0.55, -w * 0.45); ctx.quadraticCurveTo(0, -w * 1.1, w * 0.55, -w * 0.45); ctx.quadraticCurveTo(0, -w * 0.6, -w * 0.55, -w * 0.45); ctx.fillStyle = '#c8102e'; ctx.fill();
      for (let i = 0; i < 6; i++) ell(ctx, -w * 0.3 + i * w * 0.12, -w * 0.62 - Math.sin((i / 5) * Math.PI) * w * 0.12, w * 0.025, w * 0.025, '#fff');
      E(ctx, '🦜', w * 0.8, w * 0.55, w * 0.45, Math.sin(k.t * 3) * 0.1);
    });
  } },
  { id: 'viking', name: 'Viking', icon: '⚔️', draw(ctx, f) {
    face(ctx, f, (w) => {
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * w * 0.35, -w * 0.65); ctx.quadraticCurveTo(s * w * 0.75, -w * 0.7, s * w * 0.72, -w * 1.15); ctx.quadraticCurveTo(s * w * 0.6, -w * 0.82, s * w * 0.3, -w * 0.82); ctx.fillStyle = '#efe6cf'; ctx.fill(); }
      ctx.beginPath(); ctx.ellipse(0, -w * 0.62, w * 0.45, w * 0.4, 0, Math.PI, 0); ctx.fillStyle = '#8c949c'; ctx.fill();
      ctx.fillStyle = '#5e666e'; ctx.fillRect(-w * 0.47, -w * 0.66, w * 0.94, w * 0.09); ctx.fillRect(-w * 0.04, -w * 1.0, w * 0.08, w * 0.36);
    });
  } },
  { id: 'bee', name: 'Busy bee', icon: '🐝', draw(ctx, f, k) {
    face(ctx, f, (w) => {
      ctx.strokeStyle = '#111'; ctx.lineWidth = w * 0.025; ctx.lineCap = 'round';
      for (const s of [-1, 1]) { const tx = s * w * (0.38 + Math.sin(k.t * 4) * 0.03), ty = -w * 1.05; ctx.beginPath(); ctx.moveTo(s * w * 0.12, -w * 0.6); ctx.quadraticCurveTo(s * w * 0.15, -w * 0.95, tx, ty); ctx.stroke(); ell(ctx, tx, ty, w * 0.06, w * 0.06, '#ffcc00'); }
    });
    for (let i = 0; i < 3; i++) { const a = k.t * 2 + (i * TAU) / 3, p = S(f, Math.cos(a) * f.w * 0.8, -f.w * 0.3 + Math.sin(a * 2) * f.w * 0.3); E(ctx, '🐝', p.x, p.y, f.w * 0.2, Math.cos(a) > 0 ? 0 : 0.2); }
  } },
  { id: 'space', name: 'Space cadet', icon: '🪐', draw(ctx, f, k) {
    ['🪐', '🌙', '⭐', '🚀', '☄️'].forEach((ch, i) => { const a = k.t * 0.9 + (i * TAU) / 5, p = S(f, Math.cos(a) * f.w * 0.9, -f.w * 0.65 + Math.sin(a) * f.w * 0.22); E(ctx, ch, p.x, p.y, f.w * (0.2 + 0.07 * Math.sin(a)), f.a); });
  } },
  { id: 'love', name: 'In love', icon: '💘', grade: 'glam', draw(ctx, f, k) {
    face(ctx, f, (w, L) => { for (const s of [-1, 1]) ell(ctx, s * w * 0.28, L.nose.y + w * 0.04, w * 0.12, w * 0.08, 'rgba(255,90,140,.35)'); });
    for (let i = 0; i < 5; i++) { const a = k.t * 1.5 + (i * TAU) / 5, p = S(f, Math.cos(a) * f.w * 0.75, -f.w * 0.75 + Math.sin(a) * f.w * 0.18); E(ctx, '💗', p.x, p.y, f.w * 0.16); }
  } },
  { id: 'glam', name: 'Glam', icon: '💄', grade: 'glam', draw(ctx, f, k) {
    face(ctx, f, (w, L) => {
      for (const s of [-1, 1]) ell(ctx, s * w * 0.3, L.nose.y, w * 0.14, w * 0.09, rg(ctx, s * w * 0.3, L.nose.y, w * 0.14, 'rgba(255,110,150,.45)', 'rgba(255,110,150,0)'));
      for (const e of [L.e1, L.e2]) { const s = 0.5 + 0.5 * Math.sin(k.t * 4 + e.x); E(ctx, '✨', e.x + (e.x < 0 ? -1 : 1) * w * 0.2, e.y - w * 0.12, w * 0.12 * s, 0, s); }
    });
  } },
  { id: 'sleepy', name: 'Sleepy', icon: '😴', draw(ctx, f, k) {
    if (Math.random() < 0.05) { const p = S(f, f.w * 0.45, -f.w * 0.6); k.parts.add({ x: p.x, y: p.y, vx: rnd(20, 50), vy: -60, s: f.w * 0.2, life: 2.5, grow: 1, draw: (c, q, t) => { c.save(); c.globalAlpha = 1 - t; c.font = `800 ${q.s * (0.6 + t)}px Fredoka,sans-serif`; c.fillStyle = '#9fd3ff'; c.strokeStyle = '#1b3a5c'; c.lineWidth = q.s * 0.08; c.strokeText('Z', q.x + Math.sin(t * 6) * 10, q.y); c.fillText('Z', q.x + Math.sin(t * 6) * 10, q.y); c.restore(); } }); }
    face(ctx, f, (w) => { E(ctx, '🌙', -w * 0.55, -w * 0.75, w * 0.28, -0.3); });
  } },
  { id: 'bigeyes', name: 'Big eyes', icon: '👀', warp: 'bigeyes' },
  { id: 'bigmouth', name: 'Big mouth', icon: '👄', warp: 'bigmouth', hint: 'Talk!' },
  { id: 'tiny', name: 'Tiny face', icon: '🐜', warp: 'tinyface' },
  { id: 'bobble', name: 'Bobblehead', icon: '🎈', warp: 'bobble' },
  { id: 'cute', name: 'Cutie', icon: '🥺', warp: 'smile', grade: 'glam', draw(ctx, f) {
    face(ctx, f, (w, L) => { for (const s of [-1, 1]) ell(ctx, s * w * 0.3, L.nose.y + w * 0.02, w * 0.12, w * 0.08, 'rgba(255,100,140,.35)'); });
  } },
  { id: 'alien', name: 'Alien', icon: '👽', warp: 'alien', grade: 'alien', draw(ctx, f, k) {
    face(ctx, f, (w) => {
      ctx.strokeStyle = '#3cff6a'; ctx.lineWidth = w * 0.025;
      for (const s of [-1, 1]) { const tx = s * w * 0.42, ty = -w * (1.1 + Math.sin(k.t * 3 + s) * 0.04); ctx.beginPath(); ctx.moveTo(s * w * 0.15, -w * 0.65); ctx.lineTo(tx, ty); ctx.stroke(); ctx.save(); ctx.shadowColor = '#3cff6a'; ctx.shadowBlur = w * 0.1; ell(ctx, tx, ty, w * 0.06, w * 0.06, '#b6ffb0'); ctx.restore(); }
    });
  } },
];

// ---- overlays for the Effects tab ---------------------------------------
function snow(k) {
  k.parts.add({ x: rnd(-20, k.W + 20), y: -10, vy: rnd(40, 110) * (k.H / 900), vx: rnd(-15, 15), s: rnd(2, 6) * (k.H / 900), life: 14, ph: rnd(0, TAU),
    draw: (c, p) => { p.vx = Math.sin(p.age * 1.5 + p.ph) * 25; c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill(); } });
}
function confetti(k) {
  const col = pick(['#ff3d7f', '#ffd400', '#00d1ff', '#7cff4d', '#ff8a00', '#b26bff']);
  k.parts.add({ x: rnd(0, k.W), y: -10, vy: rnd(120, 220) * (k.H / 900), vx: rnd(-30, 30), r: rnd(0, TAU), vr: rnd(-6, 6), s: rnd(6, 11) * (k.H / 900), life: 8,
    draw: (c, p) => { c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.scale(1, Math.sin(p.age * 8)); c.fillStyle = col; c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); c.restore(); } });
}
const fall = (chars, rate, size, speed = 1) => (ctx, k) => {
  if (Math.random() < rate) k.parts.add({ x: rnd(0, k.W), y: -40, vy: rnd(80, 160) * speed * (k.H / 900), vx: rnd(-20, 20), vr: rnd(-1.5, 1.5), s: k.H * size * rnd(0.7, 1.3), life: 12, draw: emoP(pick(chars)) });
};
const rise = (chars, rate, size) => (ctx, k) => {
  if (Math.random() < rate) k.parts.add({ x: rnd(0, k.W), y: k.H + 40, vy: -rnd(80, 160) * (k.H / 900), vx: rnd(-20, 20), vr: rnd(-1, 1), s: k.H * size * rnd(0.7, 1.3), life: 12, draw: emoP(pick(chars)) });
};

export const OVERLAYS = {
  hearts: fall(['❤️', '💖', '💕', '💗', '💘'], 0.15, 0.05),
  snow: (ctx, k) => { for (let i = 0; i < 2; i++) snow(k); },
  confetti: (ctx, k) => { confetti(k); confetti(k); },
  sparkle: (ctx, k) => {
    if (Math.random() < 0.4) k.parts.add({ x: rnd(0, k.W), y: rnd(0, k.H), s: k.H * rnd(0.02, 0.05), life: rnd(0.8, 1.6), r: rnd(0, 1), draw: (c, p, t) => E(c, '✨', p.x, p.y, p.s * Math.sin(t * Math.PI), p.r) });
  },
  bubbles: (ctx, k) => {
    if (Math.random() < 0.12) k.parts.add({ x: rnd(0, k.W), y: k.H + 30, vy: -rnd(60, 130) * (k.H / 900), s: k.H * rnd(0.015, 0.045), life: 14, ph: rnd(0, TAU),
      draw: (c, p) => { p.vx = Math.sin(p.age * 2 + p.ph) * 30; const g = c.createRadialGradient(p.x - p.s * 0.35, p.y - p.s * 0.35, p.s * 0.05, p.x, p.y, p.s); g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(0.5, 'rgba(180,220,255,.12)'); g.addColorStop(0.9, 'rgba(255,170,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,.6)'); c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill(); } });
  },
  bokeh: (ctx, k) => {
    if (Math.random() < 0.15) { const h = rnd(20, 60); k.parts.add({ x: rnd(0, k.W), y: rnd(0, k.H), vy: -rnd(5, 20), s: k.H * rnd(0.02, 0.07), life: rnd(3, 6),
      draw: (c, p, t) => { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.sin(t * Math.PI) * 0.5; const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s); g.addColorStop(0, `hsla(${h},100%,75%,1)`); g.addColorStop(0.7, `hsla(${h},100%,60%,.6)`); g.addColorStop(1, `hsla(${h},100%,60%,0)`); c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill(); c.restore(); } }); }
  },
  disco: (ctx, k) => {
    ctx.save(); ctx.globalCompositeOperation = 'overlay';
    for (let i = 0; i < 4; i++) {
      const a = k.t * (0.8 + i * 0.3) + i * 1.7, x = k.W / 2 + Math.cos(a) * k.W * 0.45, y = k.H / 2 + Math.sin(a * 1.3) * k.H * 0.4, r = k.H * 0.4;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `hsla(${(i * 90 + k.t * 80) % 360},100%,60%,.9)`); g.addColorStop(1, 'hsla(0,0%,50%,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, k.W, k.H);
    }
    ctx.restore();
    if (Math.random() < 0.3) k.parts.add({ x: rnd(0, k.W), y: rnd(0, k.H), s: k.H * 0.012, life: 0.5, draw: (c, p, t) => { c.fillStyle = `rgba(255,255,255,${1 - t})`; c.beginPath(); c.arc(p.x, p.y, p.s, 0, TAU); c.fill(); } });
  },
  rain: (ctx, k) => {
    for (let i = 0; i < 3; i++) k.parts.add({ x: rnd(-50, k.W), y: -20, vx: 80, vy: rnd(900, 1300) * (k.H / 900), s: k.H * 0.03, life: 2,
      draw: (c, p) => { c.strokeStyle = 'rgba(200,220,255,.55)'; c.lineWidth = 1.5 * (k.H / 900); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.s * 0.08, p.y - p.s); c.stroke(); } });
    ctx.fillStyle = 'rgba(30,50,90,.18)'; ctx.fillRect(0, 0, k.W, k.H);
  },
  petals: fall(['🌸', '🌸', '🌺', '🍃'], 0.12, 0.035, 0.7),
  money: fall(['💵', '💸', '💰', '🪙'], 0.18, 0.05, 1.2),
  emojis: rise(['😂', '🤪', '😎', '🥳', '😍', '🤩', '🔥', '💯', '👻', '🦄', '🍕', '👀'], 0.15, 0.05),
  polaroid: (ctx, k) => {
    const b = k.W * 0.05, bb = k.H * 0.14; ctx.fillStyle = '#fbfaf6';
    ctx.fillRect(0, 0, k.W, b); ctx.fillRect(0, 0, b, k.H); ctx.fillRect(k.W - b, 0, b, k.H); ctx.fillRect(0, k.H - bb, k.W, bb);
    ctx.fillStyle = '#2b2b2b'; ctx.font = `600 ${k.H * 0.04}px "Caveat","Fredoka",cursive`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }), k.W / 2, k.H - bb / 2);
  },
  film: (ctx, k) => {
    const b = k.W * 0.09; ctx.fillStyle = '#111'; ctx.fillRect(0, 0, b, k.H); ctx.fillRect(k.W - b, 0, b, k.H);
    const h = b * 0.45, gap = b * 0.9, off = (k.t * 60) % gap; ctx.fillStyle = '#f4f0e6';
    for (let y = -gap + off; y < k.H; y += gap) { ctx.beginPath(); ctx.roundRect(b * 0.28, y, b * 0.44, h, b * 0.08); ctx.roundRect(k.W - b * 0.72, y, b * 0.44, h, b * 0.08); ctx.fill(); }
  },
  neonframe: (ctx, k) => {
    const m = k.W * 0.05; ctx.save(); ctx.lineWidth = k.W * 0.015; ctx.shadowBlur = k.W * 0.05;
    const hue = (k.t * 60) % 360; ctx.shadowColor = ctx.strokeStyle = `hsl(${hue},100%,60%)`;
    ctx.beginPath(); ctx.roundRect(m, m, k.W - 2 * m, k.H - 2 * m, k.W * 0.06); ctx.stroke(); ctx.lineWidth = k.W * 0.005; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore();
  },
  loveframe: (ctx, k) => {
    const n = 14, s = k.W * 0.11;
    for (let i = 0; i < n; i++) { const t = i / n; const sc = 1 + 0.1 * Math.sin(k.t * 4 + i);
      E(ctx, i % 2 ? '💗' : '❤️', t * k.W + s / 2, s * 0.6, s * sc); E(ctx, i % 2 ? '❤️' : '💗', t * k.W + s / 2, k.H - s * 0.6, s * sc); }
  },
};
