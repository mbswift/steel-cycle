'use strict';
// ===== 界面 =====
const WEAPON_ICON = { standard: '◉', shotgun: '⁂', laser: '═', grenade: '◓', railgun: '⚡', flame: '♨', tesla: 'ϟ', mine: '✹', missile: '➶', shield: '⛨', emp: '◎', air: '✈', drone: '✣', repair: '✚', decoy: '◌' };
// 套装标签：bounce5 → 弹射5；combo:plasma → 联动·等离子
function setLabel(s) { if (s.startsWith('evo:')) { const e = EVOS[s.slice(4)]; return e ? '★' + e.name : s; } if (s.startsWith('combo:')) { const c = COMBOS.find(x => x.id === s.slice(6)); return c ? '联动·' + c.name : s; } if (!TAGS[s.slice(0, -1)]) return s; return TAGS[s.slice(0, -1)].name + s.slice(-1); }
function wlvTag(slot) { const l = (Run.r && Run.r.wlv && Run.r.wlv[slot]) || 0; return l ? `<b class="wlv">+${l}</b>` : ''; }
const IMG_FALLBACK = 'onerror="this.style.display=\'none\'"';
const UI = {
  cur: 'loading', sel: { chassis: 'light', main: 'standard', sub: 'mine', rank: 0 },
  go(id) {
    const from = $('#scr-' + this.cur), to = $('#scr-' + id);
    if (from && from !== to) { from.classList.remove('active'); }
    to.classList.add('active'); this.cur = id; this.closeModal();
    if (id === 'title') TitleFX.start(); else TitleFX.stop();
    if (id === 'title' || id === 'select') Music.scene('title', 'title'); else if (id === 'map') Music.scene('map', 'map');
    document.body.dataset.zone = Run.r && Run.r.map ? (Run.r.map.final || Run.r.map.zone >= 3 ? 3 : Run.r.map.zone) : 0;
  },
  toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(this._tt); this._tt = setTimeout(() => t.classList.remove('on'), ms || 2600); },
  modal(html, cls) { const m = $('#modal'), b = $('#modal-box'); b.className = 'modal-box ' + (cls || ''); b.innerHTML = html; m.classList.add('on'); b.scrollTop = 0; return b; },
  closeModal() { $('#modal').classList.remove('on'); },
  fade(cb) { const f = $('#fade'); f.classList.add('on'); setTimeout(() => { cb(); setTimeout(() => f.classList.remove('on'), 60); }, 300); },

  // ---------- 标题 ----------
  showTitle() {
    this.go('title');
    const d = Save.data; $('#daily-date').textContent = todayKey().slice(4, 6) + '/' + todayKey().slice(6);
    $('#title-meta').innerHTML = `最高军衔：<b style="color:var(--gold)">${RANKS[d.maxRank].name}</b> · 出征 ${d.runs} 次 · 通关 ${d.wins} 次 · 累计击毁 ${d.totalKills}<br>最高分 ${d.best || 0} · 已解锁模块 ${Meta.modulePool().length}/${MODULES.length}`;
  },
  // ---------- 选择 ----------
  showSelect() {
    this.go('select'); const d = Save.data; const s = this.sel;
    if (!d.unlockedChassis.includes(s.chassis)) s.chassis = 'light'; if (!d.unlockedMain.includes(s.main)) s.main = 'standard'; if (!d.unlockedSub.includes(s.sub)) s.sub = 'mine'; s.rank = Math.min(s.rank, d.maxRank);
    const cl = $('#chassis-list'); cl.innerHTML = '';
    for (const id in CHASSIS) {
      const c = CHASSIS[id]; const locked = !d.unlockedChassis.includes(id);
      const e = el('div', 'ccard' + (s.chassis === id ? ' sel' : '') + (locked ? ' locked' : ''), `<div class="portrait"><img class="pt" src="assets/ui/portrait_${id}.jpg" onerror="this.src='assets/${c.sprite}.png';this.className='spr'"></div><div class="nm">${c.name}</div><div class="ds">${c.desc}</div><div class="st"><span>❤ ${c.hp}</span><span>➤ ${c.speed}</span><span>L：${c.ability}</span></div>${locked ? `<div class="lock">🔒 ${c.unlock}</div>` : ''}`);
      e.onclick = () => { if (locked) return UI.toast('解锁条件：' + c.unlock); s.chassis = id; SFX.play('ui'); this.showSelect(); };
      cl.appendChild(e);
    }
    const chips = (box, defs, unl, key) => {
      const b = $(box); b.innerHTML = '';
      for (const id in defs) { const lk = !unl.includes(id); const c = el('div', 'chip' + (s[key] === id ? ' sel' : '') + (lk ? ' locked' : ''), (lk ? '🔒 ' : weaponIcon(id, 'sm') + ' ') + defs[id].name); c.onclick = () => { if (lk) return UI.toast('解锁条件：' + defs[id].unlock); s[key] = id; SFX.play('ui'); this.showSelect(); }; b.appendChild(c); }
      b.appendChild(el('div', 'chip-desc', defs[s[key]].desc));
    };
    chips('#main-list', MAINS, d.unlockedMain, 'main'); chips('#sub-list', SUBS, d.unlockedSub, 'sub');
    $('#rank-name').textContent = `${s.rank} · ${RANKS[s.rank].name}`;
    $('#rank-rules').innerHTML = s.rank === 0 ? '标准难度（通关后解锁更高军衔，共 10 级）' : RANKS.slice(1, s.rank + 1).map((r, i) => `${i + 1}. ${r.rule}`).join('<br>');
    $('#rank-dec').onclick = () => { s.rank = Math.max(0, s.rank - 1); this.showSelect(); };
    $('#rank-inc').onclick = () => { if (s.rank >= d.maxRank) return UI.toast('通关当前最高军衔后解锁下一级'); s.rank = Math.min(10, s.rank + 1); this.showSelect(); };
    $('#btn-go').onclick = () => { SFX.play('pick'); Run.start({ chassis: s.chassis, main: s.main, sub: s.sub, rank: s.rank }); UI.fade(() => UI.showMap()); };
  },
  startDaily() {
    const seed = hashStr('steelcycle-daily-' + todayKey()); const rng = new RNG(seed);
    const ch = rng.pick(Object.keys(CHASSIS)), mn = rng.pick(Object.keys(MAINS)), sb = rng.pick(Object.keys(SUBS));
    const lb = (Save.data.daily[todayKey()] || []).slice(0, 5);
    this.modal(`<h2>每日挑战</h2><div class="subt">固定种子 #${seed.toString(16).toUpperCase()} · 所有人同图同池，比拼分数</div>
      <div class="sum"><span>底盘：${CHASSIS[ch].name}</span><span>主炮：${MAINS[mn].name}</span><span>副武器：${SUBS[sb].name}</span><span>军衔：3 · ${RANKS[3].name}</span></div>
      <div class="lb"><b>今日本机成绩</b>${lb.length ? lb.map((x, i) => `<div><span>#${i + 1} ${CHASSIS[x.chassis].name}${x.win ? ' 🏆' : ''}</span><b>${x.score}</b></div>`).join('') : '<div><span>还没有成绩</span></div>'}</div>
      <div class="row-btns"><button class="btn ghost" id="d-cancel">取消</button><button class="btn primary" id="d-go">开始挑战</button></div>`);
    $('#d-cancel').onclick = () => this.closeModal();
    $('#d-go').onclick = () => { Run.start({ chassis: ch, main: mn, sub: sb, rank: 3, daily: true, seed }); UI.fade(() => UI.showMap()); };
  },
  // ---------- 状态栏与构筑 ----------
  statusbar() {
    const r = Run.r; const mh = Run.maxHp(); const z = r.map.zone;
    $('#statusbar').innerHTML = `<span class="zone">${z >= 3 ? '终局 · 鹰巢' : `第${z + 1}战区<span class="zn"> · ${ZONES[z].name}</span>`}</span>
      <span class="sb-hp">❤ <span class="bar"><i style="width:${r.hp / mh * 100}%"></i></span> ${Math.ceil(r.hp)}/${mh}</span>
      <span class="sb-gold">◆ ${r.gold}</span><span>${r.daily ? '每日挑战' : '军衔 ' + RANKS[r.rank].name}</span><span class="spacer"></span>
      <button class="btn sm" id="sb-build">构筑</button><button class="btn sm ghost" id="sb-menu">菜单</button>`;
    $('#sb-build').onclick = () => $('#build').classList.toggle('open');
    $('#sb-menu').onclick = () => this.showPause(true);
  },
  buildPanel() {
    const r = Run.r, S = Run.stats(), tc = Run.tagCounts();
    const ml = weaponLvOf('main'), sl = weaponLvOf('sub');
    let h = `<h4>当前构筑</h4><div class="loadout"><img src="assets/${CHASSIS[r.chassis].sprite}.png"><div><b>${CHASSIS[r.chassis].name}底盘</b> <small>L:${CHASSIS[r.chassis].ability}${(r.abil||0)?(' Lv'+(r.abil+1)):''}</small></div><div>主炮：${weaponIcon(r.main, 'sm')} ${MAINS[r.main].name}${wlvTag('main')}${r.evo===r.main && EVOS[r.main] ? ' · ★'+EVOS[r.main].name : ''}<div class="upg-hint">${mainUpgDesc(ml)}</div></div><div>副武：${weaponIcon(r.sub, 'sm')} ${SUBS[r.sub].name}${wlvTag('sub')}<div class="upg-hint">${subUpgDesc(r.sub, sl)}</div></div></div>`;
    h += `<h4>流派套装</h4>`;
    for (const tag in SETS) {
      const n = tc[tag] || 0; const T_ = TAGS[tag];
      h += `<div class="tagrow" style="color:${T_.color}"><span class="tagdot" style="background:${T_.color}">${T_.icon}</span><b>${T_.name}</b><span class="pips">${[0, 1, 2, 3, 4, 5, 6].map(i => `<i class="${i < n ? 'on' : ''}${i === 2 || i === 4 ? ' mark' : ''}"></i>`).join('')}</span> ${n}</div>`;
      if (n) h += `<div class="setinfo ${n >= 3 ? 'on' : ''}">3件：${SETS[tag][3].desc}</div><div class="setinfo ${n >= 5 ? 'on' : ''}">5件：${SETS[tag][5].desc}</div>` + (SETS7[tag] && n >= 4 ? `<div class="setinfo ${n >= 7 ? 'on' : ''}">7件：${SETS7[tag].desc}</div>` : '');
    }
    h += `<h4>跨流派联动</h4>` + COMBOS.map(cb => { const on = cb.tags.every(t => (tc[t] || 0) >= 2); return `<div class="setinfo combo ${on ? 'on' : ''}">${cb.tags.map(t => TAGS[t].icon).join('+')} <b>${cb.name}</b>（各 2 件）：${cb.desc}</div>`; }).join('');
    h += `<h4>模块（${r.modules.length}）</h4><div class="modlist">` + (r.modules.length ? r.modules.map(id => { const m = MOD_BY_ID[id]; return `<div class="mod" style="border-color:${TAGS[m.tag].color}">${modIcon(m, 'md')}<div><div class="n">${m.name} <small style="color:${RARITY[m.r].color}">${RARITY[m.r].name}</small></div><div class="d">${m.desc}</div></div></div>`; }).join('') : '<small>还没有模块，每场战斗后三选一。</small>') + '</div>';
    h += `<h4>操作</h4><div class="keys">WASD/方向键 移动 · J 攻击 · 空格 闪避<br>K 副武器 · L/Shift 底盘技能 · I 炮塔(工程车)<br>P/Esc 暂停</div>`;
    $('#build').innerHTML = h;
  },
  // ---------- 路线图 ----------
  showMap() {
    this.go('map'); this.statusbar(); this.buildPanel();
    const m = Run.r.map; const inner = $('#map-inner'); const svg = $('#map-svg');
    inner.querySelectorAll('.mnode,.map-title,.map-you,.fog,.map-legend').forEach(e => e.remove());
    const floors = m.floors; const FH = innerWidth < 600 ? 92 : 100, top = 150; const H = top + (floors.length - 1) * FH + 110; inner.style.height = H + 'px';
    const width = inner.clientWidth || 600;
    const LN = m.lanes || 4; const pos = n => ({ x: (n.lane + 0.5) / LN * width, y: top + (floors.length - 1 - n.floor) * FH + (m.final ? 120 : 0) });
    const title = el('div', 'map-title', m.final ? '终局战区 · 鹰巢' : `第 ${m.zone + 1} 战区 · ${ZONES[m.zone].name}`); inner.prepend(title);
    const reach = Run.reachable(); const visited = m.visited || [];
    let under = '', lines = '', hot = '';
    for (const row of floors) for (const n of row) for (const nid of n.next) {
      const t = Run.nodeById(nid); if (!t) continue; const a = pos(n), b = pos(t); const my = (a.y + b.y) / 2;
      const d = `M${a.x},${a.y} C${a.x},${my} ${b.x},${my} ${b.x},${b.y}`;
      const done = visited.includes(n.id) && visited.includes(nid); const live = m.cur === n.id && reach.includes(nid);
      under += `<path d="${d}" class="p-under"/>`;
      if (done) hot += `<path d="${d}" class="p-done"/>`; else if (live) hot += `<path d="${d}" class="p-live-glow"/><path d="${d}" class="p-live"/>`; else lines += `<path d="${d}" class="p-ink"/>`;
    }
    if (!m.cur) for (const n of floors[0]) { const a = pos(n); hot += `<path d="M${a.x},${H - 6} L${a.x},${a.y + 30}" class="p-live"/>`; }
    svg.setAttribute('viewBox', `0 0 ${width} ${H}`);
    svg.innerHTML = `<defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
      <style>.p-under{fill:none;stroke:rgba(0,0,0,.5);stroke-width:7;stroke-linecap:round}.p-ink{fill:none;stroke:var(--ink);stroke-width:2.5;stroke-dasharray:2 9;stroke-linecap:round;animation:dash 6s linear infinite}
      .p-done{fill:none;stroke:#ffd34d;stroke-width:4;stroke-linecap:round;filter:url(#glow);opacity:.9}
      .p-live-glow{fill:none;stroke:rgba(255,200,80,.35);stroke-width:10;stroke-linecap:round;filter:url(#glow);animation:pglow 1.4s ease-in-out infinite}
      .p-live{fill:none;stroke:#fff1b8;stroke-width:3.5;stroke-dasharray:10 8;stroke-linecap:round;animation:dash .9s linear infinite}
      @keyframes dash{to{stroke-dashoffset:-36}}@keyframes pglow{50%{opacity:.35}}</style>` + under + lines + hot;
    inner.appendChild(el('div', 'fog', ''));
    title.appendChild(el('div', 'map-legend', `<span><i style="background:#ffd34d;box-shadow:0 0 6px #ffd34d"></i>已走过</span><span><i style="background:#fff1b8"></i>可前往</span><span><i class="ink"></i>未知路线</span>`));
    for (const row of floors) for (const n of row) {
      const p = pos(n); const nt = NODE_TYPES[n.type]; const isR = reach.includes(n.id);
      const b = el('button', 'mnode' + (isR ? ' reach' : '') + (visited.includes(n.id) ? ' visited' : '') + (m.cur === n.id ? ' cur' : '') + (n.type === 'boss' || n.type === 'final' ? ' boss' : ''), `<img src="assets/${n.type === 'escort' && n.sub === 'capture' ? 'node_capture' : nt.icon}.png" alt=""><span class="lbl">${n.type === 'boss' ? BOSSES[ZONES[m.zone].boss].name : n.type === 'escort' ? (n.sub === 'capture' ? '夺取' : '护送') : nt.name}</span>`);
      b.style.left = p.x + 'px'; b.style.top = p.y + 'px'; b.title = nt.desc;
      if (isR) b.onclick = () => { SFX.play('pick'); UI.nodeInfo(n); };
      inner.appendChild(b);
    }
    { const curN = m.cur ? Run.nodeById(m.cur) : null; const p = curN ? pos(curN) : { x: width / 2, y: H - 20 };
      const you = el('div', 'map-you', `<img src="assets/${CHASSIS[Run.r.chassis].sprite}.png" alt="">`); you.style.left = p.x + 'px'; you.style.top = (p.y - (curN ? (curN.type === 'boss' ? 46 : 32) : 0)) + 'px'; inner.appendChild(you); }
    // 滚动到当前位置
    const sc = $('#map-scroll'); const curN = m.cur ? Run.nodeById(m.cur) : null; const y = curN ? pos(curN).y : H;
    requestAnimationFrame(() => { sc.scrollTop = Math.max(0, y - sc.clientHeight * 0.6); });
    if (!this._mapResize) { this._mapResize = true; window.addEventListener('resize', () => { if (this.cur === 'map' && !$('#modal').classList.contains('on')) this.showMap(); }); }
  },
  nodeInfo(n) {
    const nt = NODE_TYPES[n.type]; const boss = n.type === 'boss' ? BOSSES[ZONES[Run.r.map.zone].boss] : n.type === 'final' ? BOSSES.eagle : n.type === 'ghost' ? BOSSES.ghost : null;
    const name = boss ? boss.name : n.type === 'escort' ? (n.sub === 'capture' ? '夺取据点' : '护送补给车') : nt.name;
    const desc = boss ? boss.desc : n.type === 'escort' ? (n.sub === 'capture' ? '站在中央据点内累计占领 20 秒；敌人在点内会阻止占领。' : '补给车只在你靠近时前进，护送它抵达北侧终点。') : nt.desc;
    const warn = Run.r.flags.double ? '<div class="unlocks" style="color:#ff6a5a">⚠ 军火库警报：本场敌人加倍！</div>' : '';
    this.modal(`<div class="event-box"><img src="assets/${n.type === 'escort' && n.sub === 'capture' ? 'node_capture' : nt.icon}.png"><div><h2 style="text-align:left">${name}</h2><div class="event-text">${desc}</div>${warn}</div></div><div class="row-btns"><button class="btn ghost" id="ni-c">再想想</button><button class="btn primary" id="ni-go">出击</button></div>`);
    $('#ni-c').onclick = () => this.closeModal(); $('#ni-go').onclick = () => { this.closeModal(); this.fade(() => Run.enterNode(n.id)); };
  },
  // ---------- 战斗 ----------
  showBattle(cfg) {
    this.go('battle'); document.body.classList.toggle('engineer', Run.r.chassis === 'engineer');
    document.body.dataset.zone = Math.min(3, cfg.zone); document.body.classList.toggle('bossfight', !!cfg.boss);
    if (cfg.boss) { Music.scene('boss', cfg.boss === 'eagle' ? 'final' : 'boss'); setTimeout(() => Music.sting('boss'), 400); } else Music.scene('battle', 'z' + Math.min(2, cfg.zone));
    Input.dirStack = []; Input.fire = false; Input.touchFire = false; Input.touchDir = -1;
    this.buildHudBottom(); $('#boss-bar').classList.toggle('on', !!cfg.boss);
    requestAnimationFrame(() => { this.fitCanvas(); startBattle(cfg); Battle.active = true; this.fitCanvas(); if (cfg.boss) this.bossSplash(cfg.boss); });
  },
  bossSplash(kind) {
    const b = BOSSES[kind]; if (!b || !G) return; G.paused = true;
    const d = el('div', 'boss-splash', `<img src="assets/ui/splash_${kind}.jpg" onerror="this.remove()"><div class="bs-txt"><small>警告 · 强敌出现</small><b>${b.name}</b><span>${b.desc}</span></div>`);
    document.body.appendChild(d); SFX.play('warn');
    const end = () => { if (!d.parentNode) return; d.classList.add('out'); setTimeout(() => d.remove(), 400); if (G && !$('#modal').classList.contains('on')) G.paused = false; };
    d.onclick = end; setTimeout(end, 2400);
  },
  fitCanvas() {
    const st = $('#stage'); const s = Math.floor(Math.min(st.clientWidth, st.clientHeight) - 8); const cv = $('#game');
    const fb = Math.round(clamp(s * 0.04, 10, 26)); $('#board').style.setProperty('--fb', fb + 'px');
    cv.style.width = cv.style.height = Math.max(200, s - fb * 2) + 'px'; Battle.resize();
  },
  buildHudBottom() {
    const r = Run.r; const ch = CHASSIS[r.chassis];
    const ml = weaponLvOf('main'), slv = weaponLvOf('sub');
    const sets = Run.stats().sets.map(setLabel).join(' ') || '无套装';
    $('#hud-bottom').innerHTML = `<div class="abg" data-t="武器"><div class="ab" id="ab-main" title="${mainUpgDesc(ml)}"><span class="key">J</span>${weaponIcon(r.main, 'sm')} <span class="an">攻击 · ${MAINS[r.main].name}</span>${wlvTag('main')}</div><div class="ab" id="ab-sub" title="${subUpgDesc(r.sub, slv)}"><span class="key">K</span>${weaponIcon(r.sub, 'sm')} <span class="an">${SUBS[r.sub].name}</span>${wlvTag('sub')}<i class="cdv"></i></div></div>`
      + `<div class="abg" data-t="机动"><div class="ab" id="ab-dodge"><span class="key kw">空格</span><span class="an">闪避</span><i class="cdv"></i></div><div class="ab" id="ab-abil" title="${ch.ability}"><span class="key">L</span><span class="an">${ch.ability}</span><i class="cdv"></i></div>${r.chassis === 'engineer' ? `<div class="ab" id="ab-tur"><span class="key">I</span><span class="an">炮塔</span><i class="cdv"></i></div>` : ''}</div>`
      + `<div class="abg sets-g"><span class="sets">${sets}</span></div>`;
    $('#t-sub').innerHTML = `${weaponIcon(r.sub, 'tc')}<br><small style="color:#fff;font-size:10px">${SUBS[r.sub].name}</small><i class="cdm"></i>`;
    $('#t-abil').innerHTML = `技能<br><small style="color:#fff;font-size:10px">${ch.ability}</small><i class="cdm"></i>`;
    $('#t-tur').innerHTML = `炮塔<i class="cdm"></i>`;
    const td = $('#t-dodge'); if (td) td.innerHTML = `闪避<i class="cdm"></i>`;
  },
  hud() {
    if (!G) return; const p = G.p; const S = G.S;
    const pct = Math.max(0, p.hp / p.maxHp * 100);
    $('#hud-hp').style.width = pct + '%'; $('#hud-armor').style.width = (G.armor / p.maxHp * 100) + '%';
    $('#hud-hptext').textContent = `${Math.ceil(Math.max(0, p.hp))} / ${p.maxHp}` + (G.armor > 0 ? ` (+${Math.round(G.armor)})` : '');
    $('#hud-gold').textContent = '◆ ' + Run.r.gold;
    let obj = G.objective;
    if (G.mode === 'battle' || G.mode === 'elite') { const left = G.spawnQueue.length + G.tanks.filter(t => t.kind === 'enemy' && !t.dead).length; obj += ` · 剩余 ${left}`; }
    if (G.mode === 'defend') obj += ` · 坚守 ${Math.max(0, Math.ceil(G.timeLeft))} 秒`;
    if (G.truck || G.capture) obj += ` · 进度 ${Math.round(G.progress * 100)}%`;
    $('#hud-obj').textContent = obj;
    const bb = G.cfg.boss ? Bosses.bar() : null; $('#boss-bar').classList.toggle('on', !!bb);
    if (bb) { $('#boss-name').textContent = `${bb.name} · 第${bb.phase}阶段`; $('#boss-fill').style.width = (bb.hp / bb.max * 100) + '%'; }
    const cdr = 1 - (S.cdr || 0);
    const setCd = (id, tid, v, max) => { const e = $(id); if (e) { e.querySelector('.cdv').style.width = (v > 0 ? (1 - v / max) * 100 : 100) + '%'; e.classList.toggle('ready', v <= 0); } const t = $(tid); if (t) t.querySelector('.cdm').style.transform = `scaleY(${v > 0 ? v / max : 0})`; };
    setCd('#ab-sub', '#t-sub', p.subCd, SUBS[Run.r.sub].cd * cdr * (1 - 0.1 * weaponLvOf('sub'))); setCd('#ab-abil', '#t-abil', p.abilCd, CHASSIS[Run.r.chassis].abilityCd * cdr); setCd('#ab-tur', '#t-tur', p.turretCd, 9 * cdr); setCd('#ab-dodge', '#t-dodge', p.dodgeCd || 0, dodgeSpec().cd * cdr);
  },
  // ---------- 奖励 ----------
  cardHTML(c, extra, opts) {
    opts = opts || {};
    if (c.kind === 'module') {
      const m = MOD_BY_ID[c.id]; const tg = TAGS[m.tag]; const n = (Run.tagCounts()[m.tag] || 0);
      const next = m.tag !== 'gen' ? (n + 1 >= 5 ? `集齐 ${n + 1}/5 → ${SETS[m.tag][5].desc}` : n + 1 >= 3 ? `${tg.name} ${n + 1}/3 ✔ ${SETS[m.tag][3].desc}` : `${tg.name}套装进度 ${n + 1}/3`) : '';
      return `<div class="card r${m.r}" style="--tc:${tg.color};--rc:${RARITY[m.r].color}"><div class="frame"></div><div class="ic">${modIcon(m, 'lg')}</div><span class="tg">${tg.icon} ${tg.name}</span><div class="nm">${m.name}</div><div class="rr">${RARITY[m.r].name}模块</div><div class="ds">${m.desc}</div>${next ? `<div class="sp">${next}</div>` : ''}${extra || ''}</div>`;
    }
    if (c.kind === 'upgrade') {
      const id = c.slot === 'main' ? Run.r.main : Run.r.sub; const d = c.slot === 'main' ? MAINS[id] : SUBS[id];
      const cur = weaponLvOf(c.slot); const lv = (opts.sold || c.sold) ? cur : cur + 1;
      const eff = c.slot === 'main' ? mainUpgDesc(lv) : subUpgDesc(id, lv);
      return `<div class="card r2 upg" style="--tc:#ff9a3a;--rc:#ffb84d"><div class="frame"></div><div class="ic">${weaponIcon('upgrade', 'lg')}</div><span class="tg">武器改装</span><div class="nm">${d.name} +${lv}</div><div class="rr">${c.slot === 'main' ? '主炮' : '副武器'}升级 · 最高 +${WEAPON_MAX_LV}</div><div class="ds">${eff}</div>${extra || ''}</div>`;
    }
    const d = c.kind === 'main' ? MAINS[c.id] : SUBS[c.id]; const cur = c.kind === 'main' ? MAINS[Run.r.main].name : SUBS[Run.r.sub].name;
    return `<div class="card r3 wpn" style="--tc:#ffd34d;--rc:#ffd34d"><div class="frame"></div><div class="ic">${weaponIcon(c.id, 'lg')}</div><span class="tg">${c.kind === 'main' ? '主炮' : '副武器'}</span><div class="nm">${d.name}</div><div class="rr">替换当前：${cur}</div><div class="ds">${d.desc}</div>${extra || ''}</div>`;
  },
  cardName(c) {
    if (c.kind === 'module') return MOD_BY_ID[c.id].name;
    if (c.kind === 'upgrade') { const id = c.slot === 'main' ? Run.r.main : Run.r.sub; const d = c.slot === 'main' ? MAINS[id] : SUBS[id]; return `${d.name} 改装 +${weaponLvOf(c.slot)}`; }
    return (c.kind === 'main' ? MAINS : SUBS)[c.id].name;
  },
  showReward(cards, info) {
    const b = this.modal(`${info.treasure ? `<img class="hero-img" src="assets/ev/armory.jpg" ${IMG_FALLBACK}>` : ''}<h2>${info.treasure ? '军火库' : '作战胜利'}</h2><div class="subt">选择一项战利品（三选一）</div>
      <div class="sum">${info.treasure ? '' : `<span>击毁 ${info.kills}</span>`}<span>◆ +${info.gold} ${info.treasure ? '库存金币' : '完成奖励'}</span>${info.heal ? `<span>❤ +${info.heal} 战地维修</span>` : ''}<span>当前 ❤ ${Math.ceil(Run.r.hp)}/${Run.maxHp()}</span></div>
      ${info.unlocks && info.unlocks.length ? `<div class="unlocks">★ 新解锁：${info.unlocks.join('、')}</div>` : ''}
      <div class="cards">${cards.map(c => this.cardHTML(c)).join('')}</div><div class="row-btns"><button class="btn ghost" id="rw-skip">跳过（+${BAL.econ.skipGold} 金币）</button></div>`);
    this._rewarding = false;
    $$('.card', b).forEach((e, i) => e.onclick = () => { if (this._rewarding) return; this._rewarding = true; e.classList.add('focus'); $$('.card', b).forEach(x => { if (x !== e) x.style.pointerEvents = 'none'; }); Run.takeReward(cards[i]); Run.saveRun({ k: 'afterReward' }); this.toast('获得：' + this.cardName(cards[i])); setTimeout(() => UI.fade(() => Run.afterReward()), 250); });
    $('#rw-skip').onclick = () => { if (this._rewarding) return; this._rewarding = true; Run.takeReward(null); Run.saveRun({ k: 'afterReward' }); UI.fade(() => Run.afterReward()); };
    this._rewardKeys = cards;
  },
  // ---------- 商店 ----------
  showShop(shop) {
    this.go('map'); Music.scene('shop', 'shop'); this.statusbar(); this.buildPanel(); this._shop = shop; this._shopOpen = false; this.renderShop();
  },
  renderShop() {
    const _bx = $('#modal-box'); const keepScroll = this._shopOpen && $('#modal').classList.contains('on') ? _bx.scrollTop : 0; this._shopOpen = true;
    const shop = this._shop; const r = Run.r; const full = r.hp >= Run.maxHp();
    const card = it => {
      const extra = it.sold ? `<div class="sold-stamp">已购买</div>` : `<div class="price">◆ ${it.price}</div>`;
      const html = this.cardHTML(it, extra, { sold: !!it.sold });
      return html.replace('class="card', `class="card${it.sold ? ' sold' : ''}${!it.sold && r.gold < it.price ? ' cant' : ''}`);
    };
    const b = this.modal(`<img class="hero-img" src="assets/ev/shop.jpg" ${IMG_FALLBACK}><h2>前线商店</h2><div class="subt">◆ 持有金币：<b style="color:var(--gold)">${r.gold}</b> · ❤ ${Math.ceil(r.hp)}/${Run.maxHp()}</div>
      <div class="cards">${shop.items.map(card).join('')}</div>
      <div class="row-btns"><button class="btn" id="sh-rep" ${full || r.gold < shop.repairPrice ? 'disabled' : ''}>${full ? '装甲完好' : '修车 +30% 生命（◆' + shop.repairPrice + '）'}</button><button class="btn" id="sh-rem" ${shop.removed || !r.modules.length || r.gold < shop.removePrice ? 'disabled' : ''}>${shop.removed ? '已删除一次' : '删除模块（◆' + shop.removePrice + '）'}</button><button class="btn primary" id="sh-leave">离开商店</button></div>`, 'shop');
    b.scrollTop = keepScroll;
    $$('.card', b).forEach((e, i) => e.onclick = () => {
      const it = shop.items[i]; if (!it || it.sold || this._buying) return;
      if (r.gold < it.price) return this.toast('金币不足');
      if (it.kind === 'upgrade' && !Run.canUpgrade(it.slot)) return this.toast('已达最高等级');
      this._buying = true; r.gold -= it.price; it.sold = true; Run.takeReward(it); Save.save(); Run.saveRun({ k: 'shop', shop });
      this.toast('已购买：' + this.cardName(it)); this.statusbar(); this.buildPanel(); this._buying = false; this.renderShop();
    });
    $('#sh-rep').onclick = () => {
      if (full) return this.toast('装甲完好'); if (r.gold < shop.repairPrice) return this.toast('金币不足');
      const h = Math.round(Run.maxHp() * 0.3); r.gold -= shop.repairPrice; Run.heal(h); SFX.play('pick');
      this.toast('已修复 ❤+' + h); this.statusbar(); Run.saveRun({ k: 'shop', shop }); this.renderShop();
    };
    $('#sh-rem').onclick = () => { if (shop.removed) return this.toast('本店只能删除一次'); if (r.gold < shop.removePrice) return this.toast('金币不足'); this.removePicker(); };
    $('#sh-leave').onclick = () => { this._shopOpen = false; this.closeModal(); this.showMap(); };
  },
  removePicker() {
    const r = Run.r; const shop = this._shop;
    const b = this.modal(`<h2>删除模块</h2><div class="subt">精简构筑，让流派更纯粹</div><div class="cards">${r.modules.map(id => this.cardHTML({ kind: 'module', id })).join('')}</div><div class="row-btns"><button class="btn ghost" id="rm-c">返回</button></div>`);
    $$('.card', b).forEach((e, i) => e.onclick = () => { const id = r.modules[i]; r.gold -= shop.removePrice; shop.removed = true; Run.removeModule(id); this.toast('已删除：' + MOD_BY_ID[id].name); this.statusbar(); this.buildPanel(); Run.saveRun({ k: 'shop', shop }); this.renderShop(); });
    $('#rm-c').onclick = () => this.renderShop();
  },
  // ---------- 事件 ----------
  showEvent(ev) {
    this.go('map'); Music.scene('shop', 'shop'); this.statusbar(); this.buildPanel();
    const r = Run.r;
    const b = this.modal(`${ev.img ? `<img class="hero-img" src="assets/${ev.img}.jpg" ${IMG_FALLBACK}>` : ''}<div class="event-box"><img src="assets/node_event.png"><div><h2 style="text-align:left">${ev.title}</h2><div class="event-text">${ev.text}</div></div></div><div class="choices">${ev.choices.map((c, i) => `<button class="btn" data-i="${i}" ${c.cond && !c.cond(r) ? 'disabled' : ''}>${String.fromCharCode(65 + i)}. ${c.t}</button>`).join('')}</div><div id="ev-res"></div>`);
    $$('.choices .btn', b).forEach(btn => btn.onclick = () => {
      const c = ev.choices[+btn.dataset.i]; const res = c.f(r); Run._stats = null; SFX.play('pick'); Run.saveRun({ k: 'map' });
      $$('.choices .btn', b).forEach(x => x.disabled = true);
      $('#ev-res').innerHTML = `<div class="result">${res}</div><div class="row-btns"><button class="btn primary" id="ev-ok">继续</button></div>`;
      $('#ev-ok').onclick = () => { if (r.hp <= 0) return Run.gameOver(false); Meta.checkAch({ gold: r.gold, maxWlv: Math.max((r.wlv || {}).main || 0, (r.wlv || {}).sub || 0) }); this.closeModal(); this.showMap(); };
      this.statusbar(); this.buildPanel();
    });
  },
  // ---------- 结算 ----------
  showOver(win, score) {
    Battle.active = false; const r = Run.r; Music.scene('over', win ? 'victory' : 'defeat'); if (!win) Music.sting('lose');
    const mins = Math.round((Date.now() - r.start) / 60000);
    this.modal(`<img class="hero-img over-img" src="assets/ui/${win ? 'victory' : 'defeat'}.jpg" ${IMG_FALLBACK}><h2>${win ? '征程完成 · 鹰巢陷落' : '战车损毁'}</h2><div class="subt">${win ? '你攻破了敌军的老鹰基地！' : '钢铁终将轮回，下一次会更强。'}</div>
      <div class="over-score">${score}</div>
      <div class="sum"><span>到达：${r.map.zone >= 3 ? '鹰巢' : '第' + (r.map.zone + 1) + '战区'}</span><span>击毁 ${r.kills}</span><span>节点 ${r.nodes}</span><span>BOSS ${r.bosses}</span><span>模块 ${r.modules.length}</span><span>${mins} 分钟</span>${r.daily ? '<span>每日挑战</span>' : ''}</div>
      ${r.unlocks.length ? `<div class="unlocks">本局解锁：${r.unlocks.join('、')}</div>` : ''}
      <div class="row-btns"><button class="btn" id="ov-title">返回标题</button><button class="btn primary" id="ov-again">再来一局</button></div>`);
    $('#ov-title').onclick = () => this.fade(() => this.showTitle());
    $('#ov-again').onclick = () => this.fade(() => r.daily ? (this.showTitle(), this.startDaily()) : this.showSelect());
  },
  // ---------- 暂停 / 设置 / 图鉴 ----------
  showPause(fromMap) {
    if (G && Battle.active) G.paused = true;
    this.modal(`<h2>${fromMap ? '菜单' : '暂停'}</h2><div class="keys">WASD/方向键 移动 · J 攻击 · 空格 闪避 · K 副武器 · L/Shift 底盘技能 · I 炮塔（工程车）</div><div class="row-btns" style="flex-direction:column;align-items:center">
      <button class="btn primary big" id="pz-resume">继续</button><button class="btn big" id="pz-set">设置</button><button class="btn big" id="pz-quit">放弃本局</button></div>`);
    $('#pz-resume').onclick = () => { this.closeModal(); if (G) G.paused = false; };
    $('#pz-set').onclick = () => this.showSettings(() => this.showPause(fromMap));
    $('#pz-quit').onclick = () => this.confirm('放弃本局？', '放弃后本局存档会被删除，并按当前进度结算。', '放弃', () => { if (G) { G.paused = false; G.over = true; } Battle.active = false; Run.r.hp = 0; Run.gameOver(false); }, () => this.showPause(fromMap));
  },
  showSettings(back) {
    const s = Save.data.settings; s.mScene = s.mScene || {};
    const row = (k, n) => `<div class="toggle"><span>${n}</span><button class="btn sm ${s[k] ? 'primary' : ''}" data-k="${k}">${s[k] ? '开' : '关'}</button></div>`;
    const slider = (k, n) => `<div class="slider"><span>${n}</span><input type="range" min="0" max="100" step="1" value="${Math.round(s[k] * 100)}" data-v="${k}"><b id="sv-${k}">${Math.round(s[k] * 100)}</b></div>`;
    const loops = Object.entries(TRACKS);
    const sceneSel = ([sc, nm, auto]) => `<label class="sel"><span>${nm}</span><select data-sc="${sc}"><option value="auto">自动${auto === 'auto' ? '（按战区/结果）' : '（' + TRACKS[auto].name + '）'}</option>${loops.map(([id, t]) => `<option value="${id}" ${s.mScene[sc] === id ? 'selected' : ''}>${t.name}</option>`).join('')}</select></label>`;
    const b = this.modal(`<h2>设置</h2>
      <div class="set-tabs"><div class="set-sec"><h3>🔊 声音</h3>
        ${slider('vMaster', '主音量')}${slider('vMusic', '音乐音量')}${slider('vSfx', '音效音量')}
        ${row('music', '背景音乐')}${row('sfx', '音效')}
        <label class="sel"><span>音乐风格</span><select id="st-style">${Object.entries(STYLES).map(([k, n]) => `<option value="${k}" ${s.mStyle === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <div class="now-playing" id="now-playing">${Music.nowName ? '♪ ' + Music.nowName : '♪ 点击任意处后开始播放'}</div>
      </div><div class="set-sec"><h3>🎼 场景曲目</h3>${SCENES.map(sceneSel).join('')}
        <div class="hint">音乐为程序实时合成，可为每个场景单独指定曲目。</div></div>
      <div class="set-sec"><h3>🎮 游戏</h3>${row('shake', '屏幕震动')}${row('dmgNum', '伤害数字')}${row('lighting', '动态光照')}
      <div class="toggle"><span>开发者：解锁全部内容</span><button class="btn sm" id="st-all">解锁</button></div>
      <div class="toggle"><span>重置存档</span><button class="btn sm" id="st-reset" style="border-color:var(--red)">重置</button></div></div></div>
      <div class="row-btns"><button class="btn primary" id="st-ok">完成</button></div>`, 'settings');
    $$('[data-k]', b).forEach(x => x.onclick = () => { s[x.dataset.k] = !s[x.dataset.k]; Save.save(); Music.applyVolume(); x.classList.toggle('primary', s[x.dataset.k]); x.textContent = s[x.dataset.k] ? '开' : '关'; });
    $$('[data-v]', b).forEach(x => x.oninput = () => { s[x.dataset.v] = x.value / 100; $('#sv-' + x.dataset.v).textContent = x.value; Music.applyVolume(); clearTimeout(this._svT); this._svT = setTimeout(() => { Save.save(); if (x.dataset.v === 'vSfx') SFX.play('coin'); }, 150); });
    $('#st-style').onchange = e => { s.mStyle = e.target.value; Save.save(); Music.refreshScene(); };
    $$('[data-sc]', b).forEach(x => x.onchange = () => { s.mScene[x.dataset.sc] = x.value; Save.save(); if (Music.sceneNow === x.dataset.sc) Music.refreshScene(); else if (x.value !== 'auto') Music.play(x.value); });
    $('#st-all').onclick = () => { Meta.unlockAll(); this.toast('已解锁全部底盘、武器、蓝图与军衔'); };
    $('#st-reset').onclick = () => { if (confirm('确定重置全部存档？')) { Save.reset(); this.toast('存档已重置'); } };
    $('#st-ok').onclick = () => { if (Music.sceneNow && Music.cur && !Music._sceneMatch()) Music.refreshScene(); if (back) back(); else { this.closeModal(); if (this.cur === 'title') this.showTitle(); } };
  },
  // ---------- 补给营地 ----------
  showRest() {
    this.go('map'); Music.scene('shop', 'shop'); this.statusbar(); this.buildPanel();
    const r = Run.r; const heal = Math.round(Run.maxHp() * BAL.heal.rest);
    const opts = [
      { t: `休整：回复 ${heal} 生命（${Math.round(BAL.heal.rest * 100)}%）`, ok: r.hp < Run.maxHp(), f: () => { Run.heal(heal); return `车组睡了个好觉。生命回复 ${heal}。`; } },
      { t: '改装：主炮或副武器升级 +1', ok: Run.canUpgrade('main') || Run.canUpgrade('sub'), f: () => { const sl = Run.canUpgrade('main') ? 'main' : 'sub'; Run.upgradeWeapon(sl); return `${sl === 'main' ? '主炮【' + MAINS[r.main].name : '副武器【' + SUBS[r.sub].name}】升级到 +${r.wlv[sl]}。`; } },
      { t: '训练：获得一个随机普通模块', ok: true, f: () => { const m = Run.randomModule(1); Run.addModule(m.id); return `新战术到手：【${m.name}】${m.desc}`; } },
    ];
    if (Run.canUpgrade('main') && Run.canUpgrade('sub')) opts.splice(2, 0, { t: '改装副武器：副武器升级 +1', ok: true, f: () => { Run.upgradeWeapon('sub'); return `副武器【${SUBS[r.sub].name}】升级到 +${r.wlv.sub}。`; } });
    const b = this.modal(`<img class="hero-img" src="assets/ev/veteran.jpg" ${IMG_FALLBACK}><div class="event-box"><img src="assets/node_rest.png"><div><h2 style="text-align:left">补给营地</h2><div class="event-text">篝火、热汤和一台还能用的焊机。天亮前只来得及做一件事。</div></div></div><div class="choices">${opts.map((o, i) => `<button class="btn" data-i="${i}" ${o.ok ? '' : 'disabled'}>${String.fromCharCode(65 + i)}. ${o.t}</button>`).join('')}</div><div id="ev-res"></div>`);
    $$('.choices .btn', b).forEach(btn => btn.onclick = () => {
      const res = opts[+btn.dataset.i].f(); Run._stats = null; SFX.play('pick'); $$('.choices .btn', b).forEach(x => x.disabled = true);
      $('#ev-res').innerHTML = `<div class="result">${res}</div><div class="row-btns"><button class="btn primary" id="ev-ok">继续</button></div>`;
      $('#ev-ok').onclick = () => { this.closeModal(); this.showMap(); }; this.statusbar(); this.buildPanel();
    });
  },
  achToast(a, txt) {
    const box = $('#ach-stack') || document.body.appendChild(el('div', '', '')); box.id = 'ach-stack';
    const t = el('div', 'ach-toast', `<span class="medal">🏅</span><div><b>${a.name}</b><small>${txt.replace('成就达成：' + a.name, '').replace(/^ · /, '') || a.desc}</small></div>`);
    box.appendChild(t); SFX.play('ach'); setTimeout(() => t.classList.add('out'), 3200); setTimeout(() => t.remove(), 3700);
  },
  showCodex(tab) {
    tab = tab || 'enemies'; const c = Save.data.codex; const pool = Meta.modulePool();
    let body = '';
    if (tab === 'enemies') body = Object.entries(ENEMIES).map(([id, e]) => { const r = c.enemies[id]; return `<div class="cx ${r ? '' : 'unk'}"><img src="assets/${e.sprite}.png"><div class="n">${r ? e.name : '？？？'}</div><div class="d">${r ? e.desc : '尚未遭遇'}</div>${r ? `<div>遭遇 ${r.seen} · 击毁 ${r.kills}</div>` : ''}</div>`; }).join('') + Object.entries(AFFIXES).map(([id, a]) => `<div class="cx"><div class="n" style="color:${a.color}">词缀·${a.name}</div><div class="d">${a.desc}</div></div>`).join('');
    if (tab === 'bosses') body = Object.entries(BOSSES).map(([id, b]) => { const r = c.bosses[id]; return `<div class="cx ${r ? '' : 'unk'}"><img src="assets/${b.sprite || 'tank_light'}.png" style="${b.sprite ? '' : 'filter:hue-rotate(220deg)'}"><div class="n">${r ? b.name : '？？？'}</div><div class="d">${r ? b.desc : '尚未遭遇'}</div>${r ? `<div>遭遇 ${r.seen} · 击败 ${r.kills}</div>` : ''}</div>`; }).join('');
    if (tab === 'modules') body = MODULES.map(m => { const got = c.modules[m.id]; const unl = pool.includes(m.id); return `<div class="cx ${got ? '' : 'unk'}" style="border-color:${TAGS[m.tag].color}55">${modIcon(m, 'md')}<div class="n" style="color:${TAGS[m.tag].color}">${unl ? m.name : '🔒 蓝图未解锁'}</div><div class="d">${unl ? m.desc : '击败 BOSS 或事件中获得蓝图'}</div><div style="color:${RARITY[m.r].color}">${RARITY[m.r].name}${got ? ' · 获得 ' + got + ' 次' : ''}</div></div>`; }).join('');
    if (tab === 'ach') { const a = Save.data.ach || {}; body = ACHIEVEMENTS.map(x => `<div class="cx ach ${a[x.id] ? 'got' : 'unk'}"><div class="n">${a[x.id] ? '🏅' : '🔒'} ${x.name}</div><div class="d">${x.desc}</div>${x.reward ? `<div style="color:var(--gold)">奖励：${x.reward[0] === 'unlockedMain' ? '主炮·' + MAINS[x.reward[1]].name : '副武器·' + SUBS[x.reward[1]].name}</div>` : ''}${a[x.id] ? `<div style="color:var(--green)">已达成</div>` : ''}</div>`).join(''); }
    if (tab === 'events') body = EVENTS.map(e => { const r = c.events[e.id]; return `<div class="cx ${r ? '' : 'unk'}">${r && e.img ? `<img class="evthumb" src="assets/${e.img}.jpg" onerror="this.src='assets/node_event.png'">` : '<img src="assets/node_event.png">'}<div class="n">${r ? e.title : '？？？'}</div><div class="d">${r ? e.text : '尚未经历'}</div></div>`; }).join('');
    if (tab === 'weapons') body = Object.entries(MAINS).map(([id, w]) => `<div class="cx ${Save.data.unlockedMain.includes(id) ? '' : 'unk'}">${weaponIcon(id, 'md')}<div class="n">主炮·${w.name}</div><div class="d">${w.desc}</div><div>${Save.data.unlockedMain.includes(id) ? '已解锁' : '🔒 ' + w.unlock}</div></div>`).join('') + Object.entries(SUBS).map(([id, w]) => `<div class="cx ${Save.data.unlockedSub.includes(id) ? '' : 'unk'}">${weaponIcon(id, 'md')}<div class="n">副武·${w.name}</div><div class="d">${w.desc}</div><div>${Save.data.unlockedSub.includes(id) ? '已解锁' : '🔒 ' + w.unlock}</div></div>`).join('') + Object.entries(CHASSIS).map(([id, w]) => `<div class="cx ${Save.data.unlockedChassis.includes(id) ? '' : 'unk'}"><img src="assets/ui/portrait_${id}.jpg" onerror="this.src='assets/${w.sprite}.png'"><div class="n">底盘·${w.name}</div><div class="d">${w.desc}</div><div>${Save.data.unlockedChassis.includes(id) ? '已解锁' : '🔒 ' + w.unlock}</div></div>`).join('');
    const tabs = [['enemies', '敌人'], ['bosses', 'BOSS'], ['modules', `模块 ${Object.keys(c.modules).length}/${MODULES.length}`], ['weapons', '武器与底盘'], ['events', `事件 ${Object.keys(c.events).length}/${EVENTS.length}`], ['ach', `成就 ${Object.keys(Save.data.ach || {}).length}/${ACHIEVEMENTS.length}`]];
    const b = this.modal(`<h2>图鉴</h2><div class="tabs">${tabs.map(([k, n]) => `<div class="chip ${k === tab ? 'sel' : ''}" data-t="${k}">${n}</div>`).join('')}</div><div class="codex">${body}</div><div class="row-btns"><button class="btn primary" id="cx-ok">关闭</button></div>`);
    $$('[data-t]', b).forEach(x => x.onclick = () => this.showCodex(x.dataset.t));
    $('#cx-ok').onclick = () => this.closeModal();
  },
};

// ===== 标题动态特效：余烬、火花、闪电 =====
const TitleFX = {
  cv: null, ctx: null, parts: [], on: false, bolt: 0,
  start() { if (this.on) return; this.on = true; this.cv = $('#title-fx'); this.ctx = this.cv.getContext('2d'); this.loop(); },
  stop() { this.on = false; },
  loop() {
    if (!this.on) return; requestAnimationFrame(() => this.loop());
    const cv = this.cv, ctx = this.ctx; const w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    ctx.clearRect(0, 0, w, h);
    if (this.parts.length < 140) for (let i = 0; i < 3; i++) this.parts.push({ x: Math.random() * w, y: h + 10, vx: rnd(-20, 30), vy: rnd(-90, -30), life: rnd(3, 7), max: 0, s: rnd(1, 3.2), hue: rnd(15, 45) });
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.parts) {
      if (!p.max) p.max = p.life; p.life -= 1 / 60; p.x += (p.vx + Math.sin(p.life * 3) * 15) / 60; p.y += p.vy / 60;
      const a = Math.min(1, p.life / p.max * 2); ctx.fillStyle = `hsla(${p.hue},100%,60%,${a})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 7); ctx.fill();
      ctx.fillStyle = `hsla(${p.hue},100%,60%,${a * 0.15})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 4, 0, 7); ctx.fill();
    }
    this.parts = this.parts.filter(p => p.life > 0);
    this.bolt -= 1 / 60;
    if (this.bolt < -rnd(2, 5)) this.bolt = 0.18;
    if (this.bolt > 0) {
      ctx.strokeStyle = `rgba(170,190,255,${this.bolt * 4})`; ctx.lineWidth = 2; ctx.beginPath(); let x = w * 0.82, y = h * 0.25; ctx.moveTo(x, y);
      for (let i = 0; i < 10; i++) { x += rnd(-30, 30); y += h * 0.04; ctx.lineTo(x, y); } ctx.stroke();
      ctx.fillStyle = `rgba(150,170,255,${this.bolt * 0.3})`; ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'source-over';
  },
};
