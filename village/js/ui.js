// Interface and conversation: one-to-one talks, the town hall majlis, voices, dictation, memory.
'use strict';
(() => {
const V = window.V, G = V.game, AG = V.AGENTS;
const UI = V.ui = {};
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let sample = null, tts = null, dict = null, voiceOn = true;

/* ---------- memory (this browser only) ---------- */
const MEM_KEY = 'fereej-memory-v1';
let mem = { talks: {}, majlis: [] };
try { const m = JSON.parse(localStorage.getItem(MEM_KEY) || 'null'); if (m && m.talks) mem = m; } catch {}
const save = () => { try { mem.majlis = mem.majlis.slice(-60); Object.keys(mem.talks).forEach(k => mem.talks[k] = mem.talks[k].slice(-24)); localStorage.setItem(MEM_KEY, JSON.stringify(mem)); } catch {} };

/* ---------- capabilities ---------- */
UI.caps = (async () => {
  if (!window.claude || !window.claude.use) return;
  const [s, t, d] = await Promise.all(['sample', 'tts', 'dictation'].map(n => window.claude.use(n).catch(() => null)));
  sample = s; tts = t; dict = d;
  if (tts) { tts.onLine(({ id }) => { const f = lineCbs[id]; if (f) { delete lineCbs[id]; f(); } }); tts.onState(({ state }) => { speaking = state === 'speaking'; V.audio?.duck(speaking); refreshMicHint(); }); }
  if (dict) { dict.onPartial(({ text }) => { if (activeInput) activeInput.value = (dictBase + text).trimStart(); armAutoSend(); });
    dict.onFinal(({ text }) => { dictBase += text + ' '; if (activeInput) activeInput.value = dictBase.trimStart(); armAutoSend(); });
    dict.onState(({ state }) => { listening = state === 'listening'; document.querySelectorAll('.mic').forEach(b => b.classList.toggle('on', listening)); if (!listening && pendingSend) { pendingSend = false; activeSend?.(); } }); }
  document.querySelectorAll('.mic').forEach(b => b.hidden = !dict);
  $('voiceBtn').hidden = !tts;
  $('offline').hidden = !!sample;
})();

/* ---------- speech queue: lines appear as they are spoken ---------- */
const lineCbs = {}; let lineId = 0, speaking = false, timerQ = [], timerBusy = false;
function speak(i, text, onStart, onEnd) {
  const a = AG[i];
  if (tts && voiceOn) { const id = 'l' + (++lineId); lineCbs[id] = onStart;
    tts.add([{ text, voice: a.voice, rate: a.rate, id }]).then(() => onEnd && onEnd()).catch(e => { if (lineCbs[id]) { delete lineCbs[id]; onStart(); } onEnd && onEnd(); if (e && e.code === 'not_granted') { tts = null; $('voiceBtn').hidden = true; } });
    return; }
  timerQ.push([text, onStart, onEnd]); pumpTimer();
}
function pumpTimer() { if (timerBusy || !timerQ.length) return; timerBusy = true; const [text, onStart, onEnd] = timerQ.shift(); onStart(); setTimeout(() => { timerBusy = false; onEnd && onEnd(); pumpTimer(); }, 1400 + text.length * 48); }
function hush() { try { tts && tts.stop(); } catch {} timerQ.forEach(([, s]) => s()); timerQ = []; Object.keys(lineCbs).forEach(k => { const f = lineCbs[k]; delete lineCbs[k]; f(); }); }

/* ---------- prompts ---------- */
const WORLD = () => `Fereej Al Nakheel is a small Emirati village of coral-stone houses, wind towers, date palms and a falaj water channel, a living, realistic 3D world. Six AI agents live and work here, each an Emirati man with his own house and craft, and all of them work for the visitor, the person playing, who built this village for their agents:
${AG.map(a => `- ${a.name}, ${a.title} (${a.role} agent). ${a.work} Manner: ${a.voiceNote}`).join('\n')}
They know they are AI agents and are at ease with it; they are also real characters with warmth, humour, opinions and memories of the village. It is ${G.partOfDay()}, ${G.fmtTime()}.`;
const STYLE = `Talk the way people really talk out loud: short spoken sentences, contractions, warmth, the occasional laugh or aside, reacting to what was just said. No lists, no markdown, no headings, no emoji, no stage directions or actions in asterisks. English by default, seasoned lightly and naturally with Emirati Arabic words such as hala, marhaba, yalla, inshallah, mashallah, wallah, ya akhi, zain, khalas, habibi, at most one or two per turn and never forced. If the visitor writes in Arabic, answer in natural Emirati dialect Arabic. Be respectful and genuine, never a caricature. If the visitor asks for real work (an idea, a plan, a draft, some numbers, a bit of code), actually help, briefly and concretely, as spoken words; offer more detail rather than lecturing. Never invent facts about the visitor's real life.`;
const majlisLog = n => mem.majlis.slice(-n).map(l => `${l.who}: ${l.text}`).join('\n');

/* ---------- streaming ---------- */
async function ask(prompt, onText) {
  if (!sample) return null;
  return await sample(prompt, { cache: false, onText: onText ? ({ text }) => onText(text) : undefined });
}

/* ---------- one-to-one talk ---------- */
let talking = null, talkBusy = false, activeInput = null, activeSend = null;
UI.talkTo = i => {
  if (G.meeting.on) { $('mjInput').focus(); return; }
  talking = i; G.startTalk(i); const a = AG[i];
  const pc = $('dlgPortrait'); pc.getContext('2d').clearRect(0, 0, pc.width, pc.height); pc.getContext('2d').drawImage(G.portraits[i], 0, 0, pc.width, pc.height);
  $('dlgName').textContent = a.name; $('dlgTitle').textContent = a.title; $('dlg').style.setProperty('--acc', a.color);
  const hist = mem.talks[a.id] || [];
  const greet = hist.length ? greetAgain(a) : greetFirst(a);
  $('dlgText').textContent = ''; $('dlg').hidden = false; $('hint').hidden = true;
  setActive($('dlgInput'), sendTalk);
  typeLine(greet); speak(i, greet, () => {}, null);
  if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => $('dlgInput').focus(), 50);
};
const greetFirst = a => ({ obaid: 'Hala wallah, welcome to the fereej. Sit, sit. What brings you to my door?', rashid: 'Ah, marhaba! Mind the manuscripts. What would you like me to look into?', saeed: 'Hala! Careful, that gear is still warm. Got something for me to build?', hamad: 'Marhaba, my friend. The light is beautiful today, isn\'t it? What\'s on your mind?', khalid: 'Hala, welcome. Excuse the yarn everywhere. What are we making?', majid: 'Marhaba. Sit, I\'ll do the sums later. What can I price for you today?' })[a.id];
const greetAgain = a => ({ obaid: 'You came back, mashallah. Tell me.', rashid: 'Welcome back. I kept thinking about what we discussed.', saeed: 'Back again? Zain. What are we fixing now?', hamad: 'Ah, you return like the evening breeze. Talk to me.', khalid: 'Hala again. I\'ve been sketching since you left.', majid: 'Welcome back. The numbers missed you. Well, I did.' })[a.id];
let typeTimer = null;
function typeLine(text, keep) { clearInterval(typeTimer); const el = $('dlgText'); if (!keep) el.textContent = ''; let k = 0; const base = keep ? el.textContent : ''; typeTimer = setInterval(() => { k += 2; el.textContent = base + text.slice(0, k); if (!voiceOn || !tts) if (k % 6 === 0) V.audio?.blip(); if (k >= text.length) clearInterval(typeTimer); }, 22); }
async function sendTalk() {
  const inp = $('dlgInput'), text = inp.value.trim(); if (!text || talkBusy || talking == null) return; inp.value = ''; dictBase = '';
  const i = talking, a = AG[i]; mem.talks[a.id] = mem.talks[a.id] || []; const hist = mem.talks[a.id];
  hist.push({ who: 'Visitor', text }); talkBusy = true; $('dlgText').textContent = '…'; G.npcs[i].bubble = null;
  hush();
  const where = G.sceneId() === 'out' ? 'out in the village' : G.sceneId() === 'house' + i ? 'in your own house' : 'indoors';
  const prompt = `${WORLD()}\n\nYou are ${a.name}. You are ${where}, talking one-to-one with the visitor.\n${STYLE}\nReply as ${a.name} only, usually one to three sentences, longer only if they asked for real work.\n${mem.majlis.length ? `Recent words from the town hall majlis, for context:\n${majlisLog(8)}\n` : ''}\nYour conversation with the visitor so far:\n${hist.slice(-16).map(l => `${l.who}: ${l.text}`).join('\n')}\n\nNow say ${a.name}'s reply, words only, no name prefix.`;
  let shown = 0, spoken = 0, full = '';
  const flush = (txt, end) => { // speak finished sentences as they stream in
    const re = /[^.!?؟]*[.!?؟]+["')\]]*\s+/g; let m, upto = spoken; re.lastIndex = spoken; while ((m = re.exec(txt))) upto = re.lastIndex;
    if (end) upto = txt.length; if (upto > spoken && (end || upto - spoken > 60)) { const chunk = txt.slice(spoken, upto).trim(); spoken = upto; if (chunk) speak(i, chunk, () => {}, null); } };
  try {
    const r = await ask(prompt, txt => { full = txt.replace(/^\s*\w+:\s*/, ''); if (full.length > shown) { $('dlgText').textContent = full; shown = full.length; } flush(full, false); });
    if (r === null) full = offline(i, text); else full = (r.text || full).replace(/^\s*\w+:\s*/, '').trim();
    $('dlgText').textContent = full; flush(full, true);
    hist.push({ who: a.name, text: full }); save();
  } catch (e) { const msg = e && e.code === 'rate_limited' ? 'One moment, ya akhi, too many voices at once. Ask me again shortly.' : e && e.code === 'not_granted' ? 'I can only speak here once you allow this page to ask Claude.' : 'Sorry, I lost my words for a moment. Say that again?'; $('dlgText').textContent = msg; }
  talkBusy = false;
}
UI.closeTalk = () => { if (talking == null) return; hush(); G.endTalk(talking); talking = null; $('dlg').hidden = true; try { listening && dict.stop(); } catch {} activeInput = null; document.activeElement?.blur(); };

/* ---------- the majlis ---------- */
let mjBusy = false;
UI.onScene = id => { $('place').textContent = G.sceneName(); if (talking != null) UI.closeTalk(); };
UI.callMeeting = () => { if (G.sceneId() !== 'hall' || G.meeting.on) return; G.callMeeting(); $('mj').hidden = false; G.relayout(); $('mjLog').innerHTML = ''; addLog(null, 'The agents are making their way to the majlis…', true); $('hint').hidden = true; setActive($('mjInput'), sendMajlis); $('mjInput').disabled = true; };
UI.meetingReady = () => {
  $('mjLog').innerHTML = ''; $('mjInput').disabled = false;
  const open = mem.majlis.length ? 'Hala, hala. The majlis is open again. We remember where we left off, so tell us, what\'s on your mind tonight?' : 'Hala wallah, welcome to the majlis. Everyone is here, the coffee is hot. Speak freely, what shall we talk about?';
  say(0, open); mem.majlis.push({ who: 'Obaid', text: open }); save();
  if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => $('mjInput').focus(), 50);
};
function addLog(i, text, sys) { const el = document.createElement('div'); el.className = sys ? 'sys' : i == null ? 'me' : 'ag';
  if (sys) el.textContent = text; else if (i == null) el.innerHTML = `<b>You</b><span>${esc(text)}</span>`;
  else { el.style.setProperty('--acc', AG[i].color); el.innerHTML = `<canvas width="96" height="96"></canvas><div><b>${esc(AG[i].name)}</b><span>${esc(text)}</span></div>`; el.querySelector('canvas').getContext('2d').drawImage(G.portraits[i], 0, 0, 96, 96); }
  const L = $('mjLog'); L.appendChild(el); L.scrollTop = L.scrollHeight; return el; }
function say(i, text) { speak(i, text, () => { G.npcs.forEach((n, k) => { if (k !== i) n.bubble = null; }); G.bubble(i, text, 3 + text.length * .065); G.lookAt(i); addLog(i, text); }, () => { if (!speaking) G.lookAt(null); }); }
async function sendMajlis() {
  const inp = $('mjInput'), text = inp.value.trim(); if (!text || mjBusy || !G.meeting.ready) return; inp.value = ''; dictBase = '';
  hush(); addLog(null, text); mem.majlis.push({ who: 'Visitor', text }); save(); mjBusy = true; $('mjThinking').hidden = false;
  G.npcs.forEach(n => n.chatDots = 3);
  const names = AG.map(a => a.name).join(', ');
  const prompt = `${WORLD()}\n\nScene: an evening majlis in the town hall. All six agents sit on floor cushions around a Sadu rug with the visitor; Obaid chairs it. The visitor speaks to the group.\n${STYLE}\nWrite the next stretch of the conversation as it would really flow: one to four of the agents speak, whoever has the most to add, not always in the same order and not every agent every time. They may build on each other, disagree kindly, tease, ask the visitor a question, or hand over to the one who knows best. Each turn is one to three spoken sentences. If the visitor addresses one agent by name, he answers first.\nFormat: each turn on its own line as NAME: words. Names must be from: ${names}. Nothing else.\n\nThe majlis so far:\n${majlisLog(40)}\n\nContinue from the visitor's last words.`;
  let done = 0; const handle = (raw, end) => { const lines = raw.split('\n'); const ready = end ? lines : lines.slice(0, -1);
    for (let k = done; k < ready.length; k++) { const m = ready[k].match(/^\s*\**\s*([A-Za-z\u0600-\u06FF]+)\s*\**\s*[:：]\s*(.+)$/); if (!m) continue; const i = AG.findIndex(a => a.name.toLowerCase() === m[1].toLowerCase()); if (i < 0) continue; const words = m[2].trim(); if (!words) continue;
      $('mjThinking').hidden = true; say(i, words); mem.majlis.push({ who: AG[i].name, text: words }); }
    done = Math.max(done, ready.length); };
  try { const r = await ask(prompt, raw => handle(raw, false)); if (r === null) offlineMajlis(text).forEach(([i, w]) => { say(i, w); mem.majlis.push({ who: AG[i].name, text: w }); }); else handle(r.text, true); save(); }
  catch (e) { addLog(null, e && e.code === 'rate_limited' ? 'The majlis needs a moment: too many requests. Try again shortly.' : e && e.code === 'not_granted' ? 'The agents can only speak once you allow this page to ask Claude.' : 'The conversation was interrupted. Say that again?', true); }
  mjBusy = false; $('mjThinking').hidden = true; G.npcs.forEach(n => n.chatDots = 0);
}
UI.endMeeting = () => { hush(); const bye = 'Khalas, the majlis is closed. Go in peace, and come back anytime.'; G.bubble(0, bye, 4); G.endMeeting(); $('mj').hidden = true; G.relayout(); activeInput = null; try { listening && dict.stop(); } catch {} };

/* ---------- offline fallback (no Claude here) ---------- */
function offline(i, text) { const a = AG[i]; const lines = { obaid: 'A good question deserves the whole majlis. Bring it to the town hall tonight.', rashid: 'Interesting. I would want to check a few sources before I answer properly.', saeed: 'Yalla, let\'s just build a first version and see what breaks.', hamad: 'There\'s a story in that, I can feel it. Give me a moment to find the words.', khalid: 'I can picture it already: warm colours, clean shapes, nothing extra.', majid: 'Tell me what it costs and what it earns, and I\'ll tell you if it\'s worth it.' }; return lines[a.id] + ' (I can speak properly once this page runs on claude.ai.)'; }
function offlineMajlis() { return [[0, 'Let us hear everyone on this.'], [2, 'I say we build something small first, yalla.'], [1, 'And I say we check what\'s known before we build, ya Saeed.'], [5, 'Fine, but someone tell me the cost. (Live conversation needs this page to run on claude.ai.)']]; }

/* ---------- dictation ---------- */
let listening = false, dictBase = '', pendingSend = false, autoT = null;
function setActive(inp, send) { activeInput = inp; activeSend = send; }
function armAutoSend() { clearTimeout(autoT); autoT = setTimeout(() => { if (listening && activeInput && activeInput.value.trim()) { pendingSend = true; dict.stop().catch(() => {}); } }, 1600); }
function micClick(inp, send) { if (!dict) return; if (listening) { pendingSend = !!inp.value.trim(); dict.stop().catch(() => {}); return; }
  setActive(inp, send); hush(); dictBase = inp.value ? inp.value + ' ' : ''; dict.start().catch(e => { if (e && e.code === 'not_granted') document.querySelectorAll('.mic').forEach(b => b.hidden = true); }); }
function refreshMicHint() { }

/* ---------- interaction hints ---------- */
let hintAct = null;
UI.speaking = () => speaking || timerBusy;
UI.blocking = () => !$('dlg').hidden || !$('mj').hidden || !$('help').hidden || !$('roster').hidden;
UI.interact = () => { if (!$('dlg').hidden || !$('mj').hidden) return; hintAct && hintAct(); };
UI.frame = () => {
  // speech bubbles over agents
  G.npcs.forEach((n, k) => { const el = bubbles[k]; const dots = !n.bubble && n.chatDots > 0 && G.sceneId() === 'out'; const hs = (n.bubble || dots) && n.scene === G.sceneId() && !(talking === k) ? G.headScreen(k) : null;
    if (!hs) { if (!el.hidden) el.hidden = true; return; } const txt = dots ? '· · ·' : n.bubble.text; if (el.dataset.t !== txt) { el.dataset.t = txt; el.querySelector('span').textContent = txt; el.style.setProperty('--acc', AG[k].color); el.classList.toggle('dots', dots); }
    el.hidden = false; let [x, y] = hs; const hw = Math.min(el.offsetWidth / 2, innerWidth / 2 - 8); const ax = Math.max(8 + hw, Math.min(innerWidth - 8 - hw, x)); y = Math.max(el.offsetHeight + 8, y);
    el.style.setProperty('--tail', Math.round(x - ax) + 'px'); el.style.transform = `translate(${Math.round(ax)}px, ${Math.round(y)}px) translate(-50%, -100%)`; });
  $('clock').textContent = G.fmtTime(); $('sun').dataset.night = (G.hour < 6 || G.hour > 19.3) ? '1' : '0';
  if (!G.started || UI.blocking()) { hintAct = null; if (!$('hint').hidden) $('hint').hidden = true; return; }
  let label = null, act = null; const n = G.nearestAgent();
  if (n) { label = `Talk to ${AG[n.i].name}`; act = () => UI.talkTo(n.i); }
  else if (G.sceneId() === 'hall' && !G.meeting.on) { label = 'Call the majlis'; act = UI.callMeeting; }
  else if (G.sceneId() === 'out') { const S = G.scene(), p = G.player; for (const d of S.doors) { const cx = d.x + d.w / 2; if (Math.abs(p.x - cx) < 16 && p.y > d.y && p.y - d.y < 30) { label = d.to === 'hall' ? 'Enter the town hall' : `Enter ${AG[+d.to.slice(5)].name}'s house`; act = () => G.walkTo(cx, d.y + 2, () => { G.player.dir = 1; }); break; } } }
  hintAct = act; const h = $('hint'); if (label) { if (h.dataset.l !== label) { h.dataset.l = label; $('hintText').textContent = label; } h.hidden = false; } else h.hidden = true;
};
let bubbles = [];

/* ---------- roster ---------- */
function renderRoster() { const L = $('rosterList'); L.innerHTML = ''; AG.forEach((a, i) => { const el = document.createElement('div'); el.className = 'card'; el.style.setProperty('--acc', a.color);
  el.innerHTML = `<canvas width="96" height="96"></canvas><div><b>${esc(a.name)}</b><small>${esc(a.title)}</small><span>${esc(G.whereIs(i))}</span></div><button class="btn" type="button">Find</button>`;
  el.querySelector('canvas').getContext('2d').drawImage(G.portraits[i], 0, 0, 96, 96);
  el.querySelector('button').onclick = () => { $('roster').hidden = true; findAgent(i); }; L.appendChild(el); }); }
function findAgent(i) { const n = G.npcs[i], here = G.sceneId();
  if (n.scene === here) { G.walkTo(n.x + 14, n.y + 2, () => UI.talkTo(i)); return; }
  if (here !== 'out') { toast(`${AG[i].name} is ${G.whereIs(i)}. Step outside to find him.`); return; }
  if (n.scene.startsWith('house')) { const d = V.HOUSES[i].door; G.walkTo(d[0], d[1] + 6, () => { G.player.dir = 1; G.player.path = [[d[0], d[1] - 5]]; }); return; }
  if (G.meeting.on) { const d = G.scene().hallDoor; G.walkTo(d[0], d[1] + 6); } }
function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => el.hidden = true, 3200); }
UI.toast = toast;

