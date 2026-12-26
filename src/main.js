import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import './style.css';

// Если вышла новая версия игры — один раз жёстко перезагружаем страницу,
// чтобы браузер не показывал старый кэш.
const BUILD_VERSION = 'v2.1-bigmap';
try {
  const prevBuild = localStorage.getItem('ass_build_v');
  if (prevBuild !== BUILD_VERSION) {
    localStorage.setItem('ass_build_v', BUILD_VERSION);
    if (prevBuild !== null && !sessionStorage.getItem('ass_build_reloaded')) {
      sessionStorage.setItem('ass_build_reloaded', '1');
      location.reload();
    }
  }
} catch (e) { /* localStorage недоступен — не страшно */ }

/* ============================================================
   A.S.S. — Airport Security Sucks (3D-пародия на Three.js)
   Контрабандисты vs охрана в аэропорту. Остальные — боты.
   ============================================================ */

// ---------------- Конфиг ----------------
const STAR_TARGET = 15;
const ARREST_TARGET = 7;
const ROUND_TIME = 300;
const BOUNDS = { minX: -47, maxX: 47, minZ: -31, maxZ: 31 };
const CHECKPOINT_Z = 8;
const SCANNER_LANES = [-6.5, 6.5];
const DELIVERY_POINT = new THREE.Vector3(26, 0, -27);
const OFFICE_DOOR = { x: -36.5, z: 20 };

// ---------------- Предметы ----------------
// Обычные вещи (0 звёзд) — для маскировки и объёма сумки.
const NORMAL_ITEMS = [
  { id: 'water',    name: 'Бутылка воды',              emoji: '💧', stars: 0, color: 0x38bdf8 },
  { id: 'sandwich', name: 'Сэндвич недельной давности',emoji: '🥪', stars: 0, color: 0xfbbf24 },
  { id: 'pillow',   name: 'Подушка для шеи',           emoji: '💤', stars: 0, color: 0xc084fc },
  { id: 'magazine', name: 'Журнал «Как спрятать…»',    emoji: '📰', stars: 0, color: 0xf8fafc },
  { id: 'sunglass', name: 'Очки в подарок',            emoji: '🕶️', stars: 0, color: 0x111827 },
];
// Контрабанда: каждый предмет стоит звёзды (★).
const CONTRABAND_ITEMS = [
  { id: 'plush',     name: 'Плюшевый заяц (странно пищит)', emoji: '🧸', stars: 1, color: 0xf9a8d4, w: 14 },
  { id: 'cutlery',   name: 'Набор ножей и вилок',           emoji: '🍴', stars: 1, color: 0xe2e8f0, w: 12 },
  { id: 'perfume',   name: 'Духи «Тайный рейс»',            emoji: '🧴', stars: 1, color: 0xfda4af, w: 11 },
  { id: 'sausage',   name: 'Колбаса-рекордсменка',          emoji: '🌭', stars: 2, color: 0xef4444, w: 12 },
  { id: 'banana',    name: 'Золотой банан',                 emoji: '🍌', stars: 2, color: 0xfacc15, w: 10 },
  { id: 'whisky',    name: 'Бутылка виски (в носке)',       emoji: '🥃', stars: 2, color: 0xf59e0b, w: 10 },
  { id: 'cat',       name: 'Кот в сумке (мяукает!)',        emoji: '🐱', stars: 2, color: 0xa16207, w: 7 },
  { id: 'caviar',    name: 'Банка икры высшего сорта',       emoji: '🥫', stars: 3, color: 0x334155, w: 8 },
  { id: 'cash',      name: 'Пачка наличных',                emoji: '💸', stars: 3, color: 0x4ade80, w: 7 },
  { id: 'drone',    name: 'Мини-дрон',                     emoji: '🛸', stars: 3, color: 0x94a3b8, w: 6 },
  { id: 'gem',       name: 'Драгоценный камень',            emoji: '💎', stars: 4, color: 0x67e8f9, w: 3 },
];
const ALL_ITEMS = [...NORMAL_ITEMS, ...CONTRABAND_ITEMS];

// ---------------- Оружие охраны (случайное из офисного автомата) ----------------
const WEAPONS = [
  { id: 'baton', name: 'Резиновая дубинка',   emoji: '🏏', desc: 'Ближний бой. Надёжно и по-старинке.',            range: 2.3, cd: 1.0, stun: 2.6 },
  { id: 'taser', name: 'Электрошокер «Боря»', emoji: '⚡', desc: 'Долгий стан, но долго перезаряжается.',          range: 3.4, cd: 4.0, stun: 3.6 },
  { id: 'water', name: 'Водяной бластер',     emoji: '🔫', desc: 'Далёкий выстрел водой. Человек мокрый и злой.', range: 6.0, cd: 2.0, stun: 2.2 },
  { id: 'net',   name: 'Сетемёт',             emoji: '🥅', desc: 'Запутывает цель на средней дистанции.',          range: 5.0, cd: 5.0, stun: 3.0 },
  { id: 'wand',  name: 'Сканер-лупа «Досмотр»',emoji: '🔍', desc: 'Безопасно проверяет: чистых не пугает, гружёных ловит.', range: 2.8, cd: 1.6, stun: 2.6 },
];

// ---------------- Утилиты ----------------
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const chance = (p) => Math.random() < p;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
let nowT = 0; // игровое время (с), монотонно

// ---------------- DOM ----------------
const $ = (id) => document.getElementById(id);
const els = {
  hud: $('hud'), scoreStars: $('scoreStars'), scoreArrests: $('scoreArrests'),
  starTarget: $('starTarget'), arrestTarget: $('arrestTarget'), timer: $('timer'),
  roleBadge: $('role-badge'), objective: $('objective-text'), personalStats: $('personal-stats'),
  log: $('log'), banner: $('banner'), bannerTitle: $('banner-title'), bannerSub: $('banner-sub'),
  scanWrap: $('scan-wrap'), scanBar: $('scan-bar'), scanLabel: $('scan-label'),
  prompt: $('prompt'), inventoryCard: $('inventory-card'), weaponCard: $('weapon-card'),
  minimap: $('minimap'), helpPanel: $('help-panel'), helpContent: $('help-content'),
  menu: $('menu'), endOverlay: $('end-overlay'), endEmoji: $('end-emoji'),
  endTitle: $('end-title'), endSub: $('end-sub'), endStats: $('end-stats'),
  pauseOverlay: $('pause-overlay'), touchControls: $('touch-controls'), crosshair: $('crosshair'),
};
els.starTarget.textContent = STAR_TARGET;
els.arrestTarget.textContent = ARREST_TARGET;

// ---------------- Звук (синтез, без ассетов) ----------------
let audioCtx = null, muted = false;
function initAudio() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* noop */ } }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function tone(freq, dur = 0.15, type = 'sine', gain = 0.15, slideTo = null, delay = 0) {
  if (!audioCtx || muted) return;
  const t0 = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g); g.connect(audioCtx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function noiseBurst(dur = 0.12, gain = 0.2, freq = 800) {
  if (!audioCtx || muted) return;
  const ctx = audioCtx;
  const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  src.connect(f); f.connect(g); g.connect(ctx.destination); src.start();
}
const sfx = {
  beep() { tone(880, 0.12, 'sine', 0.12); tone(1174, 0.18, 'sine', 0.1, null, 0.1); },
  alarm() { for (let i = 0; i < 3; i++) { tone(660, 0.16, 'square', 0.1, 440, i * 0.34); tone(440, 0.16, 'square', 0.1, 660, i * 0.34 + 0.17); } },
  success() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.14, null, i * 0.09)); },
  catchIt() { tone(392, 0.16, 'sawtooth', 0.14, 262); tone(262, 0.3, 'sawtooth', 0.14, 130, 0.15); noiseBurst(0.15, 0.2, 300); },
  vending() { tone(180, 0.1, 'square', 0.12, 90); noiseBurst(0.08, 0.15, 500); tone(1200, 0.08, 'sine', 0.08, null, 0.09); },
  pickup() { tone(740, 0.1, 'triangle', 0.12); tone(1108, 0.16, 'triangle', 0.12, null, 0.08); },
  buzz() { tone(140, 0.3, 'sawtooth', 0.14, 110); },
  whoosh() { noiseBurst(0.1, 0.1, 1800); },
  splash() { noiseBurst(0.25, 0.16, 900); tone(500, 0.15, 'sine', 0.08, 200); },
  win() { [523, 523, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.15, null, i * 0.16)); },
  ding() { tone(1568, 0.25, 'sine', 0.1); },
};

// ---------------- Three.js: сцена ----------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
$('game-root').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec9ee);
scene.fog = new THREE.Fog(0x9fcbe8, 95, 230);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(24, 16, 26);

