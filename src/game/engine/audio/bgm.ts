/**
 * BGM 程序化循环模式(见 audio.md §2):
 *  lookahead 调度器(40ms 轮询,250ms 调度窗口)+ 每模式独立增益 → 1.5s 交叉淡化。
 *  动态分层:探索模式鼓层走 combat 层(进入战斗 500ms 淡入,脱战 3s 淡出),
 *  Boss 模式 P2 加层(bossPhase>=2 时淡入密集鼓点 + 高音刺耳持续音)。
 */
import { engine, tone, noiseBurst, mf } from './engine'

type StopFn = () => void
type LayerMap = Map<string, GainNode>
/** 模式启动器:在 layers 上搭建常驻节点与调度器,返回销毁函数 */
type ModeStarter = (ctx: AudioContext, layers: LayerMap) => StopFn

/** lookahead 步进调度器:fn(t) 返回下一次调度时间 */
class Scheduler {
  private ctx: AudioContext
  private fn: (t: number) => number
  private next: number
  private timer: ReturnType<typeof setInterval>
  constructor(ctx: AudioContext, fn: (t: number) => number, firstDelay = 0.06) {
    this.ctx = ctx
    this.fn = fn
    this.next = ctx.currentTime + firstDelay
    this.timer = setInterval(() => this.tick(), 40)
  }
  private tick(): void {
    const horizon = this.ctx.currentTime + 0.25
    let guard = 0
    while (this.next < horizon && guard++ < 128) {
      const nxt = this.fn(this.next)
      if (!(nxt > this.next)) {
        this.next = horizon
        break
      }
      this.next = nxt
    }
  }
  stop = (): void => {
    clearInterval(this.timer)
  }
}

function everyBeat(ctx: AudioContext, bpm: number, cb: (t: number, beat: number) => void): Scheduler {
  let i = 0
  const spb = 60 / bpm
  return new Scheduler(ctx, (t) => {
    cb(t, i++)
    return t + spb
  })
}

function every16(ctx: AudioContext, bpm: number, cb: (t: number, step: number) => void): Scheduler {
  let i = 0
  const s16 = 60 / bpm / 4
  return new Scheduler(ctx, (t) => {
    cb(t, i++)
    return t + s16
  })
}

// ---------- 常驻声部积木 ----------

/** 低音 drone:saw → 低通,缓慢淡入 */
function drone(ctx: AudioContext, dest: AudioNode, freq: number, lpf: number, vol: number): StopFn {
  const osc = ctx.createOscillator()
  osc.type = 'sawtooth'
  osc.frequency.value = freq
  const sub = ctx.createOscillator()
  sub.type = 'sine'
  sub.frequency.value = freq
  const f = ctx.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = lpf
  const g = ctx.createGain()
  const t = ctx.currentTime
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(vol, t + 2.5)
  const gs = ctx.createGain()
  gs.gain.value = 0.6
  osc.connect(f)
  f.connect(g)
  sub.connect(gs)
  gs.connect(g)
  g.connect(dest)
  osc.start()
  sub.start()
  return () => {
    try {
      osc.stop()
      sub.stop()
    } catch {
      /* stopped */
    }
    g.disconnect()
  }
}

/** 远处风声:粉噪声 → 带通,频率/增益双 LFO 缓慢起伏 */
function wind(ctx: AudioContext, dest: AudioNode, vol = 0.05): StopFn {
  const src = ctx.createBufferSource()
  src.buffer = engine.pinkNoise()
  src.loop = true
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 500
  bp.Q.value = 0.7
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 0.07
  const lg = ctx.createGain()
  lg.gain.value = 240
  lfo.connect(lg)
  lg.connect(bp.frequency)
  const lfo2 = ctx.createOscillator()
  lfo2.frequency.value = 0.11
  const lg2 = ctx.createGain()
  lg2.gain.value = vol * 0.5
  const g = ctx.createGain()
  const t = ctx.currentTime
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(vol, t + 3)
  lfo2.connect(lg2)
  lg2.connect(g.gain)
  src.connect(bp)
  bp.connect(g)
  g.connect(dest)
  src.start()
  lfo.start()
  lfo2.start()
  return () => {
    try {
      src.stop()
      lfo.stop()
      lfo2.stop()
    } catch {
      /* stopped */
    }
    g.disconnect()
  }
}

