// Ambient sound, all synthesized: desert wind, water, birdsong, night crickets, footsteps,
// and sparse plucked-string phrases in maqam Hijaz with a soft frame drum.
'use strict';
(() => {
const V = window.V, A = V.audio = { on: true, music: true };
let ac = null, master, bus, windG, waterG, nightG, musicG, noiseBuf, nextPhrase = 3, ksCache = {};
A.init = () => {
  if (ac) { ac.resume?.(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = ac.createGain(); master.gain.value = A.on ? .9 : 0; master.connect(ac.destination);
  bus = ac.createGain(); bus.gain.value = 1; bus.connect(master);
  const n = ac.sampleRate * 3; noiseBuf = ac.createBuffer(1, n, ac.sampleRate); const d = noiseBuf.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b = b * .97 + w * .03; d[i] = w * .4 + b * 3; }
  const loopNoise = () => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s; };
  // wind
  { const s = loopNoise(), f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .6; windG = ac.createGain(); windG.gain.value = 0; s.connect(f); f.connect(windG); windG.connect(bus);
    const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .07; lg.gain.value = 180; lfo.connect(lg); lg.connect(f.frequency); lfo.start(); }
  // water
  { const s = loopNoise(), f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1600; const f2 = ac.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 3200; f2.gain.value = 6; waterG = ac.createGain(); waterG.gain.value = 0; s.connect(f); f.connect(f2); f2.connect(waterG); waterG.connect(bus); }
  // crickets
  { const o = ac.createOscillator(); o.frequency.value = 4400; const g = ac.createGain(); g.gain.value = 0; const lfo = ac.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 13; const lg = ac.createGain(); lg.gain.value = .5; lfo.connect(lg); lg.connect(g.gain);
    const lfo2 = ac.createOscillator(); lfo2.frequency.value = .6; const lg2 = ac.createGain(); lg2.gain.value = .5; lfo2.connect(lg2); lg2.connect(g.gain);
    nightG = ac.createGain(); nightG.gain.value = 0; o.connect(g); g.connect(nightG); nightG.connect(bus); o.start(); lfo.start(); lfo2.start(); }
  musicG = ac.createGain(); musicG.gain.value = A.music ? .55 : 0;
  // a small room reverb for the music
  const conv = ac.createConvolver(), len = ac.sampleRate * 2.2, ir = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) * .5; } conv.buffer = ir;
  const wet = ac.createGain(); wet.gain.value = .35; musicG.connect(bus); musicG.connect(conv); conv.connect(wet); wet.connect(bus);
};
const now = () => ac.currentTime;
function ks(freq) {
  const key = freq.toFixed(1); if (ksCache[key]) return ksCache[key];
  const sr = ac.sampleRate, N = Math.round(sr / freq), len = Math.floor(sr * 2.4), buf = ac.createBuffer(1, len, sr), d = buf.getChannelData(0), r = new Float32Array(N);
  for (let i = 0; i < N; i++) r[i] = Math.random() * 2 - 1; let p = 0, prev = 0;
  for (let i = 0; i < len; i++) { const v = r[p], nx = r[(p + 1) % N]; const o = (v + nx) * .5 * .9965; r[p] = o; d[i] = v * .6 + prev * .1; prev = v; p = (p + 1) % N; }
  return ksCache[key] = buf;
}
function pluck(freq, t, vol = .3, pan = 0) { const s = ac.createBufferSource(); s.buffer = ks(freq); const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + 2.3); const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
  const pn = ac.createStereoPanner ? ac.createStereoPanner() : null; s.connect(f); f.connect(g); if (pn) { pn.pan.value = pan; g.connect(pn); pn.connect(musicG); } else g.connect(musicG); s.start(t); s.stop(t + 2.4); }
function drum(t, low, vol = .25) { if (low) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(52, t + .18); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .35); o.connect(g); g.connect(musicG); o.start(t); o.stop(t + .4); }
  else { const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 1.2; const g = ac.createGain(); g.gain.setValueAtTime(vol * .5, t); g.gain.exponentialRampToValueAtTime(.001, t + .08); s.connect(f); f.connect(g); g.connect(musicG); s.start(t, Math.random()); s.stop(t + .1); } }