const hemi = new THREE.HemisphereLight(0xd6ecff, 0x8a7a63, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d8, 2.1);
sun.position.set(28, 38, -14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -70; sun.shadow.camera.right = 70;
sun.shadow.camera.top = 50; sun.shadow.camera.bottom = -50;
sun.shadow.camera.far = 160;
sun.shadow.bias = -0.0004;
scene.add(sun);
scene.add(new THREE.AmbientLight(0xffffff, 0.25));

// ---------------- Материалы / текстуры ----------------
const matCache = new Map();
function M(color, rough = 0.85, metal = 0.0) {
  const key = color + '_' + rough + '_' + metal;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
  return matCache.get(key);
}
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function makeSignTexture(text, sub, bg = '#123a63', fg = '#ffffff', accent = '#ffd84d') {
  return canvasTexture(512, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = accent; g.fillRect(0, h - 10, w, 10);
    g.fillStyle = fg; g.textAlign = 'center';
    g.font = '900 44px Arial, sans-serif';
    g.fillText(text, w / 2, sub ? 58 : 74);
    if (sub) { g.font = '700 28px Arial, sans-serif'; g.fillStyle = accent; g.fillText(sub, w / 2, 100); }
  });
}
function emojiSprite(emoji, scale = 0.8) {
  const tex = canvasTexture(128, 128, (g) => {
    g.font = '92px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(emoji, 64, 70);
  });
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(scale, scale, 1);
  return s;
}
function textSprite(text, scale = 1.7, fg = '#ffffff', bg = 'rgba(8,16,30,0.72)') {
  const tex = canvasTexture(512, 112, (g, w, h) => {
    g.fillStyle = bg;
    g.beginPath(); g.roundRect(6, 14, w - 12, h - 28, 26); g.fill();
    g.fillStyle = fg; g.font = '900 52px Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 2);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(scale, scale * 0.22, 1);
  return s;
}

// ---------------- Мир аэропорта ----------------
const obstacles = []; // {minX,maxX,minZ,maxZ}
function addObstacle(cx, cz, w, d) {
  obstacles.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
}
function box(w, h, d, color, x, y, z, opts = {}) {
  const rad = Math.min(0.06, Math.min(w, h, d) * 0.32);
  const geo = rad > 0.008 ? new RoundedBoxGeometry(w, h, d, 2, rad) : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, opts.mat || M(color, opts.rough ?? 0.85, opts.metal ?? 0));
  mesh.position.set(x, y, z);
  if (opts.rotY) mesh.rotation.y = opts.rotY;
  mesh.castShadow = opts.cast ?? true;
  mesh.receiveShadow = opts.receive ?? true;
  (opts.parent || scene).add(mesh);
  if (opts.obstacle) addObstacle(x, z, opts.rotY && Math.abs(Math.sin(opts.rotY)) > 0.5 ? d : w, opts.rotY && Math.abs(Math.sin(opts.rotY)) > 0.5 ? w : d);
  return mesh;
}
function signPlane(text, sub, w, h, x, y, z, rotY = 0, bg, fg, accent) {
  const tex = makeSignTexture(text, sub, bg, fg, accent);
  const mat = new THREE.MeshBasicMaterial({ map: tex });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.y = rotY;
  scene.add(m);
  return m;
}

const machines = [];      // торговые автоматы
const weaponMachine = { cooldownUntil: 0 };
const scanners = [];      // арки сканеров
const pickups = [];       // сумки/чемоданы на полу
let carouselTop = null;
let deliveryRing = null;

function buildWorld() {
  // Полы
  const floorTex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#b8c4cf'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,110,130,0.55)'; g.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke();
      g.beginPath(); g.moveTo(0, i * h / 4); g.lineTo(w, i * h / 4); g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 40; i++) g.fillRect(rand(0, w), rand(0, h), 30, 6);
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(17, 12);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(102, 0.2, 70), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55 }));
  floor.position.set(0, -0.1, 0); floor.receiveShadow = true;
  scene.add(floor);
  // земля снаружи
  const outer = new THREE.Mesh(new THREE.BoxGeometry(280, 0.1, 280), M(0x7e9470, 1));
  outer.position.set(0, -0.18, -10); outer.receiveShadow = true; scene.add(outer);
  // ковровые зоны: наземная (юг) и чистая (север)
  const land = new THREE.Mesh(new THREE.BoxGeometry(94, 0.04, 23), M(0x2d4d73, 0.95));
  land.position.set(0, 0.02, 20); land.receiveShadow = true; scene.add(land);
  const air = new THREE.Mesh(new THREE.BoxGeometry(94, 0.04, 39), M(0x6b4a35, 0.95));
  air.position.set(0, 0.02, -11.5); air.receiveShadow = true; scene.add(air);
  // направляющие дорожки к сканерам
  box(1.4, 0.03, 14, 0xfbbf24, -6.5, 0.07, 22, { cast: false });
  box(1.4, 0.03, 14, 0xfbbf24, 6.5, 0.07, 22, { cast: false });
  box(14.4, 0.03, 1.4, 0xfbbf24, 0, 0.07, 29, { cast: false });
  // красная ковровая дорожка к воротам посадки
  box(3.4, 0.03, 22, 0x991b1b, 26, 0.06, -16, { cast: false });
  // ВПП снаружи (к северу)
  const runway = new THREE.Mesh(new THREE.BoxGeometry(160, 0.1, 28), M(0x3d4450, 0.95));
  runway.position.set(0, -0.06, -54); runway.receiveShadow = true; scene.add(runway);
  for (let i = -6; i < 7; i++) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.04, 0.6), M(0xf8fafc, 0.8));
    dash.position.set(i * 12, 0.02, -54); scene.add(dash);
  }

  // Периметр
  const wallC = 0xdfe7ee;
  // северная стена с окнами
  box(101, 1.0, 0.5, wallC, 0, 0.5, -32, { obstacle: true });
  box(101, 1.3, 0.5, wallC, 0, 4.0, -32, {});
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.2, side: THREE.DoubleSide });
  for (let x = -45; x <= 45; x += 9) box(0.9, 4.6, 0.7, 0xc9d6e2, x, 2.3, -32, { obstacle: true });
  const northGlass = new THREE.Mesh(new THREE.BoxGeometry(100, 2.35, 0.08), glassMat);
  northGlass.position.set(0, 2.17, -32); scene.add(northGlass);
  // декоративные полосы на стенах
  box(96, 0.55, 0.18, 0x64748b, 0, 0.62, -31.68, { cast: false });
  box(96, 0.14, 0.2, 0xfbbf24, 0, 3.25, -31.68, { cast: false });
  // южная стена с входом
  box(45.5, 4.6, 0.5, wallC, -27.75, 2.3, 32, { obstacle: true });
  box(45.5, 4.6, 0.5, wallC, 27.75, 2.3, 32, { obstacle: true });
  box(11, 1.1, 0.5, wallC, 0, 4.05, 32, {});
  box(45.5, 0.55, 0.18, 0x64748b, -27.75, 0.62, 31.68, { cast: false });
  box(45.5, 0.55, 0.18, 0x64748b, 27.75, 0.62, 31.68, { cast: false });
  box(45.5, 0.14, 0.2, 0xfbbf24, -27.75, 3.25, 31.68, { cast: false });
  box(45.5, 0.14, 0.2, 0xfbbf24, 27.75, 3.25, 31.68, { cast: false });
  for (const dx of [-2.6, 2.6]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.4, 0.1), glassMat);
    door.position.set(dx, 1.7, 32); door.rotation.y = dx > 0 ? -0.35 : 0.35; scene.add(door);
  }
  signPlane('✈ A.S.S. AIRLINES', 'ТЕРМИНАЛ СЧАСТЛИВОГО РЕЙСА', 11, 2.3, 0, 4.1, 31.7, Math.PI, '#7c2d12', '#fff7ed', '#fbbf24');
  // запад / восток
  box(0.5, 4.6, 65, wallC, -48, 2.3, 0, { obstacle: true });
  box(0.5, 4.6, 65, wallC, 48, 2.3, 0, { obstacle: true });
  box(0.18, 0.55, 64, 0x64748b, -47.68, 0.62, 0, { cast: false });
  box(0.18, 0.55, 64, 0x64748b, 47.68, 0.62, 0, { cast: false });
  box(0.2, 0.14, 64, 0xfbbf24, -47.68, 3.25, 0, { cast: false });
  box(0.2, 0.14, 64, 0xfbbf24, 47.68, 3.25, 0, { cast: false });
  signPlane('← ВЫХОД В ГОРОД', null, 7, 1.6, 47.6, 3.4, 22, -Math.PI / 2, '#155e75', '#fff', '#67e8f9');

  // Стеклянная перегородка контроля (z=8) с проёмами сканеров и служебной дверью
  const partC = 0x7c8fa6;
  const glassSeg = (x1, x2) => {
    const w = x2 - x1, cx = (x1 + x2) / 2;
    const g = new THREE.Mesh(new THREE.BoxGeometry(w, 3.2, 0.1), glassMat);
    g.position.set(cx, 1.75, CHECKPOINT_Z); scene.add(g);
    box(w, 0.35, 0.26, partC, cx, 3.5, CHECKPOINT_Z, {});
    box(w, 0.35, 0.26, partC, cx, 0.18, CHECKPOINT_Z, {});
    addObstacle(cx, CHECKPOINT_Z, w, 0.6);
  };
  glassSeg(-48, -11); glassSeg(-2, 2); glassSeg(11, 38); glassSeg(43, 48);
  // служебный проход (только обратный путь / для охраны) — проём x 38..43
  box(0.45, 3.4, 0.5, 0x475569, 38.3, 1.7, CHECKPOINT_Z, { obstacle: true });
  box(0.45, 3.4, 0.5, 0x475569, 42.7, 1.7, CHECKPOINT_Z, { obstacle: true });
  box(4.9, 0.4, 0.5, 0x475569, 40.5, 3.55, CHECKPOINT_Z, {});
  signPlane('СЛУЖЕБНЫЙ ПРОХОД', 'только на выход из чистой зоны / персонал', 5.2, 1.15, 40.5, 4.2, 8.5, 0, '#334155', '#fff', '#94a3b8');
  signPlane('↩ ВЫХОД ИЗ ЧИСТОЙ ЗОНЫ', 'или через сканеры', 5.2, 1.15, 40.5, 4.2, 7.5, Math.PI, '#334155', '#fff', '#94a3b8');
  // порог служебного прохода
  box(4.4, 0.04, 1.6, 0x94a3b8, 40.5, 0.06, 8, { cast: false });

  // Сканеры + направляющие ограждения очередей
  for (const laneX of SCANNER_LANES) {
    buildScanner(laneX);
    for (const sx of [-3.4, 3.4]) {
      for (const pz of [11, 14.6]) {
        box(0.18, 1.05, 0.18, 0x334155, laneX + sx, 0.52, pz, { obstacle: true, metal: 0.5, rough: 0.4 });
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), M(0xfacc15, 0.35, 0.6));
        knob.position.set(laneX + sx, 1.1, pz); knob.castShadow = true; scene.add(knob);
      }
      box(0.08, 0.2, 3.6, 0x991b1b, laneX + sx, 0.88, 12.8, { cast: false });
    }
  }

  // Офис охраны (юго-западный угол: x -48..-32, z 20..32; дверь в северной стене x -38..-35)
  box(0.5, 3.4, 12, 0x51627a, -32, 1.7, 26, { obstacle: true });          // восточная стена
  box(10, 3.4, 0.5, 0x51627a, -43, 1.7, 20, { obstacle: true });          // северная стена, часть 1 (-48..-38)
  box(3, 3.4, 0.5, 0x51627a, -33.5, 1.7, 20, { obstacle: true });         // северная стена, часть 2 (-35..-32)
  box(0.45, 3.4, 0.6, 0x334155, -38, 1.7, 20, { obstacle: true });        // косяки двери
  box(0.45, 3.4, 0.6, 0x334155, -35, 1.7, 20, { obstacle: true });
  box(3.6, 0.45, 0.6, 0x334155, -36.5, 3.55, 20, {});                     // притолока
  box(3.2, 0.04, 1.8, 0xfbbf24, -36.5, 0.06, 20, { cast: false });       // порог
  signPlane('🛡️ ОФИС ОХРАНЫ', 'оружейный автомат внутри', 6.4, 1.35, -36.5, 2.95, 19.62, Math.PI, '#1e3a5f', '#fff', '#60a5fa');
  signPlane('🛡️ ОХРАНА', 'выход — вперёд по жёлтому порогу', 4.6, 1.1, -36.5, 2.95, 20.38, 0, '#1e3a5f', '#fff', '#60a5fa');
  // мебель офиса (не перекрывает дверь и спавны у восточной стороны)
  box(4.2, 0.95, 1.3, 0x8a6b46, -44, 0.48, 22.6, { obstacle: true });     // стол у северо-запада
  box(5, 2.0, 0.8, 0x475569, -42, 1.0, 30.9, { obstacle: true });         // шкафчики у южной стены
  box(3, 0.8, 1.1, 0x7c3aed, -34.3, 0.4, 29.8, { obstacle: true });       // диван у восточной стены
  box(1.5, 1.1, 1.1, 0x334155, -33.2, 0.55, 22.2, { obstacle: true });    // сейф у северо-востока
  buildWeaponMachine(-46.8, 26, Math.PI / 2);

  // Стойки регистрации
  const deskDefs = [
    { x: -32, label: 'РЕГИСТРАЦИЯ A', sub: 'рейс шуток' },
    { x: -16, label: 'РЕГИСТРАЦИЯ B', sub: 'рейс багета' },
    { x: 16, label: 'РЕГИСТРАЦИЯ C', sub: 'рейс носков' },
    { x: 32, label: 'РЕГИСТРАЦИЯ D', sub: 'рейс икры' },
  ];
  for (const d of deskDefs) {
    box(7, 1.1, 1.4, 0x2563eb, d.x, 0.55, 24, { obstacle: true });
    box(7.4, 0.12, 1.7, 0xe2e8f0, d.x, 1.16, 24, {});
    box(7, 0.5, 0.9, 0x1f2937, d.x, 0.28, 25.6, {});
    signPlane('✈ A.S.S. AIRLINES', null, 3.6, 0.66, d.x, 0.62, 23.24, Math.PI, '#1e3a8a', '#ffffff', '#fbbf24');
    const s = signPlane(d.label, d.sub, 5.2, 1.15, d.x, 3.1, 24, 0, '#123a63', '#fff', '#7dd3fc');
    s.material.side = THREE.DoubleSide;
    box(0.12, 1.9, 0.12, 0x64748b, d.x - 3.2, 2.1, 24, {});
    box(0.12, 1.9, 0.12, 0x64748b, d.x + 3.2, 2.1, 24, {});
    // чемоданчики на лентах (декор)
    const proto = makeSuitcaseMesh(pick([0xef4444, 0x3b82f6, 0xf59e0b]), 0.7);
    proto.position.set(d.x + rand(-2, 2), 1.22, 24); proto.rotation.y = rand(-0.4, 0.4); scene.add(proto);
  }
  // Инфо-стойки
  box(3.4, 1.15, 1.2, 0x0ea5e9, -40, 0.57, 14, { obstacle: true });
  box(3.4, 1.15, 1.2, 0x0ea5e9, 40, 0.57, 14, { obstacle: true });
  signPlane('ИНФОРМАЦИЯ', 'спросите что угодно', 3.8, 0.95, -40, 2.55, 14, 0, '#075985', '#fff', '#67e8f9');
  signPlane('БАГАЖ 🧳', 'забытая ручная кладь — находка!', 4.2, 0.95, 40, 2.55, 14, 0, '#7c2d12', '#fff', '#fdba74');

  // Карусель багажа
  const carousel = new THREE.Group();
  carousel.position.set(36, 0, 18);
  scene.add(carousel);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.6, 0.55, 28), M(0x64748b, 0.5, 0.4));
  base.position.y = 0.28; base.castShadow = base.receiveShadow = true; carousel.add(base);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.09, 10, 40), M(0xfbbf24, 0.4, 0.5));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.57; carousel.add(rim);
  addObstacle(36, 18, 5.2, 5.2);
  carouselTop = new THREE.Group(); carouselTop.position.y = 0.62; carousel.add(carouselTop);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const sc = makeSuitcaseMesh(pick([0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0x8b5cf6]), 0.85);
    sc.position.set(Math.cos(a) * 1.75, 0.5, Math.sin(a) * 1.75);
    sc.rotation.y = -a + Math.PI / 2;
    carouselTop.add(sc);
  }
  signPlane('🧳 БАГАЖ', null, 3.8, 0.9, 36, 3.2, 18, 0, '#7c2d12', '#fff', '#fdba74');

  // Скамейки
  const bench = (x, z, rotY = 0) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
    const seat = new THREE.Mesh(new RoundedBoxGeometry(3.6, 0.18, 0.95, 2, 0.05), M(0x92400e, 0.8));
    seat.position.y = 0.48; seat.castShadow = seat.receiveShadow = true; g.add(seat);
    const back = new THREE.Mesh(new RoundedBoxGeometry(3.6, 0.75, 0.14, 2, 0.05), M(0x92400e, 0.8));
    back.position.set(0, 0.9, -0.44); back.castShadow = true; g.add(back);
    for (const lx of [-1.5, 1.5]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.48, 0.8), M(0x374151, 0.5, 0.5));
      leg.position.set(lx, 0.24, 0); g.add(leg);
    }
    const swap = Math.abs(Math.sin(rotY)) > 0.5;
    addObstacle(x, z, swap ? 1.1 : 3.8, swap ? 3.8 : 1.1);
  };
  bench(-16, 12.5); bench(17, 12.5);
  bench(-24, -14); bench(0, -14); bench(18, -14);
  bench(-16, -22); bench(2, -22);
  bench(-44, 2, Math.PI / 2); bench(44, -6, Math.PI / 2);

  // Колонны и растения
  for (const [x, z] of [[-24, 16], [24, 16], [-24, -4], [24, -4], [-24, -20], [24, -20], [-40, -16], [40, -16]]) {
    box(1.1, 4.6, 1.1, 0xcbd5e1, x, 2.3, z, { obstacle: true, metal: 0.15, rough: 0.5 });
    box(1.35, 0.35, 1.35, 0x94a3b8, x, 0.18, z, {});
    box(1.35, 0.3, 1.35, 0xf59e0b, x, 3.4, z, { cast: false });
  }
  const plant = (x, z) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.55, 12), M(0xb45309, 0.9));
    pot.position.set(x, 0.28, z); pot.castShadow = true; scene.add(pot);
    const greens = [0x2f7d32, 0x388e3c, 0x43a047, 0x1b5e20];
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(rand(0.3, 0.52), 8, 6), M(pick(greens), 0.95));
      s.position.set(x + rand(-0.32, 0.32), 0.8 + i * 0.2, z + rand(-0.32, 0.32));
      s.castShadow = true; scene.add(s);
    }
    addObstacle(x, z, 0.9, 0.9);
  };
  plant(-8, 29.5); plant(8, 29.5); plant(-45, -29.5); plant(45, -29.5);
  plant(-14, -2); plant(14, -28.5); plant(44, 28.5); plant(-46.8, 30.5); plant(-44, 17.8);

  // Балки потолка и световые панели
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff6d8, emissiveIntensity: 1.7, roughness: 0.4 });
  for (const z of [-20, -4, 12, 24]) {
    box(97, 0.35, 0.55, 0x94a3b8, 0, 4.65, z, { cast: false });
    for (let x = -40; x <= 40; x += 10) box(3.4, 0.09, 1.0, 0xffffff, x, 4.44, z, { cast: false, mat: panelMat });
  }

  // Табло рейсов и указатели
  signPlane('✈ A.S.S. AIRLINES — ТАБЛО', 'Москва… ой, шутка. Рейс 404 ЗАДЕРЖАН', 12, 2.5, 0, 3.1, -16, 0, '#0f172a', '#e2e8f0', '#f87171');
  signPlane('РЕГИСТРАЦИЯ ↓', null, 6.5, 1.25, 0, 3.3, 16, Math.PI, '#123a63', '#fff', '#7dd3fc');
  signPlane('🛂 ЗОНА КОНТРОЛЯ', 'положите запрещёнку в карманы… то есть заберите', 10, 2.0, 0, 3.6, 9.8, Math.PI, '#7f1d1d', '#fff', '#fca5a5');
  signPlane('✈ НА ПОСАДКУ →', 'чистая зона', 7, 1.45, 0, 3.3, 5.6, 0, '#14532d', '#fff', '#86efac');

  // Ворота посадки (точка сдачи товара — у выхода 13)
  buildGate(26, 'ВЫХОД 13 · ПОСАДКА');
  buildGate(-26, 'ВЫХОД 7 · КОФЕЙНЯ');
  box(4, 1.05, 1.1, 0x166534, 20.5, 0.52, -29.8, { obstacle: true });
  deliveryRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.3, 0.11, 10, 44),
    new THREE.MeshBasicMaterial({ color: 0xffd84d, transparent: true, opacity: 0.9 })
  );
  deliveryRing.rotation.x = Math.PI / 2;
  deliveryRing.position.set(DELIVERY_POINT.x, 0.09, DELIVERY_POINT.z);
  scene.add(deliveryRing);
  const ringSprite = emojiSprite('✈️', 1.25);
  ringSprite.position.set(DELIVERY_POINT.x, 3.3, DELIVERY_POINT.z);
  scene.add(ringSprite);
  signPlane('✈ СДАТЬ ТОВАР', 'контрабанда → звёзды команды', 5.2, 1.2, DELIVERY_POINT.x, 2.9, -31.5, 0, '#14532d', '#fef9c3', '#fde047');

  // Торговые автоматы (обычные вещи + иногда «интересное»)
  buildVendingMachine(-46.5, 10, Math.PI / 2, 0xdc2626, 'НАПИТКИ', '🥤', 'drinks');
  buildVendingMachine(46.5, 10, -Math.PI / 2, 0x2563eb, 'СНЕКИ', '🍫', 'snacks');
  buildVendingMachine(-24, 30.8, Math.PI, 0xdb2777, 'ПОКУПКИ', '🧸', 'souvenirs');
  buildVendingMachine(30, 30.8, Math.PI, 0x9333ea, 'СУВЕНИРЫ', '🎁', 'souvenirs');
  buildVendingMachine(-46.5, -14, Math.PI / 2, 0x0891b2, 'КОФЕ И БАНАНЫ', '☕', 'mixed');
  buildVendingMachine(46.5, -20, -Math.PI / 2, 0xea580c, 'ВСЁ ПОДРЯД', '🛍️', 'mixed');
  buildVendingMachine(-16, -30.8, 0, 0x16a34a, 'ЗДОРОВЬЕ', '🧃', 'drinks');
  buildVendingMachine(38, -30.8, 0, 0x7c3aed, 'ПОДАРКИ', '💎', 'souvenirs');

  // Подбор сумок/чемоданов (удобно: рядом с входом, каруселью и сканерами)
  buildPickup(-22, 28.5, 'suitcase', 0xdc2626);
  buildPickup(11, 28.2, 'suitcase', 0x2563eb);
  buildPickup(40, 11, 'handbag', 0xdb2777);
  buildPickup(-13, -5, 'suitcase', 0xf59e0b);
  buildPickup(13, -28, 'handbag', 0x7c3aed);
  buildPickup(-38, -25, 'handbag', 0x059669);

  buildPlane();
  // Облака
  for (let i = 0; i < 7; i++) {
    const cloud = new THREE.Group();
    const cm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false });
    for (let j = 0; j < 4; j++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(rand(2.4, 4.2), 10, 8), cm);
      s.position.set(j * rand(2.4, 3.6) - 5, rand(-0.6, 0.6), 0); s.scale.y = 0.5; cloud.add(s);
    }
    cloud.position.set(rand(-70, 70), rand(12, 20), rand(-85, -62));
    scene.add(cloud);
  }
}

function buildScanner(laneX) {
  const g = new THREE.Group(); g.position.set(laneX, 0, CHECKPOINT_Z); scene.add(g);
  const frameC = 0x334155;
  box(0.7, 3.3, 1.3, frameC, laneX - 2.8, 1.65, CHECKPOINT_Z, { obstacle: true, metal: 0.4, rough: 0.4 });
  box(0.7, 3.3, 1.3, frameC, laneX + 2.8, 1.65, CHECKPOINT_Z, { obstacle: true, metal: 0.4, rough: 0.4 });
  box(6.5, 0.6, 1.3, frameC, laneX, 3.55, CHECKPOINT_Z, { metal: 0.4, rough: 0.4 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 1.4, roughness: 0.4 });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 0.12), lightMat);
  strip.position.set(0, 3.22, 0.68); g.add(strip);
  const strip2 = strip.clone(); strip2.position.z = -0.68; g.add(strip2);
  // сенсорные панели
  box(0.18, 1.4, 0.9, 0x0ea5e9, laneX - 2.38, 1.45, CHECKPOINT_Z, { mat: new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.7 }) });
  box(0.18, 1.4, 0.9, 0x0ea5e9, laneX + 2.38, 1.45, CHECKPOINT_Z, { mat: new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.7 }) });
  // пол-датчик
  const padMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.28 });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.03, 2.6), padMat);
  pad.position.set(laneX, 0.055, CHECKPOINT_Z); scene.add(pad);
  // маяк тревоги
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 6.5, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  beacon.position.set(laneX, 5.0, CHECKPOINT_Z); scene.add(beacon);
  const spr = emojiSprite('📡', 1.0); spr.position.set(laneX, 4.4, CHECKPOINT_Z); scene.add(spr);
  scanners.push({ x: laneX, lightMat, beacon, activeUntil: 0, result: 'idle', resultUntil: 0 });
}

