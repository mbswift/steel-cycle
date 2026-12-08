'use strict';
// ===== 启动、输入与主循环 =====
// v7：按键可重绑定。每个动作：[主键(可改), 备用键...]；Esc 永远是暂停
const KEY_DEF = { up: ['KeyW', 'ArrowUp'], right: ['KeyD', 'ArrowRight'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], fire: ['KeyJ'], dodge: ['Space'], sub: ['KeyK'], abil: ['KeyL', 'ShiftLeft'], turret: ['KeyI'], pause: ['KeyP', 'Escape'] };
const KEY_NAMES = { up: '上', right: '右', down: '下', left: '左', fire: '攻击', dodge: '闪避', sub: '副武器', abil: '底盘技能', turret: '炮塔', pause: '暂停' };
const DIR_ACT = { up: 0, right: 1, down: 2, left: 3 };
// 本地双人 P2 占用的键，P1 不能绑定（避免冲突）
const P2_RESERVED = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Numpad0', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Enter', 'NumpadEnter', 'Quote', 'Semicolon', 'ShiftRight', 'BracketRight', 'Escape']);
const Keys = {
  map: null, rev: null,
  build() {
    const o = (Save.data && Save.data.settings && Save.data.settings.keys) || {}; const m = {}, rev = {};
    for (const a in KEY_DEF) { m[a] = KEY_DEF[a].slice(); if (o[a]) m[a][0] = o[a]; }
    for (const a in m) for (const c of m[a]) if (!(c in rev)) rev[c] = a;
    this.map = m; this.rev = rev; return m;
  },
  act(code) { if (!this.rev) this.build(); return this.rev[code] || null; },
  held(a) { return (this.map || this.build())[a].some(c => keysDown.has(c)); },
  label(code) {
    if (!code) return '—'; const sp = { Space: '空格', ShiftLeft: '左Shift', ShiftRight: '右Shift', Escape: 'Esc', Enter: 'Enter', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: 'Tab', Backquote: '`', Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', ControlLeft: '左Ctrl', AltLeft: '左Alt', CapsLock: 'Caps' };
    if (sp[code]) return sp[code]; if (/^Key/.test(code)) return code.slice(3); if (/^Digit/.test(code)) return code.slice(5); if (/^Numpad/.test(code)) return '小键盘' + code.slice(6); return code;
  },
  primary(a) { return (this.map || this.build())[a][0]; },
};
const inPlay = () => UI.cur === 'battle' && G && !G.over && !G.paused && !$('#modal').classList.contains('on');
window.addEventListener('keydown', e => {
  SFX.init(); keysDown.add(e.code);
  if (Keys.capturing) return;
  if (e.target && e.target.closest && e.target.closest('input,select,textarea')) return;
  const a = Keys.act(e.code); const battle = UI.cur === 'battle';
  if (a in DIR_ACT) { const d = DIR_ACT[a]; Input.dirStack = Input.dirStack.filter(x => x !== d); Input.dirStack.push(d); if (battle) e.preventDefault(); }
  if (a === 'fire' && battle) { Input.fire = true; if (!e.repeat) Input.fireBufT = 0.2; e.preventDefault(); }
  if (a === 'dodge' && battle) { e.preventDefault(); if (!e.repeat && inPlay()) Input.dodge = true; }
  if (e.repeat) return;
  if (battle && inPlay()) { if (a === 'sub') Input.sub = true; if (a === 'abil') Input.abil = true; if (a === 'turret') Input.turret = true; }
  if (a === 'pause' && battle && G && !G.over) { e.preventDefault(); if (G.paused) { if (UI.navBack && $('#modal').classList.contains('on') && !$('#modal-box.pause')) return; UI.closeModal(); G.paused = false; } else UI.showPause(false); }
  if (UI._rewardKeys && $('#modal').classList.contains('on') && /^Digit[123]$/.test(e.code)) { const c = $$('#modal .cards .card')[+e.code.slice(5) - 1]; if (c) c.click(); }
});
window.addEventListener('keyup', e => {
  keysDown.delete(e.code);
  const a = Keys.act(e.code);
  if (a in DIR_ACT && !Keys.held(a)) Input.dirStack = Input.dirStack.filter(x => x !== DIR_ACT[a]);
  if (a === 'fire' && !Keys.held('fire')) Input.fire = false;
});
const keysDown = new Set();
window.addEventListener('blur', () => { Input.dirStack = []; Input.fire = false; Input.dodge = false; Input.touchFire = false; Input.padFire = false; keysDown.clear(); });

function setupTouch() {
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches;
  document.body.classList.toggle('is-touch', isTouch);
  // v7：浮动摇杆（左半屏任意处按下即以该点为中心）+ 可调死区 + 轴向迟滞，减少斜向抖动
  const joy = $('#joy'), knob = $('#joy-knob'); let jid = null, cx = 0, cy = 0;
  const st = () => Save.data.settings;
  const setDir = (dx, dy) => {
    const d = Math.hypot(dx, dy), dz = st().joyDead != null ? st().joyDead : 14;
    if (d < dz) { Input.touchDir = -1; return; }
    const cur = Input.touchDir, ax = Math.abs(dx), ay = Math.abs(dy), H = 1.25;
    let horiz = ax > ay; if (cur === 1 || cur === 3) horiz = ax * H >= ay; else if (cur === 0 || cur === 2) horiz = ax >= ay * H;
    Input.touchDir = horiz ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
  };
  const upd = e => {
    let dx = e.clientX - cx, dy = e.clientY - cy; const r = joy.getBoundingClientRect();
    const d = Math.hypot(dx, dy), max = r.width / 2 - 20; const kx = d > max ? dx * max / d : dx, ky = d > max ? dy * max / d : dy;
    knob.style.transform = `translate(${kx}px,${ky}px)`; setDir(dx, dy);
  };
  const begin = (e, floating) => {
    SFX.init(); jid = e.pointerId; joy.style.transform = '';
    const r = joy.getBoundingClientRect(); const hx = r.left + r.width / 2, hy = r.top + r.height / 2;
    if (floating) { joy.style.transform = `translate(${e.clientX - hx}px,${e.clientY - hy}px)`; cx = e.clientX; cy = e.clientY; joy.classList.add('float'); } else { cx = hx; cy = hy; }
    upd(e);
  };
  joy.addEventListener('pointerdown', e => { e.stopPropagation(); begin(e, false); joy.setPointerCapture(e.pointerId); });
  const zone = $('#scr-battle');
  zone.addEventListener('pointerdown', e => {
    if (jid != null || e.pointerType === 'mouse' || st().joyFloat === false || !document.body.classList.contains('is-touch')) return;
    if (e.target.closest('button,.tbtn,.hud-top,.boss-bar,#modal,.statusbar') || (document.body.classList.contains('left-hand') ? e.clientX < innerWidth * 0.5 : e.clientX > innerWidth * 0.5) || e.clientY < innerHeight * 0.18) return;
    begin(e, true); try { zone.setPointerCapture(e.pointerId); } catch (_) {}
  });
  const mv = e => { if (e.pointerId === jid) upd(e); };
  joy.addEventListener('pointermove', mv); zone.addEventListener('pointermove', mv);
  const end = e => { if (e.pointerId !== jid) return; jid = null; knob.style.transform = ''; joy.style.transform = ''; joy.classList.remove('float'); Input.touchDir = -1; };
  ['pointerup', 'pointercancel'].forEach(t => { joy.addEventListener(t, end); zone.addEventListener(t, end); });
  const hold = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', e => { SFX.init(); b.setPointerCapture(e.pointerId); b.classList.add('on'); on(); e.preventDefault(); }); const f = () => { b.classList.remove('on'); off && off(); }; b.addEventListener('pointerup', f); b.addEventListener('pointercancel', f); };
  hold('#t-fire', () => { Input.touchFire = true; Input.fireBufT = 0.2; }, () => Input.touchFire = false);
  hold('#t-sub', () => Input.sub = true); hold('#t-abil', () => Input.abil = true); hold('#t-tur', () => Input.turret = true); hold('#t-dodge', () => Input.dodge = true);
}

let lastT = performance.now(), hudT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (Battle.active && G) {
    updateBattle(dt); Battle.render();
    hudT -= dt; if (hudT <= 0) { hudT = 0.08; UI.hud(); }
  }
}

