'use strict';
// ===== v6：联机合作（WebRTC P2P，PeerJS 信令；房主权威：房主模拟，队员发送输入、接收快照）=====
const NET_VER = 1, NET_PREFIX = 'steelcycle6-', NET_HZ = 18;
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const Net = {
  peer: null, conn: null, role: null, code: '', state: 'idle', lastRx: 0, nid: 0, pid: 0, sentPid: 0, sendT: 0, cellsHash: -1, cellsT: 0, sfxQ: [], decN: -1,
  lobby: null, gRw: null, hostWaiting: false, view: null,
  isHost() { return this.role === 'host' && !!this.conn && this.conn.open; },
  isGuest() { return this.role === 'guest' && !!this.conn; },
  myPi() { return this.role === 'guest' ? 1 : 0; },
  genCode() { let s = ''; for (let i = 0; i < 6; i++) s += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)]; return s; },
  // 信令服务器：留空 = PeerJS 公共云（0.peerjs.com）；或填 https://host:port/path
  peerOpts() {
    const s = Save.data.settings; const o = { debug: 1 };
    const b = (s.netBroker || '').trim();
    if (b) { try { const u = new URL(/^\w+:\/\//.test(b) ? b : 'https://' + b); o.host = u.hostname; o.port = +(u.port || (u.protocol === 'https:' ? 443 : 80)); o.path = u.pathname || '/'; o.secure = u.protocol === 'https:'; } catch (e) { } }
    const ice = (s.netIce || '').trim();
    if (ice) { const servers = ice.split(/[\s,]+/).filter(Boolean).map(x => { const m = x.match(/^(turns?:[^|]+)\|([^|]*)\|(.*)$/); return m ? { urls: m[1], username: m[2], credential: m[3] } : { urls: x }; }); o.config = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }].concat(servers) }; }
    return o;
  },
  status(t, cls) { this.statusText = t; this.statusCls = cls || ''; if (UI.lobbyStatus) UI.lobbyStatus(); },
  host(retry) {
    this.close(true); this.role = 'host'; this.code = this.genCode(); this.state = 'opening';
    this.lobby = { rank: 0, p: [Object.assign({ ready: true }, UI.myPick()), null] };
    this.status('正在连接信令服务器…');
    let peer; try { peer = this.peer = new Peer(NET_PREFIX + this.code, this.peerOpts()); } catch (e) { this.status('无法创建房间：' + e.message, 'err'); return; }
    peer.on('open', () => { this.state = 'waiting'; this.status('房间已创建，等待队友加入…', 'ok'); });
    peer.on('connection', c => {
      if (this.conn && this.conn.open) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); }); return; }
      this.attach(c);
    });
    peer.on('disconnected', () => { if (this.peer && !this.peer.destroyed && this.role === 'host') try { this.peer.reconnect(); } catch (e) { } });
    peer.on('error', e => {
      if (e.type === 'unavailable-id' && (retry || 0) < 3) return this.host((retry || 0) + 1);
      this.status(this.errText(e), 'err');
    });
  },
  join(code) {
    this.close(true); this.role = 'guest'; this.code = code.toUpperCase(); this.state = 'joining';
    this.status('正在连接信令服务器…');
    let peer; try { peer = this.peer = new Peer(undefined, this.peerOpts()); } catch (e) { this.status('无法连接：' + e.message, 'err'); return; }
    peer.on('open', () => {
      this.status('正在加入房间 ' + this.code + '…');
      const c = peer.connect(NET_PREFIX + this.code, { reliable: true, serialization: 'json' }); this.attach(c);
      clearTimeout(this._jt); this._jt = setTimeout(() => { if (this.role === 'guest' && !(this.conn && this.conn.open)) this.status('连接超时：房间不存在、已满或网络受限（严格 NAT 需要 TURN 服务器）', 'err'); }, 15000);
    });
    peer.on('error', e => this.status(this.errText(e), 'err'));
  },
  errText(e) {
    const m = { 'peer-unavailable': '房间不存在或已关闭，请检查房间码', 'network': '无法连接信令服务器（需要互联网）', 'server-error': '信令服务器错误，请稍后再试', 'browser-incompatible': '当前浏览器不支持 WebRTC', 'unavailable-id': '房间码冲突，请重试', 'socket-error': '信令连接中断', 'socket-closed': '信令连接已关闭', 'webrtc': 'WebRTC 连接失败（可能是严格 NAT，需要 TURN 服务器）' };
    return m[e.type] || ('连接错误：' + (e.type || e.message || e));
  },
  attach(c) {
    this.conn = c;
    c.on('open', () => { clearTimeout(this._jt); this.lastRx = performance.now(); this.state = 'open'; this.onOpen(); });
    c.on('data', d => { this.lastRx = performance.now(); try { this.onData(d); } catch (e) { console.error('net data', e); } });
    c.on('close', () => this.onLost());
    c.on('error', () => this.onLost());
    clearInterval(this._hb); this._hb = setInterval(() => this.beat(), 1000);
  },
  beat() {
    if (!this.conn) return;
    if (this.conn.open) this.send({ t: 'hb' });
    if (this.state === 'open' && performance.now() - this.lastRx > 9000) this.onLost();
  },
  send(o) { if (this.conn && this.conn.open) { try { this.conn.send(o); } catch (e) { } } },
  close(quiet) {
    clearInterval(this._hb); clearTimeout(this._jt);
    const c = this.conn, p = this.peer; this.conn = null; this.peer = null;
    if (c && c.open && !quiet) this.send({ t: 'bye' });
    try { if (c) c.close(); } catch (e) { } try { if (p) p.destroy(); } catch (e) { }
    this.role = null; this.state = 'idle'; this.gRw = null; this.hostWaiting = false; this.view = null; this.lobby = null; this.statusText = '';
    document.body.classList.remove('net-guest');
  },
  onOpen() {
    if (this.role === 'host') { this.status('队友已连接', 'ok'); }
    else { this.send({ t: 'hi', v: NET_VER, pick: UI.myPick() }); this.status('已加入房间 ' + this.code, 'ok'); }
  },
  onLost() {
    if (!this.role || this._losing) return; this._losing = true;
    const role = this.role, inRun = Coop.on || (G && G.netView) || this.runActive;
    try {
      if (role === 'guest') {
        this.close(true); this.runActive = false; Battle.active = false; if (G && G.netView) G = null; Run.r = null;
        UI.closeModal(); UI.showTitle();
        UI.modal(`<h2>连接已断开</h2><div class="subt">与房主的连接已断开，已返回主菜单。</div><div class="row-btns"><button class="btn primary" id="nl-ok">好的</button></div>`); $('#nl-ok').onclick = () => UI.closeModal();
      } else {
        if (inRun && Coop.on) {
          const waiting = this.hostWaiting; this.conn = null; this.gRw = null; this.hostWaiting = false; const p = this.peer; this.peer = null; try { p && p.destroy(); } catch (e) { } this.role = null; this.state = 'idle'; clearInterval(this._hb);
          if (Run.r) delete Run.r.coop;
          Coop.dropP2('队友已断开连接，你将继续单人作战');
          if (waiting) Run.afterReward();
          else if (UI.cur === 'map' && !$('#modal').classList.contains('on')) UI.showMap();
          else if (UI.cur === 'map') { UI.statusbar(); UI.buildPanel(); if (UI._shopOpen) UI.renderShop(); }
        } else {
          // 大厅：清空队员位，继续等待
          if (this.conn) { try { this.conn.close(); } catch (e) { } } this.conn = null; this.state = 'waiting';
          if (this.lobby) this.lobby.p[1] = null; this.status('队友已离开，等待新的队友加入…'); if (UI.cur === 'lobby') UI.renderLobby();
        }
      }
    } finally { this._losing = false; }
  },
  onData(d) {
    if (!d || !d.t) return;
    if (d.t === 'hb') return;
    if (d.t === 'bye') return this.onLost();
    if (this.role === 'host') return this.hostRx(d);
    return this.guestRx(d);
  },
  // ================= 房主 =================
  hostRx(d) {
    const L = this.lobby;
    switch (d.t) {
      case 'hi':
        if (d.v !== NET_VER) { this.send({ t: 'err', m: '版本不一致，请双方刷新到同一版本' }); return; }
        if (Coop.on) { this.send({ t: 'err', m: '房主已在征程中' }); return; }
        if (L) { L.p[1] = this.cleanPick(d.pick, false); this.pushLobby(); if (UI.cur === 'lobby') UI.renderLobby(); }
        break;
      case 'pick': if (L && !Coop.on) { L.p[1] = Object.assign(L.p[1] || {}, this.cleanPick(d.pick, L.p[1] && L.p[1].ready)); this.pushLobby(); UI.renderLobby(); } break;
      case 'ready': if (L && L.p[1] && !Coop.on) { L.p[1].ready = !!d.v; this.pushLobby(); UI.renderLobby(); } break;
      case 'in': { const I = Coop.in2; I.dirStack = d.d >= 0 && d.d <= 3 ? [d.d] : []; I.fire = !!d.f; I.touchDir = -1; I.touchFire = false; break; }
      case 'a': if (['sub', 'abil', 'turret', 'dodge'].includes(d.k)) Coop.in2[d.k] = true; else if (d.k === 'fireTap') Coop.in2.fireBufT = 0.2; break;
      case 'pickR': this.hostGuestPick(d.i); break;
      case 'buy': this.hostGuestBuy(d); break;
    }
  },
  cleanPick(p, ready) {
    p = p || {}; return { chassis: CHASSIS[p.chassis] ? p.chassis : 'light', main: MAINS[p.main] ? p.main : 'standard', sub: SUBS[p.sub] ? p.sub : 'mine', ready: !!(p.ready != null ? p.ready : ready), name: String(p.name || '').slice(0, 12) };
  },
  pushLobby() { this.send({ t: 'lobby', L: this.lobby, code: this.code }); },
  hostStart() {
    const L = this.lobby; if (!L || !L.p[1] || !this.isHost()) return;
    Coop.startRun({ mode: 'online', rank: L.rank, p1: L.p[0], p2: L.p[1] });
    this.runActive = true;
    document.body.classList.add('coop', 'coop-online');
    this.send({ t: 'start' });
    UI.fade(() => UI.showMap());
  },
  runView() {
    const r1 = Coop.p1run; const sh = {};
    for (const k in r1) if (!COOP_PER.has(k)) sh[k] = r1[k];
    const per = {}; for (const k of COOP_PER) per[k] = r1[k];
    return { sh, p1: per, p2: Coop.p2own };
  },
  pushRun() { if (this.isHost() && Coop.on) this.send(Object.assign({ t: 'run' }, this.runView())); },
  pushScreen(s, extra) { if (!this.isHost() || !Coop.on) return; this.pushRun(); this.send(Object.assign({ t: 'scr', s }, extra || {})); },
  pushModal(kind) {
    if (!this.isHost() || !Coop.on) return;
    setTimeout(() => { const b = $('#modal-box'); if (!b || !$('#modal').classList.contains('on')) return; this.pushRun(); this.send({ t: 'modal', kind, html: b.innerHTML, cls: b.className }); }, 0);
  },
  pushShop() { if (!this.isHost() || !Coop.on || !UI._shop) return; this.pushRun(); this.send({ t: 'shop', shop: UI._shop }); },
  onHostReward(cards, info) {
    if (!this.isHost() || !Coop.p2run) return;
    const gc = Coop.ctx(1, () => Run.rewardChoices(Coop.lastTier));
    this.gRw = { cards: gc, picked: false }; this.hostWaiting = false;
    this.pushRun(); this.send({ t: 'reward', cards: gc, info: Object.assign({}, info, { unlocks: [] }) });
  },
  waitGuestReward() {
    if (!this.gRw || this.gRw.picked) { this.gRw = null; this.hostWaiting = false; return false; }
    this.hostWaiting = true;
    UI.modal(`<h2>等待队友</h2><div class="subt">队友正在挑选战利品…</div><div class="net-wait"><i></i><i></i><i></i></div>`, 'wait');
    return true;
  },
  hostGuestPick(i) {
    const g = this.gRw; if (!g || g.picked) return;
    const c = i >= 0 ? g.cards[i] : null; g.picked = true;
    Coop.ctx(1, () => Run.takeReward(c || null));
    UI.toast('队友获得：' + (c ? Coop.ctx(1, () => UI.cardName(c)) : '跳过（金币）'));
    if (this.hostWaiting) { this.hostWaiting = false; this.gRw = null; UI.fade(() => Run.afterReward()); }
  },
  hostGuestBuy(d) {
    const shop = UI._shop; if (!shop || !UI._shopOpen || !Coop.p2run) return;
    const r = Coop.p2run; let msg = '';
    Coop.ctx(1, () => {
      if (d.k === 'item') { const it = shop.items[d.i]; if (!it || it.sold) return; if (r.gold < it.price) { msg = '金币不足'; return; } if (it.kind === 'upgrade' && !Run.canUpgrade(it.slot)) { msg = '已达最高等级'; return; } r.gold -= it.price; it.sold = true; Run.takeReward(it); msg = '队友购买：' + UI.cardName(it); }
      else if (d.k === 'rep') { const mh = Run.maxHp(); if (r.hp >= mh || r.gold < shop.repairPrice) return; r.gold -= shop.repairPrice; Run.heal(Math.round(mh * 0.3)); msg = '队友修车'; }
      else if (d.k === 'rem') { if (shop.removed || r.gold < shop.removePrice || !r.modules.includes(d.id)) return; r.gold -= shop.removePrice; shop.removed = true; Run.removeModule(d.id); msg = '队友删除了模块'; }
    });
    if (msg) UI.toast(msg); UI.statusbar(); UI.buildPanel(); UI.renderShop();
  },
  // ---- 快照 ----
  flat(o, defs) {
    const out = {};
    for (const k in o) {
      const v = o[k]; if (k[0] === '_' && k !== '_nid') continue;
      const ty = typeof v;
      if (ty === 'number') { if (!Number.isFinite(v)) continue; const q = Math.round(v * 100) / 100; if (defs && defs[k] === q) continue; out[k] = q; }
      else if (ty === 'string') { if (defs && defs[k] === v) continue; out[k] = v; }
      else if (ty === 'boolean') { if (defs && defs[k] === v) continue; out[k] = v; }
      else if (Array.isArray(v) && v.length <= 80 && v.every(x => typeof x !== 'object' || (Array.isArray(x) && x.length <= 8 && x.every(y => typeof y !== 'object')))) { if (!(defs && v.length === 0)) out[k] = v.map(x => typeof x === 'number' ? Math.round(x * 10) / 10 : Array.isArray(x) ? x.map(y => typeof y === 'number' ? Math.round(y * 10) / 10 : y) : x); }
    }
    return out;
  },
  tankDefs: null,
  snapshot() {
    const defs = this.tankDefs || (this.tankDefs = (() => { const d = mkTank({}); const o = {}; for (const k in d) if (typeof d[k] !== 'object') o[k] = d[k]; return o; })());
    const id = o => o._nid || (o._nid = ++this.nid);
    const tk = G.tanks.map(t => { const f = this.flat(t, defs); f.id = id(t); if (t.draw) f.drawK = t.draw === drawCar ? 'car' : t.draw === drawTurretPart ? 'tur' : ''; if (t.healTgt) f.healId = id(t.healTgt); return f; });
    const fl = a => a.map(x => this.flat(x));
    const g = {}; for (const k in G) { if (k === 'dirty') continue; const v = G[k]; const ty = typeof v; if (ty === 'number' || ty === 'string' || ty === 'boolean') g[k] = ty === 'number' ? Math.round(v * 1000) / 1000 : v; }
    const s = { t: 's', g, tk, b: fl(G.bullets), bm: fl(G.beams), ar: fl(G.arcs), mn: fl(G.mines), ms: fl(G.missiles), lb: fl(G.lobs), sk: fl(G.strikes), wr: fl(G.warns), wg: fl(G.wings), pk: fl(G.pickups), gold: Run.r.gold };
    s.banner = G.banner ? this.flat(G.banner) : null;
    if (G.boss) s.boss = this.flat(G.boss);
    if (G.capture) s.cap = this.flat(G.capture);
    if (G.caps) s.caps = fl(G.caps);
    if (G.base) s.baseId = id(G.base); if (G.truck) s.truckId = id(G.truck);
    s.pl = (G.players || [G.p]).map(p => id(p));
    s.mate = Coop.p2own ? null : undefined;
    // 新粒子（队员本地继续模拟）
    const np = []; for (const p of G.parts) if (p._pid > this.sentPid && p.type !== 'smoke') np.push(this.flat(p)); this.sentPid = this.pid; if (np.length > 160) np.splice(0, np.length - 160); s.pt = np;
    // 地形变化
    let h = 0; const c = G.cells; for (let i = 0; i < c.length; i++) h = (h * 31 + c[i]) | 0;
    const now = performance.now();
    if (h !== this.cellsHash || now - this.cellsT > 3000 || G.decals.length !== this.decN) { this.cellsHash = h; this.cellsT = now; this.decN = G.decals.length; s.cells = String.fromCharCode.apply(null, Array.from(c, v => 48 + v)); s.dec = G.decals.slice(-60).map(d => this.flat(d)); }
    const fi = [], el = []; for (let i = 0; i < G.fire.length; i++) { if (G.fire[i] > 0) fi.push(i); if (G.elec[i] > 0) el.push(i); } s.fi = fi; s.el = el;
    if (G.v4) s.v4 = JSON.parse(JSON.stringify(G.v4, (k, v) => (k === 'follow' || k === 'warn' || k === 'fire') ? undefined : (v && typeof v === 'object' && v.kind && v.team && 'hp' in v) ? undefined : v));
    if (this.sfxQ.length) { s.sfx = this.sfxQ; this.sfxQ = []; }
    return s;
  },
  hostTick(dt) {
    if (!this.isHost() || !G || !Battle.active || G.netView) return;
    this.sendT -= dt; if (this.sendT > 0) return; this.sendT = 1 / NET_HZ;
    try { this.send(this.snapshot()); } catch (e) { console.error('snapshot', e); }
  },
  battleInit() {
    return { t: 'battle', cfg: G.cfg, N, conv: Array.from(G.conv), tps: G.tps.map(tp => this.flat(tp)), layout: G.layout };
  },
  // ================= 队员 =================
  guestRx(d) {
    switch (d.t) {
      case 'err': this.status(d.m, 'err'); UI.toast(d.m, 4000); break;
      case 'full': this.status('房间已满', 'err'); break;
      case 'lobby': this.lobby = d.L; this.code = d.code || this.code; if (UI.cur === 'lobby') UI.renderLobby(); break;
      case 'start': this.runActive = true; document.body.classList.add('net-guest'); UI.toast('房主已开始征程'); break;
      case 'run': this.applyRun(d); break;
      case 'scr': this.guestScreen(d); break;
      case 'node': UI.toast('房主选择了：' + d.name); break;
      case 'modal': this.guestModal(d); break;
      case 'shop': this.guestShop(d.shop); break;
      case 'reward': this.guestReward(d.cards, d.info); break;
      case 'battle': this.guestBattle(d); break;
      case 's': this.guestSnap(d); break;
      case 'over': this.guestOver(d); break;
      case 'ev': if (d.k === 'down' && d.pi === 1) SFX.play('lose'); break;
    }
  },
  applyRun(d) {
    const r = Object.assign({}, d.sh, d.p2); Run.r = r; Run._stats = null; Run._v4k = ''; Run._statsKey = null;
    this.mateRun = d.p1; this.runActive = true;
    if (G && G.netView) { G.mateRun = d.p1; G.S = Run.stats(); }
  },
  leaveBattleView() { if (G && G.netView) { Battle.active = false; G = null; } },
  guestScreen(d) {
    if (d.s === 'map') { this.leaveBattleView(); UI.closeModal(); this._shopG = null; UI.showMap(); }
  },
  guestModal(d) {
    this.leaveBattleView();
    if (UI.cur !== 'map') { UI.go('map'); UI.statusbar(); UI.buildPanel(); }
    const b = UI.modal(d.html, d.cls); b.classList.add('mirror');
    b.querySelectorAll('button').forEach(x => { x.disabled = true; x.onclick = null; });
    b.insertAdjacentHTML('afterbegin', `<div class="net-note">${d.kind === 'event' ? '事件由房主抉择' : '补给营地由房主选择（对两人都生效）'}</div>`);
    Music.scene('shop', 'shop');
  },
  guestShop(shop) {
    this.leaveBattleView();
    if (UI.cur !== 'map' || !UI._shopOpen) { UI.go('map'); Music.scene('shop', 'shop'); UI._shopOpen = false; }
    UI.statusbar(); UI.buildPanel(); UI._shop = shop; UI.renderShop();
    const b = $('#modal-box');
    $$('.card', b).forEach((e, i) => e.onclick = () => { const it = shop.items[i]; if (!it || it.sold) return; if (Run.r.gold < it.price) return UI.toast('金币不足'); this.send({ t: 'buy', k: 'item', i }); });
    const rep = $('#sh-rep'); if (rep) rep.onclick = () => this.send({ t: 'buy', k: 'rep' });
    const rem = $('#sh-rem'); if (rem) rem.onclick = () => {
      const bx = UI.modal(`<h2>删除模块</h2><div class="cards">${Run.r.modules.map(id => UI.cardHTML({ kind: 'module', id })).join('')}</div><div class="row-btns"><button class="btn ghost" id="rm-c">返回</button></div>`, 'shop');
      $$('.card', bx).forEach((e, i) => e.onclick = () => { this.send({ t: 'buy', k: 'rem', id: Run.r.modules[i] }); });
      $('#rm-c').onclick = () => this.guestShop(shop);
    };
    const lv = $('#sh-leave'); if (lv) { lv.textContent = '等待房主离开'; lv.disabled = true; }
    const sub = $('#modal-box .subt'); if (sub) sub.insertAdjacentHTML('afterend', '<div class="net-note">金币共用 · 你购买的物品归你所有</div>');
  },
  guestReward(cards, info) {
    this.leaveBattleView();
    if (UI.cur !== 'map') { UI.go('map'); UI.statusbar(); UI.buildPanel(); }
    UI.showReward(cards, info);
    const b = $('#modal-box'); const h = $('h2', b); if (h) h.insertAdjacentHTML('afterbegin', '<span class="ptag p2">你</span>');
    const done = (i) => { this.send({ t: 'pickR', i }); UI.modal(`<h2>已选择</h2><div class="subt">${i >= 0 ? '获得：' + UI.cardName(cards[i]) : '已跳过（+金币）'}<br>等待房主继续…</div><div class="net-wait"><i></i><i></i><i></i></div>`, 'wait'); };
    $$('.card', b).forEach((e, i) => e.onclick = () => { SFX.play('pick'); done(i); });
    const sk = $('#rw-skip'); if (sk) sk.onclick = () => done(-1);
    UI._rewardKeys = cards;
  },
  guestOver(d) {
    this.leaveBattleView(); this.runActive = false;
    const r = Run.r;
    UI.modal(`<img class="hero-img over-img" src="assets/ui/${d.win ? 'victory' : 'defeat'}.jpg" ${IMG_FALLBACK}><h2><span class="ptag coop">联机合作</span>${d.win ? '征程完成 · 鹰巢陷落' : '全员阵亡'}</h2><div class="over-score">${d.score}</div>
      <div class="sum"><span>击毁 ${r ? r.kills : 0}</span><span>节点 ${r ? r.nodes : 0}</span><span>BOSS ${r ? r.bosses : 0}</span><span>模块 ${r ? r.modules.length : 0}</span></div>
      <div class="row-btns"><button class="btn primary" id="ov-title">返回标题</button></div>`);
    Music.scene('over', d.win ? 'victory' : 'defeat');
    $('#ov-title').onclick = () => { this.close(); Run.r = null; UI.fade(() => UI.showTitle()); };
  },
  guestBattle(d) {
    UI.closeModal(); this._shopG = null; UI._shopOpen = false;
    setMapSize(d.N);
    const cfg = d.cfg;
    UI.go('battle'); document.body.classList.toggle('engineer', Run.r.chassis === 'engineer');
    document.body.dataset.zone = Math.min(3, cfg.zone); document.body.classList.toggle('bossfight', !!cfg.boss);
    if (cfg.boss) { Music.scene('boss', cfg.boss === 'eagle' ? 'final' : 'boss'); setTimeout(() => Music.sting('boss'), 400); } else Music.scene('battle', 'z' + Math.min(2, cfg.zone));
    Input.dirStack = []; Input.fire = false; Input.touchFire = false; Input.touchDir = -1;
    UI.buildHudBottom(); $('#boss-bar').classList.toggle('on', !!cfg.boss);
    const nc = NC * NC;
    G = { netView: true, cfg, zone: cfg.zone, mode: cfg.boss || cfg.mode, t: 0, cells: new Uint8Array(nc), conv: Int8Array.from(d.conv), fire: new Float32Array(nc), elec: new Float32Array(nc), fireTeam: new Uint8Array(nc), brickDmg: new Float32Array(nc),
      tps: d.tps, layout: d.layout, ruins: [], tanks: [], bullets: [], parts: [], beams: [], arcs: [], mines: [], missiles: [], lobs: [], strikes: [], warns: [], wings: [], decals: [], pickups: [], spawnQueue: [],
      shake: 0, flashScreen: 0, dirty: true, over: false, paused: false, banner: { text: cfg.title || '', t: 2.2 }, objective: '', kills: 0, armor: 0, rng: new RNG(1), S: Run.stats(), p: null, mateRun: this.mateRun, byId: new Map(), snapT: performance.now(), snapDt: 1 / NET_HZ };
    G.p = mkTank({ x: W / 2, y: W - 24, kind: 'player', team: 'p', sprite: CHASSIS[Run.r.chassis].sprite, hp: Run.r.hp, maxHp: 100 }); G.p.pi = 1;
    this.view = { inT: 0, last: '' };
    requestAnimationFrame(() => { UI.fitCanvas(); Battle.active = true; UI.fitCanvas(); if (cfg.boss) UI.bossSplash(cfg.boss); });
  },
  guestSnap(s) {
    if (!G || !G.netView) return;
    const now = performance.now(); G.snapDt = clamp((now - G.snapT) / 1000, 0.02, 0.2); G.snapT = now;
    Object.assign(G, s.g); G.netView = true;
    const by = G.byId; const seen = new Set(); const list = [];
    for (const f of s.tk) {
      let t = by.get(f.id);
      if (!t) { t = mkTank({}); t._nid = f.id; by.set(f.id, t); t.ix = f.x; t.iy = f.y; }
      const px = t.x, py = t.y; const fresh = t.ix === undefined;
      const defs = this.tankDefs || (this.tankDefs = (() => { const d = mkTank({}); const o = {}; for (const k in d) if (typeof d[k] !== 'object') o[k] = d[k]; return o; })());
      for (const k in defs) if (!(k in f) && k !== 'x' && k !== 'y') t[k] = defs[k];
      Object.assign(t, f); t.fx = f.x; t.fy = f.y; t.ix = fresh ? f.x : px; t.iy = fresh ? f.y : py; t.x = t.ix; t.y = t.iy;
      if (f.type && ENEMIES[f.type]) t.def = ENEMIES[f.type];
      t.draw = f.drawK === 'car' ? drawCar : f.drawK === 'tur' ? drawTurretPart : null;
      if (!t.affixes) t.affixes = [];
      seen.add(f.id); list.push(t);
    }
    for (const t of list) t.healTgt = t.healId ? by.get(t.healId) : null;
    for (const k of Array.from(by.keys())) if (!seen.has(k)) by.delete(k);
    G.tanks = list;
    const pls = (s.pl || []).map(i => by.get(i)).filter(Boolean); pls.forEach((p, i) => p.pi = i);
    G.netPlayers = pls; G.p = pls[1] || pls[0] || G.p;
    G.base = s.baseId ? by.get(s.baseId) : null; G.truck = s.truckId ? by.get(s.truckId) : null;
    G.bullets = s.b; G.beams = s.bm; G.arcs = s.ar; G.mines = s.mn; G.missiles = s.ms; G.lobs = s.lb; G.strikes = s.sk; G.warns = s.wr; G.wings = s.wg; G.pickups = s.pk;
    G.banner = s.banner; G.boss = s.boss || null; G.capture = s.cap || null; G.caps = s.caps || null;
    if (s.v4) G.v4 = s.v4;
    for (const p of s.pt) { if (p.max == null) p.max = p.life; G.parts.push(p); } if (G.parts.length > 900) G.parts.splice(0, G.parts.length - 900);
    if (s.cells) { const c = G.cells; for (let i = 0; i < c.length && i < s.cells.length; i++) c[i] = s.cells.charCodeAt(i) - 48; G.decals = s.dec || []; G.dirty = true; }
    G.fire.fill(0); for (const i of s.fi) G.fire[i] = 1; G.elec.fill(0); for (const i of s.el) G.elec[i] = 1;
    if (Run.r) Run.r.gold = s.gold;
    if (s.sfx) for (const n of s.sfx.slice(0, 8)) SFX.play(n);
    const pause = $('#net-paused'); if (pause) pause.classList.toggle('on', !!G.paused);
  },
  viewTick(dt) {
    if (!G || !G.netView) return;
    const a = clamp((performance.now() - G.snapT) / 1000 / G.snapDt, 0, 1.25);
    for (const t of G.tanks) if (t.fx !== undefined) { t.x = lerp(t.ix, t.fx, Math.min(1, a)); t.y = lerp(t.iy, t.fy, Math.min(1, a)); }
    if (!G.paused) {
      for (const b of G.bullets) { b.x += (b.vx || 0) * dt; b.y += (b.vy || 0) * dt; }
      for (const m of G.missiles) { m.x += (m.vx || 0) * dt; m.y += (m.vy || 0) * dt; }
      for (const l of G.lobs) l.t = Math.min(l.dur, l.t + dt);
      for (const p of G.parts) { p.life -= dt; p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt; if (p.type === 'debris' || p.type === 'spark') { p.vx *= 0.9; p.vy *= 0.9; } if (p.rot !== undefined) p.rot += (p.vr || 0) * dt; }
      G.parts = G.parts.filter(p => p.life > 0);
      for (const b of G.beams) b.life -= dt; for (const ar of G.arcs) ar.life -= dt;
      G.t += dt; if (G.banner) G.banner.t -= dt; G.shake *= Math.pow(0.02, dt); G.flashScreen = Math.max(0, G.flashScreen - dt);
    }
    // 输入上行
    const v = this.view; v.inT -= dt;
    const d = inputDir(), f = !!(Input.fire || Input.touchFire || Input.padFire || (typeof autoFireWanted === 'function' && G && G.p && autoFireWanted(G.p))); const key = d + '|' + f;
    if (key !== v.last || v.inT <= 0) { v.last = key; v.inT = 0.25; this.send({ t: 'in', d, f }); }
    for (const k of ['sub', 'abil', 'turret', 'dodge']) if (Input[k]) { Input[k] = false; this.send({ t: 'a', k }); }
    if (Input.fireBufT > 0) { Input.fireBufT = 0; this.send({ t: 'a', k: 'fireTap' }); }
  },
};

