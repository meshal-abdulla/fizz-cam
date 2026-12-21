// 3D Emirati men: kandura, ghutra, agal, beard and bisht, with walking, sitting and talking motion.
'use strict';
(() => {
const V = window.V, T = THREE;
const mats = {};
const mat = (key, make) => mats[key] || (mats[key] = make());
const std = o => new T.MeshStandardMaterial(o);
const lathe = (pts, seg = 28, ps = 0, pl = Math.PI * 2) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), seg, ps, pl);
function shadowAll(o) { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); }

function bishtTex(hex) { V.prompt('a wool bisht cloak in ' + hex + ' with a hand-stitched gold zari border along its front edges');
  const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d'); x.fillStyle = hex; x.fillRect(0, 0, 256, 32);
  for (let i = 0; i < 256; i += 2) { x.fillStyle = `rgba(0,0,0,${Math.random() * .08})`; x.fillRect(i, 0, 1, 32); }
  const g = (a, b) => { const gr = x.createLinearGradient(a, 0, b, 0); gr.addColorStop(0, '#f2cf7a'); gr.addColorStop(.5, '#c99a3e'); gr.addColorStop(1, '#f2cf7a'); x.fillStyle = gr; x.fillRect(a, 0, b - a, 32); };
  g(0, 12); g(244, 256); const t = V.tex(c, true, false); return t; }

