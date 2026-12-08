'use strict';
// ===== v4 玩法扩展：诅咒/进化/技能升级/悬赏/可选目标/战中事件/波次/护送与据点/敌人 AI/打击感 =====
BAL.v4 = true;
const V4 = BAL.v4cfg = Object.assign({
  bountyChance: 0.3, bountyHp: 1.5, bountyGold: 60,
  objChance: 1, objGold: 30,
  eventChance: 0.65, eventT: [14, 30],
  streakWindow: 4, streakGold5: 10, streakHeal10: 0.1, overdrive: 6,
  hitStopKill: 0.03, hitStopBig: 0.08, knock: 5,
  truckSpeed: 40, truckHaltR: 2.6, truckCrush: 40,
  capTime: 4, capLose: 6, capFull: 18,
}, BAL.v4cfg || {});

// ---------------- 局内（Run）扩展 ----------------
(function () {
  const _stats = Run.stats;
  Run.stats = function () {
    const r = this.r; const k = (r.evo || '') + '|' + (r.abil || 0);
    if (this._v4k !== k) { this._stats = null; this._v4k = k; }
    const S = _stats.call(this);
    if (!S._v4) {
      S._v4 = true; S.abilLv = r.abil || 0;
      if (r.evo && EVOS[r.evo] && r.main === r.evo) for (const q in EVOS[r.evo].fx) { const v = EVOS[r.evo].fx[q]; if (typeof v === 'boolean') S[q] = S[q] || v; else S[q] = (S[q] || 0) + v; }
      if (r.evo && r.main === r.evo) S.sets.push('evo:' + r.evo);
    }
    return S;
  };
  const _maxHp = Run.maxHp;
  Run.maxHp = function () { const S = this.stats(); return Math.max(10, Math.round(_maxHp.call(this) * (1 + (S.hpMul || 0)))); };
  Run.evoReady = function () {
    const r = this.r; const ev = EVOS[r.main]; if (!ev || r.evo === r.main) return false;
    return ((r.wlv && r.wlv.main) || 0) >= 2 && (this.tagCounts()[ev.tag] || 0) >= 2;
  };
  Run.evoHint = function () { const r = this.r; const ev = EVOS[r.main]; if (!ev || r.evo === r.main) return ''; const lv = (r.wlv && r.wlv.main) || 0, n = this.tagCounts()[ev.tag] || 0; return `进化【${ev.name}】：主炮 +${Math.min(lv, 2)}/2 · ${TAGS[ev.tag].name} ${Math.min(n, 2)}/2`; };
  Run.cursePool = function () { return MODULES.filter(m => m.curse && !this.r.modules.includes(m.id)); };
  const _applyWeapon = Run.applyWeapon;
  Run.applyWeapon = function (w) { _applyWeapon.call(this, w); if (w.kind === 'main' && this.r.evo && this.r.evo !== this.r.main) this.r.evo = null; this._stats = null; };
  const _rc = Run.rewardChoices;
  Run.rewardChoices = function (tier) {
    if (this._tierBoost) { tier = Math.min(3, tier + 1); this._tierBoost = false; }
    const out = _rc.call(this, tier); const R = BAL.reward;
    const curse = this.cursePool();
    if (curse.length && this.rng.chance(R.curseChance[tier] || 0)) { const m = this.rng.pick(curse); out[out.length - 1] = { kind: 'module', id: m.id, curse: true }; }
    if ((this.r.abil || 0) < 3 && this.rng.chance(R.abilChance[tier >= 2 ? 1 : 0])) { const i = this.rng.int(0, out.length - 1); if (!out[i].curse) out[i] = { kind: 'abil' }; }
    if (this.evoReady()) out[0] = { kind: 'evo', id: this.r.main };
    return out;
  };
  const _take = Run.takeReward;
  Run.takeReward = function (c) {
    if (c && c.kind === 'evo') { this.r.evo = this.r.main; this._stats = null; Save.data.stats.evos = (Save.data.stats.evos || 0) + 1; SFX.play('pick'); return; }
    if (c && c.kind === 'abil') { this.r.abil = Math.min(3, (this.r.abil || 0) + 1); this._stats = null; SFX.play('pick'); return; }
    return _take.call(this, c);
  };
  Run.restOptions = function () {
    const r = this.r; const heal = Math.round(this.maxHp() * BAL.heal.rest); const opts = [];
    opts.push({ id: 'heal', t: `休整：回复 ${heal} 生命（${Math.round(BAL.heal.rest * 100)}%）`, ok: r.hp < this.maxHp(), f: () => { this.heal(heal); return `车组睡了个好觉。生命回复 ${heal}。`; } });
    if (this.evoReady()) opts.push({ id: 'evo', t: `★ 进化：${MAINS[r.main].name} → ${EVOS[r.main].name}`, ok: true, f: () => { this.takeReward({ kind: 'evo' }); return `主炮进化为【${EVOS[r.main].name}】：${EVOS[r.main].desc}`; } });
    opts.push({ id: 'upg', t: '改装：主炮或副武器升级 +1', ok: this.canUpgrade('main') || this.canUpgrade('sub'), f: () => { const sl = this.canUpgrade('main') ? 'main' : 'sub'; this.upgradeWeapon(sl); return `${sl === 'main' ? '主炮【' + MAINS[r.main].name : '副武器【' + SUBS[r.sub].name}】升级到 +${r.wlv[sl]}。`; } });
    if ((r.abil || 0) < 3) opts.push({ id: 'abil', t: `特训：底盘技能「${CHASSIS[r.chassis].ability}」升到 Lv${(r.abil || 0) + 2}`, ok: true, f: () => { this.takeReward({ kind: 'abil' }); return `新技巧：${ABILS[r.chassis][r.abil - 1]}`; } });
    else opts.push({ id: 'train', t: '训练：获得一个随机普通模块', ok: true, f: () => { const m = this.randomModule(1); this.addModule(m.id); return `新战术到手：【${m.name}】${m.desc}`; } });
    return opts;
  };
  const _shop = Run.genShop;
  Run.genShop = function () {
    const shop = _shop.call(this); const curse = this.cursePool();
    if (curse.length && this.rng.chance(0.45)) { const m = this.rng.pick(curse); shop.items.splice(5, 0, { kind: 'module', id: m.id, curse: true, price: Math.round(BAL.econ.shop.curse * this.rankMods().shopPrice) }); }
    return shop;
  };
  const _gen = Run.genMap;
  Run.genMap = function (zone) {
    const m = _gen.call(this, zone);
    if (!m.final) for (const row of m.floors) for (const n of row) if (['battle', 'defend', 'escort', 'elite'].includes(n.type) && n.floor >= 1 && this.rng.chance(V4.bountyChance)) n.bounty = true;
    return m;
  };
  const _end = Run.onBattleEnd;
  Run.onBattleEnd = function (res, info) {
    const bonus = []; const gm = this.goldMul();
    if (res.win && G && G.v4) {
      const o = G.v4.obj; if (o && v4ObjCheck(true)) { const g = Math.round(V4.objGold * gm); this.addGold(g); bonus.push(`可选目标「${OBJECTIVES[o.id].name}」+${g} 金币，奖励品质提升`); this._tierBoost = true; }
      const b = G.v4.bounty; if (b && b.killed) { const g = Math.round(V4.bountyGold * gm); this.addGold(g); bonus.push(`悬赏「${b.name}」+${g} 金币`); this._tierBoost = true; }
    }
    if (res.win && this.r.hp > 0 && BAL.heal.battle && !(G && G.cfg && G.cfg.boss)) { const h = Math.min(this.maxHp() - this.r.hp, Math.round(this.maxHp() * BAL.heal.battle)); if (h > 0) { this.heal(h); bonus.push(`战后抢修 ❤+${h}`); } }
    this._v4bonus = bonus;
    return _end.call(this, res, info);
  };
})();