// maqam Hijaz on D
const HIJAZ = [146.83, 155.56, 185, 196, 220, 233.08, 261.63, 293.66, 311.13, 369.99, 392, 440, 466.16, 523.25, 587.33];
let deg = 7;
function phrase(nf) {
  const t0 = now() + .05, beat = nf > .5 ? .42 : .34, n = 5 + Math.random() * 7 | 0; let t = t0;
  pluck(HIJAZ[0], t0, .16, -.3); pluck(HIJAZ[4], t0 + .02, .08, -.3);
  for (let i = 0; i < n; i++) { deg += [-2, -1, -1, 1, 1, 2, 0][Math.random() * 7 | 0]; deg = Math.max(4, Math.min(HIJAZ.length - 1, deg)); const dur = [1, 1, .5, .5, 1.5, 2][Math.random() * 6 | 0] * beat;
    pluck(HIJAZ[deg], t, .22 + Math.random() * .08, .15); if (Math.random() < .25 && dur >= beat) pluck(HIJAZ[deg], t + dur * .5, .12, .15); t += dur; }
  if (i_ending()) pluck(HIJAZ[7], t, .2, 0);
  if (Math.random() < .7) { const pat = [1, 0, 0, 1, 0, 0, 1, 0], L = Math.floor((t - t0) / (beat / 2)); for (let k = 0; k < L; k++) if (pat[k % 8] || Math.random() < .25) drum(t0 + k * beat / 2, pat[k % 8] && k % 8 === 0, .18); }
  return t - t0;
}
const i_ending = () => Math.random() < .6;
function chirp(t, base) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * 1.5, t + .06); o.frequency.exponentialRampToValueAtTime(base * .9, t + .1); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + .12); o.connect(g); g.connect(bus); o.start(t); o.stop(t + .15); }
let birdT = 2;
A.tick = (dt, S, player, nf) => {
  if (!ac || !windG) return; const T = now(), k = .05;
  const out = S.outdoor;
  windG.gain.setTargetAtTime(out ? .06 + nf * .02 : .012, T, .5);
  let wd = 1e9; if (out && S.dF) { const x = player.x | 0, y = player.y | 0; wd = S.dF[y * S.w + x] ?? 1e9; const f = S.fountain; wd = Math.min(wd, Math.hypot(player.x - f[0], player.y - f[1]) - 20); const p = S.pond; wd = Math.min(wd, Math.hypot((player.x - p[0]) / p[2], (player.y - p[1]) / p[3]) * 80 - 80); }
  waterG.gain.setTargetAtTime(out ? Math.max(0, .07 * (1 - wd / 140)) : 0, T, .3);
  nightG.gain.setTargetAtTime(out ? nf * .018 : nf * .004, T, 1);
  birdT -= dt; if (birdT < 0) { birdT = 1.5 + Math.random() * 5; if (out && nf < .5) { const b = 2600 + Math.random() * 1800, c = 2 + Math.random() * 3 | 0; for (let i = 0; i < c; i++) chirp(T + i * .13, b * (1 + (Math.random() - .5) * .1)); } }
  nextPhrase -= dt; if (nextPhrase < 0 && A.music && !A.hush) { const d = phrase(nf); nextPhrase = d + 2.5 + Math.random() * 5; }
};
A.step = (out) => { if (!ac || !A.on) return; const t = now(), s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = out ? 900 : 1600; const g = ac.createGain(); g.gain.setValueAtTime(out ? .07 : .05, t); g.gain.exponentialRampToValueAtTime(.001, t + .07); s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random() * 2); s.stop(t + .08); };
A.door = () => { if (!ac) return; const t = now(); drum(t, true, .5); const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(180, t); o.frequency.linearRampToValueAtTime(120, t + .35); const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 4; g.gain.setValueAtTime(.025, t); g.gain.exponentialRampToValueAtTime(.001, t + .4); o.connect(f); f.connect(g); g.connect(bus); o.start(t); o.stop(t + .45); };
A.flap = () => { if (!ac) return; const t = now(); for (let i = 0; i < 6; i++) { const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; const g = ac.createGain(); g.gain.setValueAtTime(.05, t + i * .06); g.gain.exponentialRampToValueAtTime(.001, t + i * .06 + .05); s.connect(f); f.connect(g); g.connect(bus); s.start(t + i * .06, Math.random()); s.stop(t + i * .06 + .06); } };
A.gather = () => { if (!ac) return; const t = now(); [7, 9, 11, 14].forEach((d, i) => pluck(HIJAZ[d], t + i * .18, .25)); };
A.blip = () => { if (!ac || !A.on) return; const t = now(), o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = 520 + Math.random() * 60; g.gain.setValueAtTime(.012, t); g.gain.exponentialRampToValueAtTime(.001, t + .04); o.connect(g); g.connect(bus); o.start(t); o.stop(t + .05); };
A.setOn = v => { A.on = v; if (master) master.gain.setTargetAtTime(v ? .9 : 0, now(), .1); };
A.setMusic = v => { A.music = v; if (musicG) musicG.gain.setTargetAtTime(v ? .55 : 0, now(), .2); };
A.duck = v => { if (musicG) musicG.gain.setTargetAtTime(A.music ? (v ? .18 : .55) : 0, now(), .3); };
// a sheep's bleat or a goat's: a buzzy, wavering voice; and a horse's soft snort
A.bleat = (vol = .2, goat = false) => { if (!ac || !A.on || vol < .01) return; const t = now(), o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain(), f = ac.createBiquadFilter();
  const f0 = (goat ? 420 : 300) + Math.random() * 90; o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * .86, t + .65); lfo.frequency.value = 12 + Math.random() * 5; lg.gain.value = f0 * .07; lfo.connect(lg); lg.connect(o.frequency);
  f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 1.6; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .06); g.gain.setValueAtTime(vol * .8, t + .45); g.gain.exponentialRampToValueAtTime(.001, t + .75);
  o.connect(f); f.connect(g); g.connect(bus); o.start(t); lfo.start(t); o.stop(t + .8); lfo.stop(t + .8); };
A.snort = (vol = .2) => { if (!ac || !A.on || vol < .01) return; const t = now(), s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = .8; const g = ac.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .04); g.gain.exponentialRampToValueAtTime(.001, t + .5); s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random() * 2); s.stop(t + .55); };
})();
