'use strict';
// ===== 数据表（数据驱动，便于扩展到 80+ 模块）=====
const TAGS = {
  bounce: { name: '弹射', color: '#4fd1ff', icon: '↯' },
  fire:   { name: '燃烧', color: '#ff7a2f', icon: '🔥' },
  elec:   { name: '电磁', color: '#b18cff', icon: '⚡' },
  wing:   { name: '僚机', color: '#5dff9b', icon: '✈' },
  terra:  { name: '地形', color: '#e0b062', icon: '▦' },
  clash:  { name: '对撞', color: '#ff5d8f', icon: '✸' },
  gen:    { name: '通用', color: '#c9d3e0', icon: '◆' },
  curse:  { name: '诅咒', color: '#ff3b5c', icon: '☠' },
};
const RARITY = { 1: { name: '普通', color: '#9fb3c8' }, 2: { name: '稀有', color: '#4fa8ff' }, 3: { name: '史诗', color: '#d77bff' }, 4: { name: '诅咒', color: '#ff3b5c' } };

const CHASSIS = {
  light:    { name: '轻型', sprite: 'tank_light', hp: 70, speed: 150, desc: '速度快，带闪避冲刺。', ability: '闪避冲刺', abilityCd: 2.2, unlock: '初始解锁' },
  heavy:    { name: '重型', sprite: 'tank_heavy', hp: 130, speed: 95, desc: '血厚，行进时直接碾碎砖墙。', ability: '碾压冲锋', abilityCd: 6, unlock: '初始解锁' },
  engineer: { name: '工程车', sprite: 'tank_engineer', hp: 90, speed: 110, desc: '能造墙(L)、放炮塔(I)。', ability: '建造砖墙', abilityCd: 1.0, unlock: '击败 BOSS「鼹鼠」或赢下 3 场守家战' },
  amphib:   { name: '两栖', sprite: 'tank_amphib', hp: 85, speed: 125, desc: '可以过水，草丛中隐身。', ability: '潜航隐匿', abilityCd: 8, unlock: '击败 BOSS「铁轨女皇」' },
};

const MAINS = {
  standard: { name: '标准炮', desc: '稳定的单发穿甲弹，可吃满所有弹道模块。', cd: 0.34, dmg: 10, speed: 440, unlock: '初始' },
  shotgun:  { name: '霰弹', desc: '五发扇形弹丸，近距离爆发高。', cd: 0.62, dmg: 6, speed: 470, unlock: '初始' },
  laser:    { name: '激光', desc: '按住持续照射，抵消沿线子弹，可被弹射折射。', cd: 0.09, dmg: 3.2, speed: 0, unlock: '击败「鼹鼠」' },
  grenade:  { name: '榴弹抛射', desc: '越过墙体的抛物线榴弹，范围爆炸拆墙。', cd: 0.8, dmg: 20, speed: 0, unlock: '初始' },
  railgun:  { name: '电磁轨道炮', desc: '瞬发贯穿射线，穿透钢墙与所有敌人。', cd: 1.0, dmg: 34, speed: 0, unlock: '击败「铁轨女皇」' },
  flame:    { name: '喷火器', desc: '按住喷出短程火舌，穿透敌人并点燃地面与目标。', cd: 0.07, dmg: 2.2, speed: 330, unlock: '成就「百战老兵」：累计击毁 100' },
  tesla:    { name: '特斯拉线圈', desc: '自动锁定前方 4 格内的敌人放电，可跳跃 2 次，无视墙体。', cd: 0.5, dmg: 13, speed: 0, unlock: '成就「精英猎手」：累计击杀 25 个精英' },
};
const SUBS = {
  mine:    { name: '地雷', desc: '在脚下布雷，敌人触发爆炸（最多 3 枚）。', cd: 3.5, unlock: '初始' },
  missile: { name: '导弹', desc: '发射越墙追踪导弹，命中范围爆炸。', cd: 3.0, unlock: '初始' },
  shield:  { name: '护盾', desc: '3 秒能量护盾，吸收所有子弹（算作抵消）。', cd: 10, unlock: '初始' },
  emp:     { name: 'EMP', desc: '瘫痪 4 格内敌人 2.5 秒，清除范围内敌弹。', cd: 11, unlock: '击败「蜂巢」' },
  air:     { name: '呼叫空袭', desc: '沿前方投下 5 枚炸弹，摧毁地形。', cd: 13, unlock: '累计击毁 60 辆敌车' },
  drone:   { name: '无人机群', desc: '放出 3 架无人机环绕作战 8 秒。', cd: 14, unlock: '成就「流派大师」：一局内集齐任意 5 件套' },
  repair:  { name: '维修包', desc: '立即修复 20% 最大生命。', cd: 16, unlock: '初始' },
  decoy:   { name: '全息诱饵', desc: '投放诱饵 5 秒，吸引所有敌人火力。', cd: 12, unlock: '成就「弹幕克星」：累计抵消 200 发子弹' },
};
// 武器升级：每级 主炮 伤害 +20% 射速 +7%；副武器 冷却 -10% 效果增强
const WEAPON_MAX_LV = 3;
function weaponLvOf(slot) { return (Run.r && Run.r.wlv && Run.r.wlv[slot]) || 0; }
function mainUpgDesc(lv) { const W = (typeof BAL !== 'undefined' && BAL.weaponLv) ? BAL.weaponLv : { dmg: 0.2, cd: 0.07 }; return lv ? `伤害 +${Math.round(W.dmg * lv * 100)}%，冷却 -${Math.round(W.cd * lv * 100)}%` : '尚未改装'; }
// 副武器每一级的可量化效果（+3 必须和 +2 有明显差别）
const SUB_UPG = {
  mine: {
    desc: lv => `冷却 -${lv * 10}% · 伤害 +${lv * 25}% · 最多 ${3 + lv} 枚` + (lv >= 3 ? ' · 爆炸范围 +25%' : ''),
    max: lv => 3 + lv, dmgMul: lv => 1 + 0.25 * lv, rMul: lv => lv >= 3 ? 1.25 : 1,
  },
  missile: {
    desc: lv => `冷却 -${lv * 10}% · 伤害 +${lv * 20}% · ${2 + (lv >= 2) + (lv >= 3)} 枚导弹` + (lv >= 3 ? ' · 爆炸范围 +30%' : ''),
    count: lv => 2 + (lv >= 2 ? 1 : 0) + (lv >= 3 ? 1 : 0), dmgMul: lv => 1 + 0.2 * lv, rMul: lv => lv >= 3 ? 1.3 : 1,
  },
  shield: {
    desc: lv => `冷却 -${lv * 10}% · 持续 ${+(3 + 0.8 * lv).toFixed(1)} 秒` + (lv >= 3 ? ' · 护盾结束时小范围冲击' : ''),
    dur: lv => 3 + 0.8 * lv,
  },
  emp: {
    desc: lv => `冷却 -${lv * 10}% · 瘫痪 ${+(2.5 + 0.5 * lv).toFixed(1)} 秒 · 范围 ${(4 + 0.4 * lv).toFixed(1)} 格` + (lv >= 3 ? ' · 附加电击伤害' : ''),
    stun: lv => 2.5 + 0.5 * lv, range: lv => (typeof T === 'number' ? T : 48) * (4 + 0.4 * lv), dmg: lv => lv >= 3 ? 16 : 0,
  },
  air: {
    desc: lv => `冷却 -${lv * 10}% · ${5 + lv} 枚炸弹 · 伤害 +${lv * 20}%`,
    count: lv => 5 + lv, dmgMul: lv => 1 + 0.2 * lv,
  },
  drone: {
    desc: lv => `冷却 -${lv * 10}% · ${3 + (lv >= 1) + (lv >= 3)} 架无人机 · 持续 ${8 + lv * 2} 秒`,
    count: lv => 3 + (lv >= 1 ? 1 : 0) + (lv >= 3 ? 1 : 0), dur: lv => 8 + lv * 2,
  },
  repair: {
    desc: lv => `冷却 -${lv * 10}% · 立即修复 ${Math.round((0.2 + 0.1 * lv) * 100)}% 最大生命`,
    pct: lv => 0.2 + 0.1 * lv,
  },
  decoy: {
    desc: lv => `冷却 -${lv * 10}% · 生命 +${lv * 40}% · 持续 ${5 + lv} 秒`,
    hpMul: lv => 1 + 0.4 * lv, life: lv => 5 + lv,
  },
};
function subUpgDesc(id, lv) { return lv ? (SUB_UPG[id] ? SUB_UPG[id].desc(lv) : `冷却 -${lv * 10}%，效果增强`) : '尚未改装'; }