// ---------------- 战斗：启动 ----------------
const WAVE_THEMES = [
  { name: '快攻小队', types: ['fast', 'bomber', 'fast', 'normal'] },
  { name: '重装方阵', types: ['heavy', 'shield', 'normal', 'heavy'] },
  { name: '火力压制', types: ['rapid', 'sniper', 'mortar', 'rapid'] },
  { name: '工兵分队', types: ['engineer', 'miner', 'normal', 'shield'] },
  { name: '烈焰突击', types: ['flamer', 'flamer', 'bomber', 'normal'] },
  { name: '电磁特遣', types: ['tesla', 'stealth', 'repair', 'rapid'] },
  { name: '混编部队', types: null },
];
function v4Waves(rng, pool, total, eliteN) {
  const out = []; let wave = 0;
  const themes = WAVE_THEMES.filter(t => !t.types || t.types.filter(x => pool.includes(x)).length >= 2);
  while (out.length < total) {
    const th = rng.pick(themes); const n = Math.min(total - out.length, rng.int(3, 5)); const types = th.types ? th.types.filter(x => pool.includes(x)) : pool;
    for (let i = 0; i < n; i++) out.push({ type: rng.pick(types), elite: false, wave, theme: th.name, waveStart: i === 0 });
    wave++;
  }
  for (let i = 0; i < eliteN && i < out.length; i++) { const k = rng.int(Math.floor(out.length * 0.3), out.length - 1); out[k].elite = true; }
  return out;
}
(function () {
  const _start = startBattle;
  startBattle = function (cfg) {
    _start(cfg);
    const node = Run.curNode || {}; const rng = G.rng; const S = G.S;
    G.v4 = { streak: 0, streakT: 0, maxStreak: 0, hs: 0, evT: 0, ev: null, bricks: 0, barrels: 0, legT: 0, flowT: 0, cps: [], tele: [], lagHp: G.p.hp, msgs: [] };
    G.p.baseSpeed = G.p.speed;
    const boss = !!cfg.boss;
    // 主题波次
    if (!boss && (G.mode === 'battle' || G.mode === 'elite' || G.mode === 'defend')) {
      const eliteN = G.spawnQueue.filter(s => s.elite).length; const pool = ZONE_POOLS[Math.min(cfg.zone, 2)];
      G.spawnQueue = v4Waves(rng, pool, G.spawnQueue.length, eliteN);
      if (G.mode === 'elite') G.spawnQueue.forEach((s, i) => { if (i % 3 === 2) s.elite = true; });
      G.totalEnemies = G.spawnQueue.length;
    }
    // 悬赏
    if (!boss && node.bounty) {
      const pool = ZONE_POOLS[Math.min(cfg.zone, 2)].filter(t => !['bomber', 'repair', 'carrier'].includes(t)); const type = rng.pick(pool);
      const names = ['「铁颚」', '「寡妇」', '「黑寡妇」', '「屠夫」', '「毒蛇」', '「幽灵骑士」', '「红男爵」', '「碎骨者」'];
      G.v4.bounty = { type, name: ENEMIES[type].name + rng.pick(names), killed: false, spawned: false };
      if (G.mode === 'battle' || G.mode === 'elite') { const at = Math.min(G.spawnQueue.length, rng.int(3, 6)); G.spawnQueue.splice(at, 0, { type, elite: 'bounty' }); G.totalEnemies++; }
      else G.v4.bountyT = 10;
    }
    // 可选目标
    if (!boss && rng.chance(V4.objChance)) {
      let opts = ['speed', 'nohit', 'streak', 'bricks', 'cancel', 'barrels'];
      if (G.mode === 'defend') opts = ['base', 'nohit', 'streak', 'cancel'];
      if (G.truck) opts = ['truck', 'nohit', 'streak', 'cancel'];
      if (cfg.sub === 'capture') opts = ['nohit', 'streak', 'cancel', 'speed'];
      if (!G.tanks.some(t => t.ptype === 'barrel')) opts = opts.filter(o => o !== 'barrels');
      const id = rng.pick(opts); const o = { id };
      if (id === 'speed') o.lim = Math.round((cfg.sub === 'capture' ? 70 : 30) + G.totalEnemies * 2.2);
      G.v4.obj = o; o.text = OBJECTIVES[id].name + '：' + OBJECTIVES[id].desc(o.lim);
    }
    // 战中事件
    if (!boss && rng.chance(V4.eventChance)) G.v4.evT = rng.range(V4.eventT[0], V4.eventT[1]);
    // 护送：检查点伏击
    if (G.truck) { G.truck.speed = G.truck.baseSpeed = V4.truckSpeed; G.v4.cps = [0.33, 0.66]; }
    // 据点：三据点争夺
    if (G.capture) {
      const mid = (N - 1) >> 1; const c = G.capture; G.capture = null;
      const mk = (tx, ty, sz, name) => { for (let y = ty * 2; y < (ty + sz) * 2; y++) for (let x = tx * 2; x < (tx + sz) * 2; x++) { const i = y * NC + x; if (G.cells[i] !== E_ && G.cells[i] !== GR && G.cells[i] !== IC) G.cells[i] = E_; } return { x: tx * T, y: ty * T, w: sz * T, h: sz * T, own: 0, name, cont: false }; };
      G.caps = [mk(1, mid - 3, 2, 'A'), mk(mid - 1, mid - 1, 3, 'B'), mk(N - 3, mid - 3, 2, 'C')];
      // 清除据点上的物件
      for (const t of G.tanks) if (t.kind === 'prop' && G.caps.some(cp => t.x > cp.x - 20 && t.x < cp.x + cp.w + 20 && t.y > cp.y - 20 && t.y < cp.y + cp.h + 20)) t.dead = true;
      G.dirty = true; G.objective = '夺取：占领 A/B/C 三个据点';
    }
    if (S.startTurret) G.v4.legT = 0;
    flowRefresh(true); V4R.tracks = [];
  };
})();

