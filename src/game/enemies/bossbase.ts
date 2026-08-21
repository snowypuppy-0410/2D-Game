/**
 * Boss 基类(enemies.md §2 总则):
 * - 隐藏韧性条 Poise:重击(guardBreak)+25,弹反 +30,满100 → 4s 倒地硬直(受伤×1.5),随后清零。
 * - 阶段转换:HP≤50% 进 P2:1.5s 强制演出(吼叫+震屏0.6),P2 全部前摇 ×0.8。
 * - Boss 常驻霸体:普通受击不进 hurt,不击退;仅弹反/破韧/死亡改变状态。
 * - 死亡:慢动作 0.3×(1s)+ 崩解余烬。
 * 困难难度(§7):伤害×1.4,HP×1.3,冷却×0.75。
 */
import { Enemy } from '../Enemy'
import type { DamageResult, Entity, Facing, GameContext, Hitbox, Rect } from '../types'
import { diffMult, groundPhysics, sign } from './common'

export abstract class BossBase extends Enemy {
  phase: 1 | 2 = 1
  poise = 0
  /** 惩罚窗口伤害倍率(破韧/自晕/核心低垂时 >1) */
  protected vulnMult = 1
  /** 前摇倍率:P2 ×0.8 */
  protected telegraphMult = 1
  /** 冷却倍率(困难 ×0.75) */
  protected cdMult = 1
  protected arena: Rect | null = null
  /** 攻击盒 id 序列 */
  protected attackSeq = 0
  /** 近两次受击时间(薇丝格挡/厄瑞珀斯瞬移用) */
  protected hitTimes: number[] = []

  constructor(type: 'thrall', x: number, y: number, hp: number) {
    super(type, x, y, Math.round(hp * diffMult().hp))
    this.cdMult = diffMult().cd
    this.state = 'intro'
  }

  protected dmg(base: number): number {
    return Math.round(base * diffMult().dmg)
  }

  protected cd(base: number): number {
    return base * this.cdMult
  }

  /** 前摇时长(P2 ×0.8;厄瑞珀斯 P2 再 ×0.8) */
  protected tel(base: number): number {
    return base * this.telegraphMult
  }

  protected nextAttackId(): number {
    this.attackSeq++
    return this.id * 1000 + this.attackSeq
  }

  protected frontBox(w: number, h: number, yOff: number, damage: number, knockback: number, extra: Partial<Hitbox> = {}): Hitbox {
    return {
      id: this.id * 1000 + this.attackSeq,
      x: this.facing === 1 ? this.pos.x : this.pos.x - w,
      y: this.pos.y + yOff - h,
      w,
      h,
      damage: this.dmg(damage),
      knockback,
      hitStopMs: 90,
      trauma: 0.2,
      ...extra,
    }
  }

  takeDamage(hit: Hitbox, attacker: Entity, game: GameContext): DamageResult {
    if (this.dead || this.state === 'death') return 'dead'
    const final = Math.max(1, Math.round(hit.damage * this.vulnMult))
    this.hp -= final
    if (hit.burnDps) this.burnTimer = 3
    const dir = (attacker.pos.x <= this.pos.x ? 1 : -1) as Facing
    game.spawnHitSparks(this.pos.x, this.pos.y - this.h * 0.6, dir, 10)
    game.spawnDamageNumber(this.pos.x, this.pos.y - this.h - 10, final, this.vulnMult > 1 ? 'crit' : 'normal')
    this.hitTimes.push(game.time)
    // 韧性:重击 +25
    this.poise += hit.guardBreak ? 25 : 6
    if (this.hp <= 0) {
      this.hp = 0
      this.setState('death')
      game.slowMo(0.3, 1)
      game.spawnEmberBurst(this.pos.x, this.pos.y - this.h / 2, 60)
      game.addTrauma(0.6)
      game.playSFX('enemy-die')
      return 'dead'
    }
    if (this.poise >= 100 && this.state !== 'poisebreak') {
      this.poise = 0
      this.vulnMult = 1.5
      this.vel.x = 0
      this.setState('poisebreak') // 4s 倒地硬直
      game.hitStop(140)
      game.addTrauma(0.4)
      game.playSFX('guard-break')
      return 'hit'
    }
    this.onBossHit(hit, attacker, game)
    return 'hit'
  }

  /** 子类钩子:受击后的特殊反应(打断召唤/咏唱、触发瞬移/格挡等) */
  protected onBossHit(_hit: Hitbox, _attacker: Entity, _game: GameContext): void {}

  /** Boss 被弹反:硬直 0.8s,韧性 +30 */
  onParried(game: GameContext) {
    this.poise += 30
    if (this.poise >= 100) {
      this.poise = 0
      this.vulnMult = 1.5
      this.setState('poisebreak')
      game.playSFX('guard-break')
      return
    }
    this.parryStunTimer = 0.8
    this.vel.x = 0
    this.setState('stagger')
  }

  /** 子类战斗 AI(idle/walk/招式选择) */
  protected abstract fight(dt: number, game: GameContext): void

  /** 进 P2 时子类钩子(解锁新招式/演出) */
  protected onPhase2(_game: GameContext): void {}

  protected facePlayer(game: GameContext) {
    const px = game.player.pos.x + game.player.w / 2
    this.facing = sign(px - this.pos.x)
  }

  protected playerDist(game: GameContext): number {
    const px = game.player.pos.x + game.player.w / 2
    return Math.abs(px - this.pos.x)
  }

  /** Boss 房范围钳制 */
  protected clampArena() {
    if (!this.arena) return
    const half = this.w / 2
    this.pos.x = Math.max(this.arena.x + half, Math.min(this.arena.x + this.arena.w - half, this.pos.x))
  }

  protected think(dt: number, game: GameContext) {
    if (!this.arena && game.level.boss) this.arena = game.level.boss.arena

    // 阶段转换触发
    if (this.phase === 1 && this.hp <= this.maxHp * 0.5 && this.state !== 'phaseshift' && this.state !== 'intro') {
      this.phase = 2
      this.telegraphMult *= 0.8
      this.vel.x = 0
      this.setState('phaseshift')
      game.addTrauma(0.6)
      game.slowMo(0.5, 0.6)
      game.playSFX('charge-full') // 吼叫(名称表内最近似)
      this.onPhase2(game)
    }

    switch (this.state) {
      case 'intro':
        this.vel.x = 0
        if (this.stateTime >= 1.6) this.setState('idle')
        break
      case 'phaseshift':
        this.vel.x = 0
        if (this.stateTime >= 1.5) this.setState('idle')
        break
      case 'poisebreak':
        this.vel.x = 0
        if (this.stateTime >= 4) {
          this.vulnMult = 1
          this.setState('idle')
        }
        break
      case 'stagger':
        this.vel.x = 0
        if (this.parryStunTimer <= 0) this.setState('idle')
        break
      case 'stagger_long':
        this.vel.x = 0
        if (this.stateTime >= this.longStaggerTime) {
          this.vulnMult = 1
          this.setState('idle')
        }
        break
      default:
        this.fight(dt, game)
    }
    groundPhysics(this, dt, game)
    this.clampArena()
  }

  /** stagger_long 时长(子类设定,如薇丝三连全弹反 2s / 厄瑞珀斯咏唱打断 3s) */
  protected longStaggerTime = 2

  protected startLongStagger(sec: number, game: GameContext) {
    this.longStaggerTime = sec
    this.vulnMult = Math.max(this.vulnMult, 1.5)
    this.setState('stagger_long')
    game.hitStop(120)
    game.addTrauma(0.3)
  }
}