// fx: 数值相加，布尔置真
const MODULES = [
  // 弹射
  { id: 'b1', tag: 'bounce', r: 1, name: '跳弹弹头', desc: '子弹撞墙反弹 +1 次', fx: { bounce: 1 } },
  { id: 'b2', tag: 'bounce', r: 1, name: '弹射涂层', desc: '子弹反弹 +1 次；每次反弹伤害 +30%', fx: { bounce: 1, bounceDmg: 0.3 } },
  { id: 'b3', tag: 'bounce', r: 2, name: '折射棱镜', desc: '子弹首次反弹时分裂为两发', fx: { bounceSplit: true, bounce: 1 } },
  { id: 'b4', tag: 'bounce', r: 1, name: '回旋弹道', desc: '反弹后子弹速度 +40%，反弹 +1', fx: { bounceSpeed: 0.4, bounce: 1 } },
  { id: 'b5', tag: 'bounce', r: 2, name: '跳弹寻敌', desc: '反弹时自动折向最近的敌人', fx: { smartBounce: true } },
  { id: 'b6', tag: 'bounce', r: 2, name: '钢壁共振', desc: '子弹撞上钢墙时产生小范围冲击（8 伤害）', fx: { steelSplash: 8 }, locked: true },
  { id: 'b7', tag: 'bounce', r: 3, name: '无限回廊', desc: '反弹 +2；激光也会反弹', fx: { bounce: 2, laserBounce: true }, locked: true },
  { id: 'b8', tag: 'bounce', r: 1, name: '弹道计算机', desc: '反弹 +1，子弹速度 +15%', fx: { bounce: 1, bulletSpeed: 0.15 } },
  { id: 'b9', tag: 'bounce', r: 2, name: '跳弹充能', desc: '每次反弹使副武器冷却 -0.3 秒', fx: { bounceCd: 0.3, bounce: 1 } },
  { id: 'b10', tag: 'bounce', r: 1, name: '弹壳回收', desc: '每次反弹 15% 几率获得 1 金币', fx: { bounceGold: 0.15, bounce: 1 } },
  { id: 'b11', tag: 'bounce', r: 2, name: '镜面装甲', desc: '反弹 +1；10% 几率偏转来袭子弹', fx: { bounce: 1, deflect: 0.1 } },
  { id: 'b12', tag: 'bounce', r: 3, name: '弹幕风暴', desc: '首次反弹分裂；反弹伤害 +30%，反弹 +1', fx: { bounceSplit: true, bounceDmg: 0.3, bounce: 1 }, locked: true },
  // 燃烧
  { id: 'f1', tag: 'fire', r: 1, name: '燃烧弹头', desc: '命中使敌人燃烧 3 秒（每秒 4 伤害）', fx: { burn: 4 } },
  { id: 'f2', tag: 'fire', r: 1, name: '焦土', desc: '击碎砖墙会留下火焰，灼烧敌人', fx: { brickFire: true } },
  { id: 'f3', tag: 'fire', r: 2, name: '野火', desc: '草丛可被点燃并蔓延；子弹穿过草丛时点燃它', fx: { wildfire: true } },
  { id: 'f4', tag: 'fire', r: 2, name: '余烬', desc: '燃烧中的敌人死亡时爆出火海', fx: { emberDeath: true } },
  { id: 'f5', tag: 'fire', r: 1, name: '助燃剂', desc: '对燃烧中的敌人伤害 +25%', fx: { burnBonus: 0.25 } },
  { id: 'f6', tag: 'fire', r: 2, name: '耐火涂装', desc: '免疫火焰；站在火中射速 +30%', fx: { fireImmune: true } },
  { id: 'f7', tag: 'fire', r: 3, name: '凝固汽油', desc: '燃烧伤害 +4/秒，持续时间翻倍', fx: { burn: 4, burnLong: true }, locked: true },
  { id: 'f8', tag: 'fire', r: 1, name: '火焰喷口', desc: '命中燃烧 +3/秒；射速 +8%', fx: { burn: 3, fireRate: 0.08 } },
  { id: 'f9', tag: 'fire', r: 2, name: '燃烧瓶', desc: '你造成的所有爆炸都会点燃地面', fx: { boomFire: true } },
  { id: 'f10', tag: 'fire', r: 1, name: '熔岩护靴', desc: '免疫熔岩地块伤害，熔岩上移速 +20%', fx: { lavaWalk: true } },
  { id: 'f11', tag: 'fire', r: 2, name: '火势蔓延', desc: '燃烧的敌人会把火传给 1.5 格内的同伴', fx: { burnSpread: true } },
  { id: 'f12', tag: 'fire', r: 3, name: '地狱火', desc: '燃烧伤害翻倍，命中燃烧 +3/秒', fx: { burnMult: 1, burn: 3 }, locked: true },
  // 电磁
  { id: 'e1', tag: 'elec', r: 1, name: '电弧弹', desc: '命中时伤害跳电到 1 个附近敌人（50%）', fx: { chain: 1 } },
  { id: 'e2', tag: 'elec', r: 2, name: '高压线圈', desc: '跳电目标 +2', fx: { chain: 2 } },
  { id: 'e3', tag: 'elec', r: 1, name: '导电水域', desc: '子弹掠过水面使其带电 3 秒，灼伤水边敌人', fx: { waterShock: true } },
  { id: 'e4', tag: 'elec', r: 2, name: '静电积蓄', desc: '每第 5 发射击释放一道 4 连锁闪电', fx: { staticShot: true } },
  { id: 'e5', tag: 'elec', r: 1, name: '麻痹电流', desc: '跳电命中使敌人麻痹 0.5 秒', fx: { chainStun: true } },
  { id: 'e6', tag: 'elec', r: 2, name: '电磁反甲', desc: '受击时释放电磁新星，伤害周围敌人', fx: { shockNova: true }, locked: true },
  { id: 'e7', tag: 'elec', r: 1, name: '电容电池', desc: '跳电距离 +30%，跳电伤害 +20%', fx: { chainRange: 0.3, chainDmg: 0.2 } },
  { id: 'e8', tag: 'elec', r: 1, name: '感应地雷', desc: '你的地雷与导弹爆炸时释放 3 连锁闪电', fx: { mineShock: true } },
  { id: 'e9', tag: 'elec', r: 2, name: '特斯拉力场', desc: '每 1.5 秒自动电击 3 格内最近的敌人（9 伤害）', fx: { auraZap: 9 } },
  { id: 'e10', tag: 'elec', r: 2, name: '超导', desc: '对麻痹中的敌人伤害 +40%', fx: { stunBonus: 0.4, chainStun: true } },
  { id: 'e11', tag: 'elec', r: 1, name: '脉冲调制', desc: '副武器与技能冷却 -10%；跳电 +1', fx: { cdr: 0.1, chain: 1 } },
  { id: 'e12', tag: 'elec', r: 3, name: '雷霆之怒', desc: '每次击杀都向 3 个敌人释放闪电；跳电 +1', fx: { killChain: true, chain: 1 }, locked: true },
  // 僚机
  { id: 'w1', tag: 'wing', r: 1, name: '僚机·壹号', desc: '召唤一架小坦克僚机跟随射击', fx: { wingmen: 1 } },
  { id: 'w2', tag: 'wing', r: 2, name: '僚机·贰号', desc: '再召唤一架僚机', fx: { wingmen: 1 } },
  { id: 'w3', tag: 'wing', r: 2, name: '火力同步', desc: '僚机继承你的主炮与弹道模块', fx: { wingInherit: true } },
  { id: 'w4', tag: 'wing', r: 1, name: '装甲僚机', desc: '僚机会拦截敌方子弹（视为抵消）', fx: { wingBlock: true } },
  { id: 'w5', tag: 'wing', r: 1, name: '指挥链路', desc: '僚机射速 +50%', fx: { wingRate: 0.5 } },
  { id: 'w6', tag: 'wing', r: 2, name: '援军信标', desc: '每场战斗开始时在身边部署一座自动炮塔', fx: { startTurret: true }, locked: true },
  { id: 'w7', tag: 'wing', r: 1, name: '僚机穿甲弹', desc: '僚机伤害 +40%', fx: { wingDmg: 0.4 } },
  { id: 'w8', tag: 'wing', r: 2, name: '僚机·叁号', desc: '再召唤一架僚机', fx: { wingmen: 1 } },
  { id: 'w9', tag: 'wing', r: 1, name: '战术数据链', desc: '僚机射速 +30%，伤害 +20%', fx: { wingRate: 0.3, wingDmg: 0.2 } },
  { id: 'w10', tag: 'wing', r: 2, name: '工程支援', desc: '开局部署炮塔；炮塔射速 +50%、耐久翻倍', fx: { startTurret: true, turretBoost: true } },
  { id: 'w11', tag: 'wing', r: 2, name: '护卫编队', desc: '僚机拦截子弹，射速 +25%', fx: { wingBlock: true, wingRate: 0.25 } },
  // 地形
  { id: 't1', tag: 'terra', r: 1, name: '碎片飞溅', desc: '击碎砖块溅射碎片，伤害附近敌人', fx: { shrapnel: true } },
  { id: 't2', tag: 'terra', r: 2, name: '冰面滑行', desc: '在冰面滑行时伤害翻倍', fx: { iceDouble: true } },
  { id: 't3', tag: 'terra', r: 1, name: '破墙专家', desc: '子弹可连续击穿 1 层砖墙，破坏范围更大', fx: { brickPierce: 1 } },
  { id: 't4', tag: 'terra', r: 1, name: '碾压履带', desc: '行进时碾碎砖墙（重型底盘自带）', fx: { crush: true } },
  { id: 't5', tag: 'terra', r: 1, name: '草丛伏击', desc: '从草丛中开火伤害 +50%', fx: { grassAmbush: 0.5 } },
  { id: 't6', tag: 'terra', r: 2, name: '滑冰大师', desc: '冰面移速 +40% 且可控转向', fx: { iceMaster: true } },
  { id: 't7', tag: 'terra', r: 2, name: '钢铁要塞', desc: '守家战基地外墙变为钢墙；工程车造钢墙', fx: { steelBase: true }, locked: true },
  { id: 't8', tag: 'terra', r: 1, name: '爆破专家', desc: '油桶爆炸不伤你，范围 +40%', fx: { barrelSafe: true } },
  { id: 't9', tag: 'terra', r: 1, name: '拾荒者', desc: '补给箱掉落翻倍', fx: { crateLoot: true } },
  { id: 't10', tag: 'terra', r: 2, name: '相位护盾', desc: '穿过传送门后获得 2 秒护盾', fx: { tpShield: true } },
  { id: 't11', tag: 'terra', r: 2, name: '工兵铲', desc: '每击碎一块砖回复 0.6 生命', fx: { brickHeal: 0.6 } },
  { id: 't12', tag: 'terra', r: 1, name: '稳固底盘', desc: '不受传送带推动与冰面打滑影响；移速 +6%', fx: { steady: true, speed: 0.06 } },
  // 对撞
  { id: 'c1', tag: 'clash', r: 1, name: '拦截回路', desc: '抵消敌方子弹时回复 2 点生命', fx: { cancelHeal: 2 } },
  { id: 'c2', tag: 'clash', r: 1, name: '动能回收', desc: '抵消子弹时副武器冷却 -0.6 秒', fx: { cancelCd: 0.6 } },
  { id: 'c3', tag: 'clash', r: 2, name: '重型弹头', desc: '子弹变大，可吞掉 1 发敌弹继续飞行', fx: { bigBullet: 1 } },
  { id: 'c4', tag: 'clash', r: 3, name: '吞噬核心', desc: '大号子弹无限吞弹，每吞一发伤害 +15%', fx: { bigBullet: 1, eatAll: true } },
  { id: 'c5', tag: 'clash', r: 2, name: '偏导装甲', desc: '受到子弹攻击时 15% 几率完全偏转', fx: { deflect: 0.15 } },
  { id: 'c6', tag: 'clash', r: 1, name: '对冲爆破', desc: '抵消子弹时产生小爆炸（10 伤害）', fx: { cancelBoom: 10 } },
  { id: 'c7', tag: 'clash', r: 2, name: '弹幕学习', desc: '每抵消 1 发子弹，本场伤害 +2%（上限 40%）', fx: { cancelStack: true }, locked: true },
  { id: 'c8', tag: 'clash', r: 1, name: '护盾充能', desc: '每抵消 10 发子弹获得 1.5 秒护盾', fx: { cancelShield: true } },
  { id: 'c9', tag: 'clash', r: 2, name: '反击回路', desc: '抵消时副武器冷却 -0.4 秒，回复 1 生命', fx: { cancelCd: 0.4, cancelHeal: 1 } },
  { id: 'c10', tag: 'clash', r: 1, name: '弹幕护甲', desc: '每抵消 1 发子弹获得 1 点护甲（上限 30）', fx: { cancelArmor: 1 } },
  { id: 'c11', tag: 'clash', r: 3, name: '镜像反射', desc: '被抵消的敌弹转化为你的子弹反射回去', fx: { cancelConvert: true }, locked: true },
  // 通用
  { id: 'g1', tag: 'gen', r: 1, name: '速射装填', desc: '主炮射速 +20%', fx: { fireRate: 0.2 } },
  { id: 'g2', tag: 'gen', r: 1, name: '穿甲弹芯', desc: '伤害 +25%', fx: { dmg: 0.25 } },
  { id: 'g3', tag: 'gen', r: 1, name: '强化履带', desc: '移动速度 +12%', fx: { speed: 0.12 } },
  { id: 'g4', tag: 'gen', r: 1, name: '复合装甲', desc: '最大生命 +25', fx: { hp: 25 } },
  { id: 'g5', tag: 'gen', r: 1, name: '赏金猎人', desc: '金币获取 +30%', fx: { gold: 0.3 } },
  { id: 'g6', tag: 'gen', r: 1, name: '战地维修', desc: '每场战斗结束回复 12 生命', fx: { postHeal: 12 } },
  { id: 'g7', tag: 'gen', r: 2, name: '双联装', desc: '标准炮/霰弹改为双管齐射', fx: { twin: true } },
  { id: 'g8', tag: 'gen', r: 1, name: '高速弹', desc: '子弹速度 +35%', fx: { bulletSpeed: 0.35 } },
  { id: 'g9', tag: 'gen', r: 2, name: '战术芯片', desc: '副武器与技能冷却 -25%', fx: { cdr: 0.25 }, locked: true },
  { id: 'g10', tag: 'gen', r: 1, name: '背水一战', desc: '生命低于 35% 时伤害 +35%', fx: { lowHp: 0.35 } },
  { id: 'g11', tag: 'gen', r: 1, name: '扩容油箱', desc: '最大生命 +15，移速 +6%', fx: { hp: 15, speed: 0.06 } },
  { id: 'g12', tag: 'gen', r: 2, name: '精准瞄具', desc: '12% 几率造成双倍暴击伤害', fx: { crit: 0.12 } },
  { id: 'g13', tag: 'gen', r: 1, name: '军需官', desc: '商店价格 -15%', fx: { shopDisc: 0.15 } },
  { id: 'g14', tag: 'gen', r: 2, name: '战场回收', desc: '每击毁一辆敌车回复 2 生命', fx: { killHeal: 2 } },
  { id: 'g15', tag: 'gen', r: 3, name: '超载引擎', desc: '射速 +25%，伤害 +15%，移速 +10%', fx: { fireRate: 0.25, dmg: 0.15, speed: 0.1 }, locked: true },
  // 诅咒模块（v4）：强力正面效果 + 明显代价；不计入套装，不进入普通奖池
  { id: 'x1', tag: 'curse', r: 4, name: '玻璃大炮', desc: '伤害 +60%；最大生命 -30%', fx: { dmg: 0.6, hpMul: -0.3 }, curse: true },
  { id: 'x2', tag: 'curse', r: 4, name: '狂战引擎', desc: '射速 +45%；受到伤害 +25%', fx: { fireRate: 0.45, dmgTakenMul: 0.25 }, curse: true },
  { id: 'x3', tag: 'curse', r: 4, name: '血之契约', desc: '每次击毁回复 4 生命；每秒流失 0.6 生命（不会致死）', fx: { killHeal: 4, bleed: 0.6 }, curse: true },
  { id: 'x4', tag: 'curse', r: 4, name: '贪婪之心', desc: '金币获取 +80%；敌人生命 +15%', fx: { gold: 0.8, enemyHpCurse: 0.15 }, curse: true },
  { id: 'x5', tag: 'curse', r: 4, name: '赌徒骰子', desc: '每发 20% 几率造成 3 倍伤害；8% 几率哑火', fx: { gamble: true }, curse: true },
  { id: 'x6', tag: 'curse', r: 4, name: '超频反应堆', desc: '技能与副武器冷却 -50%；每次使用副武器消耗 4 生命', fx: { cdr: 0.5, subHpCost: 4 }, curse: true },
  { id: 'x7', tag: 'curse', r: 4, name: '重炮过载', desc: '伤害 +40%，子弹变大可吞噬敌弹；移速 -18%', fx: { dmg: 0.4, bigBullet: 1, speed: -0.18 }, curse: true },
  { id: 'x8', tag: 'curse', r: 4, name: '亡命之徒', desc: '生命低于 50% 时伤害 +70%、射速 +30%；拾取维修包不再回血', fx: { desperado: true, noPickHeal: true }, curse: true },
];
const MOD_BY_ID = {}; { const cnt = {}; MODULES.forEach(m => { MOD_BY_ID[m.id] = m; m.icon = cnt[m.tag] = (cnt[m.tag] || 0); cnt[m.tag]++; }); }
// 图标精灵表：assets/ui/icons_<tag>.png（4×4）
const WEAPON_ICON_IDX = { standard: 0, shotgun: 1, laser: 2, grenade: 3, railgun: 4, flame: 5, tesla: 6, mine: 7, missile: 8, shield: 9, emp: 10, air: 11, drone: 12, repair: 13, decoy: 14, upgrade: 15 };
function iconHTML(sheet, idx, cls) { return `<i class="mi ${cls || ''}" style="background-image:url(assets/ui/icons_${sheet}.png);background-position:${(idx % 4) * 33.333}% ${Math.floor(idx / 4) * 33.333}%"></i>`; }
function imgIcon(id, cls) { return `<i class="mi one ${cls || ''}" style="background-image:url(assets/ui/mod/${id}.webp)"></i>`; }
function modIcon(m, cls) { return imgIcon(m.id, cls); }
function weaponIcon(id, cls) { return iconHTML('weapons', WEAPON_ICON_IDX[id] || 0, cls); }

