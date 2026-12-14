// Lo-Fi Room — WebXR version of the lo-fi-office Specs Lens.
// Plain Three.js + WebXR (immersive-ar first, immersive-vr fallback), with a mouse/touch preview.
// Sizes are in metres. Layout, timings and behaviour follow the Lens scripts in ../Assets/Scripts.
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';

const A = './assets/';
const COLORS = { cream: '#FFF0D5', cocoa: '#5a3d31', mauve: '#6e4a63', gold: '#DFC18A', rose: '#DB91B4', lav: '#B9A0DF', plum: '#513052' };

// ---------------------------------------------------------------- renderer / scene
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
} catch (e) {
  document.getElementById('status').textContent = 'This browser could not start 3D graphics (WebGL): ' + (e && e.message);
  document.getElementById('loading').textContent = 'No 3D graphics available here.';
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local');
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const previewBg = new THREE.Color('#2b2027');
scene.background = previewBg;

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 50);
camera.position.set(0, 0, 0);
scene.add(camera);

scene.add(new THREE.HemisphereLight(0xfff4e6, 0x6b4a5a, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.4);
sun.position.set(0.5, 1, 0.8);
scene.add(sun);

const room = new THREE.Group();
room.name = 'room';
scene.add(room);

const clock = new THREE.Clock();
const updaters = [];
const interactive = []; // meshes the ray can hit

const texLoader = new THREE.TextureLoader();
const gltfLoader = new GLTFLoader();
function loadTex(name) {
  return new Promise((res, rej) => texLoader.load(A + name, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    res(t);
  }, undefined, rej));
}

// ---------------------------------------------------------------- audio
const listener = new THREE.AudioListener();
camera.add(listener);
const audioLoader = new THREE.AudioLoader();
const bufferCache = new Map();
function loadBuffer(name) {
  if (!bufferCache.has(name)) bufferCache.set(name, audioLoader.loadAsync(A + name));
  return bufferCache.get(name);
}
function unlockAudio() {
  const ctx = listener.context;
  if (ctx.state !== 'running') ctx.resume();
}
async function playOneShot(name, parent, volume = 0.7) {
  try {
    const buf = await loadBuffer(name);
    const s = new THREE.PositionalAudio(listener);
    s.setBuffer(buf); s.setRefDistance(0.6); s.setVolume(volume);
    parent.add(s);
    s.onEnded = () => { s.isPlaying = false; parent.remove(s); };
    s.play();
  } catch (e) { console.warn('sound failed', name, e); }
}

// ---------------------------------------------------------------- helpers
class Flipbook {
  constructor(mesh) { this.mesh = mesh; this.t = 0; this.playing = false; }
  setSheet(tex, cols, rows) {
    this.tex = tex; this.cols = cols; this.rows = rows;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(1 / cols, 1 / rows);
    this.mesh.material.map = tex;
    this.mesh.material.needsUpdate = true;
  }
  setFrame(i) {
    this.frame = i;
    const c = i % this.cols, r = Math.floor(i / this.cols);
    this.tex.offset.set(c / this.cols, 1 - (r + 1) / this.rows);
  }
  play(from, to, fps, loop, onDone) {
    this.from = from; this.to = to; this.fps = fps; this.loop = loop; this.onDone = onDone;
    this.t = 0; this.playing = true; this.setFrame(from);
  }
  stop(frame) { this.playing = false; if (frame !== undefined) this.setFrame(frame); }
  update(dt) {
    if (!this.playing) return;
    this.t += dt;
    const dir = this.to >= this.from ? 1 : -1;
    const len = Math.abs(this.to - this.from) + 1;
    let step = Math.floor(this.t * this.fps);
    if (step >= len) {
      if (this.loop) step %= len;
      else { this.playing = false; this.setFrame(this.to); const cb = this.onDone; this.onDone = null; if (cb) cb(); return; }
    }
    this.setFrame(this.from + dir * step);
  }
}

function spriteQuad(w, h, opts = {}) {
  const mat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, ...opts });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// A pressable 3D button drawn on a canvas texture (no HTML overlay: it vanishes in immersive mode).
