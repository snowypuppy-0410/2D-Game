/**
 * 敌人共享工具与基类 —— enemies.md 通用 FSM 规则:
 *   PATROL → ALERT(0.3s「!」)→ CHASE → ATTACK(前摇→判定→后摇) → RECOVER → CHASE
 *   任意状态被击 → HURT;HP≤0 → DEATH;脱离 600px 脱战回原位。
 * 精英变体(enemies.md §1.6):体型×1.15 / HP×2 / 伤害×1.5 / 冷却×0.8 / 硬直×0.5。
 * 困难难度(enemies.md §7):伤害×1.4 / HP×1.3 / 冷却×0.75。
 */
import { GRAVITY, moveAndCollide } from '../engine/physics'
import { useSettingsStore } from '../../store/settingsStore'
import { Enemy } from '../Enemy'
import type { EnemyType, Facing, GameContext, Hitbox } from '../types'

/** 困难难度倍率(每次调用实时读取设置) */
export function diffMult(): { hp: number; dmg: number; cd: number } {
  return useSettingsStore.getState().difficulty === 'hard'
    ? { hp: 1.3, dmg: 1.4, cd: 0.75 }
    : { hp: 1, dmg: 1, cd: 1 }
}

/** 精英化数值包装 */
export function eliteHash(type: EnemyType, x: number, y: number): boolean {
  // 由生成坐标确定性派生(约 1/4 概率),复活后精英分布不变
  let h = 2166136261
  const s = `${type}|${Math.round(x)}|${Math.round(y)}`
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) % 4 === 0
}

/**
 * 地面敌人物理:敌人锚点为脚底中心,适配 moveAndCollide(左上角)。
 */
export function groundPhysics(e: Enemy, dt: number, game: GameContext, gravity = true): { hitWall: boolean; landed: boolean } {
  const body = {
    pos: { x: e.pos.x - e.w / 2, y: e.pos.y - e.h },
    vel: e.vel,
    w: e.w,
    h: e.h,
    onGround: e.onGround,
  }
  if (gravity) body.vel.y = Math.min(body.vel.y + GRAVITY * dt, 1400)
  const res = moveAndCollide(body, game.level.platforms, dt)
  e.pos.x = body.pos.x + e.w / 2
  e.pos.y = body.pos.y + e.h
  e.onGround = body.onGround
  return res
}

/** 找 x 下方最近的地面 y(用于落点/爆炸判定) */
export function groundYAt(game: GameContext, x: number, fromY: number): number {
  let best = game.level.bounds.y + game.level.bounds.h
  for (const p of game.level.platforms) {
    if (x >= p.x - 4 && x <= p.x + p.w + 4 && p.y >= fromY - 4 && p.y < best) best = p.y
  }
  return best
}

export function approach(v: number, target: number, delta: number): number {
  if (v < target) return Math.min(v + delta, target)
  return Math.max(v - delta, target)
}

export function sign(n: number): Facing {
  return n >= 0 ? 1 : -1
}

/** 地面杂兵基类:巡逻/警觉/追击/脱战返回 + 通用受击状态 */
export abstract class BaseEnemy extends Enemy {
  /** 未被精英后缀污染的原类型 */
  readonly baseType: EnemyType
  elite = false
  /** 精英/难度伤害倍率(作用于攻击盒) */
  protected dmgMult = 1
  /** 攻击冷却倍率(精英 ×0.8 / 困难 ×0.75) */
  protected cdMult = 1
  alertRange = 300
  patrolSpeed = 40
  chaseSpeed = 90
  patrolRange = 80
  protected patrolDir: Facing = 1
  protected patrolWait = 0
  protected spawnX: number
  protected attackSeq = 0

  constructor(type: EnemyType, x: number, y: number, hp: number) {
    super(type, x, y, Math.round(hp * diffMult().hp))
    this.baseType = type
    this.spawnX = x
    this.state = 'patrol'
  }

  /** 精英变体(enemies.md §1.6)。类型字符串附加 ':elite' 供 drawEnemy 识别。 */
  makeElite() {
    if (this.elite) return
    this.elite = true
    this.hp = Math.round(this.hp * 2)
    this.maxHp = this.hp
    this.dmgMult = 1.5
    this.cdMult = 0.8
    this.w *= 1.15
    this.h *= 1.15
    ;(this as unknown as { type: string }).type = `${this.baseType}:elite`
  }

