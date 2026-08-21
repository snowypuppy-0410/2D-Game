/**
 * 全局打击感单例 —— 骨架冻结文件。
 * 顿帧(hit-stop)、trauma 制屏幕震动、粒子池(≤400)、伤害数字、慢动作。
 * 参数见 design.md §5.3 与 combat.md §7。
 */
import type { Facing } from '../types'

const MAX_PARTICLES = 400
/** trauma 每秒衰减 1.2,位移 = trauma² × 12px */
const TRAUMA_DECAY = 1.2
const SHAKE_MAX_PX = 12

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  color: string
  gravity: number
  /** 余烬上升型(敌人崩解) */
  rise?: boolean
}

interface DamageNumber {
  x: number
  y: number
  amount: number
  kind: 'normal' | 'crit' | 'heal'
  life: number
  maxLife: number
}

class Effects {
  /** 剩余顿帧时间(秒),>0 时逻辑暂停(渲染继续) */
  hitStopTimer = 0
  /** 慢动作剩余时间与倍率(弹反 0.3×0.15s;死亡 0.25×) */
  slowMoTimer = 0
  slowMoScale = 1
  trauma = 0

  private particles: Particle[] = []
  private damageNumbers: DamageNumber[] = []
  private shakeSeed = Math.random() * 1000

  /** 是否允许震屏(由设置读取,Game 每帧同步) */
  shakeEnabled = true

  reset() {
    this.hitStopTimer = 0
    this.slowMoTimer = 0
    this.slowMoScale = 1
    this.trauma = 0
    this.particles = []
    this.damageNumbers = []
  }

  hitStop(ms: number) {
    // 取最大,避免叠加失控
    this.hitStopTimer = Math.max(this.hitStopTimer, ms / 1000)
  }

  slowMo(scale: number, durationSec: number) {
    this.slowMoScale = scale
    this.slowMoTimer = Math.max(this.slowMoTimer, durationSec)
  }

  addTrauma(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount)
  }

  /** 当前有效 timeScale(慢动作) */
  getTimeScale(): number {
    return this.slowMoTimer > 0 ? this.slowMoScale : 1
  }

  /** 当前震屏位移(px) */
  getShakeOffset(now: number): { x: number; y: number } {
    if (!this.shakeEnabled || this.trauma <= 0) return { x: 0, y: 0 }
    const mag = this.trauma * this.trauma * SHAKE_MAX_PX
    const t = now / 1000 + this.shakeSeed
    return {
      x: mag * Math.sin(t * 91.7) * Math.cos(t * 47.3),
      y: mag * Math.cos(t * 83.1) * Math.sin(t * 59.9),
    }
  }

  /** 命中火花:沿攻击方向 60° 扇形,初速 120–320px/s,存活 0.3–0.5s */
  spawnHitSparks(x: number, y: number, dir: Facing, count: number, big = false) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.random() - 0.5) * (Math.PI / 3) + (dir === 1 ? 0 : Math.PI)
      const speed = 120 + Math.random() * 200
      this.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life: 0,
        maxLife: 0.3 + Math.random() * 0.2,
        size: big ? 2 + Math.random() * 2.5 : 1 + Math.random() * 2,
        color: ['#FF7A2F', '#FFB84D', '#FFF3E0'][(Math.random() * 3) | 0],
        gravity: 900,
      })
    }
  }

  /** 敌人崩解:余烬上升消散 */
  spawnEmberBurst(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + (Math.random() - 0.5) * 24,
        vx: (Math.random() - 0.5) * 40,
        vy: -(40 + Math.random() * 80),
        life: 0,
        maxLife: 0.6 + Math.random() * 0.5,
        size: 1 + Math.random() * 2.2,
        color: ['#FF7A2F', '#FFB84D', '#E8462B'][(Math.random() * 3) | 0],
        gravity: -60,
        rise: true,
      })
    }
  }

  /** 落地尘雾 */
  spawnDust(x: number, y: number, count = 6) {
    for (let i = 0; i < count; i++) {
      this.push({
        x: x + (Math.random() - 0.5) * 18,
        y,
        vx: (Math.random() - 0.5) * 90,
        vy: -(10 + Math.random() * 40),
        life: 0,
        maxLife: 0.25 + Math.random() * 0.2,
        size: 1.5 + Math.random() * 2,
        color: '#8B8598',
        gravity: 200,
      })
    }
  }

  spawnDamageNumber(x: number, y: number, amount: number, kind: 'normal' | 'crit' | 'heal') {
    this.damageNumbers.push({ x, y, amount: Math.round(amount), kind, life: 0, maxLife: 0.6 })
  }

  private push(p: Particle) {
    if (this.particles.length >= MAX_PARTICLES) this.particles.shift()
    this.particles.push(p)
  }

  update(dt: number) {
    if (this.hitStopTimer > 0) this.hitStopTimer -= dt
    if (this.slowMoTimer > 0) this.slowMoTimer -= dt
    this.trauma = Math.max(0, this.trauma - TRAUMA_DECAY * dt)

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.life += dt
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1)
        continue
      }
      p.vy += p.gravity * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
    }
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const n = this.damageNumbers[i]
      n.life += dt
      if (n.life >= n.maxLife) this.damageNumbers.splice(i, 1)
    }
  }

  /** 在世界空间绘制(调用前 ctx 已做相机变换) */
  renderWorld(ctx: CanvasRenderingContext2D) {
    for (const p of this.particles) {
      const t = p.life / p.maxLife
      ctx.globalAlpha = p.rise ? 1 - t : 1 - t * t
      ctx.fillStyle = p.color
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
    }
    ctx.globalAlpha = 1
  }

  /** 伤害数字:Cinzel,普通白 14px / 暴击烬橙 20px 加粗 / 治疗绿,上浮 40px 0.6s 消散 */
  renderDamageNumbers(ctx: CanvasRenderingContext2D) {
    for (const n of this.damageNumbers) {
      const t = n.life / n.maxLife
      const y = n.y - t * 40
      const crit = n.kind === 'crit'
      const scale = crit ? 1.4 - 0.4 * Math.min(1, n.life / 0.1) : 1
      ctx.save()
      ctx.globalAlpha = 1 - t * t
      ctx.font = `${crit ? '700' : '400'} ${(crit ? 20 : 14) * scale}px Cinzel, serif`
      ctx.textAlign = 'center'
      ctx.fillStyle = n.kind === 'heal' ? '#A8C256' : crit ? '#FF7A2F' : '#F5F2EA'
      ctx.fillText(n.kind === 'heal' ? `+${n.amount}` : String(n.amount), n.x, y)
      ctx.restore()
    }
  }
}

/** 全局单例(design.md §8:震屏/顿帧全局单例,避免叠加失控) */
export const effects = new Effects()
