/**
 * 程序化矢量精灵绘制器 —— 骨架冻结文件。
 * 本游戏角色精灵不使片图,全部由 Canvas 几何图形拼装(design.md §9 回退方案)。
 * 风格:深色剪影化身体 + 高对比边缘光(rim light);主角暖橙轮廓光,敌人冷紫/铁青轮廓光。
 *
 * 锚点约定:x, y = 实体【脚底中心】(world 坐标,已做相机变换后传入屏幕坐标亦可)。
 * 所有绘制面朝右,facing=-1 时内部水平翻转。
 *
 * drawEnemy/drawBoss 当前为占位剪影 + 轮廓光,由 ENEMIES-AGENT 细化
 * (只允许改函数内部实现,不得改签名)。
 */
import type { BossId, EnemyType, Facing, PlayerState } from '../types'

/* ------------------------------------------------------------------ */
/* 玩家:红围巾少女「烬」+ 发光残剑                                     */
/* ------------------------------------------------------------------ */
const BODY = '#0E0A18'
const RIM = '#FF7A2F'
const RIM_SOFT = 'rgba(255,122,47,.35)'
const SCARF = '#B03428'
const BLADE = '#FFB84D'

export interface PlayerDrawOptions {
  /** 燃刃状态:剑光升级为烈焰 */
  burnBlade?: boolean
  /** 蓄力进度 0..1(剑身光晕增大) */
  charge?: number
  /** 受击无敌闪烁:>0 时 8Hz 闪烁 */
  invulnTimer?: number
  /** 落地 squash(0.92) */
  squash?: number
  /** 处决窗口/S 级:剑光变白金 */
  platinum?: boolean
  /** 当前动作已持续秒数,用于让攻击动作与真实判定帧同步。 */
  actionTime?: number
  /** 冲刺无敌窗口视觉反馈。 */
  dodgeIFrames?: boolean
  /** 当前是否为空中冲刺。 */
  airDash?: boolean
  heavyReleaseTime?: number | null
  heavyCharged?: boolean
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  state: PlayerState,
  frame: number,
  x: number,
  y: number,
  facing: Facing,
  opts: PlayerDrawOptions = {},
): void {
  // 受击闪烁 8Hz
  if (opts.invulnTimer && opts.invulnTimer > 0 && state !== 'death') {
    if (Math.floor(opts.invulnTimer * 16) % 2 === 0) return
  }
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(facing * 1, opts.squash ?? 1)

  const t = frame
  const bob = state === 'idle' ? Math.sin(t * 3) * 1.2 : 0
  const runBob = state === 'run' ? Math.abs(Math.sin(t * 10)) * -2 : 0
  const baseY = bob + runBob

  const rim = opts.platinum ? '#FFF3D6' : RIM
  const rimSoft = opts.platinum ? 'rgba(255,243,214,.4)' : RIM_SOFT
  const actionTime = opts.actionTime ?? 0
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
  const easeOut = (v: number) => 1 - (1 - clamp01(v)) ** 3
  const mix = (a: number, b: number, p: number) => a + (b - a) * p

  // 姿态参数(简化骨骼):躯干倾角、腿姿、剑姿
  let lean = 0
  let legSpread = 4
  let crouch = 0
  let swordAngle = -0.5 // 弧度,相对躯干
  let scarfFlow = 1
  let slashProgress = 0
  let slashReach = 0
  let slashAlpha = 0
  switch (state) {
    case 'run':
      lean = 0.22
      legSpread = 8 + Math.sin(t * 10) * 5
      scarfFlow = 1.6
      swordAngle = -0.9
      break
    case 'jump':
      lean = 0.12
      legSpread = 7
      swordAngle = -0.7
      break
    case 'fall':
      lean = -0.08
      legSpread = 6
      crouch = 2
      swordAngle = -0.3
      break
    case 'attack_l1':
      lean = 0.3
      slashProgress = easeOut((actionTime - 0.02) / 0.17)
      slashReach = 70
      slashAlpha = actionTime < 0.24 ? Math.sin(clamp01(actionTime / 0.24) * Math.PI) : 0
      swordAngle = mix(1.45, -0.55, slashProgress) // 高位横斩
      break
    case 'attack_l2':
      lean = 0.25
      slashProgress = easeOut((actionTime - 0.02) / 0.18)
      slashReach = 74
      slashAlpha = actionTime < 0.25 ? Math.sin(clamp01(actionTime / 0.25) * Math.PI) : 0
      swordAngle = mix(-0.65, 1.35, slashProgress) // 反向回斩
      break
    case 'attack_l3':
      lean = 0.4
      crouch = 3
      slashProgress = easeOut((actionTime - 0.04) / 0.22)
      slashReach = 84
      slashAlpha = actionTime < 0.32 ? Math.sin(clamp01(actionTime / 0.32) * Math.PI) : 0
      swordAngle = mix(-0.9, 1.3, slashProgress) // 低位上挑
      break
    case 'attack_heavy':
      lean = 0.15
      crouch = 4
      slashProgress = easeOut(((opts.heavyReleaseTime ?? 0) - 0.01) / (opts.heavyCharged ? 0.25 : 0.15))
      slashReach = 96
      slashAlpha = opts.heavyReleaseTime === null || opts.heavyReleaseTime === undefined
        ? 0
        : Math.sin(clamp01(opts.heavyReleaseTime / (opts.heavyCharged ? 0.42 : 0.28)) * Math.PI)
      swordAngle = mix(1.55, -0.9, slashProgress) // 过顶下劈
      break
    case 'attack_air':
      lean = 0.35
      slashProgress = easeOut(actionTime / 0.18)
      slashReach = 72
      slashAlpha = actionTime < 0.28 ? Math.sin(clamp01(actionTime / 0.28) * Math.PI) : 0
      swordAngle = mix(1.4, -0.65, slashProgress)
      break
    case 'attack_up':
      lean = 0.06
      crouch = 3
      slashProgress = easeOut((actionTime - 0.02) / 0.18)
      slashReach = 96
      slashAlpha = actionTime < 0.28 ? Math.sin(clamp01(actionTime / 0.28) * Math.PI) : 0
      swordAngle = mix(0.2, 1.58, slashProgress)
      break
    case 'roll':
      crouch = 14
      legSpread = 2
      swordAngle = 0.4
      scarfFlow = 2.2
      break
    case 'block':
      lean = -0.1
      crouch = 3
      swordAngle = -1.5 // 剑横身前
      break
    case 'potion':
      lean = -0.06
      swordAngle = -0.4
      break
    case 'hurt':
      lean = -0.35
      swordAngle = 0.2
      break
    case 'death':
      crouch = 22
      lean = -0.6
      swordAngle = 1.2
      break
    case 'ember_skill':
      lean = 0.1
      swordAngle = -1.1
      break
  }

  const hipY = baseY - 20 + crouch * 0.6
  const chestY = hipY - 16 + crouch * 0.4
  const headY = chestY - 9

  ctx.lineCap = 'round'

  // ---- 剑(先画在身后层,攻击时剑光轨) ----
  const handX = 8 * Math.cos(lean)
  const handY = chestY + 4
  const bladeLen = 30
  const tipX = handX + Math.cos(swordAngle) * -bladeLen * -1 // 朝右为正
  const swordX = handX + Math.cos(-swordAngle) * bladeLen
  const swordY = handY + Math.sin(-swordAngle) * bladeLen
  void tipX

  // 冲刺速度线 + 无敌轮廓,让判定状态可被玩家直接看见。
  if (state === 'roll') {
    ctx.save()
    const glow = opts.dodgeIFrames ? 1 : 0.45
    ctx.globalCompositeOperation = 'screen'
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = glow * (0.32 - i * 0.055)
      ctx.strokeStyle = opts.airDash ? '#FFF3D6' : RIM
      ctx.lineWidth = 4 - i * 0.65
      ctx.beginPath()
      ctx.moveTo(-12 - i * 14, -18 + i * 3)
      ctx.lineTo(8 - i * 8, -18 + i * 3)
      ctx.stroke()
    }
    ctx.globalAlpha = opts.dodgeIFrames ? 0.42 : 0.18
    ctx.strokeStyle = '#FFF3D6'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.ellipse(0, -17, opts.airDash ? 28 : 22, 13, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  // 攻击光轨
  const attacking = state.startsWith('attack') || state === 'ember_skill'
  if (attacking) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    const reach = slashReach || bladeLen
    const currentAngle = -swordAngle
    const direction = state === 'attack_l2' || state === 'attack_l3' || state === 'attack_up' ? -1 : 1
    const trail = 1.45 * direction
    ctx.globalAlpha = slashReach ? 0.2 + slashAlpha * 0.75 : 0.5
    ctx.strokeStyle = opts.burnBlade ? '#FF9A4D' : rimSoft
    ctx.lineWidth = opts.burnBlade ? 12 : slashReach ? 9 : 6
    ctx.shadowColor = opts.burnBlade ? '#FF7A2F' : rim
    ctx.shadowBlur = opts.burnBlade ? 20 : 12
    ctx.beginPath()
    if (state === 'attack_up') {
      ctx.arc(0, handY - 14, reach * 0.57, Math.PI, Math.PI * 2)
    } else {
      ctx.arc(handX, handY, reach * 0.72, currentAngle - trail, currentAngle, direction < 0)
    }
    ctx.stroke()
    if (slashReach) {
      ctx.globalAlpha = slashAlpha * 0.85
      ctx.strokeStyle = '#FFF3D6'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      if (state === 'attack_up') {
        ctx.arc(0, handY - 14, reach * 0.68, Math.PI, Math.PI * 2)
      } else {
        ctx.arc(handX, handY, reach, currentAngle - trail * 0.9, currentAngle, direction < 0)
      }
      ctx.stroke()
    }
    ctx.restore()
  }

  // ---- 腿 ----
  let leftFoot = -legSpread
  let rightFoot = legSpread
  if (state === 'run') {
    const stride = Math.sin(t * 10) * 11
    leftFoot = stride
    rightFoot = -stride
  } else if (state === 'jump') {
    leftFoot = -8
    rightFoot = 4
  } else if (state === 'fall') {
    leftFoot = -5
    rightFoot = 8
  }
  ctx.strokeStyle = BODY
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(0, hipY)
  ctx.quadraticCurveTo(leftFoot * 0.35, hipY * 0.45, leftFoot, 0)
  ctx.moveTo(0, hipY)
  ctx.quadraticCurveTo(rightFoot * 0.35, hipY * 0.45, rightFoot, 0)
  ctx.stroke()

  // 分叉短斗篷随速度和挥剑惯性摆动，补足主角剪影辨识度。
  const coatSwing = (state === 'run' ? Math.sin(t * 10) * 4 : 0) - lean * 8
  ctx.fillStyle = '#171022'
  ctx.strokeStyle = 'rgba(255,122,47,.42)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(-5, hipY - 8)
  ctx.lineTo(-10 - coatSwing, hipY + 8)
  ctx.lineTo(-1, hipY + 4)
  ctx.lineTo(3 + coatSwing * 0.35, hipY + 9)
  ctx.lineTo(6, hipY - 8)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  // ---- 躯干 ----
  ctx.strokeStyle = BODY
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.moveTo(0, hipY)
  ctx.lineTo(Math.sin(lean) * 10, chestY)
  ctx.stroke()
  // 冷暗侧缘与暖色主轮廓形成双色边光，强化残破金属质感。
  ctx.strokeStyle = 'rgba(124,77,255,.28)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(-2.5, hipY)
  ctx.lineTo(Math.sin(lean) * 10 - 2.5, chestY)
  ctx.stroke()
  // 暖橙 rim light(右侧轮廓)
  ctx.strokeStyle = rim
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(2.5, hipY)
  ctx.lineTo(Math.sin(lean) * 10 + 2.5, chestY)
  ctx.stroke()

  // ---- 头 ----
  const headX = Math.sin(lean) * 12
  ctx.fillStyle = BODY
  ctx.beginPath()
  ctx.arc(headX, headY, 6.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = rim
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(headX, headY, 6.5, -1.2, 1.2)
  ctx.stroke()
  // 短发与额前碎发：逆着移动方向轻摆，保留少女轮廓而不破坏剪影风格。
  const hairSwing = state === 'run' || state === 'roll' ? -3 : Math.sin(t * 3.5) * 0.8
  ctx.fillStyle = '#171022'
  ctx.beginPath()
  ctx.arc(headX - 1, headY - 2, 7, Math.PI * 0.85, Math.PI * 2.05)
  ctx.lineTo(headX - 7 + hairSwing, headY + 7)
  ctx.lineTo(headX - 2, headY + 3)
  ctx.fill()
  ctx.fillStyle = '#FFB84D'
  ctx.shadowColor = RIM
  ctx.shadowBlur = 5
  ctx.beginPath()
  ctx.arc(headX + 3.2, headY, 1, 0, Math.PI * 2)
  ctx.fill()
  ctx.shadowBlur = 0

  // ---- 红围巾(族人遗物,向后飘) ----
  const flow = 10 * scarfFlow + Math.sin(t * 4) * 3
  ctx.strokeStyle = SCARF
  ctx.lineWidth = 3.5
  ctx.beginPath()
  ctx.moveTo(headX - 2, headY + 5)
  ctx.quadraticCurveTo(-flow * 0.7, headY + 2 + Math.sin(t * 6) * 2, -flow, headY + 6 + Math.sin(t * 5) * 3)
  ctx.stroke()
  ctx.globalAlpha = 0.55
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(headX - 3, headY + 7)
  ctx.quadraticCurveTo(-flow * 0.55, headY + 9, -flow * 0.9, headY + 12 + Math.sin(t * 6) * 2)
  ctx.stroke()
  ctx.globalAlpha = 1

  // ---- 手臂 + 烬火之刃(发光残剑) ----
  ctx.strokeStyle = BODY
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(Math.sin(lean) * 10, chestY + 2)
  ctx.lineTo(handX, handY)
  ctx.stroke()

  // 剑身:烧至半熔,氤氲橘红
  const chargeGlow = opts.charge ? opts.charge * 8 : 0
  ctx.save()
  ctx.shadowColor = opts.burnBlade ? '#FF7A2F' : rim
  ctx.shadowBlur = (opts.burnBlade ? 18 : 9) + chargeGlow
  ctx.strokeStyle = opts.burnBlade ? '#FFD9A0' : BLADE
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(handX, handY)
  ctx.lineTo(swordX, swordY)
  ctx.stroke()
  // 断剑尖端裂纹亮斑
  ctx.fillStyle = '#FFF3E0'
  ctx.beginPath()
  ctx.arc(swordX, swordY, 1.6 + (opts.burnBlade ? 1 : 0), 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // 格挡护盾微光
  if (state === 'block') {
    ctx.save()
    const parryActive = actionTime <= 0.22
    ctx.globalAlpha = parryActive ? 0.85 : 0.35 + Math.sin(t * 8) * 0.1
    ctx.strokeStyle = parryActive ? '#FFF3D6' : rim
    ctx.shadowColor = rim
    ctx.shadowBlur = parryActive ? 18 : 5
    ctx.lineWidth = parryActive ? 4 : 2
    ctx.beginPath()
    ctx.arc(10, chestY + 4, parryActive ? 20 : 16, -1.3, 1.3)
    ctx.stroke()
    if (parryActive) {
      ctx.scale(facing, 1)
      ctx.font = 'bold 10px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#FFF3D6'
      ctx.fillText('弹反窗口', facing * 8, chestY - 23)
    }
    ctx.restore()
  }

  // 重击蓄力环：用闭合进度和满蓄白闪解释“按住 U”的收益。
  if (state === 'attack_heavy') {
    const charge = clamp01(opts.charge ?? 0)
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = 0.45 + charge * 0.45
    ctx.strokeStyle = charge >= 1 ? '#FFF3D6' : '#FF7A2F'
    ctx.shadowColor = '#FF7A2F'
    ctx.shadowBlur = 8 + charge * 18
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(0, -20, 24 + charge * 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge)
    ctx.stroke()
    if (charge >= 1) {
      ctx.scale(facing, 1)
      ctx.font = 'bold 10px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillStyle = '#FFF3D6'
      ctx.fillText('蓄力完成', 0, -58)
    }
    ctx.restore()
  }

  // 喝药瓶
  if (state === 'potion') {
    ctx.fillStyle = '#FF7A2F'
    ctx.fillRect(headX + 6, headY - 2, 4, 6)
  }

  ctx.restore()
}

/* ------------------------------------------------------------------ */
/* 敌人:占位剪影 + 冷色轮廓光(ENEMIES-AGENT 细化,签名勿改)            */
/* ------------------------------------------------------------------ */
const ENEMY_STYLE: Record<EnemyType, { w: number; h: number; rim: string; eye: string }> = {
  thrall: { w: 22, h: 38, rim: '#7C4DFF', eye: '#FF7A2F' }, // 烬奴:橘红裂纹
  lobber: { w: 20, h: 42, rim: '#7C4DFF', eye: '#FFB84D' }, // 掷火者
  assassin: { w: 20, h: 36, rim: '#7C4DFF', eye: '#7C4DFF' }, // 影刃刺客:紫瞳
  warden: { w: 30, h: 44, rim: '#2EC4B6', eye: '#2EC4B6' }, // 铁卫:铁青
  wraith: { w: 22, h: 34, rim: '#2EC4B6', eye: '#2EC4B6' }, // 怨烛妖:青鬼火
}

export function drawEnemy(
  ctx: CanvasRenderingContext2D,
  type: EnemyType,
  state: string,
  frame: number,
  x: number,
  y: number,
  facing: Facing,
): void {
  // 类型字符串可带 ':elite' 后缀(精英变体,enemies.md §1.6)
  const raw = String(type)
  const sep = raw.indexOf(':')
  const base = (sep >= 0 ? raw.slice(0, sep) : raw) as EnemyType
  const elite = sep >= 0
  const s = ENEMY_STYLE[base] ?? ENEMY_STYLE.thrall
  const scale = elite ? 1.15 : 1
  const rim = elite ? '#FF5A2F' : s.rim // 精英:轮廓光由冷紫转烬红
  const t = frame

  // 姿态/动画参数。frame 由 Game 传入 stateTime，使前摇/出手/收招与判定同步。
  const telegraphDuration =
    base === 'lobber' ? 0.7 : state === 'attack_slam' ? 0.7 : state === 'attack_bash' ? 0.5 : base === 'warden' ? 0.5 : 0.5
  const genericAttack = state === 'attack' || state === 'attack_bash' || state === 'attack_slam'
  const isTelegraph = (genericAttack && t < telegraphDuration) || state === 'crouch'
  const isAttackHit =
    (genericAttack && t >= telegraphDuration && t < telegraphDuration + 0.16) || state === 'dash'
  const isHurt = state === 'hurt' || state === 'stagger' || state === 'guardbroken'
  const isMove = state === 'chase' || state === 'patrol' || state === 'return'
  const glowPulse = isTelegraph ? 0.55 + Math.sin(t * 24) * 0.35 : 0

  ctx.save()
  ctx.translate(x, y)
  ctx.scale(facing * scale, scale)
  ctx.lineCap = 'round'

  const bob = state === 'idle' || state === 'patrol' ? Math.sin(t * 3) * 1.5 : 0
  const lean = isHurt ? -0.32 : state === 'chase' ? 0.16 : 0
  const W = s.w
  const H = s.h

  /* ---- 各类型剪影 ---- */
  if (base === 'wraith') {
    // 怨烛妖:漂浮烛台幽灵,头顶青色鬼火
    const downed = state === 'downed'
    const falling = state === 'fall'
    const fy = downed ? -10 : -H / 2 + Math.sin(t * Math.PI) * 4 - 6
    ctx.save()
    if (downed) ctx.rotate(1.2) // 落地倾倒(烛台哐当)
    else if (falling) ctx.rotate(Math.sin(t * 20) * 0.3)
    // 烛台罩(幽灵体)
    ctx.fillStyle = BODY
    ctx.strokeStyle = rim
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(-W / 2, 2 + (downed ? 0 : bob))
    ctx.quadraticCurveTo(0, fy - 16, W / 2, 2 + (downed ? 0 : bob))
    ctx.quadraticCurveTo(0, fy + 8, -W / 2, 2 + (downed ? 0 : bob))
    ctx.fill()
    ctx.stroke()
    // 烛台横臂
    ctx.strokeStyle = rim
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(-W / 2 - 3, fy + 2)
    ctx.lineTo(W / 2 + 3, fy + 2)
    ctx.stroke()
    // 头顶青鬼火(前摇时大亮)
    const flameR = isTelegraph ? 5 + glowPulse * 2 : 3 + Math.sin(t * 6) * 0.6
    ctx.save()
    ctx.shadowColor = s.eye
    ctx.shadowBlur = 10 + glowPulse * 14
    ctx.fillStyle = downed ? 'rgba(46,196,182,.25)' : s.eye // 落地鬼火将熄
    ctx.globalAlpha = downed ? 0.4 : 0.85 + Math.sin(t * 6) * 0.15
    ctx.beginPath()
    ctx.arc(0, fy - 14, flameR, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.restore()
  } else if (base === 'warden') {
    // 铁卫:锈蚀重甲 + 巨盾(熄灭太阳纹章)
    const broken = state === 'guardbroken'
    const bashing = state === 'attack_bash'
    const slamming = state === 'attack_slam'
    ctx.save()
    ctx.rotate(lean * (broken ? 1.6 : 1))
    // 腿
    ctx.strokeStyle = BODY
    ctx.lineWidth = 6
    const wstep = isMove ? Math.sin(t * 6) * 3 : 2
    ctx.beginPath()
    ctx.moveTo(-5, -H * 0.4 + bob)
    ctx.lineTo(-5 - wstep, 0)
    ctx.moveTo(5, -H * 0.4 + bob)
    ctx.lineTo(5 + wstep, 0)
    ctx.stroke()
    // 重甲躯干(宽梯形)
    ctx.fillStyle = BODY
    ctx.strokeStyle = rim
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(-W * 0.42, -H * 0.38 + bob)
    ctx.lineTo(-W * 0.34, -H + bob + 6)
    ctx.lineTo(W * 0.34, -H + bob + 6)
    ctx.lineTo(W * 0.42, -H * 0.38 + bob)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // 肩甲
    ctx.fillStyle = '#16222A'
    ctx.fillRect(-W * 0.45, -H + bob + 4, 7, 6)
    ctx.fillRect(W * 0.45 - 7, -H + bob + 4, 7, 6)
    // 盔头(仅一条铁青目缝)
    ctx.fillStyle = BODY
    ctx.strokeStyle = rim
    ctx.beginPath()
    ctx.arc(0, -H + bob - 2, 6.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = s.eye
    ctx.fillRect(0, -H + bob - 4, 6, 1.6)
    // 巨盾(正面):盾面熄日纹章;破防时歪斜
    ctx.save()
    if (broken) {
      ctx.translate(12, -H * 0.4)
      ctx.rotate(0.6 + Math.sin(t * 10) * 0.06)
      ctx.translate(-12, H * 0.4)
    }
    ctx.fillStyle = '#152228'
    ctx.strokeStyle = broken ? '#5A6B70' : rim
    ctx.lineWidth = 1.6
    const bashDrive = bashing ? Math.min(1, t / 0.5) * 12 : 0
    const shX = W * 0.3 + 2 + bashDrive
    ctx.beginPath()
    ctx.moveTo(shX, -H * 0.85 + bob)
    ctx.lineTo(shX + 14, -H * 0.78 + bob)
    ctx.lineTo(shX + 14, -H * 0.2 + bob)
    ctx.lineTo(shX + 7, -H * 0.08 + bob)
    ctx.lineTo(shX, -H * 0.2 + bob)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // 熄日纹章
    ctx.strokeStyle = 'rgba(46,196,182,.4)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(shX + 7, -H * 0.5 + bob, 4, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    // 下砸与盾击使用不同武器姿态，让玩家能从动作本身判断范围与时机。
    if (slamming) {
      const swing = t < 0.7 ? -1.9 + (t / 0.7) * 0.35 : 0.8
      ctx.strokeStyle = '#A5FFF4'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(-4, -H * 0.72)
      ctx.lineTo(-4 + Math.cos(swing) * 38, -H * 0.72 + Math.sin(swing) * 38)
      ctx.stroke()
    }
    // 攻击前摇:盾后压/锤高举,体表发亮
    if (isTelegraph) {
      ctx.save()
      ctx.globalAlpha = glowPulse * 0.5
      ctx.strokeStyle = rim
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(-W * 0.34, -H + bob + 6)
      ctx.lineTo(W * 0.34, -H + bob + 6)
      ctx.stroke()
      ctx.restore()
    }
    ctx.restore()
  } else if (base === 'assassin') {
    // 影刃刺客:紫黑剪影,两点紫瞳,短刃
    const crouch = state === 'crouch' ? 6 : 0 // 突进前压低(预警)
    const dash = state === 'dash'
    ctx.save()
    ctx.rotate(dash ? 0.5 : lean)
    if (dash) {
      // 突进残影
      ctx.globalAlpha = 0.25
      ctx.fillStyle = rim
      ctx.fillRect(-W - 14, -H + 8, W + 10, H * 0.5)
      ctx.globalAlpha = 1
    }
    // 腿
    ctx.strokeStyle = BODY
    ctx.lineWidth = 4
    const astep = isMove ? Math.sin(t * 12) * 5 : 3
    ctx.beginPath()
    ctx.moveTo(-3, -H * 0.4 + bob + crouch)
    ctx.lineTo(-3 - astep, 0)
    ctx.moveTo(3, -H * 0.4 + bob + crouch)
    ctx.lineTo(3 + astep, 0)
    ctx.stroke()
    // 瘦削躯干
    ctx.strokeStyle = BODY
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.moveTo(0, -H * 0.4 + bob + crouch)
    ctx.lineTo(Math.sin(lean) * 8, -H + bob + crouch + 4)
    ctx.stroke()
    ctx.strokeStyle = rim
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(2, -H * 0.4 + bob + crouch)
    ctx.lineTo(Math.sin(lean) * 8 + 2, -H + bob + crouch + 4)
    ctx.stroke()
    // 头 + 两点紫瞳(预警时亮起)
    const headY = -H + bob + crouch - 2
    ctx.fillStyle = BODY
    ctx.beginPath()
    ctx.arc(Math.sin(lean) * 9, headY, 5, 0, Math.PI * 2)
    ctx.fill()
    ctx.save()
    ctx.shadowColor = s.eye
    ctx.shadowBlur = state === 'crouch' ? 10 : 3
    ctx.fillStyle = s.eye
    ctx.globalAlpha = state === 'crouch' ? 1 : 0.8
    ctx.fillRect(Math.sin(lean) * 9 + 1, headY - 1.5, 1.8, 1.8)
    ctx.fillRect(Math.sin(lean) * 9 + 4.5, headY - 1.5, 1.8, 1.8)
    ctx.restore()
    // 短刃(突进/攻击时前指)
    const bladeAng = dash ? 0 : state === 'crouch' ? -2.4 : -0.6
    const hx = Math.sin(lean) * 9 + 4
    const hy = headY + 10
    ctx.save()
    ctx.shadowColor = rim
    ctx.shadowBlur = dash ? 8 : 2
    ctx.strokeStyle = '#C9B8FF'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(hx, hy)
    ctx.lineTo(hx + Math.cos(bladeAng) * 16, hy + Math.sin(bladeAng) * 16)
    ctx.stroke()
    ctx.restore()
    ctx.restore()
  } else if (base === 'lobber') {
    // 掷火者:佝偻斗篷人,怀抱火球
    ctx.save()
    ctx.rotate(lean - 0.12) // 常态佝偻
    // 斗篷(三角罩袍)
    ctx.fillStyle = BODY
    ctx.strokeStyle = rim
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(-W * 0.55, 0)
    ctx.quadraticCurveTo(-W * 0.4, -H + bob, 0, -H + bob - 4)
    ctx.quadraticCurveTo(W * 0.5, -H + bob, W * 0.5, 0)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // 兜帽阴影中的眼
    ctx.fillStyle = s.eye
    ctx.fillRect(2, -H + bob + 4, 2, 2)
    // 怀抱火球:常态小球,前摇高举且光晕增大
    const raise = isTelegraph ? -10 : 0
    const ballR = isTelegraph ? 5 + glowPulse * 2.5 : 3.5
    const bx = W * 0.4
    const by = -H * 0.55 + raise
    // 手臂
    ctx.strokeStyle = BODY
    ctx.lineWidth = 3.5
    ctx.beginPath()
    ctx.moveTo(0, -H * 0.5)
    ctx.lineTo(bx, by)
    ctx.stroke()
    ctx.save()
    ctx.shadowColor = '#FF9A4D'
    ctx.shadowBlur = isTelegraph ? 16 + glowPulse * 10 : 8
    ctx.fillStyle = '#FFB84D'
    ctx.beginPath()
    ctx.arc(bx, by, ballR, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#FFF3E0'
    ctx.beginPath()
    ctx.arc(bx, by, ballR * 0.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.restore()
  } else {
    // 烬奴:夜蚀村民,体内余烬裂缝透橘光;前摇单臂后抡
    ctx.save()
    ctx.rotate(lean + 0.1) // 微佝
    // 腿
    ctx.strokeStyle = BODY
    ctx.lineWidth = 4.5
    const tstep = isMove ? Math.sin(t * 9) * 4 : 3
    ctx.beginPath()
    ctx.moveTo(-3, -H * 0.4 + bob)
    ctx.lineTo(-3 - tstep, 0)
    ctx.moveTo(3, -H * 0.4 + bob)
    ctx.lineTo(3 + tstep, 0)
    ctx.stroke()
    // 躯干
    ctx.strokeStyle = BODY
    ctx.lineWidth = 8
    ctx.beginPath()
    ctx.moveTo(0, -H * 0.4 + bob)
    ctx.lineTo(Math.sin(lean) * 8, -H + bob + 6)
    ctx.stroke()
    // 冷紫轮廓光
    ctx.strokeStyle = rim
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.moveTo(2.5, -H * 0.4 + bob)
    ctx.lineTo(Math.sin(lean) * 8 + 2.5, -H + bob + 6)
    ctx.stroke()
    // 余烬裂缝(橘光,前摇大亮)
    ctx.save()
    ctx.shadowColor = '#FF7A2F'
    ctx.shadowBlur = isTelegraph ? 12 + glowPulse * 8 : 4
    ctx.strokeStyle = `rgba(255,122,47,${0.6 + glowPulse * 0.4})`
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(-1, -H * 0.55 + bob)
    ctx.lineTo(2, -H * 0.7 + bob)
    ctx.lineTo(-1, -H * 0.85 + bob)
    ctx.moveTo(1, -H * 0.62 + bob)
    ctx.lineTo(4, -H * 0.75 + bob)
    ctx.stroke()
    ctx.restore()
    // 头(歪斜)+ 橘目
    const hx2 = Math.sin(lean) * 9
    const hy2 = -H + bob
    ctx.fillStyle = BODY
    ctx.beginPath()
    ctx.arc(hx2, hy2, 5.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = rim
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.arc(hx2, hy2, 5.5, -1.1, 1.1)
    ctx.stroke()
    ctx.fillStyle = s.eye
    ctx.fillRect(hx2 + 1.5, hy2 - 1.5, 1.8, 1.8)
    // 手臂:前摇时后抡,判定帧前挥
    const armAng = isTelegraph ? -2.2 : isAttackHit ? 0.4 : -0.4
    ctx.strokeStyle = BODY
    ctx.lineWidth = 3.5
    ctx.beginPath()
    ctx.moveTo(hx2 - 2, hy2 + 8)
    ctx.lineTo(hx2 - 2 + Math.cos(armAng) * 14, hy2 + 8 + Math.sin(armAng) * 14)
    ctx.stroke()
    ctx.restore()
  }

  /* ---- 通用攻击可读性 ---- */
  if (isTelegraph) {
    const range = state === 'attack_bash' ? 60 : state === 'attack_slam' ? 70 : base === 'lobber' ? 86 : base === 'wraith' ? 80 : 68
    const p = genericAttack ? Math.min(1, t / telegraphDuration) : Math.min(1, t / 0.35)
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = 0.18 + p * 0.34
    ctx.strokeStyle = p > 0.72 ? '#FFF3D6' : '#FF6A3D'
    ctx.lineWidth = 1.5 + p * 1.5
    ctx.setLineDash([8, 5])
    ctx.beginPath()
    if (base === 'lobber') {
      // 只提示出手方向，不假装精确预测会随玩家位置变化的完整落点。
      ctx.moveTo(10, -30)
      ctx.quadraticCurveTo(42, -74, range, -64)
    } else if (state === 'attack_slam') {
      ctx.fillStyle = 'rgba(46,196,182,.28)'
      ctx.fillRect(0, -60, range, 60)
      ctx.moveTo(0, -60)
      ctx.quadraticCurveTo(range * 0.55, -82, range, -6)
    } else {
      ctx.fillStyle = base === 'warden' ? 'rgba(46,196,182,.32)' : 'rgba(232,70,43,.32)'
      ctx.fillRect(8, -8, range, 8)
      ctx.moveTo(8, -10)
      ctx.lineTo(range, -10)
    }
    ctx.stroke()
    ctx.setLineDash([])
    ctx.restore()
  }
  if (isAttackHit) {
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = Math.max(0, 1 - (t - telegraphDuration) / 0.18)
    ctx.strokeStyle = base === 'warden' ? '#A5FFF4' : '#FFD1B3'
    ctx.shadowColor = base === 'warden' ? '#2EC4B6' : '#FF5A2F'
    ctx.shadowBlur = 14
    ctx.lineWidth = base === 'warden' ? 10 : 7
    ctx.beginPath()
    if (base === 'lobber' || base === 'wraith') {
      ctx.arc(12, -48, 10 + Math.min(1, t - telegraphDuration) * 45, 0, Math.PI * 2)
    } else {
      ctx.arc(8, -24, state === 'attack_bash' ? 52 : state === 'attack_slam' ? 64 : 52, -1.1, 0.65)
    }
    ctx.stroke()
    ctx.restore()
  }

  /* ---- 通用标记 ---- */
  // 警觉「!」烬红闪光
  if (state === 'alert') {
    ctx.save()
    ctx.shadowColor = '#FF5A2F'
    ctx.shadowBlur = 8
    ctx.fillStyle = '#FF6A3D'
    ctx.globalAlpha = 0.7 + Math.sin(t * 20) * 0.3
    ctx.font = 'bold 14px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('!', 0, -H - 14)
    ctx.restore()
  }
  if (state === 'stagger') {
    ctx.save()
    ctx.scale(facing, 1)
    ctx.globalCompositeOperation = 'screen'
    ctx.fillStyle = '#FFF3D6'
    ctx.shadowColor = '#FFB84D'
    ctx.shadowBlur = 8
    for (let i = 0; i < 3; i++) {
      const a = t * 5 + (i * Math.PI * 2) / 3
      const sx = Math.cos(a) * 14
      const sy = -H - 13 + Math.sin(a) * 4
      ctx.beginPath()
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.font = 'bold 10px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('破绽', 0, -H - 24)
    ctx.restore()
  }
  // 精英焰冠(红色粒子冠)
  if (elite && state !== 'death') {
    ctx.save()
    ctx.fillStyle = '#FF5A2F'
    ctx.shadowColor = '#FF5A2F'
    ctx.shadowBlur = 6
    for (let i = -1; i <= 1; i++) {
      const fy = -H - 8 - Math.abs(Math.sin(t * 5 + i * 2)) * 4
      ctx.globalAlpha = 0.6 + Math.sin(t * 7 + i) * 0.3
      ctx.beginPath()
      ctx.arc(i * 5, fy, 1.6, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
  ctx.restore()
}

/* ------------------------------------------------------------------ */
/* Boss:占位剪影(ENEMIES-AGENT 细化,签名勿改)                         */
/* ------------------------------------------------------------------ */
const BOSS_STYLE: Record<BossId, { w: number; h: number; rim: string }> = {
  gromm: { w: 90, h: 130, rim: '#FF7A2F' }, // 腐殖巨像:躯干裂缝透橘光
  vess: { w: 40, h: 64, rim: '#2EC4B6' }, // 机关剑姬:黄铜白骨 + 胸紫心
  erebos: { w: 48, h: 84, rim: '#7C4DFF' }, // 夜之王:黑紫王袍
}

const BOSS_SKILL_LABELS: Record<BossId, Record<string, string>> = {
  gromm: {
    slam_tel: '砸地冲击 · 远离中心',
    sweep_tel: '巨臂横扫 · 弹反或冲刺',
    charge_tel: '直线冲撞 · 穿身闪避',
    summon: '余烬召唤 · 优先清场',
  },
  vess: {
    waltz_tel: '刃舞华尔兹 · 可连续弹反',
    blink_tel: '瞬身斩 · 注意身后',
    blink_mark: '瞬身落点 · 立即闪避',
    gear_tel: '齿轮齐射 · 寻找弹道空隙',
    od_tel: '超频圆舞 · 准备连续闪避',
    block: '剑刃格挡 · 停止攻击',
  },
  erebos: {
    slash_tel: '黑炎横斩 · 冲刺穿过',
    spikes_tel: '永夜地刺 · 保持移动',
    wave_tel: '暗噬波 · 跳跃躲避',
    rain_tel: '暗雨 · 观察地面落点',
    drain: '烬力汲取并自愈 · 拉开距离',
    finale: '终焉咏唱 · 连击五次打断',
  },
}

export function drawBoss(
  ctx: CanvasRenderingContext2D,
  boss: BossId,
  state: string,
  frame: number,
  x: number,
  y: number,
  facing: Facing,
): void {
  const s = BOSS_STYLE[boss]
  const t = frame
  // 状态分组:前摇 telegraph / 判定 hit / 硬直
  const isTel = state.endsWith('_tel')
  const isDown = state === 'poisebreak' || state === 'stagger' || state === 'stagger_long' || state === 'charge_stun' || state === 'slam_window'
  const pulse = isTel ? 0.5 + Math.sin(t * 22) * 0.4 : 0

  ctx.save()
  ctx.translate(x, y)
  ctx.scale(facing, 1)
  ctx.lineCap = 'round'
  const bob = state === 'idle' || state === 'walk' ? Math.sin(t * 2) * 2 : 0

  if (boss === 'gromm') {
    /* ===== 腐殖巨像 · 葛罗姆:3倍人高泥石躯干,裂缝透橘光 ===== */
    const W = s.w
    const H = s.h
    const slamWindow = state === 'slam_window'
    const kneel = isDown ? 14 : 0
    const chargeLean = state === 'charge' ? 0.5 : state === 'charge_tel' ? 0.3 : 0
    ctx.save()
    ctx.rotate(chargeLean * 0.4)
    // 腿(泥石柱)
    ctx.fillStyle = BODY
    ctx.strokeStyle = s.rim
    ctx.lineWidth = 2
    ctx.fillRect(-W * 0.34, -H * 0.3, W * 0.26, H * 0.3)
    ctx.fillRect(W * 0.08, -H * 0.3, W * 0.26, H * 0.3)
    // 躯干(宽大梯形,泥石质感)
    ctx.beginPath()
    ctx.moveTo(-W * 0.5, -H * 0.28)
    ctx.lineTo(-W * 0.38, -H + bob + kneel)
    ctx.lineTo(W * 0.38, -H + bob + kneel)
    ctx.lineTo(W * 0.5, -H * 0.28)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // 躯干裂缝橘光(前摇/窗口时大亮)
    const crackGlow = slamWindow || state === 'charge_tel' ? 1 : 0.55 + pulse * 0.45
    ctx.save()
    ctx.shadowColor = '#FF7A2F'
    ctx.shadowBlur = 8 + crackGlow * 12
    ctx.strokeStyle = `rgba(255,140,60,${0.5 + crackGlow * 0.5})`
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(-W * 0.1, -H * 0.9 + bob + kneel)
    ctx.lineTo(W * 0.04, -H * 0.7)
    ctx.lineTo(-W * 0.06, -H * 0.5)
    ctx.lineTo(W * 0.08, -H * 0.34)
    ctx.moveTo(W * 0.18, -H * 0.85 + bob + kneel)
    ctx.lineTo(W * 0.12, -H * 0.6)
    ctx.moveTo(-W * 0.22, -H * 0.7 + bob + kneel)
    ctx.lineTo(-W * 0.16, -H * 0.45)
    ctx.stroke()
    ctx.restore()
    // 头(低垂于胸前,窗口时更低)
    const headY = -H + bob + kneel + (slamWindow ? 16 : 4)
    ctx.fillStyle = BODY
    ctx.strokeStyle = s.rim
    ctx.beginPath()
    ctx.arc(0, headY, 11, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    // 头部核心(弱点):窗口期发亮
    ctx.save()
    ctx.shadowColor = '#FFB84D'
    ctx.shadowBlur = slamWindow ? 22 + Math.sin(t * 10) * 6 : 8
    ctx.fillStyle = slamWindow ? '#FFE9C4' : '#FF9A4D'
    ctx.globalAlpha = slamWindow ? 1 : 0.6 + Math.sin(t * 5) * 0.2
    ctx.beginPath()
    ctx.arc(3, headY + 2, slamWindow ? 6 : 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    // 双臂:砸地前摇高举 / 判定插地 / 横扫后摆
    const armRaise = state === 'slam_tel' ? -2.6 : state === 'slam_hit' || slamWindow ? 1.4 : state === 'sweep_tel' ? -1.8 : state === 'sweep_hit' ? 0.6 : -0.3
    ctx.strokeStyle = BODY
    ctx.lineWidth = 12
    ctx.beginPath()
    ctx.moveTo(-W * 0.34, -H * 0.78 + bob + kneel)
    ctx.lineTo(-W * 0.34 + Math.cos(armRaise + 2.6) * 46, -H * 0.78 + bob + kneel + Math.sin(armRaise + 2.6) * 46)
    ctx.moveTo(W * 0.34, -H * 0.78 + bob + kneel)
    ctx.lineTo(W * 0.34 + Math.cos(armRaise) * 52, -H * 0.78 + bob + kneel + Math.sin(armRaise) * 52)
    ctx.stroke()
    ctx.strokeStyle = s.rim
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(W * 0.34 + 2, -H * 0.78 + bob + kneel)
    ctx.lineTo(W * 0.34 + Math.cos(armRaise) * 52 + 2, -H * 0.78 + bob + kneel + Math.sin(armRaise) * 52)
    ctx.stroke()
    ctx.restore()
    // 砸地前摇:地面烬红冲击范围圈(拳点 + 左右冲击波)
    if (state === 'slam_tel') {
      ctx.save()
      ctx.globalAlpha = 0.25 + pulse * 0.35
      ctx.strokeStyle = '#FF5A2F'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.ellipse(0, -2, 220, 10, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = 'rgba(255,90,47,.18)'
      ctx.fillRect(-220, -70, 440, 70)
      ctx.restore()
    }
    if (state === 'charge_tel') {
      // 刨地预警:核心发亮 + 前方烬红轨迹线
      ctx.save()
      ctx.globalAlpha = 0.3 + pulse * 0.4
      ctx.strokeStyle = '#FF5A2F'
      ctx.lineWidth = 2
      ctx.setLineDash([10, 8])
      ctx.beginPath()
      ctx.moveTo(0, -6)
      ctx.lineTo(500, -6)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()
    }
    // 召唤吼叫:头仰 + 声浪圈
    if (state === 'summon') {
      ctx.save()
      ctx.globalAlpha = 0.4 * (1 - Math.min(1, t % 1))
      ctx.strokeStyle = s.rim
      ctx.lineWidth = 2
      const rr = 20 + ((t * 60) % 40)
      ctx.beginPath()
      ctx.arc(0, -H - 10, rr, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }
  } else if (boss === 'vess') {
    /* ===== 机关剑姬 · 薇丝:黄铜白骨人偶,胸口玻璃罩紫心 ===== */
    const H = s.h
    // 瞬身斩前摇:化作齿轮雾(淡出)
    if (state === 'blink_tel') {
      ctx.globalAlpha = Math.max(0.1, 0.8 - Math.sin(t * 30) * 0.3 - 0.3)
    }
    if (state === 'blink_mark') ctx.globalAlpha = 0.18 + Math.sin(t * 35) * 0.12
    const spin = state === 'od_run'
    ctx.save()
    if (spin) ctx.rotate(t * 20) // 超频圆舞:高速旋转
    const blockPose = state === 'block'
    const crouchV = state === 'gear_tel' || state === 'od_tel' ? 3 : 0
    // 腿(芭蕾直立)
    ctx.strokeStyle = BODY
    ctx.lineWidth = 4
    const vstep = state === 'walk' ? Math.sin(t * 8) * 4 : 2
    ctx.beginPath()
    ctx.moveTo(-3, -H * 0.38 + crouchV)
    ctx.lineTo(-3 - vstep, 0)
    ctx.moveTo(3, -H * 0.38 + crouchV)
    ctx.lineTo(3 + vstep, 0)
    ctx.stroke()
    // 躯干(细腰人偶)
    ctx.strokeStyle = BODY
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(0, -H * 0.38 + crouchV)
    ctx.lineTo(0, -H + bob + crouchV + 6)
    ctx.stroke()
    ctx.strokeStyle = s.rim
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.moveTo(2.2, -H * 0.38 + crouchV)
    ctx.lineTo(2.2, -H + bob + crouchV + 6)
    ctx.stroke()
    // 黄铜关节
    ctx.fillStyle = '#8A6D3B'
    ctx.beginPath()
    ctx.arc(0, -H * 0.38 + crouchV, 2.5, 0, Math.PI * 2)
    ctx.arc(0, -H * 0.7 + bob + crouchV, 2.5, 0, Math.PI * 2)
    ctx.fill()
    // 胸口玻璃罩紫心
    ctx.save()
    ctx.shadowColor = '#B388FF'
    ctx.shadowBlur = 10 + pulse * 10
    ctx.fillStyle = '#B388FF'
    ctx.globalAlpha = 0.75 + Math.sin(t * 5) * 0.25
    ctx.beginPath()
    ctx.arc(0, -H * 0.62 + bob + crouchV, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(200,220,230,.5)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(0, -H * 0.62 + bob + crouchV, 6, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    // 头(人偶面甲 + 独目紫光)
    ctx.fillStyle = BODY
    ctx.strokeStyle = s.rim
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.arc(0, -H + bob + crouchV - 2, 5.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#B388FF'
    ctx.fillRect(1, -H + bob + crouchV - 3.5, 3.5, 1.8)
    // 双臂:格挡架剑 / 齐射展开
    ctx.strokeStyle = BODY
    ctx.lineWidth = 3.5
    if (state === 'gear_tel' || state === 'od_tel') {
      ctx.beginPath()
      ctx.moveTo(0, -H * 0.7 + bob)
      ctx.lineTo(-14, -H * 0.78 + bob - 4)
      ctx.moveTo(0, -H * 0.7 + bob)
      ctx.lineTo(14, -H * 0.78 + bob - 4)
      ctx.stroke()
    } else {
      ctx.beginPath()
      ctx.moveTo(0, -H * 0.7 + bob)
      ctx.lineTo(-8, -H * 0.5 + bob + 2)
      ctx.stroke()
    }
    // 刺剑(前摇剑尖紫光)
    const swordAng =
      state === 'waltz_tel' ? -0.5 : state === 'waltz_hit' ? 0.05 : blockPose ? -1.5 : state === 'counter_hit' ? 0.3 : state === 'blink_hit' ? 0.1 : -0.9
    const hx = 4
    const hy = -H * 0.66 + bob + crouchV
    ctx.beginPath()
    ctx.moveTo(0, -H * 0.7 + bob + crouchV)
    ctx.lineTo(hx, hy)
    ctx.stroke()
    ctx.save()
    ctx.shadowColor = '#B388FF'
    ctx.shadowBlur = isTel ? 12 + pulse * 8 : 4
    ctx.strokeStyle = '#D8CCFF'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(hx, hy)
    ctx.lineTo(hx + Math.cos(swordAng) * 34, hy + Math.sin(swordAng) * 34)
    ctx.stroke()
    if (isTel) {
      ctx.fillStyle = '#E6DBFF'
      ctx.beginPath()
      ctx.arc(hx + Math.cos(swordAng) * 34, hy + Math.sin(swordAng) * 34, 2 + pulse * 1.5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
    ctx.restore()
    ctx.globalAlpha = 1
    if (state === 'blink_mark') {
      ctx.save()
      ctx.globalAlpha = 0.5 + Math.sin(t * 30) * 0.25
      ctx.strokeStyle = '#E6DBFF'
      ctx.shadowColor = '#B388FF'
      ctx.shadowBlur = 18
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(0, -3, 32, 8, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, -70)
      ctx.lineTo(0, -8)
      ctx.stroke()
      ctx.restore()
    }
    // 超频圆舞预告线 / 蒸汽
    if (state === 'od_tel') {
      ctx.save()
      ctx.globalAlpha = 0.3 + pulse * 0.4
      ctx.strokeStyle = '#B388FF'
      ctx.setLineDash([8, 8])
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(-500, -H * 0.5)
      ctx.lineTo(500, -H * 0.5)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()
    }
    if (state === 'steam') {
      ctx.save()
      ctx.globalAlpha = 0.4
      ctx.fillStyle = '#9FD8D2'
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + t * 6
        ctx.beginPath()
        ctx.arc(Math.cos(a) * 24, -20 - ((t * 60 + i * 14) % 40), 5, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
  } else {
    /* ===== 夜之王 · 厄瑞珀斯:黑紫王袍,荆棘黑冠,黑炎大剑 ===== */
    const W = s.w
    const H = s.h
    const finale = state === 'finale' || state === 'finale_boom'
    const drain = state === 'drain'
    // 王袍(活物般下摆波动)
    ctx.fillStyle = '#08040F'
    ctx.strokeStyle = s.rim
    ctx.lineWidth = 1.8
    const wave1 = Math.sin(t * 3) * 4
    const wave2 = Math.sin(t * 3 + 2) * 4
    ctx.beginPath()
    ctx.moveTo(-W * 0.5 + wave1, 0)
    ctx.lineTo(-W * 0.32, -H + bob)
    ctx.lineTo(W * 0.32, -H + bob)
    ctx.lineTo(W * 0.5 + wave2, 0)
    ctx.quadraticCurveTo(W * 0.2, -6 + wave1, 0, -2)
    ctx.quadraticCurveTo(-W * 0.2, -6 + wave2, -W * 0.5 + wave1, 0)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // 头 + 荆棘黑冠
    const headY = -H + bob - 8
    ctx.fillStyle = '#08040F'
    ctx.beginPath()
    ctx.arc(0, headY, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath()
      ctx.moveTo(i * 4, headY - 6)
      ctx.lineTo(i * 6, headY - 16 + Math.abs(i) * 3)
      ctx.stroke()
    }
    // 双眼两点紫光(P2/咏唱时大亮)
    ctx.save()
    ctx.shadowColor = '#B388FF'
    ctx.shadowBlur = finale ? 18 : 8 + pulse * 8
    ctx.fillStyle = '#C9B8FF'
    ctx.beginPath()
    ctx.arc(2, headY - 1, 1.6, 0, Math.PI * 2)
    ctx.arc(5.5, headY - 1, 1.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    // 黑炎大剑
    const swordAng =
      state === 'slash_tel' ? -1.9 : state === 'slash_hit' ? 0.35 : state === 'wave_tel' ? 1.5 : state === 'spikes_tel' ? -2.4 : finale ? -2.9 : -0.5
    const hx = 8
    const hy = -H * 0.6 + bob
    ctx.strokeStyle = '#08040F'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(0, -H * 0.72 + bob)
    ctx.lineTo(hx, hy)
    ctx.stroke()
    ctx.save()
    ctx.shadowColor = '#4C1D95'
    ctx.shadowBlur = 14 + pulse * 10
    ctx.strokeStyle = '#1E0A3C'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(hx, hy)
    ctx.lineTo(hx + Math.cos(swordAng) * 44, hy + Math.sin(swordAng) * 44)
    ctx.stroke()
    ctx.strokeStyle = '#7C4DFF'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(hx, hy)
    ctx.lineTo(hx + Math.cos(swordAng) * 44, hy + Math.sin(swordAng) * 44)
    ctx.stroke()
    ctx.restore()
    // 黑炎横斩前摇:黑焰轨迹预警
    if (state === 'slash_tel') {
      ctx.save()
      ctx.globalAlpha = 0.22 + pulse * 0.36
      ctx.fillStyle = 'rgba(76,29,149,.16)'
      ctx.strokeStyle = '#7C4DFF'
      ctx.shadowColor = '#4C1D95'
      ctx.shadowBlur = 16
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.moveTo(10, -H * 0.5)
      ctx.arc(10, -H * 0.5, 190, -0.42, 0.42)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      const chargePoint = Math.min(1, t / 0.55)
      ctx.fillStyle = chargePoint > 0.75 ? '#F0E8FF' : '#9B6DFF'
      ctx.beginPath()
      ctx.arc(10 + 190 * Math.cos(0.42), -H * 0.5 + 190 * Math.sin(0.42), 3 + chargePoint * 3, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    if (state === 'slash_hit') {
      const slashP = Math.max(0, Math.min(1, t / 0.2))
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      ctx.globalAlpha = (1 - slashP) * 0.9
      ctx.strokeStyle = '#BFA8FF'
      ctx.shadowColor = '#4C1D95'
      ctx.shadowBlur = 26
      ctx.lineWidth = 24 - slashP * 15
      ctx.beginPath()
      ctx.arc(12, -H * 0.5, 90 + slashP * 105, -0.48, 0.48)
      ctx.stroke()
      ctx.strokeStyle = '#F0E8FF'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(12, -H * 0.5, 104 + slashP * 98, -0.45, 0.45)
      ctx.stroke()
      for (let i = 0; i < 7; i++) {
        const a = -0.38 + i * 0.125
        const r = 92 + slashP * 112 + Math.sin(i * 3.1) * 8
        ctx.fillStyle = i % 2 ? '#7C4DFF' : '#2A0A55'
        ctx.beginPath()
        ctx.arc(12 + Math.cos(a) * r, -H * 0.5 + Math.sin(a) * r, 2.5 + (i % 3), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
    // 永夜地刺的真实落点由 Erebos.drawWorldEffects 绘制；Boss 身上只保留施法脉冲。
    if (state === 'spikes_tel' || state === 'spikes') {
      ctx.save()
      ctx.globalAlpha = 0.35 + pulse * 0.35
      ctx.strokeStyle = '#B388FF'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, -H * 0.58, 22 + Math.sin(t * 18) * 4, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }
    // 汲取的连线由 Erebos.drawWorldEffects 按玩家真实位置绘制。
    if (drain) {
      ctx.save()
      ctx.globalAlpha = 0.5 + Math.sin(t * 16) * 0.2
      ctx.fillStyle = '#7C4DFF'
      ctx.beginPath()
      ctx.arc(0, -H * 0.58, 8 + Math.sin(t * 14) * 2, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    // 终焉咏唱:黑暗向中心汇聚
    if (finale) {
      ctx.save()
      ctx.shadowColor = '#4C1D95'
      ctx.shadowBlur = 24
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + t * 2
        const r = 60 - ((t * 40) % 50)
        ctx.fillStyle = 'rgba(76,29,149,.7)'
        ctx.beginPath()
        ctx.arc(Math.cos(a) * r, -H * 0.6 + Math.sin(a) * r * 0.5, 3, 0, Math.PI * 2)
        ctx.fill()
      }
      const orbR = state === 'finale_boom' ? 60 : 8 + Math.sin(t * 10) * 3
      ctx.fillStyle = state === 'finale_boom' ? 'rgba(30,10,60,.85)' : '#2A0A55'
      ctx.beginPath()
      ctx.arc(0, -H * 0.6, orbR, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }

  /* ---- 通用:破韧/硬直星璇 + 登场名牌底光 ---- */
  if (isDown) {
    ctx.save()
    ctx.fillStyle = '#FFE9C4'
    ctx.shadowColor = '#FFB84D'
    ctx.shadowBlur = 6
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + (i * Math.PI * 2) / 3
      ctx.globalAlpha = 0.7
      ctx.beginPath()
      ctx.arc(Math.cos(a) * 14, -s.h - 16 + Math.sin(a) * 4, 1.8, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
  if (state === 'intro' || state === 'phaseshift') {
    // 登场/转阶段:脚下光柱扫过
    ctx.save()
    ctx.globalAlpha = 0.25 + Math.sin(t * 12) * 0.15
    ctx.fillStyle = s.rim
    ctx.fillRect(-s.w * 0.7, -4, s.w * 1.4, 4)
    ctx.restore()
  }

  const skillLabel = BOSS_SKILL_LABELS[boss][state]
  if (skillLabel) {
    // 抵消 facing 翻转，保证提示文字始终正向。
    ctx.save()
    ctx.scale(facing, 1)
    ctx.font = '600 12px sans-serif'
    ctx.textAlign = 'center'
    const width = Math.max(150, ctx.measureText(skillLabel).width + 24)
    const labelY = -s.h - 34
    ctx.globalAlpha = 0.9
    ctx.fillStyle = 'rgba(11,7,20,.88)'
    ctx.fillRect(-width / 2, labelY - 15, width, 23)
    ctx.strokeStyle = t < 0.18 ? '#FFF3D6' : s.rim
    ctx.lineWidth = 1.4
    ctx.strokeRect(-width / 2, labelY - 15, width, 23)
    ctx.fillStyle = '#F5F2EA'
    ctx.shadowColor = s.rim
    ctx.shadowBlur = 7
    ctx.fillText(`◆ ${skillLabel}`, 0, labelY + 1)
    ctx.restore()
  }
  ctx.restore()
}