const SETS = {
  bounce: { 3: { fx: { bounce: 1, bounceDmg: 0.2 }, desc: '反弹 +1，反弹伤害 +20%' }, 5: { fx: { infiniteBounce: true }, desc: '子弹 7 秒内不再消失，直到命中敌人为止（弹射增伤上限 4 倍）' } },
  fire:   { 3: { fx: { burnMult: 1 }, desc: '燃烧伤害翻倍' }, 5: { fx: { fireTrail: true }, desc: '子弹沿途留下火焰' } },
  elec:   { 3: { fx: { chainRange: 0.5, chainDmg: 0.3 }, desc: '跳电距离 +50%，跳电伤害 80%' }, 5: { fx: { killChain: true }, desc: '每次击杀都向 3 个敌人释放闪电' } },
  wing:   { 3: { fx: { wingmen: 1 }, desc: '额外 1 架僚机' }, 5: { fx: { wingDmg: 1, wingBlock: true }, desc: '僚机伤害翻倍并拦截子弹' } },
  terra:  { 3: { fx: { brickArmor: true }, desc: '每击碎 1 块砖获得 2 点护甲（上限 30）' }, 5: { fx: { brickBoom: true }, desc: '击碎的砖块 20% 几率爆炸' } },
  clash:  { 3: { fx: { cancelHeal: 3 }, desc: '抵消回血 +3' }, 5: { fx: { cancelConvert: true }, desc: '被抵消的敌弹转化为你的子弹反射回去' } },
};
// 7 件套：极致流派
const SETS7 = {
  bounce: { fx: { bounceDmg: 0.5, smartBounce: true }, desc: '反弹伤害 +50%，反弹自动寻敌' },
  fire:   { fx: { burn: 6, fireImmune: true, lavaWalk: true }, desc: '燃烧 +6/秒，免疫火焰与熔岩' },
  elec:   { fx: { chain: 2, auraZap: 12 }, desc: '跳电 +2，自带特斯拉力场' },
  wing:   { fx: { wingmen: 2, wingInherit: true }, desc: '额外 2 架僚机，僚机继承主炮' },
  terra:  { fx: { brickPierce: 2, brickHeal: 1 }, desc: '子弹穿透 2 层砖，碎砖回血 +1' },
  clash:  { fx: { cancelBoom: 20, cancelArmor: 2 }, desc: '对冲爆炸 +20，抵消护甲 +2' },
};
// 跨流派联动（两个流派各 2 件即激活）
const COMBOS = [
  { id: 'plasma', tags: ['fire', 'elec'], name: '等离子', fx: { burnBonus: 0.25, chainDmg: 0.2, plasmaBurst: true }, desc: '对燃烧敌人伤害 +25%；电弧击中燃烧中的敌人会引发等离子爆炸' },
  { id: 'prism', tags: ['bounce', 'elec'], name: '折射电弧', fx: { chain: 1, prismArc: true }, desc: '跳电 +1；子弹每次反弹都向附近敌人射出一道电弧' },
  { id: 'aegis', tags: ['bounce', 'clash'], name: '弹幕壁垒', fx: { deflect: 0.08, aegisReflect: 0.35 }, desc: '偏转 +8%；抵消敌弹时 35% 几率把它弹回去' },
  { id: 'legion', tags: ['wing', 'terra'], name: '堡垒军团', fx: { startTurret: true, legionRebuild: true }, desc: '开局炮塔；炮塔被毁 10 秒后自动重建' },
  { id: 'scorch', tags: ['fire', 'terra'], name: '焦土战术', fx: { brickFire: true, boomFire: true, scorchSlow: true }, desc: '碎砖与爆炸点燃地面；火焰中的敌人减速 35%' },
  { id: 'swarm', tags: ['wing', 'elec'], name: '电磁蜂群', fx: { wingRate: 0.3, swarmDrone: 0.25 }, desc: '僚机射速 +30%；击毁敌人 25% 几率放出一架 6 秒无人机' },
  { id: 'overload', tags: ['elec', 'clash'], name: '过载对冲', fx: { overload: true }, desc: '每次抵消敌弹，向附近 2 个敌人释放电弧' },
  { id: 'napalm', tags: ['fire', 'clash'], name: '凝固汽油', fx: { napalm: true }, desc: '抵消敌弹时在原地燃起一片火海' },
  { id: 'drill', tags: ['bounce', 'terra'], name: '钻地弹头', fx: { drill: true }, desc: '每次反弹后子弹可额外穿透 1 层砖墙' },
  { id: 'escortc', tags: ['wing', 'bounce'], name: '护航弹幕', fx: { wingBounce: true, wingBlock: true }, desc: '僚机子弹可反弹 1 次，僚机拦截子弹' },
  { id: 'ember', tags: ['wing', 'fire'], name: '烈焰僚机', fx: { wingBurn: true }, desc: '僚机子弹点燃敌人与地面' },
];
// 武器进化（v4）：主炮 +2 以上 且 对应流派 ≥2 件 → 进化
const EVOS = {
  standard: { tag: 'gen', name: '穿甲巨炮', desc: '子弹贯穿所有坦克并额外穿透 1 层砖，伤害 +35%', fx: { dmg: 0.35, evoPierce: true } },
  shotgun:  { tag: 'clash', name: '龙息霰弹', desc: '7 发弹丸，每发可吞噬 1 颗敌弹，命中点燃敌人', fx: { evoDragon: true } },
  laser:    { tag: 'bounce', name: '棱光矩阵', desc: '激光可反弹 3 次，伤害 +30%', fx: { evoPrism: true, dmg: 0.3 } },
  grenade:  { tag: 'terra', name: '地震榴弹', desc: '爆炸半径 +50%，可摧毁钢墙并震晕敌人 1 秒', fx: { evoQuake: true } },
  railgun:  { tag: 'elec', name: '歼星炮', desc: '命中的每个敌人再向 4 个目标跳电，冷却 -20%', fx: { evoStar: true } },
  flame:    { tag: 'fire', name: '地狱火龙', desc: '射程 +60%，燃烧可叠加 3 层，沿途留下火焰', fx: { evoHell: true } },
  tesla:    { tag: 'wing', name: '雷暴核心', desc: '跳跃 +3 次、射程 +30%，僚机也会放电', fx: { evoStorm: true } },
};
// 底盘技能升级（v4）：每个底盘 3 级
const ABILS = {
  light:    ['冲刺路径电击沿途敌人（18 伤害）', '冲刺后 1.5 秒射速 +60%', '冷却 -30%，冲刺无敌时间延长'],
  heavy:    ['冲锋结束时释放震荡波（半径 70，伤害 24）', '冲锋期间受到伤害 -60%', '冲锋可撞碎钢墙，冷却 -25%'],
  engineer: ['建造的墙改为钢墙', '炮塔上限 3 座，生命 +60%', '炮塔继承你的主炮与模块效果'],
  amphib:   ['潜行结束后的第一发造成 3 倍伤害', '潜行期间每秒回复 4 生命', '潜行时长 3→5 秒，冷却 -25%'],
};
// 可选目标（v4）
const OBJECTIVES = {
  speed:   { name: '闪电战', desc: s => `${s} 秒内获胜` },
  nohit:   { name: '毫发无伤', desc: () => '受到伤害不超过最大生命的 20%' },
  streak:  { name: '连杀大师', desc: () => '达成 8 连杀' },
  bricks:  { name: '拆迁队', desc: () => '击碎 30 块砖' },
  cancel:  { name: '弹幕克星', desc: () => '抵消 10 发敌弹' },
  base:    { name: '固若金汤', desc: () => '基地不受任何损伤' },
  barrels: { name: '爆破专家', desc: () => '引爆 3 个油桶' },
  truck:   { name: '完好送达', desc: () => '补给车剩余生命 ≥ 70%' },
};

