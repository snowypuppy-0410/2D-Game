import type { LevelExtras } from './extras'

/**
 * 第三幕 · 永夜王宫 — 扩展脚本数据(见 extras.ts 头注释的兼容扩展说明)。
 * 配色:近黑紫 #0B0714 / 烛金 #FFB84D 点光 / 夜紫 #7C4DFF 魔力;环境光仅 35%。
 * 环境叙事:走廊两侧历代执火者石像全部面朝王座;壁画是夜之王视角的熄日之夜。
 * 专属机制:光照即资源——烛台可攻击点亮/打灭;暗处敌人 20% 闪避(轮廓模糊);
 *           火刃「燃刃」状态是移动光源,可反制黑暗。
 */
export const L3_EXTRAS: LevelExtras = {
  levelId: 'l3',
  introNarration: '王座上没有神,只有一个害怕光明的可怜人。去吧,孩子。把天点亮。',
  objective: '杀上永夜王宫王座厅,击败夜之王·厄瑞珀斯,点燃主烽火塔,讨回黎明。',
  zones: [
    { id: 'A', name: '宫门', x0: 0, x1: 800, note: '长阶;格挡/弹反教学;烬奴×2 陪练' },
    { id: 'B', name: '烛光长廊', x0: 800, x1: 2000, note: '铁卫×2+掷火者×2 纵深;吊灯机关×3' },
    { id: 'C', name: '薪火龛', x0: 2000, x1: 2200, note: '龛 #1;旁白「别回头。火在看着前面。」' },
    { id: 'D', name: '暗廊', x0: 2200, x1: 3400, note: '视野压暗;怨烛妖×3+刺客×2;黑雾坑;假墙 x≈3000' },
    { id: 'E', name: '双精英', x0: 3400, x1: 4600, note: '精英铁卫+精英刺客同场;门后龛 #2(x4600)+烬药×2' },
    { id: 'F', name: '王座厅', x0: 4800, x1: 6400, note: '熄日轮下王座;厄瑞珀斯 x5200 触发;P2 全场熄灯' },
  ],
  signs: [
    { x: 300, y: 420, text: 'I 格挡 · 时机弹反' },
    { x: 860, y: 420, text: '头顶的锁链在响' },
    { x: 2260, y: 420, text: '点亮烛台,黑暗会替敌人藏刀' },
  ],
  hazards: [
    {
      kind: 'chandelier',
      x: 1000,
      y: 140,
      w: 80,
      h: 120,
      delaySec: 0.5,
      damage: 15,
      note: '经过时锁链吱呀 0.5s 后坠落;落地后可踩作平台',
    },
    { kind: 'chandelier', x: 1400, y: 140, w: 80, h: 120, delaySec: 0.5, damage: 15 },
    { kind: 'chandelier', x: 1750, y: 140, w: 80, h: 120, delaySec: 0.5, damage: 15 },
    { kind: 'fog_pit', x0: 2850, x1: 2970, damage: 10, note: '黑雾坑:−10 HP 并弹回最近立足点' },
  ],
  fakeWalls: [
    {
      x: 2990,
      y: 400,
      w: 24,
      h: 80,
      hitsToBreak: 2,
      reward: '生命余烬(HP 上限 +10)',
      note: '一尊无头石像身后;烛光斜照出缝隙轮廓',
    },
  ],
  gates: [
    { x: 3500, triggerX: 3550, opensWhen: '击败精英铁卫与精英刺客', note: 'E 区双精英守门闸' },
  ],
  candles: [
    { x: 500, y: 480, lit: true },
    { x: 950, y: 480, lit: true },
    { x: 1450, y: 480, lit: true },
    { x: 1900, y: 480, lit: true },
    { x: 2350, y: 480, lit: false },
    { x: 2700, y: 480, lit: false },
    { x: 3150, y: 480, lit: false },
    { x: 3700, y: 480, lit: true },
    { x: 4300, y: 480, lit: true },
    { x: 5100, y: 480, lit: true },
    { x: 6000, y: 480, lit: true },
  ],
  ambience: {
    palette: {
      sky: '#0B0714',
      silhouetteFar: '#120B20',
      silhouetteMid: '#1A1230',
      accent: '#FFB84D',
      accent2: '#7C4DFF',
    },
    particles: { kind: 'moth', ratePerSec: 8 },
    farLayerBreath: true,
    ambientLight: 0.35,
  },
  bossScript: {
    triggerX: 5200,
    gateX: 4850,
    bossId: 'erebos',
    bossName: '夜之王 · 厄瑞珀斯',
    introTitle: '永夜之主',
    introLine: '「我不是夺走了太阳。我只是……替世界挡住了灼烧。」',
    outroSequence:
      'P2 开场全场熄灯(见 enemies.md §5);击败夜之王后黑蛾散尽,玩家沿王座后阶梯上行' +
      '(短自动行走演出),主烽火台前按 F → 进入 VICTORY(见 victory.md)。' +
      '(当前引擎:击杀即 onVictory,演出待过场系统落地)',
  },
  settlement: {
    rankTimes: { s: 420, a: 580, b: 800 },
    statLines: ['用时', '击杀数', '最高连击', '死亡次数', '生命余烬'],
    stampText: '黎明重临',
    nextActTitle: null,
  },
}
