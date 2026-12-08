'use strict';
// ===== 一局（Run）与局外成长（Meta）=====
const Meta = {
  modulePool() { const d = Save.data; if (!d.unlockedModules) d.unlockedModules = MODULES.filter(m => !m.locked && !m.curse).map(m => m.id); return d.unlockedModules.filter(id => MOD_BY_ID[id] && !MOD_BY_ID[id].curse); },
  lockedModules() { const pool = this.modulePool(); return MODULES.filter(m => !m.curse && !pool.includes(m.id)); },
  unlockRandomBlueprint(rng) {
    const l = this.lockedModules(); if (!l.length) return null; const m = l[Math.floor((rng ? rng.next() : Math.random()) * l.length)];
    Save.data.unlockedModules.push(m.id); Save.save(); return m.name;
  },
  unlock(list, id) { const a = Save.data[list]; if (!a.includes(id)) { a.push(id); return true; } return false; },
  onBossKill(kind) {
    const out = [];
    const bp = this.unlockRandomBlueprint(); if (bp) out.push('蓝图：' + bp);
    if (kind === 'mole') { if (this.unlock('unlockedMain', 'laser')) out.push('主炮：激光'); if (this.unlock('unlockedChassis', 'engineer')) out.push('底盘：工程车'); }
    if (kind === 'train') { if (this.unlock('unlockedMain', 'railgun')) out.push('主炮：电磁轨道炮'); if (this.unlock('unlockedChassis', 'amphib')) out.push('底盘：两栖'); }
    if (kind === 'hive') { if (this.unlock('unlockedSub', 'emp')) out.push('副武器：EMP'); }
    Save.save(); return out;
  },
  // 成就：检查新达成的成就，弹出提示并发放解锁奖励
  checkAch(ctx) {
    const d = Save.data; d.ach = d.ach || {}; d.stats = d.stats || {}; const out = [];
    for (const a of ACHIEVEMENTS) {
      if (d.ach[a.id]) continue; let ok = false; try { ok = a.check(d, ctx); } catch (e) { ok = false; }
      if (!ok) continue; d.ach[a.id] = Date.now();
      let txt = '成就达成：' + a.name;
      if (a.reward && this.unlock(a.reward[0], a.reward[1])) { const nm = a.reward[0] === 'unlockedMain' ? MAINS[a.reward[1]].name : SUBS[a.reward[1]].name; out.push((a.reward[0] === 'unlockedMain' ? '主炮：' : '副武器：') + nm); txt += ' · 解锁 ' + nm; }
      if (typeof UI !== 'undefined' && UI.achToast) UI.achToast(a, txt);
    }
    Save.save(); return out;
  },
  checkAchievements() {
    const out = []; const d = Save.data;
    if (d.totalKills >= 60 && this.unlock('unlockedSub', 'air')) out.push('副武器：呼叫空袭');
    if (d.defendWins >= 3 && this.unlock('unlockedChassis', 'engineer')) out.push('底盘：工程车');
    Save.save(); return out.concat(this.checkAch(Run.r ? { gold: Run.r.gold, maxWlv: Math.max(Run.r.wlv ? Run.r.wlv.main : 0, Run.r.wlv ? Run.r.wlv.sub : 0) } : null));
  },
  unlockAll() { const d = Save.data; d.unlockedModules = MODULES.map(m => m.id); d.unlockedChassis = Object.keys(CHASSIS); d.unlockedMain = Object.keys(MAINS); d.unlockedSub = Object.keys(SUBS); d.maxRank = 10; Save.save(); },
};