const ENEMIES = {
  normal:   { name: '普通坦克', sprite: 'en_normal', hp: 20, speed: 62, cd: 1.7, bs: 260, dmg: 10, gold: 3, desc: '经典步兵坦克。' },
  fast:     { name: '快速坦克', sprite: 'en_fast', hp: 10, speed: 125, cd: 1.5, bs: 300, dmg: 8, gold: 3, desc: '高速突击，血量低。' },
  heavy:    { name: '重甲坦克', sprite: 'en_heavy', hp: 64, speed: 45, cd: 1.9, bs: 260, dmg: 14, gold: 6, armor: 0.25, desc: '厚重装甲，减免 25% 伤害。' },
  rapid:    { name: '速射坦克', sprite: 'en_rapid', hp: 22, speed: 58, cd: 1.6, bs: 330, dmg: 7, gold: 4, burst: 3, desc: '加特林三连发。' },
  bomber:   { name: '自爆车', sprite: 'en_bomber', hp: 12, speed: 120, cd: 99, bs: 0, dmg: 28, gold: 3, ai: 'bomber', scale: 0.82, desc: '冲脸自爆，逼你走位。' },
  shield:   { name: '盾卫', sprite: 'en_shield', hp: 34, speed: 52, cd: 2.0, bs: 260, dmg: 10, gold: 6, front: true, desc: '正面无敌，必须绕后或用弹射。' },
  engineer: { name: '工兵', sprite: 'en_engineer', hp: 24, speed: 60, cd: 2.2, bs: 240, dmg: 8, gold: 5, ai: 'engineer', desc: '修复敌方的墙，拆你基地的墙。' },
  miner:    { name: '布雷车', sprite: 'en_miner', hp: 26, speed: 66, cd: 2.4, bs: 240, dmg: 8, gold: 5, ai: 'miner', desc: '沿途布置地雷。' },
  sniper:   { name: '狙击车', sprite: 'en_sniper', hp: 18, speed: 55, cd: 3.4, bs: 900, dmg: 24, gold: 6, ai: 'sniper', desc: '开火前出现红色预警线。' },
  repair:   { name: '维修车', sprite: 'en_repair', hp: 30, speed: 64, cd: 99, bs: 0, dmg: 0, gold: 7, ai: 'repair', desc: '为友军回血，需要优先击杀。' },
  stealth:  { name: '隐形车', sprite: 'en_stealth', hp: 22, speed: 70, cd: 1.8, bs: 300, dmg: 11, gold: 6, ai: 'stealth', desc: '只在开火时现形。' },
  flamer:   { name: '喷火车', sprite: 'en_flamer', hp: 34, speed: 70, cd: 2.4, bs: 0, dmg: 16, gold: 5, ai: 'flamer', desc: '贴近后喷出火舌并点燃地面，别让它靠近。' },
  mortar:   { name: '迫击炮车', sprite: 'en_mortar', hp: 30, speed: 44, cd: 3.4, bs: 0, dmg: 20, gold: 6, ai: 'mortar', desc: '越墙抛射炮弹，落点有红圈预警。' },
  carrier:  { name: '运兵车', sprite: 'en_carrier', hp: 90, speed: 40, cd: 5.5, bs: 0, dmg: 0, gold: 10, ai: 'carrier', scale: 1.15, armor: 0.15, desc: '皮糙肉厚，不断放出小坦克。' },
  tesla:    { name: '电塔车', sprite: 'en_tesla', hp: 40, speed: 50, cd: 3.0, bs: 0, dmg: 13, gold: 7, ai: 'tesla', desc: '蓄能后对 3.5 格内目标放电，无视墙体。' },
};
const ZONE_POOLS = [
  ['normal', 'normal', 'fast', 'heavy', 'rapid', 'rapid', 'bomber', 'shield', 'flamer', 'miner'],
  ['normal', 'fast', 'heavy', 'rapid', 'bomber', 'shield', 'engineer', 'miner', 'sniper', 'flamer', 'mortar', 'carrier'],
  ['normal', 'fast', 'heavy', 'rapid', 'bomber', 'shield', 'engineer', 'miner', 'sniper', 'repair', 'stealth', 'stealth', 'flamer', 'mortar', 'carrier', 'tesla', 'tesla'],
];
const AFFIXES = {
  split:  { name: '分裂', color: '#7dffb0', desc: '死亡时分裂为两辆快速坦克' },
  berserk:{ name: '狂暴', color: '#ff4b4b', desc: '移速与射速 +50%' },
  shield: { name: '护盾', color: '#58c8ff', desc: '带有可再生护盾' },
  flame:  { name: '死后留火', color: '#ff9a2f', desc: '死亡时留下大片火焰' },
  tough:  { name: '坚韧', color: '#e8e8e8', desc: '生命值翻倍' },
  frost:  { name: '冰霜', color: '#9ee8ff', desc: '子弹命中使你减速 1.5 秒' },
  blink:  { name: '闪烁', color: '#d38cff', desc: '每隔几秒短距离瞬移' },
  regen:  { name: '再生', color: '#6dff9b', desc: '脱战 2 秒后快速回血' },
  reflect:{ name: '反击', color: '#ffd04a', desc: '受击时有几率朝你反击一发' },
};
const BOSSES = {
  mole:  { name: '钻地者「鼹鼠」', sprite: 'boss_mole', hp: 520, desc: '从地下钻出，把战场挖得千疮百孔，掩体越打越少。' },
  train: { name: '装甲列车「铁轨女皇」', sprite: 'boss_train', hp: 360, desc: '沿四周轨道环行，每节车厢是不同武器，需逐节击破。' },
  hive:  { name: '要塞「蜂巢」', sprite: 'boss_hive', hp: 560, desc: '固定堡垒，不断生产小坦克；先拆炮塔，再打核心。' },
  ghost: { name: '镜像「幽灵」', sprite: null, hp: 220, desc: '复制你当前整套构筑来打你，构筑越强它越强。' },
  eagle: { name: '最终要塞「鹰巢」', sprite: 'base_eagle', hp: 700, desc: '轮到你进攻敌方老鹰基地：自修复钢墙、全屏弹幕，最终站起化为机甲。' },
};
const ZONES = [
  { name: '锈蚀荒原', boss: 'mole', tint: 'rgba(120,80,40,0.10)', mix: { brick: 0.55, steel: 0.08, water: 0.1, grass: 0.2, ice: 0.04 } },
  { name: '冰封铁道', boss: 'train', tint: 'rgba(80,140,220,0.12)', mix: { brick: 0.4, steel: 0.12, water: 0.14, grass: 0.1, ice: 0.25 } },
  { name: '熔火要塞', boss: 'hive', tint: 'rgba(220,60,20,0.12)', mix: { brick: 0.45, steel: 0.18, water: 0.06, grass: 0.16, ice: 0.06 } },
];
const NODE_TYPES = {
  battle: { name: '歼灭战', icon: 'node_battle', desc: '清光所有敌人' },
  defend: { name: '守家战', icon: 'node_defend', desc: '保护基地撑过若干波' },
  elite:  { name: '精英战', icon: 'node_elite', desc: '带词缀的强敌，掉稀有模块' },
  escort: { name: '护送/夺取', icon: 'node_escort', desc: '护送补给车，或抢占据点' },
  capture: { name: '夺取据点', icon: 'node_capture', desc: '抢占并守住中央据点' },
  shop:   { name: '商店', icon: 'node_shop', desc: '买模块、修车、删模块' },
  event:  { name: '随机事件', icon: 'node_event', desc: '文字抉择，风险与收益' },
  ghost:  { name: '幽灵信号', icon: 'node_ghost', desc: '镜像「幽灵」出没，击败可得史诗模块' },
  rest:   { name: '补给营地', icon: 'node_rest', desc: '休整、改装或训练，三选一' },
  treasure: { name: '军火库', icon: 'node_treasure', desc: '无人看守的军火库：挑一件好货并拿走金币' },
  boss:   { name: 'BOSS', icon: 'node_boss', desc: '战区守关' },
  final:  { name: '鹰巢', icon: 'node_eagle', desc: '最终决战：进攻敌方鹰巢' },
};

