'use strict';
// ===== 战斗引擎 =====
const E_ = 0, BR = 1, ST = 2, WA = 3, GR = 4, IC = 5, RL = 6, LV = 7, CV = 8;
let G = null; // 当前战斗状态
const Input = { held: new Set(), dirStack: [], fire: false, sub: false, abil: false, turret: false, dodge: false, touchDir: -1, touchFire: false, padDir: -1, padFire: false, fireBufT: 0, dodgeBufT: 0 };

function cellIdx(px, py) { const cx = Math.floor(px / C), cy = Math.floor(py / C); if (cx < 0 || cy < 0 || cx >= NC || cy >= NC) return -1; return cy * NC + cx; }
function cellCenter(i) { return [(i % NC) * C + C / 2, Math.floor(i / NC) * C + C / 2]; }

// ---------- 地图生成 ----------
// 手工设计的左半张图（17 格，含中轴列，镜像生成右半）。. 空 B 砖 S 钢 W 水 G 草 I 冰 L 熔岩
const HAND_MAPS = [
  { name: '十字堡垒', rows: [
    '.........', '..BB.BB..', '..B...B..', '.....G...', 'BB..SS...', '.B..B....', '.G..B..BB', '....B..B.',
    'WW......S', 'W...G....', '..B..BB..', '..B...B..', '.GG..B...', '.....B...', '..BB.....', '..B......', '.........'] },
  { name: '迷宫街区', rows: [
    '.........', '.BBB.BBB.', '.B.....B.', '.B.G.S...', '...G.S.BB', '.BB......', '.B..BB.B.', '....B..B.',
    'SS..B....', '....GG.B.', '.BB.GG.B.', '..B......', '..B.BBB..', '.....B...', '.BB.....S', '.B.......', '.........'] },
  { name: '双河', rows: [
    '.........', '..B...B..', '.BB...B..', '.....GG..', 'WWW..WWWW', 'WWW..WWWW', '...B.....', '..BB..S..',
    '..B...S..', '....G....', 'WWWW..WWW', 'WWWW..WWW', '..B......', '.BB..BB..', '.....B...', '.........', '.........'] },
  { name: '环形工事', rows: [
    '.........', '.G.....G.', '...BBBBB.', '..B......', '..B..SS..', '..B..S...', '..B......', '...B..BB.',
    '.G......S', '...B..BB.', '..B......', '..B..S...', '..B..SS..', '..B......', '...BBBBB.', '.G.......', '.........'] },
];
const LAYOUTS = {
  blobs(t, rng, mix, n, mid, area) {
    const types = [['brick', BR], ['steel', ST], ['water', WA], ['grass', GR], ['ice', IC]];
    const count = Math.round(rng.int(11, 16) * area);
    for (let k = 0; k < count; k++) {
      const ty = rng.weighted(types, q => mix[q[0]])[1];
      const w = rng.int(1, ty === BR ? 2 : 3), h = rng.int(1, 3), x0 = rng.int(0, mid), y0 = rng.int(1, n - 2);
      for (let y = y0; y < y0 + h && y < n; y++) for (let x = x0; x < x0 + w && x <= mid; x++) t[y][x] = ty;
    }
  },
  rooms(t, rng, mix, n, mid) {
    const step = 4;
    for (let y = 2; y < n - 2; y++) for (let x = 0; x <= mid; x++) {
      const wallY = y % step === 0, wallX = x % step === 2;
      if ((wallY || wallX) && rng.chance(0.78)) t[y][x] = (x % step === 2 && y % step === 0) ? (rng.chance(0.5) ? ST : BR) : BR;
    }
    for (let k = 0; k < Math.round(n * 0.9); k++) { const x = rng.int(0, mid), y = rng.int(2, n - 3); if (t[y][x] === BR) t[y][x] = E_; }
    for (let k = 0; k < 4; k++) { const x = rng.int(0, mid), y = rng.int(2, n - 3); if (t[y][x] === E_) t[y][x] = rng.chance(mix.ice > 0.2 ? 0.5 : 0.2) ? IC : GR; }
  },
  river(t, rng, mix, n, mid, area, z) {
    LAYOUTS.blobs(t, rng, Object.assign({}, mix, { water: 0 }), n, mid, area * 0.6);
    const ry = rng.int(Math.floor(n * 0.35), Math.floor(n * 0.55)); const liquid = z === 2 && rng.chance(0.6) ? LV : WA;
    for (let x = 0; x <= mid; x++) { t[ry][x] = liquid; t[ry + 1][x] = liquid; }
    for (const bx of [rng.int(0, 2), rng.int(mid - 3, mid - 1)]) { t[ry][bx] = z === 1 ? IC : E_; t[ry + 1][bx] = z === 1 ? IC : E_; }
    t[ry][mid] = t[ry + 1][mid] = E_;
  },
  fortress(t, rng, mix, n, mid, area) {
    LAYOUTS.blobs(t, rng, mix, n, mid, area * 0.5);
    const cy = Math.floor(n / 2), r = 3;
    for (let y = cy - r; y <= cy + r; y++) for (let x = mid - r; x <= mid; x++) t[y][x] = E_;
    for (let y = cy - r; y <= cy + r; y++) { t[y][mid - r] = BR; }
    for (let x = mid - r; x <= mid; x++) { t[cy - r][x] = BR; t[cy + r][x] = BR; }
    t[cy - r][mid - r] = ST; t[cy + r][mid - r] = ST; t[cy][mid - r] = E_; t[cy - r][mid] = E_; t[cy + r][mid] = E_;
    t[cy][mid - 1] = GR;
  },
  pillars(t, rng, mix, n, mid) {
    for (let y = 2; y < n - 2; y += 3) for (let x = 1 + (y % 2); x <= mid; x += 3) t[y][x] = rng.chance(0.3) ? ST : BR;
    for (let k = 0; k < n; k++) { const x = rng.int(0, mid), y = rng.int(1, n - 2); if (t[y][x] === E_) t[y][x] = rng.weighted([[GR, mix.grass + 0.1], [IC, mix.ice], [WA, mix.water * 0.5]], q => q[1])[0]; }
  },
  lanes(t, rng, mix, n, mid) {
    for (const lx of [2, mid - 2]) for (let y = 2; y < n - 2; y++) if (y % 5 !== 0) t[y][lx] = rng.chance(0.15) ? ST : BR;
    for (let k = 0; k < Math.round(n * 0.7); k++) { const x = rng.pick([0, 1, mid - 1, mid]), y = rng.int(2, n - 3); if (t[y][x] === E_) t[y][x] = rng.weighted([[GR, mix.grass + 0.15], [WA, mix.water], [IC, mix.ice]], q => q[1])[0]; }
  },
  hand(t, rng, mix, n, mid, area, z) {
    const m = rng.pick(HAND_MAPS); const MAPC = { '.': E_, B: BR, S: ST, W: WA, G: GR, I: IC, L: LV };
    for (let y = 0; y < n; y++) for (let x = 0; x <= mid; x++) { let ty = MAPC[m.rows[y][x]]; if (z === 1 && ty === WA && rng.chance(0.4)) ty = IC; if (z === 2 && ty === WA && rng.chance(0.5)) ty = LV; t[y][x] = ty; }
  },
};
function pickLayout(rng, z, mode, n) {
  if (['train', 'hive', 'eagle', 'mole', 'ghost'].includes(mode)) return 'blobs';
  const opts = [['blobs', 3], ['rooms', z === 2 ? 2 : 1.2], ['river', z === 1 ? 2 : 1], ['fortress', mode === 'capture' ? 0 : 1.2], ['pillars', 1], ['lanes', mode === 'escort' ? 0 : 1], ['hand', n === 17 && mode !== 'escort' ? 2.2 : 0]];
  return rng.weighted(opts, o => o[1])[0];
}
function genTerrain(rng, zone, mode, flags) {
  const z = Math.min(zone, 2), mix = ZONES[z].mix, n = N, mid = (n - 1) >> 1, area = (n * n) / 169;
  let tiles, tries = 0, layout;
  const boss = ['train', 'hive', 'eagle', 'mole', 'ghost'].includes(mode);
  while (true) {
    tiles = Array.from({ length: n }, () => new Array(n).fill(E_));
    layout = pickLayout(rng, z, mode, n);
    LAYOUTS[layout](tiles, rng, mode === 'mole' ? Object.assign({}, mix, { brick: mix.brick * 2.5 }) : mix, n, mid, area * (mode === 'mole' ? 1.4 : 1), z);
    // 熔岩池（熔火要塞 / 油田事件）
    if ((z === 2 && !boss && rng.chance(0.55)) || (flags && flags.lava)) for (let k = 0; k < rng.int(1, 3) + (flags && flags.lava ? 2 : 0); k++) { const x = rng.int(0, mid - 1), y = rng.int(3, n - 4); for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (rng.chance(0.85)) tiles[y + dy][x + dx] = LV; }
    for (let y = 0; y < n; y++) for (let x = 0; x < mid; x++) tiles[y][n - 1 - x] = tiles[y][x];
    // 清理出生点与玩家起点
    const sideR = Math.floor(n / 3);
    const clear = [[0, 0], [mid, 0], [n - 1, 0], [0, 1], [mid, 1], [n - 1, 1], [0, sideR], [n - 1, sideR]];
    for (let x = mid - 2; x <= mid + 2; x++) for (let y = n - 2; y < n; y++) clear.push([x, y]);
    for (const [x, y] of clear) tiles[y][x] = E_;
    if (mode === 'escort') for (let y = 0; y < n; y++) tiles[y][mid] = E_;
    if (mode === 'capture') for (let y = mid - 1; y <= mid + 1; y++) for (let x = mid - 1; x <= mid + 1; x++) tiles[y][x] = E_;
    if (mode === 'train') { for (let i = 0; i < n; i++) { tiles[0][i] = tiles[n - 1][i] = tiles[i][0] = tiles[i][n - 1] = RL; } for (let y = n - 4; y <= n - 2; y++) for (let x = mid - 1; x <= mid + 1; x++) tiles[y][x] = E_; }
    if (mode === 'hive' || mode === 'eagle') for (let y = 0; y <= 3; y++) for (let x = mid - 3; x <= mid + 3; x++) tiles[y][x] = E_;
    if (mode === 'mole' || mode === 'ghost') for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (tiles[y][x] === LV) tiles[y][x] = E_;
    if (flags && flags.ice) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (tiles[y][x] === E_ && rng.chance(0.45)) tiles[y][x] = IC;
    if (connected(tiles, mode) || ++tries > 30) break;
  }
  const cells = new Uint8Array(NC * NC), conv = new Int8Array(NC * NC).fill(-1);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const t = tiles[y][x]; let mask = 15;
    if (t === BR && rng.chance(0.25)) mask = rng.pick([3, 12, 5, 10]);
    for (let q = 0; q < 4; q++) { const cx = x * 2 + (q & 1), cy = y * 2 + (q >> 1); cells[cy * NC + cx] = (mask >> q & 1) ? t : E_; }
  }
  // ---- 危险物与可互动物件 ----
  const props = [], hmines = [], tps = [];
  const free = (x, y) => x >= 0 && y >= 0 && x < n && y < n && tiles[y][x] === E_ && !(y >= n - 3 && Math.abs(x - mid) <= 2) && !(y <= 1) && !(mode === 'escort' && x === mid) && !props.some(p => p.x === x && p.y === y) && !(mode === 'capture' && Math.abs(x - mid) <= 1 && Math.abs(y - mid) <= 1);
  const place = (kind, cnt) => { for (let k = 0, g = 0; k < cnt && g < 80; g++) { const x = rng.int(0, n - 1), y = rng.int(2, n - 4); if (free(x, y)) { props.push({ kind, x, y }); k++; } } };
  if (mode !== 'train') {
    place('crate', Math.round((z === 0 ? rng.int(3, 5) : rng.int(2, 4)) * area * (boss ? 0.5 : 1)));
    place('barrel', Math.round((z === 2 ? rng.int(3, 5) : z === 1 ? rng.int(1, 3) : rng.int(2, 3)) * area * (boss ? 0.6 : 1)));
  }
  if (!boss && z <= 1 && rng.chance(z === 0 ? 0.45 : 0.35)) { // 雷区
    for (let g = 0; g < 40; g++) { const x = rng.int(1, n - 2), y = rng.int(3, n - 5); if (free(x, y)) { for (let k = 0; k < rng.int(4, 7); k++) hmines.push({ x: x * T + 24 + rng.range(-40, 40), y: y * T + 24 + rng.range(-40, 40) }); break; } }
  }
  if (!boss && z >= 1 && rng.chance(z === 1 ? 0.6 : 0.4) && mode !== 'escort') { // 传送带（对称）
    const horiz = rng.chance(0.5); const len = rng.int(3, 5);
    for (let g = 0; g < 30; g++) {
      const x0 = rng.int(0, mid - (horiz ? len : 1)), y0 = rng.int(3, n - 4 - (horiz ? 0 : len)); let ok = true;
      for (let k = 0; k < len; k++) { const x = horiz ? x0 + k : x0, y = horiz ? y0 : y0 + k; if (tiles[y][x] !== E_ || (y >= n - 3 && Math.abs(x - mid) <= 2)) ok = false; }
      if (!ok) continue; const d = horiz ? (rng.chance(0.5) ? 1 : 3) : (rng.chance(0.5) ? 0 : 2);
      for (let k = 0; k < len; k++) { const x = horiz ? x0 + k : x0, y = horiz ? y0 : y0 + k; for (const xx of [x, n - 1 - x]) { tiles[y][xx] = CV; const dd = xx === x ? d : (d === 1 ? 3 : d === 3 ? 1 : d); for (let q = 0; q < 4; q++) { const i = (y * 2 + (q >> 1)) * NC + xx * 2 + (q & 1); cells[i] = CV; conv[i] = dd; } } }
      break;
    }
  }
  if (!boss && z >= 1 && rng.chance(0.45)) { // 传送门（成对）
    for (let g = 0; g < 30; g++) { const y1 = rng.int(3, n - 5), x1 = rng.int(0, 2); const x2 = n - 1 - x1, y2 = n - 1 - y1 - 1; if (free(x1, y1) && free(x2, y2) && y2 > 2) { tps.push({ x: x1 * T + 24, y: y1 * T + 24 }, { x: x2 * T + 24, y: y2 * T + 24 }); props.push({ kind: 'tp', x: x1, y: y1 }, { kind: 'tp', x: x2, y: y2 }); break; } }
  }
  return { cells, conv, props: props.filter(p => p.kind !== 'tp'), hmines, tps, layout };
}
function connected(tiles, mode) {
  const n = tiles.length, mid = (n - 1) >> 1;
  const pass = (x, y) => tiles[y][x] !== ST && tiles[y][x] !== WA && tiles[y][x] !== LV;
  const seen = new Set(); const st = mode === 'train' ? [mid, n - 3] : [mid - 2, n - 1]; const q = [st]; seen.add(st + '');
  while (q.length) { const [x, y] = q.pop(); for (let d = 0; d < 4; d++) { const nx = x + DX[d], ny = y + DY[d]; if (nx < 0 || ny < 0 || nx >= n || ny >= n || seen.has(nx + ',' + ny) || !pass(nx, ny)) continue; seen.add(nx + ',' + ny); q.push([nx, ny]); } }
  const need = mode === 'train' ? [[mid, mid]] : [[0, 0], [mid, 0], [n - 1, 0], [mid + 2, n - 1], [mid, mid]];
  return need.every(([x, y]) => seen.has(x + ',' + y));
}
function mapSizeFor(cfg, rng) {
  if (cfg.size) return cfg.size;
  const z = Math.min(cfg.zone, 2);
  if (cfg.boss) return cfg.boss === 'ghost' ? 15 : 17;
  if (cfg.mode === 'escort' && cfg.sub !== 'capture') return 19;
  if (cfg.mode === 'defend' || cfg.mode === 'elite' || cfg.sub === 'capture') return 17;
  return rng.pick(z === 0 ? [15, 17, 17] : [17, 17, 19]);
}