// ---------------- 流场（敌人寻路）----------------
function tilePass(tx, ty, amph) {
  if (tx < 0 || ty < 0 || tx >= N || ty >= N) return -1; let cost = 1;
  for (let q = 0; q < 4; q++) { const c = G.cells[(ty * 2 + (q >> 1)) * NC + tx * 2 + (q & 1)]; if (c === ST || c === LV || (c === WA && !amph)) return -1; if (c === BR) cost = 3; }
  return cost;
}
function flowBuild(tx, ty) {
  const n = N * N; const d = new Int16Array(n).fill(32000); if (tx < 0 || ty < 0 || tx >= N || ty >= N) return d;
  const buckets = [[ty * N + tx]]; d[ty * N + tx] = 0;
  for (let cur = 0; cur < buckets.length; cur++) {
    const b = buckets[cur]; if (!b) continue;
    for (let k = 0; k < b.length; k++) {
      const i = b[k]; if (d[i] !== cur) continue; const x = i % N, y = (i / N) | 0;
      for (let q = 0; q < 4; q++) { const nx = x + DX[q], ny = y + DY[q]; const c = tilePass(nx, ny, false); if (c < 0) continue; const j = ny * N + nx; const nd = cur + c; if (nd < d[j]) { d[j] = nd; (buckets[nd] = buckets[nd] || []).push(j); } }
    }
  }
  return d;
}
function flowRefresh(force) {
  if (!G || !G.p) return; G.v4.flowT = 0.45;
  const p = G.p; const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T);
  if (force || tx !== G.v4.ftx || ty !== G.v4.fty || G.v4.fdirty) { G.flow = flowBuild(tx, ty); G.v4.ftx = tx; G.v4.fty = ty; }
  if (G.base && !G.base.dead && (force || !G.flowBase || G.v4.fdirty)) G.flowBase = flowBuild(Math.floor(G.base.x / T), Math.floor((G.base.y - 30) / T));
  if (G.caps && (force || G.v4.fdirty)) G.flowCaps = G.caps.map(c => flowBuild(Math.floor((c.x + c.w / 2) / T), Math.floor((c.y + c.h / 2) / T)));
  G.v4.fdirty = false;
}
function flowDir(e, field, away) {
  const tx = Math.floor(e.x / T), ty = Math.floor(e.y / T); if (!field) return -1; const here = field[ty * N + tx];
  let best = -1, bv = away ? -1 : (here === undefined ? 32000 : here);
  for (let q = 0; q < 4; q++) { const nx = tx + DX[q], ny = ty + DY[q]; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue; const v = field[ny * N + nx]; if (v >= 32000) continue; if (away ? v > bv : v < bv) { bv = v; best = q; } }
  return best;
}
// 敌人移动（替换随机游走）：按角色使用流场
(function () {
  const _wander = wander;
  wander = function (e, dt, tgt) {
    if (!G.v4 || e.kind !== 'enemy' || !G.flow) return _wander(e, dt, tgt);
    const p = G.p; e.turnT -= dt;
    if (e.turnT <= 0) {
      e.turnT = rnd(0.45, 0.9); let d = -1; const role = e.role || 'hunter';
      const dP = dist(e.x, e.y, p.x, p.y);
      if (e.retreatT > 0) d = flowDir(e, G.flow, true);
      else if (tgt && tgt.kind === 'base' && G.flowBase) d = flowDir(e, G.flowBase);
      else if (tgt && tgt.kind === 'truck') { const dx = tgt.x - e.x, dy = tgt.y - T * 2 - e.y; d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); }
      else if (e.capIdx != null && G.flowCaps && G.caps[e.capIdx] && G.caps[e.capIdx].own > 0) d = flowDir(e, G.flowCaps[e.capIdx]);
      else if (role === 'sniper' && tgt) { const dx = tgt.x - e.x, dy = tgt.y - e.y; if (dP < T * 3.5) d = flowDir(e, G.flow, true); else d = Math.abs(dx) < Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); }
      else if (role === 'flanker' && tgt && dP < T * 6) { const a = aligned(p, e, 22); if (a >= 0 && a === p.dir) { d = (a & 1) ? (Math.random() < 0.5 ? 0 : 2) : (Math.random() < 0.5 ? 1 : 3); e.turnT = 0.5; } else d = flowDir(e, G.flow); }
      else if (tgt && tgt.kind === 'player' && !p.hidden) { if (Math.random() < (role === 'hunter' ? 0.72 : 0.6)) d = flowDir(e, G.flow); }
      if (d < 0) d = Math.random() < 0.5 && tgt ? (Math.abs(tgt.x - e.x) > Math.abs(tgt.y - e.y) ? (tgt.x > e.x ? 1 : 3) : (tgt.y > e.y ? 2 : 0)) : Math.floor(Math.random() * 4);
      // 保持距离：普通坦克不会贴脸
      if (role !== 'flanker' && e.def.ai !== 'bomber' && e.def.ai !== 'flamer' && dP < T * 2.2 && tgt && tgt.kind === 'player' && Math.random() < 0.6) d = flowDir(e, G.flow, true);
      if (d >= 0) turnTank(e, d);
    }
    const sp = e.speed * (G.cells[cellOfTank(e)] === IC ? 1.2 : 1);
    const m = moveTank(e, e.dir, sp * dt); e.moving = m > 0.01;
    if (!e.moving) {
      e.blockT = (e.blockT || 0) + dt;
      const ahead = cellIdx(e.x + DX[e.dir] * 26, e.y + DY[e.dir] * 26);
      if (ahead >= 0 && G.cells[ahead] === BR && e.cd <= 0.8 && e.def.bs > 0 && e.def.ai !== 'sniper') fireBurst(e);
      if (e.blockT > 0.35) { e.blockT = 0; e.turnT = 0.25; if (Math.random() < 0.6) turnTank(e, (e.dir + (Math.random() < 0.5 ? 1 : 3)) % 4); }
    } else e.blockT = 0;
    e.bumped = null;
  };
  const _spawn = spawnEnemy;
  spawnEnemy = function (type, x, y, elite) {
    const isB = elite === 'bounty';
    const e = _spawn(type, x, y, !!elite);
    if (!G.v4) return e;
    const ai = e.def.ai;
    e.role = ai === 'sniper' || ai === 'mortar' ? 'sniper' : type === 'fast' || ai === 'stealth' ? 'flanker' : type === 'heavy' || type === 'shield' ? 'tank' : 'hunter';
    if (G.base && (ai === 'bomber' || ai === 'engineer' || Math.random() < 0.15)) e.tgt = 'base';
    if (G.caps && Math.random() < 0.5) e.capIdx = Math.floor(Math.random() * 3);
    if (isB && G.v4.bounty) {
      const b = G.v4.bounty; e.bounty = true; e.hp *= V4.bountyHp; e.maxHp *= V4.bountyHp; e.w = 44; e.name = b.name; b.spawned = true; b.ref = e;
      if (e.affixes.length < 2) { const keys = Object.keys(AFFIXES).filter(k => !e.affixes.includes(k) && k !== 'split'); e.affixes.push(G.rng.pick(keys)); if (e.affixes.includes('tough') && !e._tough) { e.hp *= 2; e.maxHp *= 2; } if (e.affixes.includes('shield')) e.eShieldMax = e.eShield = e.maxHp * 0.6; }
      G.banner = { text: '悬赏目标出现：' + b.name, t: 1.8 }; SFX.play('warn');
    }
    if (G.v4.fog > 0) e.speed *= 1;
    e.baseSpeed = e.speed;
    return e;
  };
  const _target = enemyTarget;
  enemyTarget = function (e) {
    const t = _target(e);
    if (t && G.v4 && G.v4.ev && G.v4.ev.id === 'sand' && t.kind === 'player' && dist2(t.x, t.y, e.x, e.y) > (T * 4.5) ** 2) return null;
    return t;
  };
})();

