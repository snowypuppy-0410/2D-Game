import type { LevelExtras } from './extras'

/**
 * 第一幕 · 灰烬荒原 — 扩展脚本数据(见 extras.ts 头注释的兼容扩展说明)。
 * 配色:夜空 #141024 / 地平线余烬 #FF7A2F / 剪影 #1E1638 / #2B1F3D,灰雪缓落。
 * 环境叙事:焚毁的故乡——歪斜木牌、熄灭灯笼、半埋的执火者雕像。
 */
export const L1_EXTRAS: LevelExtras = {
  levelId: 'l1',
  introNarration: '村子的灰还没凉。顺着地平线那点光走——第一座塔,在泥里等你。',
  objective: '穿越灰烬荒原,击败腐殖巨像·葛罗姆,重燃第一座烽火塔。',
  zones: [
    { id: 'A', name: '引入', x0: 0, x1: 900, note: '平地+缓坡;移动/跳跃教学' },
    { id: 'B', name: '初战', x0: 900, x1: 1800, note: '烬奴×3 两波;落闸小遭遇战(30s)' },
    { id: 'C', name: '薪火龛', x0: 1800, x1: 2000, note: '龛 #1;旁白「火还认得你,孩子。」' },
    { id: 'D', name: '平台', x0: 2000, x1: 3200, note: '灰烬坑×2 + 高低平台;掷火者居高抛火' },
    { id: 'E', name: '混合战', x0: 3200, x1: 4300, note: '烬奴×3+掷火者×2;隐藏假墙 x≈3600' },
    { id: 'F', name: '精英守门', x0: 4300, x1: 5000, note: '精英烬奴;门后龛 #2(x5000)' },
    { id: 'G', name: 'Boss', x0: 5200, x1: 6400, note: '烽火塔广场;葛罗姆 x5600 触发' },
  ],
  signs: [
    { x: 220, y: 420, text: 'A / D 移动' },
    { x: 460, y: 420, text: 'Space 跳跃' },
    { x: 950, y: 420, text: 'J 轻击 · 三连斩' },
    { x: 2080, y: 420, text: '攻击可打回飞行物' },
  ],
  hazards: [
    { kind: 'ash_pit', x0: 2280, x1: 2400, damage: 10, note: '灰烬坑 1:−10 HP 并弹回最近立足点' },
    { kind: 'ash_pit', x0: 2740, x1: 2860, damage: 10, note: '灰烬坑 2' },
  ],
  fakeWalls: [
    {
      x: 3590,
      y: 400,
      w: 24,
      h: 80,
      hitsToBreak: 2,
      reward: '生命余烬(HP 上限 +10)',
      note: '地面裂缝提示;隐藏房在墙后',
    },
  ],
  gates: [
    { x: 910, triggerX: 950, opensWhen: '歼灭 B 区全部烬奴', note: '教学落闸遭遇战' },
    { x: 4400, triggerX: 4450, opensWhen: '击败精英烬奴', note: 'F 区守门闸' },
  ],
  candles: [],
  ambience: {
    palette: {
      sky: '#141024',
      horizon: '#FF7A2F',
      silhouetteFar: '#1E1638',
      silhouetteMid: '#2B1F3D',
      accent: '#FF7A2F',
    },
    particles: { kind: 'ash', ratePerSec: 20, playerDisturb: true },
    farLayerBreath: true,
    horizonProgressGlow: true,
  },
  bossScript: {
    triggerX: 5600,
    gateX: 5250,
    bossId: 'gromm',
    bossName: '腐殖巨像 · 葛罗姆',
    introTitle: '灭烬使徒 · 其一',
    introLine: '泥岩之下,曾是一名石匠的手。',
    outroSequence:
      '葛罗姆崩解后,封住烽火塔的黑色淤泥崩落;玩家走到塔下按 F,火焰轰然重燃,' +
      '金橙光浪席卷全屏(1.5s 白橙渐变)→ 关卡结算。(当前引擎:击杀即 onVictory,演出待过场系统落地)',
  },
  settlement: {
    rankTimes: { s: 300, a: 420, b: 600 },
    statLines: ['用时', '击杀数', '最高连击', '死亡次数', '生命余烬'],
    stampText: '烽火重燃',
    nextActTitle: '第二幕 · 锈蚀铁城',
  },
}
