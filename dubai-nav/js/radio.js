// FM tuner: UAE stations at their Dubai frequencies, played from the stations' own live streams.
// Every stream address was read from the station's own player page, or from its network's stream server (see README).
const $ = id => document.getElementById(id), RJ = 'https://stream.radiojar.com/', FUN = 'https://funasia.streamguys1.com/', SHJ = 'https://l3.itworkscdn.net/';
export const STATIONS = [ // MHz, name, what it plays, live stream, the station's own page
  [91.1, 'Tag 91.1', 'Filipino hits', RJ + 'bpv82qebsxquv', 'https://www.tag911.ae/player/'],
  [92.0, 'Dubai 92', 'English, rock and pop', RJ + '6ty5rrkerxquv', 'https://www.dubai92.com/player/'],
  [93.4, 'Radio Shoma', 'Persian music', RJ + 'rzcfw4cbsxquv', 'https://www.radioshoma934.ae/player/'],
  [94.4, 'Sharjah Radio', 'Arabic, talk and culture', SHJ + 'smcradiolive/smcradiolive/icecast.audio', ''],
  [96.7, 'Hit 96.7', 'Malayalam hits', RJ + '3yygc0pwuueuv', 'https://www.hit967.ae/player/'],
  [97.1, 'Emarat FM', 'Arabic, Emirati', 'https://admn-radio-cdn-lb.starzplayarabia.com/out/v1/admn_radio_enc/emarat_fm/emarat_fm_hls_nd/index_emaratfm_audio_enc_ara.m3u8', 'https://www.admn.ae/en/brand/4197611/emarat-fm'],
  [99.0, 'Al Arabiya 99', 'Arabic hits', RJ + 's1mygd1frxquv', 'https://www.99fm.ae/player/'],
  [100.9, 'Al Khaleejiya', 'Khaleeji music', RJ + '5wpf9e4erxquv', 'https://www.1009.ae/player/'],
  [101.6, 'City 1016', 'Bollywood hits', RJ + 'gmwyu8xdrxquv', 'https://www.city1016.ae/player/'],
  [102.7, 'Quran Radio', 'From Sharjah', SHJ + 'smcquranlive/quranradiolive/icecast.audio', ''],
  [103.8, 'Dubai Eye', 'English news, talk and sport', RJ + 'shcthrfbsxquv', 'https://www.dubaieye1038.com/listen/'],
  [104.4, 'Virgin Radio', 'English hits', RJ + 'nhq0vcqwuueuv', 'https://www.virginradiodubai.com/listen/'],
  [104.8, 'Channel 4', 'English hits', 'https://streams.radio.co/sce558c2e6/listen', 'https://www.channel4fm.com/player/'],
  [106.2, 'Big 106.2', 'Bollywood', FUN + 'live4', 'https://big1062.com/'],
  [107.1, 'Luv 107.1', 'English, soft hits', FUN + 'live2', 'https://luv1071.com/'],
].map(([f, name, plays, url, page]) => ({ f, name, plays, url, page }));
const LO = 88, HI = 108, WAIT = 14000;

