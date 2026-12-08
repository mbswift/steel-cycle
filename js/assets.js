'use strict';
// ===== 资源加载（带程序化兜底）=====
const ASSET_LIST = ['tank_light', 'tank_heavy', 'tank_engineer', 'tank_amphib', 'en_normal', 'en_fast', 'en_heavy', 'en_rapid', 'en_bomber', 'en_shield', 'en_engineer', 'en_miner', 'en_sniper', 'en_repair', 'en_stealth', 'base_eagle', 'boss_mole', 'boss_train', 'boss_hive', 'boss_eaglemech', 'tile_brick', 'tile_steel', 'tile_water', 'tile_grass', 'tile_ice', 'tile_ground', 'tile_brick_z1', 'tile_brick_z2', 'tile_grass_z1', 'tile_grass_z2', 'ground_z0', 'ground_z1', 'ground_z2', 'ground_boss', 'node_battle', 'node_defend', 'node_elite', 'node_escort', 'node_shop', 'node_event', 'node_boss', 'node_eagle', 'node_capture', 'node_rest', 'node_treasure', 'node_ghost',
  'en_flamer', 'en_mortar', 'en_carrier', 'en_tesla', 'obj_crate', 'obj_barrel', 'obj_teleporter', 'obj_mine', 'tile_lava', 'tile_conveyor'];
const IMG = {}; const WHITE = {};
function fallbackSprite(name) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  if (name.startsWith('tile_')) {
    const col = { tile_brick: '#b5532b', tile_steel: '#9aa4ad', tile_water: '#1d5fb0', tile_grass: '#2f9e35', tile_ice: '#bfe8f2', tile_lava: '#d4481a', tile_conveyor: '#3a3f46' }[name] || '#555';
    g.fillStyle = col; g.fillRect(0, 0, 128, 128); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 4;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, i * 32); g.lineTo(128, i * 32); g.stroke(); }
    return c;
  }
  if (name.startsWith('node_')) { g.fillStyle = '#20262e'; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); g.strokeStyle = '#c9a45a'; g.lineWidth = 6; g.stroke(); return c; }
  if (name.startsWith('obj_')) {
    g.translate(64, 64);
    if (name === 'obj_crate') { g.fillStyle = '#8a5a2a'; g.fillRect(-40, -40, 80, 80); g.strokeStyle = '#4a2e12'; g.lineWidth = 8; g.strokeRect(-40, -40, 80, 80); g.beginPath(); g.moveTo(-40, -40); g.lineTo(40, 40); g.stroke(); }
    else if (name === 'obj_barrel') { g.fillStyle = '#b02a1a'; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill(); g.strokeStyle = '#ffd34d'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#ffd34d'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', 0, 2); }
    else if (name === 'obj_teleporter') { g.strokeStyle = '#5ad8ff'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 44, 0, 7); g.stroke(); g.fillStyle = 'rgba(90,216,255,.35)'; g.fill(); }
    else { g.fillStyle = '#333'; g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fill(); g.fillStyle = '#ff3030'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); }
    return c;
  }
  const enemy = name.startsWith('en_') || name.startsWith('boss');
  g.translate(64, 64);
  g.fillStyle = '#222'; g.fillRect(-44, -40, 18, 84); g.fillRect(26, -40, 18, 84);
  g.fillStyle = enemy ? '#b8322a' : '#5d8a3a'; g.fillRect(-28, -34, 56, 72);
  g.beginPath(); g.arc(0, 4, 20, 0, 7); g.fillStyle = enemy ? '#7a1d18' : '#3c5e24'; g.fill();
  g.fillStyle = '#333'; g.fillRect(-5, -60, 10, 50);
  return c;
}
function makeWhite(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d');
  g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); return c;
}
function tinted(img, color, alpha) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d');
  g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = alpha; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return c;
}
function loadAssets(onProgress) {
  let done = 0;
  return Promise.all(ASSET_LIST.map(n => new Promise(res => {
    const img = new Image(); let settled = false;
    img.onload = () => { if (settled) return; IMG[n] = img; finish(); };
    img.onerror = () => { if (settled) return; console.warn('素材加载失败，使用程序化兜底', n); IMG[n] = /_z\d$/.test(n) ? null : n.startsWith('ground_') ? null : fallbackSprite(n); finish(); };
    img.src = 'assets/' + n + (n === 'tile_ground' || n.startsWith('ground_') ? '.jpg' : '.png');
    function finish() { settled = true; done++; onProgress && onProgress(done / ASSET_LIST.length); res(); }
  }))).then(() => {
    // 战区变体缺失时回退到通用贴图
    for (const b of ['tile_brick', 'tile_grass']) for (const z of [1, 2]) if (!IMG[b + '_z' + z]) IMG[b + '_z' + z] = IMG[b];
    for (const k of ['ground_z0', 'ground_z1', 'ground_z2', 'ground_boss']) if (!IMG[k]) IMG[k] = IMG.tile_ground;
    IMG.tile_brick_z0 = IMG.tile_brick; IMG.tile_grass_z0 = IMG.tile_grass;
    for (const n of ASSET_LIST) if (!n.startsWith('tile_') && !n.startsWith('node_') && !n.startsWith('ground_')) WHITE[n] = makeWhite(IMG[n]);
    IMG.ghost = tinted(IMG.tank_light, '#9a7dff', 0.55);
    IMG.wing = tinted(IMG.tank_light, '#5dff9b', 0.35);
    IMG.truck = makeTruck();
    IMG.gwing = tinted(IMG.tank_light, '#8a6dff', 0.6); WHITE.gwing = makeWhite(IMG.gwing);
    if (IMG.node_capture == null) IMG.node_capture = IMG.node_escort;
    WHITE.ghost = makeWhite(IMG.ghost); WHITE.truck = makeWhite(IMG.truck);
  });
}
function makeTruck() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.translate(64, 64);
  g.fillStyle = '#1b1f17'; for (const [x, y] of [[-34, -30], [26, -30], [-34, 18], [26, 18]]) { g.fillRect(x, y, 10, 22); }
  const grd = g.createLinearGradient(-28, 0, 28, 0); grd.addColorStop(0, '#4c6b2a'); grd.addColorStop(.5, '#7aa648'); grd.addColorStop(1, '#4c6b2a');
  g.fillStyle = grd; g.beginPath(); g.roundRect(-26, -14, 52, 58, 6); g.fill();
  g.fillStyle = '#5f8a35'; g.beginPath(); g.roundRect(-22, -48, 44, 32, 8); g.fill();
  g.fillStyle = '#9fd3ff'; g.fillRect(-16, -44, 32, 9);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-26, -4 + i * 12); g.lineTo(26, -4 + i * 12); g.stroke(); }
  g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(0, 14, 9, 0, 7); g.fill(); g.fillStyle = '#4c6b2a'; g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('补', 0, 15);
  return c;
}

