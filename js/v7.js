'use strict';
// ===== v7：战斗操作手感——辅助瞄准/自动开火、命中停顿、冷却环、失焦暂停、手柄、按键提示 =====
const V7 = {
  st() { return Save.data.settings; },
  touch() { return document.body.classList.contains('is-touch'); },
  aimOn() { const v = this.st().aimAssist; return v == null ? this.touch() : !!v; },
  autoFireOn() { return !!this.st().autoFire; },
  vibrate(ms) { if (this.touch() && navigator.vibrate && this.st().haptic !== false) { try { navigator.vibrate(ms); } catch (_) {} } },
  // 两点之间直线（同行/同列）是否被钢墙挡住
  clearLine(x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (C / 2));
    for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; const c = G.cells[cellIdx(x, y)]; if (c === ST) return false; }
    return true;
  },
  target(p, dirOnly, tol, range) {
    let best = null, bd = 1e9;
    for (const e of G.tanks) {
      if (e.dead || e.team !== 'e' || !e.hittable || e.spawnT > 0 || (e.alpha != null && e.alpha < 0.35)) continue;
      const a = aligned(p, e, tol); if (a < 0 || (dirOnly != null && a !== dirOnly)) continue;
      const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y); if (d > range || d >= bd) continue;
      if (!this.clearLine(p.x, p.y, e.x, e.y)) continue; best = { e, dir: a }; bd = d;
    }
    return best;
  },
};
function autoFireWanted(p) {
  if (!V7.autoFireOn() || !G || p.dead) return false;
  if ((p._afT || -1) > G.t - 0.12) return p._afV; p._afT = G.t;
  return (p._afV = !!(V7.target(p, p.dir, 20, T * 9) || (V7.aimOn() && V7.target(p, null, 18, T * 8))));
}
function aimAssist(p, d) {
  if (!V7.aimOn() || d >= 0 || p.cd > 0.05) return;
  const t = V7.target(p, null, 18, T * 8); if (t && t.dir !== p.dir && !V7.target(p, p.dir, 20, T * 9)) turnTank(p, t.dir);
}

