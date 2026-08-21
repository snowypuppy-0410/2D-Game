import type { LevelData } from '../types'
import type { EnemySpawnEx } from './extras'

/**
 * 第二幕 · 锈蚀铁城(The Rusted City)— 副标题「齿轮与雨」
 * 宽度 7200,高 540,地面基准 y=480。主题:垂直平台 + 敏捷敌人。
 *
 * 分区(见 levels.md §2,脚本/机关数据见 l2Extras.ts):
 *   A 入城 0–800      雨幕城门;教学「Shift 翻滚·有无敌帧」;烬奴×1 陪练
 *   B 巷道战 800–1900 影刃刺客首次登场(单独教学)+ 掷火者×1
 *   C 龛 1900–2100    薪火龛 #1(x2000)
 *   D 垂直区 2100–3400 多层平台向上攀爬 + 蒸汽喷口×3 + 移动平台(水平往复)
 *                      顶部烬晶×3;之后落回地面
 *   E 天桥战 3400–4700 铁桥长桥:刺客×2 + 怨烛妖×2(首登场)立体夹击
 *                      隐藏假墙 x≈4400 桥底:生命余烬
 *   F 精英 4700–5600  精英铁卫 + 刺客守门(gate 4800);门后薪火龛 #2(x5600)+烬药
 *   G Boss 5800–7200  锻炉大厅;机关剑姬·薇丝,x6200 触发
 */

const GROUND_Y = 480

const enemies: EnemySpawnEx[] = [
  // A 入城(翻滚陪练)
  { type: 'thrall', x: 620, y: GROUND_Y, note: 'A 陪练' },
  // B 巷道战(刺客首发单独教学 + 掷火者)
  { type: 'assassin', x: 1250, y: GROUND_Y, note: 'B 刺客首登场' },
  { type: 'lobber', x: 1650, y: GROUND_Y, note: 'B' },
  // E 天桥战(刺客×2 地面 + 怨烛妖×2 低空漂浮,立体夹击)
  { type: 'assassin', x: 3750, y: GROUND_Y, note: 'E' },
  { type: 'wraith', x: 3980, y: 430, note: 'E 漂浮' },
  { type: 'assassin', x: 4280, y: GROUND_Y, note: 'E' },
  { type: 'wraith', x: 4480, y: 430, note: 'E 漂浮' },
  // F 精英守门(精英铁卫 + 刺客)
  { type: 'warden', x: 5050, y: GROUND_Y, elite: true, note: 'F 精英铁卫·守门' },
  { type: 'assassin', x: 5320, y: GROUND_Y, note: 'F 协防' },
]

export const L2: LevelData = {
  id: 'l2',
  name: '锈蚀铁城',
  subtitle: '齿轮与雨',
  width: 7200,
  height: 540,
  spawn: { x: 120, y: GROUND_Y - 46 },
  platforms: [
    // ---- 主地面(全程连续;垂直区在其上方叠加平台)----
    { x: 0, y: GROUND_Y, w: 7200, h: 60 },
    // ---- B 巷道:雨棚/货箱(节奏掩体)----
    { x: 1000, y: 404, w: 130, h: 16 },
    { x: 1480, y: 392, w: 120, h: 16 },
    // ---- D 垂直区:多层攀爬平台(单向平台设计;当前引擎以实体平台等价实现)----
    { x: 2150, y: 420, w: 140, h: 14 },
    { x: 2350, y: 368, w: 140, h: 14 },
    { x: 2550, y: 316, w: 140, h: 14 },
    // 移动平台(水平往复,速度 80,行程 240;静态等价物置于行程中点,参数见 extras)
    { x: 2750, y: 300, w: 140, h: 14 },
    { x: 2960, y: 252, w: 140, h: 14 },
    // 顶部平台:烬晶×3 奖励
    { x: 3160, y: 204, w: 180, h: 14 },
    // ---- E 天桥:桥体与上层步道(怨烛妖游走空间)----
    { x: 3500, y: 392, w: 220, h: 14 },
    { x: 4150, y: 392, w: 220, h: 14 },
    // ---- G 锻炉大厅:两侧悬空工作台(装饰立足点)----
    { x: 6300, y: 400, w: 140, h: 16 },
    { x: 6900, y: 400, w: 140, h: 16 },
  ],
  parallax: [
    { src: '/bg-l2-sky.png', factor: 0.08 },
    { src: '/bg-l2-far.png', factor: 0.25 },
    { src: '/bg-l2-mid.png', factor: 0.45 },
    { src: '/bg-l2-near.png', factor: 0.7 },
  ],
  shrines: [
    { id: 'l2-s1', x: 2000, y: GROUND_Y },
    { id: 'l2-s2', x: 5600, y: GROUND_Y },
  ],
  pickups: [
    // B:雨棚上的烬晶
    { kind: 'ember_shard', x: 1065, y: 404 },
    // D 顶部:烬晶×3(攀爬奖励)
    { kind: 'ember_shard', x: 3200, y: 204 },
    { kind: 'ember_shard', x: 3250, y: 204 },
    { kind: 'ember_shard', x: 3300, y: 204 },
    // E:隐藏房生命余烬(桥底假墙 x≈4400 后,见 extras.fakeWalls)
    { kind: 'life_ember', x: 4430, y: GROUND_Y },
    // F 门后:烬药补给
    { kind: 'potion', x: 5670, y: GROUND_Y },
    { kind: 'ember_shard', x: 5730, y: GROUND_Y },
  ],
  enemies,
  boss: {
    boss: 'vess',
    name: '机关剑姬 · 薇丝',
    x: 6650,
    y: GROUND_Y,
    arena: { x: 6200, y: 0, w: 1000, h: 540 },
  },
  bounds: { x: 0, y: 0, w: 7200, h: 540 },
  ambientTint: 'rgba(14,42,48,0.32)',
}