/** 稀疏"钢琴":sine 双振荡器微 detune + 泛音,快速指数衰减 */
function piano(ctx: AudioContext, dest: AudioNode, t: number, midi: number, vol: number, dur = 1.8): void {
  const f = mf(midi)
  tone(ctx, { freq: f, t, dur, vol, attack: 0.004, dest })
  tone(ctx, { freq: f * 1.003, t, dur: dur * 0.85, vol: vol * 0.5, attack: 0.004, dest })
  tone(ctx, { freq: f * 2, t, dur: dur * 0.4, vol: vol * 0.22, attack: 0.003, dest })
}

/** 埙味 lead:sine + 6Hz 颤音,慢起音长音 */
function xun(ctx: AudioContext, dest: AudioNode, t: number, midi: number, dur: number, vol: number): void {
  const f = mf(midi)
  const osc = ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.value = f
  const vib = ctx.createOscillator()
  vib.frequency.value = 6
  const vg = ctx.createGain()
  vg.gain.setValueAtTime(0.0001, t)
  vg.gain.linearRampToValueAtTime(f * 0.012, t + dur * 0.4) // 颤音渐强
  vib.connect(vg)
  vg.connect(osc.frequency)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(vol, t + 0.18)
  g.gain.setValueAtTime(vol, t + dur * 0.6)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  osc.connect(g)
  g.connect(dest)
  osc.start(t)
  vib.start(t)
  osc.stop(t + dur + 0.05)
  vib.stop(t + dur + 0.05)
}

/** 管风琴和弦垫:每音 2×detuned saw → 低通,慢起音 */
function organChord(ctx: AudioContext, dest: AudioNode, t: number, midis: number[], dur: number, vol: number): void {
  for (const m of midis) {
    for (const det of [-5, 5]) {
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.value = mf(m)
      osc.detune.value = det
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = 700
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(vol, t + 2.5)
      g.gain.setValueAtTime(vol, t + dur - 2)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      osc.connect(f)
      f.connect(g)
      g.connect(dest)
      osc.start(t)
      osc.stop(t + dur + 0.05)
    }
  }
}

/** BGM 内嵌钟鸣(110Hz + 非谐泛音,衰减 4s) */
function bellNote(ctx: AudioContext, dest: AudioNode, t: number, base: number, vol: number, dur = 4): void {
  tone(ctx, { freq: base, t, dur, vol, attack: 0.004, dest })
  tone(ctx, { freq: base * 2.76, t, dur: dur * 0.6, vol: vol * 0.4, attack: 0.003, dest })
  tone(ctx, { freq: base * 4.07, t, dur: dur * 0.3, vol: vol * 0.2, attack: 0.003, dest })
}

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)]

// ---------- 2.1 标题屏「长夜」 D 小调 / 60 ----------
function startTitle(ctx: AudioContext, layers: LayerMap): StopFn {
  const base = layers.get('base')!
  const stops: StopFn[] = [
    drone(ctx, base, 55, 200, 0.13),
    wind(ctx, base, 0.045),
  ]
  const scale = [62, 65, 67, 69, 72, 74, 76] // D 小调
  stops.push(
    new Scheduler(ctx, (t) => {
      piano(ctx, base, t, pick(scale), 0.15, 2)
      return t + 3 + Math.random() * 2
    }).stop,
  )
  return () => stops.forEach((s) => s())
}

// ---------- 2.2 过场「长夜·叙事版」 ----------
function startIntro(ctx: AudioContext, layers: LayerMap): StopFn {
  const base = layers.get('base')!
  const stops: StopFn[] = [drone(ctx, base, 55, 200, 0.12)]
  const scale = [62, 65, 69, 72]
  stops.push(
    new Scheduler(ctx, (t) => {
      piano(ctx, base, t, pick(scale), 0.12, 2.4)
      return t + 5 + Math.random() * 3
    }).stop,
  )
  return () => stops.forEach((s) => s())
}

// ---------- 2.3 L1 灰烬荒原「灰烬行」 D 小调 / 72 ----------
function startL1(ctx: AudioContext, layers: LayerMap): StopFn {
  const base = layers.get('base')!
  const combat = layers.get('combat')!
  const stops: StopFn[] = [
    drone(ctx, base, 55, 200, 0.12),
    wind(ctx, base, 0.04),
  ]
  // 五声音阶埙 lead,缓慢旋律游移
  const penta = [62, 65, 67, 69, 72, 74]
  let deg = 2
  stops.push(
    everyBeat(ctx, 72, (t, beat) => {
      if (beat % 4 === 0 && Math.random() < 0.75) {
        deg = Math.max(0, Math.min(penta.length - 1, deg + Math.floor(Math.random() * 5) - 2))
        xun(ctx, base, t, penta[deg], 2.4, 0.14)
      }
    }).stop,
  )
  // 鼓层(战斗自适应):低鼓每 2 拍 + 轻拍
  stops.push(
    everyBeat(ctx, 72, (t, beat) => {
      if (beat % 2 === 0) {
        noiseBurst(ctx, { t, dur: 0.12, vol: 0.5, filterType: 'lowpass', filterFreq: 120, dest: combat })
        tone(ctx, { freq: 70, freqEnd: 45, t, dur: 0.12, vol: 0.35, dest: combat })
      } else {
        noiseBurst(ctx, { t, dur: 0.03, vol: 0.07, filterType: 'highpass', filterFreq: 6000, dest: combat })
      }
    }).stop,
  )
  return () => stops.forEach((s) => s())
}

