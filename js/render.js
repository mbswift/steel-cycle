'use strict';
// ===== 渲染 =====
const Battle = {
  active: false, canvas: null, ctx: null, k: 1, staticCv: null, vignette: null, pats: {}, VW: 624, cam: { x: 0, y: 0 }, miniCv: null,
  init(cv) { this.canvas = cv; this.ctx = cv.getContext('2d'); window.addEventListener('resize', () => this.resize()); },
  resize() {
    const cv = this.canvas; if (!cv) return; const r = cv.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1);
    // 视口：大地图时镜头跟随玩家（手机 13 格，桌面 15 格）
    const view = window.innerWidth < 700 ? 13 : 15; this.VW = Math.min(W, view * T);
    const px = Math.max(300, Math.round((r.width || this.VW) * dpr)); this.k = px / this.VW; cv.width = cv.height = px;
    this.staticCv = document.createElement('canvas'); this.staticCv.width = this.staticCv.height = Math.ceil(W * this.k);
    if (G) { G.dirty = true; this.clampCam(); } this.vignette = null; this.miniCv = null;
  },
  camTarget() { const p = G.p, VW = this.VW; return { x: clamp(p.x - VW / 2, 0, W - VW), y: clamp(p.y - VW / 2 + (p.dir === 0 ? -30 : p.dir === 2 ? 30 : 0), 0, W - VW) }; },
  snapCam() { if (!G) return; const t = this.camTarget(); this.cam.x = t.x; this.cam.y = t.y; },
  clampCam() { this.cam.x = clamp(this.cam.x, 0, Math.max(0, W - this.VW)); this.cam.y = clamp(this.cam.y, 0, Math.max(0, W - this.VW)); },
  updateCam(dt) { if (!G || !G.p) return; const t = this.camTarget(); const f = 1 - Math.pow(0.0025, dt); this.cam.x += (t.x - this.cam.x) * f; this.cam.y += (t.y - this.cam.y) * f; this.clampCam(); },
  pattern(name, scale) {
    const key = name + scale; if (this.pats[key]) return this.pats[key];
    const img = IMG[name] || (name.startsWith('ground_') ? IMG.tile_ground : fallbackSprite(name)); const c = document.createElement('canvas'); const s = Math.round(img.width * scale); c.width = c.height = s; c.getContext('2d').drawImage(img, 0, 0, s, s);
    return this.pats[key] = this.ctx.createPattern(c, 'repeat');
  },
  // 战区环境粒子：荒原尘土 / 雪花 / 余烬
  ambient(ctx, t) {
    const W = this.VW; const z = G.cfg.boss === 'eagle' ? 2 : Math.min(G.zone, 2); const n = z === 1 ? 46 : z === 2 ? 34 : 22;
    for (let i = 0; i < n; i++) {
      const h1 = (i * 9301 + 49297) % 233280 / 233280, h2 = (i * 4447 + 7919) % 1000 / 1000, h3 = (i * 271 + 13) % 97 / 97;
      if (z === 1) { const y = ((h1 * W + t * (28 + h3 * 30)) % (W + 20)) - 10, x = (h2 * W + Math.sin(t * 0.8 + i) * 14 + t * 8) % W; ctx.fillStyle = `rgba(240,250,255,${0.35 + h3 * 0.45})`; ctx.beginPath(); ctx.arc(x, y, 1 + h3 * 1.8, 0, 7); ctx.fill(); }
      else if (z === 2) { const y = W - ((h1 * W + t * (22 + h3 * 30)) % (W + 20)) + 10, x = (h2 * W + Math.sin(t * 1.3 + i * 2) * 18) % W; const fl = 0.5 + 0.5 * Math.sin(t * 6 + i); ctx.fillStyle = `rgba(255,${120 + h3 * 80 | 0},40,${0.25 + fl * 0.5})`; ctx.fillRect(x, y, 2 + h3 * 1.5, 2 + h3 * 1.5); }
      else { const x = ((h1 * W + t * (18 + h3 * 22)) % (W + 40)) - 20, y = (h2 * W + Math.sin(t * 0.5 + i) * 20) % W; ctx.fillStyle = `rgba(210,170,120,${0.10 + h3 * 0.16})`; ctx.beginPath(); ctx.arc(x, y, 1.5 + h3 * 2.5, 0, 7); ctx.fill(); }
    }
    if (G.cfg.boss) { const a = 0.10 + Math.sin(t * 2.4) * 0.05; const v = ctx.createLinearGradient(0, 0, 0, 40); v.addColorStop(0, `rgba(255,40,20,${a})`); v.addColorStop(1, 'rgba(255,40,20,0)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, 40); ctx.save(); ctx.translate(0, W); ctx.scale(1, -1); ctx.fillRect(0, 0, W, 40); ctx.restore(); }
  },
  drawStatic() {
    const g = this.staticCv.getContext('2d'); const k = this.k; g.setTransform(k, 0, 0, k, 0, 0);
    // 地面
    const z = Math.min(G.zone, 2), boss = !!G.cfg.boss;
    g.fillStyle = this.pattern(boss ? 'ground_boss' : 'ground_z' + z, boss ? 0.5 : 0.62); g.fillRect(0, 0, W, W);
    g.fillStyle = boss ? ['rgba(140,90,40,0.16)', 'rgba(60,130,220,0.16)', 'rgba(220,60,20,0.16)', 'rgba(200,20,20,0.2)'][Math.min(G.zone, 3)] : ['rgba(0,0,0,0.05)', 'rgba(10,20,40,0.28)', 'rgba(0,0,0,0)'][z]; g.fillRect(0, 0, W, W);
    if (boss) { // 竞技场中央徽记
      g.save(); g.translate(W / 2, W / 2); g.strokeStyle = 'rgba(255,200,80,0.10)'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 150, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 120, 0, 7); g.stroke();
      for (let a = 0; a < 8; a++) { g.rotate(Math.PI / 4); g.fillStyle = 'rgba(255,200,80,0.08)'; g.fillRect(124, -4, 22, 8); } g.restore();
    }
    g.strokeStyle = 'rgba(255,255,255,0.03)'; g.lineWidth = 1;
    for (let i = 1; i < N; i++) { g.beginPath(); g.moveTo(i * T, 0); g.lineTo(i * T, W); g.moveTo(0, i * T); g.lineTo(W, i * T); g.stroke(); }
    for (const d of G.decals) { const rg = g.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.r); rg.addColorStop(0, `rgba(10,8,6,${d.a})`); rg.addColorStop(1, 'rgba(10,8,6,0)'); g.fillStyle = rg; g.beginPath(); g.arc(d.x, d.y, d.r, 0, 7); g.fill(); }
    const cells = G.cells; const BRK = IMG['tile_brick_z' + z] || IMG.tile_brick;
    const quad = (img, i) => { const cx = i % NC, cy = (i / NC) | 0; const sw = img.width / 2; g.drawImage(img, (cx & 1) * sw, (cy & 1) * sw, sw, sw, cx * C, cy * C, C, C); };
    for (let i = 0; i < NC * NC; i++) {
      const ty = cells[i]; const cx = i % NC, cy = (i / NC) | 0;
      if (ty === IC) { quad(IMG.tile_ice, i); g.fillStyle = 'rgba(200,245,255,0.55)'; if (cy > 0 && cells[i - NC] !== IC) g.fillRect(cx * C, cy * C, C, 2); if (cx > 0 && cells[i - 1] !== IC) g.fillRect(cx * C, cy * C, 2, C); g.fillStyle = 'rgba(20,60,90,0.45)'; if (cy < NC - 1 && cells[i + NC] !== IC) g.fillRect(cx * C, cy * C + C - 2, C, 2); if (cx < NC - 1 && cells[i + 1] !== IC) g.fillRect(cx * C + C - 2, cy * C, 2, C); }
      if (ty === RL) { g.fillStyle = '#2b2622'; g.fillRect(cx * C, cy * C, C, C); g.fillStyle = '#5a4634'; for (let s = 0; s < 3; s++) { if ((cy < 2 || cy > NC - 3)) g.fillRect(cx * C + s * 8 + 1, cy * C + 1, 4, C - 2); else g.fillRect(cx * C + 1, cy * C + s * 8 + 1, C - 2, 4); } g.fillStyle = '#9aa0a6'; if (cy < 2 || cy > NC - 3) { g.fillRect(cx * C, cy * C + 5, C, 2); g.fillRect(cx * C, cy * C + 17, C, 2); } else { g.fillRect(cx * C + 5, cy * C, 2, C); g.fillRect(cx * C + 17, cy * C, 2, C); } }
    }
    // 熔岩 / 传送带底
    for (let i = 0; i < NC * NC; i++) { const ty = cells[i]; if (ty === LV) quad(IMG.tile_lava, i); else if (ty === CV) { const cx = i % NC, cy = (i / NC) | 0; g.fillStyle = '#23272c'; g.fillRect(cx * C, cy * C, C, C); g.fillStyle = '#ffb000'; if (cells[i - NC] !== CV || cy === 0) { } } }
    for (const tp of G.tps) { const rg = g.createRadialGradient(tp.x, tp.y, 4, tp.x, tp.y, 30); rg.addColorStop(0, 'rgba(90,216,255,0.35)'); rg.addColorStop(1, 'rgba(90,216,255,0)'); g.fillStyle = rg; g.fillRect(tp.x - 30, tp.y - 30, 60, 60); }
    // 墙体投影
    V4R.staticShadows(g);
    for (let i = 0; i < NC * NC; i++) {
      const ty = cells[i]; const cx = i % NC, cy = (i / NC) | 0;
      if (ty === BR) { quad(BRK, i); g.fillStyle = 'rgba(255,220,180,0.12)'; g.fillRect(cx * C, cy * C, C, 2); if (cy === NC - 1 || cells[i + NC] !== BR) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(cx * C, cy * C + C - 3, C, 3); } }
      else if (ty === ST) { quad(IMG.tile_steel, i); if (cy === NC - 1 || cells[i + NC] !== ST) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(cx * C, cy * C + C - 3, C, 3); } }
    }
    G.dirty = false;
  },
  render() {
    if (!G) return; const ctx = this.ctx, k = this.k;
    if (G.dirty) this.drawStatic();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const sx = (Math.random() - 0.5) * G.shake * 2, sy = (Math.random() - 0.5) * G.shake * 2;
    const now = performance.now(); this.updateCam(Math.min(0.05, (now - (this._lt || now)) / 1000)); if (!G.paused) V4R.tick(Math.min(0.05, (now - (this._lt || now)) / 1000)); this._lt = now;
    const cam = this.cam, VW = this.VW;
    ctx.setTransform(k, 0, 0, k, (sx - cam.x) * k, (sy - cam.y) * k);
    ctx.drawImage(this.staticCv, 0, 0, W, W);
    const t = G.t; const cells = G.cells;
    // 水面动画
    const z = Math.min(G.zone, 2); const wp = this.pattern('tile_water', 0.5);
    wp.setTransform && wp.setTransform(new DOMMatrix().translate(Math.sin(t * 0.6) * 10, t * 6));
    ctx.fillStyle = wp;
    for (let i = 0; i < NC * NC; i++) if (cells[i] === WA) { const cx = i % NC, cy = (i / NC) | 0; ctx.fillRect(cx * C, cy * C, C, C); }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < NC * NC; i++) if (cells[i] === WA) {
      const cx = i % NC, cy = (i / NC) | 0; const s = Math.sin(t * 2 + cx * 0.7 + cy * 0.5);
      ctx.fillStyle = `rgba(120,200,255,${0.06 + s * 0.05})`; ctx.fillRect(cx * C, cy * C, C, C);
      // 波光闪烁
      const h = (cx * 73 + cy * 151) % 97; const ph = (t * 0.9 + h / 97) % 1; if (ph < 0.25) { const a = Math.sin(ph / 0.25 * Math.PI) * 0.5; ctx.fillStyle = `rgba(230,250,255,${a})`; ctx.fillRect(cx * C + (h % 14) + 2, cy * C + ((h * 7) % 16) + 3, 7, 2); }
      // 岸边泡沫
      if (cy > 0 && cells[i - NC] !== WA) { ctx.fillStyle = `rgba(220,245,255,${0.18 + 0.1 * Math.sin(t * 3 + cx)})`; ctx.fillRect(cx * C, cy * C, C, 3); }
      if (G.elec[i] > 0) { ctx.fillStyle = `rgba(190,150,255,${0.25 + Math.random() * 0.25})`; ctx.fillRect(cx * C, cy * C, C, C); }
    }
    ctx.globalCompositeOperation = 'source-over';
    if (z === 1) { ctx.fillStyle = 'rgba(40,90,120,0.18)'; for (let i = 0; i < NC * NC; i++) if (cells[i] === WA) ctx.fillRect((i % NC) * C, ((i / NC) | 0) * C, C, C); }
    if (z === 2) { ctx.fillStyle = 'rgba(30,10,30,0.22)'; for (let i = 0; i < NC * NC; i++) if (cells[i] === WA) ctx.fillRect((i % NC) * C, ((i / NC) | 0) * C, C, C); }
    // 熔岩流动 / 传送带动画 / 传送门
    const lvp = IMG.tile_lava && this.pattern('tile_lava', 0.375);
    if (lvp) { lvp.setTransform && lvp.setTransform(new DOMMatrix().translate(Math.sin(t * 0.4) * 6, t * 4)); ctx.fillStyle = lvp; }
    for (let i = 0; i < NC * NC; i++) if (cells[i] === LV) { const cx = i % NC, cy = (i / NC) | 0; if (lvp) ctx.fillRect(cx * C, cy * C, C, C); const s = Math.sin(t * 3 + cx * 0.9 + cy * 0.7); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,${70 + s * 30 | 0},0,${0.42 + 0.14 * s})`; ctx.fillRect(cx * C, cy * C, C, C); ctx.globalCompositeOperation = 'source-over'; if (cy > 0 && cells[i - NC] !== LV) { ctx.fillStyle = 'rgba(40,10,0,.55)'; ctx.fillRect(cx * C, cy * C, C, 3); } if (Math.random() < 0.004) addPart({ type: 'flame', x: cx * C + 12 + rnd(-8, 8), y: cy * C + 12, vx: 0, vy: -30, life: 0.5, size: rnd(3, 6) }); }
    for (let i = 0; i < NC * NC; i++) if (cells[i] === CV) {
      const cx = i % NC, cy = (i / NC) | 0, d = G.conv[i]; const ci = IMG.tile_conveyor; const off = (t * 70) % C;
      ctx.save(); ctx.beginPath(); ctx.rect(cx * C, cy * C, C, C); ctx.clip(); ctx.translate(cx * C + 12, cy * C + 12); ctx.rotate(d * Math.PI / 2);
      if (ci) { ctx.drawImage(ci, -12, -12 - off, C, C); ctx.drawImage(ci, -12, -12 - off + C, C, C); }
      ctx.fillStyle = 'rgba(255,200,40,0.85)'; for (const yy of [-off + 6, -off + 6 + C]) { ctx.beginPath(); ctx.moveTo(-6, yy + 4); ctx.lineTo(0, yy - 3); ctx.lineTo(6, yy + 4); ctx.lineTo(3, yy + 4); ctx.lineTo(0, yy + 1); ctx.lineTo(-3, yy + 4); ctx.fill(); }
      ctx.restore();
    }
    for (const tp of G.tps) { const img = IMG.obj_teleporter; ctx.save(); ctx.translate(tp.x, tp.y); ctx.rotate(t * 1.5); if (img) ctx.drawImage(img, -24, -24, 48, 48); ctx.restore(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(120,230,255,${0.4 + 0.3 * Math.sin(t * 5)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tp.x, tp.y, 18 + 4 * Math.sin(t * 3), 0, 7); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; }
    // 拾取物
    for (const pk of G.pickups) { const bob = Math.sin(t * 5 + pk.x) * 3; const fade = pk.life - pk.t < 3 && Math.floor(t * 8) % 2 ? 0.4 : 1; ctx.globalAlpha = fade;
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(pk.x, pk.y + 8, 9, 4, 0, 0, 7); ctx.fill();
      if (pk.kind === 'gold') { ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(pk.x, pk.y - 4 + bob, 8, 0, 7); ctx.fill(); ctx.strokeStyle = '#a5761a'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#a5761a'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('金', pk.x, pk.y - 3 + bob); }
      else { ctx.fillStyle = '#eaf7ee'; ctx.fillRect(pk.x - 8, pk.y - 12 + bob, 16, 16); ctx.fillStyle = '#29c15a'; ctx.fillRect(pk.x - 2, pk.y - 10 + bob, 4, 12); ctx.fillRect(pk.x - 6, pk.y - 6 + bob, 12, 4); }
      ctx.globalAlpha = 1; }
    // 据点 / 道路
    if (G.capture) {
      const c = G.capture; const pulse = 0.5 + Math.sin(t * 4) * 0.2;
      ctx.fillStyle = G.capContested ? `rgba(255,80,80,${0.12 * pulse})` : `rgba(90,255,160,${0.12 * pulse})`; ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.strokeStyle = G.capContested ? '#ff6060' : '#5dff9b'; ctx.lineWidth = 2; ctx.setLineDash([10, 6]); ctx.lineDashOffset = -t * 30; ctx.strokeRect(c.x + 2, c.y + 2, c.w - 4, c.h - 4); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(90,255,160,0.35)'; ctx.fillRect(c.x, c.y + c.h - 8, c.w * G.progress, 8);
    }
    if (G.truck) { ctx.strokeStyle = 'rgba(255,220,120,0.25)'; ctx.lineWidth = 3; ctx.setLineDash([6, 10]); ctx.lineDashOffset = t * 20; const rx = ((N - 1) >> 1) * T + 24; ctx.beginPath(); ctx.moveTo(rx, W); ctx.lineTo(rx, 0); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⚑ 终点', rx, 16); }
    // 地雷
    for (const m of G.mines) {
      if (m.hazard && IMG.obj_mine) { ctx.drawImage(IMG.obj_mine, m.x - 13, m.y - 13, 26, 26); if (Math.sin(t * 6 + m.x) > 0.6) { ctx.fillStyle = 'rgba(255,60,60,.8)'; ctx.beginPath(); ctx.arc(m.x, m.y, 2.5, 0, 7); ctx.fill(); } continue; }
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.arc(m.x + 2, m.y + 3, 8, 0, 7); ctx.fill();
      ctx.fillStyle = m.team === 'p' ? '#3d4a3a' : '#3a2c2c'; ctx.beginPath(); ctx.arc(m.x, m.y, 8, 0, 7); ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.stroke();
      const on = Math.sin(t * 10 + m.x) > 0; ctx.fillStyle = m.arm > 0 ? '#888' : on ? (m.team === 'p' ? '#5dff9b' : '#ff3a3a') : '#333'; ctx.beginPath(); ctx.arc(m.x, m.y, 3, 0, 7); ctx.fill();
    }
    // 空袭标记
    for (const s of G.strikes) { const f = s.t / s.max; ctx.strokeStyle = `rgba(255,60,60,${0.5 + 0.5 * Math.sin(t * 20)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, 10 + f * 26, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s.x - 8, s.y); ctx.lineTo(s.x + 8, s.y); ctx.moveTo(s.x, s.y - 8); ctx.lineTo(s.x, s.y + 8); ctx.stroke(); }
    for (const w of G.warns) { const a = 0.4 + 0.4 * Math.sin(t * 25); ctx.strokeStyle = `rgba(255,80,40,${a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(w.x, w.y, w.r * (1 - w.life / w.max * 0.3), 0, 7); ctx.stroke(); ctx.fillStyle = `rgba(255,80,40,${a * 0.15})`; ctx.fill(); }
    V4R.under(ctx);
    // 坦克
    for (const tk of G.tanks) this.drawTank(ctx, tk);
    // 僚机
    for (const w of G.wings) {
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(w.x + 8, w.y + 12, 11, 8, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(w.x, w.y + Math.sin(w.bob) * 2); ctx.rotate(w.dir * Math.PI / 2); ctx.drawImage(IMG.wing, -17, -17, 34, 34); ctx.restore();
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(93,255,155,0.25)'; ctx.beginPath(); ctx.arc(w.x, w.y, 14 + Math.sin(t * 6) * 2, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    }
    // 维修光束
    for (const e of G.tanks) if (e.healTgt && !e.dead && !e.healTgt.dead) { ctx.strokeStyle = `rgba(90,255,150,${0.5 + Math.random() * 0.3})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.healTgt.x, e.healTgt.y); ctx.stroke(); }
    // 狙击预警线
    for (const e of G.tanks) if (e.aimT > 0 && !e.dead) {
      let x = e.x, y = e.y; for (let s = 0; s < 160; s++) { x += DX[e.dir] * 4; y += DY[e.dir] * 4; const i = cellIdx(x, y); if (i < 0 || cells[i] === BR || cells[i] === ST) break; }
      const f = 1 - e.aimT; ctx.strokeStyle = `rgba(255,30,60,${0.35 + f * 0.6 * (Math.sin(t * 40) > 0 ? 1 : 0.6)})`; ctx.lineWidth = 1 + f * 3; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(x, y); ctx.stroke();
    }
    // 子弹
    ctx.globalCompositeOperation = 'lighter';
    for (const b of G.bullets) V4R.bullet(ctx, b);
    // 光束
    for (const bm of G.beams) {
      const a = bm.life / bm.max;
      for (const s of bm.segs) {
        ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(${bm.color},${0.25 * a})`; ctx.lineWidth = bm.w * 3 * (bm.rail ? 1 + (1 - a) : 1); ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); ctx.stroke();
        ctx.strokeStyle = `rgba(${bm.color},${0.8 * a})`; ctx.lineWidth = bm.w; ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = bm.w * 0.35; ctx.stroke();
      }
    }
    // 电弧
    for (const ar of G.arcs) {
      const a = ar.life / ar.max; const n = 7; const dx = ar.x2 - ar.x1, dy = ar.y2 - ar.y1; const len = Math.hypot(dx, dy) || 1; const nx = -dy / len, ny = dx / len;
      for (const [wd, col] of [[6, `rgba(170,120,255,${0.35 * a})`], [2, `rgba(235,220,255,${a})`]]) {
        ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(ar.x1, ar.y1);
        for (let i = 1; i < n; i++) { const f = i / n; const o = (Math.random() - 0.5) * 18; ctx.lineTo(ar.x1 + dx * f + nx * o, ar.y1 + dy * f + ny * o); }
        ctx.lineTo(ar.x2, ar.y2); ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    // 榴弹
    for (const l of G.lobs) {
      const f = l.t / l.dur; const x = lerp(l.x0, l.x1, f), y = lerp(l.y0, l.y1, f); const h = Math.sin(f * Math.PI) * 60;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y, 6, 4, 0, 0, 7); ctx.fill();
      ctx.fillStyle = l.mine ? '#a33' : '#556b2f'; ctx.beginPath(); ctx.arc(x, y - h, 6 + h / 30, 0, 7); ctx.fill(); ctx.strokeStyle = '#ffdd88'; ctx.lineWidth = 1.5; ctx.stroke();
      if (!l.mine) { ctx.strokeStyle = 'rgba(255,200,100,.35)'; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(l.x1, l.y1, 40, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    }
    // 导弹
    for (const m of G.missiles) {
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = m.team === 'p' ? 'rgba(255,200,120,.5)' : 'rgba(255,90,90,.5)'; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < m.trail.length; i += 2) i ? ctx.lineTo(m.trail[i], m.trail[i + 1]) : ctx.moveTo(m.trail[i], m.trail[i + 1]); ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
      ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(Math.atan2(m.vy, m.vx)); ctx.fillStyle = m.team === 'p' ? '#e8e8e8' : '#c33'; ctx.fillRect(-7, -3, 14, 6); ctx.fillStyle = '#ffb030'; ctx.beginPath(); ctx.moveTo(-7, -3); ctx.lineTo(-13 - Math.random() * 5, 0); ctx.lineTo(-7, 3); ctx.fill(); ctx.restore();
    }
    // 草丛（遮挡）
    for (let i = 0; i < NC * NC; i++) if (cells[i] === GR) {
      const cx = i % NC, cy = (i / NC) | 0; const GI = IMG['tile_grass_z' + Math.min(G.zone, 2)] || IMG.tile_grass; const sw = GI.width / 2;
      const sway = Math.sin(t * 1.6 + cx * 0.6 + cy * 0.4) * 0.8;
      ctx.globalAlpha = 0.95; ctx.drawImage(GI, (cx & 1) * sw, (cy & 1) * sw, sw, sw, cx * C - 1 + sway, cy * C - 1, C + 2, C + 2); ctx.globalAlpha = 1;
      if (G.fire[i] > 0) { ctx.fillStyle = `rgba(255,${90 + Math.random() * 60},20,${0.35 + Math.random() * 0.2})`; ctx.fillRect(cx * C, cy * C, C, C); }
    }
    if (G.p && G.p.hidden && !G.p.dead) { ctx.strokeStyle = `rgba(90,255,220,${0.4 + Math.sin(t * 6) * 0.2})`; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(G.p.x, G.p.y, 24, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    // 火焰地块光
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < NC * NC; i++) if (G.fire[i] > 0) { const [x, y] = cellCenter(i); const rg = ctx.createRadialGradient(x, y, 0, x, y, 20); rg.addColorStop(0, `rgba(255,140,40,${0.35 + Math.random() * 0.15})`); rg.addColorStop(1, 'rgba(255,60,0,0)'); ctx.fillStyle = rg; ctx.fillRect(x - 20, y - 20, 40, 40); }
    ctx.globalCompositeOperation = 'source-over';
    // 粒子
    this.drawParts(ctx);
    V4R.lighting(ctx, cam, VW);
    // 屏幕效果
    if (VW < W) this.offscreenArrows(ctx);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    { const W = VW;
    this.ambient(ctx, t); V4R.screen(ctx, W, t);
    if (G.flashScreen > 0) { ctx.fillStyle = `rgba(255,40,40,${G.flashScreen * 0.6})`; ctx.fillRect(0, 0, W, W); }
    if (!this.vignette) { const v = ctx.createRadialGradient(W / 2, W / 2, W * 0.35, W / 2, W / 2, W * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)'); this.vignette = v; }
    ctx.fillStyle = this.vignette; ctx.fillRect(0, 0, W, W);
    if (G.p && G.p.hp < G.p.maxHp * 0.25 && !G.over) { ctx.fillStyle = `rgba(255,0,0,${0.08 + Math.sin(t * 6) * 0.06})`; ctx.fillRect(0, 0, W, W); }
    if (G.banner && G.banner.t > 0) {
      const b = G.banner; const a = Math.min(1, b.t * 2, (b.max || (b.max = b.t)) - b.t < 0.3 ? ((b.max - b.t) / 0.3) : 1);
      ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const grd = ctx.createLinearGradient(0, W / 2 - 40, 0, W / 2 + 40); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.5, 'rgba(0,0,0,0.6)'); grd.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = grd; ctx.fillRect(0, W / 2 - 40, W, 80);
      ctx.font = '900 38px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,.8)';
      const sc = 1 + Math.max(0, (b.t - b.max + 0.25)) * 2; ctx.translate(W / 2, W / 2); ctx.scale(sc, sc);
      ctx.strokeText(b.text, 0, 0); ctx.fillStyle = b.win === false ? '#ff5a5a' : '#ffd34d'; ctx.fillText(b.text, 0, 0);
      ctx.restore();
    }
    }
    const mm = $('#minimap'); const want = VW < W && this.miniMode === 'dom';
    if (mm && mm._on !== want) { mm._on = want; mm.style.display = want ? 'block' : 'none'; }
    if (VW < W) { if (want) this.minimap(mm.getContext('2d'), mm); else this.minimap(ctx); }
  },
  offscreenArrows(ctx) {
    const cam = this.cam, VW = this.VW, t = G.t;
    for (const e of G.tanks) {
      if (e.dead || e.team !== 'e' || e.spawnT > 0 || e.alpha < 0.5 || (e.kind !== 'enemy' && !(e.kind === 'boss' && e.bossMain !== false))) continue;
      if (e.x > cam.x - 10 && e.x < cam.x + VW + 10 && e.y > cam.y - 10 && e.y < cam.y + VW + 10) continue;
      const cx = cam.x + VW / 2, cy = cam.y + VW / 2; const a = Math.atan2(e.y - cy, e.x - cx);
      const m = 16; const ex = clamp(e.x, cam.x + m, cam.x + VW - m), ey = clamp(e.y, cam.y + m, cam.y + VW - m);
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(a); ctx.globalAlpha = 0.6 + 0.3 * Math.sin(t * 6);
      ctx.fillStyle = e.kind === 'boss' ? '#ff3aa0' : e.elite ? '#ffb030' : '#ff4b4b'; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -7); ctx.lineTo(-3, 0); ctx.lineTo(-6, 7); ctx.fill(); ctx.restore();
    }
    ctx.globalAlpha = 1;
  },
  minimap(ctx, dom) {
    const VW = this.VW; let S = Math.round(VW * 0.17), x0 = VW - S - 8, y0 = 8;
    if (dom) { const cs = dom._css || 120; S = cs - 6; x0 = 3; y0 = 3; ctx.setTransform(dom.width / cs, 0, 0, dom.width / cs, 0, 0); ctx.clearRect(0, 0, cs, cs); }
    const f = S / W;
    if (!this.miniCv || G.dirty || this._miniV !== G.cells) this._miniDirty = true;
    if (this._miniDirty || (G.t - (this._miniT || 0)) > 0.5) {
      const c = this.miniCv || (this.miniCv = document.createElement('canvas')); c.width = c.height = NC; const g = c.getContext('2d'); const id = g.createImageData(NC, NC);
      const COL = { 0: [60, 56, 46], 1: [176, 84, 44], 2: [170, 178, 186], 3: [40, 100, 190], 4: [50, 130, 50], 5: [190, 230, 240], 6: [80, 66, 50], 7: [230, 90, 20], 8: [90, 90, 70] };
      for (let i = 0; i < NC * NC; i++) { const c3 = COL[G.cells[i]] || COL[0]; id.data[i * 4] = c3[0]; id.data[i * 4 + 1] = c3[1]; id.data[i * 4 + 2] = c3[2]; id.data[i * 4 + 3] = 255; }
      g.putImageData(id, 0, 0); this._miniDirty = false; this._miniT = G.t; this._miniV = G.cells;
    }
    ctx.save(); ctx.globalAlpha = 0.7; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x0 - 3, y0 - 3, S + 6, S + 6);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(this.miniCv, x0, y0, S, S); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(201,164,90,.9)'; ctx.lineWidth = 1.5; ctx.strokeRect(x0 - 3, y0 - 3, S + 6, S + 6);
    for (const tk of G.tanks) {
      if (tk.dead || tk.spawnT > 0 || tk.kind === 'prop' || (tk.alpha < 0.5 && tk.team === 'e')) continue;
      const col = tk.kind === 'player' ? '#ffd34d' : tk.team === 'p' ? '#5dff9b' : tk.kind === 'boss' ? '#ff3aa0' : '#ff4b4b'; const r = tk.kind === 'player' ? 3 : tk.kind === 'boss' && tk.bossMain !== false ? 3.5 : 2;
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x0 + tk.x * f, y0 + tk.y * f, r, 0, 7); ctx.fill();
    }
    for (const pk of G.pickups) { ctx.fillStyle = '#fff3a0'; ctx.fillRect(x0 + pk.x * f - 1, y0 + pk.y * f - 1, 2, 2); }
    if (G.capture) { const c = G.capture; ctx.strokeStyle = '#5dff9b'; ctx.lineWidth = 1; ctx.strokeRect(x0 + c.x * f, y0 + c.y * f, c.w * f, c.h * f); }
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1; ctx.strokeRect(x0 + this.cam.x * f, y0 + this.cam.y * f, VW * f, VW * f);
    ctx.restore();
  },
  drawTank(ctx, tk) {
    if (tk.dead && tk.kind !== 'base') return;
    if (tk.dead) return;
    const t = G.t;
    if (tk.spawnT > 0) {
      const s = 14 + Math.sin(t * 20) * 8; ctx.save(); ctx.translate(tk.x, tk.y); ctx.rotate(t * 6); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,240,180,0.9)'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.3 : s; const a = i * Math.PI / 4; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill();
      ctx.fillStyle = 'rgba(255,120,80,0.3)'; ctx.beginPath(); ctx.arc(0, 0, s * 1.4, 0, 7); ctx.fill(); ctx.restore(); return;
    }
    if (tk.draw) { tk.draw(ctx, tk); this.hpBar(ctx, tk); return; }
    if (tk.kind === 'turret') {
      ctx.save(); ctx.translate(tk.x, tk.y); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-14, -12, 32, 32);
      ctx.fillStyle = '#5a4a1a'; ctx.fillRect(-16, -16, 32, 32); ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2; ctx.strokeRect(-16, -16, 32, 32);
      ctx.rotate(tk.dir * Math.PI / 2); ctx.fillStyle = '#3a3a3a'; ctx.fillRect(-3, -24, 6, 22); ctx.fillStyle = '#c9a43a'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill(); ctx.restore(); this.hpBar(ctx, tk); return;
    }
    const img = IMG[tk.sprite]; if (!img) return;
    const size = tk.drawSize || tk.w * (tk.kind === 'truck' || tk.kind === 'base' ? 1.3 : 1.7);
    // 影子
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(tk.x + 4, tk.y + 6, size * 0.36, size * 0.36, 0, 0, 7); ctx.fill();
    if (tk.kind === 'player') { ctx.globalCompositeOperation = 'lighter'; const rg = ctx.createRadialGradient(tk.x, tk.y, 6, tk.x, tk.y, 34); rg.addColorStop(0, 'rgba(255,220,120,0.28)'); rg.addColorStop(1, 'rgba(255,200,80,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(tk.x, tk.y, 34, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; ctx.strokeStyle = `rgba(255,211,77,${0.55 + Math.sin(t * 4) * 0.2})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(tk.x, tk.y + 2, 24, 24, 0, 0, 7); ctx.stroke(); }
    else if (tk.kind === 'enemy' && !tk.elite && tk.alpha > 0.5) { ctx.strokeStyle = 'rgba(255,70,60,0.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(tk.x, tk.y + 2, tk.w * 0.6, 0, 7); ctx.stroke(); }
    if (tk.elite) { const col = AFFIXES[tk.affixes[0]].color; const rg = ctx.createRadialGradient(tk.x, tk.y, 4, tk.x, tk.y, size * 0.75); rg.addColorStop(0, hexA(col, 0.45 + Math.sin(t * 5) * 0.15)); rg.addColorStop(1, hexA(col, 0)); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(tk.x, tk.y, size * 0.75, 0, 7); ctx.fill(); }
    if (tk.kind === 'boss' && tk.invuln) { ctx.strokeStyle = `rgba(120,200,255,${0.5 + Math.sin(t * 5) * 0.3})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(tk.x, tk.y, size * 0.5, 0, 7); ctx.stroke(); }
    let alpha = tk.alpha;
    if (tk.kind === 'player') { if (tk.hidden) alpha = 0.45; if (tk.invT > 0 && Math.floor(t * 20) % 2) alpha *= 0.6; }
    if (alpha <= 0.01) return;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(tk.x, tk.y);
    if (!tk.noRotate) ctx.rotate(tk.dir * Math.PI / 2);
    const rec = (tk.recoil || 0) * 3; const wob = tk.moving ? Math.sin(tk.trackPhase * 3) * 0.6 : 0;
    if (tk.kind === 'player' && WHITE[tk.sprite]) { // 金色描边，提升辨识度
      const O = this.outline || (this.outline = {}); let oc = O[tk.sprite]; if (!oc) { const w = WHITE[tk.sprite]; oc = O[tk.sprite] = document.createElement('canvas'); oc.width = w.width; oc.height = w.height; const og = oc.getContext('2d'); og.drawImage(w, 0, 0); og.globalCompositeOperation = 'source-in'; og.fillStyle = '#ffd34d'; og.fillRect(0, 0, oc.width, oc.height); }
      const ga = ctx.globalAlpha; ctx.globalAlpha = ga * 0.8; for (const [ox, oy] of [[-1.6, 0], [1.6, 0], [0, -1.6], [0, 1.6]]) ctx.drawImage(oc, -size / 2 + ox, -size / 2 + rec + wob + oy, size, size); ctx.globalAlpha = ga;
    }
    ctx.drawImage(img, -size / 2, -size / 2 + rec + wob, size, size);
    if (tk.flash > 0 && WHITE[tk.sprite]) { ctx.globalAlpha = alpha * Math.min(1, tk.flash * 8); ctx.drawImage(WHITE[tk.sprite], -size / 2, -size / 2 + rec, size, size); }
    if (tk.affixes.includes('berserk')) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + Math.sin(t * 12) * 0.15; ctx.drawImage(WHITE[tk.sprite], -size / 2, -size / 2, size, size); }
    ctx.restore(); V4R.tankFx(tk);
    if (tk.moving && Math.random() < 0.25 && tk.kind !== 'boss') addPart({ type: 'smoke', x: tk.x - DX[tk.dir] * 18 + rnd(-8, 8), y: tk.y - DY[tk.dir] * 18 + rnd(-8, 8), vx: 0, vy: 0, life: 0.5, size: 4, color: 'rgba(120,100,80,' });
    if (tk.eShield > 0) { ctx.strokeStyle = `rgba(88,200,255,${0.4 + (tk.shieldHitT > 0 ? 0.5 : 0) + Math.sin(t * 4) * 0.1})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(tk.x, tk.y, size * 0.48, 0, 7); ctx.stroke(); tk.shieldHitT -= 1 / 60; ctx.fillStyle = 'rgba(88,200,255,0.08)'; ctx.fill(); }
    if (tk.kind === 'player' && tk.shieldT > 0) { ctx.globalCompositeOperation = 'lighter'; const rg = ctx.createRadialGradient(tk.x, tk.y, 18, tk.x, tk.y, 34); rg.addColorStop(0, 'rgba(100,190,255,0)'); rg.addColorStop(0.8, `rgba(100,190,255,${0.35 + Math.sin(t * 10) * 0.1})`); rg.addColorStop(1, 'rgba(180,230,255,0.6)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(tk.x, tk.y, 34, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
    if (tk.stun > 0) { ctx.strokeStyle = `rgba(200,170,255,${0.6})`; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.random() * 7; ctx.lineTo(tk.x + Math.cos(a) * 22, tk.y + Math.sin(a) * 22); } ctx.stroke(); }
    if (tk.kind === 'base') { for (let i = 0; i < tk.maxHp; i++) { ctx.fillStyle = i < tk.hp ? '#ffd34d' : '#444'; ctx.fillRect(tk.x - tk.maxHp * 5 + i * 10, tk.y + 26, 8, 4); } }
    else this.hpBar(ctx, tk);
    if (tk.elite) { ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; const txt = tk.affixes.map(a => AFFIXES[a].name).join('·'); ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(txt, tk.x, tk.y - size * 0.55 - 8); ctx.fillStyle = AFFIXES[tk.affixes[0]].color; ctx.fillText(txt, tk.x, tk.y - size * 0.55 - 8); }
  },
  hpBar(ctx, tk) {
    const sub = tk.kind === 'boss' && (tk.draw || tk.bossMain === false);
    if (tk.kind === 'player' || tk.kind === 'decoy' || (tk.hp >= tk.maxHp && !sub) || tk.bossMain !== false && tk.kind === 'boss' && !tk.carKind && !tk.draw) return;
    if (tk.kind === 'prop') { if (tk.hp >= tk.maxHp) return; }
    if (tk.alpha < 0.5) return;
    if (sub && tk.draw) { const w = 40, y = tk.y - 30; ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(tk.x - w / 2 - 1, y - 1, w + 2, 6); ctx.fillStyle = '#ff7a2f'; ctx.fillRect(tk.x - w / 2, y, w * Math.max(0, tk.hp / tk.maxHp), 4); return; }
    const w = Math.max(28, tk.w), y = tk.y - (tk.drawSize ? tk.drawSize * 0.5 : tk.w * 0.62) - 4;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(tk.x - w / 2 - 1, y - 1, w + 2, 5);
    ctx.fillStyle = tk.team === 'p' ? '#5dff9b' : '#ff4b4b'; ctx.fillRect(tk.x - w / 2, y, w * Math.max(0, tk.hp / tk.maxHp), 3);
  },
  drawParts(ctx) {
    for (const p of G.parts) {
      const a = Math.max(0, p.life / p.max);
      switch (p.type) {
        case 'spark': ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = p.color; ctx.globalAlpha = a; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke(); break;
        case 'glow': { ctx.globalCompositeOperation = 'lighter'; const rg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size); rg.addColorStop(0, `rgba(${p.color},${a})`); rg.addColorStop(1, `rgba(${p.color},0)`); ctx.fillStyle = rg; ctx.globalAlpha = 1; ctx.fillRect(p.x - p.size, p.y - p.size, p.size * 2, p.size * 2); break; }
        case 'ring': ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.strokeStyle = `rgba(${p.color},1)`; ctx.lineWidth = 3 * a + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - a * 0.85), 0, 7); ctx.stroke(); break;
        case 'fireball': { ctx.globalCompositeOperation = 'lighter'; const s = p.size * (0.6 + (1 - a) * 0.8); const rg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s); rg.addColorStop(0, `rgba(255,210,120,${a * 0.75})`); rg.addColorStop(0.4, `rgba(255,110,20,${a * 0.6})`); rg.addColorStop(1, 'rgba(200,40,0,0)'); ctx.fillStyle = rg; ctx.globalAlpha = 1; ctx.fillRect(p.x - s, p.y - s, s * 2, s * 2); break; }
        case 'flame': { ctx.globalCompositeOperation = 'lighter'; const s = p.size * (0.4 + a * 0.6); ctx.globalAlpha = a; ctx.fillStyle = a > 0.6 ? '#ffe08a' : a > 0.3 ? '#ff8a2a' : '#c83a10'; ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, 7); ctx.fill(); break; }
        case 'smoke': ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = p.color + (a * 0.45) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, 7); ctx.fill(); break;
        case 'debris': ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, a * 2); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7); ctx.restore(); break;
        case 'muzzle': { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.dir * Math.PI / 2); const s = p.size; ctx.fillStyle = p.enemy ? '#ff9a6a' : '#fff3b0'; ctx.beginPath(); ctx.moveTo(0, -s * 1.4); ctx.lineTo(s * 0.45, 0); ctx.lineTo(0, s * 0.3); ctx.lineTo(-s * 0.45, 0); ctx.fill(); const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, s); rg.addColorStop(0, 'rgba(255,230,150,0.9)'); rg.addColorStop(1, 'rgba(255,120,40,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, s, 0, 7); ctx.fill(); ctx.restore(); break; }
        case 'ghost': { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * 0.4; const img = WHITE[p.sprite] || IMG[p.sprite]; if (img) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.dir * Math.PI / 2); ctx.drawImage(img, -27, -27, 55, 55); ctx.restore(); } break; }
        case 'text': ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, a * 2); ctx.font = `bold ${p.size}px sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.strokeText(p.text, p.x, p.y); ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y); break;
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  },
};
const _hexCache = {};
function hexA(hex, a) {
  let rgb = _hexCache[hex];
  if (!rgb) { const h = hex.replace('#', ''); const f = h.length === 3 ? h.split('').map(c => c + c).join('') : h; rgb = _hexCache[hex] = [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)].join(','); }
  return `rgba(${rgb},${a})`;
}