V.Man = class {
  constructor(look, name) {
    V.prompt(`${name}, an Emirati man in a ${look.desc}, modelled for the village`);
    this.look = look; const root = this.root = new T.Group(), body = this.body = new T.Group(); root.add(body);
    const TX = V.TEX;
    const cloth = mat('k' + look.kandura, () => std({ color: look.kandura, roughness: .82, normalMap: TX.cloth.normalMap, normalScale: new T.Vector2(.6, .6) }));
    const skin = mat('s' + look.skin, () => std({ color: look.skin, roughness: .62 }));
    const hair = mat('h' + look.beardCol, () => std({ color: look.beardCol, roughness: .95 }));
    const ghutraM = look.ghutra === 'red' ? mat('gred', () => { const t = TX.check.map.clone(); t.needsUpdate = true; t.repeat.set(5, 2); return std({ map: t, roughness: .85, side: T.DoubleSide }); })
      : mat('gwhite', () => std({ color: '#f5f1ea', roughness: .8, normalMap: TX.cloth.normalMap, normalScale: new T.Vector2(.5, .5), side: T.DoubleSide }));
    const agalM = mat('agal', () => std({ color: '#1e1719', roughness: .45 }));
    const dark = mat('dark', () => std({ color: '#1c1414', roughness: .4 }));
    const eyeW = mat('eyeW', () => std({ color: '#efe6da', roughness: .3 }));
    const lip = mat('lip' + look.skin, () => std({ color: new T.Color(look.skin).multiplyScalar(.72), roughness: .5 }));
    const sandal = mat('sandal', () => std({ color: '#4a3020', roughness: .7 }));
    // kandura
    const kand = new T.Mesh(lathe([[0, .04], [.25, .04], [.252, .09], [.236, .35], [.214, .7], [.2, .95], [.204, 1.15], [.214, 1.3], [.198, 1.38], [.13, 1.44], [.06, 1.47], [0, 1.48]]), cloth);
    kand.scale.z = .78; body.add(kand);
    const tassel = new T.Mesh(new T.CylinderGeometry(.008, .008, .26, 6), mat('tas' + look.kandura, () => std({ color: new T.Color(look.kandura).multiplyScalar(.85), roughness: .8 }))); tassel.position.set(0, 1.27, .172); tassel.rotation.x = -.08; body.add(tassel);
    const bead = new T.Mesh(new T.SphereGeometry(.018, 10, 8), tassel.material); bead.position.set(0, 1.13, .183); bead.scale.y = 1.6; body.add(bead);
    const collar = new T.Mesh(new T.TorusGeometry(.07, .012, 6, 20), cloth); collar.rotation.x = Math.PI / 2; collar.position.y = 1.46; collar.scale.y = .8; body.add(collar);
    this.lap = new T.Mesh(new T.SphereGeometry(1, 24, 12), cloth); this.lap.scale.set(.42, .15, .4); this.lap.position.set(0, .86, .14); this.lap.visible = false; body.add(this.lap);
    // bisht
    if (look.bisht) { const bm = mat('b' + look.bisht, () => std({ map: bishtTex(look.bisht), roughness: .9, side: T.DoubleSide }));
      const b = new T.Mesh(lathe([[.17, 1.43], [.236, 1.37], [.255, 1.2], [.268, .7], [.292, .12], [.3, .07]], 28, .48, Math.PI * 2 - .96), bm); b.scale.z = .82; body.add(b); }
    // arms
    const armM = look.bisht ? mats['b' + look.bisht] : cloth;
    this.arms = [-1, 1].map(s => { const p = new T.Group(); p.position.set(s * .205, 1.34, 0); const sl = new T.Mesh(new T.CylinderGeometry(.054, .07, .56, 12), look.bisht ? cloth : cloth); sl.position.y = -.28; p.add(sl);
      if (look.bisht) { const cape = new T.Mesh(new T.CylinderGeometry(.075, .1, .5, 12, 1, true), armM); cape.position.y = -.24; p.add(cape); }
      const hand = new T.Mesh(new T.SphereGeometry(.043, 12, 10), skin); hand.scale.set(.78, 1.05, .62); hand.position.y = -.6; p.add(hand); p.rotation.z = s * .07; body.add(p); return p; });
    // head
    const head = this.head = new T.Group(); head.position.y = 1.47; body.add(head);
    const neck = new T.Mesh(new T.CylinderGeometry(.048, .055, .1, 12), skin); neck.position.y = .02; head.add(neck);
    const skull = new T.Mesh(new T.SphereGeometry(.1, 28, 20), skin); skull.scale.set(.9, 1.1, .98); skull.position.y = .13; head.add(skull);
    [-1, 1].forEach(s => { const e = new T.Mesh(new T.SphereGeometry(.0135, 10, 8), eyeW); e.position.set(s * .034, .15, .086); e.scale.z = .5; head.add(e);
      const ir = new T.Mesh(new T.SphereGeometry(.0085, 10, 8), dark); ir.position.set(s * .034, .15, .092); ir.scale.z = .5; head.add(ir);
      const br = new T.Mesh(new T.BoxGeometry(.036, .008, .012), hair); br.position.set(s * .035, .172, .09); br.rotation.z = s * -.12; head.add(br);
      const ear = new T.Mesh(new T.SphereGeometry(.02, 8, 8), skin); ear.position.set(s * .09, .13, 0); ear.scale.set(.5, 1, .8); head.add(ear); });
    const nose = new T.Mesh(new T.ConeGeometry(.017, .05, 10), skin); nose.rotation.x = Math.PI / 2 + .35; nose.position.set(0, .128, .1); head.add(nose);
    const mouth = new T.Mesh(new T.BoxGeometry(.034, .008, .01), lip); mouth.position.set(0, .088, .094); head.add(mouth);
    const b = look.beard, shell = (ts, tl, wid, sc) => { const g = new T.SphereGeometry(.104, 24, 16, Math.PI / 2 - wid / 2, wid, ts, tl); const m = new T.Mesh(g, hair); m.position.y = .13; m.scale.set(.93 * sc, 1.12 * sc, 1.0 * sc); return m; };
    if (b === 'full') { head.add(shell(1.7, Math.PI - 1.7, 3.9, 1.04)); const ch = new T.Mesh(new T.SphereGeometry(.05, 14, 10), hair); ch.position.set(0, .03, .06); ch.scale.set(1.2, 1.1, .9); head.add(ch); }
    else if (b === 'trim') head.add(shell(1.85, Math.PI - 1.85, 3.6, 1.01));
    else if (b === 'goatee') { const g = new T.Mesh(new T.SphereGeometry(.03, 12, 10), hair); g.position.set(0, .055, .082); g.scale.set(1, 1.3, .7); head.add(g); }
    const st = new T.Mesh(new T.BoxGeometry(b === 'stache' ? .062 : .056, .014, .016), hair); st.position.set(0, .1, .095); head.add(st);
    if (b === 'stache') { const sm = shell(1.9, Math.PI - 1.9, 3.4, 1.004); sm.material = mat('stub' + look.skin, () => std({ color: new T.Color(look.skin).lerp(new T.Color(look.beardCol), .45), roughness: .9 })); head.add(sm); }
    // ghutra: crown over the head, drape framing the face and falling over the shoulders
    const crown = new T.Mesh(new T.SphereGeometry(.119, 28, 14, 0, Math.PI * 2, 0, Math.PI * .37), ghutraM); crown.position.y = .135; crown.scale.set(.99, 1.04, 1.04); head.add(crown);
    const drape = new T.Mesh(lathe([[.106, .184], [.118, .13], [.126, .05], [.15, -.03], [.205, -.09], [.25, -.14], [.272, -.19], [.276, -.22]], 32, .62, Math.PI * 2 - 1.24), ghutraM); drape.scale.z = .92; head.add(drape);
    [.198, .222].forEach((y, k) => { const a = new T.Mesh(new T.TorusGeometry(.104 - k * .004, .0115, 8, 32), agalM); a.rotation.x = Math.PI / 2 - .12; a.position.set(0, y, -.006); head.add(a); });
    // sandals
    this.feet = [-1, 1].map(s => { const f = new T.Mesh(new T.BoxGeometry(.085, .03, .21), sandal); f.position.set(s * .085, .015, .02); root.add(f); return f; });
    shadowAll(root);
    this.phase = 0; this.yaw = 0; this.talkT = 0; this.sit = false;
  }
  setSit(v, seatH = .16) { this.sit = v; this.seatH = seatH; this.lap.visible = v; this.body.position.y = v ? seatH - .78 : 0; this.feet.forEach(f => f.visible = !v); }
  update(dt, st) {
    const t = performance.now() / 1000;
    if (st.moving) this.phase += dt * (st.speed || 1.3) * 5.2;
    const mv = st.moving ? 1 : 0, s = Math.sin(this.phase);
    if (!this.sit) {
      this.body.position.y = Math.abs(Math.sin(this.phase)) * .028 * mv;
      this.body.rotation.z = s * .025 * mv;
      this.arms[0].rotation.x = s * .42 * mv; this.arms[1].rotation.x = -s * .42 * mv;
      this.feet[0].position.z = .02 + s * .14 * mv; this.feet[1].position.z = .02 - s * .14 * mv;
    } else { this.arms[0].rotation.x = -.55; this.arms[1].rotation.x = -.55; }
    // breathing, and the small movements of someone talking
    this.body.scale.y = 1 + Math.sin(t * 1.6 + this.root.id) * .004;
    if (st.talking) { this.talkT += dt; this.head.rotation.x = Math.sin(t * 6.5) * .05; this.arms[1].rotation.x = (this.sit ? -.55 : 0) - .45 - Math.sin(t * 2.4) * .2; this.arms[1].rotation.z = .25; }
    else { this.head.rotation.x *= .9; this.arms[1].rotation.z = .07; }
    // turn smoothly
    let d = st.yaw - this.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; this.yaw += d * Math.min(1, dt * 10); this.root.rotation.y = this.yaw;
  }
};

// realistic dialogue portraits: each man's head and shoulders, lit warmly from the upper left
V.portraits = (looks) => {
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(256, 256, false); r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  const out = looks.map(([look, name]) => {
    const sc = new T.Scene(), m = new V.Man(look, name); sc.add(m.root);
    sc.add(new T.HemisphereLight('#ffe9cf', '#6b4a3a', .9)); const k = new T.DirectionalLight('#ffd7a4', 2.4); k.position.set(-1.2, 2.6, 2.2); sc.add(k); const f = new T.DirectionalLight('#9fb6ff', .5); f.position.set(2, 1.5, 1); sc.add(f);
    const cam = new T.PerspectiveCamera(24, 1, .1, 10); cam.position.set(.32, 1.78, 1.25); cam.lookAt(0, 1.55, 0); r.render(sc, cam);
    const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(r.domElement, 0, 0); return c; });
  r.dispose(); r.forceContextLoss?.(); return out;
};
})();
