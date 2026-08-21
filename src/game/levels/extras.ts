/**
 * 关卡扩展数据 —— LEVELS-AGENT 新增文件(levels/ 内兼容扩展)。
 *
 * 为什么需要这个文件:
 *   `LevelData`(../types.ts,冻结)只承载引擎当前消费的最小字段
 *   (platforms / parallax / shrines / pickups / enemies / boss / bounds …)。
 *   levels.md 中的分区布局、危险机关、隐藏假墙、教学提示牌、闸门脚本、
 *   烛台光照、配色氛围参数、旁白与结算数据没有对应字段。
 *   按 ENGINE_CONTRACT.md「不得改 types.ts」的要求,这些数据以本文件的
 *   兼容扩展形式承载:
 *     1. `EnemySpawnEx` 在冻结 `EnemySpawn` 基础上增加 `elite` 标记
 *        (结构上是 EnemySpawn 的超集,Game.ts 的 createEnemy(type,x,y)
 *        调用完全不受影响;精英标记供后续敌人/引擎增强读取)。
 *     2. `LevelExtras` 记录引擎尚未消费的脚本/氛围/叙事数据,
 *        供后续机关系统、HUD、结算屏读取。当前引擎忽略它们,
 *        因此本文件中的所有机关同时以「静态平台等价物」写进了
 *        各关 LevelData.platforms,保证游戏在骨架引擎上即可游玩。
 *
 * 坐标约定与 types.ts 一致:x 向右,地面基准 y=480,关卡高 540。
 */

import type { EnemySpawn } from '../types'

/* ------------------------------------------------------------------ */
/* 敌人布点扩展                                                        */
/* ------------------------------------------------------------------ */

/** 兼容扩展的敌人布点:精英标记 + 设计备注(可安全赋给 EnemySpawn[]) */
export interface EnemySpawnEx extends EnemySpawn {
  /** 精英个体(HP/伤害强化、必掉烬晶),见 enemies.md 精英节 */
  elite?: boolean
  /** 设计备注(所属区段/战术角色) */
  note?: string
}

/* ------------------------------------------------------------------ */
/* 区段 / 教学 / 机关 / 隐藏房                                          */
/* ------------------------------------------------------------------ */

/** 分区布局(叙事与调试可视化用) */
export interface ZoneData {
  id: string
  name: string
  x0: number
  x1: number
  note: string
}

/** 漂浮教学提示牌(程序化矢量绘制,无需资产) */
export interface TutorialSign {
  x: number
  y: number
  text: string
}

/** 危险机关与动态平台(引擎落地前均为数据脚本) */
export type HazardData =
  | {
      kind: 'ash_pit' | 'fog_pit'
      /** 坑洞 x 区间(地面缺口) */
      x0: number
      x1: number
      /** 坠入伤害(levels.md:−10 HP 并弹回最近立足点,宽容设计) */
      damage: number
      note?: string
    }
  | {
      kind: 'steam_vent'
      x: number
      y: number
      /** 喷发周期 s(L2:2.4s 周期,喷发 0.6s,预警嘶声 0.4s) */
      period: number
      activeSec: number
      warnSec: number
      damage: number
      note?: string
    }
  | {
      kind: 'chandelier'
      x: number
      /** 悬挂高度(顶部) */
      y: number
      /** 坠落判定盒 80×120,伤害 15;锁链吱呀 0.5s 后坠落,落地成平台 */
      w: number
      h: number
      delaySec: number
      damage: number
      note?: string
    }
  | {
      kind: 'moving_platform'
      x: number
      y: number
      w: number
      h: number
      axis: 'x' | 'y'
      /** 行程 px(L2:240)与速度 px/s(L2:80) */
      range: number
      speed: number
      note?: string
    }

/** 可击破假墙(重击 2 次,攻击出现裂纹提示),后藏隐藏房 */
export interface FakeWallData {
  x: number
  y: number
  w: number
  h: number
  hitsToBreak: number
  /** 房内奖励描述(对应 pickups 中的实际条目) */
  reward: string
  note?: string
}

