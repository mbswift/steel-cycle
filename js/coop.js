'use strict';
// ===== v6：双人合作核心（本地同屏 / 联机房主权威）=====
// 设计：引擎仍以单人 G.p / G.S / Run.r / Input 为中心；双人时按玩家"切换上下文"逐个执行玩家逻辑。
// 共享：路线、金币（共用钱包）、战区、事件；独立：底盘、主炮、副武器、改装等级、模块、进化、技能等级、生命值。
BAL.coop = Object.assign({ enemyHp: 1.6, bossHp: 1.7, maxAlive: 1, reviveTime: 2.5, reviveR: 64, reviveHp: 0.35, endHp: 0.25 }, BAL.coop || {});
const COOP_PER = new Set(['chassis', 'main', 'sub', 'hp', 'maxHpBonus', 'modules', 'wlv', 'evo', 'abil']);
const P2KEYS = {
  dir: { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 },
  fire: ['Numpad1', 'Enter', 'NumpadEnter'], sub: ['Numpad2', 'Quote'], abil: ['Numpad3', 'Semicolon'],
  dodge: ['Numpad0', 'ShiftRight'], turret: ['Numpad4', 'BracketRight'],
};
const INPUT_KEYS = ['dirStack', 'fire', 'sub', 'abil', 'turret', 'dodge', 'touchDir', 'touchFire', 'padDir', 'padFire', 'fireBufT', 'dodgeBufT'];
function mkInput() { return { held: new Set(), dirStack: [], fire: false, sub: false, abil: false, turret: false, dodge: false, touchDir: -1, touchFire: false, padDir: -1, padFire: false, fireBufT: 0, dodgeBufT: 0 }; }

