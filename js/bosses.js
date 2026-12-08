'use strict';
// ===== BOSS =====
function aimBullet(x, y, tx, ty, sp, dmg, col, r) { const a = Math.atan2(ty - y, tx - x); return spawnBullet({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, team: 'e', dmg, color: col || '#ff4fa0', r: r || 5, life: 4 }); }
// v4：预警攻击（先显示预警，再结算）
function tele(o) { o.max = o.t; if (!G.v4) { G.warns.push({ type: 'circle', x: o.x, y: o.y, r: o.r || 40, life: o.t, max: o.t }); setTimeout(() => G && !G.over && o.fire && o.fire(), o.t * 1000); return; } G.v4.tele.push(o); if (o.kind === 'circle') { o.warn = { type: 'circle', x: o.x, y: o.y, r: o.r, life: o.t, max: o.t, tele: true }; G.warns.push(o.warn); } SFX.play('warn'); }
function bossPush(src, r) { const p = G.p; if (p.dead) return; const dx = p.x - src.x, dy = p.y - src.y, d = Math.hypot(dx, dy) || 1; if (d >= r) return; const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); moveTank(p, dir, Math.min(14, r - d)); }
function rayEnd(x, y, a, stopBrick) { const dx = Math.cos(a) * 8, dy = Math.sin(a) * 8; for (let s = 0; s < 400; s++) { x += dx; y += dy; if (x < 0 || y < 0 || x >= W || y >= W) break; const i = cellIdx(x, y); if (G.cells[i] === ST || (stopBrick && G.cells[i] === BR)) break; } return [x, y]; }
function ringBullets(x, y, n, sp, dmg, off, col) { for (let k = 0; k < n; k++) { const a = off + k / n * Math.PI * 2; spawnBullet({ x: x + Math.cos(a) * 20, y: y + Math.sin(a) * 20, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, team: 'e', dmg, color: col || '#ff4fa0', r: 5, life: 4 }); } }
const Bosses = {
  setup(kind) {
    const hpMul = (1 + G.zone * BAL.boss.hpPerZone) * Run.rankMods().bossHp; const def = BOSSES[kind];
    G.boss = { kind, phase: 1, t: 0 }; G.objective = '击败 ' + def.name;
    const cb = Save.data.codex.bosses; cb[kind] = cb[kind] || { seen: 0, kills: 0 }; cb[kind].seen++;
    this['setup_' + kind](def.hp * hpMul);
  },
  bar() {
    const b = G.boss; if (!b) return null; const parts = G.tanks.filter(t => t.kind === 'boss' && t.bossMain !== false);
    let hp = 0; for (const t of parts) if (!t.dead) hp += Math.max(0, t.hp);
    return { name: BOSSES[b.kind].name, hp, max: b.maxTotal, phase: b.phase };
  },
  update(dt) { const b = G.boss; if (!b || G.over) return; b.t += dt; this['upd_' + b.kind](dt, b); const bar = this.bar(); if (bar && bar.hp <= 0 && !b.dead) this.defeat(); },
  defeat() {
    const b = G.boss; b.dead = true; Save.data.bossKills[b.kind] = (Save.data.bossKills[b.kind] || 0) + 1; Save.data.codex.bosses[b.kind].kills++;
    for (const t of G.tanks) if (t.kind === 'boss') { t.dead = true; for (let k = 0; k < 3; k++) setTimeout(() => G && explode(t.x + rnd(-30, 30), t.y + rnd(-30, 30), 60, 0, 'e', { noTerrain: true }), k * 150); }
    shake(18); G.flashScreen = 0.5; Run.r.gold += Math.round(60 * Run.goldMul()); endBattle(true);
  },
  phaseBanner(b, n, text) { if (b.phase >= n) return; b.phase = n; G.banner = { text: '第 ' + n + ' 阶段 · ' + text, t: 2 }; shake(10); SFX.play('boom'); },
  part(o) { const t = mkTank(Object.assign({ team: 'e', kind: 'boss', solid: true }, o)); if (o.draw === drawTurretPart) t.onDeath = () => { explode(t.x, t.y, 44, 0, 'e', { noTerrain: true }); popText(t.x, t.y - 26, '炮台摧毁', '#ffd34d', true); }; G.tanks.push(t); return t; },

  // ---- 鼹鼠 ----
  setup_mole(hp) {
    const m = this.part({ x: W / 2, y: 168, w: 80, hp, maxHp: hp, sprite: 'boss_mole', drawSize: 130, state: 'up', st: 2.0, solid: false });
    G.boss.maxTotal = hp; G.boss.m = m; m.dir = 2;
  },
  upd_mole(dt, b) {
    const m = b.m, p = G.p; const pct = m.hp / m.maxHp;
    if (pct < 0.6) this.phaseBanner(b, 2, '地底狂潮'); if (pct < 0.3) this.phaseBanner(b, 3, '崩塌');
    m.st -= dt;
    if (m.state === 'up') {
      m.hittable = true; m.alpha = 1;
      m.fireT = (m.fireT || 0.6) - dt;
      const MB = BAL.boss.mole; if (m.fireT <= 0) { m.fireT = b.phase >= 2 ? MB.fireIntP2 : MB.fireInt; for (const o of [-0.25, 0, 0.25]) { const a = Math.atan2(p.y - m.y, p.x - m.x) + o; spawnBullet({ x: m.x, y: m.y, vx: Math.cos(a) * MB.bulletSpeed, vy: Math.sin(a) * MB.bulletSpeed, team: 'e', dmg: MB.bulletDmg, color: '#ffae42', r: 5, life: 3 }); } }
      if (b.phase >= 2) { const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy) || 1; m.x += dx / d * 40 * dt; m.y += dy / d * 40 * dt; m.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); }
      m.upT = (m.upT || 0) + dt; if (dist(m.x, m.y, p.x, p.y) < 52) { if (m.upT > 0.7) hurt(p, BAL.boss.mole.contact, {}); bossPush(m, 60); }
      if (b.phase >= 2) { m.spT = (m.spT == null ? 1.2 : m.spT) - dt; if (m.spT <= 0) { m.spT = b.phase >= 3 ? 2.6 : 3.4; const a = Math.atan2(p.y - m.y, p.x - m.x), L = T * 9; const x1 = m.x, y1 = m.y, x2 = m.x + Math.cos(a) * L, y2 = m.y + Math.sin(a) * L;
        tele({ kind: 'line', x: x1, y: y1, x2, y2, w: 34, t: 0.9, fire: () => { for (let s2 = 30; s2 <= L; s2 += 22) { const x = x1 + Math.cos(a) * s2, y = y1 + Math.sin(a) * s2; addPart({ type: 'debris', x, y, vx: rnd(-60, 60), vy: rnd(-120, -40), life: 0.6, size: rnd(4, 8), color: '#8a6a4a', rot: 0, vr: 6 }); if (Math.random() < 0.5) addPart({ type: 'smoke', x, y, vx: 0, vy: -20, life: 0.6, size: 10, color: 'rgba(140,110,80,' }); const i = cellIdx(x, y); if (i >= 0 && G.cells[i] === BR) destroyCell(i, 'e', true); } if (distToSeg(G.p.x, G.p.y, [x1, y1, x2, y2]) < 36) hurt(G.p, BAL.boss.mole.spike, {}); shake(8); SFX.play('boom'); } }); } }
      if (m.st <= 0) { m.state = 'burrow'; m.st = 0.6; }
    } else if (m.state === 'burrow') {
      m.hittable = false; m.alpha = m.st / 0.6; if (Math.random() < 0.6) addPart({ type: 'debris', x: m.x + rnd(-40, 40), y: m.y + rnd(-40, 40), vx: rnd(-90, 90), vy: rnd(-90, 90), life: 0.6, size: rnd(3, 6), color: '#7a5a3a', rot: 0, vr: 5 });
      if (m.st <= 0) { m.state = 'under'; m.st = b.phase >= 2 ? 1.4 : 2.2; m.tx = clamp(p.x + rnd(-60, 60), 60, W - 60); m.ty = clamp(p.y + rnd(-60, 60), 60, W - 60); shake(5); }
    } else if (m.state === 'under') {
      m.hittable = false; m.alpha = 0;
      const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy);
      if (d > 4) { const sp = Math.min(d, 220 * dt); m.x += dx / d * sp; m.y += dy / d * sp; }
      if (Math.random() < 0.8) addPart({ type: 'debris', x: m.x + rnd(-14, 14), y: m.y + rnd(-14, 14), vx: rnd(-40, 40), vy: rnd(-40, 40), life: 0.7, size: rnd(2, 5), color: '#6b4a2a', rot: 0, vr: 3 });
      // 地下掘进：沿途掘穿砖墙
      if (Math.random() < dt * 3) { const i = cellIdx(m.x + rnd(-30, 30), m.y + rnd(-30, 30)); if (i >= 0 && G.cells[i] === BR) destroyCell(i, 'e', true); }
      if (m.st <= BAL.boss.mole.warn && !m.warned) { m.warned = true; m.tx = m.x; m.ty = m.y; G.warns.push({ type: 'circle', x: m.x, y: m.y, r: BAL.boss.mole.boomR, life: BAL.boss.mole.warn, max: BAL.boss.mole.warn }); SFX.play('warn'); }
      if (m.st <= 0) {
        m.warned = false; m.state = 'up'; m.upT = 0; m.st = b.phase >= 3 ? 2.6 : 3.4;
        explode(m.x, m.y, BAL.boss.mole.boomR, BAL.boss.mole.boom, 'e', { steel: true }); shake(12);
        ringBullets(m.x, m.y, BAL.boss.mole.ring[b.phase - 1], BAL.boss.mole.ringSpeed, BAL.boss.mole.ringDmg, Math.random(), '#ffae42');
        if (b.phase >= 3) for (let k = 0; k < 2; k++) { const e = spawnEnemy(k ? 'fast' : 'bomber', clamp(m.x + (k ? 60 : -60), 30, W - 30), m.y, false); e.spawnT = 0.5; }
        // 挖出更多坑洞
        for (let k = 0; k < 3 + b.phase * 2; k++) { const i = cellIdx(rnd(20, W - 20), rnd(20, W - 20)); if (i >= 0 && G.cells[i] === BR) { destroyCell(i, 'e', true); const cx = i % NC, cy = (i / NC) | 0; for (const j of [i + 1, i + NC, i + NC + 1]) if (cx < NC - 1 && cy < NC - 1) destroyCell(j, 'e', true); const [x, y] = cellCenter(i); G.decals.push({ x: x + 12, y: y + 12, r: 22, a: 0.5 }); } }
      }
    }
  },

  // ---- 铁轨女皇 ----
  trackPos(s) {
    const L = W - 48, P = 4 * L; s = ((s % P) + P) % P; const a = 24, b2 = W - 24;
    if (s < L) return [a + s, a, 1]; s -= L; if (s < L) return [b2, a + s, 2]; s -= L; if (s < L) return [b2 - s, b2, 3]; s -= L; return [a, b2 - s, 0];
  },
  setup_train(hp) {
    const b = G.boss; b.s = 300; b.speed = 70; b.dirSign = 1; b.cars = [];
    const kinds = ['cannon', 'gatling', 'missile', 'mine'];
    const loco = this.part({ w: 44, hp: hp * 0.45, maxHp: hp * 0.45, sprite: 'boss_train', drawSize: 70, invuln: true, solid: false, carKind: 'loco' });
    b.loco = loco; b.cars.push(loco);
    kinds.forEach(k => b.cars.push(this.part({ w: 42, hp: hp * 0.14, maxHp: hp * 0.14, solid: false, carKind: k, cd: rnd(1, 2.5), draw: drawCar })));
    b.maxTotal = b.cars.reduce((a, c) => a + c.maxHp, 0);
  },
  upd_train(dt, b) {
    const p = G.p; const alive = b.cars.filter(c => !c.dead && c !== b.loco);
    if (!alive.length) { b.loco.invuln = false; this.phaseBanner(b, 2, '车头暴走'); }
    if (b.loco.hp < b.loco.maxHp * 0.5 && b.phase >= 2) this.phaseBanner(b, 3, '脱轨冲锋');
    const sp = b.phase === 1 ? 75 : b.phase === 2 ? 125 : 150;
    if (b.phase >= 3) { b.revT = (b.revT || 6) - dt; if (b.revT <= 0) { b.revT = 6; b.dirSign *= -1; G.banner = { text: '列车反向！', t: 1.2 }; } }
    b.s += sp * dt * b.dirSign;
    b.artT = (b.artT == null ? 4 : b.artT) - dt;
    if (b.artT <= 0 && !b.loco.dead) { b.artT = b.phase >= 3 ? BAL.boss.trainArtCd * 0.7 : BAL.boss.trainArtCd; const n = b.phase >= 2 ? 4 : 3; for (let k = 0; k < n; k++) { const x = clamp(p.x + (k ? rnd(-80, 80) : 0), 30, W - 30), y = clamp(p.y + (k ? rnd(-80, 80) : 0), 30, W - 30); G.lobs.push({ x0: b.loco.x, y0: b.loco.y, x1: x, y1: y, t: 0, dur: 1.4, dmg: BAL.boss.trainArt, team: 'e', r: 44, noBreak: true }); G.warns.push({ type: 'circle', x, y, r: 44, life: 1.4, max: 1.4 }); } SFX.play('warn'); }
    let idx = 0;
    for (const c of b.cars) {
      const [x, y, d] = this.trackPos(b.s - idx * 54 * b.dirSign); idx++;
      if (c.dead) continue;
      c.x = x; c.y = y; c.dir = b.dirSign > 0 ? d : (d + 2) % 4; c.moving = true;
      if (dist(c.x, c.y, p.x, p.y) < 40) { hurt(p, BAL.boss.trainContact, {}); bossPush(c, 44); }
      const inX = c.x < 100 ? 1 : c.x > W - 100 ? -1 : 0, inY = c.y < 100 ? 1 : c.y > W - 100 ? -1 : 0;
      c.cd -= dt;
      if (c.cd > 0) continue;
      switch (c.carKind) {
        case 'cannon': aimBullet(c.x, c.y, p.x, p.y, 280, 14, '#ff6a3a', 6); c.cd = 1.3; break;
        case 'gatling': for (let k = -1; k <= 1; k++) { const a = Math.atan2(inY || (p.y - c.y), inX || (p.x - c.x)) + k * 0.22; spawnBullet({ x: c.x, y: c.y, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, team: 'e', dmg: 9, color: '#ffd04a', r: 4, life: 3 }); } c.cd = 0.9; break;
        case 'missile': G.missiles.push({ x: c.x, y: c.y, vx: inX * 120 || rnd(-60, 60), vy: inY * 120 || rnd(-60, 60), t: 0, dmg: BAL.boss.missile, team: 'e', trail: [] }); c.cd = 3.2; break;
        case 'mine': G.lobs.push({ x0: c.x, y0: c.y, x1: rnd(80, W - 80), y1: rnd(80, W - 80), t: 0, dur: 0.8, dmg: 0, team: 'e', mine: true, S: {} }); c.cd = 2.4; break;
        case 'loco': if (b.phase >= 2) { ringBullets(c.x, c.y, 10, 190, 11, b.t, '#ff4fa0'); c.cd = b.phase >= 3 ? 1.4 : 2.0; if (b.phase >= 3 && Math.random() < 0.4) { const e = spawnEnemy('bomber', clamp(c.x + inX * 60, 60, W - 60), clamp(c.y + inY * 60, 60, W - 60), false); e.spawnT = 0.6; } } else c.cd = 1; break;
      }
    }
  },

  // ---- 蜂巢 ----
  setup_hive(hp) {
    const b = G.boss; const core = this.part({ x: W / 2, y: 80, w: 110, hp: hp * 0.6, maxHp: hp * 0.6, sprite: 'boss_hive', drawSize: 160, invuln: true, dir: 0, noRotate: true });
    b.core = core; b.turrets = [];
    for (const [dx, dy] of [[-72, -40], [72, -40], [-72, 62], [72, 62]]) b.turrets.push(this.part({ x: W / 2 + dx, y: 80 + dy, w: 34, hp: hp * 0.1, maxHp: hp * 0.1, cd: rnd(0.5, 1.5), draw: drawTurretPart, solid: true }));
    b.maxTotal = core.maxHp + b.turrets.reduce((a, t) => a + t.maxHp, 0); b.spawnT = 3; b.spin = 0;
    const c0 = NC / 2; for (let cy = 0; cy < 7; cy++) for (let cx = c0 - 4; cx < c0 + 4; cx++) G.cells[cy * NC + cx] = E_;
  },
  upd_hive(dt, b) {
    const p = G.p, core = b.core; const tAlive = b.turrets.filter(t => !t.dead);
    if (!tAlive.length) { core.invuln = false; this.phaseBanner(b, 2, '核心暴露'); }
    if (core.hp < core.maxHp * 0.4 && b.phase >= 2) this.phaseBanner(b, 3, '自愈装甲');
    for (const t of tAlive) { t.cd -= dt; t.aim = Math.atan2(p.y - t.y, p.x - t.x); if (t.cd <= 0) { t.cd = 1.5; aimBullet(t.x, t.y, p.x, p.y, 260, 11, '#ff4f4f'); } }
    b.spawnT -= dt;
    const minions = G.tanks.filter(t => t.kind === 'enemy' && !t.dead).length;
    if (b.spawnT <= 0 && minions < 5) { b.spawnT = b.phase >= 2 ? 3.2 : 4.5; const e = spawnEnemy(G.rng.pick(['normal', 'fast', 'bomber', 'rapid', 'flamer', 'tesla']), W / 2, 170, false); e.spawnT = 0.5; addPart({ type: 'ring', x: W / 2, y: 170, life: 0.4, size: 30, color: '255,80,80' }); }
    if (b.phase >= 2) { b.spin += dt * 1.8; b.st = (b.st || 0) - dt; if (b.st <= 0) { b.st = b.phase >= 3 ? 0.11 : 0.16; for (let k = 0; k < (b.phase >= 3 ? 4 : 3); k++) { const a = b.spin + k * Math.PI * 2 / (b.phase >= 3 ? 4 : 3); spawnBullet({ x: core.x + Math.cos(a) * 40, y: core.y + Math.sin(a) * 40, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, team: 'e', dmg: 9, color: '#ff4fa0', r: 4.5, life: 4 }); } } }
    if (b.phase >= 3) { b.wallT = (b.wallT || 2) - dt; if (b.wallT <= 0) { b.wallT = 8; for (let cx = NC / 2 - 5; cx <= NC / 2 + 4; cx++) for (const cy of [7]) { const i = cy * NC + cx; if (G.cells[i] === E_ && !G.tanks.some(t => !t.dead && rectHit(t.x - t.w / 2, t.y - t.w / 2, t.w, t.w, cx * C, cy * C, C, C))) { G.cells[i] = ST; addPart({ type: 'ring', x: cx * C + 12, y: cy * C + 12, life: 0.3, size: 14, color: '200,220,255' }); } } G.dirty = true; G.banner = { text: '蜂巢重建钢墙！', t: 1.2 }; } }
    if (Math.random() < dt * 3) addPart({ type: 'glow', x: core.x, y: core.y, life: 0.3, size: 30, color: '255,60,60' });
    if (b.phase >= 2) {
      if (b.lz) { b.lz.t += dt; const f = Math.min(1, b.lz.t / b.lz.dur); const a = b.lz.a0 + (b.lz.a1 - b.lz.a0) * f; const [ex, ey] = rayEnd(core.x, core.y, a); G.beams.push({ segs: [[core.x, core.y, ex, ey]], life: 0.05, max: 0.05, w: 12, color: '255,60,90' }); if (distToSeg(p.x, p.y, [core.x, core.y, ex, ey]) < 22) hurt(p, BAL.boss.hiveLaser, {}); if (Math.random() < 0.5) addPart({ type: 'spark', x: ex, y: ey, vx: rnd(-90, 90), vy: rnd(-90, 90), life: 0.25, color: '#ff8aa0' }); if (f >= 1) b.lz = null; }
      else { b.lzT = (b.lzT == null ? 2.5 : b.lzT) - dt; if (b.lzT <= 0) { b.lzT = b.phase >= 3 ? 7 : 10; const sg = Math.random() < 0.5 ? 1 : -1; const a0 = Math.atan2(p.y - core.y, p.x - core.x) - 0.9 * sg, a1 = a0 + 1.8 * sg; tele({ kind: 'sector', x: core.x, y: core.y, a0, a1, r: W, t: 1.3, fire: () => { b.lz = { a0, a1, t: 0, dur: 2.2 }; } }); } }
    }
  },

  // ---- 幽灵 ----
  setup_ghost(hp) {
    const S = G.S; const n = Run.r.modules.length; hp = hp + n * BAL.boss.ghostPerModule;
    const g = this.part({ x: W / 2, y: 72, w: 38, hp, maxHp: hp, sprite: 'ghost_' + Run.r.chassis, kind: 'boss', dir: 2, speed: CHASSIS[Run.r.chassis].speed * (1 + S.speed) * 0.9, weapon: Run.r.main, amphib: Run.r.chassis === 'amphib', isGhost: true });
    g.kindG = 'ghost'; G.boss.g = g; G.boss.maxTotal = hp; g.cd = 1; g.dashCd = 2;
    if (!IMG[g.sprite]) { IMG[g.sprite] = tinted(IMG[CHASSIS[Run.r.chassis].sprite], '#8a6dff', 0.55); WHITE[g.sprite] = makeWhite(IMG[g.sprite]); }
    // 幽灵复制你的僚机（最多 3 架）
    if (!IMG.gwing) { IMG.gwing = tinted(IMG.tank_light, '#8a6dff', 0.6); WHITE.gwing = makeWhite(IMG.gwing); }
    const nw = Math.min(3, S.wingmen || 0); g.wings = [];
    for (let i = 0; i < nw; i++) { const w = this.part({ x: g.x + (i - 1) * 40, y: g.y - 30, w: 24, drawSize: 30, hp: 30 + G.zone * 10, maxHp: 30 + G.zone * 10, sprite: 'gwing', bossMain: false, solid: false, alpha: 0.8, cd: 1 + i * 0.3, idx: i }); w.upd = dtt => ghostWingAI(w, g, dtt); g.wings.push(w); }
    if (nw) G.banner = { text: '幽灵复制了你的 ' + nw + ' 架僚机！', t: 2 };
  },
  upd_ghost(dt, b) {
    const g = b.g, p = G.p, S = G.S; if (g.dead) return;
    if (g.hp < g.maxHp * 0.5) { if (b.phase < 2) { this.phaseBanner(b, 2, '镜像分身'); for (const dx of [-90, 90]) { const c = this.part({ x: clamp(g.x + dx, 30, W - 30), y: g.y, w: 34, hp: 40, maxHp: 40, sprite: g.sprite, alpha: 0.6, bossMain: false, speed: g.speed * 0.8, weapon: 'standard', clone: true }); c.cd = 1; c.upd = dtt => ghostAI(c, dtt, Object.assign({}, S, { bounce: 0, chain: 0 }), true); } } }
    ghostAI(g, dt, S, false);
    if (g.shT > 0) { g.shT -= dt; g.invuln = g.shT > 0; }
    if (g.cloakT > 0) { g.cloakT -= dt; g.alpha = g.cloakT > 0 ? 0.18 : 1; }
    g.subT = (g.subT == null ? 4 : g.subT) - dt; if (g.subT <= 0 && !p.hidden && !G.over) { g.subT = BAL.boss.ghostSubCd; ghostSub(g, b); }
  },

  // ---- 鹰巢 ----
  setup_eagle(hp) {
    const b = G.boss; const e = this.part({ x: W / 2, y: 72, w: 56, hp, maxHp: hp, sprite: 'base_eagle', drawSize: 80, noRotate: true, dir: 0 });
    b.e = e; b.maxTotal = hp; b.gapSide = 0; b.gapT = 0; b.turrets = [];
    for (const x of [W / 2 - 192, W / 2 + 192]) b.turrets.push(this.part({ x, y: 96, w: 34, hp: 90, maxHp: 90, cd: rnd(0.5, 1.5), draw: drawTurretPart, bossMain: false }));
    this.eagleWalls(b, true);
  },
  eagleWalls(b, init) {
    // 鹰巢四周钢墙：cells x 9..16, y 0..5 边框，留一个缺口
    const c0 = NC / 2, xa = c0 - 4, xb = c0 + 3;
    const gaps = { 0: [[xa, 2], [xa, 3]], 1: [[xb, 2], [xb, 3]], 2: [[c0 - 1, 5], [c0, 5]] };
    for (let cy = 0; cy <= 5; cy++) for (let cx = xa; cx <= xb; cx++) {
      const border = cx === xa || cx === xb || cy === 5; if (!border) { G.cells[cy * NC + cx] = E_; continue; }
      const i = cy * NC + cx; const isGap = gaps[b.gapSide].some(([gx, gy]) => gx === cx && gy === cy);
      if (isGap) { if (G.cells[i] === ST) { G.cells[i] = E_; addPart({ type: 'ring', x: cx * C + 12, y: cy * C + 12, life: 0.3, size: 14, color: '255,240,150' }); } }
      else if (G.cells[i] !== ST && !G.tanks.some(t => !t.dead && t.kind !== 'boss' && rectHit(t.x - t.w / 2, t.y - t.w / 2, t.w, t.w, cx * C, cy * C, C, C))) { G.cells[i] = ST; if (!init) addPart({ type: 'ring', x: cx * C + 12, y: cy * C + 12, life: 0.3, size: 14, color: '200,220,255' }); }
    }
    G.dirty = true;
  },
  upd_eagle(dt, b) {
    const e = b.e, p = G.p; const pct = e.hp / e.maxHp;
    if (b.phase === 1) {
      b.gapT -= dt; if (b.gapT <= 0) { b.gapT = 6.5; b.gapSide = (b.gapSide + 1 + Math.floor(Math.random() * 2)) % 3; this.eagleWalls(b); G.banner = { text: '钢墙自动修复，缺口转移', t: 1.0 }; }
      b.rt = (b.rt || 2) - dt; if (b.rt <= 0) { b.rt = 2.6; ringBullets(e.x, e.y + 20, 18, 150, 10, b.t, '#ffd04a'); for (const s of [[0, 0], [600, 0]]) { } }
      b.sp = (b.sp || 5) - dt; if (b.sp <= 0 && G.tanks.filter(t => t.kind === 'enemy' && !t.dead).length < 4) { b.sp = 5; for (const x of [24, W - 24]) { const en = spawnEnemy(G.rng.pick(ZONE_POOLS[2]), x, 24 + 48 * 4, Math.random() < 0.3); } }
      for (const t of b.turrets) if (!t.dead) { t.cd -= dt; t.aim = Math.atan2(p.y - t.y, p.x - t.x); if (t.cd <= 0) { t.cd = 1.4; aimBullet(t.x, t.y, p.x, p.y, 280, 12, '#ff4f4f'); } }
      if (pct < 0.5) {
        this.phaseBanner(b, 2, '鹰巢站起来了！'); e.sprite = 'boss_eaglemech'; e.drawSize = 150; e.w = 80; e.solid = false;
        for (let cy = 0; cy <= 5; cy++) for (let cx = NC / 2 - 4; cx <= NC / 2 + 3; cx++) { const i = cy * NC + cx; if (G.cells[i] === ST) destroyCell(i, 'e', true); }
        explode(e.x, e.y, 90, 0, 'e'); G.flashScreen = 0.6; e.vx = 0;
      }
    } else {
      if (pct < 0.2) this.phaseBanner(b, 3, '最终狂怒');
      // 机甲行走
      if (b.holdT > 0) b.holdT -= dt;
      if (b.dash) { b.dash.t -= dt; e.x = clamp(e.x + b.dash.vx * dt, 60, W - 60); e.y = clamp(e.y + b.dash.vy * dt, 60, W - 60); if (Math.random() < 0.8) addPart({ type: 'smoke', x: e.x + rnd(-30, 30), y: e.y + rnd(-30, 30), vx: 0, vy: 0, life: 0.5, size: 12, color: 'rgba(120,110,100,' }); for (let k = 0; k < 4; k++) { const i = cellIdx(e.x + rnd(-44, 44), e.y + rnd(-44, 44)); if (i >= 0 && G.cells[i] === BR) destroyCell(i, 'e', true); } if (b.dash.t <= 0) { b.dash = null; shake(8); } }
      else if (!(b.holdT > 0)) {
        const tx = clamp(p.x, 80, W - 80), ty = b.phase >= 3 ? clamp(p.y - 150, 80, W * 0.5) : 150;
        const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1; const sp = b.phase >= 3 ? 70 : 45;
        e.x += dx / d * Math.min(d, sp * dt); e.y += dy / d * Math.min(d, sp * dt);
        b.dsT = (b.dsT == null ? 3 : b.dsT) - dt; b.smT = (b.smT == null ? 5 : b.smT) - dt;
        if (b.smT <= 0 && dist(e.x, e.y, p.x, p.y) < 210) { b.smT = b.phase >= 3 ? 6 : 8; b.holdT = 1.0; tele({ kind: 'circle', x: e.x, y: e.y, r: 105, t: 1.0, fire: () => { explode(e.x, e.y, 105, BAL.boss.eagleStomp, 'e', { noTerrain: true }); ringBullets(e.x, e.y, 14, 190, 10, b.t, '#ffd04a'); shake(14); G.flashScreen = 0.2; } }); }
        else if (b.dsT <= 0) { b.dsT = b.phase >= 3 ? 5 : 7; b.holdT = 0.9; const a = Math.atan2(p.y - e.y, p.x - e.x), L = Math.min(T * 8, dist(e.x, e.y, p.x, p.y) + T * 2); const x2 = clamp(e.x + Math.cos(a) * L, 60, W - 60), y2 = clamp(e.y + Math.sin(a) * L, 60, W - 60); tele({ kind: 'line', x: e.x, y: e.y, x2, y2, w: 84, t: 0.9, fire: () => { const dd = Math.hypot(x2 - e.x, y2 - e.y) || 1; b.dash = { vx: (x2 - e.x) / dd * 560, vy: (y2 - e.y) / dd * 560, t: dd / 560 }; SFX.play('dash'); } }); }
      }
      for (let k = 0; k < 2; k++) { const i = cellIdx(e.x + rnd(-40, 40), e.y + rnd(-40, 40)); if (i >= 0 && G.cells[i] === BR) destroyCell(i, 'e', true); }
      if (dist(e.x, e.y, p.x, p.y) < 70) { hurt(p, BAL.boss.eagleContact, {}); bossPush(e, 74); }
      b.spin = (b.spin || 0) + dt * (b.phase >= 3 ? 2.6 : 1.6);
      b.st = (b.st || 0) - dt; if (b.st <= 0) { b.st = b.phase >= 3 ? 0.09 : 0.14; for (let k = 0; k < 2; k++) { const a = b.spin + k * Math.PI; spawnBullet({ x: e.x + Math.cos(a) * 50, y: e.y + Math.sin(a) * 50, vx: Math.cos(a) * 180, vy: Math.sin(a) * 180, team: 'e', dmg: 9, color: '#ffd04a', r: 4.5, life: 4 }); } }
      b.mt = (b.mt || 3) - dt; if (b.mt <= 0) { b.mt = b.phase >= 3 ? 2 : 3.5; for (const dx2 of [-60, 60]) G.missiles.push({ x: e.x + dx2, y: e.y, vx: dx2 * 2, vy: -60, t: 0, dmg: BAL.boss.missile, team: 'e', trail: [] }); }
      if (b.phase >= 3) { b.at = (b.at || 1.5) - dt; if (b.at <= 0) { b.at = 1.5; for (const o of [-0.3, -0.15, 0, 0.15, 0.3]) { const a = Math.atan2(p.y - e.y, p.x - e.x) + o; spawnBullet({ x: e.x, y: e.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, team: 'e', dmg: 12, color: '#ff3a3a', r: 5, life: 3 }); } } }
      for (const t of b.turrets) if (!t.dead) { t.cd -= dt; t.aim = Math.atan2(p.y - t.y, p.x - t.x); if (t.cd <= 0) { t.cd = 1.4; aimBullet(t.x, t.y, p.x, p.y, 280, 12, '#ff4f4f'); } }
    }
  },
};
function ghostSub(g, b) {
  const p = G.p; const id = Run.r.sub; popText(g.x, g.y - 30, '幽灵：' + SUBS[id].name, '#b9a2ff', true);
  switch (id) {
    case 'missile': for (const s of [-1, 1]) G.missiles.push({ x: g.x, y: g.y, vx: DX[g.dir] * 120 + s * 60 * DY[g.dir], vy: DY[g.dir] * 120 + s * 60 * DX[g.dir], t: 0, dmg: BAL.boss.missile, team: 'e', trail: [] }); break;
    case 'mine': for (let k = 0; k < 2; k++) G.lobs.push({ x0: g.x, y0: g.y, x1: clamp(p.x + rnd(-60, 60), 30, W - 30), y1: clamp(p.y + rnd(-60, 60), 30, W - 30), t: 0, dur: 0.8, dmg: 0, team: 'e', mine: true, S: {} }); break;
    case 'shield': g.shT = 2.2; addPart({ type: 'ring', x: g.x, y: g.y, life: 0.4, size: 40, color: '160,140,255' }); break;
    case 'emp': tele({ kind: 'circle', x: g.x, y: g.y, r: T * 3.5, t: 0.9, follow: g, fire: () => { addPart({ type: 'ring', x: g.x, y: g.y, life: 0.5, size: T * 3.5, color: '190,150,255' }); if (dist(g.x, g.y, p.x, p.y) < T * 3.5) { p.slowT = 2.5; p.subCd = Math.max(p.subCd, 2); popText(p.x, p.y - 30, '被 EMP 干扰', '#c9b3ff'); } } }); break;
    case 'air': { const a = Math.atan2(p.y - g.y, p.x - g.x); for (let k = 0; k < 5; k++) G.strikes.push({ x: clamp(g.x + Math.cos(a) * T * (2 + k * 1.3), 12, W - 12), y: clamp(g.y + Math.sin(a) * T * (2 + k * 1.3), 12, W - 12), t: 1.0 + k * 0.15, max: 1.0 + k * 0.15, dmg: 18, team: 'e' }); break; }
    case 'drone': for (let k = 0; k < 2; k++) { const e = spawnEnemy('fast', clamp(g.x + (k ? 40 : -40), 30, W - 30), g.y, false); e.spawnT = 0.4; } break;
    case 'repair': g.hp = Math.min(g.maxHp, g.hp + g.maxHp * 0.1); addPart({ type: 'ring', x: g.x, y: g.y, life: 0.4, size: 40, color: '110,255,150' }); break;
    case 'decoy': g.cloakT = 2.5; break;
  }
}
function ghostWingAI(w, g, dt) {
  if (w.dead) return; const p = G.p;
  if (g.dead) { w.hp = 0; w.dead = true; explode(w.x, w.y, 24, 0, 'e', { noTerrain: true }); return; }
  const back = 34, side = (w.idx - 1) * 30;
  const tx = g.x - DX[g.dir] * back + DY[g.dir] * side, ty = g.y - DY[g.dir] * back + DX[g.dir] * side;
  w.x = lerp(w.x, clamp(tx, 12, W - 12), Math.min(1, dt * 4)); w.y = lerp(w.y, clamp(ty, 12, W - 12), Math.min(1, dt * 4));
  const dx = p.x - w.x, dy = p.y - w.y; w.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
  w.cd -= dt; if (w.cd <= 0 && !p.hidden && aligned(w, p, 20) >= 0) { w.cd = 1.3; fireMain({ x: w.x, y: w.y, dir: w.dir, w: 24, kind: 'wing' }, Object.assign({}, G.S, { bounce: 0, chain: 0, burn: 0, bigBullet: 0, twin: false, infiniteBounce: false, crit: 0, lowHp: 0 }), 'g', { weapon: 'standard', dmgMul: 0.6 }); }
}
function ghostAI(g, dt, S, simple) {
  const p = G.p; if (g.dead) return;
  g.cd -= dt * (1 + S.fireRate) * 0.85; g.dashCd -= dt;
  const a = aligned(g, p, 16);
  if (a >= 0 && !p.hidden) {
    turnTank(g, a);
    if (g.cd <= 0) { if (simple) fireMain(g, S, 'g', { weapon: 'standard', dmgMul: BAL.boss.ghostDmg }); else fireMain(g, S, 'g', { dmgMul: BAL.boss.ghostDmg }); g.cd = MAINS[simple ? 'standard' : g.weapon].cd * (g.weapon === 'laser' && !simple ? 1 : 1.4); }
    // 被瞄准时闪避
    if (!simple && g.dashCd <= 0 && G.bullets.some(b => b.team === 'p' && dist2(b.x, b.y, g.x, g.y) < 120 * 120)) { g.dashCd = 2.5; const sd = (a + (Math.random() < 0.5 ? 1 : 3)) % 4; turnTank(g, sd); moveTank(g, sd, 70); for (let k = 0; k < 4; k++) addPart({ type: 'ghost', x: g.x - DX[sd] * k * 15, y: g.y - DY[sd] * k * 15, dir: sd, life: 0.3, sprite: g.sprite }); }
    return;
  }
  g.aiT = (g.aiT || 0) - dt;
  if (g.aiT <= 0) { g.aiT = rnd(0.4, 0.9); const dx = p.x - g.x, dy = p.y - g.y; g.want = Math.abs(dx) < Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); if (Math.random() < 0.25) g.want = Math.floor(Math.random() * 4); }
  turnTank(g, g.want); const m = moveTank(g, g.dir, g.speed * dt); g.moving = m > 0;
  if (m < 0.01) { g.aiT = 0; const ahead = cellIdx(g.x + DX[g.dir] * 26, g.y + DY[g.dir] * 26); if (ahead >= 0 && G.cells[ahead] === BR && g.cd <= 0) { fireMain(g, S, 'g', simple ? { weapon: 'standard' } : undefined); g.cd = 0.8; } }
  if (g.moving) g.trackPhase += dt * 10;
}
function drawCar(ctx, c) {
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.dir * Math.PI / 2);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-19, -24, 42, 52);
  const col = { cannon: '#8a2a22', gatling: '#7a5a1a', missile: '#3a4a6a', mine: '#4a3a2a' }[c.carKind];
  const g = ctx.createLinearGradient(-20, 0, 20, 0); g.addColorStop(0, '#1a1a1a'); g.addColorStop(0.5, col); g.addColorStop(1, '#1a1a1a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-20, -25, 40, 50, 5); ctx.fill(); ctx.strokeStyle = '#c9a45a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, 7); ctx.fill(); ctx.strokeStyle = '#c9a45a'; ctx.stroke();
  ctx.fillStyle = '#ddd'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText({ cannon: '炮', gatling: '枪', missile: '弹', mine: '雷' }[c.carKind], 0, 1);
  ctx.restore();
}
function drawTurretPart(ctx, t) {
  ctx.save(); ctx.translate(t.x, t.y);
  ctx.fillStyle = '#2a2d33'; ctx.beginPath(); ctx.arc(0, 0, 18, 0, 7); ctx.fill(); ctx.strokeStyle = '#ff4f4f'; ctx.lineWidth = 2; ctx.stroke();
  ctx.rotate((t.aim || 0)); ctx.fillStyle = '#555c66'; ctx.fillRect(0, -4, 24, 8); ctx.fillStyle = '#8a929c'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 7); ctx.fill();
  ctx.restore();
}
