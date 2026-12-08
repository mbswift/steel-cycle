'use strict';
// ===== 程序化背景音乐：WebAudio 音序器（无外部音频文件）=====
// 每首曲目 = 和弦进行 + 段落结构 + 鼓/贝斯/琶音/铺底/主旋律层。主旋律按曲目种子生成，固定可复现。
const MUS_SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11], phryg: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11] };
const DRUMS = {
  rock: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
  drive: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', oh: 1 },
  dbl: { k: 'x.x.x.x.x.x.x.xx', s: '....x.......x..x', h: 'xoxoxoxoxoxoxoxo' },
  half: { k: 'x.........x.....', s: '........x.......', h: 'x...x...x...x...', t: '............x.x.' },
  epic: { k: 'x.....x...x.....', s: '........x.......', h: '', t: 'x.....x.x...x.xx' },
  train: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' },
  light: { k: 'x.......x.......', s: '........o.......', h: '..o...o...o...o.' },
  swing: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x..x..x.x..x..x.' },
  march: { k: 'x...x...x...x...', s: 'o.o.x.o.o.o.x.xo', h: '' },
};
const FILL = '....x...x.x.xxxx';
const TRACKS = {
  title: { name: '钢铁誓言', bpm: 88, root: 50, scale: 'minor', prog: [0, 5, 2, 6], bass: '0.......0...2...', arp: '0.1.2.3.4.3.2.1.', lo: 24,
    rh: ['x.......x...x...', 'x...x...x.x.x...', 'x.....x.x.......'],
    form: [{ b: 4, L: 'pad' }, { b: 4, L: 'pad arp' }, { b: 8, L: 'pad arp bass drums lead', d: 'epic' }, { b: 8, L: 'pad arp bass drums lead', d: 'half' }] },
  map: { name: '作战沙盘', bpm: 92, root: 45, scale: 'dorian', prog: [0, 3, 5, 4], bass: '0.......0.....2.', arp: '0..2..1..3..2...', lo: 24, soft: 1,
    rh: ['x.......x.......', 'x...x.......x...', 'x.....x...x.....'],
    form: [{ b: 8, L: 'pad arp' }, { b: 8, L: 'pad arp bass drums', d: 'light' }, { b: 8, L: 'pad arp bass drums lead', d: 'light' }, { b: 8, L: 'pad arp lead' }] },
  z0: { vol: 0.9, name: '锈蚀履带', bpm: 138, root: 40, scale: 'minor', prog: [0, 5, 3, 4], bass: '0.0.0.0.0.0.2.3.', arp: '0.2.3.2.0.2.3.2.', lo: 24,
    rh: ['x.x...x...x.x...', 'x...x.x.x.......', 'x.xxx...x...x...'],
    form: [{ b: 4, L: 'bass drums', d: 'drive' }, { b: 8, L: 'bass drums arp lead', d: 'rock' }, { b: 8, L: 'bass drums arp lead pad', d: 'drive' }, { b: 4, L: 'bass drums pad', d: 'half' }] },
  z1: { name: '冰封铁轨', bpm: 128, root: 47, scale: 'minor', prog: [0, 5, 6, 4], bass: '0..0..0.0..0..2.', arp: '3.5.4.3.5.4.3.2.', lo: 24, arpUp: 12,
    rh: ['x.....x.....x...', 'x...x...xx..x...', 'x.x.....x.x.x...'],
    form: [{ b: 4, L: 'pad arp' }, { b: 8, L: 'pad arp bass drums', d: 'train' }, { b: 8, L: 'pad arp bass drums lead', d: 'train' }, { b: 4, L: 'arp bass drums', d: 'half' }] },
  z2: { vol: 0.75, name: '熔火心脏', bpm: 148, root: 37, scale: 'phryg', prog: [0, 1, 0, 6], bass: '00.0.00.0.0.00.1', arp: '0.0.1.0.2.0.1.0.', lo: 24, dist: 1,
    rh: ['x.......x.x.x...', 'x..x..x.x.......', 'x.x.x.x.x.......'],
    form: [{ b: 4, L: 'bass drums', d: 'half' }, { b: 8, L: 'bass drums arp lead', d: 'dbl' }, { b: 8, L: 'bass drums pad lead', d: 'rock' }, { b: 4, L: 'bass drums arp pad', d: 'dbl' }] },
  boss: { vol: 0.75, name: '钢铁巨兽', bpm: 160, root: 45, scale: 'harm', prog: [0, 5, 3, 4], bass: '0.3.0.3.0.3.0.3.', arp: '0123210101232101', lo: 24, dist: 1,
    rh: ['x...x...x.x.x.x.', 'x.x.x...x.......', 'x..x..x...x.x...'],
    form: [{ b: 4, L: 'bass drums pad', d: 'epic' }, { b: 8, L: 'bass drums arp lead', d: 'dbl' }, { b: 8, L: 'bass drums arp lead pad', d: 'dbl' }, { b: 4, L: 'bass drums pad', d: 'half' }] },
  final: { vol: 0.8, name: '鹰巢决战', bpm: 168, root: 38, scale: 'harm', prog: [0, 5, 1, 4], bass: '0.0.3.0.0.0.3.0.', arp: '0.1.2.3.2.1.2.3.', lo: 24, dist: 1,
    rh: ['x.....x.x.x.x...', 'x...x...x...x.x.', 'x.x.x.x.x...x...'],
    form: [{ b: 4, L: 'pad drums', d: 'epic' }, { b: 8, L: 'bass drums arp lead pad', d: 'dbl' }, { b: 8, L: 'bass drums arp lead', d: 'march' }, { b: 8, L: 'bass drums arp lead pad', d: 'dbl' }] },
  shop: { name: '补给站', bpm: 100, root: 53, scale: 'major', prog: [0, 5, 3, 4], bass: '0...2...3...2...', arp: '0.1.2.1.0.1.2.1.', lo: 12, swing: 0.16, soft: 1,
    rh: ['x..x..x.x.......', 'x.x.x...x...x...', 'x...x..x..x.....'],
    form: [{ b: 4, L: 'pad arp bass' }, { b: 8, L: 'pad arp bass drums lead', d: 'swing' }, { b: 8, L: 'arp bass drums lead', d: 'swing' }] },
  victory: { vol: 0.85, name: '凯旋', bpm: 112, root: 48, scale: 'major', prog: [0, 4, 5, 3], bass: '0...0...2...3...', arp: '0.1.2.3.4.3.2.1.', lo: 24,
    rh: ['x.....x.x.......', 'x...x...x.x.x...', 'x.x.x...x.......'],
    form: [{ b: 8, L: 'pad arp bass drums lead', d: 'march' }, { b: 8, L: 'pad arp bass drums lead', d: 'half' }] },
  defeat: { name: '残骸', bpm: 70, root: 45, scale: 'minor', prog: [0, 5, 3, 4], bass: '0-------........', arp: '0...2...1...3...', lo: 24, soft: 1,
    rh: ['x.......x.......', 'x...........x...'],
    form: [{ b: 8, L: 'pad arp' }, { b: 8, L: 'pad arp bass lead' }] },
};
const SCENES = [['title', '标题', 'title'], ['map', '路线图', 'map'], ['battle', '战斗', 'auto'], ['boss', 'BOSS 战', 'auto'], ['shop', '商店 / 事件', 'shop'], ['over', '结算', 'auto']];
const STYLES = { synth: '合成器', chip: '8-bit 芯片', calm: '轻柔（无鼓）' };