function buildGate(x, label) {
  const isDelivery = x > 0;
  box(6.2, 3.6, 0.35, isDelivery ? 0x166534 : 0x475569, x, 1.8, -31.8, {});
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x0f2417, roughness: 0.3, metalness: 0.3 });
  const door = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.1, 0.12), doorMat);
  door.position.set(x, 1.55, -31.58); scene.add(door);
  signPlane(label, isDelivery ? 'сдать груз — E' : 'кофе по записи', 5.4, 1.1, x, 3.95, -31.58, 0, isDelivery ? '#14532d' : '#334155', '#fff', '#fde047');
}

function makeSuitcaseMesh(color, s = 0.8) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.72 * s, 1.0 * s, 0.34 * s, 2, 0.05 * s), M(color, 0.55));
  body.position.y = 0.52 * s; body.castShadow = true; g.add(body);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.76 * s, 0.14 * s, 0.38 * s), M(0x1f2937, 0.7));
  strap.position.y = 0.66 * s; g.add(strap);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.18 * s, 0.035 * s, 8, 16, Math.PI), M(0x111827, 0.4, 0.6));
  handle.position.y = 1.04 * s; g.add(handle);
  for (const wx of [-0.24, 0.24]) {
    const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.09 * s, 8, 6), M(0x111827, 0.5));
    wheel.position.set(wx * s, 0.05, 0.1 * s); g.add(wheel);
  }
  return g;
}
function makeHandbagMesh(color, s = 0.8) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.62 * s, 0.44 * s, 0.24 * s, 2, 0.04 * s), M(color, 0.6));
  body.position.y = 0.3 * s; body.castShadow = true; g.add(body);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.2 * s, 0.03 * s, 8, 16, Math.PI), M(0x292524, 0.5));
  handle.position.y = 0.52 * s; g.add(handle);
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.14 * s, 0.1 * s, 0.05), M(0xfacc15, 0.35, 0.7));
  clasp.position.set(0, 0.48 * s, 0.14 * s); g.add(clasp);
  return g;
}

function buildVendingMachine(x, z, rotY, color, title, emoji, bias) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.7, 2.25, 0.9, 3, 0.07), M(color, 0.45, 0.25));
  body.position.y = 1.12; body.castShadow = body.receiveShadow = true; g.add(body);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.35, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.4, roughness: 0.1, metalness: 0.3 }));
  glass.position.set(-0.18, 1.25, 0.47); g.add(glass);
  // товары за стеклом
  const itemColors = [0xff6b6b, 0xffd93d, 0x6bcbff, 0x95e06b, 0xff9f45, 0xd38bff, 0x5ff2e0, 0xff7eb6, 0xf9f871];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    const it = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.1), M(itemColors[(r * 4 + c) % itemColors.length], 0.5));
    it.position.set(-0.62 + c * 0.29, 0.82 + r * 0.42, 0.4); g.add(it);
  }
  // панель оплаты
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.9, 0.06), M(0x111827, 0.4, 0.4));
  panel.position.set(0.58, 1.3, 0.47); g.add(panel);
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: color, emissiveIntensity: 0.9 });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.05), glowMat);
  strip.position.set(0, 2.12, 0.47); g.add(strip);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.42), new THREE.MeshBasicMaterial({ map: makeSignTexture(`${emoji} ${title}`, null, '#0f172a', '#ffffff', '#ffd84d') }));
  sign.position.set(0, 1.92, 0.47); g.add(sign);
  const spr = emojiSprite(emoji, 0.85); spr.position.set(x, 2.85, z); scene.add(spr);
  const swap = Math.abs(Math.sin(rotY)) > 0.5;
  addObstacle(x, z, swap ? 1.0 : 1.8, swap ? 1.8 : 1.0);
  const facing = V3(Math.sin(rotY), 0, Math.cos(rotY));
  const front = V3(x + facing.x * 1.55, 0, z + facing.z * 1.55);
  machines.push({ x, z, front, bias, title, emoji, cooldownUntil: 0, group: g, sprite: spr, kind: 'public' });
}

function buildWeaponMachine(x, z, rotY) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.9, 2.5, 1.0, 3, 0.08), M(0x1e3a5f, 0.4, 0.4));
  body.position.y = 1.25; body.castShadow = body.receiveShadow = true; g.add(body);
  const red = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 0.8 });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.06), red);
  strip.position.set(0, 2.32, 0.52); g.add(strip);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.5), new THREE.MeshBasicMaterial({ map: makeSignTexture('🔫 ОРУЖИЕ ОХРАНЫ', 'случайно при каждой покупке', '#450a0a', '#fff', '#f87171') }));
  sign.position.set(0, 2.02, 0.52); g.add(sign);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xffd9d9, transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.3 }));
  glass.position.set(-0.15, 1.2, 0.52); g.add(glass);
  // оружие на витрине
  const silhouettes = [0x111827, 0xfacc15, 0x38bdf8, 0x4ade80, 0xe2e8f0];
  for (let i = 0; i < 5; i++) {
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.08), M(silhouettes[i], 0.4, 0.5));
    gun.position.set(-0.55 + (i % 2) * 0.55, 0.85 + Math.floor(i / 2) * 0.3, 0.5);
    gun.rotation.z = rand(-0.4, 0.15); g.add(gun);
  }
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.9, 0.06), M(0x111827, 0.4, 0.4));
  panel.position.set(0.68, 1.2, 0.52); g.add(panel);
  const spr = emojiSprite('🛡️', 1.0); spr.position.set(x, 3.05, z); scene.add(spr);
  addObstacle(x, z, 1.1, 2.0);
  const facing = V3(Math.sin(rotY), 0, Math.cos(rotY));
  weaponMachine.x = x; weaponMachine.z = z;
  weaponMachine.front = V3(x + facing.x * 1.7, 0, z + facing.z * 1.7);
  weaponMachine.group = g; weaponMachine.sprite = spr;
}

function buildPickup(x, z, type, color) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rand(0, Math.PI * 2); scene.add(g);
  const mesh = type === 'suitcase' ? makeSuitcaseMesh(color, 1.0) : makeHandbagMesh(color, 1.15);
  g.add(mesh);
  const spr = emojiSprite(type === 'suitcase' ? '🧳' : '👜', 0.75);
  spr.position.set(x, type === 'suitcase' ? 1.75 : 1.35, z); scene.add(spr);
  pickups.push({ x, z, type, color, group: g, sprite: spr, available: true, respawnAt: 0 });
}

function buildPlane() {
  const plane = new THREE.Group(); plane.position.set(20, 0, -52); plane.rotation.y = 0.12; plane.scale.setScalar(1.35); scene.add(plane);
  const white = M(0xf1f5f9, 0.35, 0.2), blue = M(0x2563eb, 0.4, 0.2);
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 19, 20), white);
  fus.rotation.z = Math.PI / 2; fus.position.y = 2.6; fus.castShadow = true; plane.add(fus);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.7, 18, 14), white);
  nose.scale.set(1.7, 1, 1); nose.position.set(9.5, 2.6, 0); plane.add(nose);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 0.6, 3.4, 16), white);
  tail.rotation.z = Math.PI / 2 - 0.35; tail.position.set(-10.2, 3.0, 0); plane.add(tail);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.4, 0.3), blue);
  fin.position.set(-11.3, 5.4, 0); fin.rotation.z = 0.25; plane.add(fin);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.5, 0.1), blue);
  stripe.position.set(0, 2.15, 1.71); plane.add(stripe);
  const stripe2 = stripe.clone(); stripe2.position.z = -1.71; plane.add(stripe2);
  for (let i = 0; i < 12; i++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 0.06), M(0x0c2a44, 0.2, 0.5));
    win.position.set(-7.5 + i * 1.35, 2.95, 1.73); plane.add(win);
  }
  const wing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 11), white);
  wing.position.set(-0.5, 1.75, 0); wing.rotation.y = 0.28; wing.castShadow = true; plane.add(wing);
  for (const ez of [-2.8, 2.8]) {
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 1.9, 14), M(0x334155, 0.4, 0.5));
    eng.rotation.z = Math.PI / 2; eng.position.set(0.4, 1.15, ez); plane.add(eng);
  }
  for (const [gx, gz] of [[7, 0], [-1, 1.2], [-1, -1.2]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.2, 8), M(0x111827, 0.5, 0.5));
    leg.position.set(gx, 0.6, gz); plane.add(leg);
    const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), M(0x111827, 0.7));
    wheel.position.set(gx, 0.32, gz); plane.add(wheel);
  }
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.1),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('A.S.S. ✈', null, '#1d4ed8', '#fff', '#fff'), transparent: false }));
  logo.position.set(3, 3.3, 1.76); plane.add(logo);
}

// ---------------- Маршруты / точки ----------------
const LAND_WANDER = [
  V3(-40, 0, 29), V3(-24, 0, 29.3), V3(-8, 0, 29), V3(8, 0, 29.3), V3(24, 0, 29), V3(40, 0, 29),
  V3(-40, 0, 18.5), V3(-24, 0, 18), V3(-8, 0, 18.5), V3(8, 0, 18), V3(24, 0, 18.5),
  V3(-32, 0, 12), V3(-14, 0, 12.2), V3(0, 0, 12), V3(14, 0, 12.2), V3(32, 0, 12),
  V3(-44, 0, 10), V3(44, 0, 10),
];
const AIR_WANDER = [
  V3(-40, 0, 2), V3(-24, 0, 1.5), V3(-8, 0, 2), V3(8, 0, 1.5), V3(24, 0, 2), V3(40, 0, 2),
  V3(-32, 0, -10), V3(-14, 0, -10.5), V3(4, 0, -10), V3(32, 0, -10.5),
  V3(-38, 0, -24), V3(-18, 0, -24.5), V3(6, 0, -24), V3(38, 0, -24.5),
  V3(-44, 0, -16), V3(44, 0, -18),
];
const ALL_WANDER = [...LAND_WANDER, ...AIR_WANDER];
const GUARD_PATROL = [
  V3(-6.5, 0, 11), V3(6.5, 0, 11), V3(-6.5, 0, 5), V3(6.5, 0, 5),
  V3(0, 0, 29), V3(36, 0, 22), V3(-40, 0, 18), V3(26, 0, -24),
  V3(-16, 0, -16), V3(40.5, 0, 5), V3(-44, 0, 10), V3(44, 0, -18),
];

function isInOffice(p) { return p.x < -32 && p.z > 20; }
// --- Граф маршрутов: боты обходят стойки/скамейки по сетке узлов ---
function pointInExpanded(p, o, pad) {
  return p.x > o.minX - pad && p.x < o.maxX + pad && p.z > o.minZ - pad && p.z < o.maxZ + pad;
}
function segmentBlocked(a, b, pad = 0.48) {
  for (const o of obstacles) {
    if (pointInExpanded(a, o, pad) || pointInExpanded(b, o, pad)) continue;
    const minX = o.minX - pad, maxX = o.maxX + pad, minZ = o.minZ - pad, maxZ = o.maxZ + pad;
    let tmin = 0, tmax = 1, hit = true;
    const dx = b.x - a.x, dz = b.z - a.z;
    if (Math.abs(dx) < 1e-9) { if (a.x < minX || a.x > maxX) hit = false; }
    else {
      let t1 = (minX - a.x) / dx, t2 = (maxX - a.x) / dx;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) hit = false;
    }
    if (hit) {
      if (Math.abs(dz) < 1e-9) { if (a.z < minZ || a.z > maxZ) hit = false; }
      else {
        let t1 = (minZ - a.z) / dz, t2 = (maxZ - a.z) / dz;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) hit = false;
      }
    }
    if (hit) return true;
  }
  return false;
}
let NAV_GRID = null, NAV_INDEX = null;
function buildNavGrid() {
  NAV_GRID = []; NAV_INDEX = new Map();
  for (let ix = 0; ix <= 23; ix++) {
    for (let iz = 0; iz <= 15; iz++) {
      const p = { x: -46 + ix * 4, z: -30 + iz * 4 };
      let bad = false;
      for (const o of obstacles) if (pointInExpanded(p, o, 0.5)) { bad = true; break; }
      if (bad) continue;
      NAV_INDEX.set(ix + ',' + iz, NAV_GRID.length);
      NAV_GRID.push({ x: p.x, z: p.z, ix, iz });
    }
  }
}
function graphSegment(a, b) {
  if (!segmentBlocked(a, b)) return [b.clone()];
  if (!NAV_GRID) buildNavGrid();
  const nodes = [{ x: a.x, z: a.z, ix: -99, iz: -99 }, ...NAV_GRID, { x: b.x, z: b.z, ix: 999, iz: 999 }];
  const N = nodes.length, START = 0, TARGET = N - 1;
  const dist = new Array(N).fill(Infinity), prev = new Array(N).fill(-1), done = new Array(N).fill(false);
  dist[START] = 0;
  const neighborsOf = (i) => {
    const out = [];
    const nd = nodes[i];
    if (i === START || i === TARGET) {
      const other = i === START ? TARGET : START;
      if (!segmentBlocked(nd, nodes[other])) out.push([other, Math.hypot(nd.x - nodes[other].x, nd.z - nodes[other].z)]);
      for (let j = 1; j < N - 1; j++) {
        const o = nodes[j];
        const d = Math.hypot(nd.x - o.x, nd.z - o.z);
        if (d < 8.5 && !segmentBlocked(nd, o)) out.push([j, d]);
      }
    } else {
      const dt2 = Math.hypot(nd.x - nodes[TARGET].x, nd.z - nodes[TARGET].z);
      if (dt2 < 8.5 && !segmentBlocked(nd, nodes[TARGET])) out.push([TARGET, dt2]);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        const idx = NAV_INDEX.get((nd.ix + dx) + ',' + (nd.iz + dz));
        if (idx === undefined) continue;
        const o = NAV_GRID[idx];
        if (!segmentBlocked(nd, o)) out.push([idx + 1, Math.hypot(nd.x - o.x, nd.z - o.z)]);
      }
    }
    return out;
  };
  for (let iter = 0; iter < N; iter++) {
    let u = -1, best = Infinity;
    for (let i = 0; i < N; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
    if (u < 0 || u === TARGET) break;
    done[u] = true;
    for (const [v, c] of neighborsOf(u)) {
      if (dist[u] + c < dist[v]) { dist[v] = dist[u] + c; prev[v] = u; }
    }
  }
  if (!isFinite(dist[TARGET])) return [b.clone()];
  const pathIdx = [];
  for (let cur = TARGET; cur !== -1; cur = prev[cur]) { pathIdx.push(cur); if (cur === START) break; }
  pathIdx.reverse();
  return pathIdx.slice(1).map(i => V3(nodes[i].x, 0, nodes[i].z));
}
function smoothSegment(start, pts) {
  const full = [start, ...pts];
  const out = [];
  let i = 0;
  while (i < full.length - 1) {
    let j = full.length - 1;
    while (j > i + 1 && segmentBlocked(full[i], full[j])) j--;
    out.push(full[j].clone());
    i = j;
  }
  return out;
}
function getPathPoints(from, to, opts = {}) {
  const anchors = [from.clone()];
  if (isInOffice(from) !== isInOffice(to)) {
    if (isInOffice(from)) { anchors.push(V3(OFFICE_DOOR.x, 0, 22.3), V3(OFFICE_DOOR.x, 0, 17.7)); }
    else { anchors.push(V3(OFFICE_DOOR.x, 0, 17.7), V3(OFFICE_DOOR.x, 0, 22.3)); }
  }
  const fromLand = from.z >= CHECKPOINT_Z, toLand = to.z >= CHECKPOINT_Z;
  if (fromLand !== toLand) {
    if (opts.staffDoor) {
      if (fromLand) anchors.push(V3(40.5, 0, 10.8), V3(40.5, 0, 5.2));
      else anchors.push(V3(40.5, 0, 5.2), V3(40.5, 0, 10.8));
    } else {
      const midX = (from.x + to.x) / 2;
      const lane = Math.abs(midX - SCANNER_LANES[0]) < Math.abs(midX - SCANNER_LANES[1]) ? SCANNER_LANES[0] : SCANNER_LANES[1];
      if (fromLand) anchors.push(V3(lane, 0, 11), V3(lane, 0, 5));
      else anchors.push(V3(lane, 0, 5), V3(lane, 0, 11));
    }
  }
  anchors.push(to.clone());
  const pts = [];
  for (let i = 0; i < anchors.length - 1; i++) {
    const segPts = smoothSegment(anchors[i], graphSegment(anchors[i], anchors[i + 1]));
    for (const p of segPts) {
      if (!pts.length || Math.hypot(p.x - pts[pts.length - 1].x, p.z - pts[pts.length - 1].z) > 0.05) pts.push(p);
    }
  }
  return pts;
}