function makeButton(label, w, h, onClick, style = {}) {
  const px = 256, py = Math.round(px * h / w);
  const canvas = document.createElement('canvas'); canvas.width = px * 2; canvas.height = py * 2;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  const state = { label, active: false, hover: false, strike: false };
  const draw = () => {
    const ctx = canvas.getContext('2d'); const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    roundRect(ctx, 4, 4, W - 8, H - 8, Math.min(H, W) * 0.22);
    ctx.fillStyle = state.active ? (style.activeBg || COLORS.gold) : (style.bg || COLORS.cocoa);
    ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = state.hover ? COLORS.cream : (style.border || 'rgba(223,193,138,0.7)'); ctx.stroke();
    ctx.fillStyle = state.active ? (style.activeFg || '#3b2a22') : (style.fg || COLORS.cream);
    const size = style.fontScale ? H * style.fontScale : H * 0.42;
    ctx.font = `bold ${size}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = style.align || 'center'; ctx.textBaseline = 'middle';
    const x = (style.align === 'left') ? W * 0.06 : W / 2;
    ctx.fillText(state.label, x, H / 2 + 2, W * 0.9);
    if (state.strike) {
      const tw = Math.min(ctx.measureText(state.label).width, W * 0.9);
      ctx.lineWidth = 6; ctx.strokeStyle = ctx.fillStyle;
      ctx.beginPath(); ctx.moveTo(x - 6, H / 2 + 2); ctx.lineTo(x + tw + 6, H / 2 + 2); ctx.stroke();
    }
    tex.needsUpdate = true;
  };
  mesh.userData.button = {
    onClick,
    setHover(v) { if (state.hover !== v) { state.hover = v; draw(); } },
    setActive(v) { if (state.active !== v) { state.active = v; draw(); } },
    setLabel(l) { state.label = l; draw(); },
    setStrike(v) { state.strike = v; draw(); },
  };
  draw();
  interactive.push(mesh);
  return mesh;
}

function makeDraggable(root, body) {
  body.userData.dragRoot = root;
  interactive.push(body);
}

function removeInteractive(mesh) {
  const i = interactive.indexOf(mesh); if (i >= 0) interactive.splice(i, 1);
}

const rand = (a, b) => a + Math.random() * (b - a);
function faceUser(obj) { // yaw a piece so it faces the room origin (the user's head at start)
  obj.rotation.y = Math.atan2(-obj.position.x, -obj.position.z);
}

// ---------------------------------------------------------------- state
const saved = JSON.parse(localStorage.getItem('lofiroom') || '{}');
const state = {
  scene: saved.scene || 'forest',
  ambienceOn: saved.ambienceOn !== false,
  tasks: saved.tasks || [{ text: 'Make supply list', done: false }, { text: 'Update bio', done: false }, { text: 'Return calls', done: false }],
  pulse: saved.pulse !== false,
};
function save() { localStorage.setItem('lofiroom', JSON.stringify({ scene: state.scene, ambienceOn: state.ambienceOn, tasks: state.tasks, pulse: state.pulse })); }
const MAX_TASKS = 6;
const events = { onDragStart: [] };

// ================================================================= WINDOW + AMBIENCE + ROBIN
const SCENES = ['forest', 'beach', 'rain', 'curtains'];
const AMBIENCE = { forest: ['forest_sfx.mp3'], beach: ['beach_sfx.mp3', 'beach_sfx_2.mp3'], rain: ['rain_1_sfx.mp3', 'rain_2_sfx.mp3'], curtains: [] };
const THUNDER = ['thunder_1_sfx.mp3', 'thunder_2_sfx.mp3', 'thunder_3_sfx.mp3'];

async function buildWindow() {
  const unit = new THREE.Group(); unit.name = 'WindowUnit';
  unit.position.set(-0.33, 0.18, -1.0); faceUser(unit);
  room.add(unit);

  const texes = {};
  await Promise.all(SCENES.map(async (s) => { texes[s] = await loadTex(`${s}_window.jpg`); }));
  const W = 0.40, H = W * 1.5;
  const quad = spriteQuad(W, H, { transparent: false, alphaTest: 0 });
  unit.add(quad);
  makeDraggable(unit, quad);
  const fb = new Flipbook(quad);
  updaters.push((dt) => fb.update(dt));

  // ambience: positional audio at the window, layers per open scene; curtains keep the last open scene's sound
  let ambienceScene = state.scene === 'curtains' ? 'forest' : state.scene;
  let layers = [];
  let thunderTimer = rand(20, 60);
  let ambienceGen = 0;
  async function startAmbience() {
    const gen = ++ambienceGen;
    layers.forEach((l) => { if (l.isPlaying) l.stop(); unit.remove(l); });
    layers = [];
    if (!state.ambienceOn || listener.context.state !== 'running') return;
    const names = AMBIENCE[ambienceScene];
    for (const n of names) {
      const buf = await loadBuffer(n);
      if (gen !== ambienceGen || !state.ambienceOn) return;
      const s = new THREE.PositionalAudio(listener);
      s.setBuffer(buf); s.setLoop(true); s.setRefDistance(0.5); s.setMaxDistance(6); s.setVolume(names.length > 1 ? 0.45 : 0.6);
      unit.add(s); s.play(); layers.push(s);
    }
  }
  updaters.push((dt) => {
    if (!state.ambienceOn || ambienceScene !== 'rain' || layers.length === 0) return;
    thunderTimer -= dt;
    if (thunderTimer <= 0) { thunderTimer = rand(20, 60); playOneShot(THUNDER[Math.floor(Math.random() * 3)], unit, rand(0.45, 0.8)); }
  });

  const buttons = {};
  function setScene(s, silent) {
    state.scene = s; save();
    const aspect = s === 'curtains' ? 4 / 3 : 1.5;
    fb.setSheet(texes[s], 4, 2);
    quad.scale.y = aspect / 1.5;
    quad.position.y = -(H - H * quad.scale.y) / 2; // keep the sill at the bottom, near the buttons
    fb.play(0, 7, 4, true);
    SCENES.forEach((k) => buttons[k] && buttons[k].userData.button.setActive(k === s));
    if (s !== 'curtains' && s !== ambienceScene) { ambienceScene = s; thunderTimer = rand(20, 60); startAmbience(); }
    robin.onScene(s);
    if (!silent) playOneShot('ButtonClick.wav', unit, 0.4);
  }

  // control row under the window
  const row = new THREE.Group(); row.position.set(0, -H / 2 - 0.045, 0.01); unit.add(row);
  const labels = { forest: 'Forest', beach: 'Beach', rain: 'Rain', curtains: 'Curtains' };
  const bw = 0.078, bh = 0.04, gap = 0.006;
  const items = [...SCENES, 'sound'];
  items.forEach((k, i) => {
    const x = (i - (items.length - 1) / 2) * (bw + gap);
    let b;
    if (k === 'sound') {
      b = makeButton(state.ambienceOn ? 'Sound on' : 'Sound off', bw, bh, () => {
        state.ambienceOn = !state.ambienceOn; save();
        b.userData.button.setLabel(state.ambienceOn ? 'Sound on' : 'Sound off');
        b.userData.button.setActive(state.ambienceOn);
        playOneShot('ButtonClick.wav', unit, 0.4);
        startAmbience();
      }, { bg: COLORS.mauve, fontScale: 0.36 });
      b.userData.button.setActive(state.ambienceOn);
    } else {
      b = makeButton(labels[k], bw, bh, () => setScene(k), { fontScale: 0.38 });
      buttons[k] = b;
    }
    b.position.x = x; row.add(b);
  });

  // ROBIN: visits the sill every 1 to 3 minutes while the forest scene shows (first visit sooner)
  const robinTex = await loadTex('robin-5x2.png');
  const rq = spriteQuad(0.10, 0.10 * (396 / 396));
  const rfb = new Flipbook(rq); rfb.setSheet(robinTex, 5, 2); rfb.setFrame(5);
  rq.visible = false; unit.add(rq);
  const perch = new THREE.Vector3(0.10, -H / 2 + 0.115, 0.03);
  const offL = new THREE.Vector3(0.55, 0.25, 0.08), offR = new THREE.Vector3(-0.55, 0.3, 0.08);
  const robin = {
    phase: 'away', t: 0, wait: rand(20, 40),
    onScene(s) { if (s !== 'forest' && this.phase !== 'away') { this.phase = 'flyOff'; this.t = 0; rfb.play(0, 4, 10, true); } },
    update(dt) {
      rfb.update(dt); this.t += dt;
      if (this.phase === 'away') {
        if (state.scene === 'forest') { this.wait -= dt; if (this.wait <= 0) { this.phase = 'flyIn'; this.t = 0; rq.visible = true; rq.scale.x = -1; rfb.play(0, 4, 10, true); } }
      } else if (this.phase === 'flyIn') {
        const k = Math.min(1, this.t / 1.6), e = 1 - Math.pow(1 - k, 3);
        rq.position.lerpVectors(offL, perch, e); rq.position.y += Math.sin(k * Math.PI) * 0.06;
        if (k >= 1) { this.phase = 'perched'; this.t = 0; rfb.play(5, 9, 5, true); }
      } else if (this.phase === 'perched') {
        if (this.t >= 6) { this.phase = 'flyOff'; this.t = 0; rq.scale.x = 1; rfb.play(0, 4, 10, true); this.from = rq.position.clone(); }
      } else if (this.phase === 'flyOff') {
        const from = this.from || perch; const k = Math.min(1, this.t / 1.4), e = k * k;
        rq.position.lerpVectors(from, offR, e); rq.position.y += Math.sin(k * Math.PI) * 0.08;
        if (k >= 1) { this.phase = 'away'; rq.visible = false; this.from = null; this.wait = rand(60, 180); }
      }
    },
  };
  updaters.push((dt) => robin.update(dt));

  setScene(state.scene, true);
  return { unit, startAmbience };
}

// ================================================================= RECORD PLAYER
const ALBUMS = [
  { id: 'beach', sleeve: 'beach_sleeve.png', track: 'beach_album_lofi.mp3' },
  { id: 'flower', sleeve: 'flower_sleeve.png', track: 'flower_album_lofi.mp3' },
  { id: 'moon', sleeve: 'moon_sleeve.png', track: 'rain_album_lofi.mp3' },
];

async function buildRecordPlayer() {
  const unit = new THREE.Group(); unit.name = 'RecordPlayerUnit';
  unit.position.set(0.30, -0.50, -0.78); faceUser(unit); unit.rotation.y += THREE.MathUtils.degToRad(-8);
  room.add(unit);

  // record_arm.glb is the whole turntable deck; record_player.glb is the tonearm (the file names are swapped).
  const [deckG, armG] = await Promise.all([gltfLoader.loadAsync(A + 'record_arm.glb'), gltfLoader.loadAsync(A + 'record_player.glb')]);
  const deck = deckG.scene; deck.scale.setScalar(0.368); deck.position.set(0, 0.04735, 0);
  unit.add(deck);
  const armPivot = new THREE.Group(); armPivot.position.set(0.155, 0.139, 0.12); unit.add(armPivot);
  const arm = armG.scene; arm.scale.setScalar(0.24); arm.position.set(-0.0067, 0.0209, -0.0948); arm.rotation.y = -Math.PI / 2;
  armPivot.add(arm);

  // invisible grab box around the deck (37 x 18 x 34 cm, like the Lens collider)
  const grab = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.18, 0.34), new THREE.MeshBasicMaterial({ visible: false }));
  grab.position.set(0.005, 0.09, 0); unit.add(grab);
  makeDraggable(unit, grab);

  const labelTex = await loadTex('lavender_record.png');
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.14, 48), new THREE.MeshBasicMaterial({ map: labelTex, transparent: true, alphaTest: 0.05 }));
  disc.rotation.x = -Math.PI / 2; disc.position.set(0.002, 0.1462, 0.0016);
  const spin = new THREE.Group(); spin.add(disc); spin.position.set(0, 0, 0); unit.add(spin);
  disc.visible = false;

  // sleeves stand in a row in front of the turntable, tilted back a little
  const sleeves = new THREE.Group(); sleeves.position.set(0, 0.07, 0.25); sleeves.rotation.x = -0.35; unit.add(sleeves);
  const music = new THREE.PositionalAudio(listener); music.setRefDistance(0.6); music.setMaxDistance(8); music.setLoop(true); music.setVolume(0.6);
  unit.add(music);
  let playing = null, armYaw = 0, armTarget = 0, spinning = false;
  const sleeveMeshes = {};
  const sleeveTex = await Promise.all(ALBUMS.map((a) => loadTex(a.sleeve)));
  ALBUMS.forEach((a, i) => {
    const s = 0.105;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: sleeveTex[i], transparent: true, alphaTest: 0.05 }));
    m.position.x = (i - 1) * (s + 0.012);
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(s + 0.012, s + 0.012), new THREE.MeshBasicMaterial({ color: COLORS.gold }));
    frame.position.z = -0.002; frame.visible = false; m.add(frame);
    m.userData.frame = frame;
    m.userData.button = {
      onClick: () => toggle(a),
      setHover(v) { m.scale.setScalar(v ? 1.07 : 1); },
      setActive(v) { frame.visible = v; },
    };
    interactive.push(m);
    sleeves.add(m); sleeveMeshes[a.id] = m;
  });

  async function toggle(a) {
    playOneShot('ButtonClick.wav', unit, 0.4);
    if (playing === a.id) { stop(); return; }
    playing = a.id;
    Object.entries(sleeveMeshes).forEach(([k, m]) => m.userData.button.setActive(k === a.id));
    if (music.isPlaying) music.stop();
    armTarget = THREE.MathUtils.degToRad(25);
    disc.visible = true;
    const buf = await loadBuffer(a.track);
    if (playing !== a.id) return;
    playOneShot('NeedleDrop.wav', unit, 0.5);
    setTimeout(() => {
      if (playing !== a.id) return;
      if (music.isPlaying) music.stop();
      music.setBuffer(buf); music.play(); spinning = true;
    }, 800);
  }
  function stop() {
    playing = null; spinning = false; armTarget = 0;
    if (music.isPlaying) music.stop();
    Object.values(sleeveMeshes).forEach((m) => m.userData.button.setActive(false));
  }
  updaters.push((dt) => {
    const speed = THREE.MathUtils.degToRad(25) / 0.8;
    armYaw += THREE.MathUtils.clamp(armTarget - armYaw, -speed * dt, speed * dt);
    armPivot.rotation.y = armYaw;
    if (spinning) spin.rotation.y -= dt * (33 / 60) * Math.PI * 2;
  });
  // spin around the platter centre
  spin.position.set(0.002, 0, 0.0016); disc.position.set(0, 0.1462, 0);
  return { unit };
}

// ================================================================= CAT + WAND
async function buildCat() {
  const unit = new THREE.Group(); unit.name = 'CatBedUnit';
  unit.position.set(-0.30, -0.52, -0.80); faceUser(unit);
  room.add(unit);
  const [wakeTex, swatTex, wandTex] = await Promise.all([loadTex('cat-wake-sleep-4x2.png'), loadTex('cat-swat-5x2.png'), loadTex('cat_toy_wand.png')]);
  const CW = 0.40, CH = 0.27;
  const cat = spriteQuad(CW, CH); cat.position.y = CH / 2; unit.add(cat);
  makeDraggable(unit, cat);
  const fb = new Flipbook(cat);
  updaters.push((dt) => fb.update(dt));

  // wand: its own draggable piece; the feathers are the "tip"
  const wand = new THREE.Group(); wand.name = 'CatWand';
  wand.position.set(0.02, -0.42, -0.66); faceUser(wand); room.add(wand);
  const WW = 0.30, WH = WW * 894 / 1400;
  const wq = spriteQuad(WW, WH, { map: wandTex }); wand.add(wq);
  makeDraggable(wand, wq);
  const tip = new THREE.Object3D(); tip.position.set(WW * 0.33, -WH * 0.22, 0); wand.add(tip);

  // Frames in the wake/sleep sheet: 0-1 asleep, 2-4 awake, 5-7 drifting off again.
  let mode = 'sleep', idle = 0;
  function sleep() { mode = 'sleep'; fb.setSheet(wakeTex, 4, 2); fb.play(0, 1, 1.5, true); }
  function wake() {
    if (mode === 'sleep' || mode === 'dozing') { mode = 'waking'; fb.setSheet(wakeTex, 4, 2); fb.play(1, 3, 6, false, () => { mode = 'awake'; idle = 0; }); }
    else if (mode === 'awake') idle = 0;
  }
  function swat() { if (mode !== 'swat') { mode = 'swat'; fb.setSheet(swatTex, 5, 2); fb.play(0, 9, 8, true); } }
  function settle() { mode = 'awake'; idle = 0; fb.setSheet(wakeTex, 4, 2); fb.stop(3); }
  function doze() { mode = 'dozing'; fb.setSheet(wakeTex, 4, 2); fb.play(4, 7, 3, false, () => sleep()); }
  sleep();
  events.onDragStart.push((root) => { if (root !== unit) wake(); });

  const a = new THREE.Vector3(), b = new THREE.Vector3();
  updaters.push((dt) => {
    tip.getWorldPosition(a); cat.getWorldPosition(b); b.y += 0.02;
    const near = a.distanceTo(b) <= 0.30;
    if (near) {
      if (mode === 'sleep' || mode === 'dozing') wake();
      else if (mode === 'awake') swat();
      idle = 0;
    } else {
      if (mode === 'swat') settle();
      if (mode === 'awake') { idle += dt; if (idle >= 10) doze(); }
    }
  });
  return { unit, wand };
}

// ================================================================= TO-DO LIST
function buildTodo() {
  const unit = new THREE.Group(); unit.name = 'TodoUnit';
  unit.position.set(0.30, 0.15, -0.98); faceUser(unit);
  room.add(unit);
  const PW = 0.30, PH = 0.40;
  // backing panel: the grab area (header + margins)
  const bgc = document.createElement('canvas'); bgc.width = 512; bgc.height = Math.round(512 * PH / PW);
  const bgt = new THREE.CanvasTexture(bgc); bgt.colorSpace = THREE.SRGBColorSpace;
  const bgMat = new THREE.MeshBasicMaterial({ map: bgt, transparent: true });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), bgMat); unit.add(panel);
  makeDraggable(unit, panel);
  (() => {
    const ctx = bgc.getContext('2d'); const W = bgc.width, H = bgc.height;
    roundRect(ctx, 6, 6, W - 12, H - 12, 36); ctx.fillStyle = COLORS.plum; ctx.fill();
    ctx.lineWidth = 8; ctx.strokeStyle = COLORS.gold; ctx.stroke();
    ctx.fillStyle = COLORS.gold; ctx.font = 'bold 54px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('To-do', W / 2, 74);
    bgt.needsUpdate = true;
  })();

  const rowsGroup = new THREE.Group(); rowsGroup.position.z = 0.004; unit.add(rowsGroup);
  const rowH = 0.042, rowW = PW - 0.07, top = PH / 2 - 0.085;
  let rows = [];
  function rebuild() {
    rows.forEach(({ m, x }) => { removeInteractive(m); removeInteractive(x); rowsGroup.remove(m); rowsGroup.remove(x); });
    rows = [];
    state.tasks.slice(0, MAX_TASKS).forEach((t, i) => {
      const m = makeButton(t.text, rowW, rowH, () => {
        t.done = !t.done; save(); m.userData.button.setStrike(t.done); m.userData.button.setActive(t.done);
        playOneShot('TaskTick.wav', unit, 0.5); syncPanel();
      }, { align: 'left', bg: COLORS.mauve, activeBg: '#8f6a86', activeFg: COLORS.cream, fontScale: 0.44 });
      m.userData.button.setStrike(t.done); m.userData.button.setActive(t.done);
      m.position.set(-0.02, top - i * (rowH + 0.008), 0);
      const x = makeButton('X', 0.032, rowH, () => {
        state.tasks.splice(state.tasks.indexOf(t), 1); save(); playOneShot('ButtonClick.wav', unit, 0.4); rebuild(); syncPanel();
      }, { bg: COLORS.cocoa, fontScale: 0.5 });
      x.position.set(PW / 2 - 0.035, top - i * (rowH + 0.008), 0);
      rowsGroup.add(m, x); rows.push({ m, x });
    });
    unit.updateMatrixWorld(true);
  }
  // footer: pulse toggle + add (add uses the browser prompt outside immersive mode)
  const pulseBtn = makeButton(state.pulse ? 'Pulse on' : 'Pulse off', 0.11, 0.036, () => {
    state.pulse = !state.pulse; save(); pulseBtn.userData.button.setLabel(state.pulse ? 'Pulse on' : 'Pulse off'); pulseBtn.userData.button.setActive(state.pulse);
    playOneShot('ButtonClick.wav', unit, 0.4);
  }, { bg: COLORS.cocoa, fontScale: 0.42 });
  pulseBtn.userData.button.setActive(state.pulse);
  pulseBtn.position.set(-0.07, -PH / 2 + 0.035, 0.004); unit.add(pulseBtn);
  const addBtn = makeButton('+ Add', 0.11, 0.036, () => {
    if (renderer.xr.isPresenting) { addPlaceholder(); return; }
    const text = window.prompt('New task');
    if (text && text.trim()) { addTask(text.trim()); }
  }, { bg: COLORS.cocoa, fontScale: 0.42 });
  addBtn.position.set(0.07, -PH / 2 + 0.035, 0.004); unit.add(addBtn);
  // In the headset there is no text box, so + Add drops in a "New task"; rename tasks from the start page.
  function addPlaceholder() { addTask('New task'); }
  function addTask(text) {
    if (state.tasks.length >= MAX_TASKS) return;
    state.tasks.push({ text: text.slice(0, 40), done: false }); save(); playOneShot('ButtonClick.wav', unit, 0.4); rebuild(); syncPanel();
  }
  let t = 0;
  updaters.push((dt) => {
    t += dt;
    const s = state.pulse ? 1 + 0.015 * Math.sin(t * 2.2) : 1;
    panel.scale.set(s, s, 1);
    bgMat.color.setScalar(state.pulse ? 0.9 + 0.1 * (0.5 + 0.5 * Math.sin(t * 2.2)) : 1);
  });
  rebuild();
  return { unit, rebuild };
}

// ================================================================= INPUT
const raycaster = new THREE.Raycaster();
raycaster.layers.enableAll();
let hovered = new Set();
function hitTest(origin, dir) {
  raycaster.set(origin, dir); raycaster.far = 8;
  const hits = raycaster.intersectObjects(interactive, false).filter((h) => h.distance > 0.02 && h.object.visible && isShown(h.object));
  return hits[0] || null;
}
function isShown(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
function setHovers(list) {
  const next = new Set(list.filter(Boolean));
  hovered.forEach((m) => { if (!next.has(m) && m.userData.button) m.userData.button.setHover(false); });
  next.forEach((m) => { if (m.userData.button) m.userData.button.setHover(true); });
  hovered = next;
}

// --- XR controllers / hands (pinch fires select on Specs and Quest)
const controllers = [];
for (let i = 0; i < 2; i++) {
  const c = renderer.xr.getController(i);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({ color: 0xfff0d5, transparent: true, opacity: 0.55 }));
  line.scale.z = 0.4; line.visible = false; c.add(line);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 8), new THREE.MeshBasicMaterial({ color: 0xdfc18a }));
  dot.visible = false; scene.add(dot);
  c.userData = { line, dot, grab: null, press: null, connected: false };
  c.addEventListener('connected', (e) => { c.userData.connected = true; c.userData.mode = e.data && e.data.targetRayMode; line.visible = true; });
  c.addEventListener('disconnected', () => { c.userData.connected = false; line.visible = false; dot.visible = false; release(c); });
  c.addEventListener('selectstart', () => onSelectStart(c));
  c.addEventListener('selectend', () => onSelectEnd(c));
  scene.add(c); controllers.push(c);
}
const tmpO = new THREE.Vector3(), tmpD = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
function rayOf(c) {
  c.getWorldPosition(tmpO); c.getWorldQuaternion(tmpQ);
  tmpD.set(0, 0, -1).applyQuaternion(tmpQ);
  return [tmpO.clone(), tmpD.clone()];
}
function onSelectStart(c) {
  unlockAudio();
  const [o, d] = rayOf(c);
  const hit = hitTest(o, d);
  if (!hit) return;
  if (hit.object.userData.button) { c.userData.press = hit.object; return; }
  const root = hit.object.userData.dragRoot;
  if (root) {
    c.userData.grab = { root, parent: root.parent };
    c.attach(root);
    events.onDragStart.forEach((f) => f(root));
  }
}
function onSelectEnd(c) {
  const p = c.userData.press; c.userData.press = null;
  if (p) {
    const [o, d] = rayOf(c); const hit = hitTest(o, d);
    if (hit && hit.object === p) p.userData.button.onClick();
  }
  release(c);
}
function release(c) {
  const g = c.userData.grab; if (!g) return;
  g.parent.attach(g.root);
  // keep pieces upright: only keep their yaw
  const e = new THREE.Euler().setFromQuaternion(g.root.quaternion, 'YXZ'); g.root.rotation.set(0, e.y, 0, 'YXZ');
  c.userData.grab = null;
}

// --- mouse / touch preview
const pointer = { down: false, x: 0, y: 0, mode: null, target: null, plane: new THREE.Plane(), offset: new THREE.Vector3(), moved: 0 };
let yaw = 0, pitch = -0.05;
const ndc = new THREE.Vector2();
function screenRay(ev) {
  ndc.set((ev.clientX / window.innerWidth) * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  return raycaster.ray;
}
renderer.domElement.addEventListener('pointerdown', (ev) => {
  if (renderer.xr.isPresenting) return;
  unlockAudio();
  renderer.domElement.setPointerCapture(ev.pointerId);
  pointer.down = true; pointer.x = ev.clientX; pointer.y = ev.clientY; pointer.moved = 0;
  const ray = screenRay(ev); const hit = hitTest(ray.origin, ray.direction);
  if (hit && hit.object.userData.button) { pointer.mode = 'press'; pointer.target = hit.object; return; }
  if (hit && hit.object.userData.dragRoot) {
    const root = hit.object.userData.dragRoot;
    pointer.mode = 'drag'; pointer.target = root;
    const n = new THREE.Vector3(); camera.getWorldDirection(n);
    pointer.plane.setFromNormalAndCoplanarPoint(n.negate(), hit.point);
    const rootW = new THREE.Vector3(); root.getWorldPosition(rootW);
    pointer.offset.copy(rootW).sub(hit.point);
    events.onDragStart.forEach((f) => f(root));
    return;
  }
  pointer.mode = 'look';
});
renderer.domElement.addEventListener('pointermove', (ev) => {
  if (renderer.xr.isPresenting) return;
  if (!pointer.down) {
    const ray = screenRay(ev); const hit = hitTest(ray.origin, ray.direction);
    setHovers([hit && hit.object.userData.button ? hit.object : null]);
    renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
    return;
  }
  const dx = ev.clientX - pointer.x, dy = ev.clientY - pointer.y; pointer.moved += Math.abs(dx) + Math.abs(dy);
  pointer.x = ev.clientX; pointer.y = ev.clientY;
  if (pointer.mode === 'look') {
    yaw -= dx * 0.005; pitch = THREE.MathUtils.clamp(pitch - dy * 0.005, -1.2, 1.2);
  } else if (pointer.mode === 'drag') {
    const ray = screenRay(ev); const p = new THREE.Vector3();
    if (ray.intersectPlane(pointer.plane, p)) {
      const target = p.add(pointer.offset);
      pointer.target.parent.worldToLocal(target);
      pointer.target.position.copy(target);
    }
  }
});
renderer.domElement.addEventListener('pointerup', (ev) => {
  if (renderer.xr.isPresenting) return;
  if (pointer.mode === 'press' && pointer.target) {
    const ray = screenRay(ev); const hit = hitTest(ray.origin, ray.direction);
    if (hit && hit.object === pointer.target) pointer.target.userData.button.onClick();
  }
  pointer.down = false; pointer.mode = null; pointer.target = null;
});
renderer.domElement.addEventListener('wheel', (ev) => {
  if (renderer.xr.isPresenting) return;
  const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize();
  camera.position.addScaledVector(f, -ev.deltaY * 0.0008);
}, { passive: true });

// ---------------------------------------------------------------- frame loop
function tick() {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (!renderer.xr.isPresenting) {
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  } else {
    const hovers = [];
    for (const c of controllers) {
      if (!c.userData.connected) continue;
      const [o, d] = rayOf(c);
      const hit = c.userData.grab ? null : hitTest(o, d);
      c.userData.line.scale.z = hit ? hit.distance : 0.4;
      c.userData.dot.visible = !!hit;
      if (hit) c.userData.dot.position.copy(hit.point);
      if (hit && hit.object.userData.button) hovers.push(hit.object);
    }
    setHovers(hovers);
  }
  for (const u of updaters) u(dt);
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(tick);
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------- start page
const statusEl = document.getElementById('status');
const arBtn = document.getElementById('enterAR');
const vrBtn = document.getElementById('enterVR');
let windowApi, todoApi;
let session = null;

async function startSession(mode) {
  unlockAudio();
  if (session) { session.end(); return; }
  try {
    const s = await navigator.xr.requestSession(mode, { optionalFeatures: ['local-floor', 'hand-tracking'] });
    session = s;
    s.addEventListener('end', () => {
      session = null; scene.background = previewBg;
      arBtn.textContent = 'Enter AR'; vrBtn.textContent = 'Enter VR';
      camera.position.set(0, 0, 0);
    });
    scene.background = mode === 'immersive-ar' ? null : new THREE.Color('#3a2c35');
    await renderer.xr.setSession(s);
    windowApi && windowApi.startAmbience();
  } catch (e) {
    statusEl.textContent = 'Could not start: ' + (e && e.message ? e.message : e);
  }
}
arBtn.addEventListener('click', () => startSession('immersive-ar'));
vrBtn.addEventListener('click', () => startSession('immersive-vr'));

(async () => {
  if (!navigator.xr) { statusEl.textContent = 'No WebXR here, so this is the desktop preview. Open the link in your glasses or headset browser for AR.'; arBtn.style.display = 'none'; return; }
  const [ar, vr] = await Promise.all([
    navigator.xr.isSessionSupported('immersive-ar').catch(() => false),
    navigator.xr.isSessionSupported('immersive-vr').catch(() => false),
  ]);
  if (ar) { arBtn.disabled = false; statusEl.textContent = 'Ready. Tap Enter AR.'; }
  else { arBtn.style.display = 'none'; }
  if (vr) { vrBtn.style.display = 'block'; if (!ar) statusEl.textContent = 'AR isn\'t offered here; VR works.'; }
  if (!ar && !vr) statusEl.textContent = 'This browser has WebXR but no AR or VR mode, so this is the preview.';
})();

// task editor on the start page
const listEl = document.getElementById('tasks');
function renderTaskList() {
  listEl.innerHTML = '';
  state.tasks.forEach((t, i) => {
    const li = document.createElement('li');
    const span = document.createElement('span'); span.textContent = t.text; if (t.done) span.style.textDecoration = 'line-through';
    span.contentEditable = 'true';
    span.addEventListener('blur', () => { const v = span.textContent.trim(); if (v) { t.text = v.slice(0, 40); save(); todoApi && todoApi.rebuild(); } });
    const del = document.createElement('button'); del.textContent = '×'; del.title = 'Delete';
    del.onclick = () => { state.tasks.splice(i, 1); save(); renderTaskList(); todoApi && todoApi.rebuild(); };
    li.append(span, del); listEl.append(li);
  });
}
function syncPanel() { renderTaskList(); }
document.getElementById('addTask').onclick = () => {
  const inp = document.getElementById('newTask'); const v = inp.value.trim();
  if (!v || state.tasks.length >= MAX_TASKS) return;
  state.tasks.push({ text: v.slice(0, 40), done: false }); save(); inp.value = ''; renderTaskList(); todoApi && todoApi.rebuild();
};
const panelEl = document.getElementById('panel'), showEl = document.getElementById('show');
document.getElementById('hide').onclick = () => { panelEl.style.display = 'none'; showEl.style.display = 'block'; };
showEl.onclick = () => { panelEl.style.display = 'block'; showEl.style.display = 'none'; };
renderTaskList();

// ---------------------------------------------------------------- build everything
(async () => {
  try {
    todoApi = buildTodo();
    const results = await Promise.allSettled([buildWindow(), buildRecordPlayer(), buildCat()]);
    windowApi = results[0].status === 'fulfilled' ? results[0].value : null;
    results.forEach((r, i) => { if (r.status === 'rejected') console.error('piece failed', i, r.reason); });
    document.getElementById('loading').style.display = 'none';
    window.__lofi = { ready: true, failed: results.filter((r) => r.status === 'rejected').length, room, interactive, state };
  } catch (e) {
    document.getElementById('loading').textContent = 'Something went wrong loading the room.';
    console.error(e);
  }
})();
// Sound starts on the first tap or click (browsers block audio until then).
window.addEventListener('pointerdown', () => { if (windowApi && listener.context.state !== 'running') { listener.context.resume().then(() => windowApi.startAmbience()); } }, { once: false });
