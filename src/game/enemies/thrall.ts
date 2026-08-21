/**
 * 烬奴 Ember Thrall(enemies.md §1.1)—— 近战杂兵,教学沙包。
 * HP30 · 伤害10 · 移速60(追击90)· 警觉220px
 * 攻击:距 <64px → 前摇0.5s(裂纹光大亮)→ 挥抓 55×40(0.1s)→ 后摇0.6s
 * 特性:受击硬直0.25s;L3 上挑(高击退)可挑飞;死后崩解为余烬。
 */
import type { Entity, GameContext, Hitbox } from '../types'
import { BaseEnemy, approach, groundPhysics, sign } from './common'

const ATTACK = { telegraph: 0.5, active: 0.1, recover: 0.6, range: 64 }

export class Thrall extends BaseEnemy {
  constructor(x: number, y: number) {
    super('thrall', x, y, 30)
    this.alertRange = 220
    this.patrolSpeed = 40
    this.chaseSpeed = 90
    this.patrolRange = 90
  }

  takeDamage(hit: Hitbox, attacker: Entity, game: GameContext) {
    const result = super.takeDamage(hit, attacker, game)
    // L3 上挑(击退 ≥300)挑飞
    if ((result === 'hit' || result === 'dead') && hit.knockback >= 300) {
      this.vel.y = -380
      this.onGround = false
    }
    return result
  }

  getHitbox(): Hitbox | null {
    if (this.state !== 'attack') return null
    const t = this.stateTime
    if (t < ATTACK.telegraph || t > ATTACK.telegraph + ATTACK.active) return null
    return this.frontBox(55, 40, -8, 10, 140)
  }

  protected think(dt: number, game: GameContext) {
    const player = game.player
    const px = player.pos.x + player.w / 2
    const dx = px - this.pos.x
    const dist = Math.abs(dx)

    if (!this.handleCommon(dt, game)) {
      switch (this.state) {
        case 'idle':
        case 'patrol':
          this.doPatrol(dt)
          this.checkAggro(game)
          break
        case 'chase': {
          if (this.checkAggro(game)) break
          this.facing = sign(dx)
          this.vel.x = this.facing * this.chaseSpeed
          if (dist < ATTACK.range && Math.abs(player.pos.y + player.h - this.pos.y) < 40 && this.attackCooldown <= 0) {
            this.attackCooldown = this.cd(1.7)
            this.nextAttackId()
            this.vel.x = 0
            this.setState('attack')
            game.playSFX('swing-light') // 低吼/挥爪前奏(名称表内最近似)
          }
          break
        }
        case 'attack':
          this.vel.x = approach(this.vel.x, 0, 2000 * dt)
          if (this.stateTime >= ATTACK.telegraph + ATTACK.active + ATTACK.recover) this.setState('chase')
          break
        default:
          this.setState('patrol')
      }
    }
    groundPhysics(this, dt, game)
  }
}