  /** 结算后伤害(精英 ×1.5 · 困难 ×1.4) */
  protected dmg(base: number): number {
    return Math.round(base * this.dmgMult * diffMult().dmg)
  }

  /** 结算后冷却(精英 ×0.8 · 困难 ×0.75) */
  protected cd(base: number): number {
    return base * this.cdMult * diffMult().cd
  }

  /** 在一次攻击开始时调用,推进 hitbox id(防止同一挥击多次判定) */
  protected nextAttackId(): number {
    this.attackSeq++
    return this.id * 1000 + this.attackSeq
  }

  /** 前方面向玩家的攻击盒(锚点:脚底中心;id 取最近一次 nextAttackId) */
  protected frontBox(w: number, h: number, yOff: number, damage: number, knockback: number, extra: Partial<Hitbox> = {}): Hitbox {
    return {
      id: this.id * 1000 + this.attackSeq,
      x: this.facing === 1 ? this.pos.x : this.pos.x - w,
      y: this.pos.y + yOff - h,
      w,
      h,
      damage: this.dmg(damage),
      knockback,
      hitStopMs: 70,
      trauma: 0.12,
      ...extra,
    }
  }

  takeDamage(hit: Hitbox, attacker: Parameters<Enemy['takeDamage']>[1], game: GameContext) {
    const result = super.takeDamage(hit, attacker, game)
    if (result === 'hit' && this.elite) this.hurtTimer *= 0.5 // 精英硬直 ×0.5
    return result
  }

  /** 通用状态处理(alert/hurt/stagger/return)。返回 true 表示本步已消费。 */
  protected handleCommon(dt: number, game: GameContext): boolean {
    const player = game.player
    const dx = player.pos.x + player.w / 2 - this.pos.x
    switch (this.state) {
      case 'alert':
        this.vel.x = approach(this.vel.x, 0, 800 * dt)
        this.facing = sign(dx)
        if (this.stateTime >= 0.3) this.setState('chase')
        return true
      case 'hurt':
        this.vel.x = approach(this.vel.x, 0, 1200 * dt)
        if (this.hurtTimer <= 0) this.setState('chase')
        return true
      case 'stagger':
        this.vel.x = approach(this.vel.x, 0, 1200 * dt)
        if (this.parryStunTimer <= 0) this.setState('chase')
        return true
      case 'return': {
        const ddx = this.spawnX - this.pos.x
        if (Math.abs(ddx) < 8) {
          this.vel.x = 0
          this.setState('patrol')
          return true
        }
        this.facing = sign(ddx)
        this.vel.x = this.facing * this.patrolSpeed
        if (Math.abs(dx) < this.alertRange * 0.7) this.setState('alert')
        return true
      }
    }
    return false
  }

  /** 警觉/脱战判定;返回 true 表示已切换状态 */
  protected checkAggro(game: GameContext): boolean {
    const player = game.player
    const dx = player.pos.x + player.w / 2 - this.pos.x
    const dist = Math.abs(dx)
    if (this.state === 'patrol' || this.state === 'idle') {
      if (dist < this.alertRange) {
        this.setState('alert')
        game.spawnHitSparks(this.pos.x, this.pos.y - this.h - 10, this.facing, 3)
        return true
      }
    } else if (this.state === 'chase') {
      if (dist > 600) this.setState('return')
    }
    return false
  }

  /** 巡逻漫步(以出生点为中心 ±patrolRange) */
  protected doPatrol(dt: number) {
    if (this.patrolWait > 0) {
      this.patrolWait -= dt
      this.vel.x = 0
      return
    }
    this.vel.x = this.patrolDir * this.patrolSpeed
    this.facing = this.patrolDir
    if (Math.abs(this.pos.x - this.spawnX) > this.patrolRange) {
      this.patrolDir = this.pos.x > this.spawnX ? -1 : 1
      this.patrolWait = 0.6 + Math.random() * 1.2
    }
  }
}