// ---------------- 战斗：命中、击杀与打击感 ----------------
(function () {
  const _apply = applyHit;
  applyHit = function (t, dmg, o) {
    const S = o.S || {};
    _apply(t, dmg, o);
    if (!G.v4 || o.team !== 'p' || t.team !== 'e') return;
    if (o.rail && S.evoStar && !t.dead) chainLightning(t, dmg * 0.45, 4, T * 3.2, S);
    if (o.bullet && o.bullet.dragon && !t.dead) { t.burnT = Math.max(t.burnT, 3); t.burnDps = Math.max(t.burnDps, 6 + (S.burn || 0)); }
    if (o.bullet && o.bullet.flame && S.evoHell && !t.dead) { const base = 5 + (S.burn || 0) * (1 + (S.burnMult || 0)); t.burnT = 3; t.burnDps = Math.min(base * 3, (t.burnDps || 0) + base * 0.08); }
    if (t.kind === 'enemy' && !t.dead && o.dir != null && !o.laser && !t.bounty) { const kb = V4.knock * (o.rail ? 2 : 1) * (t.def && t.def.armor ? 0.4 : 1) * (t.elite ? 0.5 : 1); moveTank(t, o.dir, kb); }
  };
  const _kill = killEnemy;
  killEnemy = function (t, o) {
    const was = t.kind === 'enemy';
    _kill(t, o);
    if (!G.v4 || !was) return;
    const v = G.v4, p = G.p, S = G.S;
    v.streak++; v.streakT = V4.streakWindow; v.maxStreak = Math.max(v.maxStreak, v.streak);
    v.hs = Math.max(v.hs, t.elite || t.bounty ? V4.hitStopBig : V4.hitStopKill);
    if (v.streak >= 3) popText(p.x, p.y - 44, v.streak + ' 连杀', v.streak >= 10 ? '#ff5d8f' : '#ffd34d', v.streak % 5 === 0);
    if (v.streak === 5) { const g = Math.round(V4.streakGold5 * Run.goldMul()); Run.r.gold += g; G.goldGained += g; v.msg = { t: '5 连杀！+' + g + ' 金币', life: 2 }; }
    if (v.streak === 10) { healPlayer(Math.round(p.maxHp * V4.streakHeal10)); v.msg = { t: '10 连杀！战地维修', life: 2 }; }
    if (v.streak === 15 || (v.streak > 15 && v.streak % 10 === 5)) { p.odT = V4.overdrive; v.msg = { t: v.streak + ' 连杀！超频射击', life: 2.2 }; SFX.play('pick'); }
    if (S.swarmDrone && Math.random() < S.swarmDrone) G.wings.push({ x: t.x, y: t.y, dir: p.dir, cd: 0.3, idx: G.wings.length, bob: 0, temp: 6, drone: true });
    if (t.bounty && v.bounty) { v.bounty.killed = true; G.banner = { text: '悬赏完成：' + v.bounty.name, t: 1.6 }; v.hs = 0.12; shake(8); }
  };
  const _hp = hurtPlayer;
  hurtPlayer = function (dmg, o) {
    if (!G.v4) return _hp(dmg, o);
    const S = G.S, p = G.p; let m = 1 + (S.dmgTakenMul || 0);
    if (p.chargeT > 0 && S.abilLv >= 2 && Run.r.chassis === 'heavy') m *= 0.4;
    const h0 = p.hp; _hp(dmg * m, o);
    if (p.hp < h0) G.v4.hs = Math.max(G.v4.hs, 0.04);
  };
  const _fire = fireMain;
  fireMain = function (owner, S, team, opts) {
    if (!G.v4 || owner !== G.p) return _fire(owner, S, team, opts);
    opts = Object.assign({}, opts || {}); const p = G.p; let mul = 1;
    if (S.gamble) { const r = Math.random(); if (r < 0.08) { popText(p.x, p.y - 28, '哑火', '#aaa'); addPart({ type: 'smoke', x: p.x + DX[p.dir] * 24, y: p.y + DY[p.dir] * 24, vx: 0, vy: -20, life: 0.5, size: 8, color: 'rgba(160,160,160,' }); return; } if (r < 0.28) { mul *= 3; popText(p.x, p.y - 28, '×3', '#ff3b5c'); } }
    if (S.desperado && p.hp < p.maxHp * 0.5) mul *= 1.7;
    if (p.ambush) { mul *= 3; p.ambush = false; popText(p.x, p.y - 30, '伏击 ×3', '#5affdc', true); }
    opts.dmgMul = (opts.dmgMul || 1) * mul;
    const n0 = G.bullets.length, l0 = G.lobs.length;
    _fire(owner, S, team, opts);
    const w = Run.r.main;
    for (let i = n0; i < G.bullets.length; i++) { const b = G.bullets[i]; b.wk = w; if (S.evoPierce) { b.pierceTank = true; b.pierceBrick = (b.pierceBrick || 0) + 1; b.r = Math.max(b.r, 5.5); b.evo = true; } if (S.evoDragon) { b.eat = Math.max(b.eat, 1); b.dragon = true; b.color = '#ff7a2f'; } if (S.evoHell) { b.life *= 1.6; b.S = Object.assign({}, b.S, { fireTrail: true }); } }
    if (S.evoDragon && w === 'shotgun') { const ang = Math.atan2(DY[p.dir], DX[p.dir]); const bs = MAINS.shotgun.speed * (1 + S.bulletSpeed); const tmpl = G.bullets[n0]; if (tmpl) for (const off of [-0.34, 0.34]) { const a = ang + off; spawnBullet(Object.assign({}, tmpl, { trail: [], hit: null, vx: Math.cos(a) * bs, vy: Math.sin(a) * bs })); } }
    if (S.evoQuake) for (let i = l0; i < G.lobs.length; i++) G.lobs[i].quake = true;
  };
  const _laser = fireLaser;
  fireLaser = function (owner, S, team, dmg, st) { if (team === 'p' && S.evoPrism) S = Object.assign({}, S, { laserBounce: true, bounce: Math.max(3, S.bounce || 0) }); return _laser(owner, S, team, dmg, st); };
  const _sub = useSub;
  useSub = function () { _sub(); const S = G.S; if (G.v4 && S.subHpCost) { G.p.hp = Math.max(1, G.p.hp - S.subHpCost); popText(G.p.x, G.p.y - 30, '-' + S.subHpCost + ' 超频', '#ff3b5c'); } };
  const _abil = useAbility;
  useAbility = function (cdr) {
    const S = G.S, p = G.p, ch = Run.r.chassis, lv = S.abilLv || 0;
    const sb = S.steelBase; if (ch === 'engineer' && lv >= 1) S.steelBase = true;
    _abil(cdr); S.steelBase = sb;
    if (ch === 'light') { p.dashHit = new Set(); if (lv >= 3) { p.abilCd *= 0.7; p.invT = 0.45; } }
    if (ch === 'heavy') { p.wasCharging = true; if (lv >= 3) p.abilCd *= 0.75; }
    if (ch === 'amphib') { if (lv >= 3) { p.stealthT = 5; p.abilCd *= 0.75; } p.wasStealth = true; }
  };
})();