// ---------- 战斗启动 ----------
function startBattle(cfg) {
  const rng = new RNG(cfg.seed);
  const S = Run.stats();
  const mode = cfg.boss ? cfg.boss : cfg.mode;
  setMapSize(mapSizeFor(cfg, rng));
  const mid = (N - 1) >> 1, MX = mid * T + 24, BOT = (N - 1) * T + 24;
  const ter = genTerrain(rng, cfg.zone, cfg.boss || cfg.sub || cfg.mode, cfg.flags);
  G = {
    cfg, rng, S, mode, zone: cfg.zone, t: 0, timeScale: 1, slowT: 0, layout: ter.layout,
    cells: ter.cells, conv: ter.conv,
    fire: new Float32Array(NC * NC), fireTeam: new Uint8Array(NC * NC), elec: new Float32Array(NC * NC), brickDmg: new Float32Array(NC * NC),
    ruins: [], tanks: [], bullets: [], parts: [], beams: [], arcs: [], mines: [], missiles: [], lobs: [], strikes: [], warns: [], wings: [], decals: [], pickups: [], tps: ter.tps,
    shake: 0, flashScreen: 0, dirty: true, over: false, result: null, paused: false,
    kills: 0, cancels: 0, cancelStack: 0, armor: 0, goldGained: 0, shotCount: 0, dmgTaken: 0,
    spawnQueue: [], spawnT: 1.0, maxAlive: 4, objective: '', timeLeft: 0, progress: 0, banner: { text: cfg.title || '', t: 2.2 },
  };
  // 玩家
  const ch = CHASSIS[Run.r.chassis];
  const p = mkTank({ x: MX - 2 * T, y: BOT, dir: 0, team: 'p', kind: 'player', sprite: ch.sprite, w: 38, hp: Run.r.hp, maxHp: Run.maxHp(), speed: ch.speed * (1 + S.speed) });
  if (cfg.boss === 'train') { p.x = MX; p.y = BOT - 2 * T; }
  p.amphib = Run.r.chassis === 'amphib'; p.crush = Run.r.chassis === 'heavy' || S.crush;
  p.subCd = 0; p.abilCd = 0; p.turretCd = 0; p.invT = 1.2; p.shieldT = 0; p.stealthT = 0; p.dashT = 0; p.dodgeT = 0; p.dodgeCd = 0; p.chargeT = 0; p.hidden = false; p.lastShot = -9; p.slowT = 0;
  G.p = p; G.tanks.push(p);
  for (let i = 0; i < S.wingmen; i++) G.wings.push({ x: p.x, y: p.y + 30, dir: 0, cd: 0.5 + i * 0.2, idx: i, bob: Math.random() * 6 });
  if (S.startTurret) addTurret(p.x + 48, p.y);
  // 物件：补给箱 / 油桶 / 雷区 / 传送门
  for (const o of ter.props) {
    const x = o.x * T + 24, y = o.y * T + 24;
    if (o.kind === 'crate') G.tanks.push(mkTank({ x, y, team: 'n', kind: 'prop', ptype: 'crate', sprite: 'obj_crate', w: 40, drawSize: 44, hp: 16, maxHp: 16, noRotate: true }));
    else G.tanks.push(mkTank({ x, y, team: 'n', kind: 'prop', ptype: 'barrel', sprite: 'obj_barrel', w: 34, drawSize: 38, hp: 10, maxHp: 10, noRotate: true }));
  }
  for (const m of ter.hmines) G.mines.push({ x: clamp(m.x, 14, W - 14), y: clamp(m.y, 14, W - 14), team: 'h', arm: 0, dmg: 24, r: 46, hazard: true });
  G.tps.forEach((tp, i) => tp.to = i ^ 1);
  const rm = Run.rankMods();
  // 模式（大地图：敌人数量按面积放大；第一战区不再过于轻松）
  const area = (N * N) / 169;
  const B = BAL.battle; const zoneMul = B.hpBase + B.hpPerZone * cfg.zone;
  G.enemyHpMul = zoneMul * rm.enemyHp * (1 + (S.enemyHpCurse || 0)); G.enemyRate = rm.fireRate * B.fireRateZ[Math.min(2, cfg.zone)]; G.enemyBs = rm.bulletSpeed; G.edm = (B.dmgBase || 1) + cfg.zone * B.dmgPerZone;
  let count = Math.round((B.countBase + cfg.zone * B.countPerZone + (cfg.floor || 0) * B.countPerFloor) * rm.enemyCount * Math.sqrt(area) * B.countMul);
  if (cfg.flags && cfg.flags.double) count *= 2;
  if (cfg.flags && cfg.flags.half) count = Math.ceil(count / 2);
  G.maxAlive = B.maxAliveBase + Math.round(cfg.zone * B.maxAlivePerZone) + (N >= 17 ? 1 : 0) + (N >= 19 ? 1 : 0) + (cfg.flags && cfg.flags.double ? 2 : 0);
  const pool = ZONE_POOLS[Math.min(cfg.zone, 2)];
  const mkQueue = (n, eliteN) => { for (let i = 0; i < n; i++) G.spawnQueue.push({ type: rng.pick(pool), elite: i < eliteN }); rng.shuffle(G.spawnQueue); };
  switch (mode) {
    case 'battle': mkQueue(count, cfg.zone >= 1 ? 1 + (N >= 19 ? 1 : 0) : (cfg.floor || 0) >= 3 ? 1 : 0); G.objective = '歼灭战：清光所有敌人'; break;
    case 'elite': mkQueue(Math.max(5, count - 4), 2 + (cfg.zone >= 1 ? 1 : 0)); G.objective = '精英战：击败带词缀的强敌'; G.spawnQueue.sort((a, b) => a.elite - b.elite); break;
    case 'defend': {
      mkQueue(count + 10, cfg.zone >= 1 ? 1 : 0); G.timeLeft = B.defendTime + cfg.zone * B.defendTimePerZone; G.objective = '守家战：保护基地';
      const base = mkTank({ x: MX, y: BOT, dir: 0, team: 'p', kind: 'base', sprite: 'base_eagle', w: 44, hp: 6, maxHp: 6 });
      G.base = base; G.tanks.push(base); p.x = MX - 2 * T;
      for (let cy = NC - 3; cy <= NC - 1; cy++) for (let cx = mid * 2 - 1; cx <= mid * 2 + 2; cx++) if (!(cy >= NC - 2 && cx >= mid * 2 && cx <= mid * 2 + 1)) G.cells[cy * NC + cx] = S.steelBase ? ST : BR;
      break;
    }
    case 'escort': {
      if (cfg.sub === 'capture') { mkQueue(count + 8, 0); G.objective = '夺取：占领中央据点'; G.capture = { x: (mid - 1) * T, y: (mid - 1) * T, w: 3 * T, h: 3 * T }; G.maxAlive += 1; }
      else {
        mkQueue(count + 6, 0); G.objective = '护送：保护补给车抵达北侧';
        const tr = mkTank({ x: MX, y: BOT, dir: 0, team: 'p', kind: 'truck', sprite: 'truck', w: 36, hp: 120 + N * 4, maxHp: 120 + N * 4, speed: 36 });
        G.truck = tr; G.tanks.push(tr); p.x = MX - 2 * T;
      }
      break;
    }
    default: Bosses.setup(mode); break;
  }
  if (Run.r.flags) { Run.r.flags.double = false; Run.r.flags.half = false; Run.r.flags.ice = false; Run.r.flags.lava = false; }
  G.totalEnemies = G.spawnQueue.length;
  const sideY = Math.floor(N / 3) * T + 24;
  if (!G.cfg.boss) G.spawnPts = [[24, 24], [MX, 24], [W - 24, 24]].concat(N >= 17 ? [[24, sideY], [W - 24, sideY]] : []);
  if (G.capture) G.spawnPts = G.spawnPts.concat([[24, MX], [W - 24, MX]]);
  Battle.resize(); Battle.snapCam();
}
function mkTank(o) {
  return Object.assign({ x: 0, y: 0, dir: 0, w: 38, team: 'e', hp: 10, maxHp: 10, speed: 60, cd: 0.5, flash: 0, stun: 0, burnT: 0, burnDps: 0, spawnT: 0, alpha: 1, solid: true, hittable: true, moving: false, trackPhase: 0, affixes: [], eShield: 0, eShieldMax: 0, lastHit: -9, lastFire: -9, vx: 0, vy: 0 }, o);
}

// ---------- 地形查询 ----------
const _bricks = [];
function blockedRect(x, y, w, h, t) {
  _bricks.length = 0;
  const cx0 = Math.floor(x / C), cy0 = Math.floor(y / C), cx1 = Math.floor((x + w - 0.01) / C), cy1 = Math.floor((y + h - 0.01) / C);
  if (cx0 < 0 || cy0 < 0 || cx1 >= NC || cy1 >= NC) return 2;
  let res = 0;
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const ty = G.cells[cy * NC + cx];
    if (ty === ST) return 2;
    if (ty === BR) { _bricks.push(cy * NC + cx); res = 1; }
    if (ty === WA && !(t && t.amphib)) return 2;
    if (ty === RL && t && t.team === 'p' && t.kind !== 'player') return 2;
    if (ty === LV && t && t.kind !== 'player') return 2;
  }
  return res;
}
function tankCollide(t, nx, ny) {
  const h = t.w / 2;
  for (const o of G.tanks) {
    if (o === t || !o.solid || o.dead) continue;
    const oh = o.w / 2;
    if (rectHit(nx - h, ny - h, t.w, t.w, o.x - oh, o.y - oh, o.w, o.w) && !rectHit(t.x - h + 1, t.y - h + 1, t.w - 2, t.w - 2, o.x - oh, o.y - oh, o.w, o.w)) return o;
  }
  return null;
}
function tryMove(t, dx, dy) {
  const nx = t.x + dx, ny = t.y + dy, h = t.w / 2;
  const b = blockedRect(nx - h, ny - h, t.w, t.w, t);
  if (b === 2) return false;
  if (b === 1) {
    if (t.crush || t.chargeT > 0) { t.crushT = (t.crushT || 0) + 1 / 60; if (t.crushT > (t.chargeT > 0 ? 0 : 0.1)) { for (const i of _bricks.slice()) destroyCell(i, t.team, true); t.crushT = 0; } }
    return false;
  }
  const o = tankCollide(t, nx, ny); if (o) { t.bumped = o; return false; }
  t.x = nx; t.y = ny; return true;
}
// v7：拐角辅助目标——在 win 像素内找最近的、前方可通行的半格线（两侧都试，可对准两格宽缺口的中线）
function assistTarget(t, d, win, probe) {
  const h = t.w / 2, axisX = DX[d] === 0, coord = axisX ? t.x : t.y;
  const lo = Math.floor(coord / C) * C, hi = lo + C;
  const cands = [lo, hi].filter(v => Math.abs(v - coord) <= win).sort((a, b) => Math.abs(a - coord) - Math.abs(b - coord));
  for (const v of cands) { const ax = axisX ? v : t.x, ay = axisX ? t.y : v; if (blockedRect(ax + DX[d] * probe - h, ay + DY[d] * probe - h, t.w, t.w, t) === 0) return v; }
  return null;
}
function moveTank(t, dir, amount) {
  let moved = 0; const step = 3;
  while (amount > 0.001) {
    const s = Math.min(step, amount); amount -= s;
    if (tryMove(t, DX[dir] * s, DY[dir] * s)) { moved += s; continue; }
    // 拐角辅助：向格线对齐
    const axisX = DX[dir] === 0; const coord = axisX ? t.x : t.y; const target = assistTarget(t, dir, t.kind === 'player' ? 16 : 11, s); const off = target == null ? 0 : target - coord;
    if (Math.abs(off) > 0.5) { const n = Math.sign(off) * Math.min(Math.abs(off), s); if (axisX ? tryMove(t, n, 0) : tryMove(t, 0, n)) { moved += 0.01; continue; } }
    break;
  }
  return moved;
}
function turnTank(t, dir) {
  if (t.dir === dir) return;
  if ((t.dir & 1) !== (dir & 1)) {
    const axisX = (dir & 1) === 0; const coord = axisX ? t.x : t.y; const target = Math.round(coord / 12) * 12; const off = target - coord;
    if (Math.abs(off) > 0.01) { if (axisX) tryMove(t, off, 0); else tryMove(t, 0, off); }
  }
  t.dir = dir;
}
function cellOfTank(t) { return cellIdx(t.x, t.y); }

// ---------- 地形破坏 ----------
function destroyCell(i, team, quiet) {
  if (i < 0) return false;
  const ty = G.cells[i]; if (ty !== BR && ty !== ST) return false;
  G.cells[i] = E_; G.dirty = true; G.brickDmg[i] = 0;
  const [x, y] = cellCenter(i);
  if (ty === BR) { G.ruins.push({ i, t: G.t, ty }); }
  const col = ty === BR ? ['#c4612f', '#8f3d1c', '#d98a55'] : ['#c9d2da', '#7c858d'];
  for (let k = 0; k < (quiet ? 4 : 7); k++) addPart({ type: 'debris', x: x + rnd(-6, 6), y: y + rnd(-6, 6), vx: rnd(-140, 140), vy: rnd(-140, 140), life: rnd(0.4, 0.8), size: rnd(2, 5), color: col[k % col.length], rot: rnd(0, 6), vr: rnd(-12, 12) });
  addPart({ type: 'smoke', x, y, vx: rnd(-10, 10), vy: rnd(-20, -5), life: 0.6, size: 10, color: 'rgba(150,120,100,' });
  SFX.play('brick');
  if (team === 'p' && ty === BR) {
    const S = G.S;
    if (S.brickFire) igniteCell(i, 4, 1);
    if (S.shrapnel) for (let k = 0; k < 3; k++) { const a = rnd(0, Math.PI * 2); spawnBullet({ x, y, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, team: 'p', dmg: 5, r: 2.5, life: 0.35, color: '#ffcf8a', shard: true }); }
    if (S.brickArmor) G.armor = Math.min(30, G.armor + 2);
    if (S.brickBoom && Math.random() < 0.2) setTimeout(() => G && explode(x, y, 34, 14, 'p', { noTerrain: true }), 120);
    if (S.brickHeal) healPlayer(S.brickHeal, true);
  }
  return true;
}
function damageCell(i, amount, team) { // 激光等持续伤害
  if (i < 0 || G.cells[i] !== BR) return; G.brickDmg[i] += amount; if (G.brickDmg[i] >= 14) destroyCell(i, team);
  else if (Math.random() < 0.3) { const [x, y] = cellCenter(i); addPart({ type: 'spark', x, y, vx: rnd(-80, 80), vy: rnd(-80, 80), life: 0.2, color: '#ffb070' }); }
}
function igniteCell(i, dur, team) {
  if (i < 0) return; const ty = G.cells[i]; if (ty === WA || ty === ST || ty === BR) return;
  G.fire[i] = Math.max(G.fire[i], ty === GR ? dur + 1.5 : dur); G.fireTeam[i] = team;
}
function electrify(i0) {
  if (G.cells[i0] !== WA || G.elec[i0] > 1.5) return;
  const q = [i0]; const seen = new Set([i0]); let n = 0;
  while (q.length && n < 60) { const i = q.shift(); G.elec[i] = 3; n++; const cx = i % NC, cy = (i / NC) | 0;
    for (let d = 0; d < 4; d++) { const nx = cx + DX[d], ny = cy + DY[d]; if (nx < 0 || ny < 0 || nx >= NC || ny >= NC) continue; const j = ny * NC + nx; if (!seen.has(j) && G.cells[j] === WA) { seen.add(j); q.push(j); } } }
  SFX.play('zap');
}