export class Radio {
  constructor(ui) {
    this.ui = ui; this.f = 104.4; this.vol = .8; this.on = false; this.state = 'off'; this.tries = 0; this.shut = /claude/.test(location.hostname); // artifact pages may not play sound from other sites
    try { const s = JSON.parse(localStorage.getItem('dxb-radio') || '{}'); if (s.f >= LO && s.f <= HI) this.f = s.f; if (s.v >= 0 && s.v <= 1) this.vol = s.v; } catch { }
    const a = this.a = new Audio(); a.preload = 'none'; a.volume = this.vol; this.fixed = Math.abs(a.volume - this.vol) > .01; // iPhone: only the side buttons change volume
    a.addEventListener('playing', () => { if (!this.on) return; clearTimeout(this.t); this.tries = 0; this.set('live'); });
    a.addEventListener('waiting', () => { if (this.on && this.state === 'live') { this.set('wait'); this.watch(); } });
    a.addEventListener('error', () => this.on && this.url && !this.hls && this.fail()); a.addEventListener('ended', () => this.on && this.fail());
    a.addEventListener('pause', () => { if (this.on && this.state === 'live') this.stop(); });
    document.addEventListener('securitypolicyviolation', e => { if (/^(media|connect)/.test(e.effectiveDirective || e.violatedDirective) && this.url && this.on) { this.shut = true; this.halt(); this.on = false; this.set('shut'); } });
    addEventListener('online', () => { if (this.on && this.state === 'fail') { this.tries = 0; this.play(); } });
    $('stations').innerHTML = STATIONS.map((s, i) => `<li><button data-i="${i}"><b>${s.f.toFixed(1)}</b><span>${s.name}<small>${s.plays}</small></span></button></li>`).join('');
    $('stations').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const s = STATIONS[+b.dataset.i]; if (this.on && this.at() === s && this.state !== 'fail') this.stop(); else { this.tune(s.f); this.start(); } });
    $('ticks').innerHTML = Array.from({ length: (HI - LO) * 2 + 1 }, (_, i) => `<i class="${i % 8 ? i % 2 ? 's' : '' : 'l'}" style="left:${i / (HI - LO) * 50}%">${i % 8 ? '' : `<u>${LO + i / 2}</u>`}</i>`).join('') + STATIONS.map(s => `<em style="left:${(s.f - LO) / (HI - LO) * 100}%"></em>`).join('');
    const d = $('dial'); d.addEventListener('input', () => { let f = +d.value; const s = STATIONS.find(s => Math.abs(s.f - f) < .16); this.tune(s ? s.f : f, true); });
    $('seekdn').addEventListener('click', () => this.seek(-1)); $('seekup').addEventListener('click', () => this.seek(1)); $('rplay').addEventListener('click', () => this.on ? this.stop() : this.start());
    $('vol').hidden = this.fixed; const v = $('rvol'); v.value = this.vol; v.addEventListener('input', () => { this.vol = +v.value; this.level(); this.save(); });
    const M = navigator.mediaSession; if (M) for (const [k, f] of [['play', () => this.start()], ['pause', () => this.stop()], ['nexttrack', () => this.seek(1)], ['previoustrack', () => this.seek(-1)]]) try { M.setActionHandler(k, f); } catch { }
    this.show();
  }
  at() { return STATIONS.find(s => Math.abs(s.f - this.f) < .05) || null; }
  save() { try { localStorage.setItem('dxb-radio', JSON.stringify({ f: this.f, v: this.vol })); } catch { } }
  tune(f, drag) { f = Math.round(Math.min(HI, Math.max(LO, f)) * 10) / 10; if (f === this.f) return; this.f = f; this.tries = 0; this.save(); clearTimeout(this.dt); if (this.on) { this.halt(); this.set(this.at() ? 'wait' : 'none'); if (this.at()) this.dt = setTimeout(() => this.on && this.play(), drag ? 380 : 0); } else this.set('off'); }
  seek(d) { const l = d > 0 ? STATIONS.find(s => s.f > this.f + .05) || STATIONS[0] : STATIONS.findLast(s => s.f < this.f - .05) || STATIONS.at(-1); this.tune(l.f); this.start(); }
  start() { clearTimeout(this.dt); this.tries = 0; if (this.shut) { this.set('shut'); return; } this.on = true; this.play(); }
  stop() { this.on = false; clearTimeout(this.dt); this.halt(); this.set('off'); }
  halt() { clearTimeout(this.t); this.url = null; this.turn = (this.turn || 0) + 1; this.hls?.destroy(); this.hls = null; this.a.pause(); this.a.removeAttribute('src'); this.a.load(); }
  watch() { clearTimeout(this.t); this.t = setTimeout(() => this.on && this.state !== 'live' && this.fail(), WAIT); }
  async play() {
    const s = this.at(); this.halt(); if (!s) { this.set('none'); return; } this.set('wait'); this.url = s.url; this.watch(); const n = this.turn, a = this.a, go = () => a.play().catch(e => { if (n !== this.turn || !this.on) return; if (e.name === 'NotAllowedError') this.stop(); else if (e.name !== 'AbortError' && !this.hls && !this.shut) this.fail(); });
    if (!s.url.includes('.m3u8') || a.canPlayType('application/vnd.apple.mpegurl')) { a.src = s.url; go(); return; }
    try { const { default: Hls } = await import('../vendor/hls.light.min.mjs'); if (n !== this.turn) return; if (!Hls.isSupported()) return this.fail(true); const h = this.hls = new Hls({ liveSyncDurationCount: 3 }); h.on(Hls.Events.ERROR, (_, d) => { if (d.fatal && h === this.hls) this.fail(); }); h.on(Hls.Events.MANIFEST_PARSED, go); h.loadSource(s.url); h.attachMedia(a); } catch { if (n === this.turn) this.fail(); }
  }
  fail(final) { if (!this.on || this.shut) return; this.halt(); if (!final && this.tries++ < 2) { this.set('wait'); this.dt = setTimeout(() => this.on && this.play(), 1200 * this.tries); return; } this.set('fail'); } // two quiet retries, then say so
  duck(on) { this.low = on; this.level(); } // softer while the voice gives a direction
  level() { this.a.volume = this.vol * (this.low ? .25 : 1); }
  set(s) { this.state = s; this.show(); }
  menu(open) { $('radio').hidden = !open; $('fm').setAttribute('aria-expanded', open); if (open) { $('stations').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); $('rplay').focus({ preventScroll: true }); } }
  show() {
    const s = this.at(), T = this.f.toFixed(1), say = { off: s ? s.plays : 'No station here', wait: 'Connecting', live: 'Live', none: 'No station here', fail: 'Not answering right now', shut: 'This page can’t play outside audio' }[this.state];
    $('rfreq').textContent = T; $('rname').textContent = s ? s.name : 'Between stations'; $('rstate').textContent = say; $('radio').dataset.state = this.state; const l = $('rlink'); l.hidden = !(s && s.page && (this.state === 'fail' || this.state === 'shut')); if (s) { l.href = s.page || '#'; l.textContent = `Open ${s.name}’s own player`; }
    $('dial').value = this.f; $('dial').setAttribute('aria-valuetext', `${T} megahertz${s ? ', ' + s.name : ''}`); $('needle').style.left = (this.f - LO) / (HI - LO) * 100 + '%'; $('rplay').dataset.on = this.on; $('rplay').setAttribute('aria-label', this.on ? 'Stop radio' : 'Play radio');
    $('fm').dataset.live = this.on; $('fmt').textContent = this.on && s ? T : 'FM'; $('fm').setAttribute('aria-label', this.on && s ? `Radio, ${s.name} ${T}` : 'Radio');
    [...$('stations').querySelectorAll('button')].forEach((b, i) => b.setAttribute('aria-pressed', STATIONS[i] === s));
    const M = navigator.mediaSession; if (M) { M.playbackState = this.on ? 'playing' : 'none'; if (s && this.on && window.MediaMetadata) M.metadata = new MediaMetadata({ title: s.name, artist: `FM ${T}, Dubai` }); }
  }
}