/** 战斗区落闸(arena lock):进入触发线后落闸,清场开启 */
export interface ArenaGateData {
  /** 闸门柱 x(左右成对时为左闸;Boss 房通常只落入口闸) */
  x: number
  /** 触发线:玩家 feetX 越过即落闸 */
  triggerX: number
  /** 解锁条件描述 */
  opensWhen: string
  note?: string
}

/** L3 烛台(光照即资源:可攻击点亮/打灭;暗处敌人 20% 闪避) */
export interface CandleData {
  x: number
  y: number
  /** 初始是否点亮 */
  lit: boolean
}

/* ------------------------------------------------------------------ */
/* 氛围 / 配色 / 结算                                                   */
/* ------------------------------------------------------------------ */

/** 每关配色与氛围参数(渲染增强读取;当前引擎仅消费 ambientTint) */
export interface AmbienceData {
  /** 主色板(见 design.md §5.1 与 levels.md 各关配色) */
  palette: {
    sky: string
    horizon?: string
    silhouetteFar: string
    silhouetteMid: string
    accent: string
    accent2?: string
  }
  /** 环境粒子 */
  particles: {
    kind: 'ash' | 'rain' | 'moth' | 'none'
    /** 每秒生成数(L1 灰雪 20 / L2 雨幕 60 @12° / L3 黑蛾) */
    ratePerSec: number
    angleDeg?: number
    playerDisturb?: boolean
  }
  /** 远层垂直呼吸漂移(1–2px,20s 周期,模拟空气感) */
  farLayerBreath: boolean
  /** L1:地平线橘光随进度变亮(进度叙事) */
  horizonProgressGlow?: boolean
  /** L2:偶发闪电(全屏白 0.1s + 远景亮 1s + 1.2s 后闷雷) */
  lightning?: boolean
  /** L3:环境光比例(0.35 = 能见度刻意压低,烛台/火刃为光源) */
  ambientLight?: number
  /** L2:地面积水反光(平台顶部 30% 透明度镜像倒影) */
  wetReflection?: boolean
}

/** Boss 场地脚本(触发、锁门、演出文本) */
export interface BossScriptData {
  /** 触发线 x(= LevelData.boss.arena.x,引擎按此触发) */
  triggerX: number
  /** 入口闸门 x(触发后落下锁门) */
  gateX: number
  bossId: string
  bossName: string
  /** Boss 登场台词/标题卡 */
  introTitle: string
  introLine: string
  /** 击杀后演出描述(当前引擎:直接 onVictory;此处记录目标演出) */
  outroSequence: string
}

/** 通关结算数据(见 levels.md §4;评级=用时与死亡加权) */
export interface SettlementData {
  /** 评级用时阈值(秒):≤ sTime 且 0 死亡 = S;其余按档加权 */
  rankTimes: { s: number; a: number; b: number }
  /** 结算面板展示的项目顺序 */
  statLines: string[]
  /** 通关印章文案 */
  stampText: string
  /** 「继续 ▸」指向的下一幕 Intro 卡标题(null = 终局进 VICTORY) */
  nextActTitle: string | null
}

/* ------------------------------------------------------------------ */
/* 每关扩展包                                                           */
/* ------------------------------------------------------------------ */

export interface LevelExtras {
  levelId: string
  /** 守灯婆婆进关旁白(打字机 8s,可跳过) */
  introNarration: string
  /** 关卡目标文本 */
  objective: string
  zones: ZoneData[]
  signs: TutorialSign[]
  hazards: HazardData[]
  fakeWalls: FakeWallData[]
  gates: ArenaGateData[]
  candles: CandleData[]
  ambience: AmbienceData
  bossScript: BossScriptData
  settlement: SettlementData
}

import { L1_EXTRAS } from './l1Extras'
import { L2_EXTRAS } from './l2Extras'
import { L3_EXTRAS } from './l3Extras'

export const LEVEL_EXTRAS: Record<string, LevelExtras> = {
  l1: L1_EXTRAS,
  l2: L2_EXTRAS,
  l3: L3_EXTRAS,
}

export function getLevelExtras(levelId: string): LevelExtras | undefined {
  return LEVEL_EXTRAS[levelId]
}
