/**
 * Boss III:夜之王 · 厄瑞珀斯 Erebos, the Night King(enemies.md §5)。
 * HP900 · 场地 1400×540 王座厅。综合考验全部机制。
 *
 * P1「夜幕君王」(100%–50%):
 *  1. 黑炎横斩 —— 前摇0.45s(黑焰轨迹预警)→ 面前200×90,18。
 *  2. 永夜地刺 —— 前摇0.5s 抬手 → 玩家脚下连续3次紫圈,0.5s 后刺出(追踪),每刺60×120,20。
 *  3. 暗噬波 —— 前摇0.6s 剑插地 → 贴地黑暗波双向宽全场,高50(跳跃可躲),15。
 *  4. 瞬移 —— 受击4次后概率触发:化黑雾,出现在玩家160px 外。
 *
 * P2「永夜降临」(≤50%,全招式再提速20%,即前摇 ×0.64):
 *  5. 暗雨 —— 跃至空中,全场落12颗黑暗弹(困难18颗),15/颗。
 *  6. 烬力汲取 —— 黑雾连线玩家2s:玩家烬力 −10/s,>300px 拉断,8。
 *  7. 终焉咏唱(HP≤10% 仅一次)—— 场心咏唱3s;3s 内命中5次打断(硬直3s),否则全场爆炸50。
 */
import type { Entity, GameContext, Hitbox, Projectile } from '../types'
import { BossBase } from './bossbase'
import { approach, groundYAt, sign } from './common'

const WALK_SPEED = 70

interface Spike {
  x: number
  y: number
  queueAt: number
  fireAt: number
  firedUntil: number
}

export class Erebos extends BossBase {
  private spikeCd = 0
  private waveCd = 0
  private rainCd = 0
  private drainCd = 0
  private drainPulse = 0
  private drainHealBank = 0
  private spikes: Spike[] = []
  private spikeQueued = 0
  private rainTimer = 0
  private rainLeft = 0
  private hitsSinceBlink = 0
  private wantBlink = false
  private finaleUsed = false
  private finaleHits = 0
  /** 最近一步的玩家中心 x(getHitbox 无 game 参数,在 fight 中缓存) */
  private lastPx = 0
  private lastPy = 0

  constructor(x: number, y: number) {
    super('thrall', x, y, 900)
    this.w = 48
    this.h = 84
  }

  /** 进入非地刺状态时清空残留队列(防止破韧/阶段切换后误触发) */
  protected onEnterState(state: string) {
    if (state !== 'spikes') this.spikes = []
  }

  protected onPhase2(game: GameContext) {
    // 「永夜降临」:全招式再提速 20%(基类已 ×0.8,此处再 ×0.8 → 0.64)
    this.telegraphMult *= 0.8
    this.rainCd = 1.5
    game.addTrauma(0.4)
  }

  /** 受击 4 次后 50% 概率瞬移;终焉咏唱期间计打断次数 */
  protected onBossHit(_hit: Hitbox, _attacker: Entity, game: GameContext) {
    if (this.state === 'finale') {
      this.finaleHits++
      if (this.finaleHits >= 5) {
        this.finaleUsed = true
        this.startLongStagger(3, game) // 打断 → 硬直 3s
        game.playSFX('guard-break')
      }
      return
    }
    this.hitsSinceBlink++
    if (this.hitsSinceBlink >= 4 && Math.random() < 0.5) {
      this.hitsSinceBlink = 0
      this.wantBlink = true
    }
  }

