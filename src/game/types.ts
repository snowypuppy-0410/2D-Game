/**
 * 《烬夜之刃》共享类型契约 —— 骨架冻结文件(见 ENGINE_CONTRACT.md)。
 * 所有并行 agent 以此文件中的类型为准,不得修改。
 * 坐标系:逻辑像素,960×540 视口,y 向下为正。
 */

export interface Vec2 {
  x: number
  y: number
}

/** 轴对齐矩形(世界坐标,x/y 为左上角) */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** 朝向:1 朝右,-1 朝左(所有精灵面朝右绘制,运行时翻转) */
export type Facing = 1 | -1

/** 攻击盒:由攻击方在判定帧(active frames)生成 */
export interface Hitbox extends Rect {
  damage: number
  /** 击退速度 px/s(沿攻击方向) */
  knockback: number
  /** 命中顿帧 ms */
  hitStopMs: number
  /** 震屏 trauma 增量 */
  trauma: number
  /** 是否可破防(重击) */
  guardBreak?: boolean
  /** 附加烬燃 DoT(每秒伤害 × 3s) */
  burnDps?: number
  /** 弹幕/投射物标记(弹反时直接消除而非反弹硬直) */
  isProjectile?: boolean
  /** 唯一 id,防止同一挥击多次命中同一目标 */
  id: number
}

/** 受击盒:实体常驻 */
export type Hurtbox = Rect

/* ------------------------------------------------------------------ */
/* 玩家                                                                */
/* ------------------------------------------------------------------ */
export type PlayerState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'attack_l1'
  | 'attack_l2'
  | 'attack_l3'
  | 'attack_heavy'
  | 'attack_air'
  | 'attack_up'
  | 'roll'
  | 'block'
  | 'potion'
  | 'ember_skill'
  | 'hurt'
  | 'death'

/* ------------------------------------------------------------------ */
/* 敌人 / Boss                                                         */
/* ------------------------------------------------------------------ */
export type EnemyType = 'thrall' | 'lobber' | 'assassin' | 'warden' | 'wraith'

export type BossId = 'gromm' | 'vess' | 'erebos'

/** 敌人/Boss FSM 状态由各实现自定义(字符串),常用:'idle'|'patrol'|'chase'|'attack'|'hurt'|'stagger'|'death' */
export type EnemyState = string
export type BossState = string

/* ------------------------------------------------------------------ */
/* 实体                                                                */
/* ------------------------------------------------------------------ */
export interface Entity {
  id: number
  pos: Vec2
  vel: Vec2
  /** 碰撞盒尺寸 */
  w: number
  h: number
  hp: number
  maxHp: number
  facing: Facing
  onGround: boolean
  /** 实体是否已移除(死亡动画播完) */
  dead: boolean
  hurtbox(): Rect
  update(dt: number, game: GameContext): void
}

/** 攻击命中回调载体:受击方实现 */
export interface Damageable extends Entity {
  /**
   * 受击入口。返回 'hit' | 'parried' | 'blocked' | 'dodged' | 'dead'。
   * attacker 用于计算击退方向与弹反硬直。
   */
  takeDamage(hit: Hitbox, attacker: Entity, game: GameContext): DamageResult
}

export type DamageResult = 'hit' | 'parried' | 'blocked' | 'dodged' | 'dead'

/* ------------------------------------------------------------------ */
/* 关卡数据(levels agent 扩充,字段冻结)                               */
/* ------------------------------------------------------------------ */
export interface ParallaxLayer {
  /** public/ 下资源路径,如 '/bg-l1-far.png' */
  src: string
  /** 视差系数 0(固定)~1(随世界) */
  factor: number
  /** 垂直偏移(逻辑 px),默认贴底 */
  yOffset?: number
}

export interface EnemySpawn {
  type: EnemyType
  x: number
  y: number
}

export interface BossSpawn {
  boss: BossId
  name: string
  x: number
  y: number
  /** Boss 战场地(触发后锁相机/关门) */
  arena: Rect
}

