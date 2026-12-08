'use strict';
// ===== v6：首页主题按钮 · 军衔/蓝图 · 按压反馈 =====
(function () {
  const _title = UI.showTitle;
  UI.showTitle = function () {
    const r = _title.apply(this, arguments); const d = Save.data;
    const dd = $('#daily-date'); if (dd) dd.textContent = '今日 ' + todayKey().slice(4, 6) + '/' + todayKey().slice(6) + ((d.daily[todayKey()] || []).length ? ' · 最佳 ' + d.daily[todayKey()][0].score : ' · 同种子竞速');
    const rs = $('#rank-sum'); if (rs) rs.textContent = `${RANKS[d.maxRank].name} · 蓝图 ${Meta.modulePool().length}/${MODULES.filter(m => !m.curse).length}`;
    $$('#scr-title .mbtn').forEach((b, i) => { b.style.animationDelay = (0.25 + i * 0.06) + 's'; });
    return r;
  };

  UI.showRanks = function (tab) {
    tab = tab || 'rank'; const d = Save.data;
    const tabs = `<div class="seg-tabs"><button class="seg${tab === 'rank' ? ' on' : ''}" data-rt="rank">🎖 军衔</button><button class="seg${tab === 'bp' ? ' on' : ''}" data-rt="bp">📜 蓝图</button><button class="seg${tab === 'arm' ? ' on' : ''}" data-rt="arm">🛠 军械库</button></div>`;
    let body = '';
    if (tab === 'rank') {
      const pct = Math.round(d.maxRank / (RANKS.length - 1) * 100);
      body = `<div class="rk-top"><div class="rk-badge"><i class="mico" style="background-image:url(assets/ui/menu/rank.png)"></i><b>${RANKS[d.maxRank].name}</b><small>最高军衔 ${d.maxRank}/${RANKS.length - 1}</small></div>
        <div class="rk-prog"><div class="pbar"><i style="width:${pct}%"></i></div><div class="rk-tip">以当前最高军衔通关，即可晋升下一级军衔。军衔越高，难度规则叠加越多，结算分数加成 +15%/级。</div>
        <div class="rk-stats"><span>出征 <b>${d.runs}</b></span><span>通关 <b>${d.wins}</b></span><span>击毁 <b>${d.totalKills}</b></span><span>最高分 <b>${d.best || 0}</b></span></div></div></div>
        <div class="rk-list">${RANKS.map((r, i) => `<div class="rk ${i <= d.maxRank ? 'got' : 'lock'}${i === d.maxRank ? ' cur' : ''}"><span class="rk-n">${i}</span><b>${r.name}</b><span class="rk-r">${i ? '+ ' + r.rule : r.rule}</span><span class="rk-s">${i < d.maxRank ? '✔' : i === d.maxRank ? '当前' : '🔒'}</span></div>`).join('')}</div>`;
    } else if (tab === 'bp') {
      const all = MODULES.filter(m => !m.curse), pool = Meta.modulePool(); const n = all.filter(m => pool.includes(m.id)).length;
      body = `<div class="bp-head"><div class="pbar"><i style="width:${Math.round(n / all.length * 100)}%"></i></div><span>已解锁蓝图 <b>${n}/${all.length}</b> · 击败 BOSS、完成精英与事件可获得新蓝图，解锁后才会出现在奖励与商店中</span></div>
        <div class="bp-grid">${all.map(m => { const u = pool.includes(m.id); return `<div class="bp ${u ? '' : 'lock'}" style="--tc:${TAGS[m.tag].color};--rc:${RARITY[m.r].color}" title="${u ? m.name + '：' + m.desc : '未解锁'}">${modIcon(m, 'md')}<b>${u ? m.name : '？？？'}</b><small>${u ? TAGS[m.tag].name + ' · ' + RARITY[m.r].name : '🔒 蓝图'}</small></div>`; }).join('')}</div>`;
    } else {
      const row = (title, obj, list, ic) => `<h4 class="arm-h">${title} <small>${Object.keys(obj).filter(id => d[list].includes(id)).length}/${Object.keys(obj).length}</small></h4><div class="arm-row">${Object.entries(obj).map(([id, w]) => { const u = d[list].includes(id); return `<div class="arm ${u ? '' : 'lock'}">${ic(id, w)}<b>${w.name}</b><small>${u ? '已解锁' : '🔒 ' + (w.unlock || '')}</small></div>`; }).join('')}</div>`;
      body = row('底盘', CHASSIS, 'unlockedChassis', (id, w) => `<img src="assets/ui/portrait_${id}.jpg" alt="">`) + row('主炮', MAINS, 'unlockedMain', id => weaponIcon(id, 'md')) + row('副武器', SUBS, 'unlockedSub', id => weaponIcon(id, 'md'));
    }
    const b = this.modal(`<h2>军衔 / 蓝图</h2><div class="subt">局外成长：晋升军衔、收集蓝图、解锁武器</div>${tabs}<div class="rk-body">${body}</div><div class="row-btns"><button class="btn" id="rk-close">返回</button></div>`, 'ranks');
    $$('[data-rt]', b).forEach(x => x.onclick = () => { SFX.play('ui'); this.showRanks(x.dataset.rt); });
    $('#rk-close').onclick = () => { SFX.play('ui'); this.closeModal(); };
  };

  // 按压反馈：涟漪 + 触屏轻震（类触感）
  const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
  document.addEventListener('pointerdown', e => {
    const t = e.target.closest && e.target.closest('.btn,.mbtn,.chip,.seg,.lch,.card,.mnode,.tbtn');
    if (!t || t.disabled) return;
    if (t.matches('.btn,.mbtn,.seg')) {
      const r = t.getBoundingClientRect(); const s = document.createElement('span'); s.className = 'ripple';
      const sz = Math.max(r.width, r.height) * 1.2; s.style.cssText = `width:${sz}px;height:${sz}px;left:${e.clientX - r.left - sz / 2}px;top:${e.clientY - r.top - sz / 2}px`;
      t.appendChild(s); setTimeout(() => s.remove(), 520);
    }
    if (isTouch && navigator.vibrate && Save.data.settings.haptic !== false) { try { navigator.vibrate(8); } catch (_) {} }
  }, { passive: true });
})();