// ---------------- Люди ----------------
const persons = [];
const SKIN = [0xffd9b3, 0xf1c27d, 0xe0ac69, 0x8d5524, 0xc68642, 0xffdbac];
const SHIRT = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0x8b5cf6, 0xec4899, 0x14b8a6, 0xf97316, 0xeab308, 0x64748b, 0xffffff];
const PANTS = [0x334155, 0x1e293b, 0x57534e, 0x7c2d12, 0x1e40af, 0x3f3f46, 0x713f12];
const HAIR = [0x1f2937, 0x4b2e16, 0x92400e, 0xd6c48f, 0xb91c1c, 0x6b7280, 0xe5e7eb];
const NPC_FIRST = ['Тётя Зина', 'Дядя Женя', 'Блогерша Мила', 'Турист Коля', 'Бабушка Роза', 'Студент Гоша', 'Бизнесмен Олег', 'Медсестра Вера', 'Фотограф Пётр', 'Повар Алиса', 'Рыбак Семён', 'Учительница Нина', 'Геймер Тима', 'Пилот-любитель Борис', 'Модель Даша', 'Дедушка с кактусом', 'Спортсменка Лера', 'Шахматист Марк', 'Певица Соня', 'Строитель Витя'];
const GUARD_NAMES = ['Инспектор Крек', 'Охранник Боря', 'Сержант Липа', 'Старшина Дубинкин', 'Капитан Взгляд'];
const SMUGGLER_NAMES = ['Пассажир №7', 'Дядя с секретом', 'Тихий турист', 'Мистер Багаж', 'Незнакомец в жёлтом'];

function buildWeaponMesh(weaponId) {
  const g = new THREE.Group();
  if (weaponId === 'baton') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.72, 8), M(0x1f2937, 0.5));
    m.rotation.x = 1.1; m.position.set(0, 0.1, 0.18); g.add(m);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M(0xfacc15, 0.4, 0.5));
    tip.position.set(0, 0.3, 0.42); g.add(tip);
  } else if (weaponId === 'taser') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.3), M(0xfacc15, 0.45));
    b.position.set(0, 0, 0.14); g.add(b);
    for (const dx of [-0.03, 0.03]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), M(0xd6d3d1, 0.3, 0.8));
      p.rotation.x = Math.PI / 2; p.position.set(dx, 0.03, 0.35); g.add(p);
    }
  } else if (weaponId === 'water') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.2, 0.42), M(0x38bdf8, 0.45));
    b.position.set(0, 0.02, 0.16); g.add(b);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 10), M(0x0284c7, 0.4));
    tank.rotation.x = Math.PI / 2; tank.position.set(0, 0.13, 0.12); g.add(tank);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.24, 8), M(0xf97316, 0.45));
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.05, 0.46); g.add(barrel);
  } else if (weaponId === 'net') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 0.36), M(0x334155, 0.45, 0.3));
    b.position.set(0, 0, 0.14); g.add(b);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.18, 12, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    muzzle.rotation.x = Math.PI / 2; muzzle.position.set(0, 0.04, 0.4); g.add(muzzle);
  } else { // wand
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), M(0x111827, 0.4));
    stick.rotation.x = Math.PI / 2.4; stick.position.set(0, 0.05, 0.2); g.add(stick);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 1.2 }));
    ring.position.set(0, 0.16, 0.42); ring.rotation.x = 0.5; g.add(ring);
  }
  return g;
}

function limbMesh(rTop, rBot, len, color) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, 10), M(color, 0.85));
  m.position.y = -len / 2; m.castShadow = true;
  return m;
}

function createPerson(cfg) {
  const team = cfg.team; // 'civilian' | 'smuggler' | 'guard'
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  const skin = cfg.skin ?? pick(SKIN);
  const shirt = team === 'guard' ? 0x1e3a5f : (cfg.shirt ?? pick(SHIRT));
  const pants = team === 'guard' ? 0x172554 : (cfg.pants ?? pick(PANTS));
  const hair = cfg.hair ?? pick(HAIR);

  const shoeColor = pick([0x1f2937, 0x1f2937, 0xf8fafc, 0xef4444, 0x92400e, 0x2563eb]);
  // ноги
  const legs = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.15, 0.84, 0); inner.add(pivot);
    pivot.add(limbMesh(0.1, 0.085, 0.78, pants));
    const shoe = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.1, 0.3, 2, 0.03), M(shoeColor, 0.6));
    shoe.position.set(0, -0.8, 0.06); shoe.castShadow = true; pivot.add(shoe);
    legs.push(pivot);
  }
  // таз и торс
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.3), M(pants, 0.85));
  hips.position.y = 0.88; hips.castShadow = true; inner.add(hips);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.33, 0.72, 14), M(shirt, 0.85));
  torso.position.y = 1.24; torso.scale.z = 0.78; torso.castShadow = true; inner.add(torso);
  if (team !== 'guard' && chance(0.55)) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.13, 0.04), M(pick(SHIRT), 0.85));
    stripe.position.set(0, 1.3, 0.22); stripe.rotation.x = -0.12; inner.add(stripe);
  }
  if (team !== 'guard' && cfg.backpack) {
    const bpColor = pick([0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6, 0x111827]);
    const bp = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.58, 0.24, 2, 0.06), M(bpColor, 0.8));
    bp.position.set(0, 1.28, -0.34); bp.castShadow = true; inner.add(bp);
    const flap = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.2, 0.05, 2, 0.04), M(0x1f2937, 0.8));
    flap.position.set(0, 1.42, -0.47); inner.add(flap);
  }
  if (team === 'guard') {
    const vest = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.18, 0.5, 2, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xa3e635, emissive: 0x65a30d, emissiveIntensity: 0.55, roughness: 0.6 }));
    vest.position.y = 1.22; inner.add(vest);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.34), M(0x111827, 0.5));
    belt.position.y = 0.98; inner.add(belt);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xa16207, emissiveIntensity: 0.6, metalness: 0.7 }));
    badge.position.set(0.16, 1.42, 0.23); badge.rotation.x = -0.15; inner.add(badge);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.4, 0.03), M(0x7f1d1d, 0.7));
    tie.position.set(0, 1.3, 0.24); inner.add(tie);
  }
  // руки
  const arms = [];
  for (const sx of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * 0.37, 1.5, 0); inner.add(pivot);
    const sleeve = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), M(shirt, 0.85));
    sleeve.castShadow = true; pivot.add(sleeve);
    pivot.add(limbMesh(0.075, 0.065, 0.62, team === 'guard' ? shirt : skin));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), M(skin, 0.85));
    hand.position.y = -0.66; pivot.add(hand);
    arms.push(pivot);
  }
  // голова
  const headG = new THREE.Group(); headG.position.y = 1.78; inner.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), M(skin, 0.8));
  head.castShadow = true; headG.add(head);
  const hairStyle = team === 'guard' ? 'cap' : (cfg.hairStyle || pick(['short', 'short', 'short', 'bun', 'long', 'bald']));
  if (cfg.hat !== 'cap' && cfg.hat !== 'straw' && hairStyle !== 'bald') {
    const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.285, 14, 10), M(hair, 0.95));
    hairMesh.position.set(0, 0.07, -0.045); hairMesh.scale.set(1, 0.82, 1); headG.add(hairMesh);
    if (hairStyle === 'bun') {
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), M(hair, 0.95));
      bun.position.set(0, 0.3, -0.2); headG.add(bun);
    } else if (hairStyle === 'long') {
      const locks = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.55, 0.12, 2, 0.05), M(hair, 0.95));
      locks.position.set(0, -0.18, -0.24); headG.add(locks);
    }
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), M(skin, 0.8));
  nose.position.set(0, -0.05, 0.27); nose.scale.set(0.8, 1.1, 0.8); headG.add(nose);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), M(0x111827, 0.4));
    eye.position.set(sx * 0.095, 0.02, 0.25); headG.add(eye);
  }
  if (team === 'guard') {
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.3, 0.13, 16), M(0x172554, 0.8));
    capTop.position.y = 0.21; headG.add(capTop);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.24), M(0x172554, 0.8));
    brim.position.set(0, 0.17, 0.3); headG.add(brim);
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.11, 0.05), M(0x030712, 0.25, 0.4));
    shades.position.set(0, 0.03, 0.26); headG.add(shades);
  } else if (cfg.hat === 'cap') {
    const c = pick([0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981]);
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.29, 0.12, 14), M(c, 0.85));
    capTop.position.y = 0.2; headG.add(capTop);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.22), M(c, 0.85));
    brim.position.set(0, 0.16, 0.29); headG.add(brim);
  } else if (cfg.hat === 'straw') {
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.16, 14), M(0xe7c873, 0.95));
    top.position.y = 0.22; headG.add(top);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 18), M(0xe7c873, 0.95));
    brim.position.y = 0.14; headG.add(brim);
  }

  // сумка (для контрабандистов; у NPC — декоративный чемодан)
  const bagG = new THREE.Group(); bagG.position.set(0.52, 0.02, 0.02); inner.add(bagG);
  let decorBag = null;
  if (team === 'civilian' && cfg.decorSuitcase) {
    decorBag = makeSuitcaseMesh(cfg.decorSuitcase, 0.78);
    bagG.add(decorBag);
  }
  bagG.visible = !!decorBag;

  // оружие (правая рука)
  const weaponG = new THREE.Group(); weaponG.position.set(0, -0.66, 0.06); arms[1].add(weaponG);

  // кольцо команды под ногами
  let ring = null;
  if (team === 'guard' || cfg.isPlayer) {
    const col = cfg.isPlayer ? 0x22d3ee : 0x3b82f6;
    ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.045, 8, 28),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: cfg.isPlayer ? 0.95 : 0.55 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.04; group.add(ring);
  }

  // спрайты: имя (охрана/игрок), тревога, стан
  let nameSprite = null;
  if (team === 'guard' || cfg.isPlayer) {
    nameSprite = textSprite(cfg.name, cfg.isPlayer ? 1.9 : 1.8, cfg.isPlayer ? '#67e8f9' : '#dbeafe');
    nameSprite.position.y = 2.42; group.add(nameSprite);
  }
  const alertSprite = emojiSprite('❗', 0.75); alertSprite.position.y = 2.55; alertSprite.visible = false; group.add(alertSprite);
  const stunSprite = emojiSprite('💫', 0.8); stunSprite.position.y = 2.5; stunSprite.visible = false; group.add(stunSprite);

  group.position.copy(cfg.pos);
  scene.add(group);

  const person = {
    id: cfg.id ?? persons.length, name: cfg.name, team, isPlayer: !!cfg.isPlayer, isBot: !cfg.isPlayer,
    group, inner, parts: { legs, arms, headG, torso },
    bagG, bagMesh: null, decorBag, weaponG, ring, alertSprite, stunSprite,
    yaw: cfg.yaw ?? rand(0, Math.PI * 2), speedBase: cfg.speed ?? 2.0,
    moving: false, moveDir: new THREE.Vector3(), isSprinting: false, isSneaking: false,
    walkPhase: rand(0, 10), path: null, pathIdx: 0, dest: null,
    inventory: [], bag: 'pockets', weapon: null, weaponCdUntil: 0, swingUntil: 0,
    stunnedUntil: 0, wasStunned: false, slowUntil: 0, slowFactor: 1,
    alarmUntil: 0, revealedUntil: 0, panicUntil: 0, falseCdUntil: 0,
    scanning: null, scanCdUntil: 0, prevPos: cfg.pos.clone(),
    // бот-поля
    botState: 'idle', botTimer: rand(0, 1), thinkTimer: rand(0, 0.4),
    machineRef: null, goalItems: randInt(2, 3), patrolIdx: randInt(0, GUARD_PATROL.length - 1),
    alertTarget: null, alertUntil: 0, nextInspect: rand(6, 14), prePanicState: null,
    lastCaughtBy: null, justDeliveredUntil: 0, wanderIdleUntil: 0,
    scale: rand(0.96, 1.04),
  };
  group.scale.setScalar(person.scale);
  if (team === 'guard') assignWeapon(person, pick(WEAPONS).id, true);
  persons.push(person);
  return person;
}

function assignWeapon(person, weaponId, silent = false) {
  person.weapon = WEAPONS.find(w => w.id === weaponId) || WEAPONS[0];
  while (person.weaponG.children.length) person.weaponG.remove(person.weaponG.children[0]);
  person.weaponG.add(buildWeaponMesh(person.weapon.id));
  if (person.isPlayer && !silent) { updateWeaponHUD(); }
}

function capacityOf(person) { return person.bag === 'suitcase' ? 5 : person.bag === 'handbag' ? 3 : 2; }
function carriedStars(person) { return person.inventory.reduce((s, i) => s + i.stars, 0); }
function updateBagVisual(person) {
  if (person.decorBag) return;
  while (person.bagG.children.length) person.bagG.remove(person.bagG.children[0]);
  if (person.bag === 'suitcase') person.bagG.add(makeSuitcaseMesh(person.team === 'guard' ? 0x334155 : 0xb91c1c, 0.72));
  else if (person.bag === 'handbag') person.bagG.add(makeHandbagMesh(0xdb2777, 0.9));
  // верхушки предметов, торчащие из сумки/чемодана
  const peekCount = Math.min(3, person.inventory.length);
  for (let i = 0; i < peekCount; i++) {
    const it = person.inventory[i];
    const peek = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.24, 0.17, 2, 0.03), M(it.color, 0.6));
    peek.position.set(-0.17 + i * 0.17, person.bag === 'suitcase' ? 0.8 : 0.56, 0.02);
    peek.rotation.set(i * 0.3, i * 0.7, 0);
    person.bagG.add(peek);
  }
  person.bagG.visible = person.bag !== 'pockets';
  person.bagG.position.y = person.bag === 'suitcase' ? 0.06 : 0.28;
}

// ---------------- Частицы ----------------
const particles = [];
const particleGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
function spawnBurst(pos, color, count = 16, power = 2.4, life = 0.9, size = 1) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    const m = new THREE.Mesh(particleGeo, mat);
    m.position.copy(pos).add(V3(rand(-0.2, 0.2), rand(0.6, 1.2), rand(-0.2, 0.2)));
    m.scale.setScalar(size * rand(0.7, 1.5));
    scene.add(m);
    particles.push({
      mesh: m, life: life * rand(0.7, 1.3), maxLife: life,
      vel: V3(rand(-power, power), rand(1.6, power + 1.8), rand(-power, power)),
      spin: rand(-6, 6),
    });
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { scene.remove(p.mesh); p.mesh.material.dispose(); particles.splice(i, 1); continue; }
    p.vel.y -= 4.5 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    if (p.mesh.position.y < 0.08) { p.mesh.position.y = 0.08; p.vel.y *= -0.35; }
    p.mesh.rotation.x += p.spin * dt; p.mesh.rotation.y += p.spin * 0.7 * dt;
    p.mesh.material.opacity = clamp(p.life / p.maxLife, 0, 1);
  }
}

// ---------------- Состояние игры ----------------
const game = {
  started: false, ended: false, paused: false,
  role: 'smuggler', playerName: 'Вы',
  timeLeft: ROUND_TIME, teamStars: 0, arrests: 0,
  stats: { deliveredByPlayer: 0, caughtByPlayer: 0, falseByPlayer: 0, timesCaught: 0, scansPassed: 0, trips: 0 },
  shake: 0,
};
let player = null;

const GUARD_SPAWNS = [
  V3(-37, 0, 23.5), V3(-39.5, 0, 24.5), V3(-34.5, 0, 25.5), V3(-41, 0, 27.5), V3(-37, 0, 28.5),
];
function spawnPosFor(team, idx) {
  if (team === 'guard') return GUARD_SPAWNS[idx % GUARD_SPAWNS.length].clone();
  return V3(rand(-3.5, 3.5), 0, 29.3 - (idx % 2) * 1.6);
}

function spawnTeams() {
  const role = game.role;
  // игрок (охранник смотрит в сторону двери офиса, контрабандист — к сканерам)
  const pPos = spawnPosFor(role, 0);
  player = createPerson({
    name: game.playerName, team: role, isPlayer: true, pos: pPos,
    yaw: role === 'guard' ? Math.atan2(0.5, -3.5) : Math.PI,
    speed: role === 'guard' ? 4.3 : 4.0,
    shirt: role === 'guard' ? 0x1e3a5f : 0xfacc15,
  });
  if (role === 'guard') assignWeapon(player, pick(WEAPONS).id, true);
  // боты: всегда суммарно 4 контрабандиста и 4 охранника (игрок + боты)
  const guardNames = [...GUARD_NAMES];
  const smugNames = [...SMUGGLER_NAMES];
  const makeGuardBot = (idx) => {
    const g = createPerson({ name: guardNames.pop() || ('Охранник ' + idx), team: 'guard', pos: spawnPosFor('guard', idx), speed: 4.3 });
    setBotPath(g, V3(OFFICE_DOOR.x, 0, 17.7), 'patrol');
    return g;
  };
  const makeSmugglerBot = (idx) => {
    const s = createPerson({ name: smugNames.pop() || ('Пассажир ' + idx), team: 'smuggler', pos: spawnPosFor('smuggler', idx), speed: 2.9, backpack: chance(0.3) });
    s.botState = 'decide';
    return s;
  };
  for (let i = 1; i <= 3; i++) {
    if (role !== 'smuggler') makeSmugglerBot(i);
    if (role !== 'guard') makeGuardBot(i);
  }
  if (role === 'smuggler') makeSmugglerBot(4);
  else makeGuardBot(4);
}