const Coop = {
  on: false, mode: null, role: 'host', // mode: 'local' | 'online'；role: 'host' | 'guest'
  p1run: null, p2own: null, p2run: null, in2: mkInput(), stack: [], cache: [{}, {}],
  shopFor: 0, evFor: 0, rwStage: 0, lastRw: null, lastTier: 1,
  act() { return this.on && G && G.players; },
  cur() { return this.stack.length ? this.stack[this.stack.length - 1] : 0; },
  label(pi) { if (this.mode === 'online') return pi ? '队员' : '房主'; return 'P' + (pi + 1); },
  makeOwn(o, rank) {
    const ch = CHASSIS[o.chassis]; const rm = rankMods(rank || 0); const hp = Math.round(ch.hp * rm.startHp);
    return { chassis: o.chassis, main: o.main, sub: o.sub, hp, maxHpBonus: hp - ch.hp, modules: [], wlv: { main: 0, sub: 0 }, evo: null, abil: 0 };
  },
  makeProxy(own) {
    const C = this;
    return new Proxy(own, {
      get(t, k) { return COOP_PER.has(k) ? t[k] : (C.p1run ? C.p1run[k] : undefined); },
      set(t, k, v) { if (COOP_PER.has(k)) t[k] = v; else if (C.p1run) C.p1run[k] = v; return true; },
      has(t, k) { return COOP_PER.has(k) ? k in t : !!C.p1run && k in C.p1run; },
    });
  },
  // 开始一局双人合作：o = { mode, rank, p1:{chassis,main,sub}, p2:{...}, seed }
  startRun(o) {
    this.end(true);
    this.on = true; this.mode = o.mode; this.role = 'host';
    const RS = Run.saved; const clr = RS && RS.clear; if (RS) RS.clear = () => { }; // 合作局不影响单人存档
    try { Run.start({ chassis: o.p1.chassis, main: o.p1.main, sub: o.p1.sub, rank: o.rank || 0, seed: o.seed }); } finally { if (RS) RS.clear = clr; }
    this.p1run = Run.r; Run.r.coop = o.mode;
    this.p2own = this.makeOwn(o.p2, o.rank); this.p2run = this.makeProxy(this.p2own);
    this.cache = [{}, {}]; this.shopFor = 0; this.evFor = 0; this.rwStage = 0; this.lastRw = null;
    this.in2 = mkInput();
  },
  end(quiet) {
    if (this.on && G && G.players) { const p1 = G.players[0]; G.players = null; if (p1) { G.p = p1; G.S = p1.S; G.wings = p1.wings || G.wings; } }
    if (this.on && this.p1run && Run.r !== this.p1run && !this.stack.length) Run.r = this.p1run;
    this.on = false; this.mode = null; this.p2own = null; this.p2run = null; this.p1run = null; this.stack = [];
    document.body.classList.remove('coop', 'coop-local', 'coop-online');
  },
  // ---- 上下文切换（可重入）----
  ctx(pi, fn) {
    if (!this.on || pi == null || !this.p2run) return fn();
    const pl = G && G.players ? G.players[pi] : null;
    const sv = { r: Run.r, st: Run._stats, sk: Run._statsKey, v4k: Run._v4k, p: G && G.p, S: G && G.S, wings: G && G.wings, pi: this.cur() };
    const prevCache = this.cache[sv.pi];
    prevCache.st = Run._stats; prevCache.sk = Run._statsKey; prevCache.v4k = Run._v4k;
    const c = this.cache[pi];
    Run.r = pi === 1 ? this.p2run : this.p1run; Run._stats = c.st || null; Run._statsKey = c.sk; Run._v4k = c.v4k || '';
    let inSave = null;
    if (pl) { G.p = pl; G.S = pl.S || G.S; G.wings = pl.wings || (pl.wings = []); }
    if (pi === 1 && sv.pi !== 1) { inSave = {}; for (const k of INPUT_KEYS) { inSave[k] = Input[k]; Input[k] = this.in2[k]; } }
    this.stack.push(pi);
    try { return fn(); }
    finally {
      this.stack.pop();
      c.st = Run._stats; c.sk = Run._statsKey; c.v4k = Run._v4k;
      const mine = G ? G.wings : null; if (pl) pl.wings = mine;
      if (inSave) { for (const k of INPUT_KEYS) { this.in2[k] = Input[k]; Input[k] = inSave[k]; } }
      Run.r = sv.r; Run._stats = prevCache.st; Run._statsKey = prevCache.sk; Run._v4k = prevCache.v4k;
      if (G && sv.p) { G.p = sv.p; G.S = sv.S; }
      if (G && pl) {
        if (!this.stack.length && G.players) G.wings = [].concat(...G.players.map(q => q.wings || []));
        else if (sv.p === pl) G.wings = mine;
        else G.wings = (sv.p && sv.p.pi != null && sv.p.wings) ? sv.p.wings : sv.wings;
      }
    }
  },
  // 给弹窗内所有按钮绑定玩家上下文（商店、奖励、事件等直接复用单人界面）
  bindModal(pi, post) {
    const box = $('#modal-box'); if (!box) return;
    box.querySelectorAll('*').forEach(e => {
      const f = e.onclick; if (!f || f._coop) return;
      const g = function (ev) { return Coop.ctx(pi, () => { const r = f.call(this, ev); if (post) post(); return r; }); }; g._coop = true; e.onclick = g;
    });
  },
  alive() { return G && G.players ? G.players.filter(p => !p.dead && !p.gone) : []; },
  nearest(e) {
    let best = null, bd = 1e18;
    for (const p of G.players) { if (p.dead || p.gone) continue; let d = dist2(e.x, e.y, p.x, p.y); if (p.hidden) d *= 9; if (d < bd) { bd = d; best = p; } }
    return best ? best.pi : 0;
  },
  anchor() {
    const al = this.alive(); if (!al.length) return 0; if (al.length === 1) return al[0].pi;
    let o = null;
    if (G.truck && !G.truck.dead) o = G.truck; else if (G.capture) o = { x: G.capture.x + G.capture.w / 2, y: G.capture.y + G.capture.h / 2 };
    else if (G.caps && G.caps.length) { let best = null, bd = 1e18; for (const p of al) for (const c of G.caps) { const d = dist2(p.x, p.y, c.x + c.w / 2, c.y + c.h / 2); if (d < bd) { bd = d; best = p; } } return best.pi; }
    if (!o) return al[0].pi;
    return al.reduce((a, b) => dist2(a.x, a.y, o.x, o.y) <= dist2(b.x, b.y, o.x, o.y) ? a : b).pi;
  },
  bossFocus() { const al = this.alive(); if (!al.length) return 0; if (al.length === 1) return al[0].pi; return al[Math.floor(G.t / 6) % al.length].pi; },

  // ---- 战斗搭建 ----
  setupBattle() {
    const p1 = G.p; p1.pi = 0; p1.S = G.S; p1.wings = G.wings;
    const own = this.p2own; if (!own) return;
    const p2 = this.ctx(1, () => {
      const S2 = Run.stats(); const ch = CHASSIS[Run.r.chassis];
      const t = mkTank({ x: p1.x + 4 * T, y: p1.y, dir: 0, team: 'p', kind: 'player', sprite: ch.sprite, w: 38, hp: Run.r.hp, maxHp: Run.maxHp(), speed: ch.speed * (1 + S2.speed) });
      t.amphib = Run.r.chassis === 'amphib'; t.crush = Run.r.chassis === 'heavy' || S2.crush;
      t.subCd = 0; t.abilCd = 0; t.turretCd = 0; t.invT = 1.2; t.shieldT = 0; t.stealthT = 0; t.dashT = 0; t.dodgeT = 0; t.dodgeCd = 0; t.chargeT = 0; t.hidden = false; t.lastShot = -9; t.slowT = 0;
      t.baseSpeed = t.speed; t.S = S2; t.pi = 1; t.wings = [];
      for (let i = 0; i < S2.wingmen; i++) t.wings.push({ x: t.x, y: t.y + 30, dir: 0, cd: 0.5 + i * 0.2, idx: i, bob: Math.random() * 6 });
      return t;
    });
    // 找一个空位
    const spots = [[4, 0], [-4, 0], [2, 0], [0, -2], [-2, 0], [4, -2], [-4, -2], [2, -2], [0, -4], [6, 0]];
    for (const [dx, dy] of spots) { const x = clamp(p1.x + dx * T / 2 * 2 / 2 * 1, 24, W - 24), y = clamp(p1.y + dy * T / 2, 24, W - 24); const h = 19; if (!blockedRect(x - h, y - h, 38, 38, p2) && !tankCollide(p2, x, y)) { p2.x = x; p2.y = y; break; } }
    G.players = [p1, p2]; G.tanks.push(p2);
    if (p2.S.startTurret) this.ctx(1, () => addTurret(p2.x + 48, p2.y));
    if (p2.hp <= 0) { p2.hp = 1; }
    // 双人：敌人血量提升
    const f = BAL.coop.enemyHp, fb = BAL.coop.bossHp;
    G.enemyHpMul *= f; G.maxAlive += BAL.coop.maxAlive;
    for (const t of G.tanks) if (t.team === 'e' && (t.kind === 'boss' || t.kind === 'enemy')) { const m = t.kind === 'boss' ? fb : f; t.hp *= m; t.maxHp *= m; if (t.eShieldMax) { t.eShieldMax *= m; t.eShield *= m; } }
    if (G.boss && G.boss.maxTotal) G.boss.maxTotal *= fb;
    G.wings = [].concat(p1.wings, p2.wings);
    if (G.v4) G.v4.lagHp = p1.hp;
  },
  onDown(p) {
    p.revT = 0; popText(p.x, p.y - 34, this.label(p.pi) + ' 倒地！', '#ff7a5a', true); SFX.play('lose');
    if (typeof Net !== 'undefined' && Net.isHost && Net.isHost()) Net.event('down', { pi: p.pi });
  },
  reviveTick(dt) {
    if (!G || G.over || !G.players) return; const B = BAL.coop;
    for (const p of G.players) {
      if (!p.dead || p.gone) continue;
      const mate = G.players.find(q => q !== p && !q.dead && !q.gone); if (!mate) continue;
      const near = dist(p.x, p.y, mate.x, mate.y) < B.reviveR;
      p.revT = clamp((p.revT || 0) + (near ? dt : -dt * 0.5), 0, B.reviveTime);
      if (p.revT >= B.reviveTime) {
        p.dead = false; p.hp = Math.max(1, Math.round(p.maxHp * B.reviveHp)); p.invT = 2; p.revT = 0;
        popText(p.x, p.y - 34, this.label(p.pi) + ' 已救起', '#6dff9b', true); addPart({ type: 'ring', x: p.x, y: p.y, life: 0.5, size: 56, color: '110,255,150' }); SFX.play('pick');
      }
    }
  },
  dropP2(msg) { // 联机掉线：房主继续单人
    if (!this.on) return;
    if (G && G.players) {
      const p2 = G.players[1]; if (p2) { p2.gone = true; p2.dead = true; G.tanks = G.tanks.filter(t => t !== p2); G.tanks = G.tanks.filter(t => !(t.kind === 'turret' && t.pi === 1)); }
      const p1 = G.players[0]; G.wings = p1.wings || []; G.players = null; G.p = p1; G.S = p1.S;
      this.end(true);
      if (p1.dead && !G.over) endBattle(false, 'dead');
    } else this.end(true);
    if (msg) UI.toast(msg, 4000);
  },
};

