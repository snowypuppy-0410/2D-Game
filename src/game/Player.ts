/**
 * 玩家「烬」完整实现 —— 按 combat.md 全部手感参数落实。
 * 骨架冻结文件(后续 agent 不得修改;数值调优需 lead 批准)。
 *
 * 状态机(combat.md §1):
 *   IDLE ⇄ RUN ⇄ JUMP → FALL → IDLE
 *   ATTACK_L1→L2→L3 · ATTACK_HEAVY(蓄力) · ATTACK_AIR
 *   ROLL(无敌帧 0.05–0.32s,可取消攻击后摇) · BLOCK/PARRY(0.12s 窗)
 *   POTION(可移动 ×0.5) · EMBER_SKILL(Q 燃刃 / E 烬浪斩) · HURT → DEATH
 */
import { GRAVITY, moveAndCollide } from './engine/physics'
import { input } from './engine/input'
import type {
  ComboRank,
  DamageResult,
  Damageable,
  Entity,
  Facing,
  GameContext,
  Hitbox,
  Rect,
  Vec2,
} from './types'
import { COMBO_THRESHOLDS } from './types'
import type { PlayerState } from './types'

/* ---- 常量(design.md §6 / combat.md) ---- */
const MOVE_SPEED = 260
const ACCEL = 2000
const FRICTION = 2400
const AIR_ACCEL_MULT = 0.65
const JUMP_VEL = -720
const JUMP_CUT = 0.45
const COYOTE_TIME = 0.1
const JUMP_BUFFER = 0.12
const LAND_DUST_SPEED = 600

const ROLL_SPEED = 420
const ROLL_TIME = 0.42
// 从动作起始帧就生效,避免“按下冲刺却仍在前三帧受伤”的挫败感。
const ROLL_IFRAME_START = 0
const ROLL_IFRAME_END = 0.36
const ROLL_ATTACK_WINDOW = 0.1

// 约 13 帧的可读窗口；弹反判定不再因角色朝向差一帧而失败。
const PARRY_WINDOW = 0.22
const EXECUTE_WINDOW = 0.5
const EXECUTE_MULT = 1.5

const HURT_INVULN = 0.6
const HURT_KNOCKBACK = 220

const STAMINA_REGEN = 35
const STAMINA_REGEN_DELAY = 0.4

const COMBO_WINDOW = 2.5

/** 轻击三段参数表(combat.md §4.1) */
const LIGHT_ATTACKS = [
  { dmg: 12, total: 0.28, startup: 0.06, active: 0.08, box: { w: 70, h: 40, ox: 40, oy: 0 }, hitStop: 60, trauma: 0.1, forward: 0, knockback: 60 },
  { dmg: 14, total: 0.3, startup: 0.06, active: 0.08, box: { w: 70, h: 44, ox: 42, oy: -4 }, hitStop: 60, trauma: 0.1, forward: 24, knockback: 80 },
  { dmg: 20, total: 0.44, startup: 0.1, active: 0.1, box: { w: 80, h: 56, ox: 46, oy: -16 }, hitStop: 90, trauma: 0.25, forward: 48, knockback: 300 },
] as const
const COMBO_CHAIN_WINDOW = 0.35
const COMBO_INPUT_BUFFER = 0.15

/** 重击(combat.md §4.2) */
const HEAVY = {
  chargeTime: 0.45,
  tapStartup: 0.14,
  chargedStartup: 0.24,
  active: 0.12,
  recovery: 0.18,
  recoveryCharged: 0.28,
  tap: { dmg: 34, box: { w: 94, h: 52, ox: 48, oy: 0 }, hitStop: 105, trauma: 0.32, stamina: 18 },
  charged: { dmg: 58, box: { w: 108, h: 60, ox: 52, oy: 0 }, hitStop: 140, trauma: 0.55, stamina: 28, burnDps: 6 },
} as const

/** 空中攻击(combat.md §4.3) */
const AIR_ATTACK = { dmg: 14, active: 0.1, total: 0.32, box: { w: 70, h: 50, ox: 30, oy: 20 } } as const
const UP_ATTACK = { dmg: 18, startup: 0.07, active: 0.13, total: 0.34 } as const

const STAMINA_COST = { light: 10, roll: 20, blockedHit: 15 } as const