// NPC-толпа
function spawnNPCs(count = 34) {
  for (let i = 0; i < count; i++) {
    const zone = chance(0.62) ? LAND_WANDER : AIR_WANDER;
    const p = pick(zone);
    const npc = createPerson({
      name: pick(NPC_FIRST),
      team: 'civilian',
      pos: V3(p.x + rand(-2, 2), 0, p.z + rand(-1.5, 1.5)),
      speed: rand(1.5, 2.3),
      hat: chance(0.35) ? pick(['cap', 'straw']) : null,
      decorSuitcase: chance(0.38) ? pick([0xef4444, 0x3b82f6, 0xf59e0b, 0x10b981, 0x8b5cf6, 0x111827]) : null,
      backpack: chance(0.3),
    });
    npc.botState = 'wander';
    npc.wanderIdleUntil = nowT + rand(0, 3);
  }
}

// ---------------- Навигация ботов ----------------
function setBotPath(person, dest, state, opts = {}) {
  person.path = getPathPoints(person.group.position, dest, opts);
  person.pathIdx = 0;
  person.dest = dest.clone();
  person.botState = state;
  person.moving = true;
}
function followPath(person, dt, speedMult = 1) {
  if (!person.path || person.pathIdx >= person.path.length) { person.moving = false; return true; }
  const target = person.path[person.pathIdx];
  const dx = target.x - person.group.position.x;
  const dz = target.z - person.group.position.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.4) {
    person.pathIdx++;
    if (person.pathIdx >= person.path.length) { person.moving = false; return true; }
    return false;
  }
  person.moveDir.set(dx / d, 0, dz / d);
  person.moving = true;
  person.moveSpeedMult = speedMult;
  return false;
}

// ---------------- Предметы / сумки ----------------
function rollItem(bias = 'mixed') {
  const contrabandChance = bias === 'drinks' ? 0.42 : bias === 'souvenirs' ? 0.68 : bias === 'snacks' ? 0.55 : 0.57;
  if (!chance(contrabandChance)) return { ...pick(NORMAL_ITEMS) };
  let total = CONTRABAND_ITEMS.reduce((s, i) => s + i.w, 0);
  let r = Math.random() * total;
  for (const item of CONTRABAND_ITEMS) { r -= item.w; if (r <= 0) return { ...item }; }
  return { ...CONTRABAND_ITEMS[0] };
}
function giveItem(person, item, sourceLabel) {
  if (person.inventory.length >= capacityOf(person)) return false;
  person.inventory.push(item);
  updateBagVisual(person);
  if (person.isPlayer) {
    updateInventoryHUD();
    const where = person.bag === 'suitcase' ? `в чемодан 🧳 (${person.inventory.length}/${capacityOf(person)})`
      : person.bag === 'handbag' ? `в сумку 👜 (${person.inventory.length}/${capacityOf(person)})`
      : 'в карманы';
    if (item.stars > 0) addLog(`Положили ${where}: ${item.emoji} ${item.name} — <b>${item.stars} ★</b>`, 'good');
    else addLog(`Положили ${where}: ${item.emoji} ${item.name} (обычная вещь)`, 'info');
  }
  return true;
}
function useMachine(person, machine) {
  if (nowT < machine.cooldownUntil) return false;
  if (person.inventory.length >= capacityOf(person)) {
    if (person.isPlayer) { sfx.buzz(); showBanner('СУМКА ПОЛНА! 🎒', 'Ищите чемодан побольше или сдайте груз у самолёта', 'bad', 1600); }
    return false;
  }
  const item = rollItem(machine.bias);
  machine.cooldownUntil = nowT + 2.5;
  const ok = giveItem(person, item);
  if (ok) {
    sfx.vending();
    spawnBurst(machine.front || person.group.position, 0x7dd3fc, 8, 1.4, 0.6, 0.7);
    if (person.isPlayer && item.stars === 0) { /* лог уже в giveItem */ }
    else if (person.isPlayer) { /* лог в giveItem */ }
  }
  return ok;
}
function pickupBagAt(person, pickup) {
  if (person.bag === 'suitcase') return false;
  if (pickup.type === 'suitcase') person.bag = 'suitcase';
  else if (person.bag === 'pockets') person.bag = 'handbag';
  updateBagVisual(person);
  pickup.available = false; pickup.respawnAt = nowT + 9;
  pickup.group.visible = false; pickup.sprite.visible = false;
  sfx.pickup();
  spawnBurst(person.group.position.clone().add(V3(0, 1, 0)), pickup.type === 'suitcase' ? 0xffd84d : 0xf9a8d4, 10, 1.6, 0.7);
  if (person.isPlayer) {
    updateInventoryHUD();
    addLog(pickup.type === 'suitcase' ? 'Чемодан взят! Теперь вещи из автоматов лягут в него (до 5 шт.) 🧳' : 'Сумка взята! Вещи из автоматов лягут в неё (до 3 шт.) 👜', 'good');
    if (person.inventory.length > 0) addLog(`Уже имеющиеся предметы теперь в ${pickup.type === 'suitcase' ? 'чемодане' : 'сумке'}: ${person.inventory.map(i => i.emoji).join(' ')}`, 'info');
  }
  return true;
}
function dropBag(person, silent = false) {
  if (person.inventory.length === 0 && person.bag === 'pockets') return false;
  const stars = carriedStars(person);
  person.inventory = [];
  person.bag = 'pockets';
  updateBagVisual(person);
  if (person.isPlayer && !silent) {
    updateInventoryHUD();
    addLog(stars > 0 ? `Сумка сброшена! Потеряно груза на ${stars} ★` : 'Сумка сброшена (пустая).', 'warn');
    sfx.buzz();
  }
  return true;
}

// ---------------- Сканер ----------------
function startScan(person) {
  const laneX = Math.abs(person.group.position.x - SCANNER_LANES[0]) < Math.abs(person.group.position.x - SCANNER_LANES[1]) ? SCANNER_LANES[0] : SCANNER_LANES[1];
  const scanner = scanners.find(s => s.x === laneX) || scanners[0];
  person.scanning = {
    scanner, start: nowT, dur: 0.95,
    wasSprinting: person.isSprinting, wasSneaking: person.isSneaking,
    stars: carriedStars(person), itemCount: person.inventory.length,
  };
  person.scanCdUntil = nowT + 3;
  scanner.activeUntil = nowT + 0.95;
  if (person.isPlayer) {
    els.scanWrap.classList.remove('hidden');
    els.scanLabel.textContent = '📡 СКАНИРОВАНИЕ… не дышите!';
    tone(520, 0.5, 'sine', 0.08, 980);
  }
}
function finishScan(person) {
  const scan = person.scanning;
  person.scanning = null;
  const scanner = scan.scanner;
  if (person.isPlayer) els.scanWrap.classList.add('hidden');
  if (person.team !== 'smuggler' || scan.stars === 0) {
    scanner.result = 'clean'; scanner.resultUntil = nowT + 1.6;
    if (person.isPlayer) { sfx.beep(); addLog('Сканер: чисто ✓', 'good'); }
    return;
  }
  let risk = 0.16 + scan.itemCount * 0.06 + scan.stars * 0.085;
  if (scan.wasSprinting) risk += 0.20;
  if (person.bag === 'suitcase') risk += 0.07;
  if (scan.wasSneaking) risk -= 0.18;
  risk = clamp(risk, 0.05, 0.85);
  const detected = Math.random() < risk;
  if (detected) {
    scanner.result = 'alarm'; scanner.resultUntil = nowT + 3;
    scanner.beacon.material.opacity = 0.4;
    person.alarmUntil = nowT + 10;
    sfx.alarm();
    spawnBurst(V3(scanner.x, 1.5, CHECKPOINT_Z), 0xff3b30, 18, 2.2, 0.9);
    alertGuards(person);
    addLog(`🚨 Сканер сработал! У ${person.isPlayer ? 'вас' : person.name} нашли контрабанду (${scan.stars} ★)`, 'bad');
    if (person.isPlayer) {
      showBanner('🚨 СКАНЕР ЗАСЁК!', 'Бегите к самолёту или сбросьте сумку (Q)! Охрана уже идёт', 'bad', 3200);
      game.stats.scansPassed += 0; // не засчитано
    } else if (player && player.team === 'guard') {
      showBanner('🚨 ТРЕВОГА У СКАНЕРА!', `${person.name} пытается пронести ${scan.stars} ★ — бегите туда!`, 'bad', 2800);
    }
  } else {
    scanner.result = 'clean'; scanner.resultUntil = nowT + 1.6;
    sfx.beep();
    if (person.isPlayer) {
      game.stats.scansPassed++;
      showBanner('✅ СКАНЕР ПРОПУСТИЛ!', `Скрыто: ${scan.stars} ★ в ${scan.itemCount} предм. Несите к самолёту!`, 'good', 2400);
      spawnBurst(person.group.position.clone().add(V3(0, 0.6, 0)), 0xffd84d, 12, 1.8, 0.8);
    }
  }
}
function alertGuards(target) {
  const guards = persons.filter(p => p.team === 'guard' && !p.isPlayer)
    .sort((a, b) => dist2D(a.group.position, target.group.position));
  for (const g of guards.slice(0, 2)) {
    g.alertTarget = target;
    g.alertUntil = nowT + 9;
    g.botState = 'chase';
    g.path = null;
  }
}

// ---------------- Задержание / ложная проверка ----------------
function findAttackTarget(user) {
  const range = (user.weapon ? user.weapon.range : 2.2) + 0.35;
  let best = null, bestD = 1e9;
  for (const p of persons) {
    if (p === user || p.team === 'guard') continue;
    if (nowT < p.stunnedUntil) continue;
    const d = dist2D(user.group.position, p.group.position);
    if (d < range && d < bestD) { bestD = d; best = p; }
  }
  return best;
}
function useWeapon(user, targetOpt = null) {
  if (!user.weapon || nowT < user.weaponCdUntil || nowT < user.stunnedUntil) return false;
  const w = user.weapon;
  user.weaponCdUntil = nowT + w.cd;
  user.swingUntil = nowT + 0.35;
  if (user.isPlayer || (player && dist2D(user.group.position, player.group.position) < 14)) {
    if (w.id === 'water') sfx.splash(); else sfx.whoosh();
  }
  const target = targetOpt || findAttackTarget(user);
  if (!target) return false;
  // повернуться к цели
  user.yaw = Math.atan2(target.group.position.x - user.group.position.x, target.group.position.z - user.group.position.z);
  if (target.team === 'guard') {
    if (user.isPlayer) addLog('Это свой охранник! Не махайте оружием.', 'warn');
    return false;
  }
  const hasLoot = target.team === 'smuggler' && (carriedStars(target) > 0 || nowT < target.alarmUntil || nowT < target.revealedUntil);
  if (target.team === 'smuggler' && hasLoot) {
    catchSmuggler(user, target);
  } else if (w.id === 'wand') {
    // сканер-лупа: безопасная проверка, чистых людей не пугаем
    spawnBurst(target.group.position.clone().add(V3(0, 1.3, 0)), 0x7dd3fc, 8, 1.2, 0.6);
    if (user.isPlayer) {
      tone(990, 0.12, 'sine', 0.1);
      addLog(`🔍 ${target.team === 'smuggler' ? 'У пассажира' : 'У человека'} ничего запрещённого нет. Чисто ✓`, 'info');
    }
  } else {
    falseCheck(user, target);
  }
  return true;
}
function catchSmuggler(catcher, target) {
  const items = [...target.inventory];
  const stars = carriedStars(target);
  const names = items.map(i => `${i.emoji} ${i.name}`).join(', ') || 'пусто';
  target.inventory = [];
  target.bag = 'pockets';
  target.alarmUntil = 0; target.revealedUntil = 0;
  target.stunnedUntil = nowT + (target.isPlayer ? 2.4 : 3.0);
  target.lastCaughtBy = catcher;
  target.scanning = null;
  if (target.isPlayer) els.scanWrap.classList.add('hidden');
  updateBagVisual(target);
  if (target.isPlayer) updateInventoryHUD();
  game.arrests++;
  els.scoreArrests.textContent = game.arrests;
  sfx.catchIt();
  spawnBurst(target.group.position.clone().add(V3(0, 0.8, 0)), 0xffd84d, 16, 2.2, 0.9);
  spawnBurst(target.group.position.clone().add(V3(0, 0.8, 0)), 0xff3b30, 10, 1.8, 0.8);
  addLog(`🚔 ${catcher.name} задержал ${target.isPlayer ? 'вас' : target.name}! Конфисковано: ${names} (${stars} ★)`, 'bad');
  if (catcher.isPlayer) {
    game.stats.caughtByPlayer++;
    showBanner('🚔 ЗАДЕРЖАНИЕ!', `+1 · конфисковано груза на ${stars} ★`, 'good', 2400);
    updatePersonalStats();
  }
  if (target.isPlayer) {
    game.stats.timesCaught++;
    game.shake = 0.5;
    showBanner('ПОЙМАЛИ! 🚔', `Конфисковано: ${names}. Охрана торжествует…`, 'bad', 3000);
    updatePersonalStats();
  }
  if (target.isBot && target.team === 'smuggler') { target.botState = 'caught'; target.path = null; }
  checkWin();
}
function falseCheck(catcher, target) {
  target.panicUntil = nowT + 4;
  // цель убегает прочь от охранника
  const away = target.group.position.clone().sub(catcher.group.position).setY(0);
  if (away.lengthSq() < 0.01) away.set(rand(-1, 1), 0, rand(-1, 1));
  away.normalize().multiplyScalar(7);
  const fleeTo = target.group.position.clone().add(away);
  fleeTo.x = clamp(fleeTo.x, BOUNDS.minX + 1, BOUNDS.maxX - 1);
  fleeTo.z = clamp(fleeTo.z, BOUNDS.minZ + 1, BOUNDS.maxZ - 1);
  if (target.team === 'civilian') {
    setBotPath(target, fleeTo, 'wander');
    target.wanderIdleUntil = nowT + 4.5;
  } else if (target.isBot && target.team === 'smuggler') {
    target.prePanicState = target.botState;
    setBotPath(target, fleeTo, 'panic');
    target.botTimer = nowT + 3.5;
  }
  catcher.falseCdUntil = nowT + 2.2;
  spawnBurst(target.group.position.clone().add(V3(0, 1.2, 0)), 0xf87171, 8, 1.5, 0.7);
  if (catcher.isPlayer) {
    game.stats.falseByPlayer++;
    sfx.buzz();
    game.shake = Math.max(game.shake, 0.25);
    showBanner('😡 НЕВИННЫЙ ЧЕЛОВЕК!', 'Ничего запрещённого у него нет. Начальство записало замечание…', 'bad', 2600);
    addLog(`⚠️ Ложное задержание! Пассажир возмущён (всего ложных: ${game.stats.falseByPlayer})`, 'warn');
    updatePersonalStats();
    if (game.stats.falseByPlayer % 3 === 0) {
      catcher.stunnedUntil = nowT + 2.5;
      addLog('📋 Начальство отстранило вас на 2.5 сек за грубость с пассажирами!', 'warn');
    }
  } else if (player && dist2D(catcher.group.position, player.group.position) < 16) {
    addLog(`😅 ${catcher.name} ошибся с пассажиром…`, 'warn');
  }
}

// ---------------- Доставка контрабанды ----------------
function deliverCargo(person) {
  const stars = carriedStars(person);
  if (stars <= 0) {
    if (person.isPlayer) {
      addLog('Здесь сдают только контрабанду со звёздами. У вас пусто (или только обычные вещи).', 'warn');
      sfx.buzz();
    }
    return false;
  }
  const items = [...person.inventory];
  person.inventory = [];
  updateBagVisual(person);
  person.justDeliveredUntil = nowT + 2;
  game.teamStars += stars;
  els.scoreStars.textContent = game.teamStars;
  sfx.success();
  spawnBurst(DELIVERY_POINT.clone().setY(1), 0xffd84d, 26, 3, 1.2, 1.2);
  spawnBurst(person.group.position.clone().add(V3(0, 1, 0)), 0x4ade80, 14, 2, 0.9);
  addLog(`✈️ ${person.isPlayer ? 'Вы' : person.name} сдали груз: ${items.map(i => i.emoji).join(' ')} = <b>${stars} ★</b> (команда: ${game.teamStars}/${STAR_TARGET})`, 'good');
  if (person.isPlayer) {
    game.stats.deliveredByPlayer += stars;
    game.stats.trips++;
    showBanner(`+${stars} ★ ДОСТАВЛЕНО!`, `Команда: ${game.teamStars} / ${STAR_TARGET} ★ · возвращайтесь за новым грузом`, 'good', 2600);
    updatePersonalStats();
  }
  checkWin();
  return true;
}

