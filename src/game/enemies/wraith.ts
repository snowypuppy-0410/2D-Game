/**
 * 怨烛妖 Wick Wraith(enemies.md §1.5)—— 飞行杂兵。
 * HP20 · 弹丸10 · 飞行70(正弦悬停,振幅30px,周期2s)
 * 行为:在玩家头顶 120px 盘旋,每2s 吐一颗弱追踪烬弹(速度200,寿命3s,转向率60°/s);
 *   受击坠落地面 1.5s(落地时任意攻击即死)。免疫击退。
 *
 * 实现说明:追踪弹通过持有投射物引用每步限速转向(60°/s)与寿命控制。
 */
import type { Entity, GameContext, Hitbox, Projectile } from '../types'
import { BaseEnemy, approach, groundPhysics, sign } from './common'

const HOVER_H = 120
const SPIT_CD = 2
const TURN_RATE = (60 * Math.PI) / 180 // 60°/s
const SHOT_LIFE = 3

interface HomingShot {
  p: Projectile
  life: number
}

export class Wraith extends BaseEnemy {
  private shots: HomingShot[] = []
  private hoverPhase = Math.random() * Math.PI * 2

  constructor(x: number, y: number) {
    super('wraith', x, y, 20)
    this.alertRange = 380
    this.patrolSpeed = 40
    this.chaseSpeed = 70
  }

  takeDamage(hit: Hitbox, attacker: Entity, game: GameContext) {
    if (this.dead || this.state === 'death') return 'dead'
    // 落地期间任意攻击即死
    if (this.state === 'downed' || this.state === 'fall') {
      const lethal: Hitbox = { ...hit, damage: this.hp + 999 }
      return super.takeDamage(lethal, attacker, game)
    }
    // 免疫击退:先记录速度,受击后清除击退分量
    const vx = this.vel.x
    const vy = this.vel.y
    const result = super.takeDamage(hit, attacker, game)
    this.vel.x = vx
    this.vel.y = vy
    if (result === 'hit') {
      // 受击 → 坠落(而非普通硬直)
      this.hurtTimer = 0
      this.setState('fall')
      this.vel.x = 0
      this.vel.y = 60
    }
    return result
  }

  getHitbox(): Hitbox | null {
    return null // 怨烛妖无近战判定,只有追踪烬弹
  }

  private spit(game: GameContext) {
    const player = game.player
    const tx = player.pos.x + player.w / 2
    const ty = player.pos.y + player.h / 2
    const dx = tx - this.pos.x
    const dy = ty - (this.pos.y - this.h / 2)
    const len = Math.hypot(dx, dy) || 1
    const p: Projectile = {
      pos: { x: this.pos.x, y: this.pos.y - this.h / 2 },
      vel: { x: (dx / len) * 200, y: (dy / len) * 200 },
      w: 12,
      h: 12,
      damage: this.dmg(10),
      rangeLeft: 3000,
      fromPlayer: false,
      dead: false,
      visual: 'wisp',
    }
    game.spawnProjectile(p)
    this.shots.push({ p, life: SHOT_LIFE })
    game.playSFX('ember-skill-wave')
  }

  protected think(dt: number, game: GameContext) {
    const player = game.player
    const px = player.pos.x + player.w / 2
    const py = player.pos.y + player.h
    const dx = px - this.pos.x
    const dist = Math.abs(dx)

    // ---- 追踪弹维护:弱追踪(60°/s)+ 3s 寿命 ----
    for (const s of this.shots) {
      const p = s.p
      if (p.dead) continue
      s.life -= dt
      if (s.life <= 0) {
        p.dead = true
        continue
      }
      const tx = player.pos.x + player.w / 2 - p.pos.x
      const ty = player.pos.y + player.h / 2 - p.pos.y
      const cur = Math.atan2(p.vel.y, p.vel.x)
      const want = Math.atan2(ty, tx)
      let d = want - cur
      while (d > Math.PI) d -= Math.PI * 2
      while (d < -Math.PI) d += Math.PI * 2
      const turn = Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, d))
      const speed = Math.hypot(p.vel.x, p.vel.y) || 200
      const a = cur + turn
      p.vel.x = Math.cos(a) * speed
      p.vel.y = Math.sin(a) * speed
    }
    this.shots = this.shots.filter((s) => !s.p.dead)

    switch (this.state) {
      case 'fall': {
        // 坠落:重力直到落地
        groundPhysics(this, dt, game)
        if (this.onGround) {
          this.setState('downed')
          game.spawnDust(this.pos.x, this.pos.y)
        }
        return
      }
      case 'downed':
        // 落地 1.5s,期间任意攻击即死(takeDamage 处理)
        this.vel.x = 0
        if (this.stateTime >= 1.5) {
          this.setState('rise')
        }
        return
      case 'rise':
        // 重新升空
        this.vel.y = -120
        this.pos.y += this.vel.y * dt
        if (this.stateTime >= 0.8) this.setState('chase')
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
          // 向玩家头顶 120px 的盘旋点移动 + 正弦悬停(振幅30,周期2s)
          const targetX = px + Math.sin(game.time * Math.PI + this.hoverPhase) * 30
          const targetY = py - HOVER_H + Math.sin(game.time * Math.PI + this.hoverPhase) * 30
          this.vel.x = approach(this.vel.x, Math.max(-70, Math.min(70, (targetX - this.pos.x) * 3)), 300 * dt)
          this.vel.y = approach(this.vel.y, Math.max(-70, Math.min(70, (targetY - this.pos.y) * 3)), 300 * dt)
          if (this.attackCooldown <= 0 && dist < 420) {
            this.attackCooldown = this.cd(SPIT_CD)
            this.setState('attack')
          }
          break
        }
        case 'attack':
          // 吐弹前摇 0.35s(鬼火大亮)
          this.vel.x = approach(this.vel.x, 0, 200 * dt)
          this.vel.y = approach(this.vel.y, 0, 200 * dt)
          if (this.stateTime >= 0.35) {
            this.spit(game)
            this.setState('chase')
          }
          break
        default:
          this.setState('patrol')
      }
    }

    // 飞行:无阻尼积分(不下坠),钳制在场地内
    this.pos.x += this.vel.x * dt
    this.pos.y += this.vel.y * dt
    const b = game.level.bounds
    this.pos.x = Math.max(b.x + 20, Math.min(b.x + b.w - 20, this.pos.x))
    this.pos.y = Math.max(b.y + 60, Math.min(b.y + b.h - 20, this.pos.y))
    this.onGround = false
  }
}