function genLead(id, tr) {
  const rng = new RNG(hashStr('lead-' + id)); const sc = MUS_SCALES[tr.scale]; const P = tr.prog;
  const chordAt = b => P[b % P.length];
  const near = (deg, c) => { for (let o = 0; o < 4; o++) for (const d of [deg - o, deg + o]) { const m = ((d % 7) + 7) % 7; if (m === c % 7 || m === (c + 2) % 7 || m === (c + 4) % 7) return d; } return deg; };
  const bar = (rhythm, b, st) => {
    const ev = []; const c = chordAt(b);
    for (let s = 0; s < 16; s++) if (rhythm[s] === 'x') {
      if (s % 8 === 0 || ev.length === 0) st.deg = near(st.deg, c); else st.deg += rng.pick([-2, -1, -1, 1, 1, 2, 0, -1, 1]);
      st.deg = clamp(st.deg, 3, 13); ev.push({ s, deg: st.deg });
    }
    for (let i = 0; i < ev.length; i++) ev[i].len = Math.min(6, (i + 1 < ev.length ? ev[i + 1].s : 16) - ev[i].s);
    return ev;
  };
  const phrase = (b0, st) => { const r1 = rng.pick(tr.rh), r2 = rng.pick(tr.rh); return [0, 1, 2, 3].map(i => bar(i % 2 === 0 ? r1 : r2, b0 + i, st)); };
  const st = { deg: 7 };
  const A = phrase(0, st); const B = phrase(8, st);
  const A2 = A.slice(0, 3).concat([bar(rng.pick(tr.rh), 7, st)]);
  const end = A[3].map(e => ({ ...e })); if (end.length) { end[end.length - 1].deg = near(7, chordAt(15)); end[end.length - 1].len = 16 - end[end.length - 1].s; }
  const A3 = A.slice(0, 3).concat([end]);
  return A.concat(A2, B, A3);
}