// ---------------- Конец игры ----------------
function checkWin() {
  if (game.ended || !game.started) return;
  if (game.teamStars >= STAR_TARGET) endGame('smuggler');
  else if (game.arrests >= ARREST_TARGET) endGame('guard');
}
function endGame(winner) {
  if (game.ended) return;
  game.ended = true;
  game.paused = false;
  els.pauseOverlay.classList.add('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
  const playerWon = winner === game.role;
  els.endEmoji.textContent = winner === 'draw' ? '🤝' : winner === 'smuggler' ? '🧳' : '🛡️';
  els.endTitle.textContent = winner === 'draw' ? 'НИЧЬЯ!' : playerWon ? 'ПОБЕДА! 🏆' : 'ПОРАЖЕНИЕ';
  els.endTitle.style.color = winner === 'draw' ? '#e2e8f0' : playerWon ? '#ffd84d' : '#f87171';
  let sub = '';
  if (winner === 'smuggler') sub = `Контрабандисты пронесли <b>${game.teamStars} ★</b> запрещённых товаров мимо охраны! Аэропорт в шоке, чемоданы пустые, прибыль — огромная.`;
  else if (winner === 'guard') sub = `Охрана провела <b>${game.arrests} задержаний</b> и прикрыла канал контрабанды. Пассажиры могут лететь (почти) спокойно.`;
  else sub = `Время вышло: контрабандисты ${game.teamStars}/${STAR_TARGET} ★, охрана ${game.arrests}/${ARREST_TARGET} задержаний. Слишком близко!`;
  if (!playerWon && winner !== 'draw') sub += `<br>Победила команда: <b>${winner === 'smuggler' ? '🧳 Контрабандисты' : '🛡️ Охрана'}</b>.`;
  if (playerWon) sub += `<br>Ваша команда — лучшая! ${game.role === 'smuggler' ? 'Чемоданы полны, совесть чиста (почти).' : 'Порядок в терминале восстановлен!'}`;
  els.endSub.innerHTML = sub;
  const st = game.stats;
  let rows = `🧳 Доставлено командой: <b>${game.teamStars} ★</b><br>🚔 Задержаний командой: <b>${game.arrests}</b><br>`;
  if (game.role === 'smuggler') {
    rows += `⭐ Вы лично доставили: <b>${st.deliveredByPlayer} ★</b> за ${st.trips} ходок<br>`;
    rows += `✅ Сканер пропустил вас: <b>${st.scansPassed}</b> раз · 🚔 поймали вас: <b>${st.timesCaught}</b>`;
  } else {
    rows += `🚔 Вы лично задержали: <b>${st.caughtByPlayer}</b><br>`;
    rows += `😡 Ложных проверок: <b>${st.falseByPlayer}</b> (пассажиры всё помнят)`;
  }
  els.endStats.innerHTML = rows;
  els.endOverlay.classList.remove('hidden');
  sfx.win();
  if (player) spawnBurst(player.group.position.clone().add(V3(0, 1.4, 0)), 0xffd84d, 40, 3.5, 1.6, 1.3);
  spawnBurst(DELIVERY_POINT.clone().setY(1.5), 0x4ade80, 30, 3, 1.4, 1.2);
}

// ---------------- ИИ ботов ----------------
function nearestMachine(pos, biasPref = null) {
  const list = biasPref ? machines.filter(m => m.bias === biasPref) : machines;
  const pool = list.length ? list : machines;
  return pool.slice().sort((a, b) => dist2D(a.front, pos) - dist2D(b.front, pos))[0];
}
function smugglerDecide(p) {
  // сначала иногда взять большой чемодан
  if (p.bag !== 'suitcase' && chance(0.4)) {
    const s = pickups.find(x => x.available && x.type === 'suitcase') || pickups.find(x => x.available);
    if (s) { setBotPath(p, V3(s.x, 0, s.z), 'toBag'); p.machineRef = s; return; }
  }
  const m = chance(0.3) ? nearestMachine(p.group.position, 'souvenirs') : nearestMachine(p.group.position);
  setBotPath(p, m.front.clone(), 'toMachine');
  p.machineRef = m;
}
function updateSmugglerBot(p, dt) {
  if (nowT < p.stunnedUntil) return;
  if (p.wasStunned) { /* обработал ниже через 'caught' */ }
  // тревога: бежать к самолёту
  const alarmed = nowT < p.alarmUntil;
  // охранник совсем рядом и груз есть — иногда сбросить сумку и смыться
  p.thinkTimer -= dt;
  if (p.thinkTimer <= 0) {
    p.thinkTimer = 0.5;
    if (carriedStars(p) > 0 && !alarmed) {
      for (const g of persons) {
        if (g.team === 'guard' && dist2D(g.group.position, p.group.position) < 1.7 && chance(0.4)) {
          dropBag(p, true);
          addLog(`💨 ${p.name} сбросил сумку и растворился в толпе!`, 'info');
          p.prePanicState = 'decide';
          setBotPath(p, V3(rand(-6, 6), 0, 29.3), 'panic');
          p.botTimer = nowT + 3;
          break;
        }
      }
    }
  }

  switch (p.botState) {
    case 'caught': {
      // только что вышел из стана — вернуться ко входу
      p.botState = 'return';
      p.inventory = [];
      setBotPath(p, V3(rand(-3, 3), 0, 29.3), 'return', { staffDoor: p.group.position.z < CHECKPOINT_Z });
      break;
    }
    case 'decide': smugglerDecide(p); break;
    case 'toBag': {
      if (followPath(p, dt, 1)) {
        const pk = pickups.find(x => x.available && Math.hypot(x.x - p.group.position.x, x.z - p.group.position.z) < 1.6);
        if (pk) pickupBagAt(p, pk);
        smugglerDecide(p);
      }
      break;
    }
    case 'toMachine': {
      if (followPath(p, dt, 1)) {
        p.botState = 'grabbing'; p.botTimer = nowT + rand(0.8, 1.4);
      }
      break;
    }
    case 'grabbing': {
      p.moving = false;
      if (nowT >= p.botTimer) {
        const m = p.machineRef;
        let grabbed = false;
        if (m) grabbed = useMachine(p, m);
        if (p.inventory.length >= Math.min(p.goalItems, capacityOf(p)) || p.inventory.length >= capacityOf(p)) {
          // пора к сканеру (если есть хоть что-то); если пусто — ещё круг
          if (p.inventory.length === 0) smugglerDecide(p);
          else {
            const lane = pick(SCANNER_LANES);
            if (p.group.position.z < CHECKPOINT_Z) {
              setBotPath(p, V3(DELIVERY_POINT.x, 0, DELIVERY_POINT.z + 0.6), 'toGate');
            } else {
              setBotPath(p, V3(lane, 0, 2.9), 'toScanner');
            }
          }
        } else {
          // добрать ещё в другом автомате
          const nm = nearestMachine(p.group.position);
          if (nm === m) { p.botState = 'grabbing'; p.botTimer = nowT + 2.6; }
          else { setBotPath(p, nm.front.clone(), 'toMachine'); p.machineRef = nm; }
        }
      }
      break;
    }
    case 'toScanner': {
      const nearCheckpoint = Math.abs(p.group.position.z - CHECKPOINT_Z) < 3.2;
      p.isSneaking = nearCheckpoint && !alarmed;
      const arrived = followPath(p, dt, alarmed ? 1.7 : nearCheckpoint ? 0.62 : 1.05);
      p.isSneaking = nearCheckpoint && !alarmed;
      if (arrived && p.group.position.z < CHECKPOINT_Z) {
        setBotPath(p, V3(DELIVERY_POINT.x, 0, DELIVERY_POINT.z + 0.6), 'toGate');
      } else if (arrived) {
        // не пропустил сканер (застрял) — попробовать снова
        const lane = pick(SCANNER_LANES);
        setBotPath(p, V3(lane, 0, 2.9), 'toScanner');
      }
      break;
    }
    case 'toGate': {
      const arrived = followPath(p, dt, alarmed ? 1.75 : 1.05);
      if (arrived) { p.botState = 'delivering'; p.botTimer = nowT + 1.1; }
      break;
    }
    case 'delivering': {
      p.moving = false;
      if (nowT >= p.botTimer) {
        const had = carriedStars(p);
        if (had > 0) deliverCargo(p);
        else p.inventory = [];
        p.goalItems = randInt(2, 4);
        setBotPath(p, V3(rand(-3, 3), 0, 29.3), 'return', { staffDoor: true });
      }
      break;
    }
    case 'return': {
      if (followPath(p, dt, 1.05)) smugglerDecide(p);
      break;
    }
    case 'panic': {
      if (followPath(p, dt, 1.6) || nowT > p.botTimer) {
        const resume = p.prePanicState && p.prePanicState !== 'panic' ? p.prePanicState : 'decide';
        if (resume === 'decide') smugglerDecide(p);
        else p.botState = resume === 'caught' ? 'decide' : resume;
        if (p.botState === 'toMachine' && !p.path) smugglerDecide(p);
      }
      break;
    }
    default: p.botState = 'decide'; break;
  }
  if (p.botState !== 'toScanner') p.isSneaking = false;
}

function updateGuardBot(p, dt) {
  if (nowT < p.stunnedUntil || nowT < p.falseCdUntil) { p.moving = false; return; }
  p.thinkTimer -= dt;
  const shouldThink = p.thinkTimer <= 0;
  if (shouldThink) p.thinkTimer = 0.4;

  // активная цель тревоги
  let target = null;
  if (p.alertTarget && nowT < p.alertUntil && nowT >= p.alertTarget.stunnedUntil) {
    const t = p.alertTarget;
    if (nowT < t.alarmUntil || nowT < t.revealedUntil) target = t;
  }
  // поиск подозрительного по видимым признакам
  if (!target && shouldThink) {
    let bestScore = 0;
    for (const o of persons) {
      if (o === p || o.team === 'guard' || nowT < o.stunnedUntil) continue;
      const d = dist2D(p.group.position, o.group.position);
      let score = 0;
      if (nowT < o.alarmUntil) score = 100 - d * 0.4;
      else if (o.isSprinting && o.bag === 'suitcase' && d < 13) score = 58;
      else if (o.isSprinting && d < 7) score = 34;
      else if (o.bag === 'suitcase' && o.group.position.z < 0 && dist2D(o.group.position, DELIVERY_POINT) < 5 && o.moving) score = 48;
      if (score > bestScore) { bestScore = score; target = o; }
    }
    if (target && bestScore >= 45) {
      p.alertTarget = target; p.alertUntil = nowT + 7; p.botState = 'chase';
    } else target = null;
  }

  if (target) {
    p.botState = 'chase';
    if (shouldThink || !p.path) {
      setBotPath(p, target.group.position.clone(), 'chase');
    }
    const arrived = followPath(p, dt, 1.32);
    const range = (p.weapon ? p.weapon.range : 2.2);
    const d = dist2D(p.group.position, target.group.position);
    if (d < range + 0.25 && nowT >= p.weaponCdUntil) {
      useWeapon(p, target);
      p.alertTarget = null; p.alertUntil = 0;
      if (nowT < target.stunnedUntil) { p.botState = 'patrol'; p.path = null; }
    } else if (arrived && d > range + 1) {
      // цель ушла — переопределить маршрут
      setBotPath(p, target.group.position.clone(), 'chase');
    }
    return;
  }

  // случайная проверка вблизи (иногда ловит гружёного контрабандиста)
  if (shouldThink && nowT >= p.nextInspect) {
    p.nextInspect = nowT + rand(11, 19);
    let nearest = null, nd = 1e9;
    for (const o of persons) {
      if (o === p || o.team === 'guard' || nowT < o.stunnedUntil) continue;
      const d = dist2D(p.group.position, o.group.position);
      if (d < nd) { nd = d; nearest = o; }
    }
    if (nearest && nd < 2.4 && (nearest.isSprinting || nearest.bag === 'suitcase' || chance(0.35))) {
      useWeapon(p, nearest);
      return;
    }
  }

  // патруль
  if (p.botState !== 'patrol' || !p.path) {
    p.patrolIdx = (p.patrolIdx + 1) % GUARD_PATROL.length;
    setBotPath(p, GUARD_PATROL[p.patrolIdx].clone(), 'patrol');
  }
  if (followPath(p, dt, 0.95)) {
    p.moving = false;
    p.botTimer -= dt;
    if (p.botTimer <= 0) {
      p.botTimer = rand(1.2, 3.2);
      p.patrolIdx = (p.patrolIdx + randInt(1, 3)) % GUARD_PATROL.length;
      setBotPath(p, GUARD_PATROL[p.patrolIdx].clone(), 'patrol');
    }
  }
}

function updateNPC(p, dt) {
  if (nowT < p.panicUntil) { followPath(p, dt, 1.9); return; }
  if (nowT < p.wanderIdleUntil && !p.path) { p.moving = false; return; }
  if (!p.path || followPath(p, dt, 1)) {
    p.moving = false;
    if (nowT >= p.wanderIdleUntil) {
      p.wanderIdleUntil = nowT + rand(0.6, 3.5);
      const dest = pick(ALL_WANDER).clone();
      dest.x += rand(-1.6, 1.6); dest.z += rand(-1.2, 1.2);
      setBotPath(p, dest, 'wander');
    }
  }
}

// ---------------- Движение и столкновения ----------------
function resolveCollisions(person) {
  const pos = person.group.position;
  const r = 0.42;
  pos.x = clamp(pos.x, BOUNDS.minX, BOUNDS.maxX);
  pos.z = clamp(pos.z, BOUNDS.minZ, BOUNDS.maxZ);
  for (const o of obstacles) {
    if (pos.x > o.minX - r && pos.x < o.maxX + r && pos.z > o.minZ - r && pos.z < o.maxZ + r) {
      const pushL = (pos.x - (o.minX - r));
      const pushR = ((o.maxX + r) - pos.x);
      const pushT = (pos.z - (o.minZ - r));
      const pushB = ((o.maxZ + r) - pos.z);
      const minPush = Math.min(pushL, pushR, pushT, pushB);
      if (minPush === pushL) pos.x = o.minX - r;
      else if (minPush === pushR) pos.x = o.maxX + r;
      else if (minPush === pushT) pos.z = o.minZ - r;
      else pos.z = o.maxZ + r;
    }
  }
  // служебная дверь: на север (в чистую зону) — только охране
  if (person.prevPos.z >= CHECKPOINT_Z && pos.z < CHECKPOINT_Z) {
    if (pos.x > 38.3 && pos.x < 42.7 && person.team !== 'guard') {
      pos.z = CHECKPOINT_Z + 0.45;
    }
  }
}
function separatePersons() {
  for (let i = 0; i < persons.length; i++) {
    const a = persons[i];
    for (let j = i + 1; j < persons.length; j++) {
      const b = persons[j];
      const dx = b.group.position.x - a.group.position.x;
      const dz = b.group.position.z - a.group.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.0001 && d2 < 0.55) {
        const d = Math.sqrt(d2);
        const push = (0.74 - d) * 0.5;
        const nx = dx / d, nz = dz / d;
        a.group.position.x -= nx * push; a.group.position.z -= nz * push;
        b.group.position.x += nx * push; b.group.position.z += nz * push;
      }
    }
  }
}

function updatePersonMovement(p, dt) {
  p.prevPos.copy(p.group.position);
  const stunned = nowT < p.stunnedUntil;
  const scanning = !!p.scanning;
  let speed = 0;
  p.isSprinting = false;
  if (!stunned && !scanning && p.moving) {
    let sp = p.speedBase * (p.moveSpeedMult || 1);
    // isSneaking только помечает риск сканера: скорость уже учтена множителем контроллера
    if (nowT < p.slowUntil) sp *= p.slowFactor;
    if (p.moveSpeedMult && p.moveSpeedMult > 1.25) p.isSprinting = true;
    speed = sp;
    p.group.position.addScaledVector(p.moveDir, sp * dt);
    const targetYaw = Math.atan2(p.moveDir.x, p.moveDir.z);
    p.yaw = angleLerp(p.yaw, targetYaw, clamp(dt * 10, 0, 1));
  } else {
    p.moving = false;
  }
  resolveCollisions(p);
  // служебная дверь для игрока-охранника и общий запрет уже учтён в resolve
  p.group.rotation.y = p.yaw;

  // сканирование при переходе через арку (юг -> север)
  if (!scanning && p.prevPos.z > CHECKPOINT_Z + 0.6 && p.group.position.z <= CHECKPOINT_Z + 0.6 && nowT >= p.scanCdUntil) {
    const inLane = SCANNER_LANES.some(lx => Math.abs(p.group.position.x - lx) < 3.4 && Math.abs(p.prevPos.x - lx) < 4.4);
    if (inLane) {
      if (p.team === 'smuggler') startScan(p);
      else if (p.isPlayer) { /* охрана/NPC проходят свободно */ }
    }
  }
  if (p.scanning) {
    const prog = clamp((nowT - p.scanning.start) / p.scanning.dur, 0, 1);
    if (p.isPlayer) els.scanBar.style.width = (prog * 100).toFixed(0) + '%';
    if (prog >= 1) finishScan(p);
  }

  // выход из стана
  if (p.wasStunned && !stunned && p.isPlayer && p.team === 'smuggler') {
    const sp = spawnPosFor(p.team, 0);
    p.group.position.copy(sp);
    p.path = null; p.moving = false;
    // мгновенно переносим камеру за плечо игрока
    camera.position.copy(computeCamDesired());
    addLog('Вы пришли в себя у входа в терминал. Карманы пусты…', 'info');
    spawnBurst(p.group.position.clone().add(V3(0, 1, 0)), 0x7dd3fc, 12, 1.6, 0.7);
  }
  if (stunned && p.isBot && p.team === 'smuggler' && p.botState !== 'caught') p.botState = 'caught';
  p.wasStunned = stunned;

  // анимация
  const movingNow = !stunned && !scanning && speed > 0.05;
  p.walkPhase += dt * (movingNow ? speed * 2.7 : 0);
  const ph = p.walkPhase;
  const swing = movingNow ? 1 : 0;
  const t = clamp(dt * 12, 0, 1);
  const legL = p.parts.legs[0], legR = p.parts.legs[1];
  const armL = p.parts.arms[0], armR = p.parts.arms[1];
  legL.rotation.x = lerp(legL.rotation.x, Math.sin(ph) * 0.72 * swing, t);
  legR.rotation.x = lerp(legR.rotation.x, -Math.sin(ph) * 0.72 * swing, t);
  armL.rotation.x = lerp(armL.rotation.x, -Math.sin(ph) * 0.6 * swing, t);
  const holding = (p.team === 'guard' && p.weapon) || p.bag !== 'pockets';
  let armRTarget = holding ? 0.18 : Math.sin(ph) * 0.6 * swing;
  if (nowT < p.swingUntil) armRTarget = -1.5;
  if (stunned) armRTarget = -2.4;
  armR.rotation.x = lerp(armR.rotation.x, armRTarget, t);
  armL.rotation.x = stunned ? lerp(armL.rotation.x, -2.2, t) : armL.rotation.x;
  // падение при стане
  const fallT = stunned ? -1.35 : 0;
  p.inner.rotation.x = lerp(p.inner.rotation.x, fallT, clamp(dt * 7, 0, 1));
  p.inner.position.y = movingNow ? Math.abs(Math.sin(ph)) * 0.07 : Math.sin(nowT * 1.6 + p.id) * 0.015;
  if (p.isSneaking && !stunned) p.inner.position.y -= 0.13;
  p.inner.rotation.z = movingNow ? Math.sin(ph) * 0.04 : 0;
  // спрайты состояний
  p.alertSprite.visible = nowT < p.alarmUntil && !stunned;
  p.stunSprite.visible = stunned;
  if (p.ring && p.isPlayer) { const s = 1 + Math.sin(nowT * 4) * 0.06; p.ring.scale.set(s, s, 1); }
}
function updateAllPersons(dt) {
  for (const p of persons) {
    p.moveSpeedMult = 1;
    if (p.isPlayer) updatePlayer(dt);
    else if (p.team === 'civilian') updateNPC(p, dt);
    else if (p.team === 'smuggler') updateSmugglerBot(p, dt);
    else if (p.team === 'guard') updateGuardBot(p, dt);
    updatePersonMovement(p, dt);
  }
  separatePersons();
}