// ---------------- 可选目标检查 ----------------
function v4ObjCheck(final) {
  const v = G.v4, o = v && v.obj; if (!o) return false;
  switch (o.id) {
    case 'speed': return G.t <= o.lim;
    case 'nohit': return G.dmgTaken <= G.p.maxHp * 0.2;
    case 'streak': return v.maxStreak >= 8;
    case 'bricks': return v.bricks >= 30;
    case 'cancel': return G.cancels >= 10;
    case 'base': return G.base && G.base.hp >= G.base.maxHp;
    case 'barrels': return v.barrels >= 3;
    case 'truck': return G.truck && G.truck.hp >= G.truck.maxHp * 0.7;
  }
  return false;
}
function v4ObjProgress() {
  const v = G.v4, o = v && v.obj; if (!o) return '';
  switch (o.id) {
    case 'speed': return G.t <= o.lim ? `${Math.max(0, Math.ceil(o.lim - G.t))}s` : '✘';
    case 'nohit': return G.dmgTaken <= G.p.maxHp * 0.2 ? `${Math.round(G.dmgTaken)}/${Math.round(G.p.maxHp * 0.2)}` : '✘';
    case 'streak': return `${Math.min(8, v.maxStreak)}/8`;
    case 'bricks': return `${Math.min(30, v.bricks)}/30`;
    case 'cancel': return `${Math.min(10, G.cancels)}/10`;
    case 'base': return G.base && G.base.hp >= G.base.maxHp ? '✔' : '✘';
    case 'barrels': return `${Math.min(3, v.barrels)}/3`;
    case 'truck': return G.truck ? Math.round(G.truck.hp / G.truck.maxHp * 100) + '%' : '';
  }
  return '';
}
(function () {
  const _dc = destroyCell;
  destroyCell = function (i, team, quiet) { const r = _dc(i, team, quiet); if (r && G.v4) { G.v4.fdirty = true; if (team === 'p') G.v4.bricks++; } return r; };
  const _dp = destroyProp;
  destroyProp = function (t, o) { if (t.ptype === 'barrel' && G.v4 && o && (o.team === 'p' || o.team === 'g')) G.v4.barrels++; return _dp(t, o); };
})();

