'use strict';
// ===== 启动、输入与主循环 =====
const KEYDIR = { KeyW: 0, ArrowUp: 0, KeyD: 1, ArrowRight: 1, KeyS: 2, ArrowDown: 2, KeyA: 3, ArrowLeft: 3 };
window.addEventListener('keydown', e => {
  SFX.init();
  if (e.code in KEYDIR) { const d = KEYDIR[e.code]; Input.dirStack = Input.dirStack.filter(x => x !== d); Input.dirStack.push(d); e.preventDefault(); }
  if (e.code === 'KeyJ') { Input.fire = true; e.preventDefault(); }
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) Input.dodge = true; }
  if (e.repeat) return;
  if (e.code === 'KeyK') Input.sub = true;
  if (e.code === 'KeyL' || e.code === 'ShiftLeft') Input.abil = true;
  if (e.code === 'KeyI') Input.turret = true;
  if ((e.code === 'Escape' || e.code === 'KeyP') && UI.cur === 'battle' && G && !G.over) { if (G.paused) { UI.closeModal(); G.paused = false; } else UI.showPause(false); }
  if (UI._rewardKeys && $('#modal').classList.contains('on') && /^Digit[123]$/.test(e.code)) { const c = $$('#modal .cards .card')[+e.code.slice(5) - 1]; if (c) c.click(); }
});
window.addEventListener('keyup', e => {
  if (e.code in KEYDIR) { const d = KEYDIR[e.code]; if (!Object.entries(KEYDIR).some(([k, v]) => v === d && k !== e.code && keysDown.has(k))) Input.dirStack = Input.dirStack.filter(x => x !== d); }
  if (e.code === 'KeyJ') Input.fire = false;
});
const keysDown = new Set();
window.addEventListener('keydown', e => keysDown.add(e.code)); window.addEventListener('keyup', e => keysDown.delete(e.code));
window.addEventListener('blur', () => { Input.dirStack = []; Input.fire = false; Input.dodge = false; Input.touchFire = false; keysDown.clear(); });

function setupTouch() {
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches;
  document.body.classList.toggle('is-touch', isTouch);
  const joy = $('#joy'), knob = $('#joy-knob'); let jid = null;
  const upd = e => {
    const r = joy.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy), max = r.width / 2 - 20; if (d > max) { dx *= max / d; dy *= max / d; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    Input.touchDir = d < 12 ? -1 : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
  };
  joy.addEventListener('pointerdown', e => { SFX.init(); jid = e.pointerId; joy.setPointerCapture(e.pointerId); upd(e); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === jid) upd(e); });
  const end = e => { if (e.pointerId !== jid) return; jid = null; knob.style.transform = ''; Input.touchDir = -1; };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  const hold = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', e => { SFX.init(); b.setPointerCapture(e.pointerId); b.classList.add('on'); on(); e.preventDefault(); }); const f = () => { b.classList.remove('on'); off && off(); }; b.addEventListener('pointerup', f); b.addEventListener('pointercancel', f); };
  hold('#t-fire', () => Input.touchFire = true, () => Input.touchFire = false);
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