const Music = {
  ctx: null, bus: null, rev: null, dly: null, noiseBuf: null, players: [], cur: null, want: null, timer: null, waves: {},
  setup(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.2; comp.connect(out);
    this.bus = ctx.createGain(); this.bus.connect(comp);
    // 混响（程序生成脉冲响应）
    const len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    this.rev = ctx.createConvolver(); this.rev.buffer = ir; const rg = ctx.createGain(); rg.gain.value = 0.32; this.rev.connect(rg); rg.connect(this.bus);
    // 延迟
    this.dly = ctx.createDelay(1); const fb = ctx.createGain(); fb.gain.value = 0.32; const dl = ctx.createGain(); dl.gain.value = 0.3; const lp = ctx.createBiquadFilter(); lp.frequency.value = 2600;
    this.dly.connect(lp); lp.connect(fb); fb.connect(this.dly); lp.connect(dl); dl.connect(this.bus); dl.connect(this.rev);
    const nl = ctx.sampleRate; this.noiseBuf = ctx.createBuffer(1, nl, ctx.sampleRate); const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
    const pulse = duty => { const n = 32, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) re[i] = 2 / (i * Math.PI) * Math.sin(i * Math.PI * duty); return ctx.createPeriodicWave(re, im); };
    this.waves.p25 = pulse(0.25); this.waves.p12 = pulse(0.125);
    const cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 3.2); } this.distCurve = cv;
    this.applyVolume();
    this.timer = setInterval(() => this.tick(), 25);
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend(); else { this.ctx.resume(); for (const p of this.players) p.next = Math.max(p.next, this.ctx.currentTime + 0.05); } });
    if (this.want) { const w = this.want; this.want = null; this.play(w); }
  },
  st() { return Save.data.settings; },
  style() { return this.st().mStyle || 'synth'; },
  applyVolume() {
    if (!this.ctx) return; const s = this.st(); const t = this.ctx.currentTime;
    this.bus.gain.setTargetAtTime(s.music ? s.vMusic * 0.55 : 0, t, 0.08);
    if (SFX.out) SFX.out.gain.setTargetAtTime(s.vMaster, t, 0.05);
    if (SFX.master) SFX.master.gain.setTargetAtTime(0.35 * s.vSfx, t, 0.05);
  },
  // 场景 → 曲目（考虑玩家的场景覆盖设置）
  scene(sc, autoId) {
    const ov = (this.st().mScene || {})[sc];
    const id = ov && ov !== 'auto' && TRACKS[ov] ? ov : autoId;
    this.sceneNow = sc; this.autoNow = autoId; this.play(id);
  },
  _sceneMatch() { const ov = (this.st().mScene || {})[this.sceneNow]; const id = ov && ov !== 'auto' && TRACKS[ov] ? ov : this.autoNow; return this.cur && this.cur.id === id; },
  refreshScene() { if (!this.sceneNow) return; if (this.ctx) { this.players.forEach(p => this.kill(p, 0.6)); this.cur = null; } this.scene(this.sceneNow, this.autoNow); },
  play(id) {
    if (!TRACKS[id]) return;
    if (!this.ctx) { this.want = id; return; }
    if (this.cur && this.cur.id === id && !this.cur.dying) return;
    if (this.cur) this.kill(this.cur, 1.6);
    const tr = TRACKS[id]; tr.lead = tr.lead || genLead(id, tr);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, this.ctx.currentTime); g.gain.exponentialRampToValueAtTime(tr.vol || 1, this.ctx.currentTime + 1.4); g.connect(this.bus);
    const p = { id, tr, g, step: 0, bar: 0, next: this.ctx.currentTime + 0.08, sd: 60 / tr.bpm / 4 };
    this.dly.delayTime.setTargetAtTime(p.sd * 3, this.ctx.currentTime, 0.05);
    this.players.push(p); this.cur = p;
    this.nowName = tr.name; const np = document.getElementById('now-playing'); if (np) np.textContent = '♪ ' + tr.name;
  },
  kill(p, fade) {
    if (p.dying) return; p.dying = true; const t = this.ctx.currentTime;
    p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(Math.max(0.0001, p.g.gain.value), t); p.g.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    setTimeout(() => { p.dead = true; try { p.g.disconnect(); } catch (e) { } this.players = this.players.filter(x => x !== p); }, fade * 1000 + 600);
  },
  duck(amount, dur) { if (!this.cur) return; const g = this.cur.g.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(amount, t + 0.08); g.setValueAtTime(amount, t + dur); g.linearRampToValueAtTime(this.cur.tr.vol || 1, t + dur + 0.8); },
  tick() {
    if (!this.ctx || this.ctx.state !== 'running') return; const now = this.ctx.currentTime;
    for (const p of this.players) {
      if (p.dead) continue;
      if (p.next < now - 0.2) p.next = now + 0.05;
      while (p.next < now + 0.15) { this.step(p, p.next); p.next += p.sd; p.step++; if (p.step % 16 === 0) p.bar++; }
    }
  },
  section(tr, bar) { let total = tr.form.reduce((a, f) => a + f.b, 0), b = bar % total; for (const f of tr.form) { if (b < f.b) return { f, i: b, last: b === f.b - 1 }; b -= f.b; } return { f: tr.form[0], i: 0 }; },
  step(p, t) {
    const tr = p.tr, s = p.step % 16; const style = this.style();
    if (tr.swing && s % 2 === 1) t += p.sd * tr.swing;
    const { f, i, last } = this.section(tr, p.bar); const L = f.L;
    const sc = MUS_SCALES[tr.scale]; const cd = tr.prog[p.bar % tr.prog.length];
    const deg2midi = d => tr.root + 12 * Math.floor(d / 7) + sc[((d % 7) + 7) % 7];
    const ctone = k => deg2midi(cd + [0, 2, 4, 7, 9, 11, 14][k]);
    const out = p.g; const soft = tr.soft || style === 'calm';
    // 鼓
    if (L.includes('drums') && style !== 'calm' && f.d) {
      const D = DRUMS[f.d]; const sn = last && i > 0 ? FILL : D.s;
      if (s === 0 && i === 0) this.crash(t, out, 0.22);
      if (D.k && D.k[s] === 'x') this.kick(t, out, 0.9);
      if (sn[s] === 'x') this.snare(t, out, 0.5); else if (sn[s] === 'o') this.snare(t, out, 0.18);
      if (D.h && D.h[s] !== '.' && D.h[s]) this.hat(t, out, D.h[s] === 'x' ? 0.16 : 0.07, D.oh && s % 4 === 2);
      if (D.t && D.t[s] === 'x') this.tom(t, out, 0.5, 110 - (s % 8) * 6);
    }
    // 贝斯
    if (L.includes('bass')) {
      const ch = tr.bass[s];
      if (ch >= '0' && ch <= '9') { let len = 1; while (s + len < 16 && tr.bass[s + len] === '-') len++; const n = ctone(+ch) - 12 + (tr.root < 44 ? 12 : 0); this.bassV(t, out, n, len * p.sd * 0.92, soft ? 0.32 : 0.45, tr.dist && style === 'synth'); }
    }
    // 琶音
    if (L.includes('arp')) { const ch = tr.arp[s]; if (ch >= '0' && ch <= '9') this.arpV(t, out, ctone(+ch) + 12 + (tr.arpUp || 0), p.sd * 1.6, soft ? 0.08 : 0.11); }
    // 铺底和弦
    if (L.includes('pad') && s === 0) [0, 1, 2].forEach(k => this.padV(t, out, ctone(k) + 12, p.sd * 16, (style === 'chip' ? 0.06 : 0.09) * (L === 'pad' ? 1.4 : 1)));
    // 主旋律
    if (L.includes('lead')) { const evs = tr.lead[p.bar % 16]; for (const e of evs) if (e.s === s) this.leadV(t, out, deg2midi(e.deg) + tr.lo - (style === 'calm' ? 12 : 0), e.len * p.sd * 0.88, soft ? 0.1 : 0.13); }
  },
  // ---- 音色 ----
  env(g, t, a, peak, d, sus, rel, len) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(peak * sus, t + a, d); g.gain.setTargetAtTime(0.0001, t + Math.max(a, len), rel); },
  osc(type, f, t, stop) { const o = this.ctx.createOscillator(); if (this.waves[type]) o.setPeriodicWave(this.waves[type]); else o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(stop); return o; },
  bassV(t, out, n, len, v, dist) {
    const ctx = this.ctx, st = this.style(), f = 440 * Math.pow(2, (n - 69) / 12); const g = ctx.createGain(); this.env(g, t, 0.005, v, 0.12, 0.6, 0.05, len);
    if (st === 'chip') { const o = this.osc('triangle', f, t, t + len + 0.3); o.connect(g); g.connect(out); return; }
    if (st === 'calm') { const o = this.osc('sine', f, t, t + len + 0.3); o.connect(g); g.connect(out); return; }
    const o = this.osc('sawtooth', f, t, t + len + 0.3), sub = this.osc('sine', f / 2, t, t + len + 0.3); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 6;
    lp.frequency.setValueAtTime(dist ? 1400 : 900, t); lp.frequency.exponentialRampToValueAtTime(180, t + Math.min(len, 0.25) + 0.05);
    o.connect(lp); const sg = ctx.createGain(); sg.gain.value = 0.7; sub.connect(sg); sg.connect(g); lp.connect(g);
    if (dist) { const sh = ctx.createWaveShaper(); sh.curve = this.distCurve; const pre = ctx.createGain(); pre.gain.value = 1.8; const dg = ctx.createGain(); dg.gain.value = 0.45; g.connect(pre); pre.connect(sh); sh.connect(dg); dg.connect(out); } else g.connect(out);
  },
  arpV(t, out, n, len, v) {
    const ctx = this.ctx, st = this.style(), f = 440 * Math.pow(2, (n - 69) / 12); const g = ctx.createGain(); this.env(g, t, 0.004, v, 0.08, 0.25, 0.08, len * 0.4);
    const o = this.osc(st === 'chip' ? 'p25' : st === 'calm' ? 'triangle' : 'square', f, t, t + len + 0.4);
    if (st === 'synth') { const lp = ctx.createBiquadFilter(); lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.2); o.connect(lp); lp.connect(g); } else o.connect(g);
    g.connect(out); if (st !== 'chip') g.connect(this.dly);
  },
  padV(t, out, n, len, v) {
    const ctx = this.ctx, st = this.style(), f = 440 * Math.pow(2, (n - 69) / 12); const g = ctx.createGain(); this.env(g, t, st === 'chip' ? 0.02 : 0.6, v, 0.8, 0.8, 0.5, len * 0.95);
    const lp = ctx.createBiquadFilter(); lp.frequency.value = st === 'calm' ? 700 : 1100; lp.connect(g);
    const types = st === 'chip' ? ['p12'] : st === 'calm' ? ['triangle', 'sine'] : ['sawtooth', 'sawtooth'];
    types.forEach((ty, k) => { const o = this.osc(ty, f, t, t + len + 1.6); o.detune.value = (k ? 9 : -9); o.connect(lp); });
    g.connect(out); if (st !== 'chip') g.connect(this.rev);
  },
  leadV(t, out, n, len, v) {
    const ctx = this.ctx, st = this.style(), f = 440 * Math.pow(2, (n - 69) / 12); const g = ctx.createGain(); this.env(g, t, 0.012, v, 0.25, 0.7, 0.07, len);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5; const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.012, t + 0.35); lfo.connect(lg); lfo.start(t); lfo.stop(t + len + 0.5);
    const types = st === 'chip' ? ['square'] : st === 'calm' ? ['triangle'] : ['sawtooth', 'square'];
    const lp = ctx.createBiquadFilter(); lp.frequency.value = st === 'synth' ? 2600 : 5000; lp.connect(g);
    types.forEach((ty, k) => { const o = this.osc(ty, f, t, t + len + 0.5); o.detune.value = k ? 7 : 0; lg.connect(o.frequency); const og = ctx.createGain(); og.gain.value = k ? 0.5 : 1; o.connect(og); og.connect(lp); });
    g.connect(out); if (st !== 'chip') { g.connect(this.dly); g.connect(this.rev); }
  },
  kick(t, out, v) { const ctx = this.ctx, st = this.style(); const o = this.osc(st === 'chip' ? 'triangle' : 'sine', 150, t, t + 0.4); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.connect(g); g.connect(out); },
  noise(t, out, v, dur, type, freq, q) { const ctx = this.ctx; const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = freq; if (q) fl.Q.value = q; const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05); return g; },
  snare(t, out, v) { const g = this.noise(t, out, v, 0.18, 'bandpass', 1800, 0.8); if (this.style() === 'synth') g.connect(this.rev); const o = this.osc('triangle', 190, t, t + 0.1); const og = this.ctx.createGain(); og.gain.setValueAtTime(v * 0.6, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.09); o.connect(og); og.connect(out); },
  hat(t, out, v, open) { this.noise(t, out, v, open ? 0.22 : 0.045, 'highpass', 7500); },
  crash(t, out, v) { const g = this.noise(t, out, v, 1.4, 'highpass', 5000); if (this.style() === 'synth') g.connect(this.rev); },
  tom(t, out, v, f) { const o = this.osc('sine', f * 1.6, t, t + 0.5); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.3); const g = this.ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45); o.connect(g); g.connect(out); if (this.style() === 'synth') g.connect(this.rev); },
  // 短乐句（胜利 / 失败 / BOSS 登场）
  sting(kind) {
    if (!this.ctx || !this.st().music) return; const t = this.ctx.currentTime + 0.05; const out = this.bus;
    const seq = { win: [[60, 0], [64, 0.12], [67, 0.24], [72, 0.36], [76, 0.48], [79, 0.6]], lose: [[64, 0], [62, 0.3], [60, 0.6], [55, 0.9]], boss: [[45, 0], [44, 0.4], [45, 0.8]] }[kind]; if (!seq) return;
    this.duck(0.25, kind === 'lose' ? 1.6 : 1.2);
    seq.forEach(([n, d], i) => this.leadV(t + d, out, n + (kind === 'boss' ? 12 : 12), i === seq.length - 1 ? 0.8 : 0.2, 0.16));
    if (kind === 'win') { this.crash(t + 0.6, out, 0.25); [0, 4, 7].forEach(k => this.padV(t + 0.6, out, 72 + k, 1.4, 0.06)); }
    if (kind === 'boss') { this.tom(t, out, 0.8, 70); this.tom(t + 0.4, out, 0.8, 66); this.tom(t + 0.8, out, 0.9, 60); this.crash(t + 0.8, out, 0.3); }
  },
};
