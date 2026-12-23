// Interface: turn card, trip bar, search, view switcher, labels, voice.
import * as THREE from 'three';
import { clean } from './nav.js';
import { CARS } from './cars.js';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const km = m => m < 950 ? Math.max(0, m < 100 ? Math.round(m / 10) * 10 : Math.round(m / 50) * 50) + ' m' : (m / 1000).toFixed(m < 9950 ? 1 : 0) + ' km';
const A = { // arrow paths in a 48 box
  straight: 'M24 42V8M12 20 24 8l12 12', right: 'M14 42V26q0-8 8-8h16M28 8l10 10-10 10', left: 'M34 42V26q0-8-8-8H10M20 8 10 18l10 10', 'slight-right': 'M16 42V28q0-4 3-7L34 8M20 8h14v14', 'slight-left': 'M32 42V28q0-4-3-7L14 8M28 8H14v14',
  'sharp-right': 'M14 42V10l20 22M36 18v15H21', 'sharp-left': 'M34 42V10L14 32M12 18v15h15', uturn: 'M34 42V20q0-10-10-10T14 20v18M6 30l8 8 8-8', merge: 'M24 6v18M14 14 24 5l10 9M24 24q0 8-10 18M24 24q0 8 10 18',
  'exit-right': 'M16 42V6M16 30q0-10 10-14l10-5M24 8l13 3-4 12', 'exit-left': 'M32 42V6M32 30q0-10-10-14l-10-5M24 8 11 11l4 12', arrive: 'M24 42s13-13 13-23a13 13 0 0 0-26 0c0 10 13 23 13 23zM24 23a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
};
const svg = k => `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${A[k] || A.straight}"/></svg>`;
const TOP = [['DXB Airport, Terminal 3', 'Airport', 55.3595, 25.245], ['DXB Airport, Terminal 1', 'Airport', 55.3526, 25.248], ['Wafi Mall', 'Shopping mall', 55.3188, 25.229], ['Deira City Centre', 'Shopping mall', 55.3315, 25.2512], ['Dubai Festival City', 'Waterfront mall', 55.3525, 25.222], ['Burj Khalifa', 'World’s tallest tower', 55.2726, 25.1957], ['Dubai Marina', 'Waterfront district', 55.1403, 25.0806], ['Burj Al Arab', 'Landmark hotel', 55.1880, 25.1398], ['Museum of the Future', 'Museum', 55.2822, 25.2185], ['Atlantis, The Palm', 'Resort on Palm Jumeirah', 55.1188, 25.1300], ['The Dubai Mall', 'Shopping mall', 55.2805, 25.1985], ['Dubai Frame', 'Observation landmark', 55.2990, 25.2340], ['Ain Dubai', 'Observation wheel', 55.1240, 25.0785], ['Mall of the Emirates', 'Shopping mall', 55.2003, 25.1181], ['Kite Beach', 'Beach', 55.2086, 25.1624], ['DIFC Gate', 'Financial centre', 55.2810, 25.2125], ['JBR, The Beach', 'Beachfront', 55.1323, 25.0777], ['Dubai Hills Mall', 'Shopping mall', 55.2385, 25.1028], ['Souk Madinat Jumeirah', 'Market', 55.1862, 25.1332]];

