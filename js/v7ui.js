'use strict';
// ===== v7：界面操作——键盘/手柄菜单导航、Esc 返回、卡牌对比、快速过渡、记住选择、操作说明、操作设置 =====
(function () {
  const S = () => Save.data.settings;
  const body = document.body;

  // ---------- 外观设置应用：界面缩放 / 触控按钮大小 / 左手模式 / 快速过渡 ----------
  UI.applyPrefs = function () {
    const s = S(); const r = document.documentElement.style;
    r.setProperty('--ui-scale', ((s.uiScale || 100) / 100).toFixed(2));
    r.setProperty('--tb', ((s.btnScale || 100) / 100).toFixed(2));
    body.classList.toggle('left-hand', !!s.leftHand);
    body.classList.toggle('fast-fx', s.fastFx !== false);
    body.classList.toggle('ui-scaled', (s.uiScale || 100) !== 100);
    body.classList.toggle('ui-up', (s.uiScale || 100) > 100);
  };

  // ---------- 快速过渡 ----------
  UI.fade = function (cb) {
    const fast = S().fastFx !== false; const a = fast ? 150 : 300, b = fast ? 200 : 380;
    const f = $('#fade'); f.classList.remove('out'); f.classList.add('on'); f.style.animationDuration = (a / 1000) + 's';
    setTimeout(() => { cb(); setTimeout(() => { f.classList.remove('on'); f.classList.add('out'); f.style.animationDuration = (b / 1000) + 's'; setTimeout(() => { f.classList.remove('out'); f.style.animationDuration = ''; }, b + 20); }, 40); }, a);
  };

  // ---------- 记住上次的出征选择 ----------
  const _sel = UI.showSelect;
  UI.showSelect = function () {
    const L = Save.data.lastSel; if (L && !this._selLoaded) { Object.assign(this.sel, L); this._selLoaded = true; }
    const r = _sel.apply(this, arguments);
    const go = $('#btn-go'); const old = go.onclick;
    go.onclick = e => { Save.data.lastSel = Object.assign({}, this.sel); Save.save(); old && old.call(go, e); };
    return r;
  };

  // ---------- 菜单导航 ----------
  const NAV_SEL = 'button:not([disabled]), .card:not(.sold):not(.disabled), .chip:not(.locked), .ccard:not(.locked), .lch:not([disabled]), input:not([type=hidden]), select, [data-t], .mp-opt';
  let cur = null;
  const modalOn = () => $('#modal').classList.contains('on');
  const root = () => modalOn() ? $('#modal-box') : $('.screen.active');
  const visible = e => { if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') return false; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden'; };
  const items = () => { const R = root(); if (!R) return []; return $$(NAV_SEL, R).filter(e => visible(e) && !e.closest('.touch,.hud-bottom,#hud-mate') && !(e.closest('.card') && e.closest('.card') !== e && e.tagName !== 'BUTTON')); };
  const center = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  UI.navFocus = function (e) {
    if (cur && cur !== e) cur.classList.remove('nav-focus');
    cur = e; if (!e) return; e.classList.add('nav-focus');
    try { e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {}
    if (e.matches('input,select')) e.focus(); else if (document.activeElement && document.activeElement.matches('input,select')) document.activeElement.blur();
  };
  const preferred = list => list.find(e => e.matches('.mbtn')) || list.find(e => e.matches('.mnode.reach')) || list.find(e => e.matches('.card')) || list.find(e => e.matches('.btn.primary')) || list.find(e => e.matches('.btn')) || list[0];
  UI.navMove = function (d) {
    body.classList.add('nav-kb');
    const list = items(); if (!list.length) return;
    if (!cur || !list.includes(cur)) return this.navFocus(preferred(list));
    const [cx, cy] = center(cur); let best = null, bs = 1e9;
    for (const e of list) {
      if (e === cur) continue; const [x, y] = center(e); const dx = x - cx, dy = y - cy;
      const main = d === 0 ? -dy : d === 2 ? dy : d === 1 ? dx : -dx; const ortho = d === 0 || d === 2 ? Math.abs(dx) : Math.abs(dy);
      if (main <= 4) continue; const sc = main + ortho * 2.2; if (sc < bs) { bs = sc; best = e; }
    }
    if (best) { this.navFocus(best); SFX.play && SFX.play('ui'); }
  };
  UI.navOK = function () {
    body.classList.add('nav-kb');
    const list = items(); if (!cur || !list.includes(cur)) { const p = preferred(list); if (p) this.navFocus(p); return; }
    if (cur.matches('input,select')) return;
    cur.click();
  };
  const BACK_IDS = ['pz-resume', 'tut-ok', 'st-ok', 'rk-close', 'cx-ok', 'rm-c', 'sh-leave', 'ev-ok', 'cf-no', 'mp-cancel', 'nl-ok', 'lb-back'];
  UI.navBack = function () {
    if (modalOn()) {
      const b = $('#modal-box'); let t = null;
      for (const id of BACK_IDS) { const x = $('#' + id, b); if (x && !x.disabled && visible(x)) { t = x; break; } }
      if (!t) t = $$('button', b).find(x => !x.disabled && visible(x) && /^(返回|关闭|完成|取消|离开)/.test(x.textContent.trim()));
      if (t) { SFX.play && SFX.play('ui'); t.click(); }
      return;
    }
    const scr = $('.screen.active'); if (!scr) return;
    const bk = $('[data-back], #lb-back', scr); if (bk && visible(bk)) return bk.click();
    if (UI.cur === 'map') { const m = $('#sb-menu'); if (m) m.click(); }
  };
  // 屏幕 / 弹窗切换时重置焦点
  const reset = () => { if (cur) cur.classList.remove('nav-focus'); cur = null; if (body.classList.contains('nav-kb')) setTimeout(() => { if (!cur) { const l = items(); const p = preferred(l); if (p) UI.navFocus(p); } }, 60); };
  new MutationObserver(reset).observe($('#modal-box'), { childList: true });
  new MutationObserver(reset).observe($('#modal'), { attributes: true, attributeFilter: ['class'] });
  const _go = UI.go; UI.go = function () { const r = _go.apply(this, arguments); reset(); return r; };
  window.addEventListener('pointerdown', () => { body.classList.remove('nav-kb'); if (cur) cur.classList.remove('nav-focus'); cur = null; }, true);
  window.addEventListener('mousemove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3 && body.classList.contains('nav-kb')) { body.classList.remove('nav-kb'); } }, true);

  const NAVK = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
  window.addEventListener('keydown', e => {
    if (Keys.capturing || UI.cur === 'loading') return;
    const inField = e.target && e.target.closest && e.target.closest('input,select,textarea');
    const battleLive = UI.cur === 'battle' && !modalOn();
    if (battleLive) return;
    if (UI.cur === 'battle' && e.code === 'Escape' && modalOn() && $('#modal-box.pause')) return; // 交给暂停切换
    let d = NAVK[e.code]; if (d == null && !inField) { const a = Keys.act(e.code); if (a in DIR_ACT && !/^Arrow/.test(e.code)) d = DIR_ACT[a]; }
    if (d != null) { if (inField && (d === 1 || d === 3)) return; e.preventDefault(); UI.navMove(d); return; }
    if (e.repeat) return;
    if (e.code === 'Escape' || (e.code === 'Backspace' && !inField)) { e.preventDefault(); UI.navBack(); if (UI.cur === 'battle') e.stopImmediatePropagation(); return; }
    if (inField) { if (e.code === 'Enter') { const n = e.target.parentElement && e.target.parentElement.querySelector('button'); if (n) n.click(); } return; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === Keys.primary('fire') || (e.code === 'Space' && cur)) { e.preventDefault(); UI.navOK(); }
  });

  // ---------- 卡牌对比：显示加入后属性变化 ----------
  const STAT_NAMES = { dmg: ['伤害', 1], fireRate: ['射速', 1], speed: ['移速', 1], hp: ['生命', 0], cdr: ['冷却缩减', 1], crit: ['暴击', 1], bulletSpeed: ['弹速', 1], gold: ['金币', 1], bounce: ['弹射', 0], burn: ['燃烧', 0], chain: ['连锁', 0], wingmen: ['僚机', 0], postHeal: ['战后回复', 0], armor: ['护甲', 1], pierce: ['穿透', 0] };
  UI.statDelta = function (id) {
    try {
      const r = Run.r; if (!r || !MOD_BY_ID[id]) return '';
      const A = Object.assign({}, Run.stats()); const sets0 = (A.sets || []).slice();
      r.modules.push(id); Run._stats = null; const B = Object.assign({}, Run.stats()); r.modules.pop(); Run._stats = null; Run.stats();
      const out = [];
      for (const k in STAT_NAMES) { const a = +A[k] || 0, b = +B[k] || 0; if (Math.abs(b - a) < 1e-6) continue; const [n, pct] = STAT_NAMES[k]; const v = pct ? Math.round((b - a) * 100) + '%' : +(b - a).toFixed(1); out.push(`<span class="${b > a ? 'up' : 'dn'}">${n} ${b > a ? '+' : ''}${v}</span>`); }
      const ns = (B.sets || []).filter(x => !sets0.includes(x)); if (ns.length) out.push(`<span class="set">激活套装 ${ns.map(x => (TAGS[x.replace(/\d+$/, '')] || {}).name + x.match(/\d+$/)[0]).join('、')}</span>`);
      return out.length ? `<div class="cmp" title="与当前构筑相比">${out.slice(0, 4).join('')}</div>` : '';
    } catch (e) { return ''; }
  };
  const _card = UI.cardHTML;
  UI.cardHTML = function (c, extra, opts) {
    let h = _card.apply(this, arguments);
    if (this._cmp && c && c.kind === 'module' && !(opts && opts.sold) && !c.sold) { const d = this.statDelta(c.id); if (d) { let i = h.indexOf('<div class="ds">'); if (i < 0) i = h.lastIndexOf('</div>'); h = h.slice(0, i) + d + h.slice(i); } }
    return h;
  };
  const withCmp = fn => function () { this._cmp = true; try { return fn.apply(this, arguments); } finally { this._cmp = false; } };
  UI.showReward = withCmp(UI.showReward); UI.renderShop = withCmp(UI.renderShop);

  // ---------- 操作说明（首次战斗 / 暂停菜单）----------
  UI.controlsHTML = function () {
    const pad = body.classList.contains('pad-mode'), touch = body.classList.contains('is-touch') && !pad;
    const k = a => `<kbd>${pad ? V7.glyph(a) : Keys.label(Keys.primary(a))}</kbd>`;
    const mv = pad ? '<kbd>左摇杆</kbd>/<kbd>十字键</kbd>' : `<kbd>${Keys.label(Keys.primary('up'))}${Keys.label(Keys.primary('left'))}${Keys.label(Keys.primary('down'))}${Keys.label(Keys.primary('right'))}</kbd> / 方向键`;
    const rows = touch ? [['🕹', '移动', '左半屏任意处按下拖动（浮动摇杆）'], ['🔥', '攻击', '按住「开火」连发；可在设置里开启自动开火'], ['💨', '闪避', '朝摇杆方向冲刺，期间无敌'], ['🎯', '副武器 / 技能', '右侧按钮，转圈表示冷却']]
      : [['🕹', '移动', mv], ['🔥', '攻击', k('fire') + ' 按住连发，轻点也不会丢失'], ['💨', '闪避', k('dodge') + ' 朝移动方向冲刺，无敌帧；冷却中提前按会自动缓冲'], ['🚀', '副武器', k('sub')], ['⚡', '底盘技能', k('abil')], ['🛠', '炮塔（工程车）', k('turret')], ['⏸', '暂停', pad ? '<kbd>☰</kbd>' : '<kbd>Esc</kbd>']];
    return `<div class="ctl-grid">${rows.map(r => `<div class="ctl"><span class="ci">${r[0]}</span><b>${r[1]}</b><span>${r[2]}</span></div>`).join('')}</div>
      <ul class="ctl-tips"><li>拐角会自动吸附车道；贴墙时同时按住两个方向可沿墙滑行</li><li>坦克周围的蓝色圆环是闪避冷却，闪绿光表示可再次闪避</li><li>菜单可用方向键 / 手柄十字键选择，Enter / A 确认，Esc / B 返回</li></ul>`;
  };
  UI.showControls = function (onClose, first) {
    const b = this.modal(`<h2>操作说明</h2><div class="subt">${first ? '第一次出征？花 10 秒熟悉一下操作' : '可在「设置 → 操作」里改键'}</div>${this.controlsHTML()}<div class="row-btns">${first ? '<button class="btn ghost" id="tut-set">改键设置</button>' : ''}<button class="btn primary" id="tut-ok">${first ? '开始战斗' : '返回'}</button></div>`, 'controls');
    $('#tut-ok').onclick = () => { Save.data.tutSeen = true; Save.save(); this.closeModal(); onClose && onClose(); };
    const ts = $('#tut-set'); if (ts) ts.onclick = () => { Save.data.tutSeen = true; Save.save(); this.showSettings(() => { this.closeModal(); onClose && onClose(); }); };
  };
  const _sb = UI.showBattle;
  UI.showBattle = function (cfg) {
    const r = _sb.apply(this, arguments);
    if (!Save.data.tutSeen && !(typeof Net !== 'undefined' && Net.role) && !(Coop.on && Coop.mode === 'online') && !navigator.webdriver) {
      setTimeout(() => { if (UI.cur === 'battle' && G && !G.over && !modalOn()) { G.paused = true; UI.showControls(() => { if (G) G.paused = false; }, true); } }, 450);
    }
    return r;
  };
  const _pause = UI.showPause;
  UI.showPause = function (fromMap) {
    const r = _pause.apply(this, arguments); const b = $('#modal-box');
    const set = $('#pz-set', b); if (set && !$('#pz-ctl', b)) { set.insertAdjacentHTML('afterend', '<button class="btn big" id="pz-ctl"><span class="bi">⌨</span>操作说明</button>'); $('#pz-ctl').onclick = () => this.showControls(() => this.showPause(fromMap)); }
    return r;
  };

  // ---------- 设置：操作 ----------
  const _set = UI.showSettings;
  UI.showSettings = function (back) {
    const r = _set.apply(this, arguments); const b = $('#modal-box'); const s = S();
    const rs = $('#st-reset', b); if (rs) rs.onclick = () => this.confirm('重置全部存档？', '军衔、蓝图、图鉴与进行中的征程都会被清除，且无法恢复。', '重置', () => { Save.reset(); this.toast('存档已重置'); this.showSettings(back); }, () => this.showSettings(back));
    const tabs = $('.set-tabs', b); if (!tabs) return r;
    const tg = (k, n, def, hint) => { const on = s[k] == null ? def : !!s[k]; return `<div class="toggle"><span>${n}${hint ? `<small>${hint}</small>` : ''}</span><button class="btn sm ${on ? 'primary' : ''}" data-k7="${k}" data-def="${def ? 1 : 0}">${on ? '开' : '关'}</button></div>`; };
    const sl = (k, n, min, max, def, unit) => `<div class="slider"><span>${n}</span><input type="range" min="${min}" max="${max}" step="1" value="${s[k] != null ? s[k] : def}" data-v7="${k}"><b id="sv7-${k}">${s[k] != null ? s[k] : def}${unit}</b></div>`;
    const touch = body.classList.contains('is-touch');
    const sec = document.createElement('div'); sec.className = 'set-sec ctl-sec';
    sec.innerHTML = `<h3>🕹 操作</h3><div class="ctl-cols"><div><h4>键位（点击后按下新按键）</h4><div class="rebind">${Object.keys(KEY_DEF).map(a => `<div class="rb"><span>${KEY_NAMES[a]}</span><button class="btn sm" data-rb="${a}">${Keys.label(Keys.primary(a))}</button><small>${KEY_DEF[a].slice(1).map(Keys.label).join(' / ')}</small></div>`).join('')}</div>
      <div class="rb-foot"><button class="btn sm ghost" id="rb-reset">恢复默认键位</button><small>方向键、小键盘、Enter 等为本地双人 P2 保留 · 手柄：A 攻击 B 闪避 X 副武器 Y 技能 RB 炮塔</small></div></div>
      <div>${tg('hitStop', '命中停顿', true, '击毁/受击瞬间轻微定格')}${tg('flash', '画面闪烁', true, '受击红闪')}${tg('cdRing', '坦克冷却环', true)}${tg('autoPause', '切出窗口自动暂停', true)}${tg('aimAssist', '辅助瞄准', touch, '开火时自动转向对齐的敌人')}${tg('autoFire', '自动开火', false, '炮口正对敌人时自动射击')}${tg('fastFx', '快速过渡', true)}
      ${sl('uiScale', '界面缩放', 85, 120, 100, '%')}${touch ? sl('joyDead', '摇杆死区', 6, 30, 14, 'px') + sl('btnScale', '按钮大小', 80, 140, 100, '%') + tg('joyFloat', '浮动摇杆', true) + tg('leftHand', '左手模式', false, '摇杆在右，按钮在左') : ''}
      <div class="toggle"><span>操作说明</span><button class="btn sm" id="st-ctl">查看</button></div></div></div>`;
    const game = $$('.set-sec', tabs).find(x => /游戏/.test(x.textContent.slice(0, 8)));
    if (game) game.after(sec); else tabs.appendChild(sec);
    $$('[data-k7]', sec).forEach(x => x.onclick = () => { const k = x.dataset.k7, def = x.dataset.def === '1'; const on = !(s[k] == null ? def : !!s[k]); s[k] = on; Save.save(); x.classList.toggle('primary', on); x.textContent = on ? '开' : '关'; UI.applyPrefs(); SFX.play('ui'); });
    $$('[data-v7]', sec).forEach(x => x.oninput = () => { const k = x.dataset.v7; s[k] = +x.value; $('#sv7-' + k).textContent = x.value + (k === 'joyDead' ? 'px' : '%'); UI.applyPrefs(); clearTimeout(UI._s7); UI._s7 = setTimeout(() => Save.save(), 250); });
    $('#st-ctl', sec).onclick = () => this.showControls(() => this.showSettings(back));
    $('#rb-reset', sec).onclick = () => { s.keys = {}; Save.save(); Keys.build(); V7.refreshKeys(); this.toast('已恢复默认键位'); $$('[data-rb]', sec).forEach(x => x.textContent = Keys.label(Keys.primary(x.dataset.rb))); };
    $$('[data-rb]', sec).forEach(btn => btn.onclick = () => UI.captureKey(btn.dataset.rb, btn, () => $$('[data-rb]', sec).forEach(x => x.textContent = Keys.label(Keys.primary(x.dataset.rb)))));
    return r;
  };
  UI.captureKey = function (a, btn, done) {
    if (Keys.capturing) return; Keys.capturing = true; btn.textContent = '按下按键…'; btn.classList.add('capturing');
    const fin = () => { Keys.capturing = false; btn.classList.remove('capturing'); window.removeEventListener('keydown', h, true); done && done(); };
    const h = e => {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.code === 'Escape') return fin();
      if (P2_RESERVED.has(e.code)) { this.toast('该键为本地双人 P2 保留，请换一个'); return; }
      const s = S(); s.keys = s.keys || {}; const old = Keys.primary(a);
      for (const o in KEY_DEF) if (o !== a && Keys.primary(o) === e.code) { s.keys[o] = old; if (old === KEY_DEF[o][0]) delete s.keys[o]; this.toast(`「${KEY_NAMES[o]}」已换成 ${Keys.label(old)}`); }
      if (KEY_DEF[a].slice(1).includes(e.code)) { this.toast('这是该动作的备用键，已保留'); }
      s.keys[a] = e.code; if (e.code === KEY_DEF[a][0]) delete s.keys[a];
      Save.save(); Keys.build(); V7.refreshKeys(); SFX.play('pick'); fin();
    };
    setTimeout(() => window.addEventListener('keydown', h, true), 0);
  };

  window.addEventListener('load', () => setTimeout(() => { UI.applyPrefs(); Keys.build(); }, 0));
})();