const Run = {
  r: null, rng: null,
  start(o) {
    const seed = o.seed != null ? o.seed : (Math.random() * 2 ** 32) >>> 0;
    this.rng = new RNG(seed);
    const ch = CHASSIS[o.chassis]; const rm = rankMods(o.rank);
    this.r = { seed, daily: !!o.daily, rank: o.rank, chassis: o.chassis, main: o.main, sub: o.sub, hp: 0, maxHpBonus: 0, gold: BAL.econ.startGold, modules: [], zone: 0, map: null, pos: null, flags: {}, kills: 0, nodes: 0, bosses: 0, goldEarned: 0, start: Date.now(), unlocks: [], wlv: { main: 0, sub: 0 } };
    this.r.hp = Math.round(ch.hp * rm.startHp); this.r.maxHpBonus = Math.round(ch.hp * rm.startHp) - ch.hp;
    this._stats = null; this._v4k = ''; this._tierBoost = false; this._v4bonus = [];
    Save.data.runs++; Save.save();
    this.r.map = this.genMap(0);
  },
  rankMods() { return rankMods(this.r ? this.r.rank : 0); },
  goldMul() { return (1 + this.stats().gold) * this.rankMods().gold; },
  maxHp() { const S = this.stats(); return CHASSIS[this.r.chassis].hp + this.r.maxHpBonus + S.hp; },
  heal(n) { this.r.hp = Math.min(this.maxHp(), this.r.hp + n); },
  hurt(n) { this.r.hp = Math.max(1, this.r.hp - n); },
  addGold(n) { this.r.gold += n; this.r.goldEarned += n; },
  addModule(id) { if (!this.r.modules.includes(id)) this.r.modules.push(id); const c = Save.data.codex.modules; c[id] = (c[id] || 0) + 1; this._stats = null; Save.save(); const m = MOD_BY_ID[id]; if (m.fx.hp) this.r.hp += m.fx.hp; },
  removeModule(id) { this.r.modules = this.r.modules.filter(x => x !== id); this._stats = null; this.r.hp = Math.min(this.r.hp, this.maxHp()); },
  applyWeapon(w) { this.r.wlv = this.r.wlv || { main: 0, sub: 0 }; if (w.kind === 'main') { if (this.r.main !== w.id) this.r.wlv.main = Math.max(0, this.r.wlv.main - 1); this.r.main = w.id; } else { if (this.r.sub !== w.id) this.r.wlv.sub = Math.max(0, this.r.wlv.sub - 1); this.r.sub = w.id; } },
  // 武器改装：主炮 每级 +20% 伤害、-7% 冷却；副武器 每级 -10% 冷却并强化效果
  upgradeWeapon(slot) { const w = this.r.wlv = this.r.wlv || { main: 0, sub: 0 }; if ((w[slot] || 0) >= WEAPON_MAX_LV) return false; w[slot] = (w[slot] || 0) + 1; Meta.checkAch({ gold: this.r.gold, maxWlv: Math.max(w.main, w.sub) }); return true; },
  canUpgrade(slot) { const w = this.r.wlv || {}; return (w[slot] || 0) < WEAPON_MAX_LV; },
  tagCounts() { const c = {}; for (const id of this.r.modules) { const t = MOD_BY_ID[id].tag; c[t] = (c[t] || 0) + 1; } return c; },
  stats() {
    if (this._stats && this._statsKey === this.r.modules.join(',')) return this._stats;
    const S = { dmg: 0, fireRate: 0, speed: 0, hp: 0, gold: 0, postHeal: 0, bulletSpeed: 0, cdr: 0, bounce: 0, bounceDmg: 0, bounceSpeed: 0, burn: 0, burnMult: 0, burnBonus: 0, chain: 0, chainDmg: 0, chainRange: 0, wingmen: 0, wingRate: 0, wingDmg: 0, brickPierce: 0, grassAmbush: 0, cancelHeal: 0, cancelCd: 0, cancelBoom: 0, bigBullet: 0, deflect: 0, steelSplash: 0 };
    const add = fx => { for (const k in fx) { const v = fx[k]; if (typeof v === 'boolean') S[k] = S[k] || v; else S[k] = (S[k] || 0) + v; } };
    for (const id of this.r.modules) add(MOD_BY_ID[id].fx);
    const tc = this.tagCounts(); S.sets = [];
    for (const tag in SETS) { if ((tc[tag] || 0) >= 3) { add(SETS[tag][3].fx); S.sets.push(tag + '3'); } if ((tc[tag] || 0) >= 5) { add(SETS[tag][5].fx); S.sets.push(tag + '5'); } if ((tc[tag] || 0) >= 7 && SETS7[tag]) { add(SETS7[tag].fx); S.sets.push(tag + '7'); } }
    for (const cb of COMBOS) if (cb.tags.every(t => (tc[t] || 0) >= 2)) { add(cb.fx); S.sets.push('combo:' + cb.id); }
    const st = Save.data.stats = Save.data.stats || {};
    if (S.sets.some(x => x.endsWith('5'))) st.set5 = (st.set5 || 0) + (this._lastSet5 ? 0 : 1);
    if (S.sets.some(x => x.endsWith('7'))) st.set7 = Math.max(1, st.set7 || 0);
    if (S.sets.some(x => x.startsWith('combo:'))) st.combo = Math.max(1, st.combo || 0);
    this._lastSet5 = S.sets.some(x => x.endsWith('5'));
    this._stats = S; this._statsKey = this.r.modules.join(','); return S;
  },
  // ---- 路线图 ----
  genMap(zone) {
    const rng = this.rng; const FLOORS = 9, LANES = 5;
    if (zone >= 3) return { zone, floors: [[{ id: 'f', floor: 0, lane: (LANES - 1) / 2, type: 'final', next: [] }]], boss: null, final: true, lanes: LANES };
    const grid = Array.from({ length: FLOORS }, () => new Array(LANES).fill(null));
    const paths = [];
    const starts = rng.shuffle([0, 1, 2, 3, 4]).slice(0, 4); starts.push(rng.int(0, LANES - 1));
    for (const s of starts) { let l = s; const p = [l]; for (let f = 1; f < FLOORS; f++) { l = clamp(l + rng.int(-1, 1), 0, LANES - 1); p.push(l); } paths.push(p); }
    for (const p of paths) for (let f = 0; f < FLOORS; f++) { if (!grid[f][p[f]]) grid[f][p[f]] = { id: f + '-' + p[f], floor: f, lane: p[f], type: null, next: new Set() }; if (f < FLOORS - 1) grid[f][p[f]].next.add((f + 1) + '-' + p[f + 1]); }
    let ghostPlaced = false;
    const floors = grid.map(row => row.filter(Boolean));
    for (const row of floors) for (const n of row) {
      const f = n.floor;
      if (f === 0) n.type = 'battle';
      else if (f === FLOORS - 1) n.type = rng.pick(['rest', 'shop', 'rest', 'elite']);
      else {
        const opts = [['battle', 32], ['event', 17], ['defend', 11], ['escort', 11], ['elite', f >= 2 ? 13 : 0], ['shop', f >= 2 ? 9 : 0], ['rest', f >= 3 ? 7 : 0], ['treasure', f >= 2 ? 5 : 0], ['ghost', zone >= 1 && f >= 3 && !ghostPlaced ? 7 : 0]];
        n.type = rng.weighted(opts, o => o[1])[0]; if (n.type === 'ghost') ghostPlaced = true;
      }
      if (n.type === 'escort') n.sub = rng.chance(0.5) ? 'capture' : 'escort';
      n.next = Array.from(n.next);
    }
    // 保证至少一个商店
    if (!floors.flat().some(n => n.type === 'shop')) floors[5][0].type = 'shop';
    // 第 4 层前不连续出现两个非战斗节点过多：保证中途至少一个补给营地
    if (!floors.flat().some(n => n.type === 'rest')) { const row = floors[FLOORS - 2]; row[row.length - 1].type = 'rest'; }
    const boss = { id: 'boss', floor: FLOORS, lane: (LANES - 1) / 2, type: 'boss', next: [] };
    for (const n of floors[FLOORS - 1]) n.next = ['boss'];
    floors.push([boss]);
    return { zone, floors, visited: [], cur: null, lanes: LANES };
  },
  nodeById(id) { for (const row of this.r.map.floors) for (const n of row) if (n.id === id) return n; return null; },
  reachable() {
    const m = this.r.map; if (!m.cur) return m.floors[0].map(n => n.id);
    const cur = this.nodeById(m.cur); return cur ? cur.next : [];
  },
  enterNode(id) {
    const m = this.r.map; const n = this.nodeById(id); if (!n || !this.reachable().includes(id)) return;
    this.r.wlv = this.r.wlv || { main: 0, sub: 0 };
    m.cur = id; (m.visited = m.visited || []).push(id); this.r.nodes++; this.curNode = n;
    const zone = Math.min(m.zone, 2);
    if (n.type === 'shop') return UI.showShop(this.genShop());
    if (n.type === 'event') return UI.showEvent(this.pickEvent());
    if (n.type === 'rest') return UI.showRest();
    if (n.type === 'treasure') { const g = Math.round(BAL.econ.treasureGold * this.goldMul()); this.addGold(g); return UI.showReward(this.rewardChoices(2), { gold: g, kills: 0, unlocks: [], treasure: true }); }
    const seed = (this.r.seed ^ hashStr(m.zone + ':' + id)) >>> 0;
    const cfg = { mode: n.type, sub: n.sub, zone, floor: n.floor, seed, flags: Object.assign({}, this.r.flags) };
    if (n.type === 'boss') cfg.boss = ZONES[zone].boss;
    if (n.type === 'ghost') { cfg.boss = 'ghost'; }
    if (n.type === 'final') { cfg.boss = 'eagle'; cfg.zone = 2; }
    cfg.title = n.type === 'boss' || n.type === 'final' || n.type === 'ghost' ? BOSSES[cfg.boss].name : (n.type === 'escort' ? (n.sub === 'capture' ? '夺取据点' : '护送补给车') : NODE_TYPES[n.type].name);
    UI.showBattle(cfg);
  },
  onBattleEnd(res, info) {
    const r = this.r; const n = this.curNode; r.kills += info.kills; r.goldEarned += info.gold;
    Save.save();
    if (r.hp <= 0) return this.gameOver(false);
    const S = this.stats();
    if (!res.win) {
      this.hurt(BAL.econ.lossHp); UI.toast(res.reason === 'base' ? '基地失守：损失 ' + BAL.econ.lossHp + ' 生命，本场无奖励' : '补给车被毁：损失 ' + BAL.econ.lossHp + ' 生命，本场无奖励');
      return UI.showMap();
    }
    if (S.postHeal) this.heal(S.postHeal);
    if (n.type === 'defend') { Save.data.defendWins++; }
    const NG = BAL.econ.nodeGold; const bonus = Math.round((n.type === 'elite' ? NG.elite : n.type === 'boss' ? NG.boss : NG.battle) * this.goldMul()); this.addGold(bonus);
    let unlocks = Meta.checkAchievements();
    if (n.type === 'boss' || n.type === 'ghost' || n.type === 'final') { r.bosses++; const kind = n.type === 'boss' ? ZONES[Math.min(r.map.zone, 2)].boss : n.type === 'ghost' ? 'ghost' : 'eagle'; unlocks = unlocks.concat(Meta.onBossKill(kind)); }
    r.unlocks = r.unlocks.concat(unlocks);
    if (n.type === 'final') return this.gameOver(true, unlocks);
    const tier = n.type === 'boss' || n.type === 'ghost' ? 3 : n.type === 'elite' ? 2 : 1;
    UI.showReward(this.rewardChoices(tier), { gold: bonus, kills: info.kills, unlocks, heal: S.postHeal, maxStreak: G && G.v4 ? G.v4.maxStreak : 0 });
  },
  afterReward() {
    const n = this.curNode;
    if (n && n.type === 'boss') { this.r.map.zone++; const z = this.r.map.zone; this.r.map = this.genMap(z); this.heal(Math.round(this.maxHp() * BAL.heal.zoneClear)); UI.toast(z >= 3 ? '最终战区：鹰巢 —— 回复 30% 生命' : '进入第 ' + (z + 1) + ' 战区：' + ZONES[z].name + ' —— 回复 30% 生命'); }
    UI.showMap();
  },
  randomModule(minR, tag) {
    const pool = Meta.modulePool().map(id => MOD_BY_ID[id]).filter(m => !this.r.modules.includes(m.id) && (!tag || m.tag === tag) && m.r >= (minR || 0));
    if (!pool.length) return MODULES.find(m => !this.r.modules.includes(m.id)) || MODULES[0];
    return this.rng.weighted(pool, m => m.r === 1 ? 6 : m.r === 2 ? 3 : 1.2);
  },
  randomWeaponReward() {
    const mains = Save.data.unlockedMain.filter(id => id !== this.r.main), subs = Save.data.unlockedSub.filter(id => id !== this.r.sub);
    const opts = mains.map(id => ({ kind: 'main', id })).concat(subs.map(id => ({ kind: 'sub', id })));
    return opts.length ? this.rng.pick(opts) : { kind: 'main', id: 'standard' };
  },
  rewardChoices(tier) {
    const out = []; const pool = Meta.modulePool().map(id => MOD_BY_ID[id]).filter(m => !this.r.modules.includes(m.id));
    const tc = this.tagCounts();
    for (let i = 0; i < 3 && pool.length; i++) {
      let m = this.rng.weighted(pool, m => (tier === 3 ? (m.r >= 2 ? 6 : 0.5) : tier === 2 ? (m.r === 1 ? 2 : m.r === 2 ? 5 : 2) : (m.r === 1 ? 6 : m.r === 2 ? 2.5 : 0.7)) * (tc[m.tag] ? 1.6 : 1));
      pool.splice(pool.indexOf(m), 1); out.push({ kind: 'module', id: m.id });
    }
    if (this.rng.chance(BAL.reward.weaponChance[tier === 1 ? 0 : 1])) out[this.rng.int(0, out.length - 1)] = Object.assign({}, this.randomWeaponReward(), { weapon: true });
    // 武器改装卡
    const slots = ['main', 'sub'].filter(s => this.canUpgrade(s));
    if (slots.length && this.rng.chance(BAL.reward.upgradeChance[tier === 1 ? 0 : 1])) { let i = this.rng.int(0, out.length - 1); if (out[i].weapon) i = (i + 1) % out.length; out[i] = { kind: 'upgrade', slot: this.rng.pick(slots), upgrade: true }; }
    return out;
  },
  takeReward(c) {
    if (!c) { this.addGold(BAL.econ.skipGold); return; }
    if (c.kind === 'module') this.addModule(c.id); else if (c.kind === 'upgrade') this.upgradeWeapon(c.slot); else this.applyWeapon(c);
    SFX.play('pick');
  },
  genShop() {
    const pm = this.rankMods().shopPrice * (1 - (this.stats().shopDisc || 0)); const items = []; const SP = BAL.econ.shop;
    const pool = Meta.modulePool().map(id => MOD_BY_ID[id]).filter(m => !this.r.modules.includes(m.id)); this.rng.shuffle(pool);
    for (const m of pool.slice(0, 5)) items.push({ kind: 'module', id: m.id, price: Math.round((m.r === 1 ? SP.r1 : m.r === 2 ? SP.r2 : SP.r3) * pm * this.rng.range(0.9, 1.1)) });
    const w = this.randomWeaponReward(); items.push(Object.assign({ price: Math.round(SP.weapon * pm) }, w));
    for (const sl of ['main', 'sub']) if (this.canUpgrade(sl)) items.push({ kind: 'upgrade', slot: sl, price: Math.round((SP.upgBase + SP.upgStep * ((this.r.wlv && this.r.wlv[sl]) || 0)) * pm) });
    return { items, repairPrice: Math.round(SP.repair * pm), removePrice: Math.round(SP.remove * pm), removed: false };
  },
  pickEvent() {
    const seen = this.r.seenEvents = this.r.seenEvents || [];
    let pool = EVENTS.filter(e => !seen.includes(e.id)); if (!pool.length) pool = EVENTS;
    const e = this.rng.pick(pool); seen.push(e.id); Save.data.codex.events[e.id] = (Save.data.codex.events[e.id] || 0) + 1; Save.save(); return e;
  },
  score(win) { const r = this.r; return Math.round((r.kills * 10 + r.goldEarned + r.nodes * 40 + r.bosses * 400 + (win ? 2000 : 0)) * (1 + r.rank * 0.15)); },
  gameOver(win, unlocks) {
    const r = this.r; const score = this.score(win);

    if (win) { Save.data.wins++; if (!r.daily && r.rank >= Save.data.maxRank && r.rank < 10) { Save.data.maxRank = r.rank + 1; r.unlocks.push('军衔：' + RANKS[r.rank + 1].name); } if (Meta.unlock('unlockedChassis', 'amphib')) r.unlocks.push('底盘：两栖'); }
    Save.data.best = Math.max(Save.data.best || 0, score);
    r.unlocks = r.unlocks.concat(Meta.checkAch({ gold: r.gold, maxWlv: Math.max(r.wlv ? r.wlv.main : 0, r.wlv ? r.wlv.sub : 0) }));
    if (r.daily) { const k = todayKey(); (Save.data.daily[k] = Save.data.daily[k] || []).push({ score, win, chassis: r.chassis, t: Date.now() }); Save.data.daily[k].sort((a, b) => b.score - a.score); }
    Save.save();
    UI.showOver(win, score);
  },
};