// ---------- 2.4 L2 锈蚀铁城「齿轮雨」 F 小调 / 96 ----------
function startL2(ctx: AudioContext, layers: LayerMap): StopFn {
  const base = layers.get('base')!
  const combat = layers.get('combat')!
  const stops: StopFn[] = []
  // 雨打铁皮底噪
  const rain = ctx.createBufferSource()
  rain.buffer = engine.whiteNoise()
  rain.loop = true
  const rainF = ctx.createBiquadFilter()
  rainF.type = 'highpass'
  rainF.frequency.value = 2600
  const rainG = ctx.createGain()
  rainG.gain.setValueAtTime(0.0001, ctx.currentTime)
  rainG.gain.linearRampToValueAtTime(0.022, ctx.currentTime + 3)
  rain.connect(rainF)
  rainF.connect(rainG)
  rainG.connect(base)
  rain.start()
  stops.push(() => {
    try {
      rain.stop()
    } catch {
      /* stopped */
    }
    rainG.disconnect()
  })
  // 节拍器式金属 tick 每拍
  stops.push(
    everyBeat(ctx, 96, (t, beat) => {
      noiseBurst(ctx, { t, dur: 0.004, vol: beat % 4 === 0 ? 0.16 : 0.11, filterType: 'highpass', filterFreq: 5000, dest: base })
    }).stop,
  )
  // 切分贝斯(square 低通),16 步 pattern
  const bassSteps: Array<number | null> = [41, null, null, 41, null, null, 36, null, 41, null, null, 39, null, null, 36, null]
  stops.push(
    every16(ctx, 96, (t, step) => {
      const m = bassSteps[step % 16]
      if (m !== null) {
        tone(ctx, { type: 'square', freq: mf(m), t, dur: 0.11, vol: 0.2, attack: 0.004, filterType: 'lowpass', filterFreq: 400, dest: base })
      }
    }).stop,
  )
  // 冷钢片琴:triangle 高音 + 长释放,稀疏
  const celesta = [77, 80, 82, 84]
  stops.push(
    everyBeat(ctx, 96, (t, beat) => {
      if (beat % 8 === 0 && Math.random() < 0.6) {
        tone(ctx, { type: 'triangle', freq: mf(pick(celesta)), t, dur: 1.6, vol: 0.09, attack: 0.004, dest: base })
      }
    }).stop,
  )
  // 战斗层:反拍军鼓感噪声
  stops.push(
    everyBeat(ctx, 96, (t, beat) => {
      if (beat % 2 === 1) {
        noiseBurst(ctx, { t, dur: 0.09, vol: 0.14, filterType: 'bandpass', filterFreq: 1800, dest: combat })
      }
      noiseBurst(ctx, { t: t + 0.156, dur: 0.03, vol: 0.08, filterType: 'highpass', filterFreq: 7000, dest: combat })
    }).stop,
  )
  return () => stops.forEach((s) => s())
}

