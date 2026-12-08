'use strict';
// ===== v5：局内自动存档 / 继续游戏 =====
// 存档点：进入路线图、每个节点开始前（战斗中途刷新 = 从该节点开头重来）、商店每次购买后、奖励出现/领取后、事件/营地结算后。
const RUN_SAVE_KEY = 'steelcycle_run_v1', RUN_SAVE_VER = 1;
(function () {
  const lsGet = () => { try { return localStorage.getItem(RUN_SAVE_KEY); } catch (e) { return null; } };
  const lsDel = () => { try { localStorage.removeItem(RUN_SAVE_KEY); } catch (e) { } };
  const PEND = ['map', 'enter', 'shop', 'reward', 'afterReward', 'event', 'rest'];

  // ---- 校验：任何不合法的存档都丢弃 ----
  function validate(o) {
    if (!o || typeof o !== 'object' || o.ver !== RUN_SAVE_VER || !o.r || typeof o.rngA !== 'number') return false;
    const r = o.r;
    if (!CHASSIS[r.chassis] || !MAINS[r.main] || !SUBS[r.sub]) return false;
    if (!Array.isArray(r.modules) || !r.modules.every(id => MOD_BY_ID[id])) return false;
    if (!Number.isFinite(r.hp) || r.hp <= 0 || !Number.isFinite(r.gold) || !Number.isFinite(r.seed)) return false;
    const m = r.map; if (!m || !Array.isArray(m.floors) || !m.floors.length || !Number.isFinite(m.zone) || m.zone < 0 || m.zone > 3) return false;
    if (!r.wlv || !(r.wlv.main >= 0 && r.wlv.main <= WEAPON_MAX_LV && r.wlv.sub >= 0 && r.wlv.sub <= WEAPON_MAX_LV)) return false;
    const pd = o.pending; if (!pd || !PEND.includes(pd.k)) return false;
    if (pd.k === 'enter' && typeof pd.id !== 'string') return false;
    if (pd.k === 'shop' && !(pd.shop && Array.isArray(pd.shop.items))) return false;
    if (pd.k === 'reward' && !(Array.isArray(pd.cards) && pd.cards.length && pd.info)) return false;
    if (pd.k === 'event' && !EVENTS.some(e => e.id === pd.id)) return false;
    if (pd.k === 'reward') for (const c of pd.cards) { if (c.kind === 'module' && !MOD_BY_ID[c.id]) return false; }
    return true;
  }

  const RS = Run.saved = {
    peek() { // 返回摘要或 null（顺便清掉坏档）
      const raw = lsGet(); if (raw == null) return null; if (!raw) { lsDel(); return null; }
      try { const o = JSON.parse(raw); if (!validate(o)) throw 0; return o.sum; } catch (e) { lsDel(); this.bad = true; return null; }
    },
    clear() { lsDel(); },
  };

  Run.saveRun = function (pending) {
    if (!this.r || !this.rng || this._noSave) return false;
    if (this.r.hp <= 0) { RS.clear(); return false; }
    try {
      const r = this.r; const now = Date.now();
      r.playMs = (r.playMs || 0) + Math.min(10 * 60000, now - (this._lastSaveT || now)); this._lastSaveT = now;
      const mh = this.maxHp();
      const o = {
        ver: RUN_SAVE_VER, t: now, rngA: this.rng.a, curNode: r.map.cur || null, pending: pending || { k: 'map' },
        tierBoost: !!this._tierBoost, v4bonus: this._v4bonus || [],
        sum: { zone: r.map.zone, nodes: r.nodes, hp: Math.ceil(r.hp), maxHp: mh, gold: r.gold, min: Math.round(r.playMs / 60000), chassis: r.chassis, daily: !!r.daily, rank: r.rank, mods: r.modules.length, t: now },
        r,
      };
      localStorage.setItem(RUN_SAVE_KEY, JSON.stringify(o)); return true;
    } catch (e) { return false; }
  };

  Run.restore = function () {
    let o; try { o = JSON.parse(lsGet()); if (!validate(o)) throw 0; } catch (e) { lsDel(); UI.toast('存档已损坏或版本过旧，已清除'); return false; }
    try {
      this.r = o.r; this.rng = new RNG(o.r.seed); this.rng.a = o.rngA;
      this.r.start = Date.now() - (o.r.playMs || 0); this._lastSaveT = Date.now();
      this._stats = null; this._v4k = ''; this._tierBoost = !!o.tierBoost; this._v4bonus = o.v4bonus || [];
      this.curNode = o.curNode ? this.nodeById(o.curNode) : null;
      Battle.active = false; G = null; Input.fire = false; Input.dirStack = [];
      const pd = o.pending; this._resuming = true;
      switch (pd.k) {
        case 'enter': this.enterNode(pd.id); break;
        case 'shop': UI.showShop(pd.shop); break;
        case 'reward': this._v4bonus = pd.bonus || []; UI.showReward(pd.cards, pd.info); break;
        case 'afterReward': this.afterReward(); break;
        case 'event': UI.showEvent(EVENTS.find(e => e.id === pd.id)); break;
        case 'rest': UI.showRest(); break;
        default: UI.showMap();
      }
      this._resuming = false; UI.toast('已继续上次的征程'); return true;
    } catch (e) { this._resuming = false; console.warn('restore failed', e); lsDel(); this.r = null; UI.showTitle(); UI.toast('存档无法恢复，已清除'); return false; }
  };

  // 新一局：清除旧档
  const _start = Run.start;
  Run.start = function (o) { _start.call(this, o); this._lastSaveT = Date.now(); this.r.playMs = 0; RS.clear(); };

  // 进入节点前存一次（战斗中途刷新 → 从该节点开头）
  const _enter = Run.enterNode;
  Run.enterNode = function (id) {
    if (!this._resuming) { const n = this.nodeById(id); if (n && this.reachable().includes(id)) this.saveRun({ k: 'enter', id }); }
    this._resuming = false; return _enter.call(this, id);
  };
  // 终局/失败：清档
  const _over = Run.gameOver;
  Run.gameOver = function (win, unlocks) { RS.clear(); this._noSave = true; try { return _over.call(this, win, unlocks); } finally { this._noSave = false; } };

  // ---- UI 钩子 ----
  const _map = UI.showMap;
  UI.showMap = function () { const r = _map.apply(this, arguments); if (Run.r && !this._noAutosave) Run.saveRun({ k: 'map' }); return r; };
  const _shop = UI.showShop;
  UI.showShop = function (shop) { Run.saveRun({ k: 'shop', shop }); return _shop.call(this, shop); };
  const _rw = UI.showReward;
  UI.showReward = function (cards, info) { Run.saveRun({ k: 'reward', cards, info, bonus: (Run._v4bonus || []).slice() }); return _rw.call(this, cards, info); };
  const _ev = UI.showEvent;
  UI.showEvent = function (ev) { Run.saveRun({ k: 'event', id: ev.id }); return _ev.call(this, ev); };
  const _rest = UI.showRest;
  UI.showRest = function () { Run.saveRun({ k: 'rest' }); return _rest.apply(this, arguments); };

  // ---- 确认弹窗 / 继续游戏 ----
  UI.confirm = function (title, text, okLabel, onOk, onNo) {
    const b = this.modal(`<h2>${title}</h2><div class="subt confirm-text">${text}</div><div class="row-btns"><button class="btn ghost" id="cf-no">取消</button><button class="btn primary" id="cf-ok">${okLabel || '确定'}</button></div>`, 'confirm');
    $('#cf-no').onclick = () => { this.closeModal(); onNo && onNo(); };
    $('#cf-ok').onclick = () => { this.closeModal(); onOk && onOk(); };
    return b;
  };
  UI.sumText = function (s) {
    const z = s.zone >= 3 ? '终局·鹰巢' : `第${s.zone + 1}战区`;
    return `${s.daily ? '每日挑战 · ' : ''}${CHASSIS[s.chassis].name} · ${z} · 已过 ${s.nodes} 个节点<br>❤ ${s.hp}/${s.maxHp} · ◆ ${s.gold} · ${s.min} 分钟`;
  };
  // 开始新征程 / 每日挑战前，若有存档则确认覆盖
  UI.guardNew = function (cb) {
    const s = RS.peek(); if (!s) return cb();
    this.confirm('覆盖当前征程？', `存档中还有一局未完成的征程：<br><b>${this.sumText(s)}</b><br>开始新的征程会删除它。`, '覆盖并开始', cb);
  };
  UI.refreshContinue = function () {
    const s = RS.peek(); const b = $('#btn-continue'); if (!b) return;
    b.style.display = s ? '' : 'none';
    if (s) $('#continue-sum').innerHTML = this.sumText(s);
    if (RS.bad) { RS.bad = false; this.toast('旧存档已损坏，已自动清除'); }
  };
  const _title = UI.showTitle;
  UI.showTitle = function () { const r = _title.apply(this, arguments); this.refreshContinue(); return r; };
})();