// ===== v6：暂停 / 设置 美化 =====
(function () {
  const kb = k => `<kbd>${k}</kbd>`;
  const keyRow = (tag, list) => `<div class="kp-row">${tag ? `<span class="ptag ${tag === 'P2' ? 'p2' : ''}">${tag}</span>` : ''}${list.map(([k, n]) => `<span class="kp">${k.split('/').map(kb).join('')}<em>${n}</em></span>`).join('')}</div>`;
  const P1 = [['WASD', '移动'], ['J', '攻击'], ['K', '副武器'], ['L/⇧', '技能'], ['空格', '闪避'], ['I', '炮塔']];
  const P2 = [['↑↓←→', '移动'], ['1/Enter', '攻击'], ['2/\'', '副武器'], ['3/;', '技能'], ['0/右⇧', '闪避'], ['4/]', '炮塔']];
  UI.keyHelpHTML = function () {
    if (document.body.classList.contains('is-touch')) return `<div class="kp-row"><span class="kp"><em>左侧摇杆移动 · 右侧按钮：攻击 / 副武器 / 技能 / 闪避</em></span></div>`;
    if (typeof Coop !== 'undefined' && Coop.on && Coop.mode === 'local') return keyRow('P1', P1) + keyRow('P2', P2);
    return keyRow('', [['WASD/方向键', '移动']].concat(P1.slice(1)));
  };
  const _pause = UI.showPause;
  UI.showPause = function (fromMap) {
    const r = _pause.apply(this, arguments);
    const b = $('#modal-box'); if (!b) return r; b.classList.add('pause');
    const k = $('.keys', b); if (k) k.outerHTML = `<div class="key-help">${this.keyHelpHTML()}</div>`;
    const ic = { 'pz-resume': '▶', 'pz-set': '⚙', 'pz-quit': '⚑' };
    for (const id in ic) { const x = $('#' + id, b); if (x && !x.querySelector('.bi')) x.insertAdjacentHTML('afterbegin', `<span class="bi">${ic[id]}</span>`); }
    if (Run.r && !(typeof Net !== 'undefined' && Net.role === 'guest')) {
      const rr = Run.r; const z = rr.map ? (rr.map.zone >= 3 ? '终局·鹰巢' : `第${rr.map.zone + 1}战区`) : '';
      $('h2', b).insertAdjacentHTML('afterend', `<div class="pz-sum"><span>${z}</span><span>◆ ${rr.gold}</span><span>击毁 ${rr.kills}</span><span>节点 ${rr.nodes}</span>${Coop && Coop.on ? '<span>合作</span>' : ''}</div>`);
    }
    return r;
  };
  const _set = UI.showSettings;
  UI.showSettings = function () {
    const r = _set.apply(this, arguments); const b = $('#modal-box'); const s = Save.data.settings;
    const secs = $$('.set-sec', b); const game = secs.find(x => /游戏/.test(x.querySelector('h3') && x.querySelector('h3').textContent));
    if (game && !$('#st-haptic', b)) {
      const on = s.haptic !== false;
      game.querySelector('h3').insertAdjacentHTML('afterend', `<div class="toggle"><span>触屏震动反馈</span><button class="btn sm ${on ? 'primary' : ''}" id="st-haptic">${on ? '开' : '关'}</button></div>`);
      $('#st-haptic').onclick = e => { s.haptic = s.haptic === false; Save.save(); e.target.textContent = s.haptic ? '开' : '关'; e.target.classList.toggle('primary', s.haptic); SFX.play('ui'); };
    }
    return r;
  };
})();