// ---------- 2.5 L3 永夜王宫「王座」 C 小调 / 自由 ----------
function startL3(ctx: AudioContext, layers: LayerMap): StopFn {
  const base = layers.get('base')!
  const stops: StopFn[] = []
  // 耳语噪声:带通随机游走
  const src = ctx.createBufferSource()
  src.buffer = engine.pinkNoise()
  src.loop = true
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 1200
  bp.Q.value = 3
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, ctx.currentTime)
  g.gain.linearRampToValueAtTime(0.03, ctx.currentTime + 3)
  src.connect(bp)
  bp.connect(g)
  g.connect(base)
  src.start()
  stops.push(() => {
    try {
      src.stop()
    } catch {
      /* stopped */
    }
    g.disconnect()
  })
  stops.push(
    new Scheduler(ctx, (t) => {
      bp.frequency.setTargetAtTime(800 + Math.random() * 1600, t, 1.5)
      return t + 2 + Math.random() * 2
    }).stop,
  )
  // 圣咏和弦垫,无节拍,约 9s 一和弦
  const prog = [
    [48, 51, 55], // Cm
    [44, 48, 51], // Ab
    [41, 45, 48], // Fm
    [43, 47, 50], // G
  ]
  let ci = 0
  stops.push(
    new Scheduler(ctx, (t) => {
      organChord(ctx, base, t, prog[ci % prog.length], 9, 0.04)
      ci++
      return t + 8 + Math.random() * 3
    }, 0.1).stop,
  )
  // 偶发钟声
  stops.push(
    new Scheduler(ctx, (t) => {
      bellNote(ctx, base, t, 110, 0.1, 4)
      return t + 7 + Math.random() * 6
    }, 4).stop,
  )
  return () => stops.forEach((s) => s())
}

// ---------- 2.6 死亡屏「灰」 ----------
function startGameover(ctx: AudioContext, layers: LayerMap): StopFn {
  const base = layers.get('base')!
  const stops: StopFn[] = []
  const scale = [62, 65, 69, 72, 74]
  stops.push(
    new Scheduler(ctx, (t) => {
      piano(ctx, base, t, pick(scale), 0.13, 3)
      return t + 4 + Math.random() * 2
    }, 1.2).stop,
  )
  return () => stops.forEach((s) => s())
}

// ---------- 2.7/2.8 Boss 战「燃」 D 小调 / 130(+P2 加层) ----------
function startBoss(variant: 1 | 2 | 3): ModeStarter {
  return (ctx, layers) => {
    const base = layers.get('base')!
    const p2 = layers.get('p2')!
    const stops: StopFn[] = [drone(ctx, base, 55, 260, 0.09)]
    const arps: Record<number, number[]> = {
      1: [50, 57, 62, 65], // Dm
      2: [50, 57, 62, 66], // 机械张力
      3: [50, 56, 61, 62], // 不谐和(夜之王)
    }
    const arp = arps[variant]
    // 紧张弦声:sawtooth 群 16 分快速琶音
    stops.push(
      every16(ctx, 130, (t, step) => {
        const m = arp[step % arp.length] + (Math.floor(step / 8) % 2) * 12
        for (const det of [-6, 6]) {
          tone(ctx, { type: 'sawtooth', freq: mf(m), detune: det, t, dur: 0.1, vol: 0.045, attack: 0.004, filterType: 'lowpass', filterFreq: 1400, dest: base })
        }
      }).stop,
    )
    // 太鼓感鼓组
    stops.push(
      every16(ctx, 130, (t, step) => {
        const s = step % 16
        if (s === 0 || s === 8) {
          // 大鼓 thump
          tone(ctx, { freq: 70, freqEnd: 40, t, dur: 0.16, vol: 0.55, dest: base })
          noiseBurst(ctx, { t, dur: 0.1, vol: 0.3, filterType: 'lowpass', filterFreq: 150, dest: base })
        }
        if (s === 4 || s === 12) {
          // 中频 tom
          tone(ctx, { freq: 140, freqEnd: 90, t, dur: 0.12, vol: 0.28, dest: base })
          noiseBurst(ctx, { t, dur: 0.08, vol: 0.12, filterType: 'bandpass', filterFreq: 400, dest: base })
        }
        if (Math.floor(step / 16) % 4 === 3 && s >= 8) {
          // 每 4 小节末尾 16 分 tom 过门
          tone(ctx, { freq: 150 - s * 4, freqEnd: 100, t, dur: 0.08, vol: 0.16, dest: base })
        }
        if (variant === 2 && s % 2 === 0) {
          // 机关剑姬:金属 tick
          noiseBurst(ctx, { t, dur: 0.004, vol: 0.06, filterType: 'highpass', filterFreq: 6000, dest: base })
        }
      }).stop,
    )
    // P2 加层:双踩式密集鼓点 + 2kHz 刺耳持续音(轻失真)
    stops.push(
      every16(ctx, 130, (t) => {
        tone(ctx, { freq: 75, freqEnd: 45, t, dur: 0.09, vol: 0.22, dest: p2 })
      }).stop,
    )
    const screech = ctx.createOscillator()
    screech.type = 'sawtooth'
    screech.frequency.value = 2000
    const wob = ctx.createOscillator()
    wob.frequency.value = 5.5
    const wobG = ctx.createGain()
    wobG.gain.value = 120
    wob.connect(wobG)
    wobG.connect(screech.frequency)
    const ws = ctx.createWaveShaper()
    ws.curve = engine.distortionCurve()
    const sg = ctx.createGain()
    sg.gain.value = 0.03
    screech.connect(ws)
    ws.connect(sg)
    sg.connect(p2)
    screech.start()
    wob.start()
    stops.push(() => {
      try {
        screech.stop()
        wob.stop()
      } catch {
        /* stopped */
      }
      sg.disconnect()
    })
    return () => stops.forEach((s) => s())
  }
}

