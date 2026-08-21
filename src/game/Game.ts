/**
 * 游戏主类骨架 —— 骨架冻结文件(结构性代码勿改;调参需 lead 批准)。
 * 持有 player / enemies / boss / level / camera / effects,
 * update(dt) 固定步长逻辑,render(ctx) 每帧绘制。
 * 渲染顺序:视差背景 → 平台 → 物件 → 实体 → 粒子 → 伤害数字 → 环境光。
 */
import { Camera } from './engine/camera'
import { effects } from './engine/effects'
import { input } from './engine/input'
import { aabb } from './engine/physics'
import { playSFX, setBGM } from './engine/audio'
import { drawBoss, drawEnemy, drawPlayer } from './engine/sprites'
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from './constants'
import { getLevel } from './levels'
import { createBoss, createEnemy } from './enemies'
import { useGameStore } from './state/gameStore'
import type { Enemy } from './Enemy'
import type { Player } from './Player'
import { Player as PlayerClass } from './Player'
import type { GameContext, LevelData, Projectile, Rect } from './types'
import { assetUrl } from '../lib/assetUrl'

export interface GameCallbacks {
  /** Esc/P 暂停请求 */
  onPause: () => void
  /** 玩家死亡演出结束 → GAME_OVER */
  onGameOver: () => void
  /** Boss 击杀 → VICTORY(或过关) */
  onVictory: () => void
}

const imageCache = new Map<string, HTMLImageElement>()
function loadImage(src: string): HTMLImageElement {
  const resolvedSrc = assetUrl(src)
  let img = imageCache.get(resolvedSrc)
  if (!img) {
    img = new Image()
    img.src = resolvedSrc
    imageCache.set(resolvedSrc, img)
  }
  return img
}

export class Game implements GameContext {
  level: LevelData
  player: Player
  enemies: Enemy[] = []
  boss: Enemy | null = null
  bossActive = false
  camera = new Camera()
  projectiles: Projectile[] = []
  time = 0

  private callbacks: GameCallbacks
  private lastShrine: { x: number; y: number } | null = null
  private litShrines = new Set<string>()
  private takenPickups = new Set<string>()
  /** 每个敌人最后被哪个 hitbox id 命中(防同一挥击多次判定) */
  private lastHitBy = new Map<number, number>()
  /** 穿透投射物对同一目标只结算一次,避免重叠数帧造成重复伤害。 */
  private projectileHits = new WeakMap<Projectile, Set<number>>()
  private victoryTriggered = false

  constructor(levelId: string, callbacks: GameCallbacks) {
    this.callbacks = callbacks
    this.level = getLevel(levelId)
    this.player = new PlayerClass(this.level.spawn.x, this.level.spawn.y)
    this.player.onDeath = () => this.callbacks.onGameOver()
    this.loadLevel(this.level)
  }

  private loadLevel(level: LevelData) {
    this.level = level
    this.enemies = []
    for (const spawn of level.enemies) {
      const e = createEnemy(spawn.type, spawn.x, spawn.y)
      if (e) {
        if ((spawn as typeof spawn & { elite?: boolean }).elite) {
          ;(e as Enemy & { makeElite?: () => void }).makeElite?.()
        }
        this.enemies.push(e)
      }
    }
    this.boss = null
    this.bossActive = false
    this.projectiles = []
    this.projectileHits = new WeakMap()
    this.victoryTriggered = false
    this.lastHitBy.clear()
    effects.reset()
    this.camera.setBounds(level.bounds)
    this.camera.snapTo(this.player.feetX, this.player.feetY)
    setBGM(level.id)
  }

  /** 从最近薪火龛复活(gameover 屏调用) */
  respawn() {
    const p = this.lastShrine ?? this.level.spawn
    this.player.respawnAt(p.x, p.y, true)
    // Player 的死亡演出会消费一次性回调；每次复活后必须重新挂接。
    this.player.onDeath = () => this.callbacks.onGameOver()
    // 本关杂兵重置
    this.enemies = []
    for (const spawn of this.level.enemies) {
      const e = createEnemy(spawn.type, spawn.x, spawn.y)
      if (e) {
        if ((spawn as typeof spawn & { elite?: boolean }).elite) {
          ;(e as Enemy & { makeElite?: () => void }).makeElite?.()
        }
        this.enemies.push(e)
      }
    }
    if (this.bossActive) {
      this.boss = null
      this.bossActive = false
    }
    this.lastHitBy.clear()
    this.projectiles = []
    this.projectileHits = new WeakMap()
    this.victoryTriggered = false
    effects.reset()
    setBGM(this.level.id)
  }

