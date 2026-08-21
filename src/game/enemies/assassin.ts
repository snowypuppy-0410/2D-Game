/**
 * 影刃刺客 Shade Assassin(enemies.md §1.3)—— 敏捷型。
 * HP36 · 伤害14 · 游走200(突进480)· 警觉360px
 * 行为:绕玩家弧线游走(保持180px,每秒25%换向)→ 停顿0.4s(压低+紫光,预警)
 *   → 直线突进斩(480px/s,60×36)→ 穿过玩家 → 收招硬直0.8s(背部受击×1.5,惩罚窗口)→ 后跳拉开。
 * 特性:可被弹反(硬直1.2s,基类默认);HP<30% 攻击频率翻倍。
 */
import type { Entity, GameContext, Hitbox } from '../types'
import { BaseEnemy, approach, groundPhysics, sign } from './common'

const ORBIT_R = 180
const DASH_SPEED = 480
const DASH_LEN = 300

export class Assassin extends BaseEnemy {
  private orbitDir: 1 | -1 = 1
  private dashDir: 1 | -1 = 1
  private dashStartX = 0

  constructor(x: number, y: number) {
    super('assassin', x, y, 36)
    this.alertRange = 360
    this.patrolSpeed = 50
    this.chaseSpeed = 200
    this.attackCooldown = 1.2
  }

  takeDamage(hit: Hitbox, attacker: Entity, game: GameContext) {
    // 收招硬直期间背部受击 ×1.5(惩罚窗口)
    if (this.state === 'recover') {
      const behind = (attacker.pos.x - this.pos.x) * this.facing < 0
      if (behind) {
        const boosted: Hitbox = { ...hit, damage: Math.round(hit.damage * 1.5) }
        const r = super.takeDamage(boosted, attacker, game)
        if (r === 'hit' || r === 'dead') {
          game.spawnDamageNumber(this.pos.x, this.pos.y - this.h - 16, Math.round(hit.damage * 1.5), 'crit')
        }
        return r
      }
    }
    return super.takeDamage(hit, attacker, game)
  }

  getHitbox(): Hitbox | null {
    if (this.state !== 'dash') return null
    return this.frontBox(60, 36, -10, 14, 200, { hitStopMs: 80, trauma: 0.18 })
  }

  protected think(dt: number, game: GameContext) {
    const player = game.player
    const px = player.pos.x + player.w / 2
    const dx = px - this.pos.x
    const dist = Math.abs(dx)
    // HP<30% 游走/攻击频率翻倍
    const enrage = this.hp < this.maxHp * 0.3 ? 0.5 : 1

    if (!this.handleCommon(dt, game)) {
      switch (this.state) {
        case 'idle':
        case 'patrol':
          this.doPatrol(dt)
          this.checkAggro(game)
          break
        case 'chase': {
          // 弧线游走:保持 180px 半径,切向移动,25%/s 换向
          if (dist > 600) {
            this.setState('return')
            break
          }
          if (Math.random() < 0.25 * dt * (enrage === 0.5 ? 2 : 1)) this.orbitDir = (this.orbitDir * -1) as 1 | -1
          this.facing = sign(dx)
          const radial = dist - ORBIT_R // >0 需靠近
          const radialSpeed = Math.max(-1, Math.min(1, radial / 60)) * this.chaseSpeed
          const tangent = this.orbitDir * this.chaseSpeed * 0.8
          // 径向保距 + 切向游走(横版近似,主要水平分量)
          this.vel.x = sign(dx) * radialSpeed + tangent * (dist < ORBIT_R * 1.4 ? 1 : 0)
          if (this.attackCooldown <= 0 && dist < 320) {
            this.attackCooldown = this.cd(2.2 * enrage)
            this.setState('crouch') // 停顿预警 0.4s
            this.vel.x = 0
          }
          break
        }
        case 'crouch':
          this.vel.x = approach(this.vel.x, 0, 1600 * dt)
          this.facing = sign(dx)
          if (this.stateTime >= 0.4) {
            this.dashDir = sign(dx)
            this.facing = this.dashDir
            this.dashStartX = this.pos.x
            this.nextAttackId()
            this.setState('dash')
            game.playSFX('swing-light')
          }
          break
        case 'dash':
          this.vel.x = this.dashDir * DASH_SPEED
          if (Math.abs(this.pos.x - this.dashStartX) >= DASH_LEN || this.stateTime > 0.7) {
            this.vel.x = 0
            this.setState('recover') // 收招硬直 0.8s(惩罚窗口)
          }
          break
        case 'recover':
          this.vel.x = approach(this.vel.x, 0, 800 * dt)
          if (this.stateTime >= 0.8) {
            this.setState('retreat')
            this.vel.x = -this.facing * 280
            this.vel.y = -180 // 后跳拉开
            this.onGround = false
          }
          break
        case 'retreat':
          if (this.stateTime >= 0.3) this.setState('chase')
          break
        default:
          this.setState('patrol')
      }
    }
    groundPhysics(this, dt, game)
  }
}