// ---------- 粒子 ----------
function addPart(p) { if (G.parts.length > 900) G.parts.shift(); p.max = p.life; G.parts.push(p); }
function popText(x, y, text, color, big) { if (!Save.data.settings.dmgNum && !big) return; addPart({ type: 'text', x, y, vx: rnd(-15, 15), vy: -60, life: big ? 1.2 : 0.7, text, color: color || '#fff', size: big ? 18 : 12 }); }
function shake(a) { if (Save.data.settings.shake) G.shake = Math.min(18, G.shake + a); }
function explode(x, y, radius, dmg, team, opts) {
  opts = opts || {};
  if (team === 'p' && G.S.boomFire && !opts.fire) opts.fire = 2.5;
  addPart({ type: 'glow', x, y, life: 0.25, size: radius * 1.6, color: '255,200,120' });
  addPart({ type: 'ring', x, y, life: 0.4, size: radius * 1.3, color: '255,220,160' });
  for (let k = 0; k < 16; k++) { const a = rnd(0, 6.283), s = rnd(80, 320); addPart({ type: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.2, 0.5), color: k % 2 ? '#ffd27a' : '#ff7a2f' }); }
  for (let k = 0; k < 8; k++) addPart({ type: 'fireball', x: x + rnd(-radius / 3, radius / 3), y: y + rnd(-radius / 3, radius / 3), vx: rnd(-40, 40), vy: rnd(-40, 40), life: rnd(0.3, 0.6), size: rnd(radius * 0.3, radius * 0.6) });
  for (let k = 0; k < 6; k++) addPart({ type: 'smoke', x: x + rnd(-10, 10), y: y + rnd(-10, 10), vx: rnd(-25, 25), vy: rnd(-40, -10), life: rnd(0.8, 1.4), size: rnd(10, 20), color: 'rgba(60,55,55,' });
  G.decals.push({ x, y, r: radius * 0.7, a: 0.45 }); G.dirty = true;
  shake(radius / 8); SFX.play(radius > 30 ? 'boom' : 'small');
  if (!opts.noTerrain) {
    const r2 = (radius * 0.8) ** 2;
    for (let cy = Math.floor((y - radius) / C); cy <= Math.floor((y + radius) / C); cy++) for (let cx = Math.floor((x - radius) / C); cx <= Math.floor((x + radius) / C); cx++) {
      if (cx < 0 || cy < 0 || cx >= NC || cy >= NC) continue; const i = cy * NC + cx; const [ccx, ccy] = cellCenter(i);
      if (!opts.noBreak && dist2(ccx, ccy, x, y) <= r2 && (G.cells[i] === BR || (opts.steel && G.cells[i] === ST))) destroyCell(i, team, true);
      if (opts.fire && dist2(ccx, ccy, x, y) <= r2) igniteCell(i, opts.fire, team === 'p' ? 1 : 2);
    }
  }
  if (dmg > 0) for (const t of G.tanks) {
    if (t.dead || !t.hittable || t.spawnT > 0) continue;
    if (t.team === team && !opts.ff) continue;
    const h = t.w / 2; const dx = Math.max(Math.abs(t.x - x) - h, 0), dy = Math.max(Math.abs(t.y - y) - h, 0);
    if (dx * dx + dy * dy <= radius * radius) hurt(t, team === 'x' && t.kind === 'player' ? dmg * BAL.battle.hazardToPlayer : dmg, { team, aoe: true, x, y });
  }
}

// ---------- 子弹 ----------
function spawnBullet(o) {
  const b = Object.assign({ r: 4, life: 3, dmg: 10, bounces: 0, bounced: 0, eat: 0, pierceBrick: 0, trail: [], color: '#ffe680', hit: null, travel: 0 }, o);
  if (b.team === 'e' && G.boss) b.dmg *= BAL.boss.dmgMul;
  b.born = G.t;
  if (G.bullets.length >= BAL.battle.maxBullets) { const i = G.bullets.findIndex(x => x.team === 'p'); if (i >= 0) G.bullets.splice(i, 1); }
  G.bullets.push(b); return b;
}
function fireMain(owner, S, team, opts) {
  opts = opts || {};
  const weapon = opts.weapon || (owner.kind === 'ghost' ? owner.weapon : Run.r.main);
  const def = MAINS[weapon]; const dir = owner.dir;
  const mx = owner.x + DX[dir] * owner.w * 0.6, my = owner.y + DY[dir] * owner.w * 0.6;
  let dmgMul = (opts.dmgMul || 1) * (1 + S.dmg) * (1 + Math.min(0.4, G.cancelStack * 0.02) * (team === 'p' ? 1 : 0));
  if (owner === G.p) {
    dmgMul *= 1 + BAL.weaponLv.dmg * ((Run.r.wlv && Run.r.wlv.main) || 0);
    if (S.lowHp && owner.hp < owner.maxHp * 0.35) dmgMul *= 1 + S.lowHp;
    if (S.iceDouble && owner.sliding) dmgMul *= 2;
    if (S.grassAmbush && G.cells[cellOfTank(owner)] === GR) dmgMul *= 1 + S.grassAmbush;
    owner.lastShot = G.t; G.shotCount++;
  }
  const isStatic = owner === G.p && S.staticShot && G.shotCount % 5 === 0;
  const pcol = team === 'p' ? (isStatic ? '#d6b0ff' : S.burn ? '#ffb15c' : S.chain ? '#c7a8ff' : S.bounce ? '#8fe6ff' : '#fff2a8') : (team === 'g' ? '#c9b3ff' : '#ff6a5a');
  const bs = def.speed * (1 + S.bulletSpeed);
  const base = { team: team === 'g' ? 'e' : team, owner, bounces: S.infiniteBounce ? 999 : S.bounce, eat: S.bigBullet, r: S.bigBullet ? 7 : 4, pierceBrick: S.brickPierce, static: isStatic, color: pcol, life: S.infiniteBounce ? 6 : 2.2, S };
  if (weapon !== 'flame') addPart({ type: 'muzzle', x: mx, y: my, life: 0.07, size: weapon === 'shotgun' ? 16 : 12, dir });
  if (weapon !== 'flame' && weapon !== 'tesla') for (let k = 0; k < 3; k++) addPart({ type: 'spark', x: mx, y: my, vx: DX[dir] * rnd(80, 200) + rnd(-60, 60), vy: DY[dir] * rnd(80, 200) + rnd(-60, 60), life: 0.15, color: '#ffe0a0' });
  owner.recoil = 1;
  switch (weapon) {
    case 'standard': {
      const offs = S.twin ? [-7, 7] : [0];
      for (const o of offs) spawnBullet(Object.assign({}, base, { x: mx + DY[dir] * o * -1 + 0, y: my + DX[dir] * o, vx: DX[dir] * bs, vy: DY[dir] * bs, dmg: def.dmg * dmgMul }));
      SFX.play(team === 'p' ? 'shoot' : 'eshoot'); break;
    }
    case 'shotgun': {
      const n = S.twin ? 7 : 5, spread = S.twin ? 0.62 : 0.5; const ang = Math.atan2(DY[dir], DX[dir]);
      for (let k = 0; k < n; k++) { const a = ang + (k / (n - 1) - 0.5) * spread; spawnBullet(Object.assign({}, base, { x: mx, y: my, vx: Math.cos(a) * bs * rnd(0.9, 1.05), vy: Math.sin(a) * bs * rnd(0.9, 1.05), dmg: def.dmg * dmgMul, r: base.r * 0.8, life: S.infiniteBounce ? 3 : 0.42 + S.bounce * 0.12 })); }
      shake(1.2); SFX.play('shoot'); break;
    }
    case 'laser': fireLaser(owner, S, base.team, def.dmg * dmgMul, isStatic); break;
    case 'grenade': {
      let tx = owner.x + DX[dir] * T * 4.2, ty = owner.y + DY[dir] * T * 4.2; let best = null, bd = 1e9;
      for (const t of G.tanks) if (t.team !== base.team && t.hittable && !t.dead && t.kind !== 'base' && t.kind !== 'prop') { const vx = t.x - owner.x, vy = t.y - owner.y; const along = vx * DX[dir] + vy * DY[dir]; const side = Math.abs(vx * DY[dir] - vy * DX[dir]); if (along > 20 && along < T * 7 && side < along * 0.6) { const d = along + side * 2; if (d < bd) { bd = d; best = t; } } }
      if (best) { tx = best.x; ty = best.y; }
      tx = clamp(tx, 10, W - 10); ty = clamp(ty, 10, W - 10);
      G.lobs.push({ x0: mx, y0: my, x1: tx, y1: ty, t: 0, dur: 0.55, dmg: def.dmg * dmgMul, team: base.team, S });
      SFX.play('shoot'); break;
    }
    case 'railgun': fireRail(owner, S, base.team, def.dmg * dmgMul); break;
    case 'flame': {
      const ang = Math.atan2(DY[dir], DX[dir]);
      for (let k = 0; k < 2; k++) { const a = ang + rnd(-0.22, 0.22), sp = bs * rnd(0.85, 1.1); spawnBullet(Object.assign({}, base, { x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: def.dmg * dmgMul, r: 5, life: 0.34 + (S.bounce ? 0.08 : 0), bounces: 0, pierceTank: true, flame: true, color: '#ff9a3a', eat: 0 })); }
      for (let k = 0; k < 2; k++) addPart({ type: 'flame', x: mx + rnd(-4, 4), y: my + rnd(-4, 4), vx: DX[dir] * rnd(200, 330) + rnd(-50, 50), vy: DY[dir] * rnd(200, 330) + rnd(-50, 50), life: rnd(0.2, 0.35), size: rnd(6, 11) });
      if (Math.random() < 0.25) SFX.play('flame'); break;
    }
    case 'tesla': fireTesla(owner, S, base.team, def.dmg * dmgMul); break;
  }
}
function fireTesla(owner, S, team, dmg) {
  const dir = owner.dir; const range = T * 4.2 * (S.evoStorm ? 1.3 : 1); let best = null, bd = 1e9;
  for (const t of G.tanks) {
    if (t.dead || !t.hittable || t.spawnT > 0 || t.kind === 'prop' || t.kind === 'base' || t.kind === 'truck' || (team === 'p' ? t.team !== 'e' : t.team !== 'p')) continue;
    const vx = t.x - owner.x, vy = t.y - owner.y; const along = vx * DX[dir] + vy * DY[dir]; const d = Math.hypot(vx, vy);
    if (d < range && along > -10 && along > d * 0.45) { const sc = d - along * 0.3; if (sc < bd) { bd = sc; best = t; } }
  }
  const sx = owner.x + DX[dir] * 20, sy = owner.y + DY[dir] * 20;
  if (!best) { const ex = sx + DX[dir] * T * 1.6 + rnd(-14, 14), ey = sy + DY[dir] * T * 1.6 + rnd(-14, 14); G.arcs.push({ x1: sx, y1: sy, x2: ex, y2: ey, life: 0.15, max: 0.15 }); SFX.play('zap'); return; }
  G.arcs.push({ x1: sx, y1: sy, x2: best.x, y2: best.y, life: 0.25, max: 0.25 });
  addPart({ type: 'glow', x: best.x, y: best.y, life: 0.2, size: 26, color: '170,140,255' });
  applyHit(best, dmg, { team, x: best.x, y: best.y, S, noChain: team !== 'p', chain: true });
  if (team === 'p') { const hs = new Set([best]); let cur = best; for (let k = 0; k < 2 + (S.evoStorm ? 3 : 0); k++) { let nb = null, nd = (T * 2.6) ** 2; for (const t of G.tanks) if (!t.dead && t.hittable && t.team === 'e' && !hs.has(t) && t.spawnT <= 0) { const d = dist2(cur.x, cur.y, t.x, t.y); if (d < nd) { nd = d; nb = t; } } if (!nb) break; hs.add(nb); G.arcs.push({ x1: cur.x, y1: cur.y, x2: nb.x, y2: nb.y, life: 0.22, max: 0.22 }); hurt(nb, dmg * 0.6, { team: 'p', chain: true }); cur = nb; } }
  SFX.play('zap');
}
function beamCast(x, y, dir, team, maxSeg, wide, pierce, S) {
  // 返回折线段与命中
  const segs = []; const hits = []; let px = x, py = y, d = dir; let segStart = [x, y];
  for (let seg = 0; seg <= maxSeg; seg++) {
    let endCell = -1;
    for (let s = 0; s < 220; s++) {
      px += DX[d] * 5; py += DY[d] * 5;
      if (px < 0 || py < 0 || px >= W || py >= W) { endCell = -2; break; }
      const i = cellIdx(px, py); const ty = G.cells[i];
      if (ty === BR || ty === ST) { if (pierce) { if (ty === BR) hits.push({ cell: i }); } else { endCell = i; break; } }
      for (const t of G.tanks) {
        if (t.dead || !t.hittable || t.team === team || t.spawnT > 0 || t.kind === 'base' && team === 'p') continue;
        const h = t.w / 2 + wide; if (Math.abs(px - t.x) < h && Math.abs(py - t.y) < h && !hits.some(o => o.t === t)) { hits.push({ t, x: px, y: py, dir: d }); if (!pierce) { endCell = -3; break; } }
      }
      if (endCell === -3) break;
    }
    segs.push([segStart[0], segStart[1], px, py]);
    if (endCell >= 0) hits.push({ cell: endCell, x: px, y: py });
    if (endCell === -3 || seg === maxSeg || endCell === -1) break;
    // 反弹
    px -= DX[d] * 5; py -= DY[d] * 5;
    d = pickBounceDir(px, py, d, S, team); segStart = [px, py];
  }
  return { segs, hits };
}
function fireLaser(owner, S, team, dmg, isStatic) {
  const maxSeg = S.laserBounce ? Math.min(4, S.bounce) : 0;
  const sx = owner.x + DX[owner.dir] * owner.w * 0.55, sy = owner.y + DY[owner.dir] * owner.w * 0.55;
  const r = beamCast(sx, sy, owner.dir, team, maxSeg, 2, false, S);
  for (const h of r.hits) {
    if (h.t) applyHit(h.t, dmg * (1 + (S.bounceDmg || 0) * 0), { team, x: h.x, y: h.y, S, laser: true, dir: h.dir, static: isStatic });
    else if (h.cell >= 0) damageCell(h.cell, 2.5, team);
  }
  // 抵消沿线子弹
  for (const sg of r.segs) for (const b of G.bullets) if (b.team !== team && !b.dead && distToSeg(b.x, b.y, sg) < 8) cancelBullet(null, b, team);
  G.beams.push({ segs: r.segs, life: 0.1, max: 0.1, w: 5, color: team === 'p' ? '120,230,255' : '255,90,120' });
  const last = r.segs[r.segs.length - 1]; addPart({ type: 'spark', x: last[2], y: last[3], vx: rnd(-90, 90), vy: rnd(-90, 90), life: 0.18, color: '#bff4ff' });
  SFX.play('laser');
}
function fireRail(owner, S, team, dmg) {
  const sx = owner.x + DX[owner.dir] * owner.w * 0.55, sy = owner.y + DY[owner.dir] * owner.w * 0.55;
  const r = beamCast(sx, sy, owner.dir, team, 0, 9, true, S);
  for (const h of r.hits) { if (h.t) applyHit(h.t, dmg, { team, x: h.x, y: h.y, S, rail: true, dir: owner.dir }); else if (h.cell >= 0) destroyCell(h.cell, team, true); }
  // 拓宽：沿线两侧砖块
  const sg = r.segs[0];
  for (const b of G.bullets) if (b.team !== team && distToSeg(b.x, b.y, sg) < 14) cancelBullet(null, b, team);
  G.beams.push({ segs: r.segs, life: 0.35, max: 0.35, w: 14, color: team === 'p' ? '190,240,255' : '255,120,200', rail: true });
  for (let k = 0; k < 20; k++) { const f = Math.random(); addPart({ type: 'spark', x: lerp(sg[0], sg[2], f), y: lerp(sg[1], sg[3], f), vx: rnd(-120, 120), vy: rnd(-120, 120), life: 0.35, color: '#bdf' }); }
  shake(5); SFX.play('rail');
}
function distToSeg(x, y, s) { const [x1, y1, x2, y2] = s; const dx = x2 - x1, dy = y2 - y1; const l = dx * dx + dy * dy || 1; let t = ((x - x1) * dx + (y - y1) * dy) / l; t = clamp(t, 0, 1); return dist(x, y, x1 + t * dx, y1 + t * dy); }
function nearestFoe(x, y, team, maxD) {
  let best = null, bd = (maxD || 1e9) ** 2;
  for (const t of G.tanks) if (!t.dead && t.hittable && t.team !== team && t.team !== 'n' && t.spawnT <= 0 && t.kind !== 'base' && t.kind !== 'truck' && t.kind !== 'decoy') { const d = dist2(x, y, t.x, t.y); if (d < bd) { bd = d; best = t; } }
  return best;
}
function cellFree(px, py) { const i = cellIdx(px, py); return i >= 0 && G.cells[i] !== BR && G.cells[i] !== ST; }
function pickBounceDir(x, y, d, S, team) {
  const opts = [(d + 1) % 4, (d + 3) % 4, (d + 2) % 4].filter(nd => cellFree(x + DX[nd] * 14, y + DY[nd] * 14));
  if (!opts.length) return (d + 2) % 4;
  if (S && S.smartBounce) { const f = nearestFoe(x, y, team); if (f) { let best = opts[0], bs = -1e9; for (const nd of opts) { const v = (f.x - x) * DX[nd] + (f.y - y) * DY[nd] - Math.abs((f.x - x) * DY[nd] - (f.y - y) * DX[nd]) * 0.6; if (v > bs) { bs = v; best = nd; } } return best; } }
  const perp = opts.filter(nd => nd !== (d + 2) % 4); return perp.length ? perp[Math.floor(Math.random() * perp.length)] : opts[0];
}
function bounceBullet(b, hitX) {
  const S = b.S || {}; b.bounced++; b.bounces--;
  const ax = Math.abs(b.vx) > 1, ay = Math.abs(b.vy) > 1; const sp = Math.hypot(b.vx, b.vy) * (1 + (S.bounceSpeed || 0));
  if (ax && ay) { if (hitX) b.vx = -b.vx; else b.vy = -b.vy; const k = Math.min(sp, 900) / Math.hypot(b.vx, b.vy); b.vx *= k; b.vy *= k; }
  else { const d = Math.abs(b.vx) > Math.abs(b.vy) ? (b.vx > 0 ? 1 : 3) : (b.vy > 0 ? 2 : 0); const nd = pickBounceDir(b.x, b.y, d, S, b.team); const s2 = Math.min(sp, 900); b.vx = DX[nd] * s2; b.vy = DY[nd] * s2; }
  if (!b.dmg0) b.dmg0 = b.dmg; b.dmg = Math.min(b.dmg * (1 + (S.bounceDmg || 0)), b.dmg0 * BAL.battle.bounceDmgCap);
  if (b.team === 'p') { if (S.bounceCd && G.p) G.p.subCd = Math.max(0, G.p.subCd - S.bounceCd); if (S.bounceGold && Math.random() < S.bounceGold && (G.bounceGold = (G.bounceGold || 0) + 1) <= BAL.econ.bounceGoldCap) { Run.r.gold++; G.goldGained++; popText(b.x, b.y - 8, '+1金', '#ffd34d'); } }
  if (S.bounceSplit && b.bounced === 1 && !b.isSplit) { const c = spawnBullet(Object.assign({}, b, { trail: [], vx: -b.vx, vy: -b.vy, isSplit: true, hit: null })); if (Math.abs(b.vx) < 1 || Math.abs(b.vy) < 1) { c.vx = -b.vx; c.vy = -b.vy; } }
  if (S.infiniteBounce && G.t - (b.born || 0) < BAL.battle.infBounceTime) b.life = Math.max(b.life, 2.5);
  if (b.team === 'p' && S.drill) b.pierceBrick = (b.pierceBrick || 0) + 1;
  if (b.team === 'p' && S.prismArc) { const f = nearestFoe(b.x, b.y, 'p', T * 2.6); if (f) { G.arcs.push({ x1: b.x, y1: b.y, x2: f.x, y2: f.y, life: 0.2, max: 0.2 }); hurt(f, b.dmg * 0.4, { team: 'p', chain: true }); } }
  addPart({ type: 'spark', x: b.x, y: b.y, vx: rnd(-100, 100), vy: rnd(-100, 100), life: 0.2, color: '#9ff' });
  addPart({ type: 'ring', x: b.x, y: b.y, life: 0.2, size: 10, color: '150,240,255' });
}
function cancelBullet(a, b, team) {
  // a 可能为 null（激光/EMP/护盾）；team 为抵消方
  b.dead = true; G.cancels++; if (team === 'p') Save.data.stats.cancels = (Save.data.stats.cancels || 0) + 1;
  addPart({ type: 'ring', x: b.x, y: b.y, life: 0.25, size: 14, color: '255,255,255' });
  for (let k = 0; k < 6; k++) addPart({ type: 'spark', x: b.x, y: b.y, vx: rnd(-160, 160), vy: rnd(-160, 160), life: 0.2, color: '#fff' });
  SFX.play('cancel');
  if (team === 'p') {
    const S = G.S;
    if (S.cancelHeal) healPlayer(S.cancelHeal);
    if (S.cancelCd) { G.p.subCd = Math.max(0, G.p.subCd - S.cancelCd); }
    if (S.cancelBoom) explode(b.x, b.y, 26, S.cancelBoom, 'p', { noTerrain: true });
    if (S.cancelStack) G.cancelStack = Math.min(20, G.cancelStack + 1);
    if (S.cancelArmor) G.armor = Math.min(30, G.armor + S.cancelArmor);
    if (S.cancelShield && G.cancels % 10 === 0) { G.p.shieldT = Math.max(G.p.shieldT, 1.5); popText(G.p.x, G.p.y - 30, '护盾充能', '#7fd0ff'); }
    if (S.overload) { let n = 0; for (const t of G.tanks) { if (n >= 2) break; if (t.team === 'e' && !t.dead && t.hittable && t.spawnT <= 0 && dist2(t.x, t.y, b.x, b.y) < (T * 3) ** 2) { n++; G.arcs.push({ x1: b.x, y1: b.y, x2: t.x, y2: t.y, life: 0.2, max: 0.2 }); hurt(t, 7 * (1 + S.dmg), { team: 'p', chain: true }); } } }
    if (S.napalm) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) igniteCell(cellIdx(b.x + dx * C, b.y + dy * C), 2.5, 1);
    if (S.aegisReflect && !S.cancelConvert && Math.random() < S.aegisReflect) { const sp = Math.hypot(b.vx, b.vy) || 300; spawnBullet({ x: b.x, y: b.y, vx: -b.vx / sp * 420, vy: -b.vy / sp * 420, team: 'p', dmg: 10 * (1 + S.dmg), color: '#9fe8ff', S, life: 1.5 }); }
    if (S.cancelConvert) { const sp = Math.hypot(b.vx, b.vy) || 300; spawnBullet({ x: b.x, y: b.y, vx: -b.vx / sp * 420, vy: -b.vy / sp * 420, team: 'p', dmg: 10 * (1 + S.dmg), color: '#ff9ad0', S, life: 1.5 }); }
  }
}
function shieldIntercept() {
  const p = G.p;
  for (const b of G.bullets) {
    if (b.team !== 'e' || b.dead) continue;
    if (p.shieldT > 0 && dist2(b.x, b.y, p.x, p.y) < 34 * 34) { cancelBullet(null, b, 'p'); continue; }
    if (G.S.wingBlock) for (const w of G.wings) if (dist2(b.x, b.y, w.x, w.y) < 16 * 16) { cancelBullet(null, b, 'p'); break; }
  }
}
function healPlayer(n, quiet) { const p = G.p; if (p.hp >= p.maxHp || p.dead) return; p.hp = Math.min(p.maxHp, p.hp + n); if (!quiet || Math.random() < 0.3) popText(p.x, p.y - 26, '+' + (n < 1 ? n.toFixed(1) : Math.round(n)), '#6dff9b'); }