const RANKS = [
  { name: '列兵', rule: '标准难度' },
  { name: '下士', rule: '敌人生命 +15%' },
  { name: '中士', rule: '商店价格 +20%' },
  { name: '上士', rule: '精英额外获得 1 条词缀' },
  { name: '少尉', rule: '敌方子弹速度 +15%' },
  { name: '中尉', rule: '初始生命 -15%' },
  { name: '上尉', rule: '每场敌人数量 +20%' },
  { name: '少校', rule: 'BOSS 生命 +25%' },
  { name: '中校', rule: '金币获取 -20%' },
  { name: '上校', rule: '敌人射速 +20%' },
  { name: '将军', rule: '你受到的伤害 +25%' },
];
function rankMods(r) {
  return {
    enemyHp: r >= 1 ? 1.15 : 1, shopPrice: r >= 2 ? 1.2 : 1, eliteAffix: r >= 3 ? 1 : 0,
    bulletSpeed: r >= 4 ? 1.15 : 1, startHp: r >= 5 ? 0.85 : 1, enemyCount: r >= 6 ? 1.2 : 1,
    bossHp: r >= 7 ? 1.25 : 1, gold: r >= 8 ? 0.8 : 1, fireRate: r >= 9 ? 1.2 : 1, dmgTaken: r >= 10 ? 1.25 : 1,
  };
}