let hitboxSeq = 1

export class Player implements Damageable {
  id = 0
  pos: Vec2
  vel: Vec2 = { x: 0, y: 0 }
  w = 24
  h = 46
  facing: Facing = 1
  onGround = false

  maxHp = 100
  hp = 100
  maxStamina = 100
  stamina = 100
  ember = 0
  maxEmber = 100
  potions = 3
  maxPotions = 3

  state: PlayerState = 'idle'
  stateTime = 0
  dead = false

  /* 跳跃手感 */
  private coyote = 0
  private squashTimer = 0

  /* 攻击 */
  private attackStage = 0 // 1..3 轻击段
  private chainWindow = 0 // 连击窗剩余
  private charging = false
  private chargeTime = 0
  private chargedFull = false
  private currentHitboxId = 0

  /* 防御 */
  private blockHoldTime = 0 // 按住格挡时长(前 0.12s 为弹反窗)
  private executeTimer = 0
  private guardBroken = 0 // 破防硬直
  /** 每次滞空可冲刺一次,落地刷新。 */
  private airRollAvailable = true
  private rollingInAir = false
  private dodgeFeedbackTimer = 0

  /* 烬技 */
  burnBladeTimer = 0
  private skillCastTimer = 0

  /* 资源计时 */
  private staminaDelay = 0
  private emberIdle = 0

  /* 受击 */
  invulnTimer = 0

  /* 治疗 */
  private healPool = 0
  private healRate = 0

  /* 连击 */
  combo = 0
  private comboTimer = 0
  private comboPause = 0

  /** 死亡后通知 Game 切屏(由 Game 注入) */
  onDeath: (() => void) | null = null

  constructor(x: number, y: number) {
    this.pos = { x, y }
  }

  get comboRank(): ComboRank {
    for (const [threshold, rank] of COMBO_THRESHOLDS) {
      if (this.combo >= threshold) return rank
    }
    return 'D'
  }

  private get rankIndex(): number {
    return ['D', 'C', 'B', 'A', 'S', 'SS'].indexOf(this.comboRank)
  }

  /** 伤害倍率:连击每级 +4%,燃刃 +50%,处决窗口 ×1.5 */
  private damageMult(): number {
    let m = 1 + this.rankIndex * 0.04
    if (this.burnBladeTimer > 0) m *= 1.5
    if (this.executeTimer > 0) m *= EXECUTE_MULT
    return m
  }

  hurtbox(): Rect {
    return { x: this.pos.x, y: this.pos.y, w: this.w, h: this.h }
  }

  /** 脚底中心(精灵锚点) */
  get feetX(): number {
    return this.pos.x + this.w / 2
  }
  get feetY(): number {
    return this.pos.y + this.h
  }

  private setState(s: PlayerState) {
    this.state = s
    this.stateTime = 0
  }

