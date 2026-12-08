'use strict';
// ===== v6：多人联机入口 / 大厅 / 联机设置 =====
(function () {
  const d0 = () => Save.data;
  UI.myPick = function (slot) {
    const d = d0(); const cp = (d.coopPicks = d.coopPicks || {}); const s = cp[slot || 'me'] || {};
    const ok = (list, id, def) => (list.includes(id) ? id : def);
    return { chassis: ok(d.unlockedChassis, s.chassis || UI.sel.chassis, 'light'), main: ok(d.unlockedMain, s.main || UI.sel.main, 'standard'), sub: ok(d.unlockedSub, s.sub || UI.sel.sub, 'mine') };
  };
  const savePick = (slot, p) => { const d = d0(); d.coopPicks = d.coopPicks || {}; d.coopPicks[slot] = { chassis: p.chassis, main: p.main, sub: p.sub }; Save.save(); };
  UI.showMulti = function (pre) {
    const b = this.modal(`<h2>多人联机</h2><div class="subt">两名玩家合作闯关 · 路线共享 · 金币共用 · 各自构筑与生命</div>
      <div class="mp-opts">
        <button class="mp-opt" id="mp-host"><span class="mp-ic">🛰</span><b>创建房间</b><small>生成 6 位房间码，发给好友即可加入</small></button>
        <div class="mp-opt join"><span class="mp-ic">🔗</span><b>加入房间</b><div class="mp-join"><input id="mp-code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="输入房间码" inputmode="latin"><button class="btn primary" id="mp-join">加入</button></div></div>
        <button class="mp-opt local-only" id="mp-local"><span class="mp-ic">🎮</span><b>本地双人（同屏）</b><small>同一键盘 · P1：WASD + J/K/L/空格 · P2：方向键 + 小键盘 1/2/3/0</small></button>
      </div>
      <div class="hint net-hint">联机需要互联网：通过 PeerJS 公共信令服务器建立点对点（WebRTC）连接，对局数据不经过服务器。部分严格 NAT / 公司网络可能连不上，可在「设置 → 联机」填写 TURN 服务器。</div>
      <div class="row-btns"><button class="btn ghost" id="mp-cancel">返回</button></div>`, 'multi');
    $('#mp-cancel').onclick = () => this.closeModal();
    $('#mp-host').onclick = () => { SFX.play('pick'); this.closeModal(); this.fade(() => this.showLobby('host')); };
    $('#mp-local').onclick = () => { SFX.play('pick'); this.closeModal(); this.fade(() => this.showLobby('local')); };
    const inp = $('#mp-code');
    inp.oninput = () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); };
    const go = () => { const c = inp.value.trim().toUpperCase(); if (c.length !== 6) { inp.classList.add('bad'); return this.toast('请输入 6 位房间码'); } SFX.play('pick'); this.closeModal(); this.fade(() => this.showLobby('guest', c)); };
    $('#mp-join').onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') go(); };
    if (pre === 'local' && !document.body.classList.contains('is-phone')) $('#mp-local').classList.add('focus');
  };
  UI.showLobby = function (kind, code) {
    this.go('lobby'); Music.scene('title', 'title');
    this.lobbyKind = kind;
    if (kind === 'local') { Net.close(true); this._lob = { rank: Math.min(UI.sel.rank || 0, d0().maxRank), p: [UI.myPick('p1'), UI.myPick('p2')] }; this._lob.p.forEach(p => p.ready = true); }
    else if (kind === 'host') Net.host();
    else Net.join(code);
    $('#lb-back').onclick = () => { SFX.play('ui'); Net.close(); this.fade(() => this.showTitle()); };
    this.renderLobby();
  };
  UI.lobbyStatus = function () {
    const s = $('#lb-status'); if (!s) return; s.textContent = Net.statusText || ''; s.className = 'lb-status ' + (Net.statusCls || '');
    if (this.cur === 'lobby' && this.lobbyKind === 'host') { const c = $('#lb-code'); if (c && c.textContent !== Net.code) this.renderLobby(); }
  };
  UI.renderLobby = function () {
    if (this.cur !== 'lobby') return;
    const kind = this.lobbyKind; const L = kind === 'local' ? this._lob : Net.lobby; const d = d0();
    $('#lb-title').textContent = kind === 'local' ? '本地双人 · 同屏合作' : kind === 'host' ? '联机大厅 · 房主' : '联机大厅 · 队员';
    // 房间条
    let room = '';
    if (kind === 'local') room = `<div class="room-local"><span class="key">P1</span> WASD 移动 · J 攻击 · K 副武器 · L/左Shift 技能 · 空格 闪避 · I 炮塔<br><span class="key p2">P2</span> 方向键 移动 · 小键盘 1 攻击 · 2 副武器 · 3 技能 · 0 闪避 · 4 炮塔<small>（无小键盘：Enter 攻击 · ' 副武器 · ; 技能 · 右Shift 闪避 · ] 炮塔）</small></div>`;
    else if (kind === 'host') room = `<div class="room-code"><small>房间码</small><b id="lb-code">${Net.code || '······'}</b><button class="btn sm" id="lb-copy">复制</button></div><div class="lb-status" id="lb-status"></div>`;
    else room = `<div class="room-code"><small>房间</small><b id="lb-code">${Net.code}</b></div><div class="lb-status" id="lb-status"></div>`;
    $('#lb-room').innerHTML = room;
    const cp = $('#lb-copy'); if (cp) cp.onclick = () => { const t = Net.code; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => this.toast('已复制房间码：' + t)).catch(() => { this.toast('房间码：' + t); }); SFX.play('ui'); };
    // 两列
    for (let i = 0; i < 2; i++) {
      const box = $('#lb-p' + i); const p = L && L.p[i];
      const mine = kind === 'local' || (kind === 'host' && i === 0) || (kind === 'guest' && i === 1);
      const tag = kind === 'local' ? 'P' + (i + 1) : (i === 0 ? '房主' : '队员') + (mine ? '（你）' : '');
      if (!p) { box.className = 'lcol empty'; box.innerHTML = `<div class="lc-head"><span class="ptag p${i + 1}">${tag}</span></div><div class="lc-wait"><div class="net-wait"><i></i><i></i><i></i></div>${kind === 'host' ? '等待队友加入…<small>把房间码发给好友，在「多人联机 → 加入房间」输入</small>' : '正在连接房主…'}</div>`; continue; }
      box.className = 'lcol' + (mine ? ' mine' : '') + (p.ready ? ' ready' : '');
      const ch = CHASSIS[p.chassis];
      let h = `<div class="lc-head"><span class="ptag p${i + 1}">${tag}</span><b>${ch.name}</b><span class="lc-ready">${p.ready ? '✔ 已准备' : '未准备'}</span></div>`;
      h += `<div class="lc-ch">${Object.keys(CHASSIS).map(id => { const lk = mine && !d.unlockedChassis.includes(id); return `<button class="lch${p.chassis === id ? ' sel' : ''}${lk ? ' locked' : ''}" data-i="${i}" data-ch="${id}" ${mine ? '' : 'disabled'}><img src="assets/ui/portrait_${id}.jpg" onerror="this.src='assets/${CHASSIS[id].sprite}.png'" alt=""><span>${CHASSIS[id].name}</span>${lk ? '<i>🔒</i>' : ''}</button>`; }).join('')}</div>`;
      h += `<div class="lc-desc">${ch.desc}<span>❤ ${ch.hp} · ➤ ${ch.speed} · L：${ch.ability}</span></div>`;
      const chips = (defs, unl, key, title) => `<div class="lc-row"><small>${title}</small><div class="chips">${Object.keys(defs).filter(id => !mine || unl.includes(id) || p[key] === id).map(id => `<button class="chip${p[key] === id ? ' sel' : ''}" data-i="${i}" data-${key}="${id}" ${mine ? '' : 'disabled'}>${weaponIcon(id, 'sm')} ${defs[id].name}</button>`).join('')}</div></div>`;
      h += chips(MAINS, d.unlockedMain, 'main', '主炮') + chips(SUBS, d.unlockedSub, 'sub', '副武器');
      box.innerHTML = h;
    }
    const pick = (i, k, v) => {
      const p = L.p[i]; if (!p) return; p[k] = v; SFX.play('ui');
      if (kind === 'local') savePick(i ? 'p2' : 'p1', p);
      else { savePick('me', p); if (kind === 'host') Net.pushLobby(); else { p.ready = false; Net.send({ t: 'pick', pick: Object.assign({}, p, { ready: false }) }); } }
      this.renderLobby();
    };
    $$('.lch[data-ch]').forEach(b => b.onclick = () => { if (b.classList.contains('locked')) return this.toast('解锁条件：' + CHASSIS[b.dataset.ch].unlock); pick(+b.dataset.i, 'chassis', b.dataset.ch); });
    $$('.chip[data-main]').forEach(b => b.onclick = () => pick(+b.dataset.i, 'main', b.dataset.main));
    $$('.chip[data-sub]').forEach(b => b.onclick = () => pick(+b.dataset.i, 'sub', b.dataset.sub));
    // 底部
    const rank = L ? L.rank : 0; const canRank = kind !== 'guest';
    let foot = `<div class="lb-rank"><small>军衔难度</small>${canRank ? '<button class="btn sm" id="lb-rd">−</button>' : ''}<b>${rank} · ${RANKS[rank].name}</b>${canRank ? '<button class="btn sm" id="lb-ri">＋</button>' : ''}</div>`;
    const coopNote = `<div class="lb-note">敌人生命 ×${BAL.coop.enemyHp}（首领 ×${BAL.coop.bossHp}） · 倒地后队友靠近 ${BAL.coop.reviveTime} 秒可救起 · 两人都倒地则征程结束 · 合作局不会覆盖单人存档</div>`;
    if (kind === 'local') foot += `<button class="btn primary big go" id="lb-go">出发！</button>`;
    else if (kind === 'host') { const g = L && L.p[1]; foot += `<button class="btn primary big go" id="lb-go" ${g && g.ready ? '' : 'disabled'}>${!g ? '等待队友' : g.ready ? '开始征程' : '等待队友准备'}</button>`; }
    else { const me = L && L.p[1]; foot += `<button class="btn ${me && me.ready ? '' : 'primary'} big go" id="lb-ready" ${me ? '' : 'disabled'}>${me && me.ready ? '取消准备' : '准备'}</button>`; }
    $('#lb-foot').innerHTML = foot + coopNote;
    if (canRank && L) {
      $('#lb-rd').onclick = () => { L.rank = Math.max(0, L.rank - 1); if (kind === 'host') Net.pushLobby(); this.renderLobby(); };
      $('#lb-ri').onclick = () => { if (L.rank >= d.maxRank) return this.toast('通关当前最高军衔后解锁下一级'); L.rank = Math.min(10, L.rank + 1); if (kind === 'host') Net.pushLobby(); this.renderLobby(); };
    }
    const go = $('#lb-go'); if (go) go.onclick = () => {
      SFX.play('pick');
      if (kind === 'local') { Coop.startRun({ mode: 'local', rank: L.rank, p1: L.p[0], p2: L.p[1] }); document.body.classList.add('coop', 'coop-local'); UI.fade(() => UI.showMap()); }
      else Net.hostStart();
    };
    const rd = $('#lb-ready'); if (rd) rd.onclick = () => { const me = L.p[1]; me.ready = !me.ready; Net.send({ t: 'ready', v: me.ready }); SFX.play(me.ready ? 'pick' : 'ui'); this.renderLobby(); };
    this.lobbyStatus();
  };
  // 设置：联机
  const _set = UI.showSettings;
  UI.showSettings = function (back) {
    const r = _set.call(this, back); const s = Save.data.settings;
    const tabs = $('#modal-box .set-tabs');
    if (tabs) {
      tabs.insertAdjacentHTML('beforeend', `<div class="set-sec net-sec"><h3>🌐 联机</h3>
        <label class="txt"><span>信令服务器</span><input id="st-broker" placeholder="留空 = PeerJS 公共云" value="${(s.netBroker || '').replace(/"/g, '')}" spellcheck="false"></label>
        <label class="txt"><span>额外 STUN/TURN</span><input id="st-ice" placeholder="turn:host:3478|用户|密码" value="${(s.netIce || '').replace(/"/g, '')}" spellcheck="false"></label>
        <div class="hint">默认使用 0.peerjs.com 建立连接；可填自建 PeerServer，如 https://example.com:9000/peer。严格 NAT 下需要 TURN 服务器。</div>
        <h3 style="margin-top:12px">🎮 本地双人键位</h3><div class="keys2"><b>P1</b> WASD · J 攻击 · K 副武器 · L 技能 · 空格 闪避 · I 炮塔<br><b>P2</b> 方向键 · 小键盘 1 攻击 · 2 副武器 · 3 技能 · 0 闪避 · 4 炮塔<br><small>无小键盘：Enter · ' · ; · 右Shift · ]</small></div></div>`);
      $('#st-broker').onchange = e => { s.netBroker = e.target.value.trim(); Save.save(); };
      $('#st-ice').onchange = e => { s.netIce = e.target.value.trim(); Save.save(); };
    }
    return r;
  };
})();