// 随机事件：每个选项 effect(run) 返回结果文本
const EVENTS = [
  { id: 'armory', img: 'ev/armory', title: '废弃军火库', text: '一座被遗弃的军火库，货架上还躺着一门保养完好的武器。但警报器似乎还连着电……',
    choices: [
      { t: '拿走武器（下一战敌人加倍）', f: r => { const w = Run.randomWeaponReward(); Run.applyWeapon(w); r.flags.double = true; return `获得【${w.kind === 'main' ? MAINS[w.id].name : SUBS[w.id].name}】，警报大作，下一战敌人加倍！`; } },
      { t: '只搜刮弹药箱（+35 金币）', f: r => { Run.addGold(35); return '你带走了一些可以变卖的弹药。'; } },
    ] },
  { id: 'hospital', img: 'ev/hospital', title: '野战医院', text: '帐篷里的医疗兵向你招手：「车子破成这样还开？」',
    choices: [
      { t: '免费修理（回复 35% 生命）', f: r => { Run.heal(Math.round(Run.maxHp() * 0.35)); return '装甲板被焊上了新补丁。'; } },
      { t: '支付 40 金币全面翻修', cond: r => r.gold >= 40, f: r => { r.gold -= 40; Run.heal(9999); return '焕然一新！'; } },
    ] },
  { id: 'minefield', img: 'ev/minefield', title: '雷区', text: '前方是一片标记模糊的雷区，绕路需要额外燃料。',
    choices: [
      { t: '强行通过（-20 生命，+60 金币战利品）', f: r => { Run.hurt(20); Run.addGold(60); return '轰！但你在雷区里捡到了别人的遗产。'; } },
      { t: '绕路（-15 金币）', f: r => { r.gold = Math.max(0, r.gold - 15); return '你安全地绕过了雷区。'; } },
    ] },
  { id: 'merchant', img: 'ev/merchant', title: '神秘商人', text: '一个戴着防毒面具的人低声说：「用你的装甲换点好东西？」',
    choices: [
      { t: '最大生命 -15，换一个稀有模块', f: r => { r.maxHpBonus -= 15; r.hp = Math.min(r.hp, Run.maxHp()); const m = Run.randomModule(2); Run.addModule(m.id); return `获得【${m.name}】。`; } },
      { t: '拒绝', f: r => '他耸耸肩，消失在烟雾中。' },
    ] },
  { id: 'salvage', img: 'ev/salvage', title: '残骸回收', text: '一辆友军坦克的残骸，还有些零件可以拆。',
    choices: [
      { t: '拆零件（随机普通模块）', f: r => { const m = Run.randomModule(1); Run.addModule(m.id); return `获得【${m.name}】。`; } },
      { t: '变卖废铁（+45 金币）', f: r => { Run.addGold(45); return '废铁也是钱。'; } },
    ] },
  { id: 'blackmarket', img: 'ev/blackmarket', title: '黑市改装', text: '改装师盯着你的车：「拆一个旧模块，我给你装两个同系的新货。」',
    choices: [
      { t: '随机移除 1 个模块，获得 2 个同流派模块', cond: r => r.modules.length > 0, f: r => {
        const i = Run.rng.int(0, r.modules.length - 1); const old = MOD_BY_ID[r.modules[i]]; r.modules.splice(i, 1);
        const a = Run.randomModule(0, old.tag), b = Run.randomModule(0, old.tag); Run.addModule(a.id); Run.addModule(b.id);
        return `失去【${old.name}】，获得【${a.name}】【${b.name}】。`; } },
      { t: '离开', f: r => '改装师继续打磨他的扳手。' },
    ] },
  { id: 'storm', img: 'ev/storm', title: '电磁风暴', text: '天空被紫色闪电撕开，车载电子系统嗡嗡作响。',
    choices: [
      { t: '吸收能量（获得电磁模块，最大生命 -10）', f: r => { r.maxHpBonus -= 10; r.hp = Math.min(r.hp, Run.maxHp()); const m = Run.randomModule(0, 'elec'); Run.addModule(m.id); return `获得【${m.name}】。`; } },
      { t: '找掩体躲避', f: r => '风暴过去了，什么也没发生。' },
    ] },
  { id: 'defector', img: 'ev/defector', title: '投诚的工兵', text: '一名敌方工兵举着白旗：「带我走，我会修僚机！」',
    choices: [
      { t: '收留他（获得僚机模块）', f: r => { const m = Run.randomModule(0, 'wing'); Run.addModule(m.id); return `获得【${m.name}】。`; } },
      { t: '收下他的赎金（+70 金币）', f: r => { Run.addGold(70); return '他把全部积蓄塞给了你。'; } },
    ] },
  { id: 'gamble', img: 'ev/gamble', title: '战地赌局', text: '几个老兵在弹药箱上掷骰子：「赌一把？」',
    choices: [
      { t: '押上一半金币（50% 翻倍）', cond: r => r.gold >= 10, f: r => { const h = Math.floor(r.gold / 2); if (Run.rng.chance(0.5)) { r.gold += h; return `赢了！+${h} 金币`; } r.gold -= h; return `输了… -${h} 金币`; } },
      { t: '看看就好', f: r => '你决定把钱留给更重要的东西。' },
    ] },
  { id: 'glacier', img: 'ev/glacier', title: '冰原', text: '前方是一整片冰原，滑得像镜子。',
    choices: [
      { t: '研究冰面战术（获得地形模块，下一战遍地是冰）', f: r => { const m = Run.randomModule(0, 'terra'); Run.addModule(m.id); r.flags.ice = true; return `获得【${m.name}】。`; } },
      { t: '绕开冰原（-10 生命）', f: r => { Run.hurt(10); return '你在山路上颠簸了很久。'; } },
    ] },
  { id: 'blueprint', img: 'ev/blueprint', title: '遗落的蓝图', text: '一个烧焦的公文包里，夹着一份机密蓝图。',
    choices: [
      { t: '带回基地研究（解锁一张蓝图）', f: r => { const u = Meta.unlockRandomBlueprint(); return u ? `蓝图解锁：【${u}】，将进入之后的卡池！` : '蓝图已全部解锁，换成了 50 金币。' + (Run.addGold(50), ''); } },
      { t: '当场拆解（随机模块）', f: r => { const m = Run.randomModule(0); Run.addModule(m.id); return `获得【${m.name}】。`; } },
    ] },
  { id: 'fuel', img: 'ev/fuel', title: '燃料库', text: '满满一仓库的燃料桶，一点就着。',
    choices: [
      { t: '装上燃烧弹（获得燃烧模块）', f: r => { const m = Run.randomModule(0, 'fire'); Run.addModule(m.id); return `获得【${m.name}】。`; } },
      { t: '引爆仓库（下一战敌人数量减半）', f: r => { r.flags.half = true; return '远处的敌军营地陷入火海。'; } },
    ] },
  { id: 'radio', img: 'ev/radio', title: '失联电台', text: '废墟里一台军用电台还在沙沙作响，频道里断断续续传来友军的呼号。',
    choices: [
      { t: '修好电台呼叫空投（稀有模块，下一战敌人加倍）', f: r => { const m = Run.randomModule(2); Run.addModule(m.id); r.flags.double = true; return `空投箱里是【${m.name}】，但敌军也截获了信号！`; } },
      { t: '拆下线圈（获得电磁模块）', f: r => { const m = Run.randomModule(0, 'elec'); Run.addModule(m.id); return `获得【${m.name}】。`; } },
    ] },
  { id: 'bridge', img: 'ev/bridge', title: '断桥', text: '钢桁架桥从中间断开，下方是湍急的河水。对岸隐约能看到一座补给站。',
    choices: [
      { t: '全速飞跃（50%：+80 金币；否则 -25 生命）', f: r => { if (Run.rng.chance(0.5)) { Run.addGold(80); return '履带在半空中划出弧线——成功着陆！补给站归你了。'; } Run.hurt(25); return '差了半个车身……你狼狈地从河里爬了上来。'; } },
      { t: '花 20 金币搭便桥（获得地形模块）', cond: r => r.gold >= 20, f: r => { r.gold -= 20; const m = Run.randomModule(0, 'terra'); Run.addModule(m.id); return `工兵手艺学到了：【${m.name}】。`; } },
    ] },
  { id: 'refugees', img: 'ev/refugees', title: '难民车队', text: '一支难民车队在雨中艰难前行，领头的老人向你的坦克挥手。',
    choices: [
      { t: '分出补给（-30 金币，最大生命 +10 并回复 30%）', cond: r => r.gold >= 30, f: r => { r.gold -= 30; r.maxHpBonus += 10; Run.heal(Math.round(Run.maxHp() * 0.3)); return '孩子们往你的炮管上系了一条红布。你感觉装甲更结实了。'; } },
      { t: '征用卡车零件（+50 金币，最大生命 -5）', f: r => { Run.addGold(50); r.maxHpBonus -= 5; r.hp = Math.min(r.hp, Run.maxHp()); return '零件换来了金币，但车组成员一路都很沉默。'; } },
    ] },
  { id: 'ammo_truck', img: 'ev/ammo_truck', title: '翻倒的弹药车', text: '一辆弹药车翻在路边，散落的箱子里装着崭新的炮管与改装件。',
    choices: [
      { t: '改装主炮（主炮升级 +1）', cond: r => (r.wlv.main || 0) < WEAPON_MAX_LV, f: r => { Run.upgradeWeapon('main'); return `主炮【${MAINS[r.main].name}】升级到 +${r.wlv.main}！`; } },
      { t: '改装副武器（副武器升级 +1）', cond: r => (r.wlv.sub || 0) < WEAPON_MAX_LV, f: r => { Run.upgradeWeapon('sub'); return `副武器【${SUBS[r.sub].name}】升级到 +${r.wlv.sub}！`; } },
      { t: '搬走弹药变卖（+40 金币）', f: r => { Run.addGold(40); return '黑市商人会喜欢这批货的。'; } },
    ] },
  { id: 'shrine', img: 'ev/shrine', title: '无名英雄碑', text: '山顶上立着一座无名英雄纪念碑，碑前摆着锈蚀的头盔和一枚闪亮的勋章。',
    choices: [
      { t: '默哀致敬（回复 25% 生命）', f: r => { Run.heal(Math.round(Run.maxHp() * 0.25)); return '夕阳下，车组成员们静静敬礼。你们重新振作起来。'; } },
      { t: '取走勋章（获得史诗模块，最大生命 -20）', f: r => { r.maxHpBonus -= 20; r.hp = Math.min(r.hp, Run.maxHp()); const m = Run.randomModule(3); Run.addModule(m.id); return `勋章背面刻着一份设计图：【${m.name}】。只是心里有些沉重。`; } },
    ] },
  { id: 'lab', img: 'ev/lab', title: '废弃实验室', text: '绿色培养罐还在发光，工作台上放着一台奇怪的原型引擎。',
    choices: [
      { t: '装上原型引擎（随机 2 个模块，最大生命 -15）', f: r => { r.maxHpBonus -= 15; r.hp = Math.min(r.hp, Run.maxHp()); const a = Run.randomModule(1); Run.addModule(a.id); const b = Run.randomModule(1); Run.addModule(b.id); return `引擎轰鸣！获得【${a.name}】【${b.name}】，但车体被辐射腐蚀了。`; } },
      { t: '带走研究资料（解锁一张蓝图）', f: r => { const u = Meta.unlockRandomBlueprint(); if (u) return `蓝图解锁：【${u}】！`; Run.addGold(50); return '资料都已掌握，换成了 50 金币。'; } },
    ] },
  { id: 'sandstorm', img: 'ev/sandstorm', title: '沙暴', text: '一堵数百米高的沙墙正在逼近，能见度迅速归零。',
    choices: [
      { t: '借沙暴掩护突进（-15 生命，下一战敌人减半）', f: r => { Run.hurt(15); r.flags.half = true; return '你从沙暴中杀出，敌军前哨被打了个措手不及。'; } },
      { t: '原地扎营（回复 15% 生命）', f: r => { Run.heal(Math.round(Run.maxHp() * 0.15)); return '你们在坦克里挤了一夜，顺便修了修履带。'; } },
    ] },
  { id: 'prisoners', img: 'ev/prisoners', title: '战俘营', text: '探照灯扫过铁丝网，营房里关着一群被俘的坦克兵。',
    choices: [
      { t: '强行破营（获得 2 个僚机模块，下一战敌人加倍）', f: r => { const a = Run.randomModule(0, 'wing'); Run.addModule(a.id); const b = Run.randomModule(0, 'wing'); Run.addModule(b.id); r.flags.double = true; return `获救的车组加入了你：【${a.name}】【${b.name}】！追兵正在赶来……`; } },
      { t: '贿赂看守（-50 金币，获得 1 个僚机模块）', cond: r => r.gold >= 50, f: r => { r.gold -= 50; const m = Run.randomModule(0, 'wing'); Run.addModule(m.id); return `悄无声息地带走了一组车组：【${m.name}】。`; } },
    ] },
  { id: 'dealer', img: 'ev/dealer', title: '军火掮客', text: '雨夜小巷，一个戴墨镜的男人打开手提箱：「好货，不讲价。」',
    choices: [
      { t: '买下史诗模块（-120 金币）', cond: r => r.gold >= 120, f: r => { r.gold -= 120; const m = Run.randomModule(3); Run.addModule(m.id); return `箱子里躺着【${m.name}】。物有所值。`; } },
      { t: '卖给他一个模块（随机失去 1 个，+100 金币）', cond: r => r.modules.length > 0, f: r => { const i = Run.rng.int(0, r.modules.length - 1); const old = MOD_BY_ID[r.modules[i]]; Run.removeModule(old.id); Run.addGold(100); return `【${old.name}】换来了 100 金币。`; } },
      { t: '转身离开', f: r => '「下次见。」他的声音消失在雨里。' },
    ] },
  { id: 'oil', img: 'ev/oil', title: '燃烧的油田', text: '整片油田陷入火海，热浪扭曲了空气。敌军的输油管道就在不远处。',
    choices: [
      { t: '引燃输油管（获得燃烧模块，下一战出现熔岩）', f: r => { const m = Run.randomModule(0, 'fire'); Run.addModule(m.id); r.flags.lava = true; return `获得【${m.name}】。下一处战场将被熔岩吞没！`; } },
      { t: '偷运原油（+55 金币）', f: r => { Run.addGold(55); return '几桶原油换来了一笔好价钱。'; } },
    ] },
  { id: 'satellite', img: 'ev/satellite', title: '坠毁卫星', text: '一颗军用卫星坠落在陨坑里，蓝色的核心还在脉动。',
    choices: [
      { t: '回收能量核心（获得电磁或弹射模块）', f: r => { const m = Run.randomModule(0, Run.rng.chance(0.5) ? 'elec' : 'bounce'); Run.addModule(m.id); return `获得【${m.name}】。`; } },
      { t: '回收制导芯片（副武器升级 +1）', cond: r => (r.wlv.sub || 0) < WEAPON_MAX_LV, f: r => { Run.upgradeWeapon('sub'); return `副武器【${SUBS[r.sub].name}】升级到 +${r.wlv.sub}！`; } },
    ] },
  { id: 'veteran', img: 'ev/veteran', title: '老兵指点', text: '篝火边，一位戴眼罩的老兵在地上画着作战图：「小子，想学点什么？」',
    choices: [
      { t: '学弹道（获得弹射模块）', f: r => { const m = Run.randomModule(0, 'bounce'); Run.addModule(m.id); return `「打不中就让它拐弯。」获得【${m.name}】。`; } },
      { t: '学维修（最大生命 +15）', f: r => { r.maxHpBonus += 15; r.hp += 15; return '「装甲是用汗水焊出来的。」最大生命 +15。'; } },
      { t: '学射击（主炮升级 +1）', cond: r => (r.wlv.main || 0) < WEAPON_MAX_LV, f: r => { Run.upgradeWeapon('main'); return `「三点一线，屏住呼吸。」主炮升级到 +${r.wlv.main}。`; } },
    ] },
  { id: 'tunnel', img: 'ev/tunnel', title: '隐秘隧道', text: '山脚下有一条废弃的矿道，铁轨一直延伸进黑暗中。',
    choices: [
      { t: '穿越隧道抄近路（+40 金币，回复 10% 生命）', f: r => { Run.addGold(40); Run.heal(Math.round(Run.maxHp() * 0.1)); return '你在隧道里找到了一个遗落的补给箱。'; } },
      { t: '深入探索（随机模块，-12 生命）', f: r => { Run.hurt(12); const m = Run.randomModule(1); Run.addModule(m.id); return `塌方砸坏了装甲，但你挖出了【${m.name}】。`; } },
    ] },
  { id: 'ice_cave', img: 'ev/ice_cave', title: '冰窟宝藏', text: '晶莹的冰窟深处，一只宝箱和一辆老坦克一起被封在冰层里。',
    choices: [
      { t: '凿开冰层（-20 生命，稀有模块 + 30 金币）', f: r => { Run.hurt(20); const m = Run.randomModule(2); Run.addModule(m.id); Run.addGold(30); return `冰块崩落砸中了你，但宝箱里有【${m.name}】和 30 金币。`; } },
      { t: '研究冰面（获得地形模块，下一战遍地是冰）', f: r => { const m = Run.randomModule(0, 'terra'); Run.addModule(m.id); r.flags.ice = true; return `获得【${m.name}】。`; } },
    ] },
];

