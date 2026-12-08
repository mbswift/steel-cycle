'use strict';
// ===== 数值平衡配置（v4）=====
// 所有关键数值集中在这里：敌人/主炮/BOSS/经济/奖励/军衔/新系统。
// 由 pwtest/sim 无头模拟调参，结果见 docs/balance-report.md。
const BAL = {
  // ---- 玩家主炮（覆盖 MAINS 同名字段）----
  mains: {
    standard: { cd: 0.34, dmg: 10 },
    shotgun:  { cd: 0.62, dmg: 6 },
    laser:    { cd: 0.09, dmg: 3.2 },
    grenade:  { cd: 0.8,  dmg: 20 },
    railgun:  { cd: 1.0,  dmg: 34 },
    flame:    { cd: 0.07, dmg: 2.2 },
    tesla:    { cd: 0.5,  dmg: 13 },
  },
  weaponLv: { dmg: 0.2, cd: 0.07, max: 3 },
  // 空格闪避（全体底盘；轻型更快更远、冷却更短。轻型 L 技能仍是更强的「闪避冲刺」，互不占用冷却）
  dodge: { cd: 1.2, dur: 0.14, speed: 680, inv: 0.16, light: { cd: 0.8, dur: 0.18, speed: 880, inv: 0.22 } },
  // ---- 底盘（覆盖 CHASSIS）----
  chassis: {
    light:    { hp: 85,  speed: 150, abilityCd: 2.0 },
    heavy:    { hp: 130, speed: 95,  abilityCd: 6 },
    engineer: { hp: 100,  speed: 110, abilityCd: 1.0 },
    amphib:   { hp: 95,  speed: 125, abilityCd: 7 },
  },
  // ---- 敌人（覆盖 ENEMIES 同名字段）----
  enemies: {
    normal:   { hp: 20, dmg: 10, cd: 1.7 },
    fast:     { hp: 10, dmg: 8,  cd: 1.5 },
    heavy:    { hp: 64, dmg: 14, cd: 1.9 },
    rapid:    { hp: 22, dmg: 7,  cd: 1.6 },
    bomber:   { hp: 12, dmg: 28 },
    shield:   { hp: 34, dmg: 10, cd: 2.0 },
    engineer: { hp: 24, dmg: 8,  cd: 2.2 },
    miner:    { hp: 26, dmg: 8,  cd: 2.4 },
    sniper:   { hp: 18, dmg: 24, cd: 3.4 },
    repair:   { hp: 30 },
    stealth:  { hp: 22, dmg: 11, cd: 1.8 },
    flamer:   { hp: 34, dmg: 16, cd: 2.4 },
    mortar:   { hp: 30, dmg: 20, cd: 3.4 },
    carrier:  { hp: 90 },
    tesla:    { hp: 40, dmg: 13, cd: 3.0 },
  },
  // ---- 战斗规模与成长 ----
  battle: {
    hpBase: 1.12, hpPerZone: 0.35,        // 敌人生命倍率 = hpBase + hpPerZone*区
    dmgBase: 0.75, dmgPerZone: 0.22,      // 敌人伤害倍率 = dmgBase + dmgPerZone*区
    fireRateZ: [1.12, 1, 1],              // 各战区敌人射速倍率
    countBase: 6, countPerZone: 3, countPerFloor: 0.6, countMul: 1.12,
    maxAliveBase: 3, maxAlivePerZone: 1,
    eliteHp: 2.2, eliteGold: 10,
    randomFire: 0.35,                     // 未对准时盲射概率
    defendTime: 60, defendTimePerZone: 10,
    hazardToPlayer: 0.6,
    bounceDmgCap: 4, infBounceTime: 7, maxBullets: 450,   // 弹射伤害上限倍率 / 无限弹射最长存在秒数 / 全场子弹上限                  // 油桶/自爆车爆炸对玩家的伤害倍率
    contactInvuln: 0.35,                  // 受击后无敌时间
  },
  // ---- BOSS ----
  boss: {
    hpPerZone: 1.0,
    hp: { mole: 1500, train: 2000, hive: 3000, ghost: 1300, eagle: 4000 },
    ghostPerModule: 60,
    mole: { fireInt: 1.9, fireIntP2: 1.4, bulletSpeed: 190, bulletDmg: 6, contact: 10, ring: [6, 8, 10], ringSpeed: 150, ringDmg: 7, spike: 14, warn: 1.2, boomR: 64, boom: 12 },
    dmgMul: 0.6, missile: 11, missileTurn: 2.4, missileSpeed: 250, trainArt: 10, trainArtCd: 7, trainContact: 14, hiveLaser: 14, ghostSubCd: 7, ghostDmg: 0.4, eagleStomp: 24, eagleContact: 12,
  },
  // ---- 经济 ----
  econ: {
    startGold: 30,
    nodeGold: { battle: 18, elite: 30, boss: 60 }, treasureGold: 40,
    shop: { r1: 55, r2: 90, r3: 140, curse: 45, weapon: 85, upgBase: 70, upgStep: 25, repair: 35, remove: 60 },
    skipGold: 15,
    killGold: 0.75,                       // 击杀金币倍率
    bounceGoldCap: 25,                    // 每场弹壳回收金币上限
    lossHp: 18,                           // 守家/护送失败扣血
  },
  // ---- 奖励 ----
  reward: {
    weaponChance: [0.22, 0.4], upgradeChance: [0.18, 0.35],
    curseChance: { 1: 0.1, 2: 0.2, 3: 0.3 }, evoForce: false, abilChance: [0.08, 0.2],
  },
  heal: { rest: 0.35, zoneClear: 0.3, battle: 0.1 },      // battle: 每场非 BOSS 胜利后回复比例
  // ---- 军衔（每级累积）----
  ranks: { enemyHp: 1.15, shopPrice: 1.2, eliteAffix: 1, bulletSpeed: 1.15, startHp: 0.85, enemyCount: 1.2, bossHp: 1.25, gold: 0.8, fireRate: 1.2, dmgTaken: 1.25 },
  // ---- v4 新系统 ----
  v4: false,
};
// 应用到数据表
(function applyBal() {
  for (const k in BAL.mains) Object.assign(MAINS[k], BAL.mains[k]);
  for (const k in BAL.chassis) Object.assign(CHASSIS[k], BAL.chassis[k]);
  for (const k in BAL.enemies) Object.assign(ENEMIES[k], BAL.enemies[k]);
  for (const k in BAL.boss.hp) BOSSES[k].hp = BAL.boss.hp[k];
})();
// 军衔效果（覆盖 data.js 中的同名函数）
rankMods = function (r) {
  const R = BAL.ranks;
  return {
    enemyHp: r >= 1 ? R.enemyHp : 1, shopPrice: r >= 2 ? R.shopPrice : 1, eliteAffix: r >= 3 ? R.eliteAffix : 0,
    bulletSpeed: r >= 4 ? R.bulletSpeed : 1, startHp: r >= 5 ? R.startHp : 1, enemyCount: r >= 6 ? R.enemyCount : 1,
    bossHp: r >= 7 ? R.bossHp : 1, gold: r >= 8 ? R.gold : 1, fireRate: r >= 9 ? R.fireRate : 1, dmgTaken: r >= 10 ? R.dmgTaken : 1,
  };
};
