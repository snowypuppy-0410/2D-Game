/**
 * Boss II:机关剑姬 · 薇丝 Vess, the Clockwork Duelist(enemies.md §4)。
 * HP700 · 场地 1000×540 铁桥(两端无墙)。教学主题:弹反。
 *
 * 招式表:
 *  1. 三连斩「华尔兹」—— 每段前摇0.25s(剑尖紫光),三段连续突进斩,每段前移60px,12×3。
 *     三连全部弹反 → 直接硬直2s(教学正反馈)。[困难 P2:五连]
 *  2. 瞬身斩 —— 0.35s 化作齿轮雾消失 → 从玩家背后重现斩击 18(重现前0.2s 玩家身后紫光预兆)。
 *  3. 剑刃格挡 —— 玩家 2s 内命中3次以上高概率触发:架剑0.8s 免疫轻击;此时被打 → 反击斩 22。
 *  4. 齿轮齐射 —— 前摇0.6s 双臂展开 → 扇形5枚齿轮弹(380px/s,间距15°),8/枚(可弹反消除)。
 *  5. [P2] 超频圆舞 —— 蒸汽喷发0.5s → 高速旋转突进全场往返2次,20。
 *  6. [P2 被动] 过热蒸汽 —— 被逼至版边时脚下蒸汽 AOE 80×80 并把自己推开,10。防无限压制。
 */
import type { DamageResult, Entity, GameContext, Hitbox, Projectile } from '../types'
import { BossBase } from './bossbase'
import { approach, sign } from './common'

const STRAFE_SPEED = 120

export class Vess extends BossBase {
  private waltzStep = 0
  private waltzTotal = 3
  private waltzParries = 0
  private waltzCd = 0
  private gearCd = 0
  private blinkCd = 0
  private odCd = 0
  private steamCd = 0
  private odLegs = 0
  private odDir: 1 | -1 = 1
  private blockTriggered = false

  constructor(x: number, y: number) {
    super('thrall', x, y, 700)
    this.w = 40
    this.h = 64
  }

  protected onPhase2() {
    this.odCd = 2
    if (this.isHard()) this.waltzTotal = 5
  }

  private isHard(): boolean {
    return this.cdMult < 1
  }

  /** 玩家 2s 内命中 3 次以上 → 高概率架剑格挡(在 fight 中检查) */
  private recentHits(game: GameContext): number {
    this.hitTimes = this.hitTimes.filter((t) => game.time - t < 2)
    return this.hitTimes.length
  }

  takeDamage(hit: Hitbox, attacker: Entity, game: GameContext): DamageResult {
    if (this.state === 'blink_tel' || this.state === 'blink_mark') {
      game.spawnHitSparks(this.pos.x, this.pos.y - this.h * 0.55, this.facing, 4)
      return 'dodged'
    }
    // 剑刃格挡:免疫轻击;此时被打 → 反击斩
    if (this.state === 'block') {
      if (!hit.guardBreak) {
        game.spawnHitSparks(this.pos.x + this.facing * 14, this.pos.y - this.h * 0.55, (-this.facing) as 1 | -1, 8)
        game.playSFX('block-hold')
        game.hitStop(50)
        this.nextAttackId()
        this.setState('counter_hit')
        game.playSFX('swing-light')
        return 'blocked'
      }
    }
    return super.takeDamage(hit, attacker, game)
  }

  /** 弹反:华尔兹期间计数,全部弹反 → 硬直 2s */
  onParried(game: GameContext) {
    if (this.state === 'waltz_hit') {
      this.waltzParries++
      if (this.waltzParries >= this.waltzTotal) {
        this.waltzParries = 0
        this.startLongStagger(2, game)
        game.playSFX('parry')
        return
      }
      // 单次弹反只截停当前一剑，短暂停顿后继续下一段；这样“连续全弹反”确实可完成。
      this.vel.x = 0
      this.setState('waltz_parried')
      game.playSFX('parry')
      return
    }
    super.onParried(game)
  }