function destroyProp(t, o) {
  t.dead = true; const S = G.S;
  if (t.ptype === 'crate') {
    Save.data.stats.crates = (Save.data.stats.crates || 0) + 1;
    for (let k = 0; k < 8; k++) addPart({ type: 'debris', x: t.x + rnd(-8, 8), y: t.y + rnd(-8, 8), vx: rnd(-150, 150), vy: rnd(-150, 150), life: rnd(0.4, 0.8), size: rnd(3, 6), color: k % 2 ? '#a0703a' : '#6b4a26', rot: rnd(0, 6), vr: rnd(-10, 10) });
    SFX.play('brick');
    const n = S.crateLoot ? 2 : 1;
    for (let k = 0; k < n; k++) { const heal = Math.random() < 0.4; G.pickups.push({ x: t.x + (k ? 14 : 0), y: t.y, kind: heal ? 'repair' : 'gold', v: heal ? 10 : Math.round(rnd(8, 15)), t: 0, life: 14 }); }
  } else {
    Save.data.stats.barrels = (Save.data.stats.barrels || 0) + 1;
    setTimeout(() => { if (G && !G.over) explode(t.x, t.y, 64 * (S.barrelSafe ? 1.4 : 1), 28, S.barrelSafe ? 'p' : 'x', { ff: !S.barrelSafe, fire: 3 }); }, 60);
  }
}
function updateBullets(dt) {
  for (const b of G.bullets) {
    if (b.dead) continue;
    b.life -= dt; if (b.life <= 0) { b.dead = true; continue; }
    b.trail.push(b.x, b.y); if (b.trail.length > 14) b.trail.splice(0, 2);
    const sp = Math.hypot(b.vx, b.vy); const sub = Math.max(1, Math.ceil(sp * dt / 4));
    for (let s = 0; s < sub && !b.dead; s++) {
      const ox = b.x, oy = b.y; b.x += b.vx * dt / sub; b.y += b.vy * dt / sub; b.travel += sp * dt / sub;
      const S = b.S || {};
      if (b.x < 0 || b.y < 0 || b.x >= W || b.y >= W) {
        if (b.bounces > 0 && b.team === 'p') { b.x = clamp(ox, 1, W - 1); b.y = clamp(oy, 1, W - 1); bounceBullet(b, b.x <= 1 || b.x >= W - 1); continue; }
        b.dead = true; addPart({ type: 'spark', x: ox, y: oy, vx: rnd(-60, 60), vy: rnd(-60, 60), life: 0.15, color: '#aaa' }); break;
      }
      const i = cellIdx(b.x, b.y); const ty = G.cells[i];
      if (ty === BR || ty === ST) {
        if (ty === ST && b.pierceSteel) continue;
        if (ty === BR) {
          // 打碎命中格与相邻一格（经典双格宽）
          destroyCell(i, b.team);
          const horiz = Math.abs(b.vx) > Math.abs(b.vy); const cx = i % NC, cy = (i / NC) | 0;
          const off = horiz ? ((b.y % C) < C / 2 ? -1 : 1) : ((b.x % C) < C / 2 ? -1 : 1);
          const j = horiz ? (cy + off >= 0 && cy + off < NC ? (cy + off) * NC + cx : -1) : (cx + off >= 0 && cx + off < NC ? cy * NC + cx + off : -1);
          if (j >= 0 && G.cells[j] === BR && !b.shard) destroyCell(j, b.team, true);
          if (b.pierceBrick > 0) { b.pierceBrick--; continue; }
        } else {
          SFX.play('steel'); for (let k = 0; k < 4; k++) addPart({ type: 'spark', x: ox, y: oy, vx: rnd(-150, 150), vy: rnd(-150, 150), life: 0.18, color: '#dde' });
          if (S.steelSplash && b.team === 'p') explode(ox, oy, 24, S.steelSplash, 'p', { noTerrain: true });
        }
        if (b.bounces > 0) { const hitX = !cellFree(b.x, oy) ; b.x = ox; b.y = oy; bounceBullet(b, hitX); continue; }
        b.dead = true; break;
      }
      if (b.flame && Math.random() < 0.25) igniteCell(i, 2.2, b.team === 'p' ? 1 : 2);
      if (b.team === 'p') {
        if (ty === WA && S.waterShock) electrify(i);
        if (ty === GR && S.wildfire) igniteCell(i, 3, 1);
        if (S.fireTrail && b.travel > 30) { b.travel = 0; igniteCell(i, 1.6, 1); }
      }
      // 命中坦克
      for (const t of G.tanks) {
        if (t.dead || !t.hittable || t.team === b.team || t.spawnT > 0 || t === b.owner || (b.hit && b.hit.has(t))) continue;
        if ((t.kind === 'base' || t.kind === 'decoy') && b.team === 'p') continue;
        if (b.flame && t.kind === 'prop' && t.ptype === 'crate' && Math.random() < 0.7) continue;
        const h = t.w / 2 + b.r * 0.6;
        if (Math.abs(b.x - t.x) < h && Math.abs(b.y - t.y) < h) {
          // 盾卫正面
          if (t.front) {
            const fx = DX[t.dir], fy = DY[t.dir]; const vl = Math.hypot(b.vx, b.vy) || 1;
            if ((b.vx * fx + b.vy * fy) / vl < -0.5) {
              addPart({ type: 'ring', x: b.x, y: b.y, life: 0.25, size: 16, color: '200,160,255' }); SFX.play('steel'); popText(b.x, b.y - 10, '格挡', '#c9b3ff');
              if (b.bounces > 0) { b.x = ox; b.y = oy; bounceBullet(b, Math.abs(b.vx) > Math.abs(b.vy)); } else b.dead = true;
              break;
            }
          }
          applyHit(t, b.dmg, { team: b.team, x: b.x, y: b.y, S, bullet: b, static: b.static, dir: Math.abs(b.vx) > Math.abs(b.vy) ? (b.vx > 0 ? 1 : 3) : (b.vy > 0 ? 2 : 0) });
          if (b.pierceTank) { (b.hit = b.hit || new Set()).add(t); continue; }
          b.dead = true; break;
        }
      }
    }
  }
  // 子弹对撞
  const bl = G.bullets;
  for (let i = 0; i < bl.length; i++) {
    const a = bl[i]; if (a.dead) continue;
    for (let j = i + 1; j < bl.length; j++) {
      const b = bl[j]; if (b.dead || a.team === b.team) continue;
      const rr = a.r + b.r + 3; if (Math.abs(a.x - b.x) > rr || Math.abs(a.y - b.y) > rr) continue;
      if (dist2(a.x, a.y, b.x, b.y) > rr * rr) continue;
      const pa = a.team === 'p' ? a : b, eb = a.team === 'p' ? b : a;
      if (pa.eat > 0 || (pa.S && pa.S.eatAll && pa.eat !== undefined && pa.r > 5)) {
        cancelBullet(pa, eb, 'p'); if (pa.S && pa.S.eatAll) { pa.dmg *= 1.15; pa.r = Math.min(12, pa.r + 0.5); } else pa.eat--;
        if (a.dead) break; continue;
      }
      pa.dead = true; cancelBullet(pa, eb, 'p'); break;
    }
  }
  G.bullets = G.bullets.filter(b => !b.dead);
  shieldIntercept();
}
function applyHit(t, dmg, o) {
  const S = o.S || {};
  if (o.team === 'p' && t.team === 'e') {
    if (S.burnBonus && t.burnT > 0) dmg *= 1 + S.burnBonus;
    if (S.stunBonus && t.stun > 0) dmg *= 1 + S.stunBonus;
    if (S.crit && Math.random() < S.crit) { dmg *= 2; o.crit = true; }
    hurt(t, dmg, o);
    if (o.bullet && o.bullet.flame) { t.burnT = Math.max(t.burnT, 2); t.burnDps = Math.max(t.burnDps, 5 + (S.burn || 0) * (1 + (S.burnMult || 0))); }
    if (t.dead && !t.hittable) return;
    if (S.burn) { t.burnT = S.burnLong ? 6 : 3; t.burnDps = S.burn * (1 + (S.burnMult || 0)); }
    const chainN = (S.chain || 0) + (o.static ? 4 : 0);
    if (chainN > 0 && !o.noChain && (!o.laser || Math.random() < 0.25)) chainLightning(t, dmg * (o.static ? 1 : 0.5 + (S.chainDmg || 0)), chainN, T * 3 * (1 + (S.chainRange || 0)), S);
  } else hurt(t, dmg, o);
}
function chainLightning(from, dmg, n, range, S) {
  const hitSet = new Set([from]); let cur = from;
  for (let k = 0; k < n; k++) {
    let best = null, bd = range * range;
    for (const t of G.tanks) if (!t.dead && t.hittable && t.team === 'e' && !hitSet.has(t) && t.spawnT <= 0) { const d = dist2(cur.x, cur.y, t.x, t.y); if (d < bd) { bd = d; best = t; } }
    if (!best) break;
    hitSet.add(best); G.arcs.push({ x1: cur.x, y1: cur.y, x2: best.x, y2: best.y, life: 0.22, max: 0.22 });
    hurt(best, dmg, { team: 'p', chain: true }); if (S.chainStun) best.stun = Math.max(best.stun, 0.5);
    if (S.plasmaBurst && best.burnT > 0 && !best._pb) { best._pb = true; const bb = best; explode(bb.x, bb.y, 34, 8 * (1 + (S.dmg || 0)), 'p', { noTerrain: true }); setTimeout(() => { bb._pb = false; }, 400); }
    cur = best;
  }
  if (hitSet.size > 1) SFX.play('zap');
}
function hurt(t, dmg, o) {
  if (t.dead || dmg <= 0) return;
  o = o || {};
  if (t.kind === 'player') return hurtPlayer(dmg, o);
  if (t.kind === 'prop') { t.hp -= dmg; t.flash = 0.12; if (t.hp <= 0) destroyProp(t, o); return; }
  if (t.kind === 'decoy') { t.hp -= dmg; t.flash = 0.12; if (t.hp <= 0) { t.dead = true; explode(t.x, t.y, 30, 0, 'p', { noTerrain: true }); } return; }
  if (t.kind === 'base') { t.hp -= 1; t.flash = 0.2; shake(6); popText(t.x, t.y - 20, '基地受损！', '#ff5050', true); SFX.play('hit'); if (t.hp <= 0) { t.dead = true; explode(t.x, t.y, 60, 0, 'e'); endBattle(false, 'base'); } return; }
  if (t.invuln) { popText(t.x, t.y - 20, '无敌', '#aaa'); return; }
  if (t.armor) dmg *= 1 - t.armor;
  if (t.eShield > 0) { const a = Math.min(t.eShield, dmg); t.eShield -= a; dmg -= a; t.shieldHitT = 0.2; if (dmg <= 0) { t.lastHit = G.t; return; } }
  t.hp -= dmg; t.flash = 0.12; t.lastHit = G.t;
  if (t.kind === 'truck') { popText(t.x, t.y - 20, '补给车受损', '#ffb050'); if (t.hp <= 0) { t.dead = true; explode(t.x, t.y, 50, 0, 'e'); endBattle(false, 'truck'); } return; }
  if (t.kind === 'turret' && t.hp <= 0) { t.dead = true; explode(t.x, t.y, 30, 0, 'e', { noTerrain: true }); return; }
  if (!o.dot && (!o.laser || Math.random() < 0.3)) popText(t.x + rnd(-6, 6), t.y - 18, Math.round(dmg) + (o.crit ? '!' : ''), o.crit ? '#ff7a2f' : o.chain ? '#d0b4ff' : o.rail ? '#bdf' : '#ffe9a8', o.crit);
  if (t.onHurt) t.onHurt(dmg, o);
  if (t.affixes.includes('reflect') && o.team === 'p' && !o.dot && Math.random() < 0.22 && !t.dead && G.p) { aimBullet(t.x, t.y, G.p.x, G.p.y, 300, 9, '#ffd04a', 4); }
  if (t.hp <= 0 && !t.dead) killEnemy(t, o);
}
function hurtPlayer(dmg, o) {
  const p = G.p; const S = G.S;
  if (p.invT > 0 || p.dashT > 0 || p.dodgeT > 0 || G.over) return;
  if (p.shieldT > 0) { addPart({ type: 'ring', x: p.x, y: p.y, life: 0.3, size: 36, color: '120,200,255' }); return; }
  if (S.deflect && Math.random() < S.deflect) { popText(p.x, p.y - 24, '偏转', '#ff9ad0'); addPart({ type: 'ring', x: p.x, y: p.y, life: 0.25, size: 28, color: '255,150,210' }); return; }
  dmg *= Run.rankMods().dmgTaken;
  if (G.armor > 0) { const a = Math.min(G.armor, dmg); G.armor -= a; dmg -= a; }
  p.hp -= dmg; p.flash = 0.15; p.invT = BAL.battle.contactInvuln; G.flashScreen = 0.25; shake(7); SFX.play('hit'); G.dmgTaken += dmg;
  if (o.bullet && o.bullet.frost) { p.slowT = 1.5; popText(p.x, p.y - 36, '减速', '#9ee8ff'); }
  popText(p.x, p.y - 24, '-' + Math.round(dmg), '#ff5a5a');
  if (S.shockNova && (!p.novaT || G.t - p.novaT > 2.5)) { p.novaT = G.t; addPart({ type: 'ring', x: p.x, y: p.y, life: 0.4, size: 90, color: '190,150,255' }); for (const t of G.tanks) if (t.team === 'e' && !t.dead && t.hittable && dist2(t.x, t.y, p.x, p.y) < 90 * 90) { G.arcs.push({ x1: p.x, y1: p.y, x2: t.x, y2: t.y, life: 0.2, max: 0.2 }); hurt(t, 14, { team: 'p', chain: true }); } }
  if (p.hp <= 0) { p.hp = 0; p.dead = true; explode(p.x, p.y, 60, 0, 'e'); endBattle(false, 'dead'); }
}
function killEnemy(t, o) {
  t.dead = true; t.hp = 0;
  if (t.onDeath) { t.onDeath(o); }
  if (t.kind === 'enemy') {
    G.kills++; Save.data.totalKills++; if (t.elite) Save.data.stats.elites = (Save.data.stats.elites || 0) + 1;
    if (G.S.killHeal) healPlayer(G.S.killHeal);
    const c = Save.data.codex.enemies; c[t.type] = c[t.type] || { seen: 1, kills: 0 }; c[t.type].kills++;
    const gold = t.gold0 ? 1 : Math.round((t.def.gold + (t.elite ? BAL.battle.eliteGold : 0)) * Run.goldMul() * BAL.econ.killGold); Run.r.gold += gold; G.goldGained += gold;
    popText(t.x, t.y - 30, '+' + gold + '金', '#ffd34d'); SFX.play('coin');
    explode(t.x, t.y, t.def.ai === 'bomber' ? 56 : 36, t.def.ai === 'bomber' ? 26 : 0, t.def.ai === 'bomber' ? 'x' : 'e', { noTerrain: t.def.ai !== 'bomber', ff: true });
    const S = G.S;
    if (S.emberDeath && t.burnT > 0) explode(t.x, t.y, 50, 0, 'p', { fire: 4, noBreak: true });
    if (S.killChain) chainLightning(t, 12 * (1 + S.dmg), 3, T * 4, S);
    if (t.affixes.includes('split') && !t.isSplit) for (let k = 0; k < 2; k++) { const s = spawnEnemy('fast', t.x + (k ? 12 : -12), t.y, false); s.spawnT = 0; s.isSplit = true; s.solid = false; setTimeout(() => s && (s.solid = true), 600); }
    if (t.affixes.includes('flame')) { for (let cy = -2; cy <= 2; cy++) for (let cx = -2; cx <= 2; cx++) if (Math.abs(cx) + Math.abs(cy) <= 3) igniteCell(cellIdx(t.x + cx * C, t.y + cy * C), 5, 2); }
    G.tanks = G.tanks.filter(x => x !== t);
  }
}