  /* ---------------------------------------------------------------- */
  /* GameContext 实现                                                  */
  /* ---------------------------------------------------------------- */
  get timeScale(): number {
    return effects.getTimeScale()
  }
  hitStop(ms: number) {
    effects.hitStop(ms)
  }
  addTrauma(amount: number) {
    effects.addTrauma(amount)
  }
  spawnHitSparks(x: number, y: number, dir: 1 | -1, count: number, big = false) {
    effects.spawnHitSparks(x, y, dir, count, big)
  }
  spawnEmberBurst(x: number, y: number, count: number) {
    effects.spawnEmberBurst(x, y, count)
  }
  spawnDust(x: number, y: number) {
    effects.spawnDust(x, y)
  }
  slowMo(scale: number, durationSec: number) {
    effects.slowMo(scale, durationSec)
  }
  spawnDamageNumber(x: number, y: number, amount: number, kind: 'normal' | 'crit' | 'heal') {
    effects.spawnDamageNumber(x, y, amount, kind)
  }
  spawnProjectile(p: Projectile) {
    this.projectiles.push(p)
  }

  private pickupKey(kind: string, x: number, y: number) {
    return `${kind}@${x},${y}`
  }

  private projectileCrossedPlatform(p: Projectile, prevX: number, prevY: number): boolean {
    const oldLeft = prevX - p.w / 2
    const oldRight = prevX + p.w / 2
    const oldTop = prevY - p.h / 2
    const oldBottom = prevY + p.h / 2
    const newLeft = p.pos.x - p.w / 2
    const newRight = p.pos.x + p.w / 2
    const newTop = p.pos.y - p.h / 2
    const newBottom = p.pos.y + p.h / 2
    return this.level.platforms.some((wall) => {
      const verticalOverlap = newBottom > wall.y && newTop < wall.y + wall.h
      const horizontalOverlap = newRight > wall.x && newLeft < wall.x + wall.w
      if (p.vel.x > 0 && oldRight <= wall.x && newRight >= wall.x && verticalOverlap) return true
      if (p.vel.x < 0 && oldLeft >= wall.x + wall.w && newLeft <= wall.x + wall.w && verticalOverlap) return true
      if (p.vel.y > 0 && oldBottom <= wall.y && newBottom >= wall.y && horizontalOverlap) return true
      if (p.vel.y < 0 && oldTop >= wall.y + wall.h && newTop <= wall.y + wall.h && horizontalOverlap) return true
      return false
    })
  }

  private finishProjectileImpact(p: Projectile, impactY = p.pos.y) {
    if (!p.fromPlayer && p.impactRadius) {
      const blast: Rect = {
        x: p.pos.x - p.impactRadius.x,
        y: impactY - p.impactRadius.y,
        w: p.impactRadius.x * 2,
        h: p.impactRadius.y,
      }
      if (aabb(blast, this.player.hurtbox())) {
        this.player.takeDamage(
          { id: -1, ...blast, damage: p.damage, knockback: 160, hitStopMs: 70, trauma: 0.15, isProjectile: true },
          this.player,
          this,
        )
      }
      effects.spawnEmberBurst(p.pos.x, impactY - 12, 10)
      effects.addTrauma(0.08)
    } else {
      effects.spawnHitSparks(p.pos.x, p.pos.y, p.vel.x >= 0 ? -1 : 1, 4)
    }
    effects.spawnDust(p.pos.x, impactY)
    p.dead = true
  }
  playSFX(name: string) {
    playSFX(name)
  }
  onParried = (attacker: { id: number }) => {
    const target = [...this.enemies, ...(this.boss ? [this.boss] : [])].find((e) => e.id === attacker.id)
    target?.onParried(this)
  }