export class UI {
  constructor(app, data, G) {
    this.app = app; this.G = G; this.top = TOP.map(([name, cat, a, b]) => ({ name, cat, ...app.ll(a, b) }));
    this.places = [...this.top, ...data.places.map(([name, cat, x, z]) => ({ name, cat, x, z }))];
    const st = new Map(); for (const e of G.e) if (!e.link && e.k < 7) { const n = clean(G.names[e.nm]); if (n && !/[\u0600-\u06ff]/.test(n)) { const q = st.get(n); if (!q || e.k < q.k) st.set(n, { name: n, cat: 'Street', k: e.k, e }); } }
    for (const s of st.values()) { const p = G.at(s.e.id, s.e.L / 2); this.places.push({ name: s.name, cat: 'Street', x: p.x, z: p.z }); } for (const p of this.places) p.q = p.name.toLowerCase();
    this.lab = [...this.top.map(t => [t.name, t.x, t.z, { 'Burj Khalifa': 830, 'Burj Al Arab': 322, 'Dubai Frame': 152, 'Museum of the Future': 80, 'Ain Dubai': 262 }[t.name] || 40, 1]), ...data.land.stations.map(s => [s.n + ' station', s.x, s.z, 24, 0]).filter(s => !/[\u0600-\u06ff]/.test(s[0])), ...data.city.labels.filter(l => !/[\u0600-\u06ff]/.test(l[0])).slice(0, 60).map(l => [l[0], l[1], l[2], l[3], 0])];
    const L = $('labels'); this.lab.forEach(l => { const d = document.createElement('div'); d.textContent = l[0]; if (l[4]) d.className = 'big'; d.style.display = 'none'; L.append(d); l.el = d; });
    try { this.recent = JSON.parse(localStorage.getItem('dxb-recent') || '[]').filter(r => r && r.name && isFinite(r.x)); } catch { this.recent = []; }
    const on = (id, f) => $(id).addEventListener('click', f);
    for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => app.setMode(b.dataset.view)); for (const b of document.querySelectorAll('[data-t]')) b.addEventListener('click', () => { app.setTod(b.dataset.t); this.press('[data-t]', b); });
    on('where', () => this.openSearch()); on('close', () => this.closeSearch()); on('end', () => app.endRoute()); on('play', () => this.play()); on('rate', () => { app.simSpeed = { 1: 2, 2: 4, 4: 1 }[app.simSpeed]; $('rate').textContent = app.simSpeed + '×'; });
    on('recenter', () => { Object.assign(app.map, { follow: true, free: false, pitch: 52, d: Math.min(app.map.d, 1300) }); app.orbit.yaw = app.orbit.pitch = 0; app.orbit.dist = 1; });
    on('north', () => { app.map.north = !app.map.north; app.map.free = false; app.map.follow = true; }); on('overview', () => { const r = app.route; if (!r) return; const x = [Math.min(...r.X), Math.max(...r.X)], z = [Math.min(...r.Z), Math.max(...r.Z)]; Object.assign(app.map, { x: (x[0] + x[1]) / 2, z: (z[0] + z[1]) / 2, yaw: -Math.PI / 2, follow: false, d: Math.min(34000, Math.max(900, Math.max(z[1] - z[0], (x[1] - x[0]) / app.cam.aspect) * 1.7)) }); });
    on('zin', () => { app.map.d = Math.max(140, app.map.d * .7); }); on('zout', () => { app.map.d = Math.min(34000, app.map.d / .7); });
    on('voice', () => { this.voice = !this.voice; $('voice').setAttribute('aria-pressed', this.voice); if (this.voice) this.say('Voice guidance on'); else try { speechSynthesis.cancel(); } catch { } }); if (!('speechSynthesis' in window)) $('voice').hidden = true;
    on('go', () => { const o = this.offered; $('offer').hidden = true; this.go(o); }); on('nogo', () => { $('offer').hidden = true; });
    const pol = document.featurePolicy || document.permissionsPolicy; let can = 'geolocation' in navigator && isSecureContext; try { if (pol && !pol.allowsFeature('geolocation')) can = false; if (window.top !== window) can = false; } catch { can = false; } $('gps').hidden = !can;
    on('gps', () => { const a = $('gps').getAttribute('aria-pressed') !== 'true'; $('gps').setAttribute('aria-pressed', a); app.gps(a); });
    $('q').addEventListener('input', () => this.results()); $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const b = $('list').querySelector('button'); b && b.click(); } }); $('search').addEventListener('keydown', e => { if (e.key === 'Escape') this.closeSearch(); });
    $('list').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { this.closeSearch(); this.go(this.shown[+b.dataset.i]); } });
    // what is shown
    const root = document.documentElement; try { this.off = new Set(JSON.parse(localStorage.getItem('dxb-hide') || '[]').filter(k => document.querySelector(`[data-s="${k}"]`))); } catch { this.off = new Set(); }
    const sync = () => { root.dataset.hide = [...this.off].join(' '); for (const b of document.querySelectorAll('[data-s]')) b.setAttribute('aria-checked', !this.off.has(b.dataset.s)); try { localStorage.setItem('dxb-hide', JSON.stringify([...this.off])); } catch { } }; sync();
    for (const b of document.querySelectorAll('[data-s]')) b.addEventListener('click', () => { const k = b.dataset.s; this.off.has(k) ? this.off.delete(k) : this.off.add(k); sync(); });
    // choose your car
    for (const c of CARS) { const b = document.createElement('button'); b.dataset.car = c.id; b.innerHTML = `<b style="background:${c.dot}"></b><span>${c.name}<small>${c.note}</small></span>`; b.addEventListener('click', () => { b.classList.add('busy'); setTimeout(() => { app.setCar(c.id); b.classList.remove('busy'); mark(); this.garage(false); }, 20); }); $('cars').append(b); }
    const mark = () => { for (const b of $('cars').children) b.setAttribute('aria-pressed', b.dataset.car === app.carId); }; mark();
    on('garage', () => this.garage($('cars').hidden));
    on('eye', () => this.menu($('show').hidden)); on('clear', () => this.clear(true));
    this.onMode('reality');
  }
  garage(open) { if (open) this.menu(false); $('cars').hidden = !open; $('garage').setAttribute('aria-expanded', open); if (open) $('cars').querySelector('[aria-pressed=true]')?.focus({ preventScroll: true }); }
  menu(open) { if (open) this.garage(false); $('show').hidden = !open; $('eye').setAttribute('aria-expanded', open); if (open) $('clear').focus({ preventScroll: true }); }
  clear(on) { // everything off: only the view stays
    if (on === !!this.cleared) return; this.cleared = on; this.menu(false); this.garage(false); if (on) { $('offer').hidden = true; if (this.app.mode === 'calm') this.app.setMode('reality'); document.documentElement.dataset.clear = ''; this.toast('Tap the view to bring everything back'); } else { delete document.documentElement.dataset.clear; $('toast').hidden = true; $('eye').focus({ preventScroll: true }); }
  }
  press(sel, b) { for (const x of document.querySelectorAll(sel)) x.setAttribute('aria-pressed', x === b); }
  go(p) { if (!p) return; if (this.app.setDest(p)) { this.recent = [{ name: p.name, cat: p.cat, x: p.x, z: p.z }, ...this.recent.filter(r => r.name !== p.name)].slice(0, 5); try { localStorage.setItem('dxb-recent', JSON.stringify(this.recent)); } catch { } } }
  play() { const a = this.app; if (a.arrived) return; a.playing = !a.playing; }
  openSearch() { $('search').hidden = false; $('q').value = ''; this.results(); $('q').focus(); }
  closeSearch() { $('search').hidden = true; $('where').focus({ preventScroll: true }); }
  results() {
    const q = $('q').value.trim().toLowerCase(), e = this.app.ego; let r; if (!q) r = [...this.recent.map(x => ({ ...x, rec: 1 })), ...this.top.filter(t => !this.recent.some(x => x.name === t.name))];
    else { r = []; for (const p of this.places) { const i = p.q.indexOf(q); if (i < 0) continue; r.push([(i === 0 ? 0 : p.q[i - 1] === ' ' ? 1 : 2.4) + p.q.length * .02 + (p.cat === 'Street' ? .6 : 0) + Math.hypot(p.x - e.x, p.z - e.z) / 24000 - (this.top.includes(p) ? 2 : 0), p]); } r = r.sort((a, b) => a[0] - b[0]).slice(0, 30).map(x => x[1]); }
    this.shown = r; $('list').innerHTML = r.length ? r.map((p, i) => `<li><button data-i="${i}"><b>${esc(p.name)}</b><span>${esc((p.rec ? 'Recent · ' : '') + (p.cat || 'Place'))}</span><i>${km(Math.hypot(p.x - e.x, p.z - e.z))}</i></button></li>`).join('') : '<li class="none">Nothing found in this part of Dubai. Try a street, hotel or mall name.</li>'; $('list').scrollTop = 0;
  }
  nameAt(x, z, n) { let b = null, d = 70; for (const p of this.places) { if (p.cat === 'Street') continue; const q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; b = p; } } if (b) return { name: b.name, cat: b.cat }; const s = clean(this.G.names[this.G.e[n.e].nm]); return { name: s || 'Dropped pin', cat: s ? 'Street' : 'Map location' }; }
  offer(p) { this.offered = p; $('oname').textContent = p.name; $('ocat').textContent = (p.cat || 'Place') + ' · ' + km(Math.hypot(p.x - this.app.ego.x, p.z - this.app.ego.z)); $('offer').hidden = false; }
  toast(t) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(this.tt); this.tt = setTimeout(() => { e.hidden = true; }, 4200); }
  gpsOff() { $('gps').setAttribute('aria-pressed', false); }
  say(t) { if (!this.voice) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-GB'; speechSynthesis.speak(u); } catch { } }
  onMode(m) { this.press('[data-view]', document.querySelector(`[data-view=${m}]`)); $('offer').hidden = true; if (m !== 'map') for (const l of this.lab) l.el.style.display = 'none'; }
  onRoute(r) { $('turn').hidden = !r; $('trip').hidden = !r; this.lm = null; if (r) $('dname').textContent = r.dest.name; }
  arrive(d) { this.say('You have arrived at ' + d.name); this.toast('You have arrived at ' + d.name); }
  tick(a, now) {
    const line = !!a.route && !this.cleared && !this.off.has('line'); if (a.ribbon) a.ribbon.visible = line; a.pin.visible = line;
    const set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; }; set('spd', String(Math.round(a.ego.v * 3.6))); $('play').dataset.on = a.playing; $('play').setAttribute('aria-label', a.playing ? 'Pause drive' : 'Resume drive');
    const r = a.route, p = a.ego.p; $('lim').hidden = !r; if (!r || !p) { set('road', 'Parked'); return; }
    set('lim', String(p.leg.e.sp)); set('road', clean(this.G.names[p.leg.e.nm]) || (p.leg.e.link ? 'Ramp' : 'Local road'));
    const m = r.next(a.ego.s), i = r.man.indexOf(m), d = Math.max(0, m.s - a.ego.s), n = r.man[i + 1]; if (m !== this.lm) { this.lm = m; $('ticon').innerHTML = svg(m.icon); set('ttext', a.arrived ? 'Arrived at ' + m.text : m.arrive ? m.text : (m.verb || '') + m.text); $('then').hidden = !(n && n.s - m.s < 450); if (n) $('then').innerHTML = 'Then ' + svg(n.icon); }
    if (a.arrived) set('ttext', 'Arrived at ' + m.text); set('tdist', a.arrived ? 'Arrived' : km(d));
    const v = Math.max(a.ego.v, 6), near = d < v * 5 + 25, far = d < v * 14 + 60 && d > v * 8; for (const [f, t] of [[near, 'n'], [far, 'f']]) if (f && !m.arrive && !a.said.has(i + t)) { a.said.add(i + t); this.say((t === 'f' ? 'In ' + km(d).replace(' m', ' metres').replace(' km', ' kilometres') + ', ' : '') + (/^(right|left|sharp|slight|uturn)/.test(m.icon) && !/^(Turn|Make|Keep|Toward)/.test(m.text) ? (m.icon === 'uturn' ? 'make a U-turn onto ' : 'turn ' + m.icon.replace('sharp-', '').replace('slight-', 'slightly ') + ' onto ') + m.text : (m.verb || '') + m.text)); }
    if (now - (this.et || 0) > 500) { this.et = now; const t = p.t; const mins = Math.ceil(t / 60), at = new Date(Date.now() + t * 1000); set('eta', at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })); set('mins', mins >= 60 ? Math.floor(mins / 60) + ' h ' + mins % 60 : String(mins)); set('dist', km(r.L - a.ego.s).replace(/ .*/, '')); set('distu', km(r.L - a.ego.s).replace(/.* /, '')); $('done').style.width = (a.ego.s / r.L * 100).toFixed(1) + '%'; }
  }
  labels(a) {
    if (a.mode !== 'map') return; const v = this.v ??= new THREE.Vector3(), c = a.cam, put = []; let n = 0; const max = a.w < 700 ? 9 : 22;
    const L = this.lab.map(l => [l, Math.hypot(l[1] - c.position.x, l[2] - c.position.z) * (l[4] ? .3 : 1)]).sort((p, q) => p[1] - q[1]);
    for (const [l, d] of L) { let s = n < max && d < Math.max(2600, a.map.d * (l[4] ? 3 : 1.5)) && (l[4] || a.map.d < 6000); if (s) { v.set(l[1], l[3] + 6, l[2]).project(c); const x = (v.x + 1) / 2 * a.w, y = (1 - v.y) / 2 * a.h, w = l[0].length * 4 + 14; if (v.z > 1 || x < w || x > a.w - w || y < 60 || y > a.h - 110 || put.some(q => Math.abs(q[0] - x) < q[2] + w && Math.abs(q[1] - y) < 26)) s = false; else { put.push([x, y, w]); n++; l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; } } l.el.style.display = s ? '' : 'none'; }
  }
}
