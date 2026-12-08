// ===== v4 界面：进化/特训/诅咒卡、补给营地、HUD（连杀/目标/悬赏/据点/冷却环/延迟血条）、悬赏节点、图鉴 =====
(function () {
  const modImg = (id, cls) => `<span class="mi one ${cls || 'lg'}" style="background-image:url(assets/ui/mod/${id}.webp)"></span>`;
  UI.v4Icon = modImg;
  UI.fade = function (cb) { const f = $('#fade'); f.classList.remove('out'); f.classList.add('on'); setTimeout(() => { cb(); setTimeout(() => { f.classList.remove('on'); f.classList.add('out'); setTimeout(() => f.classList.remove('out'), 380); }, 60); }, 300); };
  const _set = UI.showSettings;
  UI.showSettings = function (back) { if (Save.data.settings.lighting == null) Save.data.settings.lighting = true; return _set.call(this, back); };
  // ---------- 卡牌 ----------
  const _card = UI.cardHTML;
  UI.cardHTML = function (c, extra, opts) {
    if (c.kind === 'evo') {
      const ev = EVOS[Run.r.main];
      return `<div class="card r3 evo" style="--tc:#ffe066;--rc:#ffe066"><div class="frame"></div><div class="ic">${modImg('evo_' + Run.r.main)}</div><span class="tg">★ 武器进化</span><div class="nm">${ev.name}</div><div class="rr">${MAINS[Run.r.main].name} → 进化形态</div><div class="ds">${ev.desc}</div><div class="sp">条件达成：主炮 +2 · ${TAGS[ev.tag].name} 2 件</div>${extra || ''}</div>`;
    }
    if (c.kind === 'abil') {
      const ch = Run.r.chassis, lv = (Run.r.abil || 0) + 1;
      return `<div class="card r2 abil" style="--tc:#6fe3ff;--rc:#6fe3ff"><div class="frame"></div><div class="ic">${modImg('ab_' + ch)}</div><span class="tg">底盘特训</span><div class="nm">${CHASSIS[ch].ability} Lv${lv + 1}</div><div class="rr">${CHASSIS[ch].name}底盘技能升级</div><div class="ds">${ABILS[ch][lv - 1]}</div>${extra || ''}</div>`;
    }
    if (c.kind === 'module') {
      const m = MOD_BY_ID[c.id];
      if (m && m.curse) return `<div class="card r4 curse" style="--tc:#ff3b5c;--rc:#ff3b5c"><div class="frame"></div><div class="ic">${modIcon(m, 'lg')}</div><span class="tg">☠ 诅咒模块</span><div class="nm">${m.name}</div><div class="rr">高风险 · 高回报</div><div class="ds">${m.desc}</div><div class="sp" style="color:#ff8aa0">诅咒模块不计入套装，可在商店删除</div>${extra || ''}</div>`;
    }
    return _card.call(this, c, extra, opts);
  };
  const _cn = UI.cardName;
  UI.cardName = function (c) {
    if (c.kind === 'evo') return '进化·' + EVOS[Run.r.main].name;
    if (c.kind === 'abil') return '底盘特训 Lv' + ((Run.r.abil || 0) + 1);
    return _cn.call(this, c);
  };
  // ---------- 奖励弹窗：额外奖励说明 ----------
  const _rw = UI.showReward;
  UI.showReward = function (cards, info) {
    _rw.call(this, cards, info);
    const bon = Run._v4bonus || []; Run._v4bonus = [];
    const st = info.stats || {};
    const sum = $('#modal .sum');
    if (sum && bon.length) sum.insertAdjacentHTML('afterend', `<div class="v4bonus">${bon.map(t => `<span>★ ${t}</span>`).join('')}</div>`);
    if (sum && info.maxStreak >= 5) sum.insertAdjacentHTML('beforeend', `<span>最高连杀 ${info.maxStreak}</span>`);
  };
  // ---------- 补给营地 ----------
  UI.showRest = function () {
    this.go('map'); Music.scene('shop', 'shop'); this.statusbar(); this.buildPanel();
    const opts = Run.restOptions();
    const hint = Run.evoHint();
    const b = this.modal(`<img class="hero-img" src="assets/ev/veteran.jpg" ${IMG_FALLBACK}><div class="event-box"><img src="assets/node_rest.png"><div><h2 style="text-align:left">补给营地</h2><div class="event-text">篝火、热汤和一台还能用的焊机。天亮前只来得及做一件事。</div>${hint && !Run.evoReady() ? `<div class="evo-hint">${modImg('evo', 'sm')} ${hint}</div>` : ''}</div></div><div class="choices">${opts.map((o, i) => `<button class="btn ${o.id === 'evo' ? 'primary' : ''}" data-i="${i}" ${o.ok ? '' : 'disabled'}>${String.fromCharCode(65 + i)}. ${o.t}</button>`).join('')}</div><div id="ev-res"></div>`);
    $$('.choices .btn', b).forEach(btn => btn.onclick = () => {
      const res = opts[+btn.dataset.i].f(); Run._stats = null; SFX.play('pick'); Run.saveRun({ k: 'map' }); $$('.choices .btn', b).forEach(x => x.disabled = true);
      $('#ev-res').innerHTML = `<div class="result">${res}</div><div class="row-btns"><button class="btn primary" id="ev-ok">继续</button></div>`;
      $('#ev-ok').onclick = () => { this.closeModal(); this.showMap(); }; this.statusbar(); this.buildPanel();
    });
  };
  // ---------- 构筑面板 ----------
  const _bp = UI.buildPanel;
  UI.buildPanel = function () {
    _bp.call(this);
    const r = Run.r, ch = r.chassis, lv = (r.abil || 0) + 1, ev = EVOS[r.main];
    let h = `<h4>进化与特训</h4>`;
    if (ev) h += `<div class="v4row ${r.evo === r.main ? 'on' : ''}">${modImg('evo_' + r.main, 'md')}<div><b>${r.evo === r.main ? '已进化：' : '进化目标：'}${ev.name}</b><small>${ev.desc}</small>${r.evo === r.main ? '' : `<small class="hint">${Run.evoHint()}</small>`}</div></div>`;
    h += `<div class="v4row">${modImg('ab_' + ch, 'md')}<div><b>${CHASSIS[ch].ability} Lv${lv}</b>${ABILS[ch].map((d, i) => `<small class="${i < lv - 1 ? 'got' : ''}">Lv${i + 2}：${d}</small>`).join('')}</div></div>`;
    const box = $('#build'); const k = box.querySelector('h4:nth-of-type(2)');
    if (k) k.insertAdjacentHTML('beforebegin', h); else box.insertAdjacentHTML('beforeend', h);
  };
  // ---------- 路线图：悬赏标记 ----------
  const _map = UI.showMap;
  UI.showMap = function () {
    _map.call(this);
    const nodes = $$('#map-inner .mnode'); let i = 0;
    for (const row of Run.r.map.floors) for (const n of row) { const b = nodes[i++]; if (b && n.bounty) { b.classList.add('bounty'); b.insertAdjacentHTML('beforeend', `<i class="bty" title="悬赏目标">${modImg('bounty', 'sm')}</i>`); } }
  };
  const _ni = UI.nodeInfo;
  UI.nodeInfo = function (n) {
    _ni.call(this, n);
    if (n.bounty) { const t = $('#modal .event-text'); if (t) t.insertAdjacentHTML('afterend', `<div class="unlocks" style="color:#ffb84d">${modImg('bounty', 'sm')} 悬赏：本场会出现一名强化精英，击毁获得 ${BAL.v4cfg.bountyGold} 金币并提升奖励品质。</div>`); }
  };
  // ---------- 战斗 HUD ----------
  const _hb = UI.buildHudBottom;
  UI.buildHudBottom = function () {
    _hb.call(this);
    const r = Run.r, lv = (r.abil || 0) + 1;
    for (const id of ['#ab-sub', '#ab-abil', '#ab-tur', '#ab-dodge', '#t-sub', '#t-abil', '#t-tur', '#t-dodge']) { const e = $(id); if (e && !e.querySelector('.cring')) e.insertAdjacentHTML('beforeend', '<i class="cring"></i>'); }
    const ab = $('#ab-abil'); if (ab && lv > 1) ab.insertAdjacentHTML('beforeend', `<b class="wlv">Lv${lv}</b>`);
    const am = $('#ab-main'); if (am && r.evo === r.main && EVOS[r.main]) am.insertAdjacentHTML('beforeend', `<b class="evo-tag">★${EVOS[r.main].name}</b>`);
    if (!$('#hud-lag')) { const bar = $('.hp-bar'); if (bar) bar.insertAdjacentHTML('afterbegin', '<em id="hud-lag"></em>'); }
    if (!$('#hud-v4')) $('#hud-top').insertAdjacentHTML('afterend', '<div id="hud-v4"></div><div id="hud-toast"></div>');
  };
  const _hud = UI.hud;
  let lastHp = 0, toastKey = '';
  UI.hud = function () {
    _hud.call(this);
    if (!G || !G.v4) return; const v = G.v4, p = G.p, S = G.S;
    const lag = $('#hud-lag'); if (lag) lag.style.width = Math.max(0, v.lagHp / p.maxHp * 100) + '%';
    const hb = $('.hp-bar'); if (hb) { if (p.hp < lastHp - 0.5) { hb.classList.remove('hit'); void hb.offsetWidth; hb.classList.add('hit'); } hb.classList.toggle('low', p.hp / p.maxHp < 0.3); lastHp = p.hp; }
    // 冷却环
    const cdr = 1 - (S.cdr || 0);
    const ring = (ids, val, max) => { const f = val > 0 ? Math.min(1, val / max) : 0; for (const id of ids) { const e = $(id); if (!e) continue; const c = e.querySelector('.cring'); if (c) c.style.setProperty('--f', (f * 360).toFixed(0) + 'deg'); } };
    ring(['#ab-sub', '#t-sub'], p.subCd, SUBS[Run.r.sub].cd * cdr * (1 - 0.1 * ((Run.r.wlv && Run.r.wlv.sub) || 0)));
    ring(['#ab-abil', '#t-abil'], p.abilCd, CHASSIS[Run.r.chassis].abilityCd * cdr);
    ring(['#ab-tur', '#t-tur'], p.turretCd, 9 * cdr);
    ring(['#ab-dodge', '#t-dodge'], p.dodgeCd || 0, dodgeSpec().cd * cdr);
    // 信息条
    const parts = [];
    if (v.streak >= 2) parts.push(`<span class="chip-s streak ${v.streak >= 10 ? 'hot' : ''}">${modImg('streak', 'xs')}${v.streak} 连杀</span>`);
    if (v.obj) { const ok = v4ObjCheck(false); const pr = v4ObjProgress(); parts.push(`<span class="chip-s obj ${pr === '✘' ? 'fail' : ok ? 'ok' : ''}">${modImg('obj', 'xs')}${OBJECTIVES[v.obj.id].name} ${pr}</span>`); }
    if (v.bounty && v.bounty.spawned && !v.bounty.killed && !v.bounty.fled) parts.push(`<span class="chip-s bty">${modImg('bounty', 'xs')}悬赏 ${v.bounty.name}${v.bountyT > 0 ? ' · ' + Math.ceil(v.bountyT) + 's' : ''}</span>`);
    else if (v.bounty && v.bounty.killed) parts.push(`<span class="chip-s bty ok">${modImg('bounty', 'xs')}悬赏完成</span>`);
    if (G.caps) parts.push(`<span class="chip-s caps">${G.caps.map(c => `<b class="${c.own >= 1 ? 'own' : c.cont ? 'cont' : ''}" style="--o:${(c.own * 100).toFixed(0)}%">${c.name}</b>`).join('')}</span>`);
    if (v.ev) parts.push(`<span class="chip-s ev">⚠ ${BATTLE_EVENTS[v.ev.id] ? BATTLE_EVENTS[v.ev.id].name : ''}</span>`);
    if (p.odT > 0) parts.push(`<span class="chip-s od">超频 ${p.odT.toFixed(1)}s</span>`);
    const hv = $('#hud-v4'); const html = parts.join(''); if (hv && hv._h !== html) { hv.innerHTML = html; hv._h = html; }
    const ts = $('#hud-toast'); if (ts) { const key = v.msg && v.msg.life > 0 ? v.msg.t : ''; if (key !== toastKey) { toastKey = key; ts.textContent = key; ts.classList.toggle('on', !!key); } }
  };
  // ---------- 图鉴：诅咒模块与进化 ----------
  const _cx = UI.showCodex;
  UI.showCodex = function (tab) {
    if (tab === 'evos') {
      const body = Object.entries(EVOS).map(([id, e]) => `<div class="cx">${modImg('evo_' + id, 'md')}<div class="n" style="color:#ffe066">${MAINS[id].name} → ${e.name}</div><div class="d">${e.desc}</div><div>条件：主炮 +2 且 ${TAGS[e.tag].name} 模块 ≥2</div></div>`).join('')
        + Object.entries(ABILS).map(([ch, a]) => `<div class="cx">${modImg('ab_' + ch, 'md')}<div class="n" style="color:#6fe3ff">${CHASSIS[ch].name}·${CHASSIS[ch].ability}</div><div class="d">${a.map((d, i) => `Lv${i + 2}：${d}`).join('<br>')}</div></div>`).join('');
      _cx.call(this, 'enemies');
      $('#modal .codex').innerHTML = body; $$('#modal [data-t]').forEach(x => x.classList.toggle('sel', false));
    } else {
      const mp = Meta.modulePool; Meta.modulePool = function () { return mp.call(this).concat(MODULES.filter(m => m.curse).map(m => m.id)); };
      try { _cx.call(this, tab); } finally { Meta.modulePool = mp; }
    }
    const tabs = $('#modal .tabs'); if (tabs && !tabs.querySelector('[data-t="evos"]')) { const c = el('div', 'chip' + (tab === 'evos' ? ' sel' : ''), '进化与特训'); c.dataset.t = 'evos'; c.onclick = () => this.showCodex('evos'); tabs.appendChild(c); }
  };
})();