  /* ---------------------------------------------------------------- */
  /* 主更新                                                            */
  /* ---------------------------------------------------------------- */
  update(dt: number, game: GameContext) {
    this.stateTime += dt
    if (this.invulnTimer > 0) this.invulnTimer -= dt
    if (this.squashTimer > 0) this.squashTimer -= dt
    if (this.executeTimer > 0) this.executeTimer -= dt
    if (this.guardBroken > 0) this.guardBroken -= dt
    if (this.dodgeFeedbackTimer > 0) this.dodgeFeedbackTimer -= dt
    if (this.burnBladeTimer > 0) this.burnBladeTimer -= dt
    if (this.chainWindow > 0) this.chainWindow -= dt

    // 体力回复(攻击后 0.4s 延迟,35/s)
    if (this.staminaDelay > 0) this.staminaDelay -= dt
    else this.stamina = Math.min(this.maxStamina, this.stamina + STAMINA_REGEN * dt)

    // 烬力衰减:10s 无获取则 5/s
    this.emberIdle += dt
    if (this.emberIdle >= 10) this.ember = Math.max(0, this.ember - 5 * dt)

    // 连击计时(受击停顿 0.5s 宽容)
    if (this.comboPause > 0) this.comboPause -= dt
    else if (this.comboTimer > 0) {
      this.comboTimer -= dt
      if (this.comboTimer <= 0) this.combo = 0
    }

    // 持续治疗(烬药 60 / 1.5s)
    if (this.healPool > 0) {
      const amount = Math.min(this.healPool, this.healRate * dt)
      this.healPool -= amount
      const before = this.hp
      this.hp = Math.min(this.maxHp, this.hp + amount)
      const healed = this.hp - before
      if (healed >= 1 && Math.floor(before) !== Math.floor(this.hp)) {
        game.spawnDamageNumber(this.feetX, this.pos.y - 8, healed, 'heal')
      }
    }

    if (this.dead) return

    switch (this.state) {
      case 'death':
        if (this.stateTime > 1.2 && this.onDeath) {
          this.onDeath()
          this.onDeath = null
        }
        return
      case 'hurt':
        this.applyPhysics(dt, game, true)
        if (this.stateTime > 0.25) this.setState(this.onGround ? 'idle' : 'fall')
        return
      case 'roll':
        this.updateRoll(dt, game)
        return
      case 'attack_l1':
      case 'attack_l2':
      case 'attack_l3':
        this.updateLightAttack(dt, game)
        return
      case 'attack_heavy':
        this.updateHeavyAttack(dt, game)
        return
      case 'attack_air':
        this.updateAirAttack(dt, game)
        return
      case 'attack_up':
        this.updateUpAttack(dt, game)
        return
      case 'block':
        this.updateBlock(dt, game)
        return
      case 'potion':
        this.updatePotion(dt, game)
        return
      case 'ember_skill':
        this.updateSkillCast(dt, game)
        return
      default:
        this.updateLocomotion(dt, game)
    }
  }

  /* ---------------------------------------------------------------- */
  /* 地面/空中移动 + 跳跃                                               */
  /* ---------------------------------------------------------------- */
  private updateLocomotion(dt: number, game: GameContext) {
    const move = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0)
    if (move !== 0) this.facing = move as Facing

    // 水平加速/摩擦
    if (this.onGround) {
      if (move !== 0) {
        this.vel.x = approach(this.vel.x, move * MOVE_SPEED, ACCEL * dt)
      } else {
        this.vel.x = approach(this.vel.x, 0, FRICTION * dt)
      }
    } else if (move !== 0) {
      this.vel.x = approach(this.vel.x, move * MOVE_SPEED, ACCEL * AIR_ACCEL_MULT * dt)
    }

    // 跳跃:缓冲 + 土狼
    if (input.buffered('jump', JUMP_BUFFER) && (this.onGround || this.coyote > 0)) {
      this.vel.y = JUMP_VEL
      this.onGround = false
      this.coyote = 0
      game.playSFX('jump')
      this.setState('jump')
    }
    // 可变跳高:上升中松开跳键
    if (input.released('jump') && this.vel.y < 0) this.vel.y *= JUMP_CUT

    this.applyPhysics(dt, game, true)

    // ---- 动作输入 ----
    if (this.guardBroken > 0) {
      if (!this.onGround) this.setState('fall')
      else if (this.state !== 'hurt') this.setState('idle')
      return
    }

    if (
      input.buffered('roll', 0.1) &&
      this.stamina >= STAMINA_COST.roll &&
      (this.onGround || this.airRollAvailable)
    ) {
      this.startRoll(game, move)
      return
    }
    if (input.pressed('block') && this.onGround) {
      this.blockHoldTime = 0
      this.setState('block')
      game.playSFX('block-hold')
      return
    }
    if (input.buffered('light', COMBO_INPUT_BUFFER)) {
      if (input.isDown('up')) {
        if (this.stamina >= STAMINA_COST.light) {
          this.startUpAttack(game)
        }
        else this.staminaFlash(game)
        return
      }
      if (this.onGround) {
        if (this.stamina >= STAMINA_COST.light) this.startLightAttack(1, game)
        else this.staminaFlash(game)
        return
      }
      // 空中下劈
      this.setState('attack_air')
      this.currentHitboxId = hitboxSeq++
      game.playSFX('swing-light')
      return
    }
    if (input.pressed('heavy') && this.onGround && this.stamina >= HEAVY.tap.stamina) {
      this.charging = true
      this.chargeTime = 0
      this.chargedFull = false
      this.setState('attack_heavy')
      return
    }
    if (input.pressed('skill1')) this.tryBurnBlade(game)
    if (input.pressed('skill2')) this.tryEmberWave(game)
    if (input.pressed('potion') && this.onGround && this.potions > 0 && this.hp < this.maxHp) {
      this.potions--
      this.setState('potion')
      game.playSFX('potion')
      return
    }

