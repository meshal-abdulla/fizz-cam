import { emo } from './lenses.js';
import { canvasFile, blobFile, shareFile } from './share.js';

const $ = (id) => document.getElementById(id);
const COLORS = ['#ffffff', '#111111', '#ff3b5c', '#ff9f0a', '#ffd60a', '#30d158', '#0ac8ff', '#2f6bff', '#bf5af2', '#ff7ac8', 'rainbow'];
const TEXT_STYLES = ['bar', 'big', 'neon', 'pill'];
const WORDS = ['OMG', 'LOL', 'WOW', 'Love you', 'BFF', 'Vibes', 'Mood', 'Yum!', 'Hello!', 'Good morning', 'Happy birthday!', 'Miss you', 'Hehe', 'Squad', 'Slay', 'Cutie', 'No way!', 'Weekend!'];
const STICKERS = {
  Faces: '😂🤣😍🥰😘😎🤩🥳😜🤪😇🙃😏😴🤯😱🥺😭😡🤠🤡👻💀👽🤖😺🙈',
  Love: '❤️🧡💛💚💙💜🩷🖤🤍💖💕💘💝💋💌😻',
  Party: '🎉🎊🎈🎂🎁🍾🥂🪩🎶🎤🎧🏆🥇👑💎✨⭐🌟💫🔥💯',
  Hands: '👍👎👏🙌🤝✌️🤞🤟🤙👋💪🙏👀👅',
  Animals: '🐶🐱🐰🐻🐼🐨🦁🐯🦊🐸🐵🐧🦄🐝🦋🐢🐬🐳🦖🐙',
  Food: '🍕🍔🍟🌮🍣🍩🍪🍰🧁🍦🍓🍉🍑🥑🍿☕🧋🍹',
  Nature: '🌸🌺🌻🌹🌷🍀🌈☀️🌙⛅❄️⚡🌊🌴🍁🌵',
  Travel: '✈️🚗🏖️🏝️🗽🗼🏔️🎡⛱️🧳📍🌍📸🎬',
};
const seg = (s) => (window.Intl?.Segmenter ? [...new Intl.Segmenter().segment(s)].map((x) => x.segment) : Array.from(s));

export class Editor {
  constructor({ toast, memories, onClose }) {
    this.toast = toast; this.memories = memories; this.onClose = onClose;
    this.root = $('editor'); this.cv = $('edit'); this.ctx = this.cv.getContext('2d'); this.clip = $('clip');
    this.items = []; this.strokes = []; this.hist = [];
    this.mode = 'move'; this.color = '#ffffff'; this.textStyle = 'bar';
    this.isOpen = false;
    this.buildUI(); this.bind();
  }
  // ----- open / close -----
  openPhoto(canvas) {
    this.kind = 'photo'; this.base = canvas;
    this.cv.width = canvas.width; this.cv.height = canvas.height;
    this.items = []; this.strokes = []; this.hist = [];
    this.setMode('move');
    this.root.dataset.kind = 'photo'; this.show(); this.draw();
  }
  openVideo(blob) {
    this.kind = 'video'; this.blob = blob;
    this.clip.src = URL.createObjectURL(blob); this.clip.play().catch(() => {});
    this.root.dataset.kind = 'video'; this.show();
  }
  show() { this.root.hidden = false; this.isOpen = true; requestAnimationFrame(() => this.root.classList.add('on')); }
  close() {
    this.root.classList.remove('on'); this.isOpen = false;
    $('stickers').hidden = true; $('textbox').hidden = true;
    setTimeout(() => { this.root.hidden = true; if (this.clip.src) { URL.revokeObjectURL(this.clip.src); this.clip.removeAttribute('src'); this.clip.load(); } }, 250);
    this.onClose?.();
  }
  file() { return this.kind === 'video' ? blobFile(this.blob) : canvasFile(this.cv); }