  getHitbox(): Hitbox | null {
    switch (this.state) {
      case 'slash_hit':
        if (this.stateTime > 0.16) return null
        return this.frontBox(200, 90, -10, 18, 260, { hitStopMs: 100, trauma: 0.28 })
      case 'spikes': {
        // 活动中的地刺 60×120
        const now = this.spikes.find((s) => s.firedUntil > 0)
        if (!now) return null
        return {
          id: this.id * 1000 + this.attackSeq,
          x: now.x - 30,
          y: now.y - 120,
          w: 60,
          h: 120,
          damage: this.dmg(20),
          knockback: 200,
          hitStopMs: 90,
          trauma: 0.25,
        }
      }
      case 'drain': {
        // 黑雾连线:Boss 与玩家之间的细长判定(<300px 才维持)
        const d = this.lastPx - this.pos.x
        if (Math.abs(d) > 300) return null
        const w = Math.abs(d)
        return {
          id: this.id * 1000 + this.attackSeq,
          x: d > 0 ? this.pos.x : this.lastPx,
          y: this.pos.y - this.h + 10,
          w,
          h: 24,
          damage: this.dmg(8),
          knockback: 0,
          hitStopMs: 40,
          trauma: 0.1,
        }
      }
      case 'finale_boom': {
        // 全场爆炸
        const a = this.arena
        if (!a) return null
        return {
          id: this.id * 1000 + this.attackSeq,
          x: a.x,
          y: a.y,
          w: a.w,
          h: a.h,
          damage: this.dmg(50),
          knockback: 400,
          hitStopMs: 200,
          trauma: 1,
        }
      }
    }
    return null
  }

  drawWorldEffects(ctx: CanvasRenderingContext2D) {
    if (this.state === 'spikes') {
      for (const s of this.spikes) {
        const warning = s.firedUntil <= 0 && this.stateTime < s.fireAt
        const active = s.firedUntil > 0
        if (!warning && !active) continue
        ctx.save()
        if (warning) {
          const progress = Math.max(0, Math.min(1, (this.stateTime - s.queueAt) / Math.max(0.01, s.fireAt - s.queueAt)))
          ctx.globalAlpha = 0.28 + progress * 0.55
          ctx.strokeStyle = progress > 0.7 ? '#E8DEFF' : '#7C4DFF'
          ctx.shadowColor = '#7C4DFF'
          ctx.shadowBlur = 8 + progress * 14
          ctx.lineWidth = 2 + progress
          ctx.beginPath()
          ctx.ellipse(s.x, s.y - 2, 30, 8, 0, 0, Math.PI * 2)
          ctx.stroke()
        } else {
          ctx.globalAlpha = Math.min(1, s.firedUntil / 0.05)
          ctx.fillStyle = 'rgba(76,29,149,.72)'
          ctx.strokeStyle = '#C9B8FF'
          ctx.shadowColor = '#7C4DFF'
          ctx.shadowBlur = 18
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(s.x - 26, s.y)
          ctx.lineTo(s.x - 8, s.y - 108)
          ctx.lineTo(s.x, s.y - 82)
          ctx.lineTo(s.x + 11, s.y - 120)
          ctx.lineTo(s.x + 28, s.y)
          ctx.closePath()
          ctx.fill()
          ctx.stroke()
        }
        ctx.restore()
      }
    }
    if (this.state === 'drain' && Math.abs(this.lastPx - this.pos.x) <= 300) {
      ctx.save()
      ctx.globalAlpha = 0.55 + Math.sin(this.stateTime * 16) * 0.18
      ctx.strokeStyle = '#9B6DFF'
      ctx.shadowColor = '#4C1D95'
      ctx.shadowBlur = 16
      ctx.lineWidth = 4
      ctx.setLineDash([7, 6])
      ctx.beginPath()
      ctx.moveTo(this.pos.x, this.pos.y - this.h * 0.58)
      ctx.quadraticCurveTo((this.pos.x + this.lastPx) / 2, this.pos.y - this.h - 24, this.lastPx, this.lastPy - 24)
      ctx.stroke()
      ctx.restore()
    }
  }

  private fireDarkWave(game: GameContext) {
    for (const dir of [1, -1] as const) {
      const p: Projectile = {
        pos: { x: this.pos.x + dir * 20, y: this.pos.y - 25 },
        vel: { x: dir * 300, y: 0 },
        w: 40,
        h: 50,
        damage: this.dmg(15),
        rangeLeft: this.arena ? this.arena.w : 1200,
        fromPlayer: false,
        dead: false,
        visual: 'dark_wave',
      }
      game.spawnProjectile(p)
    }
    game.playSFX('ember-skill-wave')
    game.addTrauma(0.2)
  }