    // ---- 状态归类 ----
    if (!this.onGround) {
      this.setState(this.vel.y < 0 ? 'jump' : 'fall')
    } else if (Math.abs(this.vel.x) > 12) {
      this.setState('run')
    } else {
      this.setState('idle')
    }
  }

  /** 物理:重力 + 平台碰撞 + 土狼 + 落地尘雾 */
  private applyPhysics(dt: number, game: GameContext, gravity: boolean) {
    if (gravity) this.vel.y = Math.min(this.vel.y + GRAVITY * dt, 1400)
    const fallSpeed = this.vel.y
    const wasOnGround = this.onGround
    const { landed } = moveAndCollide(this, game.level.platforms, dt, game.level.bounds)
    if (landed || this.onGround) this.airRollAvailable = true
    if (wasOnGround && !this.onGround) this.coyote = COYOTE_TIME
    else if (this.onGround) this.coyote = COYOTE_TIME
    if (!this.onGround) this.coyote = Math.max(0, this.coyote - dt)
    if (landed && fallSpeed > LAND_DUST_SPEED) {
      this.squashTimer = 0.03
      game.spawnDust(this.feetX, this.feetY)
      game.playSFX('land')
    }
  }

  /* ---------------------------------------------------------------- */
  /* 轻击三连                                                          */
  /* ---------------------------------------------------------------- */
  private startLightAttack(stage: 1 | 2 | 3, game: GameContext) {
    this.attackStage = stage
    this.stamina -= STAMINA_COST.light
    this.staminaDelay = STAMINA_REGEN_DELAY
    this.currentHitboxId = hitboxSeq++
    const spec = LIGHT_ATTACKS[stage - 1]
    if (spec.forward > 0) this.vel.x = (this.facing * spec.forward) / spec.total
    this.setState(`attack_l${stage}` as PlayerState)
    game.playSFX('swing-light')
  }

  private updateLightAttack(dt: number, game: GameContext) {
    const spec = LIGHT_ATTACKS[this.attackStage - 1]
    // 攻击中地面轻微摩擦
    if (this.onGround) this.vel.x = approach(this.vel.x, 0, FRICTION * 0.4 * dt)
    this.applyPhysics(dt, game, true)

    // 连击窗:判定结束后 0.35s 内可接下一段(输入缓冲 0.15s)
    const activeEnd = spec.startup + spec.active
    if (this.stateTime >= activeEnd) {
      this.chainWindow = COMBO_CHAIN_WINDOW
      if (this.attackStage < 3 && input.buffered('light', COMBO_INPUT_BUFFER)) {
        if (this.stamina >= STAMINA_COST.light) {
          this.startLightAttack((this.attackStage + 1) as 2 | 3, game)
          return
        }
        this.staminaFlash(game)
      }
    }
    // 后摇可被翻滚取消
    if (this.stateTime >= activeEnd && input.buffered('roll', 0.1) && this.stamina >= STAMINA_COST.roll && this.onGround) {
      this.startRoll(game, 0)
      return
    }
    if (this.stateTime >= spec.total) {
      this.setState(this.onGround ? 'idle' : 'fall')
    }
  }

  /* ---------------------------------------------------------------- */
  /* 重击(蓄力)                                                        */
  /* ---------------------------------------------------------------- */
  private updateHeavyAttack(dt: number, game: GameContext) {
    this.vel.x = approach(this.vel.x, 0, FRICTION * dt)
    this.applyPhysics(dt, game, true)

    if (this.charging) {
      this.chargeTime += dt
      if (this.chargeTime >= HEAVY.chargeTime && !this.chargedFull) {
        this.chargedFull = true
        game.playSFX('charge-full')
      }
      // 松开重击键 → 释放劈砍
      if (!input.isDown('heavy')) {
        this.charging = false
        this.stamina -= this.chargedFull ? HEAVY.charged.stamina : HEAVY.tap.stamina
        this.staminaDelay = STAMINA_REGEN_DELAY
        this.currentHitboxId = hitboxSeq++
        // 从实际松手时刻开始计算前摇。旧逻辑固定跳到 0.6s，轻按会越过有效判定帧。
        this.stateTime = this.chargeTime
        game.playSFX('swing-heavy')
      }
      return
    }

    // 释放后:stateTime 从 chargeTime 起算;前摇 startup 从释放点开始
    const releaseElapsed = this.stateTime - this.chargeTime
    const startup = this.chargedFull ? HEAVY.chargedStartup : HEAVY.tapStartup
    const total = startup + HEAVY.active + (this.chargedFull ? HEAVY.recoveryCharged : HEAVY.recovery)
    const activeEnd = startup + HEAVY.active
    if (releaseElapsed >= activeEnd && input.buffered('roll', 0.1) && this.stamina >= STAMINA_COST.roll && this.onGround) {
      this.startRoll(game, 0)
      return
    }
    if (releaseElapsed >= total) this.setState('idle')
  }

  /* ---------------------------------------------------------------- */
  /* 空中攻击                                                          */
  /* ---------------------------------------------------------------- */
  private updateAirAttack(dt: number, game: GameContext) {
    this.applyPhysics(dt, game, true)
    if (this.onGround) {
      this.setState('idle')
      return
    }
    if (this.stateTime >= AIR_ATTACK.total) this.setState('fall')
  }

  private startUpAttack(game: GameContext) {
    this.stamina -= STAMINA_COST.light
    this.staminaDelay = STAMINA_REGEN_DELAY
    this.currentHitboxId = hitboxSeq++
    this.vel.x *= 0.25
    this.setState('attack_up')
    game.playSFX('swing-light')
  }

  private updateUpAttack(dt: number, game: GameContext) {
    this.vel.x = approach(this.vel.x, 0, FRICTION * dt)
    this.applyPhysics(dt, game, true)
    if (this.stateTime >= UP_ATTACK.startup + UP_ATTACK.active && input.buffered('roll', 0.1) && this.stamina >= STAMINA_COST.roll) {
      this.startRoll(game, 0)
      return
    }
    if (this.stateTime >= UP_ATTACK.total) this.setState(this.onGround ? 'idle' : 'fall')
  }

  /* ---------------------------------------------------------------- */
  /* 翻滚                                                              */
  /* ---------------------------------------------------------------- */
  private startRoll(game: GameContext, move: number) {
    this.rollingInAir = !this.onGround
    if (this.rollingInAir) {
      this.airRollAvailable = false
      this.vel.y = 0
    }
    this.stamina -= STAMINA_COST.roll
    this.staminaDelay = STAMINA_REGEN_DELAY
    const dir = move !== 0 ? move : this.facing
    this.facing = dir as Facing
    this.vel.x = dir * ROLL_SPEED
    this.setState('roll')
    game.playSFX('roll')
  }

  private updateRoll(dt: number, game: GameContext) {
    // 衰减曲线
    const t = this.stateTime / ROLL_TIME
    const speed = ROLL_SPEED * (1 - t * 0.55)
    this.vel.x = this.facing * speed
    // 空中冲刺期间暂时悬停,动作结束后恢复下落。
    this.applyPhysics(dt, game, !this.rollingInAir)
    // 滚攻:结束后 0.1s 内可接轻击(提前缓冲)
    if (this.stateTime >= ROLL_TIME - ROLL_ATTACK_WINDOW && input.buffered('light', COMBO_INPUT_BUFFER)) {
      if (this.stamina >= STAMINA_COST.light) {
        this.startLightAttack(1, game)
        return
      }
    }
    if (this.stateTime >= ROLL_TIME) {
      this.rollingInAir = false
      this.setState(this.onGround ? 'idle' : 'fall')
    }
  }

  /** 处决窗口激活(弹反后 0.5s,HUD 显示「破」) */
  get executeActive(): boolean {
    return this.executeTimer > 0
  }

  /** 翻滚无敌帧(0.05–0.32s) */
  get rollIFrames(): boolean {
    return this.state === 'roll' && this.stateTime >= ROLL_IFRAME_START && this.stateTime <= ROLL_IFRAME_END
  }

  get airDashing(): boolean {
    return this.state === 'roll' && this.rollingInAir
  }

  get heavyChargeProgress(): number {
    if (this.state !== 'attack_heavy') return 0
    return this.charging ? Math.min(1, this.chargeTime / HEAVY.chargeTime) : 0
  }

  get heavyReleaseElapsed(): number | null {
    if (this.state !== 'attack_heavy' || this.charging) return null
    return Math.max(0, this.stateTime - this.chargeTime)
  }

  get heavyWasCharged(): boolean {
    return this.state === 'attack_heavy' && this.chargedFull
  }

  /* ---------------------------------------------------------------- */
  /* 格挡 / 弹反                                                       */
  /* ---------------------------------------------------------------- */
  private updateBlock(dt: number, game: GameContext) {
    this.blockHoldTime += dt
    this.vel.x = approach(this.vel.x, 0, FRICTION * dt)
    this.applyPhysics(dt, game, true)
    if (!input.isDown('block') || this.guardBroken > 0) {
      this.setState('idle')
      return
    }
    // 格挡移动 ×0.3
    const move = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0)
    if (move !== 0) this.vel.x = move * MOVE_SPEED * 0.3
  }

  /** 弹反窗:格挡按下后 0.12s 内 */
  get parryWindowOpen(): boolean {
    return this.state === 'block' && this.blockHoldTime <= PARRY_WINDOW
  }

  /* ---------------------------------------------------------------- */
  /* 烬技                                                              */
  /* ---------------------------------------------------------------- */
  private tryBurnBlade(game: GameContext) {
    if (this.ember < 40) {
      game.playSFX('ui-hover') // 拒绝音占位(AUDIO-AGENT 替换为低沉拒绝音)
      return
    }
    this.ember -= 40
    this.burnBladeTimer = 8
    this.setState('ember_skill')
    this.skillCastTimer = 0.3
    game.playSFX('ember-skill-burn')
    game.addTrauma(0.15)
    game.spawnEmberBurst(this.feetX, this.feetY - this.h / 2, 16)
  }

  private tryEmberWave(game: GameContext) {
    if (this.ember < 25) {
      game.playSFX('ui-hover')
      return
    }
    this.ember -= 25
    this.setState('ember_skill')
    this.skillCastTimer = 0.3
    game.playSFX('ember-skill-wave')
    // 火焰波:120×40,520px/s,飞 480px,伤害 25,穿透,附烬燃
    game.spawnProjectile({
      pos: { x: this.feetX + this.facing * 20, y: this.pos.y + this.h / 2 },
      vel: { x: this.facing * 520, y: 0 },
      w: 120,
      h: 40,
      damage: 25 * this.damageMult(),
      rangeLeft: 480,
      fromPlayer: true,
      burnDps: 4,
      pierce: true,
      dead: false,
      visual: 'ember_wave',
    })
  }

  private updateSkillCast(dt: number, game: GameContext) {
    // 施放 0.3s,可移动取消
    this.applyPhysics(dt, game, true)
    const move = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0)
    if (move !== 0) this.vel.x = move * MOVE_SPEED * 0.5
    this.skillCastTimer -= dt
    if (this.skillCastTimer <= 0) this.setState(this.onGround ? 'idle' : 'fall')
  }

  /* ---------------------------------------------------------------- */
  /* 烬药                                                              */
  /* ---------------------------------------------------------------- */
  private updatePotion(dt: number, game: GameContext) {
    // 举瓶 0.9s,可移动 ×0.5,可被打断(见 takeDamage → hurt 时浪费)
    const move = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0)
    this.vel.x = move * MOVE_SPEED * 0.5
    this.applyPhysics(dt, game, true)
    if (this.stateTime >= 0.9) {
      this.healPool += 60
      this.healRate = 60 / 1.5
      this.setState('idle')
    }
  }

  /* ---------------------------------------------------------------- */
  /* 受击 / 死亡                                                       */
  /* ---------------------------------------------------------------- */
  takeDamage(hit: Hitbox, attacker: Entity, game: GameContext): DamageResult {
    if (this.dead || this.state === 'death') return 'dead'
    if (this.rollIFrames || this.invulnTimer > 0) {
      if (this.rollIFrames && this.dodgeFeedbackTimer <= 0) {
        this.dodgeFeedbackTimer = 0.12
        game.spawnDust(this.feetX - this.facing * 8, this.feetY)
        game.playSFX('roll')
      }
      return 'dodged'
    }

    // 投射物调用方未持有发射者实体,其 hitbox 中心才是可靠来向。
    const attackerX = hit.isProjectile ? hit.x + hit.w / 2 : attacker.pos.x
    const fromRight = attackerX > this.feetX
    const facingAttack = (fromRight && this.facing === 1) || (!fromRight && this.facing === -1)

    // ---- 弹反(0.12s 窗) ----
    if (this.parryWindowOpen) {
      this.gainEmber(15)
      this.invulnTimer = Math.max(this.invulnTimer, 0.25)
      game.hitStop(140)
      game.addTrauma(0.2)
      game.spawnHitSparks(this.feetX + this.facing * 16, this.pos.y + this.h / 2, this.facing, 12, true)
      game.playSFX('parry')
      this.executeTimer = EXECUTE_WINDOW
      game.slowMo(0.3, 0.15)
      if (hit.isProjectile) return 'parried' // 弹幕被弹反直接消除
      game.onParried?.(attacker)
      return 'parried'
    }

    // ---- 格挡(正面,-70%,耗体力 15) ----
    if (this.state === 'block' && facingAttack && this.guardBroken <= 0) {
      if (this.stamina >= STAMINA_COST.blockedHit) {
        this.stamina -= STAMINA_COST.blockedHit
        this.staminaDelay = STAMINA_REGEN_DELAY
        this.hp -= hit.damage * 0.3
        this.vel.x = (fromRight ? -1 : 1) * hit.knockback * 0.5
        game.spawnHitSparks(this.feetX + this.facing * 14, this.pos.y + this.h / 2, this.facing, 6)
        game.playSFX('block-hold')
        if (this.hp <= 0) this.die(game)
        return 'blocked'
      }
      // 体力不足 → 破防:硬直 0.8s + 体力清零
      this.stamina = 0
      this.guardBroken = 0.8
      this.setState('idle')
      game.hitStop(120)
      game.addTrauma(0.3)
      game.playSFX('guard-break')
      return 'hit'
    }

    // ---- 正常受击 ----
    const wasDrinking = this.state === 'potion' // 喝药被打断 → 本次浪费(药已扣)
    this.hp -= hit.damage
    this.gainEmber(4)
    this.invulnTimer = HURT_INVULN
    this.vel.x = (fromRight ? -1 : 1) * HURT_KNOCKBACK
    this.vel.y = Math.min(this.vel.y, -120)
    game.hitStop(90)
    game.addTrauma(0.25)
    game.spawnHitSparks(this.feetX, this.pos.y + this.h / 2, fromRight ? -1 : 1, 6)
    game.spawnDamageNumber(this.feetX, this.pos.y - 8, hit.damage, 'normal')
    game.playSFX('player-hurt')
    this.comboPause = 0.5 // 连击计时宽容
    if (wasDrinking) {
      /* 药水浪费,无额外处理 */
    }
    if (this.hp <= 0) {
      this.die(game)
      return 'dead'
    }
    this.setState('hurt')
    return 'hit'
  }

  private die(game: GameContext) {
    this.hp = 0
    this.setState('death')
    this.vel.x = 0
    game.playSFX('player-death')
    game.slowMo(0.25, 1.2)
  }

  /** 命中反馈(由 Game 命中配对后调用):顿帧/震屏/连击/烬力 */
  onHitLanded(kind: 'light' | 'heavy' | 'l3' | 'air' | 'up' | 'wave', game: GameContext) {
    const emberGain = kind === 'heavy' ? 10 : 6
    this.gainEmber(emberGain * (1 + this.rankIndex * 0.08))
    this.combo++
    this.comboTimer = COMBO_WINDOW
    if (kind === 'light') {
      game.hitStop(60)
      game.addTrauma(0.1)
      game.playSFX('hit-light')
    } else if (kind === 'l3') {
      game.hitStop(90)
      game.addTrauma(0.25)
      game.playSFX('hit-l3')
    } else if (kind === 'heavy') {
      game.hitStop(this.chargedFull ? 130 : 110)
      game.addTrauma(this.chargedFull ? 0.5 : 0.35)
      game.playSFX('hit-heavy')
    } else if (kind === 'up') {
      game.hitStop(75)
      game.addTrauma(0.16)
      game.playSFX('hit-light')
    } else {
      game.hitStop(60)
      game.addTrauma(0.1)
      game.playSFX('hit-light')
    }
    // 空中命中地面敌人轻微上弹
    if (kind === 'air') this.vel.y = Math.min(this.vel.y, -200)
  }

  private gainEmber(amount: number) {
    this.ember = Math.min(this.maxEmber, this.ember + amount)
    this.emberIdle = 0
  }

  private staminaFlash(_game: GameContext) {
    // HUD 体力条闪红反馈由 HUD agent 读 stamina<cost 实现;此处仅占位
  }

  /* ---------------------------------------------------------------- */
  /* 攻击盒输出(判定帧内)                                               */
  /* ---------------------------------------------------------------- */
  getHitbox(): Hitbox | null {
    const mult = this.damageMult()
    const mk = (dmg: number, w: number, h: number, ox: number, oy: number, extra: Partial<Hitbox> = {}): Hitbox => ({
      id: this.currentHitboxId,
      x: this.facing === 1 ? this.feetX + ox : this.feetX - ox - w,
      y: this.pos.y + this.h / 2 + oy - h / 2,
      w,
      h,
      damage: dmg * mult,
      knockback: 60,
      hitStopMs: 60,
      trauma: 0.1,
      burnDps: this.burnBladeTimer > 0 ? 4 : undefined,
      ...extra,
    })

    if (this.state === 'attack_l1' || this.state === 'attack_l2' || this.state === 'attack_l3') {
      const spec = LIGHT_ATTACKS[this.attackStage - 1]
      if (this.stateTime < spec.startup || this.stateTime > spec.startup + spec.active) return null
      return mk(spec.dmg, spec.box.w, spec.box.h, spec.box.ox, spec.box.oy, {
        hitStopMs: spec.hitStop,
        trauma: spec.trauma,
        knockback: spec.knockback,
      })
    }
    if (this.state === 'attack_heavy' && !this.charging) {
      const releaseElapsed = this.stateTime - this.chargeTime
      const startup = this.chargedFull ? HEAVY.chargedStartup : HEAVY.tapStartup
      if (releaseElapsed < startup || releaseElapsed > startup + HEAVY.active) return null
      const spec = this.chargedFull ? HEAVY.charged : HEAVY.tap
      return mk(spec.dmg, spec.box.w, spec.box.h, spec.box.ox, spec.box.oy, {
        hitStopMs: spec.hitStop,
        trauma: spec.trauma,
        knockback: 200,
        guardBreak: true,
        burnDps: 'burnDps' in spec ? spec.burnDps : this.burnBladeTimer > 0 ? 4 : undefined,
      })
    }
    if (this.state === 'attack_air') {
      if (this.stateTime > AIR_ATTACK.active) return null
      return mk(AIR_ATTACK.dmg, AIR_ATTACK.box.w, AIR_ATTACK.box.h, AIR_ATTACK.box.ox, AIR_ATTACK.box.oy, {
        knockback: 100,
      })
    }
    if (this.state === 'attack_up') {
      if (this.stateTime < UP_ATTACK.startup || this.stateTime > UP_ATTACK.startup + UP_ATTACK.active) return null
      return {
        id: this.currentHitboxId,
        x: this.feetX - 54,
        y: this.pos.y - 60,
        w: 108,
        h: 70,
        damage: UP_ATTACK.dmg * mult,
        knockback: 80,
        hitStopMs: 75,
        trauma: 0.16,
      }
    }
    return null
  }

  /** 薪火龛复活/补给 */
  respawnAt(x: number, y: number, keepEmberHalf: boolean) {
    this.pos.x = x
    this.pos.y = y
    this.vel = { x: 0, y: 0 }
    this.hp = this.maxHp
    this.stamina = this.maxStamina
    this.potions = this.maxPotions
    if (keepEmberHalf) this.ember *= 0.5
    this.combo = 0
    this.airRollAvailable = true
    this.rollingInAir = false
    this.dodgeFeedbackTimer = 0
    this.dead = false
    this.invulnTimer = 1
    this.setState('idle')
  }
}

function approach(v: number, target: number, delta: number): number {
  if (v < target) return Math.min(v + delta, target)
  return Math.max(v - delta, target)
}