  // ----- UI -----
  buildUI() {
    $('palette').innerHTML = COLORS.map((c) => `<button data-c="${c}" style="background:${c === 'rainbow' ? 'conic-gradient(red,yellow,lime,cyan,blue,magenta,red)' : c}" aria-label="colour ${c}"></button>`).join('');
    $('tcolors').innerHTML = $('palette').innerHTML;
    $('sgrid').innerHTML = `<h3>Words</h3><div class="words">${WORDS.map((w) => `<button data-w="${w}">${w}</button>`).join('')}<button data-w="@time">${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</button><button data-w="@date">${new Date().toLocaleDateString(undefined, { weekday: 'long' })}</button></div>`
      + Object.entries(STICKERS).map(([k, v]) => `<h3>${k}</h3><div class="emojis">${seg(v).map((e) => `<button data-e="${e}">${e}</button>`).join('')}</div>`).join('');
  }
  bind() {
    $('eclose').onclick = () => this.close();
    $('tundo').onclick = () => this.undo();
    $('tpen').onclick = () => this.setMode(this.mode === 'draw' ? 'move' : 'draw');
    $('ttext').onclick = () => this.editText(null);
    $('tsticker').onclick = () => { this.setMode('move'); $('stickers').hidden = false; };
    $('sclose').onclick = () => ($('stickers').hidden = true);
    $('palette').onclick = (e) => { const b = e.target.closest('button'); if (b) this.setColor(b.dataset.c); };
    $('tcolors').onclick = (e) => { const b = e.target.closest('button'); if (b) { this.setColor(b.dataset.c); this.previewText(); } };
    $('tstyle').onclick = () => { this.textStyle = TEXT_STYLES[(TEXT_STYLES.indexOf(this.textStyle) + 1) % TEXT_STYLES.length]; this.previewText(); };
    $('tdone').onclick = () => this.commitText();
    $('tinput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.commitText(); } });
    $('tinput').addEventListener('input', () => this.previewText());
    $('sgrid').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      this.push();
      const W = this.cv.width, H = this.cv.height, x = W / 2 + (Math.random() - 0.5) * W * 0.2, y = H * 0.4 + (Math.random() - 0.5) * H * 0.15;
      if (b.dataset.e) this.items.push({ k: 'emoji', ch: b.dataset.e, x, y, s: W * 0.3, r: (Math.random() - 0.5) * 0.4 });
      else {
        let t = b.dataset.w;
        if (t === '@time') t = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        if (t === '@date') t = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
        const pal = ['#ff3b5c', '#ffd60a', '#30d158', '#0ac8ff', '#bf5af2', '#ff9f0a', '#ff7ac8'];
        this.items.push({ k: 'text', text: t, st: Math.random() < 0.5 ? 'big' : 'neon', c: pal[(Math.random() * pal.length) | 0], x, y, s: 1.3, r: (Math.random() - 0.5) * 0.3 });
      }
      $('stickers').hidden = true; this.draw();
    };
    $('esave').onclick = () => this.save();
    $('eshare').onclick = () => shareFile(this.file(), this.toast);
    $('ewa').onclick = () => { this.toast('Pick WhatsApp in the share menu'); shareFile(this.file(), this.toast, 'whatsapp'); };

    // gestures
    const P = new Map(); let g = null;
    const pt = (e) => {
      const r = this.cv.getBoundingClientRect(), W = this.cv.width, H = this.cv.height;
      const k = Math.min(r.width / W, r.height / H), ox = r.left + (r.width - W * k) / 2, oy = r.top + (r.height - H * k) / 2;
      return { x: (e.clientX - ox) / k, y: (e.clientY - oy) / k };
    };
    this.cv.addEventListener('pointerdown', (e) => {
      if (this.kind !== 'photo') return;
      this.cv.setPointerCapture(e.pointerId);
      const p = pt(e); P.set(e.pointerId, p);
      if (this.mode === 'draw') {
        if (P.size === 1) { this.push(); this.strokes.push({ c: this.color, w: this.cv.height * 0.009, pts: [p] }); g = { draw: true }; }
        return;
      }
      if (P.size === 1) {
        const it = this.hit(p);
        g = it ? { it, sx: p.x, sy: p.y, ox: it.x, oy: it.y, moved: false, pushed: false } : null;
      } else if (P.size === 2 && g?.it) {
        const [a, b] = [...P.values()];
        g.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), s: g.it.s, r: g.it.r, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, ox: g.it.x, oy: g.it.y };
      }
    });
    this.cv.addEventListener('pointermove', (e) => {
      if (!P.has(e.pointerId) || !g) return;
      const p = pt(e); P.set(e.pointerId, p);
      if (g.draw) { const s = this.strokes[this.strokes.length - 1]; s.pts.push(p); this.draw(); return; }
      const it = g.it;
      if (!g.pushed) { this.push(); g.pushed = true; this.items.splice(this.items.indexOf(it), 1); this.items.push(it); }
      if (g.pinch && P.size >= 2) {
        const [a, b] = [...P.values()], q = g.pinch;
        it.s = q.s * Math.hypot(a.x - b.x, a.y - b.y) / q.d;
        if (it.k === 'emoji') it.s = Math.max(20, it.s); else it.s = Math.max(0.3, Math.min(6, it.s));
        if (!(it.k === 'text' && it.st === 'bar')) it.r = q.r + Math.atan2(b.y - a.y, b.x - a.x) - q.a;
        it.x = q.ox + (a.x + b.x) / 2 - q.cx; it.y = q.oy + (a.y + b.y) / 2 - q.cy;
      } else if (!g.pinch) {
        if (Math.hypot(p.x - g.sx, p.y - g.sy) > 8) g.moved = true;
        it.x = g.ox + p.x - g.sx; it.y = g.oy + p.y - g.sy;
        this.root.classList.add('dragging');
        const tr = $('trash').getBoundingClientRect();
        g.overTrash = e.clientX > tr.left - 20 && e.clientX < tr.right + 20 && e.clientY > tr.top - 20 && e.clientY < tr.bottom + 20;
        $('trash').classList.toggle('hot', g.overTrash);
      }
      this.draw();
    });
    const end = (e) => {
      if (!P.has(e.pointerId)) return;
      P.delete(e.pointerId);
      if (g?.draw) { if (!P.size) g = null; return; }
      if (g && P.size === 0) {
        if (g.overTrash) { this.items.splice(this.items.indexOf(g.it), 1); this.toast('Deleted'); }
        else if (!g.moved && !g.pinch && g.it.k === 'text') this.editText(g.it);
        g = null; this.root.classList.remove('dragging'); $('trash').classList.remove('hot'); this.draw();
      } else if (g && P.size === 1) { g.pinch = null; const p = [...P.values()][0]; g.sx = p.x; g.sy = p.y; g.ox = g.it.x; g.oy = g.it.y; g.moved = true; }
    };
    this.cv.addEventListener('pointerup', end); this.cv.addEventListener('pointercancel', end);
  }
  setMode(m) { this.mode = m; $('tpen').classList.toggle('on', m === 'draw'); $('palette').hidden = m !== 'draw'; }
  setColor(c) { this.color = c; document.querySelectorAll('#palette button,#tcolors button').forEach((b) => b.classList.toggle('on', b.dataset.c === c)); }
  push() { this.hist.push(JSON.stringify({ i: this.items, s: this.strokes })); if (this.hist.length > 50) this.hist.shift(); }
  undo() { const h = this.hist.pop(); if (!h) return this.toast('Nothing to undo'); const o = JSON.parse(h); this.items = o.i; this.strokes = o.s; this.draw(); }

  // ----- text -----
  editText(it) {
    this.setMode('move'); this.editing = it;
    if (it) { this.textStyle = it.st; this.setColor(it.c); } else if (this.color === '#111111') this.setColor('#ffffff');
    $('tinput').value = it ? it.text : '';
    $('textbox').hidden = false; this.previewText();
    setTimeout(() => $('tinput').focus(), 30);
  }
  previewText() {
    const el = $('tinput'), st = this.textStyle, c = this.color === 'rainbow' ? '#ff7ac8' : this.color;
    el.className = 'ts-' + st; el.style.setProperty('--c', c);
    $('tstyle').textContent = { bar: 'Bar', big: 'Bold', neon: 'Neon', pill: 'Bubble' }[st];
  }
  commitText() {
    const text = $('tinput').value.trim(); $('tinput').blur(); $('textbox').hidden = true;
    const it = this.editing; this.editing = null;
    this.push();
    if (!text) { if (it) this.items.splice(this.items.indexOf(it), 1); this.draw(); return; }
    const c = this.color === 'rainbow' ? '#ff7ac8' : this.color;
    if (it) Object.assign(it, { text, st: this.textStyle, c });
    else this.items.push({ k: 'text', text, st: this.textStyle, c, x: this.cv.width / 2, y: this.cv.height * 0.62, s: 1, r: 0 });
    this.draw();
  }

  // ----- render -----
  fontPx(it) { return this.cv.height * 0.034 * (it.st === 'bar' ? 1 : it.s * 1.4); }
  measure(it) {
    const ctx = this.ctx, fs = this.fontPx(it);
    ctx.font = `${it.st === 'bar' ? 600 : 700} ${fs}px Fredoka, system-ui, sans-serif`;
    return { w: ctx.measureText(it.text).width, h: fs, fs };
  }
  hit(p) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.k === 'text' && it.st === 'bar') { const h = this.fontPx(it) * 1.7; if (Math.abs(p.y - it.y) < h / 2 + 10) return it; continue; }
      const c = Math.cos(-it.r), s = Math.sin(-it.r), dx = p.x - it.x, dy = p.y - it.y;
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      let hw, hh;
      if (it.k === 'emoji') hw = hh = it.s / 2; else { const m = this.measure(it); hw = m.w / 2 + m.fs * 0.5; hh = m.fs * 0.9; }
      if (Math.abs(lx) < hw + 12 && Math.abs(ly) < hh + 12) return it;
    }
    return null;
  }
  draw() {
    if (this.kind !== 'photo') return;
    const ctx = this.ctx, W = this.cv.width, H = this.cv.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    ctx.drawImage(this.base, 0, 0);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const s of this.strokes) {
      if (s.pts.length < 2) { const p = s.pts[0]; ctx.fillStyle = s.c === 'rainbow' ? '#ff3b5c' : s.c; ctx.beginPath(); ctx.arc(p.x, p.y, s.w / 2, 0, 7); ctx.fill(); continue; }
      ctx.lineWidth = s.w;
      if (s.c === 'rainbow') {
        for (let i = 1; i < s.pts.length; i++) { ctx.strokeStyle = `hsl(${(i * 6) % 360},100%,60%)`; ctx.beginPath(); ctx.moveTo(s.pts[i - 1].x, s.pts[i - 1].y); ctx.lineTo(s.pts[i].x, s.pts[i].y); ctx.stroke(); }
      } else {
        ctx.strokeStyle = s.c; ctx.beginPath(); ctx.moveTo(s.pts[0].x, s.pts[0].y);
        for (let i = 1; i < s.pts.length - 1; i++) { const a = s.pts[i], b = s.pts[i + 1]; ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2); }
        const l = s.pts[s.pts.length - 1]; ctx.lineTo(l.x, l.y); ctx.stroke();
      }
    }
    for (const it of this.items) {
      ctx.save();
      if (it.k === 'emoji') { ctx.translate(it.x, it.y); ctx.rotate(it.r); ctx.drawImage(emo(it.ch), -it.s / 2, -it.s / 2, it.s, it.s); }
      else this.drawText(it, W);
      ctx.restore();
    }
  }
  drawText(it, W) {
    const ctx = this.ctx, m = this.measure(it), fs = m.fs;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (it.st === 'bar') {
      const h = fs * 1.7; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, it.y - h / 2, W, h);
      ctx.fillStyle = it.c === '#111111' ? '#fff' : it.c; ctx.fillText(it.text, W / 2, it.y + fs * 0.05); return;
    }
    ctx.translate(it.x, it.y); ctx.rotate(it.r);
    if (it.st === 'big') {
      ctx.lineWidth = fs * 0.16; ctx.strokeStyle = it.c === '#111111' ? '#fff' : '#111'; ctx.strokeText(it.text, 0, 0); ctx.fillStyle = it.c; ctx.fillText(it.text, 0, 0);
    } else if (it.st === 'neon') {
      ctx.shadowColor = it.c; ctx.shadowBlur = fs * 0.6; ctx.lineWidth = fs * 0.08; ctx.strokeStyle = it.c; ctx.strokeText(it.text, 0, 0); ctx.fillStyle = '#fff'; ctx.fillText(it.text, 0, 0); ctx.shadowBlur = fs * 0.3; ctx.fillText(it.text, 0, 0);
    } else {
      const pw = m.w + fs, ph = fs * 1.5; ctx.fillStyle = it.c; ctx.beginPath(); ctx.roundRect(-pw / 2, -ph / 2, pw, ph, ph / 2); ctx.fill();
      const light = ['#ffffff', '#ffd60a', '#30d158', '#0ac8ff', '#ff9f0a'].includes(it.c);
      ctx.fillStyle = light ? '#111' : '#fff'; ctx.fillText(it.text, 0, fs * 0.05);
    }
  }

  async save() {
    const f = this.file();
    await this.memories.add(f);
    this.toast('Saved to Memories');
    $('esave').classList.add('done'); setTimeout(() => $('esave').classList.remove('done'), 1200);
  }
}