['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, () => SFX.init(), { capture: true, passive: true }));
window.addEventListener('load', () => {
  Save.load();
  Battle.init($('#game'));
  setupTouch();
  $('#btn-new').onclick = () => { SFX.init(); SFX.play('ui'); UI.guardNew(() => UI.fade(() => UI.showSelect())); };
  $('#btn-continue').onclick = () => { SFX.init(); SFX.play('pick'); UI.fade(() => Run.restore()); };
  $('#btn-multi').onclick = () => { SFX.init(); SFX.play('ui'); UI.showMulti(); };
  $('#btn-daily').onclick = () => { SFX.init(); UI.guardNew(() => UI.startDaily()); };
  $('#btn-codex').onclick = () => { SFX.init(); UI.showCodex(); };
  $('#btn-settings').onclick = () => { SFX.init(); UI.showSettings(); };
  $('#btn-ranks').onclick = () => { SFX.init(); SFX.play('ui'); UI.showRanks(); };
  $$('[data-back]').forEach(b => b.onclick = () => UI.fade(() => UI.showTitle()));
  $('#btn-pause').onclick = () => UI.showPause(false);
  window.addEventListener('resize', () => { if (UI.cur === 'battle') UI.fitCanvas(); });
  loadAssets(p => $('#load-fill').style.width = (p * 100) + '%').then(() => {
    setTimeout(() => UI.showTitle(), 250);
    requestAnimationFrame(frame);
  });
});
// 调试/测试钩子
window.__SC = { get G() { return G; }, Run, UI, Meta, Save, Input, Coop, Net, Battle };
