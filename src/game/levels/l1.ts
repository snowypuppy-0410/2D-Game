import type { LevelData } from '../types'
import type { EnemySpawnEx } from './extras'

/**
 * 第一幕 · 灰烬荒原(Ashen Wilds)— 副标题「泥与火」
 * 宽度 6400,高 540,地面基准 y=480。主题:教学 + 基础近战。
 *
 * 分区(见 levels.md §1,脚本/机关数据见 l1Extras.ts):
 *   A 引入 0–900      平地+缓坡;教学牌「A/D 移动」「Space 跳跃」,高台烬药教学跳
 *   B 初战 900–1800   烬奴×3 分两波;「J 轻击·三连斩」;落闸小遭遇战(gate 900)
 *   C 龛 1800–2000    薪火龛 #1(x1900)+ 守灯婆婆旁白
 *   D 平台 2000–3200  灰烬坑×2(坠入 −10 HP 弹回)+ 高低平台;掷火者×2 居高抛火
 *   E 混合战 3200–4300 烬奴×3 + 掷火者×2;隐藏假墙 x≈3600 内藏生命余烬
 *   F 精英 4300–5000  精英烬奴守门(gate 4400);门后薪火龛 #2(x5000)
 *   G Boss 5200–6400  烽火塔广场;腐殖巨像·葛罗姆,x5600 触发
 *
 * 敌人生成 y = 所站平台顶面(引擎以脚底中心为锚点)。
 */

const GROUND_Y = 480

const enemies: EnemySpawnEx[] = [
  // B 初战(第一波 2 只 / 第二波 1 只,落闸遭遇战)
  { type: 'thrall', x: 1150, y: GROUND_Y, note: 'B 波次1' },
  { type: 'thrall', x: 1350, y: GROUND_Y, note: 'B 波次1' },
  { type: 'thrall', x: 1620, y: GROUND_Y, note: 'B 波次2' },
  // D 平台区(高台掷火者,教学弹回火球)
  { type: 'lobber', x: 2530, y: 360, note: 'D 高台' },
  { type: 'lobber', x: 2985, y: 340, note: 'D 高台' },
  // E 混合战(地面烬奴 + 一高台一地面掷火者)
  { type: 'thrall', x: 3320, y: GROUND_Y, note: 'E' },
  { type: 'thrall', x: 3560, y: GROUND_Y, note: 'E' },
  { type: 'lobber', x: 3775, y: 380, note: 'E 高台' },
  { type: 'thrall', x: 3980, y: GROUND_Y, note: 'E' },
  { type: 'lobber', x: 4180, y: GROUND_Y, note: 'E 地面' },
  // F 精英守门(击败开闸)
  { type: 'thrall', x: 4650, y: GROUND_Y, elite: true, note: 'F 精英烬奴·守门' },
]

export const L1: LevelData = {
  id: 'l1',
  name: '灰烬荒原',
  subtitle: '泥与火',
  width: 6400,
  height: 540,
  spawn: { x: 120, y: GROUND_Y - 46 },
  platforms: [
    // ---- 主地面(灰烬坑缺口:2280–2400 / 2740–2860,坑底 y520 浅壕可跳出)----
    { x: 0, y: GROUND_Y, w: 2280, h: 60 },
    { x: 2400, y: GROUND_Y, w: 340, h: 60 },
    { x: 2860, y: GROUND_Y, w: 3540, h: 60 },
    // 灰烬坑坑底(当前引擎无陷阱伤害,先做 40px 浅壕;hazard 数据见 extras)
    { x: 2280, y: 520, w: 120, h: 20 },
    { x: 2740, y: 520, w: 120, h: 20 },
    // ---- A 引入:烬药高台(教学跳)----
    { x: 620, y: 380, w: 140, h: 16 },
    // ---- D 平台区:越坑踏板 + 掷火者高台 ----
    { x: 2120, y: 404, w: 110, h: 16 },
    { x: 2450, y: 360, w: 160, h: 16 },
    { x: 2900, y: 340, w: 170, h: 16 },
    // ---- E 混合战:掷火者高台 + 掩体残墙 ----
    { x: 3700, y: 380, w: 150, h: 16 },
    { x: 3410, y: 424, w: 40, h: 56 },
    // ---- G Boss 房:半塌烽火塔基座(装饰性立足点)----
    { x: 5300, y: 408, w: 130, h: 16 },
    { x: 6120, y: 408, w: 130, h: 16 },
  ],
  parallax: [
    { src: '/bg-l1-sky.png', factor: 0.08 },
    { src: '/bg-l1-far.png', factor: 0.25 },
    { src: '/bg-l1-mid.png', factor: 0.45 },
    { src: '/bg-l1-near.png', factor: 0.7 },
  ],
  shrines: [
    { id: 'l1-s1', x: 1900, y: GROUND_Y },
    { id: 'l1-s2', x: 5000, y: GROUND_Y },
  ],
  pickups: [
    // A:高台烬药(教学跳奖励)
    { kind: 'potion', x: 690, y: 380 },
    // D:平台区烬晶
    { kind: 'ember_shard', x: 2175, y: 404 },
    { kind: 'ember_shard', x: 3055, y: 340 },
    // E:隐藏房生命余烬(假墙 x≈3600 后,见 extras.fakeWalls)
    { kind: 'life_ember', x: 3630, y: GROUND_Y },
    // F 门后补给
    { kind: 'potion', x: 5060, y: GROUND_Y },
    { kind: 'ember_shard', x: 5120, y: GROUND_Y },
  ],
  enemies,
  boss: {
    boss: 'gromm',
    name: '腐殖巨像 · 葛罗姆',
    x: 5900,
    y: GROUND_Y,
    arena: { x: 5600, y: 0, w: 800, h: 540 },
  },
  bounds: { x: 0, y: 0, w: 6400, h: 540 },
  ambientTint: 'rgba(20,16,36,0.30)',
}
