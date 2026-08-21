/**
 * 铁卫 Iron Warden(enemies.md §1.4)—— 重装盾兵。
 * HP70 · 盾击16 / 下砸20 · 移速45 · 警觉260px
 * 持盾推进:正面格挡一切轻击(零伤害 + 火花 + 铛声);重击(guardBreak)命中盾
 *   → 破防(盾歪,硬直1.5s,期间受击×1.5)。
 * 攻击:盾击(前摇0.5s,60×50)/ 过顶下砸(前摇0.7s,70×60 + 地面冲击震屏)。
 * 解法:重击破防 / 翻滚绕背 / 弹反盾击。
 */
import type { DamageResult, Entity, GameContext, Hitbox } from '../types'
import { BaseEnemy, approach, groundPhysics, sign } from './common'

const BASH = { telegraph: 0.5, active: 0.12, recover: 0.7, range: 70 }
const SLAM = { telegraph: 0.7, active: 0.12, recover: 0.9, range: 130 }

export class Warden extends BaseEnemy {
  /** 当前攻击种类:'bash' | 'slam' */
  private attackKind: 'bash' | 'slam' = 'bash'

  constructor(x: number, y: number) {
    super('warden', x, y, 70)
    this.w = 30
    this.h = 44
    this.alertRange = 260
    this.patrolSpeed = 25
    this.chaseSpeed = 45
    this.patrolRange = 60
  }

  /** 盾牌是否举起(面向侧格挡) */
  private get shieldUp(): boolean {
    return this.state === 'patrol' || this.state === 'idle' || this.state === 'chase' || this.state === 'alert' || this.state === 'return'
  }

  takeDamage(hit: Hitbox, attacker: Entity, game: GameContext): DamageResult {
    if (this.dead || this.state === 'death') return 'dead'
    const fromFront = (attacker.pos.x - this.pos.x) * this.facing > 0
    if (fromFront && this.shieldUp) {
      if (hit.guardBreak) {
        // 重击破防:盾歪,硬直 1.5s,受击 ×1.5
        game.playSFX('guard-break')
        game.hitStop(120)
        game.addTrauma(0.3)
        game.spawnHitSparks(this.pos.x + this.facing * 14, this.pos.y - this.h * 0.6, (-this.facing) as 1 | -1, 12, true)
        const boosted: Hitbox = { ...hit, damage: Math.round(hit.damage * 1.5) }
        const r = super.takeDamage(boosted, attacker, game)
        if (r !== 'dead') {
          this.setState('guardbroken')
          this.hurtTimer = 0
        }
        return r
      }
      // 正面轻击:格挡,零伤害 + 火花 + 铛声
      game.spawnHitSparks(this.pos.x + this.facing * 16, this.pos.y - this.h * 0.55, (-this.facing) as 1 | -1, 6)
      game.playSFX('block-hold')
      game.hitStop(40)
      return 'blocked'
    }
    // 破防期间受击 ×1.5
    if (this.state === 'guardbroken') {
      return super.takeDamage({ ...hit, damage: Math.round(hit.damage * 1.5) }, attacker, game)
    }
    return super.takeDamage(hit, attacker, game)
  }

  getHitbox(): Hitbox | null {
    if (this.state !== 'attack_bash' && this.state !== 'attack_slam') return null
    const spec = this.attackKind === 'bash' ? BASH : SLAM
    const t = this.stateTime
    if (t < spec.telegraph || t > spec.telegraph + spec.active) return null
    if (this.attackKind === 'bash') {
      return this.frontBox(60, 50, -6, 16, 260, { hitStopMs: 90, trauma: 0.2 })
    }
    return this.frontBox(70, 60, 0, 20, 220, { hitStopMs: 100, trauma: 0.3, guardBreak: true })
  }

  protected think(dt: number, game: GameContext) {
    const player = game.player
    const px = player.pos.x + player.w / 2
    const dx = px - this.pos.x
    const dist = Math.abs(dx)

    if (this.state === 'guardbroken') {
      this.vel.x = approach(this.vel.x, 0, 1000 * dt)
      if (this.stateTime >= 1.5) this.setState('chase')
      groundPhysics(this, dt, game)
      return
    }

    if (!this.handleCommon(dt, game)) {
      switch (this.state) {
        case 'idle':
        case 'patrol':
          this.doPatrol(dt)
          this.checkAggro(game)
          break
        case 'chase': {
          if (dist > 600) {
            this.setState('return')
            break
          }
          this.facing = sign(dx)
          this.vel.x = this.facing * this.chaseSpeed
          if (this.attackCooldown <= 0) {
            if (dist < BASH.range) {
              this.attackKind = 'bash'
              this.attackCooldown = this.cd(1.8)
              this.nextAttackId()
              this.vel.x = 0
              this.setState('attack_bash')
              game.playSFX('swing-heavy')
            } else if (dist < SLAM.range) {
              this.attackKind = 'slam'
              this.attackCooldown = this.cd(2.4)
              this.nextAttackId()
              this.vel.x = 0
              this.setState('attack_slam')
              game.playSFX('swing-heavy')
            }
          }
          break
        }
        case 'attack_bash':
        case 'attack_slam': {
          const spec = this.attackKind === 'bash' ? BASH : SLAM
          this.vel.x = approach(this.vel.x, 0, 1600 * dt)
          // 下砸命中帧:地面小冲击波(震屏 + 尘雾)
          if (this.attackKind === 'slam' && this.stateTime >= spec.telegraph && this.stateTime - dt < spec.telegraph) {
            game.addTrauma(0.25)
            game.spawnDust(this.pos.x + this.facing * 40, this.pos.y)
          }
          if (this.stateTime >= spec.telegraph + spec.active + spec.recover) this.setState('chase')
          break
        }
        default:
          this.setState('patrol')
      }
    }
    groundPhysics(this, dt, game)
  }
}