  /* ---------------------------------------------------------------- */
  /* 逻辑更新(固定步长 1/60)                                            */
  /* ---------------------------------------------------------------- */
  update(dt: number) {
    input.update() // 滚动输入边沿(每步开始)

    // 暂停
    if (input.pressed('pause')) {
      this.callbacks.onPause()
      return
    }

    // 顿帧:逻辑冻结,特效计时照常
    effects.update(dt)
    if (effects.hitStopTimer > 0) return

    const sdt = dt * effects.getTimeScale()
    this.time += sdt

    this.player.update(sdt, this)

    // ---- 玩家攻击盒 × 敌人受击盒 ----
    const pHit = this.player.getHitbox()
    if (pHit) {
      const attackKind =
        this.player.state === 'attack_heavy'
          ? 'heavy'
          : this.player.state === 'attack_up'
            ? 'up'
            : this.player.state === 'attack_l3'
              ? 'l3'
              : this.player.state === 'attack_air'
                ? 'air'
                : 'light'
      for (const e of this.enemies) {
        if (e.dead || e.state === 'death') continue
        if (this.lastHitBy.get(e.id) === pHit.id) continue
        if (aabb(pHit, e.hurtbox())) {
          this.lastHitBy.set(e.id, pHit.id)
          const result = e.takeDamage(pHit, this.player, this)
          if (result === 'hit' || result === 'dead') {
            this.player.onHitLanded(attackKind, this)
            if (attackKind === 'up') {
              e.vel.y = -340
              e.onGround = false
            }
            if (result === 'dead') effects.addTrauma(0.1)
          }
        }
      }
      if (this.boss && !this.boss.dead && this.boss.state !== 'death') {
        if (this.lastHitBy.get(this.boss.id) !== pHit.id && aabb(pHit, this.boss.hurtbox())) {
          this.lastHitBy.set(this.boss.id, pHit.id)
          const result = this.boss.takeDamage(pHit, this.player, this)
          if (result === 'hit' || result === 'dead') this.player.onHitLanded(attackKind, this)
          if (result === 'dead') this.onBossDefeated()
        }
      }
    }

    // ---- 敌人更新 + 敌人攻击盒 × 玩家 ----
    for (const e of this.enemies) {
      e.update(sdt, this)
      if (e.dead) continue
      const hb = e.getHitbox()
      if (hb && aabb(hb, this.player.hurtbox())) {
        this.player.takeDamage(hb, e, this)
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead)

    // ---- Boss 触发(ENEMIES-AGENT 提供 Boss 实体;此处负责场地触发与 HUD) ----
    if (this.level.boss && !this.bossActive && this.player.feetX > this.level.boss.arena.x) {
      this.bossActive = true
      this.boss = createBoss(this.level.boss.boss, this.level.boss.x, this.level.boss.y)
      if (this.boss) setBGM(`boss${this.level.id.replace('l', '')}`)
      effects.addTrauma(0.6)
    }
    if (this.boss) {
      this.boss.update(sdt, this)
      const hb = this.boss.getHitbox()
      if (hb && !this.boss.dead && aabb(hb, this.player.hurtbox())) {
        this.player.takeDamage(hb, this.boss, this)
      }
      if (this.boss.state === 'death' && !this.victoryTriggered) this.onBossDefeated()
    }

    // ---- 投射物 ----
    for (const p of this.projectiles) {
      if (p.dead) continue
      const prevX = p.pos.x
      const prevY = p.pos.y
      if (p.gravity) p.vel.y += p.gravity * sdt
      p.pos.x += p.vel.x * sdt
      p.pos.y += p.vel.y * sdt
      p.rangeLeft -= Math.hypot(p.vel.x, p.vel.y) * sdt
      if (p.rangeLeft <= 0) {
        p.dead = true
        continue
      }
      if (this.projectileCrossedPlatform(p, prevX, prevY)) {
        this.finishProjectileImpact(p)
        continue
      }
      if (p.groundY !== undefined && p.vel.y > 0 && p.pos.y >= p.groundY - 4) {
        p.pos.y = p.groundY - 4
        this.finishProjectileImpact(p, p.groundY)
        continue
      }
      const rect: Rect = { x: p.pos.x - p.w / 2, y: p.pos.y - p.h / 2, w: p.w, h: p.h }
      if (p.fromPlayer) {
        let hitTargets = this.projectileHits.get(p)
        if (!hitTargets) {
          hitTargets = new Set()
          this.projectileHits.set(p, hitTargets)
        }
        for (const e of this.enemies) {
          if (e.dead || e.state === 'death') continue
          if (hitTargets.has(e.id)) continue
          if (aabb(rect, e.hurtbox())) {
            hitTargets.add(e.id)
            const result = e.takeDamage(
              { id: -1, ...rect, damage: p.damage, knockback: 100, hitStopMs: 60, trauma: 0.1, burnDps: p.burnDps, isProjectile: true },
              this.player,
              this,
            )
            if (result === 'hit' || result === 'dead') this.player.onHitLanded('wave', this)
            if (!p.pierce) {
              p.dead = true
              break
            }
          }
        }
        if (!p.dead && this.boss && !this.boss.dead && this.boss.state !== 'death' && !hitTargets.has(this.boss.id) && aabb(rect, this.boss.hurtbox())) {
          hitTargets.add(this.boss.id)
          const result = this.boss.takeDamage(
            { id: -1, ...rect, damage: p.damage, knockback: 100, hitStopMs: 60, trauma: 0.1, burnDps: p.burnDps, isProjectile: true },
            this.player,
            this,
          )
          if (result === 'hit' || result === 'dead') this.player.onHitLanded('wave', this)
          if (result === 'dead') this.onBossDefeated()
          if (!p.pierce) p.dead = true
        }
      } else if (aabb(rect, this.player.hurtbox())) {
        const result = this.player.takeDamage(
          { id: -1, ...rect, damage: p.damage, knockback: 120, hitStopMs: 60, trauma: 0.1, isProjectile: true },
          this.player, // 投射物以玩家自身为参照方向(简化)
          this,
        )
        if (result === 'parried' || result === 'hit' || result === 'blocked' || result === 'dodged') p.dead = true
      }
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead)

    // ---- 薪火龛交互(F:点燃/休息) ----
    let hint: string | null = null
    for (const shrine of this.level.shrines) {
      const near = Math.abs(this.player.feetX - shrine.x) < 48 && Math.abs(this.player.feetY - shrine.y) < 60
      if (near) {
        hint = this.litShrines.has(shrine.id) ? 'F 休息（补给）' : 'F 点燃薪火龛'
        if (input.pressed('interact')) {
          this.litShrines.add(shrine.id)
          // 保存角色左上角的安全站立坐标，而不是薪火龛的脚底锚点。
          this.lastShrine = { x: shrine.x - this.player.w / 2, y: shrine.y - this.player.h }
          this.player.hp = this.player.maxHp
          this.player.stamina = this.player.maxStamina
          this.player.potions = this.player.maxPotions
          playSFX('shrine-light')
          effects.spawnEmberBurst(shrine.x, shrine.y - 40, 20)
        }
      }
    }
    this.interactHint = hint

    // ---- 拾取物 ----
    this.level.pickups.forEach((pk) => {
      const key = this.pickupKey(pk.kind, pk.x, pk.y)
      if (this.takenPickups.has(key)) return
      if (Math.abs(this.player.feetX - pk.x) < 24 && Math.abs(this.player.feetY - pk.y) < 40) {
        // 烬药已满时保留在场景中，避免无收益地消耗补给。
        if (pk.kind === 'potion' && this.player.potions >= this.player.maxPotions) return
        this.takenPickups.add(key)
        if (pk.kind === 'potion') this.player.potions = Math.min(this.player.maxPotions, this.player.potions + 1)
        else if (pk.kind === 'ember_shard') this.player.ember = Math.min(this.player.maxEmber, this.player.ember + 20)
        else if (pk.kind === 'life_ember') {
          this.player.maxHp += 10
          this.player.hp += 10
        }
        playSFX('pickup')
        effects.spawnEmberBurst(pk.x, pk.y - 10, 8)
      }
    })

    // ---- 相机 ----
    this.camera.update(this.player.feetX, this.player.feetY - this.player.h / 2, this.player.facing)

    this.syncHud()
  }

  private interactHint: string | null = null

  private onBossDefeated() {
    if (this.victoryTriggered) return
    this.victoryTriggered = true
    setBGM('victory')
    this.callbacks.onVictory()
  }

  /** 引擎 → HUD 桥接(每步结束写入) */
  private syncHud() {
    const p = this.player
    useGameStore.getState().update({
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      stamina: Math.round(p.stamina),
      maxStamina: p.maxStamina,
      ember: Math.round(p.ember),
      maxEmber: p.maxEmber,
      potions: p.potions,
      maxPotions: p.maxPotions,
      combo: p.combo,
      comboRank: p.comboRank,
      bossHp: this.boss ? Math.ceil(this.boss.hp) : null,
      bossMaxHp: this.boss ? this.boss.maxHp : null,
      bossName: this.bossActive ? (this.level.boss?.name ?? null) : null,
      bossPhase: 0,
      playerPos: { x: p.feetX, y: p.feetY },
      levelId: this.level.id,
      flags: {
        isBlocking: p.state === 'block',
        isRolling: p.state === 'roll',
        isCharging: p.state === 'attack_heavy',
        burnBlade: p.burnBladeTimer > 0,
        executeWindow: p.executeActive,
        isDead: p.state === 'death',
        interactHint: this.interactHint,
        bossActive: this.bossActive,
      },
    })
  }

  /* ---------------------------------------------------------------- */
  /* 渲染                                                              */
  /* ---------------------------------------------------------------- */
  render(ctx: CanvasRenderingContext2D) {
    const now = performance.now()
    const shake = effects.getShakeOffset(now)
    const camX = Math.round(this.camera.x + shake.x)
    const camY = Math.round(this.camera.y + shake.y)

    // 底色
    ctx.fillStyle = '#0B0714'
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT)

    // ---- 视差背景(平铺) ----
    for (const layer of this.level.parallax) {
      const img = loadImage(layer.src)
      if (!img.complete || img.naturalWidth === 0) continue
      const iw = img.naturalWidth
      const ih = img.naturalHeight
      // 缩放至逻辑高度(背景图以 540 高为基准)
      const scale = LOGICAL_HEIGHT / ih
      const dw = iw * scale
      const offsetX = -camX * layer.factor
      const yOff = layer.yOffset ?? 0
      let startX = offsetX % dw
      if (startX > 0) startX -= dw
      for (let x = startX; x < LOGICAL_WIDTH; x += dw) {
        ctx.drawImage(img, x, yOff, dw, LOGICAL_HEIGHT)
      }
    }

    // 缓慢流动的低空薄雾，维持剪影美术，同时增加远近层次。
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    for (let i = 0; i < 3; i++) {
      const fx = ((this.time * (7 + i * 2) + i * 360 - camX * 0.05) % 1400) - 220
      const fy = 330 + i * 54 + Math.sin(this.time * 0.35 + i) * 12
      const fog = ctx.createRadialGradient(fx, fy, 10, fx, fy, 220)
      fog.addColorStop(0, this.level.id === 'l2' ? 'rgba(46,196,182,.055)' : 'rgba(124,77,255,.045)')
      fog.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = fog
      ctx.fillRect(fx - 240, fy - 90, 480, 180)
    }
    ctx.restore()

    ctx.save()
    ctx.translate(-camX, -camY)

    // ---- 平台 ----
    for (const p of this.level.platforms) {
      const stone = ctx.createLinearGradient(0, p.y, 0, p.y + Math.min(80, p.h))
      stone.addColorStop(0, '#24182F')
      stone.addColorStop(0.18, '#171022')
      stone.addColorStop(1, '#0D0915')
      ctx.fillStyle = stone
      ctx.fillRect(p.x, p.y, p.w, p.h)
      ctx.fillStyle = this.level.id === 'l2' ? 'rgba(46,196,182,.22)' : 'rgba(255,122,47,.18)'
      ctx.fillRect(p.x, p.y, p.w, 2)
      ctx.fillStyle = 'rgba(245,242,234,.05)'
      ctx.fillRect(p.x, p.y + 3, p.w, 1)
      if (p.h >= 14) {
        ctx.strokeStyle = 'rgba(124,77,255,.12)'
        ctx.lineWidth = 1
        for (let cx = p.x + 54; cx < p.x + p.w; cx += 96) {
          ctx.beginPath()
          ctx.moveTo(cx, p.y + 4)
          ctx.lineTo(cx - 5, p.y + 10)
          ctx.lineTo(cx + 2, p.y + 16)
          ctx.stroke()
        }
      }
    }

    // ---- 薪火龛(obj-shrine.png,2 帧横排) ----
    const shrineImg = loadImage('/obj-shrine.png')
    for (const shrine of this.level.shrines) {
      const lit = this.litShrines.has(shrine.id)
      if (shrineImg.complete && shrineImg.naturalWidth > 0) {
        ctx.drawImage(shrineImg, lit ? 96 : 0, 0, 96, 128, shrine.x - 36, shrine.y - 96, 72, 96)
      }
      if (lit) {
        // 暖光晕
        const g = ctx.createRadialGradient(shrine.x, shrine.y - 50, 4, shrine.x, shrine.y - 50, 90)
        g.addColorStop(0, 'rgba(255,150,60,.35)')
        g.addColorStop(1, 'rgba(255,150,60,0)')
        ctx.fillStyle = g
        ctx.fillRect(shrine.x - 90, shrine.y - 140, 180, 180)
      }
    }

    // ---- 拾取物 ----
    const potionImg = loadImage('/obj-potion.png')
    const shardImg = loadImage('/obj-ember-shard.png')
    this.level.pickups.forEach((pk, i) => {
      if (this.takenPickups.has(this.pickupKey(pk.kind, pk.x, pk.y))) return
      const bob = Math.sin(this.time * 3 + i) * 4
      const img = pk.kind === 'potion' ? potionImg : shardImg
      if (img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, pk.x - 12, pk.y - 28 + bob, 24, 24)
      } else {
        ctx.fillStyle = '#FF7A2F'
        ctx.fillRect(pk.x - 6, pk.y - 20 + bob, 12, 12)
      }
    })