// ---------------- Игрок: ввод ----------------
const keys = {};
let camYaw = 0, camPitch = 0.34;
let pointerLocked = false;
const touchVec = { x: 0, y: 0, active: false };
let touchSprint = false;

function updatePlayer(dt) {
  if (!player) return;
  const p = player;
  p.moveSpeedMult = 1;
  if (nowT < p.stunnedUntil || p.scanning || game.paused || game.ended) { p.moving = false; return; }
  let ix = 0, iz = 0;
  if (keys['KeyW'] || keys['ArrowUp']) iz += 1;
  if (keys['KeyS'] || keys['ArrowDown']) iz -= 1;
  if (keys['KeyA']) ix -= 1;
  if (keys['KeyD']) ix += 1;
  if (touchVec.active) { ix += touchVec.x; iz += -touchVec.y; }
  const len = Math.hypot(ix, iz);
  if (len < 0.08) { p.moving = false; return; }
  ix /= Math.max(1, len); iz /= Math.max(1, len);
  // камера: yaw=0 -> камера южнее игрока, смотрим на север (-Z)
  const fwd = V3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
  const right = V3(Math.cos(camYaw), 0, -Math.sin(camYaw));
  const dir = V3(0, 0, 0).addScaledVector(fwd, iz).addScaledVector(right, ix).normalize();
  p.moveDir.copy(dir);
  p.moving = true;
  const sprinting = keys['ShiftLeft'] || keys['ShiftRight'] || touchSprint;
  const sneaking = keys['KeyC'];
  p.isSneaking = !!sneaking && !sprinting;
  if (sprinting) { p.moveSpeedMult = 1.58; p.isSprinting = true; }
  else if (sneaking) p.moveSpeedMult = 0.58;
  else if (len > 1) p.moveSpeedMult = 1.15;
}

// ---------------- Интерактив игрока ----------------
let currentInteract = null;
function findInteractable() {
  if (!player || game.ended || nowT < player.stunnedUntil || player.scanning) return null;
  const pos = player.group.position;
  const cands = [];
  const dTo = (x, z) => Math.hypot(pos.x - x, pos.z - z);
  if (player.team === 'guard') {
    const dW = dTo(weaponMachine.front.x, weaponMachine.front.z);
    if (dW < 2.3) cands.push({ type: 'weapon', label: 'Купить случайное оружие в автомате охраны', d: dW });
  } else {
    const dW = dTo(weaponMachine.front.x, weaponMachine.front.z);
    if (dW < 2.3) cands.push({ type: 'weaponLocked', label: 'Оружейный автомат — только для охраны 🔒', d: dW });
    // сдача товара
    const dDel = dTo(DELIVERY_POINT.x, DELIVERY_POINT.z);
    if (dDel < 2.8) cands.push({ type: 'deliver', label: carriedStars(player) > 0 ? `Сдать контрабанду (${carriedStars(player)} ★)` : 'Сдать товар (у вас нет ★-контрабанды)', d: dDel });
    // сумки на полу
    for (const pk of pickups) {
      if (!pk.available) continue;
      const d = dTo(pk.x, pk.z);
      if (d < 1.9) cands.push({ type: 'pickup', pickup: pk, label: pk.type === 'suitcase' ? 'Взять чемодан 🧳 — потом кладите в него вещи из автоматов (до 5 шт.)' : 'Взять сумку 👜 — вещи из автоматов лягут внутрь (до 3 шт.)', d });
    }
  }
  if (player.team === 'smuggler') {
    for (const m of machines) {
      const d = dTo(m.front.x, m.front.z);
      if (d < 2.1) {
        const cd = nowT < m.cooldownUntil;
        const whereTxt = player.bag === 'suitcase' ? 'положить случайную вещь в ЧЕМОДАН 🧳'
          : player.bag === 'handbag' ? 'положить случайную вещь в СУМКУ 👜'
          : 'взять случайную вещь в карманы (чемодан 🧳 найдёте у входа и карусели)';
        cands.push({ type: 'machine', machine: m, label: cd ? `${m.emoji} ${m.title} перезаряжается…` : `${m.emoji} «${m.title}»: ${whereTxt}`, d });
      }
    }
    // карусель багажа
    const dCar = dTo(36, 18);
    if (dCar < 3.6) cands.push({ type: 'carousel', label: 'Открыть забытый чемодан с карусели 🧳', d: dCar });
  } else {
    for (const m of machines) {
      const d = dTo(m.front.x, m.front.z);
      if (d < 2.1) cands.push({ type: 'snack', machine: m, label: `${m.emoji} Купить снак (охране оно не надо)`, d });
    }
  }
  // охрана рядом с подозрительным — подсказка про оружие
  if (player.team === 'guard') {
    const t = findAttackTarget(player);
    if (t && (t.team === 'smuggler')) {
      cands.push({ type: 'hintAttack', label: `ЛКМ / F — применить: ${player.weapon.emoji} ${player.weapon.name}`, d: 0.5 });
    }
  }
  cands.sort((a, b) => a.d - b.d);
  return cands.find(c => c.type !== 'hintAttack') || cands[0] || null;
}
function doInteract() {
  if (!currentInteract || !player) return;
  const c = currentInteract;
  if (c.type === 'machine') {
    if (nowT < c.machine.cooldownUntil) { sfx.buzz(); return; }
    useMachine(player, c.machine);
  } else if (c.type === 'snack') {
    if (nowT < c.machine.cooldownUntil) { sfx.buzz(); return; }
    c.machine.cooldownUntil = nowT + 2;
    sfx.vending();
    addLog('Вы купили снак. Охрана сыта, преступность в шоке.', 'info');
    spawnBurst(player.group.position.clone().add(V3(0, 1.2, 0)), 0xfbbf24, 8, 1.2, 0.6);
  } else if (c.type === 'weapon') {
    if (nowT < weaponMachine.cooldownUntil) { sfx.buzz(); addLog('Оружейный автомат перезаряжается…', 'warn'); return; }
    weaponMachine.cooldownUntil = nowT + 1;
    const w = pick(WEAPONS);
    assignWeapon(player, w.id);
    sfx.pickup();
    spawnBurst(weaponMachine.front.clone().setY(1.3), 0xf87171, 16, 2, 0.9);
    showBanner(`${w.emoji} ${w.name.toUpperCase()}`, w.desc, 'info', 2400);
    addLog(`Куплено в оружейном автомате: ${w.emoji} <b>${w.name}</b> — ${w.desc}`, 'info');
  } else if (c.type === 'weaponLocked') {
    sfx.buzz();
    addLog('Охранник за стеклом покачал головой. Автомат только для охраны.', 'warn');
  } else if (c.type === 'deliver') {
    deliverCargo(player);
    if (carriedStars(player) === 0 && player.inventory.length > 0) { /* deliverCargo сам очистил при успехе */ }
    if (player.inventory.length === 0) updateInventoryHUD();
  } else if (c.type === 'pickup') {
    pickupBagAt(player, c.pickup);
  } else if (c.type === 'carousel') {
    if (nowT < (game._carouselCd || 0)) { sfx.buzz(); return; }
    game._carouselCd = nowT + 6;
    sfx.vending();
    // сначала пробуем дать чемодан, иначе предмет
    if (player.bag !== 'suitcase' && chance(0.55)) {
      player.bag = 'suitcase'; updateBagVisual(player); updateInventoryHUD();
      addLog('Чемодан с карусели ваш! Вместимость — 5 🧳', 'good');
      showBanner('🧳 ЧЕМОДАН НАЙДЕН!', 'Вместимость сумки увеличена до 5 предметов', 'good', 2200);
    } else if (player.inventory.length < capacityOf(player)) {
      const item = rollItem('souvenirs');
      giveItem(player, item);
      addLog(`В чемодане нашлось: ${item.emoji} ${item.name}${item.stars ? ` — <b>${item.stars} ★</b>` : ''}`, item.stars ? 'good' : 'info');
    } else {
      sfx.buzz();
      addLog('Карусельный чемодан не лезет: сумка полна!', 'warn');
    }
    spawnBurst(V3(36, 1.2, 19), 0xfdba74, 12, 1.8, 0.8);
  } else if (c.type === 'hintAttack') {
    useWeapon(player);
  }
}
function updatePrompt() {
  if (!game.started || game.ended) { els.prompt.classList.add('hidden'); return; }
  currentInteract = findInteractable();
  if (currentInteract) {
    els.prompt.innerHTML = `<span class="key">E</span>${currentInteract.label}`;
    els.prompt.classList.remove('hidden');
  } else els.prompt.classList.add('hidden');
}

// ---------------- HUD ----------------
function addLog(html, type = 'info') {
  const div = document.createElement('div');
  div.className = 'log-item ' + type;
  div.innerHTML = html;
  els.log.prepend(div);
  while (els.log.children.length > 6) els.log.lastChild.remove();
  [...els.log.children].forEach((ch, i) => ch.classList.toggle('old', i > 2));
  setTimeout(() => { if (div.parentNode) div.remove(); }, 9000);
}
let bannerTimeout = null;
function showBanner(title, sub, type = 'info', dur = 2500) {
  els.bannerTitle.textContent = title;
  els.bannerSub.textContent = sub || '';
  els.banner.className = type;
  els.banner.classList.remove('hidden');
  if (bannerTimeout) clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => els.banner.classList.add('hidden'), dur);
}
function updateInventoryHUD() {
  if (!player || player.team !== 'smuggler') return;
  const cap = capacityOf(player);
  const stars = carriedStars(player);
  const bagEmoji = player.bag === 'suitcase' ? '🧳' : player.bag === 'handbag' ? '👜' : '🎒';
  const bagName = player.bag === 'suitcase' ? 'Чемодан' : player.bag === 'handbag' ? 'Сумка' : 'Карманы';
  let html = `<h4>${bagEmoji} ${bagName}: ${player.inventory.length}/${cap} · ${stars} ★</h4>`;
  if (player.inventory.length === 0) {
    html += player.bag === 'suitcase'
      ? '<div style="opacity:.85">Пусто. Подойдите к автомату 🥤 и нажмите <b>E</b> — вещь сама ляжет в чемодан.</div>'
      : player.bag === 'handbag'
        ? '<div style="opacity:.85">Пусто. Подойдите к автомату 🥤 и нажмите <b>E</b> — вещь сама ляжет в сумку.</div>'
        : '<div style="opacity:.85">Пусто. Сначала возьмите чемодан 🧳 у входа или карусели (E), потом у автоматов жмите E — вещи лягут внутрь.</div>';
  }
  else html += player.inventory.map(i => `<span class="inv-item ${i.stars ? 'star' : ''}">${i.emoji} ${i.name}${i.stars ? ` <b>${i.stars}★</b>` : ''}</span>`).join('');
  if (player.inventory.length >= cap) html += '<div class="cap-full">Полная сумка! Несите через сканер к самолёту ✈️</div>';
  html += '<div style="opacity:.75;margin-top:4px">Q — сбросить сумку · C — красться</div>';
  els.inventoryCard.innerHTML = html;
}
function updateWeaponHUD() {
  if (!player || player.team !== 'guard' || !player.weapon) return;
  const w = player.weapon;
  els.weaponCard.innerHTML = `<h4>🔫 Оружие охраны</h4><div style="font-size:15px;font-weight:800">${w.emoji} ${w.name}</div><div style="opacity:.9">${w.desc}</div><div style="opacity:.8;margin-top:2px">Дальность: ${w.range} м · перезарядка: ${w.cd} с<br>ЛКМ / F — применить · в офисе автомат меняет оружие</div>`;
}
function updatePersonalStats() {
  if (!player) return;
  const st = game.stats;
  if (player.team === 'smuggler') {
    els.personalStats.innerHTML = `⭐ Доставлено вами: <b>${st.deliveredByPlayer} ★</b> (${st.trips} ходок)<br>✅ Проходов через сканер: ${st.scansPassed} · 🚔 Поймали: ${st.timesCaught}`;
  } else {
    els.personalStats.innerHTML = `🚔 Задержаний вами: <b>${st.caughtByPlayer}</b><br>😡 Ложных проверок: ${st.falseByPlayer}`;
  }
}
function setRoleUI() {
  const isGuard = game.role === 'guard';
  els.roleBadge.textContent = isGuard ? `🛡️ ${player.name} · Охрана` : `🧳 ${player.name} · Контрабандист`;
  els.objective.innerHTML = isGuard
    ? `Ловите контрабандистов <b>с грузом</b> (ЛКМ/F). 🚨 Тревога сканера подскажет цель. Невинных не трогаем! Цель: <b>${ARREST_TARGET} задержаний</b>.`
    : `Собирайте товары в автоматах и багаже → несите через <b>сканер</b> → сдайте у самолёта (точка ✈ на севере). Каждый 🚀-предмет = ★. Сначала возьмите чемодан 🧳 (E) — вещи из автоматов лягут в него сами. Цель: <b>${STAR_TARGET} ★</b>.`;
  els.inventoryCard.classList.toggle('hidden', isGuard);
  els.weaponCard.classList.toggle('hidden', !isGuard);
  els.crosshair.classList.toggle('hidden', !isGuard);
  if (isGuard) updateWeaponHUD(); else updateInventoryHUD();
  updatePersonalStats();
  const btnAction = $('btn-action');
  if (btnAction) btnAction.textContent = isGuard ? '⚡' : '🎒';
  els.helpContent.innerHTML = isGuard
    ? `<b>Вы — охрана.</b> Спавн в офисе (юго-запад), рядом оружейный автомат: <b>E</b> — случайное новое оружие.<br>
       <b>ЛКМ / F</b> — применить оружие к ближайшему человеку. Задержание засчитывается, только если у цели есть контрабанда или сработала тревога сканера.<br>
       Ошиблись с невинным пассажиром — он возмутится, а после каждой 3-й ошибки начальство отстранит вас на 2.5 сек.<br>
       Следите за 🚨 у сканеров и подозрительными бегунами с чемоданами. Справа внизу — мини-карта.`
    : `<b>Вы — контрабандист.</b> Выглядите как все пассажиры. Подходите к <b>автоматам</b> (🥤🍫🎁) и жмите <b>E</b> — выпадет случайный предмет: обычный (0 ★, для маскировки) или запѿрещённый (★).<br>
       Чемоданы 🧳 на полу и карусель у восточной стены увеличивают груз. <b>C</b> — красться (меньше риск сканера), <b>Shift</b> — бег (сканер нервничает!).<br>
       Пройдите <b>сканер</b>: чем больше ★ и предметов, тем выше шанс тревоги. При тревоге бегите к самолёту или жмите <b>Q</b> — сбросить сумку.<br>
       Сдайте товар у ворот ✈ на севере (E). Вернуться можно через служебный проход на востоке перегородки.`;
}