// ---------- 敌人 ----------
function spawnEnemy(type, x, y, elite) {
  const def = ENEMIES[type]; const rng = G.rng;
  const hp = def.hp * G.enemyHpMul * (elite ? BAL.battle.eliteHp : 1);
  const e = mkTank({ x, y, dir: 2, team: 'e', kind: 'enemy', type, def, sprite: def.sprite, w: def.scale ? 38 * def.scale : 38, hp, maxHp: hp, speed: def.speed, spawnT: 0.9, cd: rnd(0.8, 1.8), turnT: rnd(0.5, 1.5), elite, armor: def.front ? 0 : def.armor || 0, front: !!def.front, aiT: 0 });
  if (elite) {
    const n = 1 + (G.zone >= 2 ? 1 : 0) + Run.rankMods().eliteAffix; const keys = Object.keys(AFFIXES);
    while (e.affixes.length < n) { const k = rng.pick(keys); if (!e.affixes.includes(k)) e.affixes.push(k); }
    if (e.affixes.includes('tough')) { e.hp *= 2; e.maxHp *= 2; }
    if (e.affixes.includes('shield')) { e.eShieldMax = e.eShield = e.maxHp * 0.6; }
    if (e.affixes.includes('berserk')) { e.speed *= 1.5; }
    e.w = 42;
  }
  const c = Save.data.codex.enemies; c[type] = c[type] || { seen: 0, kills: 0 }; c[type].seen++;
  G.tanks.push(e); return e;
}
function enemyTarget(e) {
  const p = G.p;
  if (e.tgt === 'base' && G.base && !G.base.dead) return G.base;
  if (e.tgt === 'truck' && G.truck && !G.truck.dead) return G.truck;
  const dc = G.tanks.find(t => t.kind === 'decoy' && !t.dead); if (dc && dist2(dc.x, dc.y, e.x, e.y) < (T * 9) ** 2) return dc;
  if (p.hidden || p.dead) return null;
  return p;
}
function aligned(e, t, tol) { if (Math.abs(e.x - t.x) < tol) return t.y < e.y ? 0 : 2; if (Math.abs(e.y - t.y) < tol) return t.x > e.x ? 1 : 3; return -1; }
function enemyFire(e, opts) {
  const def = e.def; const d = e.dir; const mx = e.x + DX[d] * 24, my = e.y + DY[d] * 24; const bs = def.bs * G.enemyBs;
  const frost = e.affixes.includes('frost');
  spawnBullet({ x: mx, y: my, vx: DX[d] * bs, vy: DY[d] * bs, team: 'e', owner: e, dmg: def.dmg * G.edm, r: opts && opts.big ? 5 : 4, color: frost ? '#9ee8ff' : (opts && opts.color || '#ff5a4a'), life: 2.5, frost });
  addPart({ type: 'muzzle', x: mx, y: my, life: 0.06, size: 10, dir: d, enemy: true });
  e.lastFire = G.t; SFX.play('eshoot');
}
function updateEnemy(e, dt) {
  if (e.spawnT > 0) { const h = e.w / 2; const occ = G.tanks.some(o => o !== e && o.solid && !o.dead && !(o.spawnT > 0) && rectHit(e.x - h, e.y - h, e.w, e.w, o.x - o.w / 2, o.y - o.w / 2, o.w, o.w)); if (!occ || e.spawnT > 0.1) e.spawnT -= dt; return; }
  if (e.burnT > 0) { e.burnT -= dt; hurt(e, e.burnDps * dt, { team: 'p', dot: true, silent: true });
    if (G.S.burnSpread && Math.random() < dt * 1.5) for (const o of G.tanks) if (o !== e && o.kind === 'enemy' && !o.dead && o.burnT <= 0 && dist2(o.x, o.y, e.x, e.y) < (T * 1.5) ** 2) { o.burnT = 2.5; o.burnDps = e.burnDps; break; } if (Math.random() < dt * 10) addPart({ type: 'flame', x: e.x + rnd(-12, 12), y: e.y + rnd(-12, 12), vx: 0, vy: -40, life: 0.4, size: rnd(5, 9) }); if (e.dead) return; }
  if (e.eShieldMax && G.t - e.lastHit > 3) e.eShield = Math.min(e.eShieldMax, e.eShield + 10 * dt);
  if (e.stun > 0) { e.stun -= dt; if (Math.random() < dt * 8) addPart({ type: 'spark', x: e.x + rnd(-14, 14), y: e.y + rnd(-14, 14), vx: rnd(-40, 40), vy: rnd(-40, 40), life: 0.2, color: '#c9b3ff' }); return; }
  const def = e.def; const rate = G.enemyRate * (e.affixes.includes('berserk') ? 1.5 : 1);
  const tgt = enemyTarget(e);
  e.cd -= dt * rate;
  if (e.affixes.length) {
    if (e.affixes.includes('regen') && G.t - e.lastHit > 2 && e.hp < e.maxHp) { e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.04 * dt); if (Math.random() < dt * 3) addPart({ type: 'spark', x: e.x + rnd(-10, 10), y: e.y + rnd(-10, 10), vx: 0, vy: -40, life: 0.4, color: '#6dff9b' }); }
    if (e.affixes.includes('blink')) { e.blinkT = (e.blinkT == null ? rnd(2, 4) : e.blinkT) - dt; if (e.blinkT <= 0) { e.blinkT = rnd(3.5, 5); for (let k = 0; k < 8; k++) { const nx = e.x + rnd(-T * 2.5, T * 2.5), ny = e.y + rnd(-T * 2.5, T * 2.5); const h = e.w / 2; if (nx < h || ny < h || nx > W - h || ny > W - h) continue; if (blockedRect(nx - h, ny - h, e.w, e.w, e) || tankCollide({ w: e.w, x: -999, y: -999 }, nx, ny)) continue; addPart({ type: 'ring', x: e.x, y: e.y, life: 0.3, size: 30, color: '211,140,255' }); e.x = nx; e.y = ny; addPart({ type: 'ring', x: e.x, y: e.y, life: 0.3, size: 30, color: '211,140,255' }); break; } } }
  }
  if (def.ai === 'flamer') {
    if (tgt) { const d = dist(e.x, e.y, tgt.x, tgt.y); const a = aligned(e, tgt, 20);
      if (a >= 0 && d < T * 2.6) { turnTank(e, a); e.flameT = 0.8; }
      if (d < T * 5 && Math.random() < dt * 2) { const dx = tgt.x - e.x, dy = tgt.y - e.y; turnTank(e, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0)); } }
    if (e.flameT > 0) { e.flameT -= dt; const fx = e.x + DX[e.dir] * 22, fy = e.y + DY[e.dir] * 22;
      if (Math.random() < dt * 30) addPart({ type: 'flame', x: fx, y: fy, vx: DX[e.dir] * rnd(150, 240) + rnd(-40, 40), vy: DY[e.dir] * rnd(150, 240) + rnd(-40, 40), life: rnd(0.25, 0.4), size: rnd(6, 11) });
      for (let k = 1; k <= 4; k++) { const cx = e.x + DX[e.dir] * (k * 22), cy = e.y + DY[e.dir] * (k * 22); if (Math.random() < dt * 3) igniteCell(cellIdx(cx, cy), 2, 2);
        const p = G.p; if (!p.dead && Math.abs(p.x - cx) < 26 && Math.abs(p.y - cy) < 26 && Math.random() < dt * 6) hurtPlayer(def.dmg * 0.5 * G.edm, {});
        const dc = tgt && tgt.kind === 'decoy' ? tgt : null; if (dc && Math.abs(dc.x - cx) < 26 && Math.abs(dc.y - cy) < 26) hurt(dc, 20 * dt, {}); }
      if (Math.random() < dt * 3) SFX.play('flame'); return; }
    return wander(e, dt, tgt);
  }
  if (def.ai === 'mortar') {
    if (tgt && e.cd <= 0) { e.cd = def.cd * rnd(0.9, 1.2); const tx = tgt.x + rnd(-20, 20), ty = tgt.y + rnd(-20, 20);
      G.lobs.push({ x0: e.x, y0: e.y, x1: tx, y1: ty, t: 0, dur: 1.3, dmg: def.dmg * G.edm, team: 'e', r: 42, noBreak: true }); G.warns.push({ type: 'circle', x: tx, y: ty, r: 42, life: 1.3, max: 1.3 });
      addPart({ type: 'muzzle', x: e.x, y: e.y - 14, life: 0.1, size: 14, dir: 0, enemy: true }); SFX.play('shoot'); }
    if (tgt && dist(e.x, e.y, tgt.x, tgt.y) < T * 3) { e.turnT = Math.min(e.turnT, 0.1); }
    return wander(e, dt, null);
  }
  if (def.ai === 'carrier') {
    if (e.cd <= 0) { e.cd = def.cd; const kids = G.tanks.filter(t => t.parent === e && !t.dead).length;
      if (kids < 2) { const bx = e.x - DX[e.dir] * 34, by = e.y - DY[e.dir] * 34; if (bx > 20 && by > 20 && bx < W - 20 && by < W - 20 && !blockedRect(bx - 16, by - 16, 32, 32, null)) { const k = spawnEnemy(Math.random() < 0.6 ? 'fast' : 'normal', bx, by, false); k.parent = e; k.spawnT = 0.5; k.gold0 = true; G.totalEnemies++; } } }
    return wander(e, dt, tgt);
  }
  if (def.ai === 'tesla') {
    if (e.chargeT > 0) { e.chargeT -= dt; if (Math.random() < dt * 20) G.arcs.push({ x1: e.x + rnd(-16, 16), y1: e.y + rnd(-16, 16), x2: e.x, y2: e.y, life: 0.08, max: 0.08 });
      if (e.chargeT <= 0) { const t = enemyTarget(e); if (t && dist(e.x, e.y, t.x, t.y) < T * 3.6) { G.arcs.push({ x1: e.x, y1: e.y, x2: t.x, y2: t.y, life: 0.3, max: 0.3 }); if (t.kind === 'player') hurtPlayer(def.dmg * G.edm, {}); else hurt(t, def.dmg, { team: 'e' }); } else G.arcs.push({ x1: e.x, y1: e.y, x2: e.x + rnd(-60, 60), y2: e.y + rnd(-60, 60), life: 0.2, max: 0.2 }); SFX.play('zap'); }
      return; }
    if (tgt && e.cd <= 0 && dist(e.x, e.y, tgt.x, tgt.y) < T * 3.4) { e.cd = def.cd; e.chargeT = 0.6; addPart({ type: 'ring', x: e.x, y: e.y, life: 0.6, size: T * 3.5, color: '170,140,255' }); SFX.play('warn'); return; }
    return wander(e, dt, tgt);
  }
  if (def.ai === 'stealth') e.alpha = (G.t - e.lastFire < 1.0 || G.t - e.lastHit < 0.6 || (e.revealT || 0) > G.t) ? 1 : 0.1;
  // 特殊 AI
  if (def.ai === 'bomber') {
    const t = tgt || G.base || G.truck; if (!t) return wander(e, dt);
    e.aiT -= dt; if (e.aiT <= 0) { e.aiT = 0.3; const dx = t.x - e.x, dy = t.y - e.y; e.want = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); e.alt = Math.abs(dx) > Math.abs(dy) ? (dy > 0 ? 2 : 0) : (dx > 0 ? 1 : 3); }
    turnTank(e, e.want); let m = moveTank(e, e.dir, e.speed * dt);
    if (m < 0.01) { turnTank(e, e.alt); m = moveTank(e, e.dir, e.speed * dt); if (m < 0.01) { e.stuckT = (e.stuckT || 0) + dt; if (e.stuckT > 1.5) { e.hp = 0; killEnemy(e, {}); } } }
    e.moving = m > 0;
    if (dist(e.x, e.y, t.x, t.y) < 40 || (e.bumped && e.bumped.team === 'p')) { e.hp = 0; killEnemy(e, {}); }
    e.bumped = null; return;
  }
  if (def.ai === 'repair') {
    let best = null, bv = 1;
    for (const o of G.tanks) if (o !== e && o.team === 'e' && !o.dead && o.kind === 'enemy' && o.hp < o.maxHp) { const v = o.hp / o.maxHp + dist(e.x, e.y, o.x, o.y) / 2000; if (v < bv) { bv = v; best = o; } }
    if (best) {
      const d = dist(e.x, e.y, best.x, best.y);
      if (d < T * 3.2) { best.hp = Math.min(best.maxHp, best.hp + 9 * dt); e.healTgt = best; if (Math.random() < dt * 6) addPart({ type: 'spark', x: best.x + rnd(-10, 10), y: best.y + rnd(-10, 10), vx: 0, vy: -50, life: 0.4, color: '#6dff9b' }); }
      else e.healTgt = null;
      if (d > T * 2) { e.aiT -= dt; if (e.aiT <= 0) { e.aiT = 0.5; const dx = best.x - e.x, dy = best.y - e.y; turnTank(e, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0)); } if (moveTank(e, e.dir, e.speed * dt) < 0.01) e.aiT = 0; }
      return;
    }
    e.healTgt = null; return wander(e, dt);
  }
  if (def.ai === 'sniper') {
    if (e.aimT > 0) { e.aimT -= dt; if (e.aimT <= 0) { enemyFire(e, { big: true, color: '#ff2050' }); e.cd = def.cd; } return; }
    if (tgt && e.cd <= 0) { const a = aligned(e, tgt, 14); if (a >= 0 && dist(e.x, e.y, tgt.x, tgt.y) > T * 2.5) { turnTank(e, a); e.aimT = 1.0; SFX.play('warn'); return; } }
  }
  if (def.ai === 'engineer') {
    e.aiT -= dt; if (e.aiT <= 0) { e.aiT = 2.6;
      const near = G.ruins.filter(r => G.cells[r.i] === E_ && dist(...cellCenter(r.i), e.x, e.y) < T * 4 && !G.tanks.some(t => !t.dead && rectHit(t.x - t.w / 2, t.y - t.w / 2, t.w, t.w, (r.i % NC) * C, ((r.i / NC) | 0) * C, C, C)));
      if (near.length) { const r = near[0]; G.cells[r.i] = BR; G.dirty = true; G.ruins = G.ruins.filter(x => x !== r); const [cx, cy] = cellCenter(r.i); addPart({ type: 'ring', x: cx, y: cy, life: 0.3, size: 14, color: '255,190,80' }); for (let k = 0; k < 5; k++) addPart({ type: 'spark', x: cx, y: cy, vx: rnd(-60, 60), vy: rnd(-60, 60), life: 0.3, color: '#ffbe50' }); }
    }
  }
  if (def.ai === 'miner') { e.mineT = (e.mineT || 2) - dt; if (e.mineT <= 0) { e.mineT = 3.5; G.mines.push({ x: e.x, y: e.y, team: 'e', arm: 1.0, dmg: 22, r: 44 }); } }
  // 通用：对准目标开火
  if (tgt && e.cd <= 0) {
    const a = aligned(e, tgt, 14);
    if (a >= 0) { turnTank(e, a); fireBurst(e); }
    else if (Math.random() < BAL.battle.randomFire) fireBurst(e);
    else e.cd = 0.4;
  } else if (!tgt && e.cd <= 0) { if (Math.random() < 0.4) fireBurst(e); else e.cd = 0.6; }
  wander(e, dt, tgt);
}
function fireBurst(e) {
  const def = e.def; e.cd = def.cd * rnd(0.85, 1.3);
  const n = def.burst || 1; for (let k = 0; k < n; k++) setTimeout(() => { if (G && !e.dead && e.stun <= 0) enemyFire(e); }, k * 110);
}
function wander(e, dt, tgt) {
  e.turnT -= dt;
  if (e.turnT <= 0) {
    e.turnT = rnd(0.8, 2.2);
    const r = Math.random();
    if (tgt && r < 0.55) { const dx = tgt.x - e.x, dy = tgt.y - e.y; const opts = []; if (Math.abs(dx) > 10) opts.push(dx > 0 ? 1 : 3); if (Math.abs(dy) > 10) opts.push(dy > 0 ? 2 : 0); if (opts.length) turnTank(e, opts[Math.floor(Math.random() * opts.length)]); }
    else turnTank(e, Math.floor(Math.random() * 4));
  }
  const sp = e.speed * (G.cells[cellOfTank(e)] === IC ? 1.2 : 1);
  const m = moveTank(e, e.dir, sp * dt); e.moving = m > 0.01;
  if (!e.moving) {
    e.blockT = (e.blockT || 0) + dt;
    const ahead = cellIdx(e.x + DX[e.dir] * 26, e.y + DY[e.dir] * 26);
    if (ahead >= 0 && G.cells[ahead] === BR && e.cd <= 0.8 && e.def.bs > 0 && e.def.ai !== 'sniper') { fireBurst(e); }
    if (e.blockT > 0.35) { e.blockT = 0; e.turnT = 0; if (Math.random() < 0.5) turnTank(e, (e.dir + (Math.random() < 0.5 ? 1 : 3)) % 4); }
  } else e.blockT = 0;
  e.bumped = null;
}