// ---------------- 战中事件 ----------------
const BATTLE_EVENTS = {
  airdrop:   { name: '空投补给', desc: '补给箱正在降落，去抢！' },
  reinforce: { name: '敌方增援', desc: '侧翼出现一支敌军小队！' },
  sand:      { name: '沙尘暴', desc: '能见度骤降：4 格外的敌人看不到你', zone: 0 },
  blizzard:  { name: '暴风雪', desc: '所有坦克移速 -25%', zone: 1 },
  meteor:    { name: '流星火雨', desc: '火球从天而降，敌我不分', zone: 2 },
  bombing:   { name: '轰炸机过境', desc: '一整排炸弹即将落下，注意红圈！' },
  surge:     { name: '能量涌动', desc: '冷却全部就绪，射速 +40%（8 秒）' },
};
function v4StartEvent() {
  const v = G.v4, p = G.p, z = Math.min(G.zone, 2);
  const ids = Object.keys(BATTLE_EVENTS).filter(k => BATTLE_EVENTS[k].zone == null || BATTLE_EVENTS[k].zone === z);
  const id = ids[Math.floor(Math.random() * ids.length)]; const E = BATTLE_EVENTS[id];
  v.evName = id; v.ev = { id, t: 0, dur: id === 'sand' || id === 'blizzard' ? 12 : id === 'meteor' ? 10 : id === 'surge' ? 8 : 2.5 };
  G.banner = { text: E.name, t: 1.6 }; v.msg = { t: E.name + '：' + E.desc, life: 3.5 }; SFX.play('warn');
  if (id === 'airdrop') {
    for (let g = 0; g < 30; g++) { const x = clamp(p.x + rnd(-T * 5, T * 5), 40, W - 40), y = clamp(p.y + rnd(-T * 5, T * 2), 40, W - 40); if (blockedRect(x - 16, y - 16, 32, 32, null)) continue; G.warns.push({ type: 'drop', x, y, r: 30, life: 1.8, max: 1.8, safe: true }); v.drop = { x, y, t: 1.8 }; break; }
  }
  if (id === 'reinforce') { const pts = G.spawnPts || [[24, 24], [W - 24, 24]]; const pool = ZONE_POOLS[z]; for (let k = 0; k < 3; k++) { const [x, y] = pts[(k + 1) % pts.length]; const e = spawnEnemy(G.rng.pick(pool), clamp(x + rnd(-20, 20), 24, W - 24), y, false); e.spawnT = 0.9 + k * 0.4; G.totalEnemies++; } }
  if (id === 'bombing') { const horiz = Math.random() < 0.5; const c = horiz ? clamp(p.y + rnd(-T, T), 30, W - 30) : clamp(p.x + rnd(-T, T), 30, W - 30); for (let k = 0; k < Math.ceil(W / 70); k++) { const a = 35 + k * 70; G.strikes.push({ x: horiz ? a : c, y: horiz ? c : a, t: 1.4 + k * 0.08, max: 1.4 + k * 0.08, dmg: 22, team: 'x' }); } }
  if (id === 'surge') { p.subCd = 0; p.abilCd = 0; p.turretCd = 0; p.odT = 8; }
}
function v4UpdateEvent(dt) {
  const v = G.v4, ev = v.ev; if (!ev) return; ev.t += dt; const p = G.p;
  if (v.drop) { v.drop.t -= dt; if (v.drop.t <= 0) { const d = v.drop; v.drop = null; addPart({ type: 'ring', x: d.x, y: d.y, life: 0.4, size: 40, color: '120,255,170' }); for (let k = 0; k < 10; k++) addPart({ type: 'spark', x: d.x, y: d.y, vx: rnd(-120, 120), vy: rnd(-120, 120), life: 0.4, color: '#bfffd0' }); G.pickups.push({ x: d.x - 10, y: d.y, kind: 'repair', v: 22, t: 0, life: 16 }, { x: d.x + 12, y: d.y, kind: 'gold', v: 20, t: 0, life: 16 }); G.tanks.push(mkTank({ x: d.x, y: d.y - 34 < 20 ? d.y + 34 : d.y - 34, team: 'n', kind: 'prop', ptype: 'crate', sprite: 'obj_crate', w: 40, drawSize: 44, hp: 10, maxHp: 10, noRotate: true })); } }
  if (ev.id === 'meteor') { v.metT = (v.metT || 0) - dt; if (v.metT <= 0) { v.metT = 0.55; const tg = Math.random() < 0.35 ? p : (G.tanks.filter(t => t.kind === 'enemy' && !t.dead)[0] || p); const x = clamp(tg.x + rnd(-T * 3, T * 3), 20, W - 20), y = clamp(tg.y + rnd(-T * 3, T * 3), 20, W - 20); G.lobs.push({ x0: x - 120, y0: y - 300, x1: x, y1: y, t: 0, dur: 1.2, dmg: 20, team: 'x', r: 40, noBreak: false, fire: 3, meteor: true }); G.warns.push({ type: 'circle', x, y, r: 40, life: 1.2, max: 1.2 }); } }
  if (ev.t >= ev.dur) { v.ev = null; v.metT = 0; }
}

