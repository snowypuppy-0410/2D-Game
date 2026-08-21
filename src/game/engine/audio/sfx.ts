/**
 * SFX 合成配方(见 audio.md §3):全部 Web Audio 程序合成。
 * 池化:同音效 0.05s 内最多触发 3 次,防止叠加爆音。
 */
import { engine, tone, noiseBurst, mf } from './engine'

type Recipe = (ctx: AudioContext, out: AudioNode, t: number) => void

/** 随机音高偏移 ±pct */
const jit = (f: number, pct = 0.05): number => f * (1 + (Math.random() * 2 - 1) * pct)

/** FM 金属 ping(parry 等):载波 + 指数衰减调制 */
function fmPing(ctx: AudioContext, out: AudioNode, t: number, carrier: number, mod: number, idx: number, dur: number, vol: number): void {
  const c = ctx.createOscillator()
  c.type = 'sine'
  c.frequency.value = carrier
  const m = ctx.createOscillator()
  m.type = 'sine'
  m.frequency.value = mod
  const mg = ctx.createGain()
  mg.gain.setValueAtTime(idx, t)
  mg.gain.exponentialRampToValueAtTime(1, t + dur)
  m.connect(mg)
  mg.connect(c.frequency)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.linearRampToValueAtTime(vol, t + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  c.connect(g)
  g.connect(out)
  c.start(t)
  m.start(t)
  c.stop(t + dur + 0.05)
  m.stop(t + dur + 0.05)
}

/** 钟:基频 + 非谐泛音 2.76×、4.07×,长衰减 */
function bellTone(ctx: AudioContext, out: AudioNode, t: number, base: number, dur: number, vol: number): void {
  tone(ctx, { freq: base, t, dur, vol, attack: 0.004, dest: out })
  tone(ctx, { freq: base * 2.76, t, dur: dur * 0.6, vol: vol * 0.45, attack: 0.003, dest: out })
  tone(ctx, { freq: base * 4.07, t, dur: dur * 0.35, vol: vol * 0.25, attack: 0.003, dest: out })
}

/** 轻微削波失真节点(hit-heavy / boss-roar) */
function shaper(ctx: AudioContext, out: AudioNode): AudioNode {
  const ws = ctx.createWaveShaper()
  ws.curve = engine.distortionCurve()
  const g = ctx.createGain()
  g.gain.value = 0.7
  ws.connect(g)
  g.connect(out)
  return ws
}

const RECIPES: Record<string, Recipe> = {
  // ---------- 3.4 UI ----------
  'ui-hover': (ctx, out, t) => {
    tone(ctx, { freq: 800, t, dur: 0.03, vol: 0.12, attack: 0.002, dest: out })
  },
  'ui-confirm': (ctx, out, t) => {
    tone(ctx, { freq: 520, t, dur: 0.08, vol: 0.2, dest: out })
    tone(ctx, { freq: 780, t: t + 0.06, dur: 0.1, vol: 0.2, dest: out })
  },
  'ui-back': (ctx, out, t) => {
    tone(ctx, { freq: 780, t, dur: 0.08, vol: 0.18, dest: out })
    tone(ctx, { freq: 520, t: t + 0.06, dur: 0.1, vol: 0.18, dest: out })
  },
  'ui-pause': (ctx, out, t) => {
    tone(ctx, { freq: 390, freqEnd: 370, t, dur: 0.5, vol: 0.2, attack: 0.01, detune: 6, dest: out })
    tone(ctx, { freq: 391, t, dur: 0.5, vol: 0.08, attack: 0.01, dest: out })
  },
  'ui-resume': (ctx, out, t) => {
    tone(ctx, { freq: 370, freqEnd: 440, t, dur: 0.3, vol: 0.2, attack: 0.01, dest: out })
  },
  'ui-tick': (ctx, out, t) => {
    noiseBurst(ctx, { t, dur: 0.008, vol: 0.1, filterType: 'highpass', filterFreq: 3000, dest: out })
  },
  'ui-deny': (ctx, out, t) => {
    tone(ctx, { freq: 180, t, dur: 0.09, vol: 0.25, dest: out })
    tone(ctx, { freq: 180, t: t + 0.15, dur: 0.12, vol: 0.22, dest: out })
  },
  'combo-up': (ctx, out, t) => {
    // 清脆铃音上行(评级递增由调用方音高体现,此处用明亮上行双音)
    tone(ctx, { freq: 880, t, dur: 0.18, vol: 0.18, dest: out })
    tone(ctx, { freq: 1320, t: t + 0.05, dur: 0.25, vol: 0.15, dest: out })
    tone(ctx, { freq: 2640, t: t + 0.05, dur: 0.15, vol: 0.05, dest: out })
  },

  // ---------- 3.1 玩家:挥砍/命中 ----------
  'swing-light': (ctx, out, t) => {
    noiseBurst(ctx, { t, dur: 0.08, vol: 0.25, filterType: 'bandpass', filterFreq: 800, filterEnd: 200, filterQ: 1.5, dest: out })
  },
  'swing-heavy': (ctx, out, t) => {
    noiseBurst(ctx, { t, dur: 0.15, vol: 0.3, filterType: 'bandpass', filterFreq: 400, filterEnd: 120, filterQ: 1.2, dest: out })
    tone(ctx, { freq: 80, freqEnd: 60, t, dur: 0.12, vol: 0.22, dest: out })
  },
  'hit-light': (ctx, out, t) => {
    noiseBurst(ctx, { t, dur: 0.06, vol: 0.3, filterType: 'bandpass', filterFreq: jit(2000), filterQ: 1, dest: out })
    tone(ctx, { freq: jit(180), freqEnd: 120, t, dur: 0.1, vol: 0.35, dest: out })
  },
  'hit-l3': (ctx, out, t) => {
    // 轻击第三段终结:更亮的命中 + 稍重 thump
    noiseBurst(ctx, { t, dur: 0.08, vol: 0.34, filterType: 'bandpass', filterFreq: jit(2400), filterQ: 1, dest: out })
    tone(ctx, { freq: jit(220), freqEnd: 110, t, dur: 0.14, vol: 0.4, dest: out })
  },
  'hit-heavy': (ctx, out, t) => {
    const s = shaper(ctx, out)
    noiseBurst(ctx, { t, dur: 0.18, vol: 0.45, filterType: 'lowpass', filterFreq: 1000, dest: s })
    tone(ctx, { freq: 80, freqEnd: 45, t, dur: 0.2, vol: 0.5, dest: s })
  },
  'parry': (ctx, out, t) => {
    fmPing(ctx, out, t, 1200, 2700, 1800, 0.35, 0.3)
    noiseBurst(ctx, { t, dur: 0.02, vol: 0.15, filterType: 'highpass', filterFreq: 4000, dest: out })
  },
  'guard-break': (ctx, out, t) => {
    // 锣:三 sine 慢拍频 + 噪声瞬态,1.2s
    for (const f of [220, 331, 445]) {
      tone(ctx, { freq: f, t, dur: 1.2, vol: 0.16, attack: 0.005, dest: out })
      tone(ctx, { freq: f * 1.006, t, dur: 1.1, vol: 0.1, attack: 0.005, dest: out })
    }
    noiseBurst(ctx, { t, dur: 0.05, vol: 0.2, filterType: 'bandpass', filterFreq: 900, dest: out })
  },
  'charge-full': (ctx, out, t) => {
    tone(ctx, { freq: 660, freqEnd: 1320, t, dur: 0.2, vol: 0.18, attack: 0.01, dest: out })
    tone(ctx, { freq: 2640, t: t + 0.12, dur: 0.25, vol: 0.08, dest: out })
  },

  // ---------- 3.1 玩家:移动/状态 ----------
  'roll': (ctx, out, t) => {
    noiseBurst(ctx, { t, dur: 0.25, vol: 0.2, attack: 0.1, filterType: 'lowpass', filterFreq: 600, pink: true, dest: out })
  },
  'jump': (ctx, out, t) => {
    noiseBurst(ctx, { t, dur: 0.08, vol: 0.06, filterType: 'bandpass', filterFreq: 300, filterEnd: 600, dest: out })
  },
  'land': (ctx, out, t) => {
    tone(ctx, { freq: 120, freqEnd: 60, t, dur: 0.06, vol: 0.3, dest: out })
    noiseBurst(ctx, { t, dur: 0.05, vol: 0.12, filterType: 'lowpass', filterFreq: 250, dest: out })
  },
  'block-hold': (ctx, out, t) => {
    tone(ctx, { freq: 900, t, dur: 0.05, vol: 0.06, dest: out })
    noiseBurst(ctx, { t, dur: 0.04, vol: 0.05, filterType: 'highpass', filterFreq: 4000, dest: out })
  },
  'player-hurt': (ctx, out, t) => {
    noiseBurst(ctx, { t, dur: 0.15, vol: 0.3, filterType: 'bandpass', filterFreq: 800, dest: out })
    tone(ctx, { type: 'sawtooth', freq: 220, freqEnd: 110, t, dur: 0.15, vol: 0.18, dest: out })
  },
  'player-death': (ctx, out, t) => {
    engine.deathMuffle() // 全部声音低通扫至 100Hz(1s)
    tone(ctx, { freq: 90, freqEnd: 40, t, dur: 1.2, vol: 0.4, dest: out })
    bellTone(ctx, out, t + 0.8, 110, 4, 0.18) // 一声远钟
  },
  'potion': (ctx, out, t) => {
    // 气泡上行 + 液体噪声
    const seq = [300, 450, 620]
    seq.forEach((f, i) => tone(ctx, { freq: f, freqEnd: f * 1.15, t: t + i * 0.14, dur: 0.14, vol: 0.22, attack: 0.02, dest: out }))
    noiseBurst(ctx, { t, dur: 0.6, vol: 0.05, attack: 0.1, filterType: 'bandpass', filterFreq: 900, dest: out })
  },
  'ember-skill-burn': (ctx, out, t) => {
    // 火焰轰起:噪声低通 200→2000Hz 上扫 0.4s + 60Hz 低鸣
    noiseBurst(ctx, { t, dur: 0.4, vol: 0.35, attack: 0.05, filterType: 'lowpass', filterFreq: 200, filterEnd: 2000, dest: out })
    tone(ctx, { freq: 60, t, dur: 0.8, vol: 0.18, attack: 0.05, dest: out })
  },
  'ember-skill-wave': (ctx, out, t) => {
    // 火焰飞行:带通噪声 + 呼啸 LFO
    const src = ctx.createBufferSource()
    src.buffer = engine.whiteNoise()
    src.loop = true
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 900
    bp.Q.value = 2
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 8
    const lg = ctx.createGain()
    lg.gain.value = 400
    lfo.connect(lg)
    lg.connect(bp.frequency)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.3, t + 0.05)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5)
    src.connect(bp)
    bp.connect(g)
    g.connect(out)
    src.start(t)
    lfo.start(t)
    src.stop(t + 0.55)
    lfo.stop(t + 0.55)
  },

  // ---------- 3.2 敌人与 Boss ----------
  'enemy-die': (ctx, out, t) => {
    // 火焰熄灭嘶声 + 低频塌缩
    noiseBurst(ctx, { t, dur: 0.4, vol: 0.22, filterType: 'highpass', filterFreq: 3000, dest: out })
    tone(ctx, { freq: 100, freqEnd: 40, t, dur: 0.35, vol: 0.3, dest: out })
  },
  'alert': (ctx, out, t) => {
    tone(ctx, { type: 'square', freq: 400, t, dur: 0.05, vol: 0.1, dest: out })
    tone(ctx, { type: 'square', freq: 600, t: t + 0.06, dur: 0.06, vol: 0.1, dest: out })
  },
  'telegraph': (ctx, out, t) => {
    tone(ctx, { freq: 150, t, dur: 0.08, vol: 0.25, dest: out })
    tone(ctx, { freq: 150, t: t + 0.12, dur: 0.08, vol: 0.25, dest: out })
  },
  'projectile': (ctx, out, t) => {
    noiseBurst(ctx, { t, dur: 0.4, vol: 0.08, attack: 0.05, filterType: 'bandpass', filterFreq: 700, filterQ: 2, dest: out })
  },
  'boss-roar': (ctx, out, t) => {
    const s = shaper(ctx, out)
    tone(ctx, { type: 'sawtooth', freq: 60, freqEnd: 45, t, dur: 1.2, vol: 0.5, attack: 0.05, dest: s })
    tone(ctx, { type: 'sawtooth', freq: 90, freqEnd: 60, t, dur: 1.0, vol: 0.25, attack: 0.05, dest: s })
    noiseBurst(ctx, { t, dur: 1.1, vol: 0.25, attack: 0.1, filterType: 'lowpass', filterFreq: 300, dest: s })
  },
  'boss-phase': (ctx, out, t) => {
    bellTone(ctx, out, t + 0.2, 80, 3, 0.35) // 巨钟
    noiseBurst(ctx, { t: t + 0.2, dur: 1, vol: 0.25, attack: 0.7, filterType: 'bandpass', filterFreq: 200, filterEnd: 4000, dest: out }) // upward riser
  },
  'gromm-slam': (ctx, out, t) => {
    tone(ctx, { freq: 50, freqEnd: 30, t, dur: 0.4, vol: 0.55, dest: out })
    noiseBurst(ctx, { t, dur: 0.5, vol: 0.35, filterType: 'lowpass', filterFreq: 400, dest: out })
  },
  'vess-slash': (ctx, out, t) => {
    noiseBurst(ctx, { t, dur: 0.06, vol: 0.25, filterType: 'bandpass', filterFreq: 4000, filterQ: 2, dest: out })
    noiseBurst(ctx, { t: t + 0.03, dur: 0.004, vol: 0.12, filterType: 'highpass', filterFreq: 6000, dest: out })
    noiseBurst(ctx, { t: t + 0.07, dur: 0.004, vol: 0.1, filterType: 'highpass', filterFreq: 6000, dest: out })
  },
  'erebos-dark': (ctx, out, t) => {
    // 反向混响感:噪声渐强 0.4s 后瞬断 + 不谐和双音
    const src = ctx.createBufferSource()
    src.buffer = engine.whiteNoise()
    src.loop = true
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 1200
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.25, t + 0.4)
    g.gain.setValueAtTime(0.0001, t + 0.42)
    src.connect(bp)
    bp.connect(g)
    g.connect(out)
    src.start(t)
    src.stop(t + 0.5)
    tone(ctx, { freq: 220, t: t + 0.4, dur: 0.8, vol: 0.15, dest: out })
    tone(ctx, { freq: 233, t: t + 0.4, dur: 0.8, vol: 0.15, dest: out })
  },

  // ---------- 3.3 环境与世界 ----------
  'shrine-light': (ctx, out, t) => {
    // 火焰轰起(更暖)+ 大三度和弦垫 + 清亮铃
    noiseBurst(ctx, { t, dur: 0.4, vol: 0.28, attack: 0.05, filterType: 'lowpass', filterFreq: 250, filterEnd: 1600, dest: out })
    for (const m of [62, 66, 69]) {
      tone(ctx, { freq: mf(m), t: t + 0.1, dur: 1.5, vol: 0.07, attack: 0.3, dest: out })
    }
    tone(ctx, { freq: 1500, t: t + 0.25, dur: 1.5, vol: 0.14, attack: 0.004, dest: out })
    tone(ctx, { freq: 3000, t: t + 0.25, dur: 0.7, vol: 0.05, attack: 0.004, dest: out })
  },
  'checkpoint-save': (ctx, out, t) => {
    // 木鱼般温和双音
    tone(ctx, { freq: 520, t, dur: 0.09, vol: 0.2, attack: 0.002, filterType: 'bandpass', filterFreq: 520, filterQ: 3, dest: out })
    tone(ctx, { freq: 660, t: t + 0.12, dur: 0.12, vol: 0.18, attack: 0.002, filterType: 'bandpass', filterFreq: 660, filterQ: 3, dest: out })
  },
  'pickup': (ctx, out, t) => {
    const seq = [600, 900, 1200]
    seq.forEach((f, i) => tone(ctx, { freq: f, t: t + i * 0.06, dur: 0.12, vol: 0.2, dest: out }))
  },
  'ember-shard': (ctx, out, t) => {
    // 水晶质感:2.4kHz sine + FM 微光
    fmPing(ctx, out, t, 2400, 4800, 300, 0.3, 0.14)
    tone(ctx, { freq: 3600, t: t + 0.08, dur: 0.2, vol: 0.05, dest: out })
  },
  'door-open': (ctx, out, t) => {
    // 低频摩擦 + 链条 tick ×4
    noiseBurst(ctx, { t, dur: 1, vol: 0.16, attack: 0.15, filterType: 'lowpass', filterFreq: 300, dest: out })
    for (let i = 0; i < 4; i++) {
      noiseBurst(ctx, { t: t + 0.15 + i * 0.22, dur: 0.01, vol: 0.12, filterType: 'highpass', filterFreq: 5000, dest: out })
    }
  },
  'vent': (ctx, out, t) => {
    noiseBurst(ctx, { t, dur: 0.6, vol: 0.22, attack: 0.05, filterType: 'bandpass', filterFreq: 1500, filterQ: 1.5, dest: out })
  },
  'chandelier': (ctx, out, t) => {
    // 锁链 tick 渐密 → 小型砸地
    const ticks = [0, 0.18, 0.32, 0.42, 0.5]
    for (const dt of ticks) {
      noiseBurst(ctx, { t: t + dt, dur: 0.008, vol: 0.12, filterType: 'highpass', filterFreq: 5500, dest: out })
    }
    tone(ctx, { freq: 70, freqEnd: 40, t: t + 0.6, dur: 0.3, vol: 0.4, dest: out })
    noiseBurst(ctx, { t: t + 0.6, dur: 0.35, vol: 0.28, filterType: 'lowpass', filterFreq: 400, dest: out })
  },
  'thunder': (ctx, out, t) => {
    noiseBurst(ctx, { t, dur: 2.5, vol: 0.3, attack: 0.35, filterType: 'lowpass', filterFreq: 150, filterEnd: 90, pink: true, dest: out })
  },
  'bell': (ctx, out, t) => {
    bellTone(ctx, out, t, 110, 4, 0.22)
  },

  // ---------- 关卡流程 ----------
  'level-clear': (ctx, out, t) => {
    const seq = [523, 659, 784, 1047]
    seq.forEach((f, i) => tone(ctx, { freq: f, t: t + i * 0.1, dur: 0.8, vol: 0.2, attack: 0.005, dest: out }))
    bellTone(ctx, out, t + 0.4, 220, 2.5, 0.15)
  },
}

/** 别名:audio.md 配方名 → 契约 SFX 名 */
const ALIAS: Record<string, string> = {
  'ember-skill': 'ember-skill-burn',
  'ember-wave': 'ember-skill-wave',
  'shrine-ignite': 'shrine-light',
  'death': 'player-death',
}

/** 触发池:同音效 0.05s 内最多 3 次 */
const recent = new Map<string, number[]>()

export function playSFXInternal(name: string): void {
  const ctx = engine.ctx
  const out = engine.sfxIn()
  if (!ctx || !out || !engine.unlocked || ctx.state !== 'running') return
  const resolved = ALIAS[name] ?? name
  const recipe = RECIPES[resolved]
  if (!recipe) return
  const now = performance.now()
  const arr = (recent.get(resolved) ?? []).filter((x) => now - x < 50)
  if (arr.length >= 3) return
  arr.push(now)
  recent.set(resolved, arr)
  try {
    recipe(ctx, out, ctx.currentTime)
  } catch {
    /* 合成失败静默,不打断游戏 */
  }
}