// ---------- 玩家 ----------
function inputDir() {
  if (Input.touchDir >= 0) return Input.touchDir;
  if (Input.dirStack.length) return Input.dirStack[Input.dirStack.length - 1];
  return Input.padDir >= 0 ? Input.padDir : -1;
}
// v7：能否朝 d 方向前进（含拐角吸附窗口；不产生副作用）
function canEnter(t, d) {
  const h = t.w / 2, axisX = DX[d] === 0; const coord = axisX ? t.x : t.y; const target = Math.round(coord / C) * C; const off = target - coord;
  const nx0 = axisX ? t.x : t.x, ny0 = axisX ? t.y : t.y;
  if (blockedRect(nx0 + DX[d] * 7 - h, ny0 + DY[d] * 7 - h, t.w, t.w, t) === 0) return true;
  return assistTarget(t, d, 16, 7) != null;
}
// v7：方向决策——被挡住时沿另一个按住的垂直方向滑行；刚按下的转向在 0.25s 内缓冲
function resolveMoveDir(p, d, dt) {
  if (d < 0) { p.turnBufT = 0; return d; }
  if (d !== p.wantDir) { p.wantDir = d; p.turnBufT = 0.25; } else p.turnBufT = Math.max(0, (p.turnBufT || 0) - dt);
  if (canEnter(p, d)) return d;
  const st = Input.dirStack;
  for (let i = st.length - 2; i >= 0; i--) { const o = st[i]; if ((o & 1) !== (d & 1) && canEnter(p, o)) return o; }
  if (p.turnBufT > 0 && p.moving && p.lastMoveDir != null && (p.lastMoveDir & 1) !== (d & 1) && canEnter(p, p.lastMoveDir)) return p.lastMoveDir;
  return d;
}
function dodgeSpec() {
  const D = BAL.dodge || { cd: 1.2, dur: 0.14, speed: 680, inv: 0.16 };
  return (Run.r && Run.r.chassis === 'light' && D.light) ? Object.assign({}, D, D.light) : D;
}
function startDodge() {
  const p = G.p; if (p.dead || p.dodgeCd > 0 || p.dashT > 0 || p.dodgeT > 0) return false;
  const wd = inputDir(); if (wd >= 0 && wd !== p.dir) turnTank(p, wd);
  const D = dodgeSpec(); const cdr = 1 - ((G.S && G.S.cdr) || 0);
  p.dodgeT = D.dur; p.dodgeSp = D.speed; p.dodgeCd = D.cd * cdr; p.invT = Math.max(p.invT, D.inv);
  SFX.play('dash'); return true;
}
function updatePlayer(dt) {
  const p = G.p, S = G.S; if (p.dead) return;
  p.slowT = Math.max(0, (p.slowT || 0) - dt);
  const sh0 = p.shieldT; p.invT -= dt; p.shieldT -= dt; if (sh0 > 0 && p.shieldT <= 0 && Run.r.sub === 'shield' && weaponLvOf('sub') >= 3) explode(p.x, p.y, 56, 18 * (1 + (G.S.dmg || 0)), 'p', { noTerrain: true }); p.stealthT -= dt; p.subCd -= dt; p.abilCd -= dt; p.turretCd -= dt; p.dodgeCd = Math.max(0, (p.dodgeCd || 0) - dt); p.recoil = Math.max(0, (p.recoil || 0) - dt * 8);
  const cdr = 1 - (S.cdr || 0);
  const ci = cellOfTank(p); const onIce = G.cells[ci] === IC && !S.steady; const onLava = G.cells[ci] === LV; const inGrass = G.cells[ci] === GR; const inFire = G.fire[ci] > 0;
  p.hidden = p.stealthT > 0 || (p.amphib && inGrass && G.t - p.lastShot > 0.8);
  if (inFire && G.fireTeam[ci] === 2 && !S.fireImmune) { if (p.dashT <= 0 && p.dodgeT <= 0 && p.shieldT <= 0) { if (Math.random() < dt * 4) popText(p.x, p.y - 22, '灼烧', '#ff9a2f'); p.hp -= 8 * dt * Run.rankMods().dmgTaken; if (p.hp <= 0) { p.hp = 0; p.dead = true; explode(p.x, p.y, 60, 0, 'e'); endBattle(false, 'dead'); return; } } }
  // 空格闪避（全体底盘，与 L 技能冷却分开）
  if (Input.dodge) { Input.dodge = false; Input.dodgeBufT = 0.22; }
  if (Input.dodgeBufT > 0) { if (startDodge()) Input.dodgeBufT = 0; else Input.dodgeBufT = Math.max(0, Input.dodgeBufT - dt); }
  if (p.dodgeT > 0) { p.dodgeT -= dt; moveTank(p, p.dir, (p.dodgeSp || 680) * dt); if (Math.random() < 0.8) addPart({ type: 'ghost', x: p.x, y: p.y, dir: p.dir, life: 0.22, sprite: p.sprite }); }
  // 冲刺 / 冲锋
  if (p.dashT > 0) { p.dashT -= dt; moveTank(p, p.dir, 720 * dt); if (Math.random() < 0.8) addPart({ type: 'ghost', x: p.x, y: p.y, dir: p.dir, life: 0.25, sprite: p.sprite }); }
  const d = inputDir();
  let sp = p.speed * (p.chargeT > 0 ? 2.2 : 1) * (onIce && S.iceMaster ? 1.4 : 1) * (p.stealthT > 0 && p.amphib ? 1.25 : 1) * (p.slowT > 0 ? 0.6 : 1) * (onLava && S.lavaWalk ? 1.2 : 1);
  if (p.chargeT > 0) { p.chargeT -= dt; for (const t of G.tanks) if (t.team === 'e' && !t.dead && t.hittable && dist(t.x, t.y, p.x, p.y) < 44 && !(p.rammed || new Set()).has(t)) { (p.rammed = p.rammed || new Set()).add(t); hurt(t, 30, { team: 'p' }); shake(4); } if (Math.random() < 0.6) addPart({ type: 'spark', x: p.x - DX[p.dir] * 20 + rnd(-10, 10), y: p.y - DY[p.dir] * 20 + rnd(-10, 10), vx: -DX[p.dir] * 120, vy: -DY[p.dir] * 120, life: 0.3, color: '#ffb050' }); }
  p.sliding = false;
  if (d >= 0 && p.dashT <= 0 && p.dodgeT <= 0) {
    const md = resolveMoveDir(p, d, dt);
    turnTank(p, md); const m = moveTank(p, md, sp * dt); if (m > 0) p.lastMoveDir = md; p.moving = m > 0; p.slideT = onIce && !S.iceMaster ? 0.45 : 0; p.slideDir = md; p.sliding = onIce && m > 0;
  } else if (p.slideT > 0 && onIce) { p.slideT -= dt; const m = moveTank(p, p.slideDir, sp * dt * (p.slideT / 0.45 + 0.2)); p.moving = m > 0; p.sliding = m > 0; if (Math.random() < 0.5) addPart({ type: 'spark', x: p.x, y: p.y + 16, vx: rnd(-30, 30), vy: rnd(-30, 30), life: 0.3, color: '#dff' }); }
  else p.moving = p.chargeT > 0 ? moveTank(p, p.dir, sp * dt) > 0 : false;
  if (p.moving) p.trackPhase += dt * 10;
  // 开火
  const rateMul = (1 + S.fireRate) * (inFire && S.fireImmune ? 1.3 : 1) * (S.desperado && p.hp < p.maxHp * 0.5 ? 1.3 : 1) * (p.rapidT > 0 ? 1.6 : 1) * (p.odT > 0 ? 1.4 : 1);
  p.cd -= dt * rateMul;
  Input.fireBufT = Math.max(0, (Input.fireBufT || 0) - dt);
  const wantFire = Input.fire || Input.touchFire || Input.padFire || Input.fireBufT > 0 || (typeof autoFireWanted === 'function' && autoFireWanted(p));
  if (wantFire && typeof aimAssist === 'function') aimAssist(p, d);
  if (wantFire && p.cd <= 0) { Input.fireBufT = 0; fireMain(p, S, 'p'); p.cd = MAINS[Run.r.main].cd * (1 - BAL.weaponLv.cd * ((Run.r.wlv && Run.r.wlv.main) || 0)) * (S.evoStar ? 0.8 : 1); }
  if (Input.sub) { Input.sub = false; if (p.subCd <= 0) { useSub(); } }
  if (Input.abil) { Input.abil = false; if (p.abilCd <= 0) useAbility(cdr); }
  if (Input.turret) { Input.turret = false; if (Run.r.chassis === 'engineer' && p.turretCd <= 0) { const tx = p.x + DX[p.dir] * 46, ty = p.y + DY[p.dir] * 46; if (addTurret(tx, ty)) p.turretCd = 9 * cdr; } }
}
function useSub() {
  const p = G.p, S = G.S, lv = weaponLvOf('sub'), id = Run.r.sub, U = SUB_UPG[id] || {};
  const cdr = (1 - (S.cdr || 0)) * (1 - 0.1 * lv);
  p.subCd = SUBS[id].cd * cdr;
  switch (id) {
    case 'mine': {
      const max = (U.max ? U.max(lv) : 3); const mine = G.mines.filter(m => m.team === 'p' && !m.dead);
      if (mine.length >= max) mine[0].dead = true;
      G.mines.push({ x: p.x, y: p.y, team: 'p', arm: 0.5, dmg: 40 * (1 + S.dmg) * (U.dmgMul ? U.dmgMul(lv) : 1), r: 52 * (U.rMul ? U.rMul(lv) : 1) });
      SFX.play('ui'); break;
    }
    case 'missile': {
      const n = U.count ? U.count(lv) : 2, mul = U.dmgMul ? U.dmgMul(lv) : 1, rr = 40 * (U.rMul ? U.rMul(lv) : 1);
      for (let k = 0; k < n; k++) {
        const t = n === 1 ? 0 : (k / (n - 1) - 0.5) * 2;
        G.missiles.push({ x: p.x, y: p.y, vx: DX[p.dir] * 120 + t * 70 * DY[p.dir], vy: DY[p.dir] * 120 + t * 70 * DX[p.dir], t: 0, dmg: 26 * (1 + S.dmg) * mul, r: rr, team: 'p', trail: [] });
      }
      SFX.play('shoot'); break;
    }
    case 'shield': p.shieldT = U.dur ? U.dur(lv) : 3; addPart({ type: 'ring', x: p.x, y: p.y, life: 0.4, size: 40, color: '120,200,255' }); SFX.play('pick'); break;
    case 'emp': {
      const R = U.range ? U.range(lv) : T * 4, st = U.stun ? U.stun(lv) : 2.5, ed = U.dmg ? U.dmg(lv) : 0;
      addPart({ type: 'ring', x: p.x, y: p.y, life: 0.6, size: R, color: '190,150,255' }); addPart({ type: 'glow', x: p.x, y: p.y, life: 0.3, size: R * 0.75, color: '160,120,255' });
      for (const t of G.tanks) if (t.team === 'e' && !t.dead && dist(t.x, t.y, p.x, p.y) < R) { t.stun = Math.max(t.stun, st); t.revealT = G.t + 3; G.arcs.push({ x1: p.x, y1: p.y, x2: t.x, y2: t.y, life: 0.25, max: 0.25 }); if (ed) hurt(t, ed * (1 + S.dmg), { team: 'p', chain: true }); }
      for (const b of G.bullets) if (b.team === 'e' && dist(b.x, b.y, p.x, p.y) < R) cancelBullet(null, b, 'p');
      shake(6); SFX.play('zap'); break;
    }
    case 'air': {
      const n = U.count ? U.count(lv) : 5, mul = U.dmgMul ? U.dmgMul(lv) : 1;
      for (let k = 0; k < n; k++) { const x = clamp(p.x + DX[p.dir] * T * (2 + k * 1.3), 12, W - 12), y = clamp(p.y + DY[p.dir] * T * (2 + k * 1.3), 12, W - 12); G.strikes.push({ x: x + rnd(-10, 10), y: y + rnd(-10, 10), t: 0.9 + k * 0.18, max: 0.9 + k * 0.18, dmg: 34 * (1 + S.dmg) * mul }); }
      SFX.play('warn'); break;
    }
    case 'drone': {
      const n = U.count ? U.count(lv) : 3, dur = U.dur ? U.dur(lv) : 8;
      for (let k = 0; k < n; k++) G.wings.push({ x: p.x + rnd(-20, 20), y: p.y + rnd(-20, 20), dir: p.dir, cd: 0.3 + k * 0.1, idx: G.wings.length, bob: Math.random() * 6, temp: dur, drone: true });
      addPart({ type: 'ring', x: p.x, y: p.y, life: 0.4, size: 40, color: '140,230,255' }); SFX.play('pick'); break;
    }
    case 'repair': { const n = p.maxHp * (U.pct ? U.pct(lv) : 0.2); healPlayer(n); for (let k = 0; k < 10; k++) addPart({ type: 'spark', x: p.x + rnd(-16, 16), y: p.y + rnd(-16, 16), vx: 0, vy: -70, life: 0.5, color: '#6dff9b' }); addPart({ type: 'ring', x: p.x, y: p.y, life: 0.4, size: 40, color: '110,255,150' }); SFX.play('pick'); break; }
    case 'decoy': {
      G.tanks.filter(t => t.kind === 'decoy').forEach(t => t.dead = true);
      const x = clamp(p.x + DX[p.dir] * 40, 20, W - 20), y = clamp(p.y + DY[p.dir] * 40, 20, W - 20);
      const hp = 60 * (U.hpMul ? U.hpMul(lv) : 1), life = U.life ? U.life(lv) : 5;
      G.tanks.push(mkTank({ x, y, dir: p.dir, team: 'p', kind: 'decoy', sprite: p.sprite, w: 34, hp, maxHp: hp, life, solid: false, alpha: 0.6 }));
      addPart({ type: 'ring', x, y, life: 0.4, size: 36, color: '120,220,255' }); SFX.play('dash'); break;
    }
  }
}
function useAbility(cdr) {
  const p = G.p; const ch = Run.r.chassis; p.abilCd = CHASSIS[ch].abilityCd * cdr;
  switch (ch) {
    case 'light': p.dashT = 0.2; p.invT = 0.3; SFX.play('dash'); break;
    case 'heavy': p.chargeT = 1.2; p.rammed = new Set(); shake(4); SFX.play('dash'); break;
    case 'engineer': {
      const tx = Math.floor((p.x + DX[p.dir] * 46) / T), ty = Math.floor((p.y + DY[p.dir] * 46) / T);
      if (tx < 0 || ty < 0 || tx >= N || ty >= N) { p.abilCd = 0.2; return; }
      const occ = G.tanks.some(t => !t.dead && rectHit(t.x - t.w / 2, t.y - t.w / 2, t.w, t.w, tx * T, ty * T, T, T));
      if (occ) { p.abilCd = 0.2; return; }
      for (let q = 0; q < 4; q++) { const i = (ty * 2 + (q >> 1)) * NC + tx * 2 + (q & 1); if (G.cells[i] === E_ || G.cells[i] === IC || G.cells[i] === GR) G.cells[i] = G.S.steelBase ? ST : BR; }
      G.dirty = true; addPart({ type: 'ring', x: tx * T + 24, y: ty * T + 24, life: 0.3, size: 30, color: '255,200,90' }); SFX.play('brick'); break;
    }
    case 'amphib': p.stealthT = 3; addPart({ type: 'ring', x: p.x, y: p.y, life: 0.4, size: 40, color: '90,255,220' }); SFX.play('dash'); break;
  }
}
function addTurret(x, y) {
  const eng2 = Run.r.chassis === 'engineer' && (G.S.abilLv || 0) >= 2; const own = G.tanks.filter(t => t.kind === 'turret' && !t.dead); if (own.length >= (eng2 ? 3 : 2)) own[0].dead = true;
  const h = 18; if (blockedRect(x - h, y - h, 36, 36, null) || tankCollide({ w: 36, x: -999, y: -999 }, x, y)) { return false; }
  const thp = (G.S.turretBoost ? 120 : 60) * (eng2 ? 1.6 : 1); G.tanks.push(mkTank({ x, y, dir: G.p.dir, team: 'p', kind: 'turret', w: 32, hp: thp, maxHp: thp, cd: 0.5 }));
  addPart({ type: 'ring', x, y, life: 0.3, size: 26, color: '255,210,90' }); SFX.play('pick'); return true;
}
function updateAllies(dt) {
  const S = G.S, p = G.p;
  for (const t of G.tanks) {
    if (t.kind !== 'turret' || t.dead) continue;
    t.cd -= dt; let best = null, bd = 1e9;
    for (const e of G.tanks) if (e.team === 'e' && !e.dead && e.hittable && e.spawnT <= 0) { const a = aligned(t, e, 18); if (a >= 0) { const d = dist2(t.x, t.y, e.x, e.y); if (d < bd) { bd = d; best = a; } } }
    if (best !== null) { t.dir = best; if (t.cd <= 0) { const inh = Run.r.chassis === 'engineer' && (S.abilLv || 0) >= 3; t.cd = inh ? Math.max(0.3, MAINS[Run.r.main].cd * 1.5) : S.turretBoost ? 0.5 : 0.75; fireMain(t, inh ? Object.assign({}, S, { gamble: false }) : S, 'p', inh ? { dmgMul: 0.6 } : { weapon: 'standard', dmgMul: 0.7 }); } }
  }
  if (S.auraZap && !p.dead) { G.auraT = (G.auraT || 0) - dt; if (G.auraT <= 0) { G.auraT = 1.5; const f = nearestFoe(p.x, p.y, 'p', T * 3); if (f) { G.arcs.push({ x1: p.x, y1: p.y, x2: f.x, y2: f.y, life: 0.2, max: 0.2 }); hurt(f, S.auraZap * (1 + S.dmg), { team: 'p', chain: true }); SFX.play('zap'); } } }
  for (const w of G.wings) if (w.temp != null) { w.temp -= dt; if (w.temp <= 0) { w.dead = true; addPart({ type: 'ring', x: w.x, y: w.y, life: 0.25, size: 16, color: '140,230,255' }); } }
  if (G.wings.some(w => w.dead)) G.wings = G.wings.filter(w => !w.dead);
  G.tanks = G.tanks.filter(t => !(t.kind === 'turret' && t.dead));
  // 僚机
  G.wings.forEach((w, i) => {
    const back = 34 + Math.floor(i / 2) * 26, side = (i % 2 ? 1 : -1) * 26;
    const tx = p.x - DX[p.dir] * back + DY[p.dir] * side * -1 + DX[p.dir] * 0, ty = p.y - DY[p.dir] * back + DX[p.dir] * side;
    w.x = lerp(w.x, clamp(tx, 10, W - 10), Math.min(1, dt * 5)); w.y = lerp(w.y, clamp(ty, 10, W - 10), Math.min(1, dt * 5)); w.bob += dt * 4;
    w.cd -= dt * (1 + S.wingRate);
    const f = nearestFoe(w.x, w.y, 'p', T * 6);
    if (f) { const dx = f.x - w.x, dy = f.y - w.y; w.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0); } else w.dir = p.dir;
    if (w.cd <= 0 && f && aligned(w, f, 22) >= 0) {
      w.cd = 0.9; const shooter = { x: w.x, y: w.y, dir: w.dir, w: 24, kind: 'wing' };
      const wd = 0.6 * (1 + (S.wingDmg || 0));
      if (S.wingInherit) { fireMain(shooter, S, 'p', { dmgMul: wd }); w.cd = Math.max(0.3, MAINS[Run.r.main].cd * 1.6); }
      else fireMain(shooter, Object.assign({}, S, { bounce: S.wingBounce ? 1 : 0, burn: S.wingBurn ? 4 : 0, chain: 0, bigBullet: 0, twin: false, infiniteBounce: false, evoPierce: false, evoDragon: false, gamble: false }), 'p', { weapon: 'standard', dmgMul: wd });
    }
  });
}