  getHitbox(): Hitbox | null {
    switch (this.state) {
      case 'waltz_hit':
        return this.frontBox(70, 44, -6, 12, 160, { hitStopMs: 70, trauma: 0.12 })
      case 'blink_hit':
        return this.frontBox(80, 50, -6, 18, 240, { hitStopMs: 90, trauma: 0.22 })
      case 'counter_hit':
        if (this.stateTime > 0.18) return null
        return this.frontBox(90, 50, -6, 22, 300, { hitStopMs: 110, trauma: 0.3 })
      case 'od_run':
        return this.frontBox(60, 60, 0, 20, 300, { hitStopMs: 100, trauma: 0.3 })
      case 'steam':
        if (this.stateTime > 0.25) return null
        return {
          id: this.id * 1000 + this.attackSeq,
          x: this.pos.x - 40,
          y: this.pos.y - 80,
          w: 80,
          h: 80,
          damage: this.dmg(10),
          knockback: 320,
          hitStopMs: 60,
          trauma: 0.15,
        }
    }
    return null
  }

  private fireGears(game: GameContext) {
    const baseAngle = 0 // 水平扇形,朝向 facing
    for (let i = -2; i <= 2; i++) {
      const a = baseAngle + (i * 15 * Math.PI) / 180
      const p: Projectile = {
        pos: { x: this.pos.x + this.facing * 16, y: this.pos.y - this.h * 0.6 },
        vel: { x: Math.cos(a) * 380 * this.facing, y: Math.sin(a) * 380 },
        w: 14,
        h: 14,
        damage: this.dmg(8),
        rangeLeft: 700,
        fromPlayer: false,
        dead: false,
        visual: 'gear',
      }
      game.spawnProjectile(p)
    }
    game.playSFX('swing-light')
  }

