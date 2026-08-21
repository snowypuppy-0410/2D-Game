/**
 * 合成基础设施(见 audio.md §1/§4):
 *  - AudioContext 懒初始化,首次用户手势 unlock() 后 resume
 *  - 三总线:music / sfx → master → DynamicsCompressor(限制器) → destination
 *  - 全局 ConvolverNode 混响(1.2s 指数衰减噪声 IR),music 发送 25%、sfx 10%
 *  - 共享白噪声/粉噪声 Buffer、失真曲线
 *  - settingsStore 音量(感知曲线 v²/10000)、暂停闷音(低通 800Hz + 增益 ×0.3)、
 *    切屏 visibilitychange 自动 suspend/resume、战斗/Boss 阶段状态轮询
 */
import { useScreenStore } from '@/store/screenStore'
import { useGameStore } from '@/game/state/gameStore'

export interface ToneOpts {
  type?: OscillatorType
  freq: number
  freqEnd?: number
  t: number
  dur: number
  vol: number
  attack?: number
  detune?: number
  filterType?: BiquadFilterType
  filterFreq?: number
  filterEnd?: number
  filterQ?: number
  dest: AudioNode
}

export interface NoiseOpts {
  t: number
  dur: number
  vol: number
  attack?: number
  filterType?: BiquadFilterType
  filterFreq?: number
  filterEnd?: number
  filterQ?: number
  pink?: boolean
  dest: AudioNode
}

/** midi → 频率 */
export function mf(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

/** 振荡器音:osc → (filter) → AD 包络 → dest */
export function tone(ctx: AudioContext, o: ToneOpts): void {
  const osc = ctx.createOscillator()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(Math.max(1, o.freq), o.t)
  if (o.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.freqEnd), o.t + o.dur)
  }
  if (o.detune) osc.detune.value = o.detune
  const g = ctx.createGain()
  const attack = Math.min(o.attack ?? 0.005, o.dur * 0.5)
  g.gain.setValueAtTime(0.0001, o.t)
  g.gain.linearRampToValueAtTime(o.vol, o.t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, o.t + o.dur)
  let head: AudioNode = osc
  if (o.filterType) {
    const f = ctx.createBiquadFilter()
    f.type = o.filterType
    f.frequency.setValueAtTime(o.filterFreq ?? 1000, o.t)
    if (o.filterEnd !== undefined) {
      f.frequency.exponentialRampToValueAtTime(Math.max(10, o.filterEnd), o.t + o.dur)
    }
    f.Q.value = o.filterQ ?? 1
    osc.connect(f)
    head = f
  }
  head.connect(g)
  g.connect(o.dest)
  osc.start(o.t)
  osc.stop(o.t + o.dur + 0.05)
}

/** 噪声 burst:共享噪声 Buffer → (filter) → AD 包络 → dest */
export function noiseBurst(ctx: AudioContext, o: NoiseOpts): void {
  const src = ctx.createBufferSource()
  src.buffer = o.pink ? engine.pinkNoise() : engine.whiteNoise()
  src.loop = true
  const g = ctx.createGain()
  const attack = Math.min(o.attack ?? 0.003, o.dur * 0.5)
  g.gain.setValueAtTime(0.0001, o.t)
  g.gain.linearRampToValueAtTime(o.vol, o.t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, o.t + o.dur)
  let head: AudioNode = src
  if (o.filterType) {
    const f = ctx.createBiquadFilter()
    f.type = o.filterType
    f.frequency.setValueAtTime(o.filterFreq ?? 1000, o.t)
    if (o.filterEnd !== undefined) {
      f.frequency.exponentialRampToValueAtTime(Math.max(10, o.filterEnd), o.t + o.dur)
    }
    f.Q.value = o.filterQ ?? 1
    src.connect(f)
    head = f
  }
  head.connect(g)
  g.connect(o.dest)
  src.start(o.t)
  src.stop(o.t + o.dur + 0.05)
}

