/**
 * 掷火者 Cinder Lobber(enemies.md §1.2)—— 远程杂兵。
 * HP24 · 弹丸12 · 警觉420px;与玩家保持 260–380px,<140px 转身逃跑(80px/s)。
 * 每2.5s 投掷:前摇0.7s(火球高举)→ 抛物线火球(初速320,重力900)→ 落地炸开 60×40。
 * 火球可被轻击/重击打回:打回后 fromPlayer 反转,命中掷火者伤害 ×2。
 *
 * 重力与落地爆炸由 Game 的投射物管线维护，因此发射者死亡不会改变弹道。
 */
import type { GameContext, Hitbox, Projectile } from '../types'
import { BaseEnemy, approach, groundPhysics, groundYAt, sign } from './common'

const GRAV = 900
const THROW_CD = 2.5
const TELEGRAPH = 0.7

interface Fireball {
  p: Projectile
  reflected: boolean
}

export class Lobber extends BaseEnemy {
  private shots: Fireball[] = []
  private thrown = false

  constructor(x: number, y: number) {
    super('lobber', x, y, 24)
    this.alertRange = 420
    this.patrolSpeed = 30
    this.chaseSpeed = 80
  }

  getHitbox(): Hitbox | null {
    return null
  }

  /** 玩家近战命中火球 → 打回(伤害×2,反向追踪掷火者) */
  private checkReflect(game: GameContext) {
    // Player 实现含 getHitbox(Damageable 接口未声明,做安全窄化)
    const pHit = (game.player as unknown as { getHitbox?: () => Hitbox | null }).getHitbox?.()
    if (!pHit) return
    for (const s of this.shots) {
      const p = s.p
      if (p.dead || p.fromPlayer) continue
      const r = { x: p.pos.x - p.w / 2, y: p.pos.y - p.h / 2, w: p.w, h: p.h }
      if (pHit.x < r.x + r.w && pHit.x + pHit.w > r.x && pHit.y < r.y + r.h && pHit.y + pHit.h > r.y) {
        p.fromPlayer = true
        p.damage = this.dmg(24) // 打回 ×2
        p.rangeLeft = 1200
        const dx = this.pos.x - p.pos.x
        const dy = this.pos.y - this.h / 2 - p.pos.y
        const len = Math.hypot(dx, dy) || 1
        p.vel.x = (dx / len) * 460
        p.vel.y = (dy / len) * 460
        p.gravity = 0
        p.groundY = undefined
        p.impactRadius = undefined
        s.reflected = true
        game.spawnHitSparks(p.pos.x, p.pos.y, sign(dx), 8, true)
        game.playSFX('parry')
        game.hitStop(60)
      }
    }
  }

  private throwFireball(game: GameContext) {
    const player = game.player
    const tx = player.pos.x + player.w / 2
    const ty = player.pos.y + player.h
    const sx = this.pos.x + this.facing * 10
    const sy = this.pos.y - this.h + 6
    const dist = Math.abs(tx - sx)
    // 选飞行时间,反解初速(初速量级 ≈320)
    const T = Math.min(1.3, Math.max(0.7, dist / 300))
    const vx = (tx - sx) / T
    const vy = (ty - 10 - sy - 0.5 * GRAV * T * T) / T
    const p: Projectile = {
      pos: { x: sx, y: sy },
      vel: { x: vx, y: vy },
      w: 14,
      h: 14,
      damage: this.dmg(12),
      rangeLeft: 2000,
      fromPlayer: false,
      burnDps: 3,
      dead: false,
      gravity: GRAV,
      groundY: groundYAt(game, tx, ty - 60),
      impactRadius: { x: 30, y: 40 },
      visual: 'fireball',
    }
    game.spawnProjectile(p)
    this.shots.push({ p, reflected: false })
    game.playSFX('ember-skill-burn')
    this.nextAttackId()
  }

  protected think(dt: number, game: GameContext) {
    const player = game.player
    const px = player.pos.x + player.w / 2
    const dx = px - this.pos.x
    const dist = Math.abs(dx)

    // ---- 投射物打回检测（飞行/落地由 Game 维护） ----
    this.shots = this.shots.filter((s) => !s.p.dead)
    this.checkReflect(game)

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
          // 保持 260–380px;<140px 逃跑
          if (dist < 140) this.vel.x = -this.facing * this.chaseSpeed
          else if (dist < 260) this.vel.x = -this.facing * this.chaseSpeed * 0.7
          else if (dist > 380) this.vel.x = this.facing * this.chaseSpeed
          else this.vel.x = approach(this.vel.x, 0, 600 * dt)
          if (this.attackCooldown <= 0 && dist < 460) {
            this.attackCooldown = this.cd(THROW_CD)
            this.thrown = false
            this.setState('attack')
          }
          break
        }
        case 'attack':
          this.vel.x = approach(this.vel.x, 0, 1200 * dt)
          this.facing = sign(dx)
          if (!this.thrown && this.stateTime >= TELEGRAPH) {
            this.thrown = true
            this.throwFireball(game)
          }
          if (this.stateTime >= TELEGRAPH + 0.35) this.setState('chase')
          break
        default:
          this.setState('patrol')
      }
    }
    groundPhysics(this, dt, game)
  }
}