// ===== v5：战场布局——小地图移到棋盘外 =====
(function () {
  const _fit = UI.fitCanvas;
  UI.fitCanvas = function () {
    _fit.apply(this, arguments); this.placeMinimap();
  };
  UI.placeMinimap = function () {
    const mm = $('#minimap'), st = $('#stage'), bd = $('#board'); if (!mm || !st || !bd) return;
    const sr = st.getBoundingClientRect(), br = bd.getBoundingClientRect(); if (!sr.width || !br.width) return;
    const sideW = (sr.width - br.width) / 2, topSp = br.top - sr.top;
    let mode = 'canvas', size = 0, left = 0, top = 0;
    if (sideW >= 150) { mode = 'dom'; size = Math.min(180, Math.floor(sideW - 28)); left = br.right - sr.left + 16; top = br.top - sr.top + 6; mm.className = 'side'; }
    else if (topSp >= 76) { mode = 'dom'; size = Math.min(84, Math.floor(topSp - 10)); left = br.right - sr.left - size; top = Math.max(2, topSp - size - 6); mm.className = 'top'; }
    Battle.miniMode = mode;
    if (mode === 'dom') {
      const dpr = Math.min(2, window.devicePixelRatio || 1); mm._css = size; mm.width = mm.height = Math.round(size * dpr);
      mm.style.width = mm.style.height = size + 'px'; mm.style.left = left + 'px'; mm.style.top = top + 'px'; mm._on = null;
    } else { mm.style.display = 'none'; mm._on = false; }
  };
})();
