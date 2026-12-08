'use strict';
// ===== 通用工具 =====
const T = 48, C = 24;
let N = 13, NC = 26, W = N * T; // 地图尺寸随战斗变化（13~19 格）
function setMapSize(n) { N = n; NC = n * 2; W = n * T; }
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const DIRNAME = ['上', '右', '下', '左'];

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
class RNG {
  constructor(seed) { this.seed = seed >>> 0; this.a = this.seed; }
  // mulberry32，状态 = this.a（可存档/恢复）
  f() { this.a = (this.a + 0x6D2B79F5) | 0; let t = Math.imul(this.a ^ this.a >>> 15, 1 | this.a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  next() { return this.f(); }
  range(a, b) { return a + (b - a) * this.f(); }
  int(a, b) { return a + Math.floor(this.f() * (b - a + 1)); }
  pick(arr) { return arr[Math.floor(this.f() * arr.length)]; }
  chance(p) { return this.f() < p; }
  shuffle(arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(this.f() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }
  weighted(items, wf) { let tot = 0; for (const it of items) tot += wf(it); let r = this.f() * tot; for (const it of items) { r -= wf(it); if (r <= 0) return it; } return items[items.length - 1]; }
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
const dist = (ax, ay, bx, by) => Math.sqrt(dist2(ax, ay, bx, by));
const rnd = (a, b) => a + Math.random() * (b - a);
const rectHit = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
function todayKey() { const d = new Date(); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); }
function $(s, root) { return (root || document).querySelector(s); }
function $$(s, root) { return Array.from((root || document).querySelectorAll(s)); }
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

// ===== 存档 =====
const SAVE_KEY = 'steelcycle_save_v1';
const Save = {
  data: null,
  defaults() {
    return {
      unlockedModules: null, // null => 使用默认
      unlockedChassis: ['light', 'heavy'],
      unlockedMain: ['standard', 'shotgun', 'grenade'],
      unlockedSub: ['mine', 'missile', 'shield', 'repair'],
      maxRank: 0, bossKills: {}, totalKills: 0, runs: 0, wins: 0, defendWins: 0,
      codex: { enemies: {}, modules: {}, events: {}, bosses: {} },
      stats: {}, ach: {},
      daily: {}, best: 0,
      settings: { sfx: true, shake: true, dmgNum: true, music: true, vMaster: 0.8, vMusic: 0.6, vSfx: 0.8, mStyle: 'synth', mScene: {} },
    };
  },
  load() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); this.data = Object.assign(this.defaults(), s || {}); }
    catch (e) { this.data = this.defaults(); }
    this.data.codex = Object.assign({ enemies: {}, modules: {}, events: {}, bosses: {} }, this.data.codex);
    this.data.settings = Object.assign(this.defaults().settings, this.data.settings);
    this.data.stats = this.data.stats || {}; this.data.ach = this.data.ach || {};
    if (!this.data.unlockedSub.includes('repair')) this.data.unlockedSub.push('repair');
    return this.data;
  },
  save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) { } },
  reset() { this.data = this.defaults(); this.save(); try { localStorage.removeItem('steelcycle_run_v1'); } catch (e) { } },
};