// Миникарта
function drawMinimap() {
  const ctx = els.minimap.getContext('2d');
  const W = els.minimap.width, H = els.minimap.height;
  const mx = (x) => (x - BOUNDS.minX) / (BOUNDS.maxX - BOUNDS.minX) * W;
  const mz = (z) => (z - BOUNDS.minZ) / (BOUNDS.maxZ - BOUNDS.minZ) * H;
  ctx.fillStyle = '#0d1d33'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#173a5e'; ctx.fillRect(mx(BOUNDS.minX), mz(CHECKPOINT_Z), W, mz(BOUNDS.maxZ) - mz(CHECKPOINT_Z)); // landside (низ)
  ctx.fillStyle = '#4a3421'; ctx.fillRect(mx(BOUNDS.minX), mz(BOUNDS.minZ), W, mz(CHECKPOINT_Z) - mz(BOUNDS.minZ)); // airside (верх)
  ctx.fillStyle = '#1e3a5f'; ctx.fillRect(mx(-48), mz(20), mx(-32) - mx(-48), mz(32) - mz(20)); // офис
  ctx.fillStyle = '#ffffff'; ctx.fillRect(mx(BOUNDS.minX), mz(CHECKPOINT_Z) - 1, W, 2);
  ctx.fillStyle = '#fbbf24';
  for (const lx of SCANNER_LANES) ctx.fillRect(mx(lx) - 3, mz(CHECKPOINT_Z) - 3, 6, 6);
  ctx.fillStyle = '#9ca3af';
  for (const m of machines) { ctx.beginPath(); ctx.arc(mx(m.x), mz(m.z), 1.8, 0, 7); ctx.fill(); }
  // точка сдачи
  ctx.fillStyle = '#ffd84d';
  const pulse = 3 + Math.sin(nowT * 5) * 1.2;
  ctx.beginPath(); ctx.arc(mx(DELIVERY_POINT.x), mz(DELIVERY_POINT.z), pulse, 0, 7); ctx.fill();
  // NPC толпа
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (const p of persons) {
    if (p.team !== 'civilian') continue;
    ctx.fillRect(mx(p.group.position.x) - 1, mz(p.group.position.z) - 1, 2, 2);
  }
  // охрана
  for (const p of persons) {
    if (p.team !== 'guard') continue;
    ctx.fillStyle = '#54b6ff';
    ctx.beginPath(); ctx.arc(mx(p.group.position.x), mz(p.group.position.z), 3, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.stroke();
  }
  // тревога
  for (const p of persons) {
    if (nowT < p.alarmUntil) {
      ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(mx(p.group.position.x), mz(p.group.position.z), 6 + Math.sin(nowT * 8) * 2, 0, 7); ctx.stroke();
    }
  }
  // игрок
  if (player) {
    const px = mx(player.group.position.x), pz = mz(player.group.position.z);
    const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
    ctx.fillStyle = '#22d3ee';
    ctx.save(); ctx.translate(px, pz); ctx.rotate(Math.atan2(fx, -fz));
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4.2, 5); ctx.lineTo(-4.2, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#fff'; ctx.font = '700 8px Arial';
  ctx.fillText('ОХРАНА', mx(-47), mz(21.8));
  ctx.fillText('✈', mx(DELIVERY_POINT.x) - 3, mz(DELIVERY_POINT.z) + 10);
}

// ---------------- Камера (из-за плеча) ----------------
function computeCamDesired() {
  const focus = player.group.position.clone().add(V3(0, 1.62, 0));
  const forward = V3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
  const right = V3(Math.cos(camYaw), 0, -Math.sin(camYaw));
  const shoulder = 0.95;
  let desired = focus.clone();
  for (const dist of [4.4, 3.6, 2.8, 2.0, 1.2]) {
    const back = Math.cos(camPitch) * dist;
    const up = Math.sin(camPitch) * dist + 0.55;
    desired = focus.clone().addScaledVector(forward, -back).addScaledVector(right, shoulder);
    desired.y = focus.y + up;
    if (!segmentBlocked(focus, desired, 0.18)) return desired;
  }
  return desired;
}
function updateCamera(dt) {
  if (!game.started && !player) {
    // кинематографичный пролёт в меню над большим терминалом
    const t = performance.now() * 0.00006;
    camera.position.set(Math.sin(t) * 40, 23 + Math.sin(t * 1.7) * 4, Math.cos(t * 0.8) * 30 + 6);
    camera.lookAt(0, 1, -2);
    return;
  }
  if (!player) return;
  if (keys['ArrowLeft']) camYaw += dt * 1.8;
  if (keys['ArrowRight']) camYaw -= dt * 1.8;
  const desired = computeCamDesired();
  camera.position.lerp(desired, clamp(dt * 20, 0, 1));
  if (game.shake > 0) {
    game.shake -= dt;
    camera.position.x += rand(-1, 1) * game.shake * 0.5;
    camera.position.y += rand(-1, 1) * game.shake * 0.5;
  }
  const focus = player.group.position.clone().add(V3(0, 1.62, 0));
  const forward = V3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
  const lookTarget = focus.clone().addScaledVector(forward, 10);
  lookTarget.y = focus.y + 0.15;
  camera.lookAt(lookTarget);
}

// ---------------- Старт / рестарт ----------------
function startGame(role) {
  initAudio();
  game.role = role;
  game.playerName = ($('player-name').value || 'Вы').trim().slice(0, 18) || 'Вы';
  game.started = true; game.ended = false; game.paused = false;
  game.timeLeft = ROUND_TIME; game.teamStars = 0; game.arrests = 0;
  game.stats = { deliveredByPlayer: 0, caughtByPlayer: 0, falseByPlayer: 0, timesCaught: 0, scansPassed: 0, trips: 0 };
  spawnTeams();
  els.menu.classList.add('hidden');
  els.hud.classList.remove('hidden');
  els.endOverlay.classList.add('hidden');
  // камера за игроком
  camYaw = 0; camPitch = 0.34;
  if (player) {
    camera.position.copy(computeCamDesired());
  }
  setRoleUI();
  els.scoreStars.textContent = '0'; els.scoreArrests.textContent = '0';
  if ('ontouchstart' in window) els.touchControls.classList.remove('hidden');
  if (role === 'smuggler') {
    showBanner('🧳 ВЫ — КОНТРАБАНДИСТ', 'Берите товары в автоматах и проносите через сканер. Цель: 15 ★', 'info', 3800);
    addLog('Вы выглядите как обычный пассажир. Никто не знает, кто вы… почти.', 'info');
    addLog('Автоматы 🥤🍫🎁 разбросаны по терминалу. Чемодан 🧳 — у входа, карусели и на полу.', 'info');
    addLog('Как положить вещь в чемодан: нажмите E на чемодане, чтобы взять его, затем у автомата снова E — вещь сама ляжет внутрь.', 'good');
  } else {
    showBanner('🛡️ ВЫ — ОХРАНА', `Оружие: ${player.weapon.emoji} ${player.weapon.name}. Цель: 7 задержаний`, 'info', 3800);
    addLog('Вы в офисе охраны. Оружейный автомат рядом — E меняет оружие на случайное.', 'info');
    addLog('Ловите только тех, у кого есть груз (★) или кто попал под тревогу сканера.', 'warn');
  }
  // pointer lock по жесту клика «Начать»
  try { renderer.domElement.requestPointerLock(); } catch (e) { /* разрешим кликом позже */ }
  sfx.ding();
}

// ---------------- События UI ----------------
let selectedRole = 'smuggler';
document.querySelectorAll('.role-card').forEach(card => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.role-card').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedRole = card.dataset.role;
    tone(700, 0.08, 'sine', 0.08);
  });
  card.addEventListener('dblclick', () => startGame(card.dataset.role));
});
$('start-btn').addEventListener('click', () => startGame(selectedRole));
$('restart-btn').addEventListener('click', () => {
  try {
    sessionStorage.setItem('ass_role', game.role);
    sessionStorage.setItem('ass_name', game.playerName);
    sessionStorage.setItem('ass_auto', '1');
  } catch (e) { /* file:// — тогда просто перезагрузка */ }
  location.reload();
});
$('change-role-btn').addEventListener('click', () => {
  try { sessionStorage.removeItem('ass_auto'); } catch (e) { /* noop */ }
  location.reload();
});
$('mute-btn').addEventListener('click', () => { muted = !muted; $('mute-btn').textContent = muted ? '🔇' : '🔊'; });
$('help-btn').addEventListener('click', () => els.helpPanel.classList.toggle('hidden'));
$('help-close').addEventListener('click', () => els.helpPanel.classList.add('hidden'));
els.pauseOverlay.addEventListener('click', () => {
  game.paused = false;
  els.pauseOverlay.classList.add('hidden');
  try { renderer.domElement.requestPointerLock(); } catch (e) { /* noop */ }
});

// мышь / pointer lock
renderer.domElement.addEventListener('click', () => {
  if (game.started && !game.ended && !pointerLocked && !('ontouchstart' in window)) {
    try { renderer.domElement.requestPointerLock(); } catch (e) { /* noop */ }
  }
});
document.addEventListener('pointerlockchange', () => {
  const was = pointerLocked;
  pointerLocked = document.pointerLockElement === renderer.domElement;
  if (was && !pointerLocked && game.started && !game.ended && !('ontouchstart' in window)) {
    game.paused = true;
    els.pauseOverlay.classList.remove('hidden');
  }
});
document.addEventListener('mousemove', (e) => {
  if (!pointerLocked || !game.started || game.paused) return;
  camYaw -= e.movementX * 0.0023;
  camPitch = clamp(camPitch + e.movementY * 0.0019, 0.05, 1.15);
});
let dragging = false, lastMX = 0, lastMY = 0;
renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button === 0) {
    if (pointerLocked && game.started && !game.paused && !game.ended) {
      if (player && player.team === 'guard') useWeapon(player);
    }
    dragging = true; lastMX = e.clientX; lastMY = e.clientY;
  }
});
window.addEventListener('mouseup', () => dragging = false);
window.addEventListener('mousemove', (e) => {
  if (dragging && !pointerLocked && game.started && !game.paused) {
    camYaw -= (e.clientX - lastMX) * 0.005;
    camPitch = clamp(camPitch + (e.clientY - lastMY) * 0.004, 0.05, 1.15);
    lastMX = e.clientX; lastMY = e.clientY;
  }
});

// клавиатура
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.repeat) return;
  if (!game.started) {
    if (e.code === 'Enter') startGame(selectedRole);
    if (e.code === 'Digit1') document.querySelector('.smuggler-card').click();
    if (e.code === 'Digit2') document.querySelector('.guard-card').click();
    return;
  }
  if (game.paused || game.ended) return;
  if (e.code === 'KeyE') {
    initAudio();
    if (currentInteract && currentInteract.type !== 'hintAttack') doInteract();
    else if (player && player.team === 'guard') useWeapon(player);
  }
  if (e.code === 'KeyF' && player && player.team === 'guard') useWeapon(player);
  if (e.code === 'KeyQ' && player && player.team === 'smuggler') dropBag(player);
  if (e.code === 'KeyM') $('mute-btn').click();
  if (e.code === 'KeyH') $('help-btn').click();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

// тач-управление
const joyEl = $('joystick'), stickEl = $('joystick-stick');
let joyId = null;
function joyHandle(e) {
  const r = joyEl.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const len = Math.hypot(dx, dy), max = 42;
  if (len > max) { dx = dx / len * max; dy = dy / len * max; }
  stickEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  touchVec.x = dx / max; touchVec.y = dy / max; touchVec.active = true;
}
joyEl.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyHandle(e); initAudio(); });
joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyHandle(e); });
const joyEnd = (e) => { if (e.pointerId === joyId) { joyId = null; touchVec.active = false; touchVec.x = 0; touchVec.y = 0; stickEl.style.transform = 'translate(-50%,-50%)'; } };
joyEl.addEventListener('pointerup', joyEnd);
joyEl.addEventListener('pointercancel', joyEnd);
// свайп-камера на канвасе (тач)
let lookTouch = null;
renderer.domElement.addEventListener('touchstart', (e) => {
  for (const t of e.changedTouches) if (!lookTouch) lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
}, { passive: true });
renderer.domElement.addEventListener('touchmove', (e) => {
  if (!lookTouch) return;
  for (const t of e.changedTouches) {
    if (t.identifier === lookTouch.id) {
      camYaw -= (t.clientX - lookTouch.x) * 0.006;
      camPitch = clamp(camPitch + (t.clientY - lookTouch.y) * 0.005, 0.05, 1.15);
      lookTouch.x = t.clientX; lookTouch.y = t.clientY;
    }
  }
}, { passive: true });
renderer.domElement.addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) if (lookTouch && t.identifier === lookTouch.id) lookTouch = null;
});
$('btn-interact').addEventListener('touchstart', (e) => { e.preventDefault(); initAudio(); doInteract(); }, { passive: false });
$('btn-action').addEventListener('touchstart', (e) => {
  e.preventDefault(); initAudio();
  if (!player) return;
  if (player.team === 'guard') useWeapon(player); else dropBag(player);
}, { passive: false });
$('btn-sprint').addEventListener('touchstart', (e) => { e.preventDefault(); touchSprint = true; }, { passive: false });
$('btn-sprint').addEventListener('touchend', () => touchSprint = false);
$('btn-drop').addEventListener('touchstart', (e) => { e.preventDefault(); if (player) dropBag(player); }, { passive: false });

// ---------------- Игровой цикл ----------------
const clock = new THREE.Clock();
let minimapTimer = 0, promptTimer = 0, hudTimer = 0;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (!game.paused) {
    nowT += dt;
    const playing = game.started && !game.ended;

    // люди
    updateAllPersons(dt);

    // подборы восстанавливаются
    for (const pk of pickups) {
      if (!pk.available && nowT >= pk.respawnAt) {
        pk.available = true; pk.group.visible = true; pk.sprite.visible = true;
      }
      if (pk.available) {
        pk.sprite.position.y = (pk.type === 'suitcase' ? 1.75 : 1.35) + Math.sin(nowT * 2.4 + pk.x) * 0.08;
        pk.group.rotation.y += dt * 0.4;
      }
    }
    // карусель крутится
    if (carouselTop) carouselTop.rotation.y += dt * 0.45;
    // кольцо доставки пульсирует
    if (deliveryRing) {
      const s = 1 + Math.sin(nowT * 3.2) * 0.07;
      deliveryRing.scale.set(s, s, 1);
      deliveryRing.material.opacity = 0.65 + Math.sin(nowT * 3.2) * 0.25;
    }
    // сканеры: свет
    for (const sc of scanners) {
      if (nowT < sc.resultUntil && sc.result === 'alarm') {
        const on = Math.sin(nowT * 14) > 0;
        sc.lightMat.emissive.setHex(0xff2222); sc.lightMat.emissiveIntensity = on ? 2.6 : 0.4;
        sc.beacon.material.opacity = on ? 0.35 : 0.08;
      } else if (nowT < sc.activeUntil) {
        sc.lightMat.emissive.setHex(0xf59e0b); sc.lightMat.emissiveIntensity = 1.2 + Math.sin(nowT * 18) * 0.8;
        sc.beacon.material.opacity = 0;
      } else if (nowT < sc.resultUntil) {
        sc.lightMat.emissive.setHex(0x22c55e); sc.lightMat.emissiveIntensity = 1.8;
        sc.beacon.material.opacity = 0;
      } else {
        sc.lightMat.emissive.setHex(0x22c55e); sc.lightMat.emissiveIntensity = 0.9;
        sc.beacon.material.opacity *= 0.9;
      }
    }
    updateParticles(dt);

    if (playing) {
      game.timeLeft -= dt;
      hudTimer -= dt;
      if (hudTimer <= 0) {
        hudTimer = 0.15;
        const tl = Math.max(0, Math.ceil(game.timeLeft));
        els.timer.textContent = `${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`;
        els.timer.classList.toggle('low', tl <= 30);
        if (player && player.team === 'guard') updateWeaponHUD();
      }
      minimapTimer -= dt;
      if (minimapTimer <= 0) { minimapTimer = 0.15; drawMinimap(); }
      promptTimer -= dt;
      if (promptTimer <= 0) { promptTimer = 0.12; updatePrompt(); }
      if (game.timeLeft <= 0) {
        const pStars = game.teamStars / STAR_TARGET;
        const pArr = game.arrests / ARREST_TARGET;
        endGame(Math.abs(pStars - pArr) < 0.001 ? 'draw' : pStars > pArr ? 'smuggler' : 'guard');
      }
    }
  }

  updateCamera(dt);
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------- Инициализация ----------------
buildWorld();
spawnNPCs(34);
// добавить точки автоматов в список прогулок NPC
for (const m of machines) ALL_WANDER.push(m.front.clone());
for (const pk of pickups) ALL_WANDER.push(V3(pk.x, 0, pk.z));

animate();

// автозапуск после рестарта (под file:// sessionStorage может быть недоступен)
let autoRestart = null;
try { autoRestart = sessionStorage.getItem('ass_auto'); } catch (e) { /* noop */ }
if (autoRestart === '1') {
  const role = sessionStorage.getItem('ass_role') || 'smuggler';
  const nm = sessionStorage.getItem('ass_name');
  if (nm) $('player-name').value = nm;
  try { sessionStorage.removeItem('ass_auto'); } catch (e) { /* noop */ }
  selectedRole = role;
  document.querySelectorAll('.role-card').forEach(c => c.classList.toggle('selected', c.dataset.role === role));
  setTimeout(() => startGame(role), 50);
}