    // ---- 敌人 / Boss ----
    for (const e of this.enemies) {
      ctx.save()
      ctx.globalAlpha = 0.28
      ctx.fillStyle = '#05030A'
      ctx.beginPath()
      ctx.ellipse(e.pos.x, e.pos.y + 1, e.w * 0.65, 4, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      e.drawWorldEffects(ctx)
      if (e.state === 'death') {
        ctx.globalAlpha = Math.max(0, 1 - e.stateTime / 0.6)
      }
      drawEnemy(ctx, e.type, e.state, e.stateTime, e.pos.x, e.pos.y, e.facing)
      ctx.globalAlpha = 1
    }
    if (this.boss && this.level.boss) {
      ctx.save()
      ctx.globalAlpha = 0.38
      ctx.fillStyle = '#05030A'
      ctx.beginPath()
      ctx.ellipse(this.boss.pos.x, this.boss.pos.y + 2, this.boss.w * 0.8, 7, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      this.boss.drawWorldEffects(ctx)
      drawBoss(ctx, this.level.boss.boss, this.boss.state, this.boss.stateTime, this.boss.pos.x, this.boss.pos.y, this.boss.facing)
    }

    // ---- 投射物 ----
    for (const p of this.projectiles) {
      if (p.visual === 'ember_wave') {
        ctx.save()
        ctx.shadowColor = '#FF7A2F'
        ctx.shadowBlur = 16
        ctx.fillStyle = 'rgba(255,140,60,.85)'
        const dir = p.vel.x > 0 ? 1 : -1
        ctx.beginPath()
        ctx.ellipse(p.pos.x, p.pos.y, p.w / 2, p.h / 2, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#FFE9C4'
        ctx.beginPath()
        ctx.ellipse(p.pos.x + dir * 20, p.pos.y, p.w / 4, p.h / 4, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      } else if (p.visual === 'fireball' || p.visual === 'wisp') {
        ctx.save()
        const hot = p.visual === 'fireball'
        ctx.globalCompositeOperation = 'screen'
        ctx.shadowColor = hot ? '#FF7A2F' : '#2EC4B6'
        ctx.shadowBlur = 18
        const speed = Math.hypot(p.vel.x, p.vel.y) || 1
        const trailLength = hot ? 42 : 32
        const tailX = p.pos.x - (p.vel.x / speed) * trailLength
        const tailY = p.pos.y - (p.vel.y / speed) * trailLength
        const grad = ctx.createLinearGradient(p.pos.x, p.pos.y, tailX, tailY)
        grad.addColorStop(0, hot ? 'rgba(255,184,77,.9)' : 'rgba(120,255,235,.85)')
        grad.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.strokeStyle = grad
        ctx.lineWidth = p.h * 0.7
        ctx.beginPath()
        ctx.moveTo(p.pos.x, p.pos.y)
        ctx.lineTo(tailX, tailY)
        ctx.stroke()
        ctx.fillStyle = hot ? '#FFE9C4' : '#C6FFF7'
        ctx.beginPath()
        ctx.arc(p.pos.x, p.pos.y, p.w * 0.42, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      } else if (p.visual === 'gear') {
        ctx.save()
        ctx.translate(p.pos.x, p.pos.y)
        ctx.rotate(this.time * 12)
        ctx.globalCompositeOperation = 'screen'
        ctx.shadowColor = '#2EC4B6'
        ctx.shadowBlur = 12
        ctx.strokeStyle = '#A5FFF4'
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.arc(0, 0, p.w * 0.45, 0, Math.PI * 2)
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4
          ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5)
          ctx.lineTo(Math.cos(a) * 10, Math.sin(a) * 10)
        }
        ctx.stroke()
        ctx.restore()
      } else if (p.visual === 'dark_wave') {
        ctx.save()
        ctx.globalCompositeOperation = 'screen'
        ctx.shadowColor = '#7C4DFF'
        ctx.shadowBlur = 22
        ctx.fillStyle = 'rgba(76,29,149,.8)'
        ctx.beginPath()
        ctx.ellipse(p.pos.x, p.pos.y, p.w * 0.8, p.h * 0.48, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#C9B8FF'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(p.pos.x - p.w, p.pos.y)
        ctx.quadraticCurveTo(p.pos.x, p.pos.y - p.h, p.pos.x + p.w, p.pos.y)
        ctx.stroke()
        ctx.restore()
      } else if (p.visual === 'dark_rain') {
        ctx.save()
        ctx.globalCompositeOperation = 'screen'
        ctx.shadowColor = '#7C4DFF'
        ctx.shadowBlur = 16
        const trail = Math.min(80, Math.max(32, Math.abs(p.vel.y) * 0.14))
        const grad = ctx.createLinearGradient(p.pos.x, p.pos.y, p.pos.x, p.pos.y - trail)
        grad.addColorStop(0, 'rgba(201,184,255,.95)')
        grad.addColorStop(1, 'rgba(76,29,149,0)')
        ctx.strokeStyle = grad
        ctx.lineWidth = 7
        ctx.beginPath()
        ctx.moveTo(p.pos.x, p.pos.y)
        ctx.lineTo(p.pos.x, p.pos.y - trail)
        ctx.stroke()
        ctx.fillStyle = '#E8DEFF'
        ctx.beginPath()
        ctx.moveTo(p.pos.x, p.pos.y + 9)
        ctx.lineTo(p.pos.x - 6, p.pos.y - 4)
        ctx.lineTo(p.pos.x + 6, p.pos.y - 4)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      } else {
        ctx.fillStyle = '#E8462B'
        ctx.fillRect(p.pos.x - p.w / 2, p.pos.y - p.h / 2, p.w, p.h)
      }
    }

    // ---- 玩家 ----
    const p = this.player
    ctx.save()
    ctx.globalAlpha = p.onGround ? 0.36 : 0.16
    ctx.fillStyle = '#05030A'
    ctx.beginPath()
    ctx.ellipse(p.feetX, p.feetY + 2, p.onGround ? 15 : 10, p.onGround ? 4 : 2.5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    drawPlayer(ctx, p.state, this.time, p.feetX, p.feetY, p.facing, {
      burnBlade: p.burnBladeTimer > 0,
      charge: p.heavyChargeProgress,
      heavyReleaseTime: p.heavyReleaseElapsed,
      heavyCharged: p.heavyWasCharged,
      invulnTimer: p.invulnTimer,
      actionTime: p.stateTime,
      dodgeIFrames: p.rollIFrames,
      airDash: p.airDashing,
      squash: p.state === 'idle' || p.state === 'run' ? 1 : 1,
      platinum: p.comboRank === 'S' || p.comboRank === 'SS',
    })

    // ---- 粒子(世界空间) ----
    effects.renderWorld(ctx)
    effects.renderDamageNumbers(ctx)

    ctx.restore()

    // ---- 环境光叠加(冷色 multiply 基调) ----
    if (this.level.ambientTint) {
      ctx.save()
      ctx.globalCompositeOperation = 'multiply'
      ctx.fillStyle = this.level.ambientTint
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT)
      ctx.restore()
    }

    // 夜王 P2「永夜降临」：视野收束到玩家周围，表现与关卡/招式说明一致。
    const bossPhase = (this.boss as (Enemy & { phase?: number }) | null)?.phase
    if (this.level.boss?.boss === 'erebos' && bossPhase === 2 && this.boss?.state !== 'death') {
      const px = this.player.feetX - camX
      const py = this.player.feetY - this.player.h * 0.55 - camY
      const dark = ctx.createRadialGradient(px, py, 75, px, py, 430)
      dark.addColorStop(0, 'rgba(5,2,12,.04)')
      dark.addColorStop(0.42, 'rgba(5,2,12,.28)')
      dark.addColorStop(1, 'rgba(3,1,8,.76)')
      ctx.fillStyle = dark
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT)
    }
  }
}