function updatePlayerPickups(dt) {
  const pl = G.p;
  for (const k of G.pickups) {
    k.t += dt; if (k.t > k.life) { k.dead = true; continue; }
    const d2 = dist2(k.x, k.y, pl.x, pl.y);
    if (!pl.dead && d2 < 90 * 90) { k.x = lerp(k.x, pl.x, Math.min(1, dt * 6)); k.y = lerp(k.y, pl.y, Math.min(1, dt * 6)); }
    if (!pl.dead && d2 < 26 * 26) {
      k.dead = true; SFX.play(k.kind === 'gold' ? 'coin' : 'pick');
      if (k.kind === 'gold') { const g = Math.round(k.v * Run.goldMul()); Run.r.gold += g; G.goldGained += g; popText(pl.x, pl.y - 30, '+' + g + '金', '#ffd34d'); }
      else { pl.hp = Math.min(pl.maxHp, pl.hp + k.v); popText(pl.x, pl.y - 30, '+' + k.v + ' 维修', '#6dff9b'); }
      addPart({ type: 'ring', x: pl.x, y: pl.y, life: 0.3, size: 26, color: k.kind === 'gold' ? '255,210,80' : '110,255,150' });
    }
  }
  G.pickups = G.pickups.filter(k => !k.dead);
}
function updatePlayerLava(dt) {
  const pl = G.p;
  if (!pl.dead && G.cells[cellIdx(pl.x, pl.y)] === LV && !G.S.lavaWalk && pl.dashT <= 0 && pl.shieldT <= 0 && !G.over) {
    pl.hp -= 14 * dt * Run.rankMods().dmgTaken; G.dmgTaken += 14 * dt; if (Math.random() < dt * 4) popText(pl.x, pl.y - 22, '熔岩灼烧', '#ff6a2f');
    if (Math.random() < dt * 12) addPart({ type: 'flame', x: pl.x + rnd(-14, 14), y: pl.y + rnd(-10, 14), vx: 0, vy: -50, life: 0.35, size: rnd(5, 9) });
    if (pl.hp <= 0) { pl.hp = 0; pl.dead = true; explode(pl.x, pl.y, 60, 0, 'e'); endBattle(false, 'dead'); }
  }
}
// ---------- 其他物体 ----------
function updateMisc(dt) {
  // 地雷
  for (const m of G.mines) {
    if (m.dead) continue; m.arm -= dt;
    if (m.arm > 0) continue;
    for (const t of G.tanks) { if (t.dead || t.team === m.team || !t.hittable || t.spawnT > 0 || t.kind === 'base' || t.kind === 'prop' || t.kind === 'decoy' || t.kind === 'truck' && m.team === 'p') continue; if (dist2(t.x, t.y, m.x, m.y) < (t.w / 2 + 6) ** 2) { m.dead = true; explode(m.x, m.y, m.r, m.dmg, m.team === 'h' ? 'x' : m.team, { fire: m.team === 'p' && G.S.burn ? 3 : 0, ff: m.team === 'h' }); if (m.team === 'p' && G.S.mineShock) { const f = nearestFoe(m.x, m.y, 'p', 90); if (f) chainLightning(f, 12 * (1 + G.S.dmg), 3, T * 3, G.S); } break; } }
  }
  G.mines = G.mines.filter(m => !m.dead);
  // 导弹
  for (const m of G.missiles) {
    m.t += dt; const f = nearestFoe(m.x, m.y, m.team);
    if (f) { const a = Math.atan2(f.y - m.y, f.x - m.x); const cur = Math.atan2(m.vy, m.vx); let da = a - cur; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; const tr = m.team === 'p' ? 5 : BAL.boss.missileTurn, na = cur + clamp(da, -tr * dt, tr * dt); const sp = Math.min(m.team === 'p' ? 380 : BAL.boss.missileSpeed, Math.hypot(m.vx, m.vy) + 500 * dt); m.vx = Math.cos(na) * sp; m.vy = Math.sin(na) * sp; }
    m.x += m.vx * dt; m.y += m.vy * dt; m.trail.push(m.x, m.y); if (m.trail.length > 20) m.trail.splice(0, 2);
    if (Math.random() < 0.7) addPart({ type: 'smoke', x: m.x, y: m.y, vx: rnd(-10, 10), vy: rnd(-10, 10), life: 0.5, size: 5, color: 'rgba(200,200,200,' });
    let hit = m.t > 2.8 || m.team !== 'p' && m.t > 0.25 && !cellFree(m.x, m.y) || m.x < 0 || m.y < 0 || m.x > W || m.y > W;
    if (f && dist2(m.x, m.y, f.x, f.y) < (f.w / 2 + 4) ** 2) hit = true;
    if (hit) { m.dead = true; explode(m.x, m.y, m.r || 40, m.dmg, m.team, { fire: m.team === 'p' && G.S.burn ? 2 : 0 }); if (m.team === 'p' && G.S.mineShock && Math.random() < 0.5) { const f2 = nearestFoe(m.x, m.y, 'p', 90); if (f2) chainLightning(f2, 10 * (1 + G.S.dmg), 3, T * 3, G.S); } }
  }
  G.missiles = G.missiles.filter(m => !m.dead);
  // 榴弹
  for (const l of G.lobs) {
    l.t += dt; if (l.t >= l.dur && l.mine) { l.dead = true; G.mines.push({ x: l.x1, y: l.y1, team: 'e', arm: 0.6, dmg: 18, r: 40 }); addPart({ type: 'ring', x: l.x1, y: l.y1, life: 0.3, size: 16, color: '255,80,80' }); continue; }
    if (l.t >= l.dur) { l.dead = true; explode(l.x1, l.y1, l.r || 46, l.dmg, l.team, { fire: l.S && l.S.burn ? 3 : (l.fire || 0), noBreak: !!l.noBreak });
      if (l.team === 'p' && l.S.chain) { const f = nearestFoe(l.x1, l.y1, 'p', 60); if (f) chainLightning(f, l.dmg * 0.5, l.S.chain, T * 3, l.S); } }
  }
  G.lobs = G.lobs.filter(l => !l.dead);
  // 空袭
  for (const s of G.strikes) { s.t -= dt; if (s.t <= 0) { s.dead = true; explode(s.x, s.y, 46, s.dmg, s.team || 'p', { fire: G.S.burn ? 3 : 0 }); } }
  G.strikes = G.strikes.filter(s => !s.dead);
  // 火焰与带电水
  const S = G.S;
  for (let i = 0; i < NC * NC; i++) {
    if (G.fire[i] > 0) {
      G.fire[i] -= dt;
      if (G.cells[i] === GR) { // 蔓延
        if (Math.random() < dt * 1.6) { const cx = i % NC, cy = (i / NC) | 0; const d = Math.floor(Math.random() * 4); const nx = cx + DX[d], ny = cy + DY[d]; if (nx >= 0 && ny >= 0 && nx < NC && ny < NC) { const j = ny * NC + nx; if (G.cells[j] === GR && G.fire[j] <= 0) igniteCell(j, 3, G.fireTeam[i]); } }
        if (G.fire[i] <= 0) { G.cells[i] = E_; G.dirty = true; G.decals.push({ x: (i % NC) * C + 12, y: ((i / NC) | 0) * C + 12, r: 12, a: 0.5 }); }
      }
      if (Math.random() < dt * 7) { const [x, y] = cellCenter(i); addPart({ type: 'flame', x: x + rnd(-9, 9), y: y + rnd(-6, 9), vx: rnd(-8, 8), vy: rnd(-60, -30), life: rnd(0.35, 0.7), size: rnd(5, 10) }); }
    }
    if (G.elec[i] > 0) { G.elec[i] -= dt; }
  }
  // 火/电伤害
  for (const t of G.tanks) {
    if (t.dead || t.team !== 'e' || t.spawnT > 0 || !t.hittable) continue;
    const i = cellOfTank(t); if (i < 0) continue;
    if (G.fire[i] > 0 && G.fireTeam[i] === 1) { hurt(t, 7 * (1 + (S.burnMult || 0)) * dt, { team: 'p', dot: true }); if (S.burn) { t.burnT = Math.max(t.burnT, 1); t.burnDps = Math.max(t.burnDps, S.burn); } }
    const cx = i % NC, cy = (i / NC) | 0; let shocked = false;
    for (let dy = -1; dy <= 1 && !shocked; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = cx + dx, ny = cy + dy; if (nx >= 0 && ny >= 0 && nx < NC && ny < NC && G.elec[ny * NC + nx] > 0) { shocked = true; break; } }
    if (shocked) { hurt(t, 10 * dt, { team: 'p', dot: true }); if (Math.random() < dt * 10) G.arcs.push({ x1: t.x + rnd(-20, 20), y1: t.y + rnd(-20, 20), x2: t.x, y2: t.y, life: 0.1, max: 0.1 }); }
  }
  // 拾取物（v6：拆为每名玩家调用）
  const pl = G.p;
  updatePlayerPickups(dt);
  // 传送门 / 传送带 / 熔岩
  for (const t of G.tanks) {
    if (t.dead || t.spawnT > 0 || t.kind === 'prop' || t.kind === 'base' || t.kind === 'turret' || t.kind === 'decoy' || t.kind === 'boss' || t.bossPart) continue;
    if (t.tpT > 0) t.tpT -= dt;
    if (t.tpAt && dist2(t.x, t.y, t.tpAt.x, t.tpAt.y) > 30 * 30) t.tpAt = null;
    if (G.tps.length && !(t.tpT > 0)) for (let i = 0; i < G.tps.length; i++) { const tp = G.tps[i]; if (tp === t.tpAt) continue; if (dist2(t.x, t.y, tp.x, tp.y) < 14 * 14) { const to = G.tps[tp.to]; if (tankCollide(t, to.x, to.y)) break; addPart({ type: 'ring', x: t.x, y: t.y, life: 0.35, size: 34, color: '120,220,255' }); t.x = to.x; t.y = to.y; t.tpT = 0.6; t.tpAt = to; addPart({ type: 'ring', x: t.x, y: t.y, life: 0.35, size: 34, color: '120,220,255' }); SFX.play('dash'); if (t === pl && G.S.tpShield) pl.shieldT = Math.max(pl.shieldT, 2); break; } }
    const ci = cellIdx(t.x, t.y); if (ci < 0) continue;
    if (G.cells[ci] === CV && !(t === pl && G.S.steady) && t.kind !== 'truck') { const d = G.conv[ci]; if (d >= 0) moveTank(t, d, 70 * dt); }
  }
  updatePlayerLava(dt);
  // 诱饵
  for (const t of G.tanks) if (t.kind === 'decoy' && !t.dead) { t.life -= dt; if (t.life <= 0) { t.dead = true; addPart({ type: 'ring', x: t.x, y: t.y, life: 0.3, size: 30, color: '120,220,255' }); } }
  // 补给车 / 据点
  if (G.truck && !G.truck.dead) {
    const tr = G.truck; const near = dist(tr.x, tr.y, G.p.x, G.p.y) < T * 4.5;
    tr.dir = 0; tr.moving = false;
    if (near) { const m = moveTank(tr, 0, tr.speed * dt); tr.moving = m > 0; if (m > 0) tr.trackPhase += dt * 8; }
    G.progress = clamp(((N - 1) * T + 24 - tr.y) / ((N - 1) * T - 10), 0, 1);
    if (tr.y <= 30 && !G.over) endBattle(true);
  }
  if (G.capture && !G.over) {
    const c = G.capture; const inP = rectHit(G.p.x - 10, G.p.y - 10, 20, 20, c.x, c.y, c.w, c.h);
    const inE = G.tanks.some(t => t.team === 'e' && !t.dead && t.spawnT <= 0 && rectHit(t.x - 10, t.y - 10, 20, 20, c.x, c.y, c.w, c.h));
    if (inP && !inE) G.progress = Math.min(1, G.progress + dt / 20); else if (inE) G.progress = Math.max(0, G.progress - dt / 40);
    G.capContested = inP && inE; G.capIn = inP;
    if (G.progress >= 1) endBattle(true);
  }
}
function updateSpawns(dt) {
  if (G.cfg.boss || G.over) return;
  const alive = G.tanks.filter(t => t.kind === 'enemy' && !t.dead).length;
  G.spawnT -= dt;
  if (G.spawnT <= 0 && G.spawnQueue.length && alive < G.maxAlive) {
    G.spawnT = G.mode === 'defend' ? 1.4 : 1.6;
    const pts = G.rng.shuffle(G.spawnPts.slice());
    for (const [x, y] of pts) {
      if (G.tanks.some(t => !t.dead && Math.abs(t.x - x) < 44 && Math.abs(t.y - y) < 44)) continue;
      const s = G.spawnQueue.shift(); const e = spawnEnemy(s.type, x, y, s.elite);
      if (G.base && Math.random() < 0.45) e.tgt = 'base';
      if (G.truck && Math.random() < 0.5) e.tgt = 'truck';
      if (e.def.ai === 'engineer' && G.base) e.tgt = 'base';
      break;
    }
  }
  if (G.mode === 'defend') { G.timeLeft -= dt; if (G.timeLeft <= 0) { endBattle(true); } }
  else if ((G.mode === 'battle' || G.mode === 'elite') && !G.spawnQueue.length && alive === 0) endBattle(true);
  if ((G.capture || G.truck) && G.spawnQueue.length < 3) for (let k = 0; k < 4; k++) G.spawnQueue.push({ type: G.rng.pick(ZONE_POOLS[Math.min(G.zone, 2)]), elite: false });
}
function endBattle(win, reason) {
  if (G.over) return; G.over = true; G.result = { win, reason, flawless: win && G.dmgTaken < 0.5 }; G.slowT = 1.2;
  if (win && G.cfg.boss && G.dmgTaken < 0.5) Save.data.stats.flawless = (Save.data.stats.flawless || 0) + 1;
  if (win) {
    SFX.play('win'); Music.sting('win');
    // 清除残敌
    for (const t of G.tanks) if (t.team === 'e' && !t.dead && t.kind === 'enemy') { t.dead = true; explode(t.x, t.y, 30, 0, 'e', { noTerrain: true }); }
    for (const b of G.bullets) if (b.team === 'e') b.dead = true;
  } else SFX.play('lose');
  G.banner = { text: win ? '作战胜利' : (reason === 'base' ? '基地失守' : reason === 'truck' ? '补给车被毁' : '坦克被击毁'), t: 9, win };
  setTimeout(() => { if (G && G.over) { Run.r.hp = Math.max(0, G.p.hp); Battle.active = false; Run.onBattleEnd(G.result, { kills: G.kills, gold: G.goldGained }); } }, 1900);
}