  protected fight(dt: number, game: GameContext) {
    if (this.gearCd > 0) this.gearCd -= dt
    if (this.waltzCd > 0) this.waltzCd -= dt
    if (this.blinkCd > 0) this.blinkCd -= dt
    if (this.odCd > 0) this.odCd -= dt
    if (this.steamCd > 0) this.steamCd -= dt
    const player = game.player
    const px = player.pos.x + player.w / 2
    const dx = px - this.pos.x
    const dist = Math.abs(dx)

    switch (this.state) {
      case 'idle': {
        this.facePlayer(game)
        this.vel.x = approach(this.vel.x, 0, 600 * dt)
        // 每次完整招式后留出明确观察/反击窗口，P2 仍略快但不会无缝连招。
        if (this.stateTime < (this.phase === 2 ? 0.52 : 0.72)) break
        // [P2 被动] 版边过热蒸汽
        if (this.phase === 2 && this.steamCd <= 0 && this.arena) {
          const nearEdge =
            this.pos.x < this.arena.x + 60 || this.pos.x > this.arena.x + this.arena.w - 60
          if (nearEdge && dist < 90) {
            this.steamCd = this.cd(4)
            this.nextAttackId()
            this.setState('steam')
            // 把自己推向场心
            this.vel.x = sign(this.arena.x + this.arena.w / 2 - this.pos.x) * 320
            game.playSFX('ember-skill-burn')
            break
          }
        }
        // 剑刃格挡:2s 内被打 3 次以上高概率触发
        if (!this.blockTriggered && this.recentHits(game) >= 3 && Math.random() < 0.7) {
          this.blockTriggered = true
          this.setState('block')
          break
        }
        // [P2] 超频圆舞
        if (this.phase === 2 && this.odCd <= 0 && dist > 200) {
          this.odCd = this.cd(10)
          this.setState('od_tel')
          game.playSFX('charge-full')
          break
        }
        if (dist < 110 && this.waltzCd <= 0) {
          this.waltzCd = this.cd(2.8)
          this.waltzStep = 0
          this.waltzParries = 0
          this.setState('waltz_tel')
        } else if (this.blinkCd <= 0 && dist < 400) {
          this.blinkCd = this.cd(5.8)
          this.setState('blink_tel')
        } else if (this.gearCd <= 0) {
          this.gearCd = this.cd(6.5)
          this.setState('gear_tel')
        } else {
          this.setState('walk')
        }
        break
      }
      case 'walk':
        // 芭蕾般滑步,保持 ~120px
        this.facePlayer(game)
        this.vel.x = dist > 120 ? this.facing * STRAFE_SPEED : -this.facing * STRAFE_SPEED * 0.6
        if (this.stateTime > 0.8) this.setState('idle')
        break

      /* ---- 三连斩「华尔兹」 ---- */
      case 'waltz_tel':
        this.vel.x = 0
        this.facePlayer(game)
        if (this.stateTime >= this.tel(0.32)) {
          this.waltzStep++
          this.nextAttackId()
          this.setState('waltz_hit')
          game.playSFX('swing-light')
        }
        break
      case 'waltz_hit':
        // 每段前移 60px(0.1s 内 600px/s)
        this.vel.x = this.facing * 600
        if (this.stateTime >= 0.1) {
          this.vel.x = 0
          if (this.waltzStep < this.waltzTotal) this.setState('waltz_tel')
          else this.setState('recover')
        }
        break
      case 'waltz_parried':
        this.vel.x = 0
        if (this.stateTime >= 0.22) this.setState('waltz_tel')
        break

      /* ---- 瞬身斩 ---- */
      case 'blink_tel':
        this.vel.x = 0
        if (this.stateTime >= this.tel(0.32)) {
          // 先在玩家背后留下 0.2s 的落点预兆，再发动斩击。
          const behind = px + player.facing * -56
          this.pos.x = behind
          this.facing = sign(px - this.pos.x)
          this.clampArena()
          this.setState('blink_mark')
        }
        break
      case 'blink_mark':
        this.vel.x = 0
        this.facePlayer(game)
        if (this.stateTime >= this.tel(0.24)) {
          this.nextAttackId()
          this.setState('blink_hit')
          game.playSFX('swing-light')
        }
        break
      case 'blink_hit':
        this.vel.x = this.facing * 240
        if (this.stateTime >= 0.12) {
          this.vel.x = 0
          this.setState('recover')
        }
        break

      /* ---- 剑刃格挡 / 反击 ---- */
      case 'block':
        this.vel.x = 0
        if (this.stateTime >= 0.8) {
          this.blockTriggered = false
          this.hitTimes = []
          this.setState('idle')
        }
        break
      case 'counter_hit':
        this.vel.x = this.facing * 300
        if (this.stateTime >= 0.3) {
          this.vel.x = 0
          this.blockTriggered = false
          this.hitTimes = []
          this.setState('recover')
        }
        break

      /* ---- 齿轮齐射 ---- */
      case 'gear_tel':
        this.vel.x = 0
        if (this.stateTime >= this.tel(0.75)) {
          this.fireGears(game)
          this.setState('recover')
        }
        break

      /* ---- [P2] 超频圆舞 ---- */
      case 'od_tel':
        this.vel.x = 0
        if (this.stateTime >= this.tel(0.65)) {
          this.odLegs = 4 // 往返 2 次 = 4 段
          this.odDir = this.facing
          this.nextAttackId()
          this.setState('od_run')
          game.playSFX('swing-heavy')
        }
        break
      case 'od_run': {
        this.vel.x = this.odDir * 620
        this.facing = this.odDir
        const a = this.arena
        const atEdge = a
          ? (this.odDir === 1 && this.pos.x >= a.x + a.w - this.w / 2 - 6) ||
            (this.odDir === -1 && this.pos.x <= a.x + this.w / 2 + 6)
          : false
        if (atEdge) {
          this.odLegs--
          this.odDir = (this.odDir * -1) as 1 | -1
          this.nextAttackId() // 每段独立判定
          game.spawnDust(this.pos.x, this.pos.y)
          if (this.odLegs <= 0) {
            this.vel.x = 0
            this.setState('recover')
          }
        }
        break
      }

      /* ---- [P2 被动] 过热蒸汽 ---- */
      case 'steam':
        this.vel.x = approach(this.vel.x, 0, 500 * dt)
        if (this.stateTime >= 0.4) this.setState('idle')
        break

      case 'recover':
        this.vel.x = approach(this.vel.x, 0, 800 * dt)
        if (this.stateTime >= 0.7) this.setState('idle')
        break

      default:
        this.setState('idle')
    }
  }
}