class Engine {
  ctx: AudioContext | null = null
  unlocked = false
  /** BGM 待播模式(unlock 前调用 setBGM 时记录) */
  pendingMode: string | null = null
  /** 战斗状态(鼓层)/ Boss P2(加层)——由 bgm 模块订阅 */
  combat = false
  p2 = false
  onCombatChange: ((on: boolean) => void) | null = null
  onPhase2Change: ((on: boolean) => void) | null = null
  onUnlock: (() => void) | null = null

  private master: GainNode | null = null
  private musicBus: GainNode | null = null
  private musicDuck: GainNode | null = null
  private musicFilter: BiquadFilterNode | null = null
  private sfxBus: GainNode | null = null
  private noiseWhite: AudioBuffer | null = null
  private noisePink: AudioBuffer | null = null
  private distCurve: Float32Array<ArrayBuffer> | null = null
  private musicVol = 70
  private sfxVol = 80
  private muted = false
  private paused = false
  private lastCombatMs = -1e9
  private listenersAttached = false

  /** 懒初始化:仅在需要且允许时创建 AudioContext */
  ensure(): AudioContext | null {
    if (this.ctx) return this.ctx
    if (typeof window === 'undefined') return null
    try {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      this.ctx = new AC()
      this.buildGraph(this.ctx)
      this.attachGlobalListeners()
      return this.ctx
    } catch {
      this.ctx = null
      return null
    }
  }

