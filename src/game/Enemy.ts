/**
 * 敌人基类 + FSM 接口契约 —— 骨架冻结文件。
 * 具体敌人由 ENEMIES-AGENT 在 src/game/enemies/ 下扩展本类实现
 * (烬奴/掷火者/影刃刺客/铁卫/怨烛妖,见 enemies.md;Boss 同理)。
 */
import type {
  DamageResult,
  EnemyState,
  EnemyType,
  Entity,
  Facing,
  GameContext,
  Hitbox,
  Rect,
  Vec2,
} from './types'

let nextId = 1
export function allocEntityId(): number {
  return nextId++
}

export abstract class Enemy implements Entity {
  id = allocEntityId()
  pos: Vec2
  vel: Vec2 = { x: 0, y: 0 }
  w = 22
  h = 38
  hp: number
  maxHp: number
  facing: Facing = -1
  onGround = false
  dead = false

  readonly type: EnemyType
  /** FSM:当前状态与状态经过时间 */
  state: EnemyState = 'idle'
  stateTime = 0
  /** 受击硬直剩余 */
  hurtTimer = 0
  /** 烬燃 DoT 剩余与跳伤计时 */
  burnTimer = 0
  private burnTick = 0
  /** 攻击冷却(AI 用) */
  attackCooldown = 0
  /** 被弹反硬直(1.2s,Boss 0.8s) */
  parryStunTimer = 0

  constructor(type: EnemyType, x: number, y: number, hp: number) {
    this.type = type
    this.pos = { x, y }
    this.hp = hp
    this.maxHp = hp
  }

  /** 切换 FSM 状态(子类在各状态入口做初始化) */
  setState(next: EnemyState) {
    if (this.state === next) return
    this.state = next
    this.stateTime = 0
    this.onEnterState(next)
  }

  /** 状态入口钩子(子类覆写) */
  protected onEnterState(_state: EnemyState): void {}

  /** 当前活动攻击盒(判定帧内返回,否则 null) */
  abstract getHitbox(): Hitbox | null

  /** 与真实世界坐标绑定的预警/场地效果；默认无。 */
  drawWorldEffects(_ctx: CanvasRenderingContext2D): void {}

  /** 子类 AI 主逻辑 */
  protected abstract think(dt: number, game: GameContext): void

  hurtbox(): Rect {
    return { x: this.pos.x - this.w / 2, y: this.pos.y - this.h, w: this.w, h: this.h }
  }

  takeDamage(hit: Hitbox, attacker: Entity, game: GameContext): DamageResult {
    if (this.dead) return 'dead'
    if (this.parryStunTimer > 0) {
      // 硬直中受伤加深可在子类扩展
    }
    this.hp -= hit.damage
    // 击退
    const dir = attacker.pos.x <= this.pos.x ? 1 : -1
    this.vel.x += dir * hit.knockback
    // 烬燃 DoT
    if (hit.burnDps) this.burnTimer = 3
    game.spawnHitSparks(this.pos.x, this.pos.y - this.h / 2, dir as Facing, 8)
    game.spawnDamageNumber(this.pos.x, this.pos.y - this.h - 8, hit.damage, 'normal')
    if (this.hp <= 0) {
      this.hp = 0
      this.setState('death')
      game.spawnEmberBurst(this.pos.x, this.pos.y - this.h / 2, 20)
      game.addTrauma(0.1)
      game.playSFX('enemy-die')
      return 'dead'
    }
    this.hurtTimer = 0.25
    this.setState('hurt')
    return 'hit'
  }

  /** 被玩家弹反:硬直 1.2s(Boss 覆写为 0.8s) */
  onParried(_game: GameContext) {
    this.parryStunTimer = 1.8
    this.setState('stagger')
  }

  update(dt: number, game: GameContext) {
    this.stateTime += dt
    if (this.attackCooldown > 0) this.attackCooldown -= dt
    if (this.hurtTimer > 0) this.hurtTimer -= dt
    if (this.parryStunTimer > 0) this.parryStunTimer -= dt
    if (this.burnTimer > 0) {
      this.burnTimer -= dt
      this.burnTick += dt
      if (this.burnTick >= 1) {
        this.burnTick = 0
        this.hp -= 4
        game.spawnDamageNumber(this.pos.x, this.pos.y - this.h - 4, 4, 'normal')
        if (this.hp <= 0 && !this.dead) {
          this.hp = 0
          this.setState('death')
          game.spawnEmberBurst(this.pos.x, this.pos.y - this.h / 2, 20)
          game.playSFX('enemy-die')
        }
      }
    }
    if (this.state === 'death') {
      // 崩解动画 0.6s 后移除
      if (this.stateTime > 0.6) this.dead = true
      return
    }
    this.think(dt, game)
  }
}