// ---------------- 引擎包装 ----------------
(function () {
  const _sb = startBattle;
  startBattle = function (cfg) { _sb(cfg); if (Coop.on && Coop.p2own) Coop.setupBattle(); else if (G) G.players = null; };
  const _up = updatePlayer;
  updatePlayer = function (dt) { if (!Coop.act()) return _up(dt); for (const pl of G.players) { if (pl.gone || G.over) continue; Coop.ctx(pl.pi, () => _up(dt)); } };
  const _ua = updateAllies;
  updateAllies = function (dt) {
    if (!Coop.act()) return _ua(dt);
    for (const pl of G.players) {
      if (pl.gone) continue;
      const masked = G.tanks.filter(t => t.kind === 'turret' && (t.pi || 0) !== pl.pi); masked.forEach(t => t.kind = '_turret');
      try { Coop.ctx(pl.pi, () => { if (pl.dead) { const S = G.S; G.S = Object.assign({}, S, { auraZap: 0 }); try { _ua(dt); } finally { G.S = S; } } else _ua(dt); }); }
      finally { masked.forEach(t => t.kind = 'turret'); }
    }
  };
  const _at = addTurret;
  addTurret = function (x, y) { const ok = _at(x, y); if (ok && Coop.act()) { const t = G.tanks[G.tanks.length - 1]; if (t && t.kind === 'turret') t.pi = G.p.pi || 0; } return ok; };
  const _hurt = hurt;
  hurt = function (t, dmg, o) { if (t && t.kind === 'player' && t.pi != null && Coop.act() && Coop.cur() !== t.pi) return Coop.ctx(t.pi, () => _hurt(t, dmg, o)); return _hurt(t, dmg, o); };
  const _hp = hurtPlayer;
  hurtPlayer = function (dmg, o) { if (Coop.act() && G.p && G.p.pi != null && Coop.cur() !== G.p.pi) return Coop.ctx(G.p.pi, () => _hp(dmg, o)); return _hp(dmg, o); };
  const _ue = updateEnemy;
  updateEnemy = function (e, dt) { if (!Coop.act()) return _ue(e, dt); return Coop.ctx(Coop.nearest(e), () => _ue(e, dt)); };
  const _bu = Bosses.update;
  Bosses.update = function (dt) { if (!Coop.act()) return _bu.call(this, dt); return Coop.ctx(Coop.bossFocus(), () => _bu.call(this, dt)); };
  const _eb = endBattle;
  endBattle = function (win, reason) {
    if (Coop.act() && !win && reason === 'dead' && !G.over) { const al = Coop.alive(); if (al.length) { if (G.p && G.p.dead) Coop.onDown(G.p); return; } }
    return _eb(win, reason);
  };
  const _um = updateMisc;
  updateMisc = function (dt) {
    if (!Coop.act()) return _um(dt);
    const a = Coop.anchor(); Coop.ctx(a, () => _um(dt));
    for (const pl of G.players) {
      if (pl.pi === a || pl.dead || pl.gone || G.over) continue;
      Coop.ctx(pl.pi, () => {
        for (const k of G.pickups) k.t -= dt; updatePlayerPickups(dt); updatePlayerLava(dt);
        if (G.truck && !G.truck.dead && !G.truck.moving && !G.truck.blocked && dist(G.truck.x, G.truck.y, pl.x, pl.y) < T * 4.5) { const tr = G.truck; const m = moveTank(tr, 0, tr.speed * dt); tr.moving = m > 0; }
      });
    }
  };
  if (typeof v4Pre === 'function') {
    const _vp = v4Pre;
    v4Pre = function (dt) {
      if (!Coop.act()) return _vp(dt);
      const a = Coop.anchor(); Coop.ctx(a, () => _vp(dt));
      const v = G.v4; const bliz = v && v.ev && v.ev.id === 'blizzard' ? 0.75 : 1;
      for (const pl of G.players) {
        if (pl.pi === a || pl.dead || pl.gone) continue;
        Coop.ctx(pl.pi, () => {
          v4PrePlayer(dt, bliz);
          if (G.caps) for (const c of G.caps) { const inP = rectHit(pl.x - 10, pl.y - 10, 20, 20, c.x, c.y, c.w, c.h); if (inP && !c.inP && !c.cont) { const inE = G.tanks.some(t => t.team === 'e' && t.kind === 'enemy' && !t.dead && t.spawnT <= 0 && rectHit(t.x - 10, t.y - 10, 20, 20, c.x, c.y, c.w, c.h)); if (!inE) c.own = Math.min(1, c.own + dt / V4.capTime); c.inP = true; } }
          if (G.capture && !G.capIn && rectHit(pl.x - 10, pl.y - 10, 20, 20, G.capture.x, G.capture.y, G.capture.w, G.capture.h)) G.capIn = true;
        });
      }
    };
  }
  const _ub = updateBullets;
  updateBullets = function (dt) {
    _ub(dt);
    if (!Coop.act()) return;
    for (const pl of G.players) if (pl.pi !== 0 && !pl.dead && !pl.gone) Coop.ctx(pl.pi, () => shieldIntercept());
  };
  const _ubt = updateBattle;
  updateBattle = function (rawDt) { _ubt(rawDt); if (Coop.act() && !G.paused) Coop.reviveTick(Math.min(rawDt, 1 / 30)); };

  // 视野：本地同屏双人显示整张地图
  const _rs = Battle.resize;
  Battle.resize = function () {
    _rs.call(this);
    if (Coop.on && Coop.mode === 'local' && this.canvas) {
      const cv = this.canvas; const dpr = Math.min(2, window.devicePixelRatio || 1); const r = cv.getBoundingClientRect();
      this.VW = W; const px = Math.max(300, Math.round((r.width || W) * dpr)); this.k = px / this.VW; cv.width = cv.height = px;
      this.staticCv = document.createElement('canvas'); this.staticCv.width = this.staticCv.height = Math.ceil(W * this.k);
      if (G) { G.dirty = true; this.clampCam(); } this.vignette = null; this.miniCv = null;
    }
  };
  // 玩家标识 / 倒地残骸
  const _dt = Battle.drawTank;
  Battle.drawTank = function (ctx, tk) {
    if (!(Coop.on || (G && G.netView)) || tk.kind !== 'player' || tk.pi == null) return _dt.call(this, ctx, tk);
    const col = tk.pi === 0 ? '#ffd34d' : '#5ee0ff';
    if (tk.dead) {
      if (tk.gone) return;
      const img = IMG[tk.sprite]; const t = G.t;
      ctx.save(); ctx.globalAlpha = 0.55; ctx.translate(tk.x, tk.y); ctx.rotate(tk.dir * Math.PI / 2); if (img) ctx.drawImage(img, -30, -30, 60, 60); ctx.globalAlpha = 0.5; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0, 0, 24, 0, 7); ctx.fill(); ctx.restore();
      const f = (tk.revT || 0) / BAL.coop.reviveTime;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.arc(tk.x, tk.y, 30, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#6dff9b'; ctx.beginPath(); ctx.arc(tk.x, tk.y, 30, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(255,90,90,${0.5 + 0.4 * Math.sin(t * 6)})`; ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tk.x, tk.y, BAL.coop.reviveR, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; const txt = Coop.label(tk.pi) + ' 倒地 · 靠近救援'; ctx.strokeText(txt, tk.x, tk.y - 36); ctx.fillStyle = '#ffb0a0'; ctx.fillText(txt, tk.x, tk.y - 36);
      return;
    }
    // 底部彩色环区分玩家
    ctx.strokeStyle = col; ctx.globalAlpha = 0.75; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(tk.x, tk.y + 4, 27, 22, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    _dt.call(this, ctx, tk);
    const lb = Coop.on && Coop.mode === 'local' ? Coop.label(tk.pi) : (tk.pi === Net.myPi() ? '你' : '队友');
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(lb, tk.x, tk.y - 34); ctx.fillStyle = col; ctx.fillText(lb, tk.x, tk.y - 34);
    const w = 34, y = tk.y - 30; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(tk.x - w / 2 - 1, y - 1, w + 2, 5); ctx.fillStyle = col; ctx.fillRect(tk.x - w / 2, y, w * Math.max(0, tk.hp / tk.maxHp), 3);
  };
})();

// ---------------- 局（Run）层包装 ----------------
(function () {
  const _save = Run.saveRun;
  Run.saveRun = function (pd) { if (Coop.on || (typeof Net !== 'undefined' && Net.role === 'guest')) return false; return _save.call(this, pd); };
  const _rc = Run.rewardChoices;
  Run.rewardChoices = function (tier) { if (!Coop.stack.length) Coop.lastTier = tier; return _rc.call(this, tier); };
  const _obe = Run.onBattleEnd;
  Run.onBattleEnd = function (res, info) {
    if (!Coop.on || !G || !G.players) return _obe.call(this, res, info);
    const pls = G.players; const allDead = pls.every(p => p.dead || p.gone);
    for (const p of pls) { if (p.gone) continue; if (p.dead && !allDead) p.hp = Math.max(1, Math.round(p.maxHp * BAL.coop.endHp)); if (allDead) p.hp = 0; }
    Coop.p1run.hp = Math.max(0, pls[0].hp); if (pls[1] && !pls[1].gone && Coop.p2own) Coop.p2own.hp = Math.max(0, pls[1].hp);
    if (Coop.p2own) {
      if (!res.win && !allDead) Coop.ctx(1, () => Run.hurt(BAL.econ.lossHp));
      if (res.win) Coop.ctx(1, () => { const S2 = Run.stats(); if (S2.postHeal) Run.heal(S2.postHeal); });
    }
    return _obe.call(this, res, info);
  };
  // 奖励：P1 选完后轮到 P2（本地）；联机由 Net 处理
  const _sr = UI.showReward;
  UI.showReward = function (cards, info) {
    if (Coop.on && Coop.p2run && !Coop.stack.length && Coop.rwStage === 0) Coop.lastRw = { tier: Coop.lastTier, info: Object.assign({}, info) };
    const r = _sr.call(this, cards, info);
    if (Coop.on && Coop.p2run) {
      const pi = Coop.cur(); const h = $('#modal-box h2');
      if (h) h.insertAdjacentHTML('afterbegin', `<span class="ptag p${pi + 1}">${Coop.label(pi)}</span>`);
      const sub = $('#modal-box .subt'); if (sub) sub.textContent = `${Coop.label(pi)} 选择一项战利品（三选一）` + (Coop.mode === 'local' && pi === 0 ? ' · 之后轮到 P2' : '');
    }
    if (typeof Net !== 'undefined' && Net.isHost() && Coop.on && !Coop.stack.length) Net.onHostReward(cards, info);
    return r;
  };
  const _ar = Run.afterReward;
  Run.afterReward = function () {
    if (Coop.on && Coop.p2run && Coop.mode === 'local' && Coop.rwStage === 0 && Coop.lastRw) {
      Coop.rwStage = 1; const lr = Coop.lastRw;
      const cards = Coop.ctx(1, () => Run.rewardChoices(lr.tier));
      const info = Object.assign({}, lr.info, { unlocks: [], heal: 0 });
      Coop.ctx(1, () => UI.showReward(cards, info)); Coop.bindModal(1); Coop._p2cards = cards;
      return;
    }
    if (Coop.on && Coop.mode === 'online' && typeof Net !== 'undefined' && Net.isHost() && Net.waitGuestReward()) return;
    Coop.rwStage = 0; Coop.lastRw = null;
    const n = this.curNode; const bossClear = Coop.on && Coop.p2run && n && n.type === 'boss';
    const r = _ar.call(this);
    if (bossClear) Coop.ctx(1, () => this.heal(Math.round(this.maxHp() * BAL.heal.zoneClear)));
    if (bossClear) UI.statusbar();
    return r;
  };
  // 商店：选择为谁购买（共享钱包）
  const _rsh = UI.renderShop;
  UI.renderShop = function () {
    if (!Coop.on || !Coop.p2run || Coop.stack.length) return _rsh.call(this);
    const pi = Coop.mode === 'online' ? 0 : Coop.shopFor;
    Coop.ctx(pi, () => _rsh.call(this)); Coop.bindModal(pi);
    if (Coop.mode === 'local') {
      const sub = $('#modal-box .subt');
      if (sub) sub.insertAdjacentHTML('afterend', `<div class="buyfor">为谁购买：${[0, 1].map(i => `<button class="btn sm ${i === pi ? 'primary' : ''}" data-for="${i}">${Coop.label(i)} · ${CHASSIS[i ? Coop.p2own.chassis : Coop.p1run.chassis].name}</button>`).join('')}<small>金币共用</small></div>`);
      $$('[data-for]').forEach(b => b.onclick = () => { Coop.shopFor = +b.dataset.for; SFX.play('ui'); UI.renderShop(); });
    }
    if (typeof Net !== 'undefined' && Net.isHost()) Net.pushShop();
  };
  const _rp = UI.removePicker;
  UI.removePicker = function () { if (!Coop.on || !Coop.p2run || Coop.stack.length) return _rp.call(this); const pi = Coop.mode === 'online' ? 0 : Coop.shopFor; Coop.ctx(pi, () => _rp.call(this)); Coop.bindModal(pi); };
  // 事件：选择由谁承担
  const _se = UI.showEvent;
  UI.showEvent = function (ev) {
    if (!Coop.on || !Coop.p2run || Coop.stack.length) return _se.call(this, ev);
    const pi = Coop.evFor || 0; Coop._ev = ev;
    Coop.ctx(pi, () => _se.call(this, ev));
    Coop.bindModal(pi, () => { if (Run.r.hp <= 0) Run.r.hp = 1; $$('.evfor').forEach(x => x.remove()); if (typeof Net !== 'undefined' && Net.isHost()) { Net.pushRun(); Net.pushModal('event'); } });
    const box = $('#modal-box .event-box > div');
    if (box) box.insertAdjacentHTML('beforeend', `<div class="buyfor evfor">由谁承担：${[0, 1].map(i => `<button class="btn sm ${i === pi ? 'primary' : ''}" data-evf="${i}">${Coop.label(i)} · ❤ ${Math.ceil(i ? Coop.p2own.hp : Coop.p1run.hp)}</button>`).join('')}</div>`);
    $$('[data-evf]').forEach(b => b.onclick = () => { Coop.evFor = +b.dataset.evf; SFX.play('ui'); UI.showEvent(ev); });
    if (typeof Net !== 'undefined' && Net.isHost()) Net.pushModal('event');
  };
  // 营地：同一选择对两人都生效
  const _rest = UI.showRest;
  UI.showRest = function () {
    const r = _rest.call(this);
    if (!Coop.on || !Coop.p2run) return r;
    $$('#modal-box .choices .btn').forEach(btn => {
      const f = btn.onclick; if (!f) return; const i = +btn.dataset.i;
      btn.onclick = function (ev) {
        const o1 = Run.restOptions()[i]; const id = o1 && o1.id;
        f.call(this, ev);
        let res2 = '';
        Coop.ctx(1, () => { const o = Run.restOptions().find(x => x.id === id) || (id === 'abil' || id === 'train' ? Run.restOptions().find(x => x.id === 'abil' || x.id === 'train') : null); if (o && o.ok) { res2 = o.f(); Run._stats = null; } else res2 = '无需此项'; });
        const rr = $('#ev-res .result'); if (rr) rr.innerHTML = `<b>${Coop.label(0)}：</b>${rr.innerHTML}<br><b>${Coop.label(1)}：</b>${res2}`;
        UI.statusbar(); UI.buildPanel();
        if (typeof Net !== 'undefined' && Net.isHost()) { Net.pushRun(); Net.pushModal('rest'); }
      };
    });
    if (typeof Net !== 'undefined' && Net.isHost()) Net.pushModal('rest');
    return r;
  };
  // 合作局不影响单人存档
  const _go = Run.gameOver;
  Run.gameOver = function (win, unlocks) {
    if (!Coop.on) return _go.call(this, win, unlocks);
    const RS = Run.saved; const clr = RS.clear; RS.clear = () => { };
    try { return _go.call(this, win, unlocks); } finally { RS.clear = clr; }
  };
  const _ov = UI.showOver;
  UI.showOver = function (win, score) {
    const coop = Coop.on ? Coop.mode : null; const r = _ov.call(this, win, score);
    if (coop) {
      const h = $('#modal-box h2'); if (h) h.insertAdjacentHTML('afterbegin', `<span class="ptag coop">${coop === 'local' ? '本地双人' : '联机合作'}</span>`);
      if (typeof Net !== 'undefined' && Net.isHost()) Net.send({ t: 'over', win, score });
      const again = $('#ov-again'); if (again) { again.textContent = '返回多人大厅'; again.onclick = () => { const m = coop; Coop.end(); if (typeof Net !== 'undefined') Net.close(true); UI.fade(() => { UI.showTitle(); UI.showMulti(m === 'local' ? 'local' : null); }); }; }
      const tt = $('#ov-title'); if (tt) { const f = tt.onclick; tt.onclick = () => { Coop.end(); if (typeof Net !== 'undefined') Net.close(true); f(); }; }
    }
    return r;
  };
  // 构筑面板 / 状态栏：双人信息
  const _sb = UI.statusbar;
  UI.statusbar = function () {
    const r = _sb.apply(this, arguments);
    if (Coop.on && Coop.p2own && !Coop.stack.length) {
      const o = Coop.p2own; const mh = Coop.ctx(1, () => Run.maxHp());
      const hp = $('#statusbar .sb-hp'); if (hp) hp.insertAdjacentHTML('afterend', `<span class="sb-hp sb-p2"><b class="ptag p2">${Coop.label(1)}</b> <span class="bar"><i style="width:${o.hp / mh * 100}%"></i></span> ${Math.ceil(o.hp)}/${mh}</span>`);
      const h1 = $('#statusbar .sb-hp'); if (h1 && !h1.querySelector('.ptag')) h1.insertAdjacentHTML('afterbegin', `<b class="ptag p1">${Coop.label(0)}</b> `);
    }
    return r;
  };
  const _bp = UI.buildPanel;
  UI.buildPanel = function () {
    if (!Coop.on || !Coop.p2own || Coop.stack.length) return _bp.apply(this, arguments);
    const pi = Coop.viewFor || 0; Coop.ctx(pi, () => _bp.apply(this, arguments));
    const b = $('#build'); if (b) b.insertAdjacentHTML('afterbegin', `<div class="buyfor viewfor">${[0, 1].map(i => `<button class="btn sm ${i === pi ? 'primary' : ''}" data-vf="${i}">${Coop.label(i)} 构筑</button>`).join('')}</div>`);
    $$('[data-vf]').forEach(x => x.onclick = () => { Coop.viewFor = +x.dataset.vf; UI.buildPanel(); });
    if (Coop.mode === 'local') { const k = $('#build .keys'); if (k) k.innerHTML = `<b>P1</b> WASD 移动 · J 攻击 · K 副武器 · L/左Shift 技能 · 空格 闪避 · I 炮塔<br><b>P2</b> 方向键 移动 · 小键盘1/Enter 攻击 · 2/' 副武器 · 3/; 技能 · 0/右Shift 闪避 · 4/] 炮塔`; }
  };
})();

// ---------------- 本地 P2 键位 ----------------
(function () {
  const all = {}; for (const k of P2KEYS.fire) all[k] = 'fire'; for (const k of P2KEYS.sub) all[k] = 'sub'; for (const k of P2KEYS.abil) all[k] = 'abil'; for (const k of P2KEYS.dodge) all[k] = 'dodge'; for (const k of P2KEYS.turret) all[k] = 'turret';
  const down = new Set();
  const active = () => Coop.on && Coop.mode === 'local' && UI.cur === 'battle';
  window.addEventListener('keydown', e => {
    if (!active()) return; const I = Coop.in2;
    if (e.code in P2KEYS.dir) { const d = P2KEYS.dir[e.code]; I.dirStack = I.dirStack.filter(x => x !== d); I.dirStack.push(d); }
    else if (all[e.code]) { const a = all[e.code]; if (a === 'fire') { I.fire = true; if (!e.repeat) I.fireBufT = 0.2; } else if (!e.repeat) I[a] = true; }
    else return;
    down.add(e.code); e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  window.addEventListener('keyup', e => {
    if (!(e.code in P2KEYS.dir) && !all[e.code]) return; down.delete(e.code);
    const I = Coop.in2;
    if (e.code in P2KEYS.dir) I.dirStack = I.dirStack.filter(x => x !== P2KEYS.dir[e.code]);
    if (all[e.code] === 'fire' && !P2KEYS.fire.some(k => down.has(k))) I.fire = false;
    if (active()) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  window.addEventListener('blur', () => { const I = Coop.in2; I.dirStack = []; I.fire = false; down.clear(); });
})();

// ---------------- 双人 HUD ----------------
(function () {
  const _hud = UI.hud;
  UI.hud = function () {
    const r = _hud.apply(this, arguments);
    const box = $('#hud-mate'); if (!box) return r;
    const pls = G && (G.players || G.netPlayers);
    if (!pls || pls.length < 2) { if (box._on) { box._on = false; box.innerHTML = ''; box.classList.remove('on'); } return r; }
    const me = G.p; const mate = pls.find(p => p !== me && !p.gone) || null;
    if (!mate) { box.classList.remove('on'); return r; }
    if (!box._on) { box._on = true; box.classList.add('on'); }
    const cdr = 1 - ((mate.S && mate.S.cdr) || 0);
    const local = Coop.on && Coop.mode === 'local';
    const pct = Math.max(0, mate.hp / mate.maxHp * 100);
    const keyCap = (k) => `<span class="key">${k}</span>`;
    const cd = (v, max) => `<i class="mcd" style="--f:${v > 0 ? Math.min(1, v / max) : 0}"></i>`;
    const run = Coop.on ? Coop.p2own : (G.mateRun || null);
    const ch = run ? CHASSIS[run.chassis] : null;
    let h = `<span class="ptag p${mate.pi + 1}">${Coop.on ? Coop.label(mate.pi) : '队友'}</span>${ch ? `<img src="assets/${ch.sprite}.png" alt="">` : ''}<div class="mhp"><div class="mbar"><i style="width:${pct}%"></i></div><small>${mate.dead ? `倒地 · 救援 ${Math.round((mate.revT || 0) / BAL.coop.reviveTime * 100)}%` : Math.ceil(Math.max(0, mate.hp)) + ' / ' + Math.round(mate.maxHp)}</small></div>`;
    if (local && run) h += `<div class="mkeys">${keyCap('1')}攻 ${keyCap('2')}副${cd(mate.subCd, SUBS[run.sub].cd * cdr)} ${keyCap('3')}技${cd(mate.abilCd, CHASSIS[run.chassis].abilityCd * cdr)} ${keyCap('0')}闪${cd(mate.dodgeCd || 0, 1.2 * cdr)}</div>`;
    if (box._h !== h) { box._h = h; box.innerHTML = h; }
    box.classList.toggle('down', !!mate.dead);
    const meDown = me && me.dead && !G.over; const hpt = $('#hud-hptext'); if (meDown && hpt) hpt.textContent = `倒地 · 等待队友救援 ${Math.round((me.revT || 0) / BAL.coop.reviveTime * 100)}%`;
    return r;
  };
  const _sbt = UI.showBattle;
  UI.showBattle = function (cfg) {
    Object.assign(Coop.in2, mkInput());
    document.body.classList.toggle('coop', !!Coop.on); document.body.classList.toggle('coop-local', Coop.on && Coop.mode === 'local');
    return _sbt.call(this, cfg);
  };
})();
