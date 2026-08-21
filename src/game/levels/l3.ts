import type { LevelData } from '../types'
import type { EnemySpawnEx } from './extras'

/**
 * 第三幕 · 永夜王宫(Palace of Eternal Night)— 副标题「王座与夜」
 * 宽度 6400,高 540,地面基准 y=480。主题:综合考验 + 光影玩法。
 * 能见度刻意压低(环境光 35%,烛台与火刃是光源;烛台数据见 l3Extras.candles)。
 *
 * 分区(见 levels.md §3,脚本/机关数据见 l3Extras.ts):
 *   A 宫门 0–800      长阶;教学「I 格挡·时机弹反」;烬奴×2 陪练弹反
 *   B 烛光长廊 800–2000 铁卫×2 + 掷火者×2 纵深阵型;吊灯机关×3(坠落 80×120,伤 15)
 *   C 龛 2000–2200    薪火龛 #1(x2100)
 *   D 暗廊 2200–3400  视野压暗区;怨烛妖×3 + 刺客×2;黑雾坑(坠入 −10 HP)
 *                      隐藏假墙 x≈3000(无头石像后):生命余烬
 *   E 双精英 3400–4600 精英铁卫 + 精英刺客同场(gate 3500,全场最难杂兵战)
 *                      门后薪火龛 #2(x4600)+ 烬药×2
 *   F 王座厅 4800–6400 熄日轮下王座;夜之王·厄瑞珀斯,x5200 触发,P2 全场熄灯
 */

const GROUND_Y = 480

const enemies: EnemySpawnEx[] = [
  // A 宫门(弹反陪练)
  { type: 'thrall', x: 520, y: GROUND_Y, note: 'A 弹反陪练' },
  { type: 'thrall', x: 680, y: GROUND_Y, note: 'A 弹反陪练' },
  // B 烛光长廊(铁卫前排 + 掷火者后排纵深)
  { type: 'warden', x: 1120, y: GROUND_Y, note: 'B 前排' },
  { type: 'lobber', x: 1340, y: 380, note: 'B 后排高台' },
  { type: 'warden', x: 1560, y: GROUND_Y, note: 'B 前排' },
  { type: 'lobber', x: 1820, y: GROUND_Y, note: 'B 后排' },
  // D 暗廊(怨烛妖×3 + 刺客×2,黑暗中闪避加成)
  { type: 'wraith', x: 2400, y: 430, note: 'D' },
  { type: 'assassin', x: 2560, y: GROUND_Y, note: 'D' },
  { type: 'wraith', x: 2720, y: 430, note: 'D' },
  { type: 'wraith', x: 3120, y: 430, note: 'D' },
  { type: 'assassin', x: 3280, y: GROUND_Y, note: 'D' },
  // E 双精英同场(全场最难杂兵战)
  { type: 'warden', x: 3760, y: GROUND_Y, elite: true, note: 'E 精英铁卫' },
  { type: 'assassin', x: 4080, y: GROUND_Y, elite: true, note: 'E 精英刺客' },
]

export const L3: LevelData = {
  id: 'l3',
  name: '永夜王宫',
  subtitle: '王座与夜',
  width: 6400,
  height: 540,
  spawn: { x: 100, y: GROUND_Y - 46 },
  platforms: [
    // ---- 主地面(黑雾坑缺口 2850–2970,坑底 y520 浅壕可跳出)----
    { x: 0, y: GROUND_Y, w: 2850, h: 60 },
    { x: 2970, y: GROUND_Y, w: 3430, h: 60 },
    { x: 2850, y: 520, w: 120, h: 20 },
    // ---- A 宫门长阶(三级迎宾台阶)----
    { x: 180, y: 444, w: 110, h: 14 },
    { x: 330, y: 410, w: 110, h: 14 },
    { x: 480, y: 444, w: 110, h: 14 },
    // ---- B 烛光长廊:掷火者高台 + 石像基座掩体 ----
    { x: 1270, y: 380, w: 150, h: 16 },
    { x: 950, y: 424, w: 40, h: 56 },
    { x: 1660, y: 424, w: 40, h: 56 },
    // ---- D 暗廊:黑雾坑两侧檐台(怨烛妖游荡参照)----
    { x: 2620, y: 392, w: 150, h: 14 },
    { x: 3040, y: 392, w: 150, h: 14 },
    // ---- F 王座厅:王座高台(终局阶梯演出的第一层)----
    { x: 5900, y: 416, w: 200, h: 16 },
    { x: 6150, y: 452, w: 160, h: 14 },
  ],
  parallax: [
    { src: '/bg-l3-sky.png', factor: 0.08 },
    { src: '/bg-l3-far.png', factor: 0.25 },
    { src: '/bg-l3-mid.png', factor: 0.45 },
    { src: '/bg-l3-near.png', factor: 0.7 },
  ],
  shrines: [
    { id: 'l3-s1', x: 2100, y: GROUND_Y },
    { id: 'l3-s2', x: 4600, y: GROUND_Y },
  ],
  pickups: [
    // B:长廊烬晶
    { kind: 'ember_shard', x: 1450, y: GROUND_Y },
    // D:暗廊烬晶 + 隐藏房生命余烬(假墙 x≈3000 后,见 extras.fakeWalls)
    { kind: 'ember_shard', x: 2695, y: 392 },
    { kind: 'life_ember', x: 3030, y: GROUND_Y },
    // E 门后:烬药×2(决战前补给)
    { kind: 'potion', x: 4660, y: GROUND_Y },
    { kind: 'potion', x: 4720, y: GROUND_Y },
    { kind: 'ember_shard', x: 4780, y: GROUND_Y },
  ],
  enemies,
  boss: {
    boss: 'erebos',
    name: '夜之王 · 厄瑞珀斯',
    x: 5750,
    y: GROUND_Y,
    arena: { x: 5200, y: 0, w: 1200, h: 540 },
  },
  bounds: { x: 0, y: 0, w: 6400, h: 540 },
  ambientTint: 'rgba(11,7,20,0.45)',
}