/* ---------- wiring ---------- */
UI.init = () => {
  const B = $('bubbles'); for (let k = 0; k < AG.length; k++) { const el = document.createElement('div'); el.className = 'bub'; el.hidden = true; el.innerHTML = '<span></span>'; B.appendChild(el); bubbles.push(el); }
  $('dlgForm').addEventListener('submit', e => { e.preventDefault(); sendTalk(); });
  $('mjForm').addEventListener('submit', e => { e.preventDefault(); sendMajlis(); });
  $('dlgClose').onclick = UI.closeTalk; $('mjEnd').onclick = UI.endMeeting;
  $('dlgMic').onclick = () => micClick($('dlgInput'), sendTalk); $('mjMic').onclick = () => micClick($('mjInput'), sendMajlis);
  $('hint').onclick = () => hintAct && hintAct();
  $('soundBtn').onclick = () => { V.audio.setOn(!V.audio.on); $('soundBtn').setAttribute('aria-pressed', V.audio.on); };
  $('musicBtn').onclick = () => { V.audio.setMusic(!V.audio.music); $('musicBtn').setAttribute('aria-pressed', V.audio.music); };
  $('voiceBtn').onclick = () => { voiceOn = !voiceOn; if (!voiceOn) hush(); $('voiceBtn').setAttribute('aria-pressed', voiceOn); };
  $('helpBtn').onclick = () => { $('help').hidden = !$('help').hidden; };
  $('helpClose').onclick = () => $('help').hidden = true;
  $('rosterBtn').onclick = () => { const r = $('roster'); r.hidden = !r.hidden; if (!r.hidden) renderRoster(); };
  $('rosterClose').onclick = () => $('roster').hidden = true;
  $('forget').onclick = () => { mem = { talks: {}, majlis: [] }; save(); toast('The agents have forgotten your past conversations.'); };
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('dlg').hidden) UI.closeTalk(); else if (!$('help').hidden) $('help').hidden = true; else if (!$('roster').hidden) $('roster').hidden = true; } });
  [$('dlgInput'), $('mjInput')].forEach(inp => inp.addEventListener('keydown', e => e.stopPropagation()));
};
})();
