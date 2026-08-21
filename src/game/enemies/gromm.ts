/**
 * Boss I:腐殖巨像 · 葛罗姆 Gromm, the Rot Colossus(enemies.md §3)。
 * HP600 · 场地 1200×540 平地两端有墙。教学主题:翻滚与攻击窗口。
 *
 * 招式表:
 *  1. 砸地重锤 —— 前摇0.8s(双臂高举+地面烬红范围圈)→ 拳点140×120 + 左右220px 地面冲击波
 *     (合并为地面宽判定盒,跳跃可躲)伤害25 → 手臂插地1.6s:头部核心低垂,伤害×2 窗口。
 *  2. 挥臂横扫 —— 前摇0.6s → 面前260×80,伤害20 → 后摇1.0s(可翻滚穿裆)。
 *  3. 腐殖召唤 —— HP<60% 解锁,仰天吼1.0s(无霸体:累计受创60即打断)→ 地缝爬出2只烬奴(场上最多2)。
 *  4. [P2] 蛮牛冲锋 —— 前摇0.9s 低头刨地 → 340px/s 冲锋至墙;撞墙自晕1.5s(大惩罚窗口,×1.5),正面撞上30。
 *
 * 核心机制:砸地后输出窗口 + 引冲锋撞墙;常态近战修脚伤害 ×0.7。
 */
import { Enemy } from '../Enemy'
import type { GameContext, Hitbox } from '../types'
import { Thrall } from './thrall'
import { BossBase } from './bossbase'
import { approach, sign } from './common'

const WALK_SPEED = 40

export class Gromm extends BossBase {
  private summonCd = 0
  private chargeCd = 0
  private summonTaken = 0
  private chargeDir: 1 | -1 = 1

  constructor(x: number, y: number) {
    super('thrall', x, y, 600)
    this.w = 90
    this.h = 130
  }

  /** 常态修脚 ×0.7;输出窗口(slam_window ×2 / charge_stun ×1.5 / poisebreak ×1.5) */
  takeDamage(hit: Hitbox, attacker: Parameters<BossBase['takeDamage']>[1], game: GameContext) {
    const foot = this.vulnMult === 1 && !hit.isProjectile ? 0.7 : 1
    return super.takeDamage({ ...hit, damage: hit.damage * foot }, attacker, game)
  }

  /** 腐殖召唤期间累计受创 60 → 打断 */
  protected onBossHit(hit: Hitbox, _a: unknown, game: GameContext) {
    if (this.state === 'summon') {
      this.summonTaken += hit.damage
      if (this.summonTaken >= 60) {
        this.startLongStagger(1.2, game as GameContext)
        game.playSFX('guard-break')
      }
    }
  }

  getHitbox(): Hitbox | null {
    switch (this.state) {
      case 'slam_hit': {
        // 拳点 + 左右 220px 地面冲击波合并(跳跃可躲)
        return {
          id: this.id * 1000 + this.attackSeq,
          x: this.pos.x - 220,
          y: this.pos.y - 70,
          w: 440,
          h: 70,
          damage: this.dmg(25),
          knockback: 320,
          hitStopMs: 130,
          trauma: 0.5,
        }
      }
      case 'sweep_hit':
        return this.frontBox(260, 80, -10, 20, 260, { hitStopMs: 100, trauma: 0.3 })
      case 'charge':
        return this.frontBox(100, 110, 0, 30, 380, { hitStopMs: 120, trauma: 0.4 })
    }
    return null
  }

  private countThralls(game: GameContext): number {
    const g = game as unknown as { enemies?: Enemy[] }
    return (g.enemies ?? []).filter((e) => !e.dead && e.state !== 'death').length
  }

  private summonThralls(game: GameContext) {
    const g = game as unknown as { enemies?: Enemy[] }
    if (!g.enemies) return
    for (const off of [-150, 150]) {
      const t = new Thrall(this.pos.x + off, this.pos.y)
      t.setState('alert')
      g.enemies.push(t)
      game.spawnEmberBurst(this.pos.x + off, this.pos.y - 20, 12)
    }
    game.playSFX('enemy-die') // 地缝撕裂声近似
  }

