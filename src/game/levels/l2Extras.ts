import type { LevelExtras } from './extras'

/**
 * 第二幕 · 锈蚀铁城 — 扩展脚本数据(见 extras.ts 头注释的兼容扩展说明)。
 * 配色:酸雨青黑 #0E2A30 / 铁青汽灯 #2EC4B6 / 锈橙结构 #C65B21,雨幕 12° 斜线。
 * 环境叙事:停摆的锻造圣城——悬空巨齿轮挂着未完成的兵器;墙上涂鸦「心在哪里?」(薇丝伏笔)。
 */
export const L2_EXTRAS: LevelExtras = {
  levelId: 'l2',
  introNarration: '铁城的心脏停了很多年。小心那个会跳舞的姑娘,她比谁都想要一颗真的心。',
  objective: '穿过酸雨铁城,攀上锻炉大厅,击败机关剑姬·薇丝,让齿轮重新转动。',
  zones: [
    { id: 'A', name: '入城', x0: 0, x1: 800, note: '雨幕城门;翻滚教学;烬奴陪练' },
    { id: 'B', name: '巷道战', x0: 800, x1: 1900, note: '影刃刺客首次登场(单独教学)+ 掷火者' },
    { id: 'C', name: '薪火龛', x0: 1900, x1: 2100, note: '龛 #1;旁白「齿轮停了,雨还在下。」' },
    { id: 'D', name: '垂直区', x0: 2100, x1: 3400, note: '多层平台攀爬 + 蒸汽喷口×3 + 移动平台;顶部烬晶×3' },
    { id: 'E', name: '天桥战', x0: 3400, x1: 4700, note: '刺客×2 + 怨烛妖×2(首登场);假墙 x≈4400 桥底' },
    { id: 'F', name: '精英守门', x0: 4700, x1: 5600, note: '精英铁卫+刺客;门后龛 #2(x5600)+烬药' },
    { id: 'G', name: 'Boss', x0: 5800, x1: 7200, note: '锻炉大厅;薇丝 x6200 触发' },
  ],
  signs: [
    { x: 300, y: 420, text: 'Shift 翻滚 · 有无敌帧' },
    { x: 900, y: 420, text: '小心紫影的突进' },
    { x: 2150, y: 380, text: '听嘶声,躲蒸汽' },
  ],
  hazards: [
    {
      kind: 'steam_vent',
      x: 2290,
      y: 480,
      period: 2.4,
      activeSec: 0.6,
      warnSec: 0.4,
      damage: 8,
      note: '喷前 0.4s 嘶声预警',
    },
    {
      kind: 'steam_vent',
      x: 2620,
      y: 316,
      period: 2.4,
      activeSec: 0.6,
      warnSec: 0.4,
      damage: 8,
    },
    {
      kind: 'steam_vent',
      x: 3100,
      y: 480,
      period: 2.4,
      activeSec: 0.6,
      warnSec: 0.4,
      damage: 8,
    },
    {
      kind: 'moving_platform',
      x: 2750,
      y: 300,
      w: 140,
      h: 14,
      axis: 'x',
      range: 240,
      speed: 80,
      note: '水平往复;LevelData.platforms 中的同位置平台为行程中点静态等价物',
    },
  ],
  fakeWalls: [
    {
      x: 4400,
      y: 400,
      w: 24,
      h: 80,
      hitsToBreak: 2,
      reward: '生命余烬(HP 上限 +10)',
      note: '桥底;墙面有锈迹裂纹提示',
    },
  ],
  gates: [
    { x: 4800, triggerX: 4850, opensWhen: '击败精英铁卫与协防刺客', note: 'F 区守门闸' },
  ],
  candles: [],
  ambience: {
    palette: {
      sky: '#0E2A30',
      silhouetteFar: '#0B1F24',
      silhouetteMid: '#14353B',
      accent: '#2EC4B6',
      accent2: '#C65B21',
    },
    particles: { kind: 'rain', ratePerSec: 60, angleDeg: 12 },
    farLayerBreath: true,
    lightning: true,
    wetReflection: true,
  },
  bossScript: {
    triggerX: 6200,
    gateX: 5850,
    bossId: 'vess',
    bossName: '机关剑姬 · 薇丝',
    introTitle: '灭烬使徒 · 其二',
    introLine: '她数得出齿轮的齿数,却数不清自己缺了什么。',
    outroSequence:
      '薇丝胸口紫光飘向锻炉主火口,炉火重燃;全城齿轮缓缓转过一个齿距' +
      '(远景动画 2s,金属轰鸣)→ 关卡结算。(当前引擎:击杀即 onVictory,演出待过场系统落地)',
  },
  settlement: {
    rankTimes: { s: 360, a: 500, b: 720 },
    statLines: ['用时', '击杀数', '最高连击', '死亡次数', '生命余烬'],
    stampText: '齿轮重转',
    nextActTitle: '第三幕 · 永夜王宫',
  },
}