  /** 首次用户手势:创建并 resume,随后启动待播 BGM */
  unlock(): void {
    const ctx = this.ensure()
    if (!ctx) return
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined)
    if (!this.unlocked) {
      this.unlocked = true
      this.onUnlock?.()
    }
  }

  /** 音乐总线入口(BGM 实例增益接这里) */
  musicIn(): AudioNode | null {
    return this.musicBus
  }

  /** 音效总线入口 */
  sfxIn(): AudioNode | null {
    return this.sfxBus
  }

  whiteNoise(): AudioBuffer {
    const ctx = this.ctx
    if (!ctx) throw new Error('audio: ctx not ready')
    if (!this.noiseWhite) {
      const len = ctx.sampleRate * 2
      const buf = ctx.createBuffer(1, len, ctx.sampleRate)
      const d = buf.getChannelData(0)
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
      this.noiseWhite = buf
    }
    return this.noiseWhite
  }

  pinkNoise(): AudioBuffer {
    const ctx = this.ctx
    if (!ctx) throw new Error('audio: ctx not ready')
    if (!this.noisePink) {
      const len = ctx.sampleRate * 2
      const buf = ctx.createBuffer(1, len, ctx.sampleRate)
      const d = buf.getChannelData(0)
      // Paul Kellet 粉噪声滤波
      let b0 = 0
      let b1 = 0
      let b2 = 0
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1
        b0 = 0.99765 * b0 + w * 0.099046
        b1 = 0.963 * b1 + w * 0.2965164
        b2 = 0.57 * b2 + w * 1.0526913
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.25
      }
      this.noisePink = buf
    }
    return this.noisePink
  }

  distortionCurve(): Float32Array<ArrayBuffer> {
    if (!this.distCurve) {
      const n = 256
      const curve = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1
        curve[i] = Math.tanh(3 * x)
      }
      this.distCurve = curve
    }
    return this.distCurve
  }

  /** 音量/静音同步(0–100,感知曲线 v²/10000) */
  setVolumes(musicVolume: number, sfxVolume: number, muted: boolean): void {
    this.musicVol = musicVolume
    this.sfxVol = sfxVolume
    this.muted = muted
    this.applyVolumes()
  }

  /** 玩家死亡:全部音乐低通扫至 100Hz(1s),随后缓慢恢复(audio.md §3.1 death) */
  deathMuffle(): void {
    const ctx = this.ctx
    const f = this.musicFilter
    if (!ctx || !f) return
    const t = ctx.currentTime
    f.frequency.cancelScheduledValues(t)
    f.frequency.setValueAtTime(f.frequency.value, t)
    f.frequency.exponentialRampToValueAtTime(100, t + 1)
    f.frequency.setValueAtTime(100, t + 2.5)
    f.frequency.exponentialRampToValueAtTime(this.paused ? 800 : 18000, t + 5)
  }

  private buildGraph(ctx: AudioContext): void {
    // master → 限制器 → destination
    this.master = ctx.createGain()
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -6
    comp.ratio.value = 4
    comp.attack.value = 0.003
    comp.release.value = 0.2
    this.master.connect(comp)
    comp.connect(ctx.destination)

    // 全局混响(1.2s 指数衰减噪声 IR)
    const reverb = ctx.createConvolver()
    const irLen = Math.floor(ctx.sampleRate * 1.2)
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch)
      for (let i = 0; i < irLen; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 2.5)
      }
    }
    reverb.buffer = ir
    reverb.connect(this.master)

    // 音乐链:musicBus → duck(暂停×0.3) → lowpass(暂停闷音) → master,发送 25% 混响
    this.musicBus = ctx.createGain()
    this.musicDuck = ctx.createGain()
    this.musicFilter = ctx.createBiquadFilter()
    this.musicFilter.type = 'lowpass'
    this.musicFilter.frequency.value = 18000
    this.musicBus.connect(this.musicDuck)
    this.musicDuck.connect(this.musicFilter)
    this.musicFilter.connect(this.master)
    const musicSend = ctx.createGain()
    musicSend.gain.value = 0.25
    this.musicFilter.connect(musicSend)
    musicSend.connect(reverb)

    // 音效链:sfxBus → master,发送 10% 混响
    this.sfxBus = ctx.createGain()
    this.sfxBus.connect(this.master)
    const sfxSend = ctx.createGain()
    sfxSend.gain.value = 0.1
    this.sfxBus.connect(sfxSend)
    sfxSend.connect(reverb)

    this.applyVolumes()
  }

  private applyVolumes(): void {
    const ctx = this.ctx
    if (!ctx || !this.master || !this.musicBus || !this.sfxBus) return
    const t = ctx.currentTime
    const mv = (this.musicVol / 100) ** 2 * 0.9
    const sv = (this.sfxVol / 100) ** 2
    this.musicBus.gain.setTargetAtTime(mv, t, 0.03)
    this.sfxBus.gain.setTargetAtTime(sv, t, 0.03)
    this.master.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.02)
  }

  private applyPaused(paused: boolean): void {
    this.paused = paused
    const ctx = this.ctx
    if (!ctx || !this.musicFilter || !this.musicDuck) return
    const t = ctx.currentTime
    // 暂停:BGM 不断,低通 800Hz + 增益 ×0.3(见 pause.md / audio.md §4)
    this.musicFilter.frequency.setTargetAtTime(paused ? 800 : 18000, t, 0.1)
    this.musicDuck.gain.setTargetAtTime(paused ? 0.3 : 1, t, 0.1)
  }

  private attachGlobalListeners(): void {
    if (this.listenersAttached || typeof document === 'undefined') return
    this.listenersAttached = true

    // 切屏/切标签页:suspend 省资源,回来 resume
    document.addEventListener('visibilitychange', () => {
      const ctx = this.ctx
      if (!ctx) return
      if (document.hidden) {
        void ctx.suspend().catch(() => undefined)
      } else if (this.unlocked) {
        void ctx.resume().catch(() => undefined)
      }
    })

    // 暂停屏订阅
    this.applyPaused(useScreenStore.getState().screen === 'PAUSE')
    useScreenStore.subscribe((s, prev) => {
      if (s.screen !== prev.screen) this.applyPaused(s.screen === 'PAUSE')
    })

    // 战斗强度 / Boss 阶段轮询(combo>0 或 bossActive 视为战斗,脱战 3s 后退出)
    setInterval(() => {
      const s = useGameStore.getState()
      const now = performance.now()
      if (s.combo > 0 || s.flags.bossActive) this.lastCombatMs = now
      const combat = s.flags.bossActive || now - this.lastCombatMs < 3000
      if (combat !== this.combat) {
        this.combat = combat
        this.onCombatChange?.(combat)
      }
      const p2 = s.bossPhase >= 2
      if (p2 !== this.p2) {
        this.p2 = p2
        this.onPhase2Change?.(p2)
      }
    }, 400)
  }
}

export const engine = new Engine()