  protected fight(dt: number, game: GameContext) {
    if (this.summonCd > 0) this.summonCd -= dt
    if (this.chargeCd > 0) this.chargeCd -= dt
    const player = game.player
    const px = player.pos.x + player.w / 2
    const dx = px - this.pos.x
    const dist = Math.abs(dx)

    switch (this.state) {
      case 'idle': {
        this.facePlayer(game)
        this.vel.x = approach(this.vel.x, 0, 400 * dt)
        if (this.stateTime < 0.3) break
        // ---- 招式选择 ----
        if (this.hp < this.maxHp * 0.6 && this.summonCd <= 0 && this.countThralls(game) < 2) {
          this.summonCd = this.cd(9)
          this.summonTaken = 0
          this.setState('summon')
          game.playSFX('charge-full')
          break
        }
        if (this.phase === 2 && this.chargeCd <= 0 && dist > 320) {
          this.chargeCd = this.cd(6)
          this.setState('charge_tel')
          break
        }
        if (dist < 170) {
          this.nextAttackId()
          this.setState(Math.random() < 0.5 ? 'slam_tel' : 'sweep_tel')
        } else if (dist < 300) {
          this.nextAttackId()
          this.setState('sweep_tel')
        } else {
          this.setState('walk')
        }
        break
      }
      case 'walk':
        this.facePlayer(game)
        this.vel.x = this.facing * WALK_SPEED
        if (dist < 280) this.setState('idle')
        break

      /* ---- 砸地重锤 ---- */
      case 'slam_tel':
        this.vel.x = 0
        if (this.stateTime >= this.tel(0.8)) {
          this.setState('slam_hit')
          game.addTrauma(0.5)
          game.playSFX('hit-heavy')
          game.spawnDust(this.pos.x + this.facing * 70, this.pos.y)
        }
        break
      case 'slam_hit':
        if (this.stateTime >= 0.15) {
          // 手臂插地 1.6s:头部核心低垂发亮,伤害 ×2 窗口
          this.vulnMult = 2
          this.setState('slam_window')
        }
        break
      case 'slam_window':
        if (this.stateTime >= 1.6) {
          this.vulnMult = 1
          this.setState('idle')
        }
        break

      /* ---- 挥臂横扫 ---- */
      case 'sweep_tel':
        this.vel.x = 0
        if (this.stateTime >= this.tel(0.6)) {
          this.setState('sweep_hit')
          game.playSFX('swing-heavy')
        }
        break
      case 'sweep_hit':
        if (this.stateTime >= 0.12) this.setState('recover')
        break

      /* ---- 腐殖召唤 ---- */
      case 'summon':
        this.vel.x = 0
        if (this.stateTime >= this.tel(1.0)) {
          this.summonThralls(game)
          this.setState('recover')
        }
        break

      /* ---- [P2] 蛮牛冲锋 ---- */
      case 'charge_tel':
        this.vel.x = 0
        this.facePlayer(game)
        if (this.stateTime >= this.tel(0.9)) {
          this.chargeDir = sign(dx)
          this.facing = this.chargeDir
          this.nextAttackId()
          this.setState('charge')
          game.playSFX('swing-heavy')
        }
        break
      case 'charge': {
        this.vel.x = this.chargeDir * 340
        // 撞墙判定:到达场地边缘
        const a = this.arena
        const hitWall = a
          ? (this.chargeDir === 1 && this.pos.x >= a.x + a.w - this.w / 2 - 4) ||
            (this.chargeDir === -1 && this.pos.x <= a.x + this.w / 2 + 4)
          : Math.abs(this.pos.x - (this.pos.x + this.vel.x * dt)) < 0
        if (hitWall) {
          this.vel.x = 0
          this.vulnMult = 1.5 // 撞墙自晕 1.5s:大惩罚窗口
          this.setState('charge_stun')
          game.addTrauma(0.6)
          game.hitStop(120)
          game.spawnDust(this.pos.x, this.pos.y)
          game.playSFX('guard-break')
        }
        break
      }
      case 'charge_stun':
        if (this.stateTime >= 1.5) {
          this.vulnMult = 1
          this.setState('idle')
        }
        break

      case 'recover':
        this.vel.x = 0
        if (this.stateTime >= 1.0) this.setState('idle')
        break

      default:
        this.setState('idle')
    }
  }
}