export interface ShrineData {
  id: string
  x: number
  y: number
}

export interface PickupData {
  kind: 'potion' | 'ember_shard' | 'life_ember'
  x: number
  y: number
}

export interface LevelData {
  id: string // 'l1' | 'l2' | 'l3'
  name: string // '灰烬荒原'
  subtitle: string // '泥与火'
  /** 世界尺寸(逻辑 px) */
  width: number
  height: number
  /** 玩家出生点 */
  spawn: Vec2
  /** 实体碰撞平台(含地面) */
  platforms: Rect[]
  /** 视差背景层,渲染顺序从远到近 */
  parallax: ParallaxLayer[]
  shrines: ShrineData[]
  pickups: PickupData[]
  enemies: EnemySpawn[]
  boss?: BossSpawn
  /** 相机钳制边界 */
  bounds: Rect
  /** 环境光叠加色(multiply),如 'rgba(20,16,36,0.35)' */
  ambientTint?: string
}

/* ------------------------------------------------------------------ */
/* 引擎 → 游戏 上下文(避免 entities 直接依赖 Game 类)                  */
/* ------------------------------------------------------------------ */
export interface GameContext {
  level: LevelData
  /** 当前活动攻击盒(本步内,供受击方查询,通常由 Game 做碰撞配对) */
  time: number
  timeScale: number
  /** 请求顿帧(ms) */
  hitStop(ms: number): void
  /** 增加震屏 trauma(0..1) */
  addTrauma(amount: number): void
  /** 命中火花/余烬粒子 */
  spawnHitSparks(x: number, y: number, dir: Facing, count: number, big?: boolean): void
  spawnEmberBurst(x: number, y: number, count: number): void
  /** 落地尘雾 */
  spawnDust(x: number, y: number): void
  /** 慢动作(弹反 0.3×0.15s;死亡 0.25×) */
  slowMo(scale: number, durationSec: number): void
  spawnDamageNumber(x: number, y: number, amount: number, kind: 'normal' | 'crit' | 'heal'): void
  /** 生成投射物(烬浪斩 / 敌人弹幕) */
  spawnProjectile(p: Projectile): void
  playSFX(name: string): void
  /** 玩家引用(敌人 AI 用) */
  readonly player: Damageable
  /** 弹反成功回调(Boss/敌人被弹反时由 Player 调用) */
  onParried?(attacker: Entity): void
}

export interface Projectile {
  pos: Vec2
  vel: Vec2
  w: number
  h: number
  damage: number
  /** 剩余飞行距离 px */
  rangeLeft: number
  fromPlayer: boolean
  burnDps?: number
  pierce?: boolean
  dead: boolean
  /** 可选的世界重力；由 Game 统一积分，发射者死亡后仍会继续生效。 */
  gravity?: number
  /** 抛射物落地高度；抵达后销毁并可触发爆炸。 */
  groundY?: number
  impactRadius?: { x: number; y: number }
  /** 视觉类型:'ember_wave' | 'fireball' | 'gear' | 'dark_spike' ... */
  visual: string
}

/* ------------------------------------------------------------------ */
/* HUD 快照(GameSnapshot 由 gameStore 承载,此处仅作存档/调试快照)      */
/* ------------------------------------------------------------------ */
export interface GameSnapshot {
  levelId: string
  hp: number
  maxHp: number
  stamina: number
  ember: number
  potions: number
  combo: number
  comboRank: ComboRank
  bossHp: number | null
  bossName: string | null
  bossPhase: number
  playerPos: Vec2
}

export type ComboRank = 'D' | 'C' | 'B' | 'A' | 'S' | 'SS'

export const COMBO_THRESHOLDS: Array<[number, ComboRank]> = [
  [50, 'SS'],
  [35, 'S'],
  [20, 'A'],
  [10, 'B'],
  [5, 'C'],
  [0, 'D'],
]