  protected fight(dt: number, game: GameContext) {
    if (this.spikeCd > 0) this.spikeCd -= dt
    if (this.waveCd > 0) this.waveCd -= dt
    if (this.rainCd > 0) this.rainCd -= dt
    if (this.drainCd > 0) this.drainCd -= dt
    const player = game.player
    const px = player.pos.x + player.w / 2
    const py = player.pos.y + player.h
    const dx = px - this.pos.x
    const dist = Math.abs(dx)
    this.lastPx = px
    this.lastPy = py

    // ---- 地刺队列维护(追踪:出刺前 0.5s 记录玩家脚下) ----
    for (const s of this.spikes) {
      if (s.firedUntil > 0) {
        s.firedUntil -= dt
        if (s.firedUntil <= 0) s.firedUntil = 0
      } else if (this.stateTime >= s.fireAt) {
        s.firedUntil = 0.12
        this.nextAttackId()
        game.spawnHitSparks(s.x, s.y - 40, 1, 10)
        game.playSFX('hit-heavy')
      }
    }
    this.spikes = this.spikes.filter((s) => this.stateTime < s.fireAt + 1)

    // ---- 瞬移(受击4次后触发) ----
    if (this.wantBlink && (this.state === 'idle' || this.state === 'walk')) {
      this.wantBlink = false
      game.spawnEmberBurst(this.pos.x, this.pos.y - this.h / 2, 16)
      this.pos.x = px + (Math.random() < 0.5 ? 1 : -1) * 160
      this.clampArena()
      this.facePlayer(game)
      game.spawnEmberBurst(this.pos.x, this.pos.y - this.h / 2, 16)
      game.playSFX('roll')
      this.setState('idle')
      return
    }

    // ---- 终焉咏唱(HP≤10%,仅一次) ----
    if (!this.finaleUsed && this.hp <= this.maxHp * 0.1 && this.state !== 'finale' && this.state !== 'finale_walk' && this.state !== 'finale_boom' && this.state !== 'stagger_long') {
      this.finaleUsed = true // 只尝试一次;被打断也算用过
      this.finaleHits = 0
      this.setState('finale_walk')
      game.slowMo(0.5, 0.5)
      game.playSFX('charge-full')
    }

    switch (this.state) {
      case 'idle': {
        this.facePlayer(game)
        this.vel.x = approach(this.vel.x, 0, 500 * dt)
        if (this.stateTime < 0.3) break
        if (this.phase === 2 && this.rainCd <= 0) {
          this.rainCd = this.cd(8)
          this.vel.y = -460
          this.onGround = false
          this.setState('rain_tel')
          break
        }
        if (this.phase === 2 && this.drainCd <= 0 && dist < 260) {
          this.drainCd = this.cd(9)
          this.drainPulse = 0
          this.drainHealBank = 0
          this.nextAttackId()
          this.setState('drain')
          game.playSFX('ember-skill-burn')
          break
        }
        if (this.spikeCd <= 0 && dist < 480) {
          this.spikeCd = this.cd(5)
          this.spikeQueued = 0
          this.spikes = []
          this.setState('spikes_tel')
          break
        }
        if (this.waveCd <= 0 && dist >= 220) {
          this.waveCd = this.cd(7)
          this.setState('wave_tel')
          break
        }
        if (dist < 220) {
          this.nextAttackId()
          this.setState('slash_tel')
        } else {
          this.setState('walk')
        }
        break
      }
      case 'walk':
        this.facePlayer(game)
        this.vel.x = this.facing * WALK_SPEED
        if (dist < 200 || this.stateTime > 2.5) this.setState('idle')
        break

      /* ---- 黑炎横斩 ---- */
      case 'slash_tel':
        this.vel.x = 0
        if (this.stateTime >= this.tel(0.55)) {
          this.setState('slash_hit')
          game.playSFX('swing-heavy')
        }
        break
      case 'slash_hit':
        this.vel.x = this.facing * Math.max(0, 150 * (1 - this.stateTime / 0.18))
        if (this.stateTime >= 0.2) {
          this.vel.x = 0
          this.setState('recover')
        }
        break

      /* ---- 永夜地刺 ---- */
      case 'spikes_tel':
        this.vel.x = 0
        if (this.stateTime >= this.tel(0.5)) this.setState('spikes')
        break
      case 'spikes': {
        // 每 0.3s 在玩家脚下排一根紫圈,0.5s 后刺出
        if (this.spikeQueued < 3 && this.stateTime >= this.spikeQueued * 0.3) {
          this.spikes.push({
            x: px,
            y: groundYAt(game, px, py - 80),
            queueAt: this.stateTime,
            fireAt: this.stateTime + 0.5,
            firedUntil: 0,
          })
          this.spikeQueued++
        }
        if (this.spikeQueued >= 3 && this.spikes.every((s) => s.firedUntil === 0 && this.stateTime > s.fireAt)) {
          this.setState('recover')
        }
        if (this.stateTime > 2) this.setState('recover')
        break
      }

      /* ---- 暗噬波 ---- */
      case 'wave_tel':
        this.vel.x = 0
        if (this.stateTime >= this.tel(0.6)) {
          this.fireDarkWave(game)
          this.setState('recover')
        }
        break

      /* ---- [P2] 暗雨 ---- */
      case 'rain_tel':
        this.vel.x = 0
        if (this.stateTime >= this.tel(0.4)) {
          this.rainLeft = this.cdMult < 1 ? 18 : 12 // 困难 18 颗
          this.rainTimer = 0
          this.setState('rain')
        }
        break
      case 'rain': {
        this.rainTimer -= dt
        if (this.rainLeft > 0 && this.rainTimer <= 0) {
          this.rainTimer = 0.1
          this.rainLeft--
          const a = this.arena
          const rx = a ? a.x + 40 + Math.random() * (a.w - 80) : px + (Math.random() - 0.5) * 600
          const gy = groundYAt(game, rx, this.pos.y - 200)
          const p: Projectile = {
            pos: { x: rx, y: gy - 420 },
            vel: { x: 0, y: 400 },
            w: 14,
            h: 14,
            damage: this.dmg(15),
            rangeLeft: 600,
            fromPlayer: false,
            dead: false,
            groundY: gy,
            visual: 'dark_rain',
          }
          game.spawnProjectile(p)
        }
        if (this.rainLeft <= 0) this.setState('recover')
        break
      }

      /* ---- [P2] 烬力汲取 ---- */
      case 'drain': {
        this.vel.x = 0
        this.facePlayer(game)
        // 同时抽取烬力与体力并转化为自身生命；拉开 300px 可立即扯断。
        const holder = player as unknown as { ember?: number; stamina?: number }
        if (dist <= 300) {
          const emberBefore = holder.ember ?? 0
          const staminaBefore = holder.stamina ?? 0
          if (typeof holder.ember === 'number') holder.ember = Math.max(0, holder.ember - 18 * dt)
          if (typeof holder.stamina === 'number') holder.stamina = Math.max(0, holder.stamina - 24 * dt)
          const drained = emberBefore - (holder.ember ?? 0) + staminaBefore - (holder.stamina ?? 0)
          const healed = Math.min(this.maxHp - this.hp, drained * 0.65)
          this.hp += healed
          this.drainHealBank += healed
          this.drainPulse += dt
          if (this.drainPulse >= 0.5) {
            if (this.drainHealBank >= 1) game.spawnDamageNumber(this.pos.x, this.pos.y - this.h - 12, Math.round(this.drainHealBank), 'heal')
            this.drainPulse = 0
            this.drainHealBank = 0
            game.spawnEmberBurst(this.pos.x, this.pos.y - this.h * 0.55, 5)
          }
        }
        if (dist > 300 || this.stateTime >= 2) this.setState('recover')
        break
      }

      /* ---- 终焉咏唱 ---- */
      case 'finale_walk': {
        // 走向场心
        const cx = this.arena ? this.arena.x + this.arena.w / 2 : this.pos.x
        const d = cx - this.pos.x
        if (Math.abs(d) < 12) {
          this.vel.x = 0
          this.setState('finale')
        } else {
          this.facing = sign(d)
          this.vel.x = this.facing * 200
        }
        break
      }
      case 'finale':
        this.vel.x = 0
        // 3s 咏唱;期间命中5次 → onBossHit 打断
        if (this.stateTime >= 3) {
          this.nextAttackId()
          this.setState('finale_boom')
          game.addTrauma(1)
          game.slowMo(0.3, 0.4)
          game.playSFX('hit-heavy')
        }
        break
      case 'finale_boom':
        if (this.stateTime >= 0.2) this.setState('recover')
        break

      case 'recover':
        this.vel.x = 0
        if (this.stateTime >= 0.6) this.setState('idle')
        break

      default:
        this.setState('idle')
    }
  }
}