// ===== 成就 =====
// check(d, ctx) => bool；reward: [列表, id] 解锁内容
const ACHIEVEMENTS = [
  { id: 'first', name: '初次击毁', desc: '击毁第 1 辆敌车', check: d => d.totalKills >= 1 },
  { id: 'kill100', name: '百战老兵', desc: '累计击毁 100 辆敌车', check: d => d.totalKills >= 100, reward: ['unlockedMain', 'flame'] },
  { id: 'kill500', name: '钢铁洪流', desc: '累计击毁 500 辆敌车', check: d => d.totalKills >= 500 },
  { id: 'elite25', name: '精英猎手', desc: '累计击杀 25 个精英敌人', check: d => (d.stats.elites || 0) >= 25, reward: ['unlockedMain', 'tesla'] },
  { id: 'mole', name: '掘地三尺', desc: '击败「鼹鼠」', check: d => d.bossKills.mole > 0 },
  { id: 'train', name: '脱轨', desc: '击败「铁轨女皇」', check: d => d.bossKills.train > 0 },
  { id: 'hive', name: '捅马蜂窝', desc: '击败「蜂巢」', check: d => d.bossKills.hive > 0 },
  { id: 'ghost', name: '战胜自己', desc: '击败镜像「幽灵」', check: d => d.bossKills.ghost > 0 },
  { id: 'eagle', name: '鹰巢陷落', desc: '通关一次', check: d => d.wins > 0 },
  { id: 'set5', name: '流派大师', desc: '一局内集齐任意流派 5 件套', check: (d, c) => (d.stats.set5 || 0) > 0, reward: ['unlockedSub', 'drone'] },
  { id: 'set7', name: '极致流派', desc: '一局内集齐任意流派 7 件套', check: d => (d.stats.set7 || 0) > 0 },
  { id: 'combo', name: '融会贯通', desc: '激活一个跨流派联动', check: d => (d.stats.combo || 0) > 0 },
  { id: 'cancel200', name: '弹幕克星', desc: '累计抵消 200 发子弹', check: d => (d.stats.cancels || 0) >= 200, reward: ['unlockedSub', 'decoy'] },
  { id: 'crates', name: '拆箱狂人', desc: '累计打开 30 个补给箱', check: d => (d.stats.crates || 0) >= 30 },
  { id: 'barrels', name: '爆破鬼才', desc: '累计引爆 20 个油桶', check: d => (d.stats.barrels || 0) >= 20 },
  { id: 'events10', name: '见多识广', desc: '经历 10 种不同的事件', check: d => Object.keys(d.codex.events).length >= 10 },
  { id: 'eventsAll', name: '传奇旅者', desc: '经历全部事件', check: d => Object.keys(d.codex.events).length >= EVENTS.length },
  { id: 'rich', name: '富可敌国', desc: '一局内同时持有 400 金币', check: (d, c) => c && c.gold >= 400 },
  { id: 'mod20', name: '收藏家', desc: '图鉴收录 20 种模块', check: d => Object.keys(d.codex.modules).length >= 20 },
  { id: 'mod60', name: '博物馆长', desc: '图鉴收录 60 种模块', check: d => Object.keys(d.codex.modules).length >= 60 },
  { id: 'defend5', name: '铜墙铁壁', desc: '赢下 5 场守家战', check: d => d.defendWins >= 5 },
  { id: 'flawless', name: '毫发无伤', desc: '不受伤击败任意 BOSS', check: d => (d.stats.flawless || 0) > 0 },
  { id: 'upgrade3', name: '满级改装', desc: '把一件武器升到 +3', check: (d, c) => c && c.maxWlv >= 3 },
  { id: 'rank3', name: '晋升军官', desc: '解锁军衔「上士」', check: d => d.maxRank >= 3 },
];
