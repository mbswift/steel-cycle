'use strict';
// ===== v4 画面：柔和墙体阴影、预警图形、据点、履带印、动态光照、按武器区分的子弹、天气覆盖层 =====
const V4R = {
  blob: null, light: null, lctx: null, tracks: [],
  lightOn() { return !(Save.data.settings && Save.data.settings.lighting === false); },
  mkBlob() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.45, 'rgba(0,0,0,.7)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); return c; },
  // 墙体柔和投影 + 环境光遮蔽：低分辨率遮罩放大（双线性插值即为柔边）
  staticShadows(g) {
    const m = document.createElement('canvas'); m.width = m.height = NC + 2; const mg = m.getContext('2d'); const id = mg.createImageData(NC + 2, NC + 2);
    for (let i = 0; i < NC * NC; i++) { const ty = G.cells[i]; if (ty === BR || ty === ST) { const x = i % NC + 1, y = ((i / NC) | 0) + 1; const o = (y * (NC + 2) + x) * 4; id.data[o + 3] = 255; } }
    mg.putImageData(id, 0, 0);
    g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.globalAlpha = 0.42; g.drawImage(m, -C + 7, -C + 9, (NC + 2) * C, (NC + 2) * C); // 投影
    g.globalAlpha = 0.22; g.drawImage(m, -C, -C, (NC + 2) * C, (NC + 2) * C); // 环境光遮蔽
    g.restore();
  },
  // 世界层（坦克之下）：据点、预警、履带印
  under(ctx) {
    const t = G.t;
    // 履带印
    if (this.tracks.length) { ctx.fillStyle = 'rgba(20,14,8,1)'; for (const k of this.tracks) { ctx.globalAlpha = 0.22 * (1 - k.a / 6); if (k.d & 1) { ctx.fillRect(k.x - 3, k.y - 11, 6, 3); ctx.fillRect(k.x - 3, k.y + 8, 6, 3); } else { ctx.fillRect(k.x - 11, k.y - 3, 3, 6); ctx.fillRect(k.x + 8, k.y - 3, 3, 6); } } ctx.globalAlpha = 1; }
    // 三据点
    if (G.caps) for (const c of G.caps) {
      const own = c.own >= 1, pulse = 0.5 + Math.sin(t * 4) * 0.2; const col = c.cont ? '255,90,90' : own ? '60,200,255' : '255,220,120';
      ctx.fillStyle = `rgba(${col},${0.10 + 0.08 * pulse})`; ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.fillStyle = 'rgba(60,200,255,0.28)'; ctx.fillRect(c.x, c.y + c.h * (1 - c.own), c.w, c.h * c.own);
      ctx.strokeStyle = `rgb(${col})`; ctx.lineWidth = 2; ctx.setLineDash([10, 6]); ctx.lineDashOffset = -t * 30; ctx.strokeRect(c.x + 2, c.y + 2, c.w - 4, c.h - 4); ctx.setLineDash([]);
      ctx.font = '900 26px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(c.name, c.x + c.w / 2, c.y + c.h / 2); ctx.fillStyle = `rgba(${col},0.85)`; ctx.fillText(c.name, c.x + c.w / 2, c.y + c.h / 2);
    }
    // 护送检查点
    if (G.truck && G.v4 && G.v4.cps) { const rx = ((N - 1) >> 1) * T + 24; for (const f of G.v4.cps) { const y = W - f * W; ctx.strokeStyle = 'rgba(255,120,60,.55)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(rx - 60, y); ctx.lineTo(rx + 60, y); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#ff8a5a'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('伏击点', rx, y - 6); } }
    // BOSS 预警：线 / 圆 / 扇形，随剩余时间收紧并加亮
    if (G.v4 && G.v4.tele) for (const o of G.v4.tele) {
      const f = 1 - Math.max(0, o.t) / (o.max || 1); const blink = Math.sin(t * (12 + f * 30)) > 0 ? 1 : 0.65; const a = (0.25 + f * 0.55) * blink;
      ctx.save();
      if (o.kind === 'line') {
        const dx = o.x2 - o.x, dy = o.y2 - o.y, L = Math.hypot(dx, dy) || 1; ctx.translate(o.x, o.y); ctx.rotate(Math.atan2(dy, dx));
        ctx.fillStyle = `rgba(255,60,40,${a * 0.28})`; ctx.fillRect(0, -o.w / 2, L, o.w);
        ctx.fillStyle = `rgba(255,90,40,${a * 0.5})`; ctx.fillRect(0, -o.w / 2, L * f, o.w);
        ctx.strokeStyle = `rgba(255,120,80,${a})`; ctx.lineWidth = 2; ctx.strokeRect(0, -o.w / 2, L, o.w);
        ctx.fillStyle = `rgba(255,220,180,${a})`; for (let s = 20 - (t * 120) % 40; s < L; s += 40) { ctx.beginPath(); ctx.moveTo(s, -6); ctx.lineTo(s + 10, 0); ctx.lineTo(s, 6); ctx.fill(); }
      } else if (o.kind === 'circle') {
        ctx.fillStyle = `rgba(255,60,40,${a * 0.22})`; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 7); ctx.fill();
        ctx.fillStyle = `rgba(255,80,40,${a * 0.35})`; ctx.beginPath(); ctx.arc(o.x, o.y, o.r * f, 0, 7); ctx.fill();
        ctx.strokeStyle = `rgba(255,120,80,${a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 7); ctx.stroke();
      } else if (o.kind === 'sector') {
        const r = Math.min(o.r, W); ctx.fillStyle = `rgba(255,40,90,${a * 0.2})`; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.arc(o.x, o.y, r, Math.min(o.a0, o.a1), Math.max(o.a0, o.a1)); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = `rgba(255,90,130,${a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + Math.cos(o.a0) * r, o.y + Math.sin(o.a0) * r); ctx.stroke();
        ctx.setLineDash([8, 8]); ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + Math.cos(o.a1) * r, o.y + Math.sin(o.a1) * r); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.restore();
    }
  },
  // 坦克附加：履带印、低血量冒烟着火、后坐力衰减
  tankFx(tk) {
    if (tk.kind !== 'player' && tk.recoil > 0) tk.recoil = Math.max(0, tk.recoil - 0.08);
    if (tk.moving && (tk.kind === 'player' || tk.kind === 'enemy' || tk.kind === 'truck')) { tk._tk = (tk._tk || 0) + 1; if (tk._tk % 6 === 0) { this.tracks.push({ x: tk.x, y: tk.y, d: tk.dir, a: 0 }); if (this.tracks.length > 260) this.tracks.shift(); } }
    if ((tk.kind === 'player' || tk.kind === 'enemy' || tk.kind === 'boss' && !tk.carKind && tk.bossMain !== false) && tk.maxHp > 0 && tk.alpha > 0.5) {
      const f = tk.hp / tk.maxHp;
      if (f < 0.5 && Math.random() < (0.5 - f) * 0.9) addPart({ type: 'smoke', x: tk.x + rnd(-8, 8), y: tk.y + rnd(-8, 8), vx: rnd(-8, 8), vy: rnd(-40, -20), life: 0.9, size: 6 + (0.5 - f) * 12, color: f < 0.25 ? 'rgba(30,30,30,' : 'rgba(90,90,90,' });
      if (f < 0.25 && Math.random() < 0.3) addPart({ type: 'flame', x: tk.x + rnd(-10, 10), y: tk.y + rnd(-10, 6), vx: rnd(-10, 10), vy: rnd(-50, -25), life: 0.35, size: 5 });
    }
  },
  tick(dt) { for (const k of this.tracks) k.a += dt; if (this.tracks.length && this.tracks[0].a > 6) this.tracks = this.tracks.filter(k => k.a < 6); },
  // 子弹：按武器类型区分形状
  bullet(ctx, b) {
    const tr = b.trail; ctx.lineCap = 'round'; const col = b.color; const ang = Math.atan2(b.vy, b.vx);
    for (let i = 2; i < tr.length; i += 2) { const a = i / tr.length; ctx.strokeStyle = hexA(col, a * 0.5); ctx.lineWidth = b.r * 1.6 * a; ctx.beginPath(); ctx.moveTo(tr[i - 2], tr[i - 1]); ctx.lineTo(tr[i], tr[i + 1] !== undefined ? tr[i + 1] : b.y); ctx.stroke(); }
    if (b.team === 'e') { // 敌弹：红色菱形 + 暗芯，最易辨识
      ctx.fillStyle = hexA(col, 0.28); ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 2.4, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang); const r = b.r * 1.5; ctx.fillStyle = hexA(col, 0.95); ctx.beginPath(); ctx.moveTo(r * 1.4, 0); ctx.lineTo(0, r * 0.8); ctx.lineTo(-r, 0); ctx.lineTo(0, -r * 0.8); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(r * 0.2, 0, b.r * 0.45, 0, 7); ctx.fill(); ctx.restore(); return;
    }
    const wk = b.wk || 'standard';
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(ang);
    if (wk === 'shotgun') { ctx.fillStyle = hexA('#ffb040', 0.35); ctx.beginPath(); ctx.arc(0, 0, b.r * 2, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.5, b.r * 0.8, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.r * 0.4, 0, b.r * 0.4, 0, 7); ctx.fill(); }
    else if (wk === 'flame') { const s = b.r * (1.6 + Math.random() * 0.6); const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 1.6); rg.addColorStop(0, 'rgba(255,250,200,.95)'); rg.addColorStop(0.4, 'rgba(255,150,40,.7)'); rg.addColorStop(1, 'rgba(255,40,0,0)'); ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, s * 1.6, 0, 7); ctx.fill(); }
    else if (wk === 'tesla') { ctx.strokeStyle = 'rgba(200,170,255,.9)'; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = Math.random() * 7, r = b.r * 2.2; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.stroke(); ctx.fillStyle = '#efe6ff'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); }
    else { // 标准/穿甲：拉长弹头
      const big = b.big || b.r > 6; ctx.fillStyle = hexA(col, 0.3); ctx.beginPath(); ctx.arc(0, 0, b.r * 2.6, 0, 7); ctx.fill();
      ctx.fillStyle = hexA(col, 0.95); ctx.beginPath(); ctx.ellipse(0, 0, b.r * (big ? 1.5 : 2), b.r * 1.05, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(b.r * 0.4, 0, b.r * 0.9, b.r * 0.5, 0, 0, 7); ctx.fill();
      if (b.pierceTanks || (G.S && G.S.evoPierce)) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(b.r * 2.4, 0); ctx.lineTo(-b.r * 3, 0); ctx.stroke(); }
    }
    ctx.restore();
  },
  // 动态光照：暗场 + 光源挖空（低分辨率画布，开销很小）
  lighting(ctx, cam, VW) {
    if (!this.lightOn()) return;
    const z = G.cfg.boss ? 3 : Math.min(G.zone, 2); let dark = [0.26, 0.32, 0.44, 0.38][z];
    if (G.v4 && G.v4.ev && G.v4.ev.id === 'sand') dark += 0.12;
    if (G.v4 && G.v4.ev && G.v4.ev.id === 'bombing') dark += 0.1;
    const S = 4, w = Math.ceil(VW / S);
    if (!this.light || this.light.width !== w) { this.light = document.createElement('canvas'); this.light.width = this.light.height = w; this.lctx = this.light.getContext('2d'); }
    if (!this.blob) this.blob = this.mkBlob();
    const g = this.lctx; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, w); g.fillStyle = `rgba(4,6,14,${dark})`; g.fillRect(0, 0, w, w);
    g.globalCompositeOperation = 'destination-out';
    const B = this.blob; const L = (x, y, r, a) => { const lx = (x - cam.x) / S, ly = (y - cam.y) / S, lr = r / S; if (lx < -lr || ly < -lr || lx > w + lr || ly > w + lr) return; g.globalAlpha = a; g.drawImage(B, lx - lr, ly - lr, lr * 2, lr * 2); };
    const p = G.p; if (p && !p.dead) { L(p.x, p.y, 190, 0.9); L(p.x + DX[p.dir] * 90, p.y + DY[p.dir] * 90, 120, 0.6); }
    for (const b of G.bullets) L(b.x, b.y, b.team === 'e' ? 34 : 40, 0.6);
    for (const m of G.missiles) L(m.x, m.y, 50, 0.7);
    for (const pt of G.parts) if (pt.type === 'fireball' || pt.type === 'muzzle' || pt.type === 'glow') L(pt.x, pt.y, (pt.size || 20) * 2.5, Math.min(1, pt.life / (pt.max || 1)) * 0.9);
    for (const e of G.tanks) if (!e.dead && (e.kind === 'boss' && e.bossMain !== false && !e.carKind || e.elite)) L(e.x, e.y, 90, 0.4);
    const cells = G.cells, i0 = Math.max(0, Math.floor(cam.x / C)), j0 = Math.max(0, Math.floor(cam.y / C)), i1 = Math.min(NC - 1, Math.ceil((cam.x + VW) / C)), j1 = Math.min(NC - 1, Math.ceil((cam.y + VW) / C));
    for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) { const k = j * NC + i; if (G.fire[k] > 0) L(i * C + 12, j * C + 12, 60, 0.55); else if (cells[k] === LV && ((i + j) & 1) === 0) L(i * C + 12, j * C + 12, 52, 0.45); }
    for (const tp of G.tps) L(tp.x, tp.y, 70, 0.5);
    for (const bm of G.beams) for (const s of bm.segs) { const n = Math.max(1, Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / 60)); for (let q = 0; q <= n; q++) L(lerp(s[0], s[2], q / n), lerp(s[1], s[3], q / n), 60, 0.35); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.drawImage(this.light, cam.x, cam.y, w * S, w * S); ctx.restore();
  },
  // 屏幕空间：天气覆盖层
  screen(ctx, W, t) {
    const ev = G.v4 && G.v4.ev; if (!ev) return; const f = Math.min(1, ev.t / 1, (ev.dur - ev.t) / 1);
    if (ev.id === 'sand') { ctx.fillStyle = `rgba(170,120,60,${0.28 * f})`; ctx.fillRect(0, 0, W, W); ctx.strokeStyle = `rgba(230,190,130,${0.35 * f})`; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < 40; i++) { const h = (i * 9301 + 49297) % 233280 / 233280, y = (i * 37 % 100) / 100 * W; const x = ((h * W + t * 420) % (W + 80)) - 40; ctx.moveTo(x, y); ctx.lineTo(x + 30, y + 3); } ctx.stroke(); }
    else if (ev.id === 'blizzard') { ctx.fillStyle = `rgba(220,240,255,${0.18 * f})`; ctx.fillRect(0, 0, W, W); ctx.fillStyle = `rgba(255,255,255,${0.7 * f})`; for (let i = 0; i < 70; i++) { const h = (i * 4447 + 7919) % 1000 / 1000; const x = ((h * W + t * 260) % (W + 20)) - 10, y = ((i * 53 % 100) / 100 * W + t * 120 + i * 7) % W; ctx.fillRect(x, y, 2.2, 2.2); } }
    else if (ev.id === 'meteor' || ev.id === 'bombing') { ctx.fillStyle = `rgba(255,60,20,${(0.06 + Math.sin(t * 5) * 0.03) * f})`; ctx.fillRect(0, 0, W, W); }
    else if (ev.id === 'surge') { ctx.strokeStyle = `rgba(150,120,255,${0.25 * f})`; ctx.lineWidth = 6; ctx.strokeRect(3, 3, W - 6, W - 6); }
  },
};