// ---------------- 接入引擎 / 界面 ----------------
(function () {
  const _ap = addPart;
  addPart = function (p) { _ap(p); p._pid = ++Net.pid; };
  const _play = SFX.play.bind(SFX);
  SFX.play = function (id) { if (Net.role === 'host' && G && Battle.active && !G.netView && Net.sfxQ.length < 12 && !Net.sfxQ.includes(id)) Net.sfxQ.push(id); return _play(id); };
  const _ub = updateBattle;
  updateBattle = function (rawDt) { if (G && G.netView) return Net.viewTick(Math.min(rawDt, 0.05)); _ub(rawDt); if (Net.role === 'host') Net.hostTick(rawDt); };
  const _sb = startBattle;
  startBattle = function (cfg) { _sb(cfg); if (Net.isHost() && Coop.on) { Net.pushRun(); Net.send(Net.battleInit()); Net.sentPid = Net.pid; Net.cellsHash = -1; } };
  // 房主：画面切换同步给队员
  const _map = UI.showMap;
  UI.showMap = function () {
    const r = _map.apply(this, arguments);
    if (Net.isHost() && Coop.on) Net.pushScreen('map');
    if (Net.role === 'guest' && Net.runActive) {
      const t = $('#map-inner .map-title'); if (t && !t.querySelector('.net-note')) t.insertAdjacentHTML('beforeend', '<div class="net-note">路线由房主选择</div>');
      $$('#map-inner .mnode.reach').forEach(b => { b.onclick = () => UI.toast('路线由房主选择'); });
    }
    return r;
  };
  const _en = Run.enterNode;
  Run.enterNode = function (id) { if (Net.isHost() && Coop.on) { const n = Run.nodeById(id); if (n) Net.send({ t: 'node', id, name: NODE_TYPES[n.type] ? NODE_TYPES[n.type].name : n.type }); } return _en.call(this, id); };
  const _pause = UI.showPause;
  UI.showPause = function (fromMap) {
    if (Net.role === 'guest' && Net.runActive) {
      this.modal(`<h2>菜单</h2><div class="subt">联机中：战斗不会因你暂停</div><div class="row-btns" style="flex-direction:column;align-items:center"><button class="btn primary big" id="pz-resume">继续</button><button class="btn big" id="pz-set">设置</button><button class="btn big" id="pz-quit">离开房间</button></div>`);
      $('#pz-resume').onclick = () => this.closeModal(); $('#pz-set').onclick = () => this.showSettings(() => this.showPause(fromMap));
      $('#pz-quit').onclick = () => this.confirm('离开房间？', '离开后将返回主菜单，房主会继续单人作战。', '离开', () => { Net.close(); Net.runActive = false; Battle.active = false; G = null; Run.r = null; UI.fade(() => UI.showTitle()); }, () => this.showPause(fromMap));
      return;
    }
    return _pause.call(this, fromMap);
  };
  // 队员：标题画面上的旧运行状态清理
  const _title = UI.showTitle;
  UI.showTitle = function () {
    if (Coop.on) Coop.end();
    if (Net.role) Net.close(true);
    Net.runActive = false; if (G && G.netView) { G = null; Battle.active = false; }
    return _title.apply(this, arguments);
  };
})();