// ---------- 2.9 结局「黎明」 D 大调 / 66 ----------
function startVictory(ctx: AudioContext, layers: LayerMap): StopFn {
  const base = layers.get('base')!
  const stops: StopFn[] = [
    drone(ctx, base, 110, 420, 0.07), // 温暖 drone(比标题高八度)
  ]
  // 弦乐感长音和弦:D – G – A – D
  const prog = [
    [50, 57, 62, 66],
    [55, 59, 62, 67],
    [57, 61, 64, 69],
    [50, 57, 62, 69],
  ]
  let ci = 0
  stops.push(
    everyBeat(ctx, 66, (t, beat) => {
      if (beat % 8 === 0) {
        organChord(ctx, base, t, prog[ci % prog.length], 8, 0.035)
        ci++
      }
    }).stop,
  )
  // 钟琴分解和弦上行
  const arp = [74, 78, 81, 86, 88, 86, 81, 78]
  stops.push(
    everyBeat(ctx, 66, (t, beat) => {
      const m = arp[beat % arp.length]
      tone(ctx, { freq: mf(m), t, dur: 2, vol: 0.1, attack: 0.004, dest: base })
      tone(ctx, { freq: mf(m) * 2, t, dur: 1, vol: 0.03, attack: 0.003, dest: base })
    }).stop,
  )
  return () => stops.forEach((s) => s())
}

// ---------- 模式注册与管理 ----------

const STARTERS: Record<string, ModeStarter> = {
  title: startTitle,
  intro: startIntro,
  l1: startL1,
  l2: startL2,
  l3: startL3,
  gameover: startGameover,
  boss1: startBoss(1),
  boss2: startBoss(2),
  boss3: startBoss(3),
  victory: startVictory,
}

interface ActiveBGM {
  mode: string
  gain: GainNode
  layers: LayerMap
  dispose: StopFn
}

let current: ActiveBGM | null = null

function makeLayers(ctx: AudioContext, dest: AudioNode): LayerMap {
  const m: LayerMap = new Map()
  for (const name of ['base', 'combat', 'p2']) {
    const g = ctx.createGain()
    g.gain.value = name === 'base' ? 1 : 0
    g.connect(dest)
    m.set(name, g)
  }
  return m
}

function applyAdaptiveLayers(): void {
  const ctx = engine.ctx
  if (!ctx || !current) return
  const t = ctx.currentTime
  const combat = current.layers.get('combat')
  const p2 = current.layers.get('p2')
  if (combat) combat.gain.setTargetAtTime(engine.combat ? 1 : 0, t, 0.17) // ≈500ms 淡入淡出
  if (p2) p2.gain.setTargetAtTime(engine.p2 ? 1 : 0, t, 0.17)
}

export function bgmSetCombat(on: boolean): void {
  void on
  applyAdaptiveLayers()
}

export function bgmSetPhase2(on: boolean): void {
  void on
  applyAdaptiveLayers()
}

/** 切换 BGM 模式,1.5s 交叉淡化;'none'/未知模式 = 仅淡出停止 */
export function setBGMMode(mode: string): void {
  engine.pendingMode = mode
  const ctx = engine.ctx
  const musicIn = engine.musicIn()
  if (!ctx || !musicIn || !engine.unlocked) return // unlock 后由 onUnlock 补播
  if (current?.mode === mode) return
  const t = ctx.currentTime
  if (current) {
    const old = current
    current = null
    old.gain.gain.cancelScheduledValues(t)
    old.gain.gain.setValueAtTime(Math.max(0.0001, old.gain.gain.value), t)
    old.gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.5)
    setTimeout(() => old.dispose(), 1700)
  }
  const starter = STARTERS[mode]
  if (!starter) return
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.linearRampToValueAtTime(1, t + 1.5)
  gain.connect(musicIn)
  const layers = makeLayers(ctx, gain)
  const dispose = starter(ctx, layers)
  current = { mode, gain, layers, dispose }
  applyAdaptiveLayers()
}