(function () {
  // ---- 命中停顿 / 闪屏开关 / 受击震动 ----
  const _ub = updateBattle;
  updateBattle = function (dt) {
    if (!G || G.netView) return _ub.apply(this, arguments);
    const online = typeof Coop !== 'undefined' && Coop.on && Coop.mode === 'online';
    if (G.hitStopT > 0 && !online && V7.st().hitStop !== false) { G.hitStopT -= dt; return; }
    const k = G.kills || 0, hp = G.p ? G.p.hp : 0, pp = G.p;
    const r = _ub.apply(this, arguments);
    if (G && !G.over) {
      if ((G.kills || 0) > k) G.hitStopT = 0.035;
      if (G.p === pp && pp && pp.hp < hp - 0.5) { G.hitStopT = 0.055; V7.vibrate(22); }
    }
    if (G && V7.st().flash === false) G.flashScreen = 0;
    return r;
  };

  // ---- 冷却环 / 无敌闪光（画在坦克周围）----
  const _dt = Battle.drawTank;
  Battle.drawTank = function (ctx, tk) {
    const r = _dt.apply(this, arguments);
    if (tk.kind !== 'player' || tk.dead || !G || V7.st().cdRing === false) return r;
    const mine = G.p === tk || (G.players && Coop.on && Coop.mode === 'local');
    if (!mine) return r;
    const t = G.t; ctx.save();
    if (tk.dodgeT > 0 || (tk.invT > 0 && tk.dodgeT > -0.05 && tk.dodgeCd > 0)) { ctx.strokeStyle = `rgba(160,240,255,${0.5 + 0.4 * Math.sin(t * 40)})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(tk.x, tk.y, 25, 0, Math.PI * 2); ctx.stroke(); }
    const max = (tk._dodgeMax = Math.max(tk._dodgeMax || 0, tk.dodgeCd || 0)); const cd = tk.dodgeCd || 0;
    if (cd > 0 && max > 0) {
      const f = 1 - cd / max; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(tk.x, tk.y, 28, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(94,224,255,.9)'; ctx.beginPath(); ctx.arc(tk.x, tk.y, 28, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
      tk._readyPing = 0.25;
    } else { tk._dodgeMax = 0; if (tk._readyPing > 0) { tk._readyPing -= 1 / 60; ctx.strokeStyle = `rgba(93,255,155,${tk._readyPing * 3})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tk.x, tk.y, 28 + (0.25 - tk._readyPing) * 40, 0, Math.PI * 2); ctx.stroke(); } }
    ctx.restore(); return r;
  };

  // ---- 失焦 / 切到后台自动暂停 ----
  const autoPause = () => {
    if (V7.st().autoPause === false) return;
    if (!(UI.cur === 'battle' && G && Battle.active && !G.over && !G.paused)) return;
    if ((typeof Net !== 'undefined' && Net.role) || (Coop.on && Coop.mode === 'online')) return;
    UI.showPause(false);
  };
  window.addEventListener('blur', autoPause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });

  // ---- 按键提示：根据重绑定 / 手柄模式更新 HUD 键帽 ----
  const PAD_GLYPH = { fire: 'A', dodge: 'B', sub: 'X', abil: 'Y', turret: 'RB', pause: '☰' };
  V7.glyph = a => document.body.classList.contains('pad-mode') ? PAD_GLYPH[a] : Keys.label(Keys.primary(a));
  V7.refreshKeys = function () {
    const m = { '#ab-main': 'fire', '#ab-sub': 'sub', '#ab-dodge': 'dodge', '#ab-abil': 'abil', '#ab-tur': 'turret' };
    for (const id in m) { const k = $(id + ' .key'); if (k) { const g = V7.glyph(m[id]); k.textContent = g; k.classList.toggle('kw', g.length > 1); k.classList.toggle('pad', document.body.classList.contains('pad-mode')); } }
  };
  const _hb = UI.buildHudBottom; UI.buildHudBottom = function () { const r = _hb.apply(this, arguments); V7.refreshKeys(); return r; };
  const setPad = on => { if (document.body.classList.contains('pad-mode') === on) return; document.body.classList.toggle('pad-mode', on); V7.refreshKeys(); };
  window.addEventListener('keydown', () => setPad(false), true);
  window.addEventListener('pointerdown', () => setPad(false), true);

  // ---- 手柄（Gamepad API）：左摇杆/十字键移动，A 攻击 · B 闪避 · X 副武器 · Y 技能 · RB 炮塔 · Start 暂停 ----
  const prev = {};
  V7.padState = [];
  const DZ = 0.35;
  function padDir(gp, cur) {
    const b = i => gp.buttons[i] && gp.buttons[i].pressed;
    if (b(12)) return 0; if (b(15)) return 1; if (b(13)) return 2; if (b(14)) return 3;
    const x = gp.axes[0] || 0, y = gp.axes[1] || 0; const m = Math.hypot(x, y); if (m < DZ) return -1;
    let h = Math.abs(x) > Math.abs(y); if (cur === 1 || cur === 3) h = Math.abs(x) * 1.2 >= Math.abs(y); else if (cur === 0 || cur === 2) h = Math.abs(x) >= Math.abs(y) * 1.2;
    return h ? (x > 0 ? 1 : 3) : (y > 0 ? 2 : 0);
  }
  function poll() {
    requestAnimationFrame(poll);
    if (!navigator.getGamepads) return;
    let pads; try { pads = navigator.getGamepads(); } catch (_) { return; }
    if (!pads) return;
    let idx = 0;
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      const slot = idx++; const pv = prev[gp.index] || (prev[gp.index] = { b: [], dir: -1, navT: 0 });
      const pressed = i => !!(gp.buttons[i] && gp.buttons[i].pressed); const edge = i => pressed(i) && !pv.b[i];
      const local2 = slot === 1 && Coop.on && Coop.mode === 'local';
      if (slot > 1 || (slot === 1 && !local2)) { pv.b = gp.buttons.map(x => x.pressed); continue; }
      const I = local2 ? Coop.in2 : Input;
      const d = padDir(gp, I.padDir);
      const any = d >= 0 || gp.buttons.some(x => x.pressed);
      if (any && slot === 0) setPad(true);
      const modalOn = $('#modal').classList.contains('on');
      const play = UI.cur === 'battle' && G && !G.over && !G.paused && !modalOn;
      if (play) {
        I.padDir = d; I.padFire = pressed(0) || pressed(7);
        if (edge(0) || edge(7)) I.fireBufT = 0.2;
        if (edge(1)) I.dodge = true; if (edge(2)) I.sub = true; if (edge(3)) I.abil = true; if (edge(5)) I.turret = true;
        if (edge(9) && slot === 0) UI.showPause(false);
      } else if (slot === 0) {
        I.padDir = -1; I.padFire = false;
        // 菜单导航（带重复）
        const now = performance.now();
        if (d >= 0 && (d !== pv.dir || now > pv.navT)) { UI.navMove && UI.navMove(d); pv.navT = now + (d !== pv.dir ? 380 : 140); }
        if (edge(0)) UI.navOK && UI.navOK();
        if (edge(1)) UI.navBack && UI.navBack();
        if (edge(9)) { if (UI.cur === 'battle' && G && G.paused && $('#modal-box.pause')) { UI.closeModal(); G.paused = false; } else UI.navOK && UI.navOK(); }
      }
      pv.dir = d; pv.b = gp.buttons.map(x => x.pressed);
      V7.padState[slot] = { id: gp.id, dir: d };
    }
  }
  requestAnimationFrame(poll);
  window.addEventListener('gamepadconnected', e => { UI.toast && UI.toast('🎮 已连接手柄：' + (e.gamepad.id || '').slice(0, 28)); });
})();