// ---------- 主更新 ----------
function updateBattle(rawDt) {
  if (!G || G.paused) return;
  let dt = Math.min(rawDt, 1 / 30);
  if (G.slowT > 0) { G.slowT -= rawDt; dt *= 0.35; }
  G.t += dt;
  if (!G.over) updatePlayer(dt);
  for (const t of G.tanks.slice()) { if (t.dead) continue; if (t.kind === 'enemy') updateEnemy(t, dt); else if (t.upd) t.upd(dt); t.flash = Math.max(0, t.flash - dt); }
  if (G.cfg.boss) Bosses.update(dt);
  updateAllies(dt);
  updateBullets(dt);
  updateMisc(dt);
  updateSpawns(dt);
  G.tanks = G.tanks.filter(t => !t.dead || t.kind === 'player' || t.kind === 'base' || t.kind === 'truck');
  // 粒子
  for (const p of G.parts) { p.life -= dt; p.x += (p.vx || 0) * dt; p.y += (p.vy || 0) * dt; if (p.type === 'debris' || p.type === 'spark') { p.vx *= 0.9; p.vy *= 0.9; } if (p.rot !== undefined) p.rot += (p.vr || 0) * dt; }
  G.parts = G.parts.filter(p => p.life > 0);
  for (const b of G.beams) b.life -= dt; G.beams = G.beams.filter(b => b.life > 0);
  for (const a of G.arcs) a.life -= dt; G.arcs = G.arcs.filter(a => a.life > 0);
  G.shake *= Math.pow(0.02, dt); G.flashScreen = Math.max(0, G.flashScreen - dt);
  if (G.banner) G.banner.t -= rawDt;
}