// ===== 合成音效（WebAudio）=====
const SFX = {
  ctx: null, master: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination);
      this.master = this.ctx.createGain(); this.master.gain.value = 0.35; this.master.connect(this.out);
      if (this.ctx.state === 'suspended') this.ctx.resume();
      Music.setup(this.ctx, this.out);
    } catch (e) { console.warn('音频初始化失败', e); }
  },
  on() { return this.ctx && Save.data && Save.data.settings.sfx; },
  noise(dur, freq, vol, type) {
    if (!this.on()) return; const ctx = this.ctx, t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = ctx.createBufferSource(); src.buffer = buf; const f = ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
  },
  tone(f0, f1, dur, vol, type) {
    if (!this.on()) return; const ctx = this.ctx, t = ctx.currentTime; const o = ctx.createOscillator(); o.type = type || 'square';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g); g.connect(this.master); o.start(); o.stop(t + dur);
  },
  _last: {},
  play(name) {
    const now = performance.now(); if (this._last[name] && now - this._last[name] < 40) return; this._last[name] = now;
    switch (name) {
      case 'shoot': this.tone(520, 180, 0.08, 0.12, 'square'); break;
      case 'eshoot': this.tone(300, 120, 0.07, 0.05, 'square'); break;
      case 'boom': this.noise(0.45, 900, 0.6); this.tone(120, 40, 0.35, 0.3, 'sine'); break;
      case 'small': this.noise(0.15, 1800, 0.25); break;
      case 'brick': this.noise(0.12, 2400, 0.2, 'bandpass'); break;
      case 'steel': this.tone(1400, 900, 0.06, 0.08, 'triangle'); break;
      case 'cancel': this.tone(1800, 600, 0.09, 0.1, 'triangle'); break;
      case 'zap': this.noise(0.12, 4000, 0.18, 'highpass'); break;
      case 'laser': this.tone(900, 860, 0.1, 0.03, 'sawtooth'); break;
      case 'rail': this.tone(2400, 200, 0.4, 0.2, 'sawtooth'); this.noise(0.3, 3000, 0.3, 'highpass'); break;
      case 'hit': this.tone(200, 80, 0.12, 0.2, 'sawtooth'); break;
      case 'pick': this.tone(600, 1200, 0.12, 0.12, 'sine'); setTimeout(() => this.tone(900, 1800, 0.12, 0.1, 'sine'), 80); break;
      case 'coin': this.tone(1200, 1800, 0.08, 0.06, 'sine'); break;
      case 'ui': this.tone(700, 900, 0.05, 0.06, 'sine'); break;
      case 'warn': this.tone(880, 880, 0.15, 0.08, 'square'); break;
      case 'flame': this.noise(0.18, 700, 0.12, 'lowpass'); break;
      case 'ach': [784, 988, 1318].forEach((f, i) => setTimeout(() => this.tone(f, f, 0.18, 0.1, 'triangle'), i * 90)); break;
      case 'dash': this.noise(0.2, 1200, 0.2, 'bandpass'); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, f, 0.25, 0.12, 'triangle'), i * 120)); break;
      case 'lose': [400, 300, 200].forEach((f, i) => setTimeout(() => this.tone(f, f * 0.8, 0.35, 0.12, 'sawtooth'), i * 200)); break;
    }
  },
};