// ---------------- 每帧更新 ----------------
(function () {
  const _upd = updateBattle;
  updateBattle = function (rawDt) {
    if (!G || G.paused) return;
    const v = G.v4; if (!v) return _upd(rawDt);
    if (v.hs > 0) { v.hs -= rawDt; return; }
    const dt = Math.min(rawDt, 1 / 30) * (G.slowT > 0 ? 0.35 : 1);
    const head = G.spawnQueue[0];
    if (!G.over) v4Pre(dt);
    _upd(rawDt);
    if (head && G.spawnQueue[0] !== head && head.waveStart && head.theme && G.t > 3) v.msg = { t: '敌方增援：' + head.theme, life: 2.2 };
    // 预警圈衰减（原本在渲染中，改为逻辑更新，保证无头模拟一致）
    for (const w of G.warns) w.life -= dt; G.warns = G.warns.filter(w => w.life > 0);
    if (v.msg) { v.msg.life -= rawDt; if (v.msg.life <= 0) v.msg = null; }
    v.lagHp += (G.p.hp - v.lagHp) * Math.min(1, rawDt * (G.p.hp < v.lagHp ? 2.2 : 8));
  };
})();
function v4PrePlayer(dt, bliz) { // 每名玩家各自的逐帧逻辑（v6 双人合作时对每个玩家分别调用）
  const v = G.v4, p = G.p, S = G.S, ch = Run.r.chassis, lv = S.abilLv || 0;
  if (p.dead) return;
  p.speed = (p.baseSpeed || p.speed) * bliz;
  if (S.bleed && p.hp > 1) p.hp = Math.max(1, p.hp - S.bleed * dt);
  if (p.odT > 0) p.odT -= dt; if (p.rapidT > 0) p.rapidT -= dt;
  // 底盘技能升级
  if (ch === 'light' && lv >= 1 && p.dashT > 0) { for (const e of G.tanks) if (e.team === 'e' && !e.dead && e.hittable && e.spawnT <= 0 && !(p.dashHit && p.dashHit.has(e)) && dist2(e.x, e.y, p.x, p.y) < 40 * 40) { (p.dashHit = p.dashHit || new Set()).add(e); G.arcs.push({ x1: p.x, y1: p.y, x2: e.x, y2: e.y, life: 0.2, max: 0.2 }); hurt(e, 18 * (1 + S.dmg), { team: 'p', chain: true }); } }
  if (ch === 'light' && lv >= 2 && p.dashT > 0 && p.dashT - dt <= 0) p.rapidT = 1.5;
  if (ch === 'heavy' && p.wasCharging && p.chargeT <= 0) { p.wasCharging = false; if (lv >= 1) { explode(p.x, p.y, 70, 24 * (1 + S.dmg), 'p', { noTerrain: true }); shake(8); v.hs = Math.max(v.hs, 0.06); } }
  if (ch === 'heavy' && lv >= 3 && p.chargeT > 0) { const fx = p.x + DX[p.dir] * 30, fy = p.y + DY[p.dir] * 30; for (const o of [-12, 0, 12]) { const i = cellIdx(fx + DY[p.dir] * o, fy + DX[p.dir] * o); if (i >= 0 && G.cells[i] === ST) destroyCell(i, 'p', true); } }
  if (ch === 'amphib') { if (p.stealthT > 0 && lv >= 2) healPlayer(4 * dt, true); if (p.wasStealth && p.stealthT <= 0) { p.wasStealth = false; if (lv >= 1) p.ambush = true; } }
}
function v4Pre(dt) {
  const v = G.v4, p = G.p, S = G.S, ch = Run.r.chassis, lv = S.abilLv || 0;
  // 预警攻击
  for (const o of v.tele) { o.t -= dt; if (o.follow && !o.follow.dead) { o.x = o.follow.x; o.y = o.follow.y; if (o.warn) { o.warn.x = o.x; o.warn.y = o.y; } } if (o.t <= 0) { o.done = true; o.fire && o.fire(); } }
  if (v.tele.length) v.tele = v.tele.filter(o => !o.done);
  // 连杀计时
  if (v.streakT > 0) { v.streakT -= dt; if (v.streakT <= 0) v.streak = 0; }
  // 流场
  v.flowT -= dt; if (v.flowT <= 0) flowRefresh(false);
  // 速度修正：暴风雪 / 焦土减速
  const bliz = v.ev && v.ev.id === 'blizzard' ? 0.75 : 1;
  v4PrePlayer(dt, bliz);
  for (const e of G.tanks) if (e.kind === 'enemy' && !e.dead && e.baseSpeed) { let m = bliz; if (S.scorchSlow) { const i = cellOfTank(e); if (i >= 0 && G.fire[i] > 0 && G.fireTeam[i] === 1) m *= 0.65; } e.speed = e.baseSpeed * m; if (e.retreatT > 0) e.retreatT -= dt; else if (!e.retreated && e.role === 'tank' && e.hp < e.maxHp * 0.35 && !e.elite) { e.retreated = true; e.retreatT = 2.2; } }
  // 诅咒：流血 / 亡命 / 超频
  if (S.noPickHeal) for (const k of G.pickups) if (k.kind === 'repair') { k.kind = 'gold'; k.v = 6; }
  // 联动：堡垒军团重建炮塔
  if (S.legionRebuild && !G.tanks.some(t => t.kind === 'turret' && !t.dead)) { v.legT += dt; if (v.legT > 10) { v.legT = 0; if (addTurret(p.x - DX[p.dir] * 46, p.y - DY[p.dir] * 46) || addTurret(p.x + 46, p.y) || addTurret(p.x - 46, p.y)) popText(p.x, p.y - 30, '炮塔重建', '#ffd34d'); } }
  // 进化：雷暴核心僚机放电
  if (S.evoStorm) { v.stT = (v.stT || 0) - dt; if (v.stT <= 0) { v.stT = 1.2; for (const w of G.wings) { const f = nearestFoe(w.x, w.y, 'p', T * 3); if (f) { G.arcs.push({ x1: w.x, y1: w.y, x2: f.x, y2: f.y, life: 0.2, max: 0.2 }); hurt(f, 8 * (1 + S.dmg), { team: 'p', chain: true }); } } } }
  // 地震榴弹
  if (S.evoQuake) for (const l of G.lobs) if (l.quake && !l.dead && l.t + dt >= l.dur) { l.dead = true; explode(l.x1, l.y1, 69, l.dmg, 'p', { steel: true, fire: S.burn ? 3 : 0 }); shake(6); for (const e of G.tanks) if (e.team === 'e' && !e.dead && e.kind === 'enemy' && dist2(e.x, e.y, l.x1, l.y1) < 80 * 80) e.stun = Math.max(e.stun, 1); }
  if (S.evoQuake) G.lobs = G.lobs.filter(l => !l.dead);
  // 悬赏（非歼灭模式）
  if (v.bountyT > 0) { v.bountyT -= dt; if (v.bountyT <= 0 && v.bounty && !v.bounty.spawned) { const pts = G.spawnPts || [[W / 2, 24]]; const [x, y] = pts[Math.floor(Math.random() * pts.length)]; spawnEnemy(v.bounty.type, x, y, 'bounty'); } }
  // 战中事件
  if (v.evT > 0) { v.evT -= dt; if (v.evT <= 0) v4StartEvent(); }
  v4UpdateEvent(dt);
  // 护送：受阻 / 碾压 / 伏击
  const tr = G.truck;
  if (tr && !tr.dead) {
    const block = G.tanks.some(e => e.kind === 'enemy' && !e.dead && e.spawnT <= 0 && dist2(e.x, e.y, tr.x, tr.y) < (T * V4.truckHaltR) ** 2);
    tr.blocked = block; tr.speed = block ? 0 : tr.baseSpeed;
    for (const e of G.tanks) if (e.kind === 'enemy' && !e.dead && e.spawnT <= 0 && Math.abs(e.x - tr.x) < 34 && e.y < tr.y && tr.y - e.y < 46) hurt(e, V4.truckCrush * dt, { team: 'p', dot: true });
    if (v.cps.length && G.progress >= v.cps[0]) { v.cps.shift(); G.banner = { text: '伏击！', t: 1.4 }; v.msg = { t: '补给车遭遇伏击：清除前方敌人', life: 2.5 }; SFX.play('warn'); const pool = ZONE_POOLS[Math.min(G.zone, 2)]; for (let k = 0; k < 3; k++) { const x = clamp(tr.x + (k - 1) * T * 2.5, 30, W - 30), y = clamp(tr.y - T * 5, 30, W - 30); if (blockedRect(x - 19, y - 19, 38, 38, null)) continue; const e = spawnEnemy(G.rng.pick(pool), x, y, false); e.spawnT = 1.2; e.tgt = 'truck'; G.totalEnemies++; } }
  }
  // 据点争夺
  if (G.caps && G.spawnQueue.length < 2) for (let k = 0; k < 2; k++) G.spawnQueue.push({ type: G.rng.pick(ZONE_POOLS[Math.min(G.zone, 2)]), elite: false });
  if (G.caps) {
    let owned = 0;
    for (const c of G.caps) {
      const inP = rectHit(p.x - 10, p.y - 10, 20, 20, c.x, c.y, c.w, c.h) && !p.dead;
      const inE = G.tanks.some(t => t.team === 'e' && t.kind === 'enemy' && !t.dead && t.spawnT <= 0 && rectHit(t.x - 10, t.y - 10, 20, 20, c.x, c.y, c.w, c.h));
      c.cont = inP && inE; c.inP = inP;
      if (inP && !inE) c.own = Math.min(1, c.own + dt / V4.capTime); else if (inE && !inP) c.own = Math.max(0, c.own - dt / V4.capLose);
      if (c.own >= 1) owned++;
    }
    G.capOwned = owned; G.capIn = G.caps.some(c => c.inP);
    G.progress = Math.min(1, G.progress + dt * owned / 3 / V4.capFull);
    if (G.progress >= 1 && !G.over) endBattle(true);
  }
}
