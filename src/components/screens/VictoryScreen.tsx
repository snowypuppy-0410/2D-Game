import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { MutableRefObject } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { assetUrl } from '@/lib/assetUrl'
import { Trophy, Swords, Flame, Skull, Sparkles } from 'lucide-react'
import EmberButton from '@/components/EmberButton'
import { useScreenStore } from '@/store/screenStore'
import { useSettingsStore } from '@/store/settingsStore'
import { useGameStore } from '@/game/state/gameStore'
import { playSFX, setBGM } from '@/game/engine/audio'
import type { Game } from '@/game/Game'
import { useTypewriter } from './useTypewriter'
import { getRunStats, formatRunTime, resetRunTotals } from './runStats'

/**
 * 胜利/结局屏(victory.md)三段式:
 *   'ignite'  点燃黎明(F 互动)→ 'flare' 火光冲天 white-out
 *   'scroll'  结局画卷 + 守灯婆婆旁白 → 'endcard' 字卡「烬夜之刃 · 完」
 *   'results' 通关结算 + 评级 + 困难模式/Boss Rush 解锁(写回设置存档)
 * 任何阶段按 Esc 跳到结算。
 */

interface VictoryScreenProps {
  gameRef: MutableRefObject<Game | null>
  onBackToTitle: () => void
}

type Phase = 'ignite' | 'flare' | 'scroll' | 'endcard' | 'results'

const NARRATION = [
  '那一天的黎明，是百年来第一个黎明。',
  '人们走出地窖，眯着眼，看那个站在塔顶的姑娘。',
  '她把自己的火分给了每一座塔，自己却瘦得像一根烧尽的柴。',
  '有人说她死了。但守灯人不信——',
  '你去摸摸那柄插在塔顶的剑。剑柄，至今还是暖的。',
]

const END_TITLE = '烬夜之刃 · 完'

/* 总评级:用时 / 死亡 / 生命余烬收集 加权(victory.md §3) */
function calcRank(deaths: number, playSec: number, lifeEmbers: number): 'S' | 'A' | 'B' | 'C' {
  let score = 100
  score -= deaths * 8
  score -= Math.max(0, (playSec - 600) / 60) * 2 // 超过 10 分钟每分 −2
  score += lifeEmbers * 3
  if (score >= 92) return 'S'
  if (score >= 76) return 'A'
  if (score >= 55) return 'B'
  return 'C'
}

/* 金色光尘缓落(40 颗,向下,微光)— victory.md §4 常驻 */
const GoldDust = memo(function GoldDust() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let w = 0
    let h = 0
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = rect.width
      h = rect.height
      canvas.width = Math.max(1, Math.round(w * dpr))
      canvas.height = Math.max(1, Math.round(h * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    const ps = Array.from({ length: 40 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.8 + Math.random() * 1.8,
      v: 8 + Math.random() * 18,
      ph: Math.random() * Math.PI * 2,
    }))
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      ctx.clearRect(0, 0, w, h)
      const t = now / 1000
      for (const p of ps) {
        p.y += (p.v * dt) / Math.max(1, h)
        if (p.y > 1.02) {
          p.y = -0.02
          p.x = Math.random()
        }
        const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.4 + p.ph))
        ctx.globalAlpha = a
        ctx.fillStyle = '#FFB84D'
        ctx.beginPath()
        ctx.arc(p.x * w + Math.sin(t * 0.5 + p.ph) * 12, p.y * h, p.r, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [])
  return (
    <canvas
      ref={ref}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    />
  )
})

export default function VictoryScreen({ gameRef, onBackToTitle }: VictoryScreenProps) {
  const { startLevel, levelId, deaths } = useScreenStore()
  const settings = useSettingsStore()
  const isFinalLevel = levelId === 'l3'
  const [phase, setPhase] = useState<Phase>(() => (isFinalLevel ? 'ignite' : 'results'))
  const [pIdx, setPIdx] = useState(0)
  const timers = useRef<number[]>([])

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }, [])
  const skipToResults = useCallback(() => {
    timers.current.forEach((timer) => window.clearTimeout(timer))
    timers.current = []
    setPhase('results')
  }, [])
  useEffect(() => {
    const bag = timers.current
    return () => bag.forEach((t) => window.clearTimeout(t))
  }, [])

  const { shown, done, complete } = useTypewriter(
    NARRATION[Math.min(pIdx, NARRATION.length - 1)],
    phase === 'scroll',
    40,
  )

  /* ---- 阶段推进 ---- */
  const ignite = useCallback(() => {
    playSFX('shrine-light')
    setPhase('flare')
  }, [])

  useEffect(() => {
    if (phase === 'flare') {
      // white-out 静默 1s 后,结局 BGM「黎明」
      setBGM('none')
      later(() => setBGM('victory'), 1500)
      later(() => setPhase('scroll'), 2600)
    } else if (phase === 'endcard') {
      later(() => setPhase('results'), 3400)
    } else if (phase === 'results') {
      // 解锁:困难模式 + Boss Rush(标题屏读取 hardUnlocked)
      if (isFinalLevel && !settings.hardUnlocked) settings.set({ hardUnlocked: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  // 旁白:每段完毕停留 1.5s 进下一段;全部完毕 → 字卡
  useEffect(() => {
    if (phase !== 'scroll' || !done) return
    const t = window.setTimeout(() => {
      if (pIdx < NARRATION.length - 1) setPIdx((i) => i + 1)
      else setPhase('endcard')
    }, 1500)
    return () => window.clearTimeout(t)
  }, [phase, done, pIdx])

  // Esc：演出阶段跳到结算；结算阶段返回标题。
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (phase === 'results') onBackToTitle()
        else skipToResults()
      }
      else if (e.code === 'KeyF' && phase === 'ignite') ignite()
      else if (e.key === 'Enter' && phase === 'endcard') skipToResults()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, ignite, onBackToTitle, skipToResults])

  /* ---- 结算数据(进入结算时快照) ---- */
  const result = useMemo(() => {
    if (phase !== 'results') return null
    const s = getRunStats()
    const maxHp = useGameStore.getState().maxHp
    const lifeEmbers = Math.min(3, Math.max(0, Math.round((maxHp - 100) / 10)))
    return {
      timeSec: s.playSec,
      kills: s.kills,
      maxCombo: s.maxCombo,
      deaths,
      lifeEmbers,
      rank: calcRank(deaths, s.playSec, lifeEmbers),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  const restartHard = useCallback(() => {
    playSFX('ui-confirm')
    settings.set({ difficulty: 'hard' })
    resetRunTotals()
    if (levelId !== 'l1') {
      startLevel('l1', false)
    } else {
      // 同关重开:GameCanvas 以 levelId 为键,需手动复位引擎
      gameRef.current?.respawn()
      useScreenStore.getState().setScreen('GAME')
    }
  }, [settings, levelId, startLevel, gameRef])

  const continueNext = useCallback(() => {
    const current = Number(levelId.slice(1)) || 1
    if (current >= 3) return
    playSFX('ui-confirm')
    startLevel(`l${current + 1}`, false)
  }, [levelId, startLevel])

  // 非终章结算可直接按 F 进入下一幕，保持与场景交互键一致。
  useEffect(() => {
    if (phase !== 'results' || isFinalLevel) return
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyF' || e.repeat) return
      e.preventDefault()
      continueNext()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [continueNext, isFinalLevel, phase])

  const rankColor =
    result?.rank === 'S' ? '#F5F2EA' : result?.rank === 'A' ? '#FFB84D' : result?.rank === 'B' ? '#FF7A2F' : '#8B8598'

  return (
    <div className="absolute inset-0 select-none overflow-hidden bg-night-950">
      {/* ============ 阶段一:点燃黎明 ============ */}
      {(phase === 'ignite' || phase === 'flare') && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ background: 'rgba(11,7,20,.88)' }}
          onClick={phase === 'ignite' ? ignite : undefined}
          role="presentation"
        >
          {/* 塔身光纹上爬(插剑演出) */}
          {phase === 'flare' && (
            <motion.div
              className="absolute bottom-0 left-1/2 w-2 -translate-x-1/2"
              style={{
                background: 'linear-gradient(0deg, rgba(255,122,47,.9), rgba(255,228,180,.95))',
                boxShadow: '0 0 32px rgba(255,122,47,.8)',
              }}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: '70%', opacity: 1 }}
              transition={{ duration: 1.8, ease: 'easeIn' }}
            />
          )}
          {phase === 'ignite' && (
            <motion.p
              className="font-serif text-xl tracking-[0.2em] text-bone-100"
              animate={{ opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 1.6, repeat: Infinity }}
            >
              <span className="mr-3 inline-block border border-ember-500/60 px-2 py-0.5 font-cinzel text-base text-ember-300">
                F
              </span>
              —— 点燃最后的烽火
            </motion.p>
          )}
          {/* 火光冲天 white-out */}
          {phase === 'flare' && (
            <motion.div
              className="pointer-events-none absolute inset-0"
              style={{ background: 'rgba(255,184,77,1)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 1, 0.15] }}
              transition={{ duration: 2.2, times: [0, 0.65, 1], ease: 'easeIn' }}
            />
          )}
        </div>
      )}

      {/* ============ 阶段二:结局画卷 ============ */}
      {(phase === 'scroll' || phase === 'endcard' || phase === 'results') && (
        <div className="absolute inset-0">
          <motion.img
            src={assetUrl('/victory-art.png')}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover"
            initial={{ scale: 1.1, filter: 'brightness(1.5)' }}
            animate={{ scale: [1.1, 1.0, 1.05], filter: ['brightness(1.5)', 'brightness(1)', 'brightness(1.02)'] }}
            transition={{ duration: 40, times: [0, 0.2, 1], ease: 'linear' }}
          />
          {/* 天空色调:暖金 → 淡蓝(30s),"蓝色"首次作为希望出现 */}
          <motion.div
            className="pointer-events-none absolute inset-0"
            style={{ background: 'linear-gradient(180deg, rgba(140,170,255,.28), rgba(140,170,255,.08))' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 30 }}
          />
          <GoldDust />
          {phase === 'results' && (
            <div className="absolute inset-0" style={{ background: 'rgba(11,7,20,.72)' }} />
          )}
        </div>
      )}

      {/* 旁白(底部居中,样式同 intro) */}
      {phase === 'scroll' && (
        <div
          className="absolute bottom-[10vh] left-1/2 z-10 w-full max-w-[720px] -translate-x-1/2 cursor-pointer px-6"
          onClick={() => {
            if (!done) complete()
          }}
          role="presentation"
        >
          <div
            className="rounded-lg px-7 py-5"
            style={{ background: 'rgba(11,7,20,.55)', backdropFilter: 'blur(6px)' }}
          >
            {NARRATION.slice(0, pIdx).map((p) => (
              <p key={p} className="font-serif text-base leading-[1.9] text-bone-100/40">
                {p}
              </p>
            ))}
            <p className="min-h-[1.9em] font-serif text-lg leading-[1.9] text-bone-100">
              {shown}
              {!done && <span className="animate-caret-blink text-ember-300">▏</span>}
            </p>
          </div>
        </div>
      )}

      {/* 末尾字卡:烬夜之刃 · 完 */}
      {phase === 'endcard' && (
        <div
          className="absolute inset-0 z-10 flex cursor-pointer flex-col items-center justify-center gap-4"
          onClick={skipToResults}
          role="presentation"
        >
          <div className="relative">
            {/* 余烬粒子从字后喷涌一次 */}
            {Array.from({ length: 10 }).map((_, i) => (
              <motion.span
                key={i}
                className="absolute left-1/2 top-1/2 h-1 w-1 rounded-full"
                style={{ background: i % 2 ? '#FFB84D' : '#FF7A2F' }}
                initial={{ opacity: 0, x: 0, y: 0 }}
                animate={{
                  opacity: [0, 1, 0],
                  x: (i - 4.5) * 22,
                  y: -50 - (i % 4) * 18,
                }}
                transition={{ delay: 1.0, duration: 0.9, ease: 'easeOut' }}
              />
            ))}
            <h2 className="font-display text-7xl tracking-[0.1em] text-bone-100 title-glow">
              {Array.from(END_TITLE).map((c, i) => (
                <motion.span
                  key={i}
                  className="inline-block"
                  initial={{ opacity: 0, filter: 'blur(12px)' }}
                  animate={{ opacity: 1, filter: 'blur(0px)' }}
                  transition={{ delay: 0.15 + i * 0.08, duration: 1.2, ease: 'easeOut' }}
                >
                  {c === ' ' ? ' ' : c}
                </motion.span>
              ))}
            </h2>
          </div>
          <motion.p
            className="font-serif text-base text-ash-400"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.6, duration: 0.8 }}
          >
            —— 长夜已尽，人间有火。
          </motion.p>
        </div>
      )}

      {/* ============ 阶段三:通关结算 ============ */}
      <AnimatePresence>
        {phase === 'results' && result && (
          <div className="absolute inset-0 z-10 flex items-center justify-center px-4">
            <motion.div
              className="w-[min(94vw,480px)] rounded-lg border border-ember-300/50 p-7"
              style={{
                background: 'rgba(20,16,36,.9)',
                boxShadow: '0 0 40px rgba(255,184,77,.12), inset 0 0 60px rgba(11,7,20,.6)',
              }}
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', damping: 20, stiffness: 220 }}
            >
              <h2 className="mb-5 text-center font-display text-4xl tracking-[0.2em] text-ember-300 title-glow">
                {isFinalLevel ? '通 关' : '关卡通过'}
              </h2>
              <div className="space-y-2.5">
                {[
                  { icon: <Trophy size={14} />, label: '通关时间', value: formatRunTime(result.timeSec) },
                  { icon: <Swords size={14} />, label: '总击杀', value: String(result.kills) },
                  { icon: <Flame size={14} />, label: '最高连击', value: `×${result.maxCombo}` },
                  { icon: <Skull size={14} />, label: '死亡次数', value: String(result.deaths) },
                  { icon: <Sparkles size={14} />, label: '生命余烬', value: `${result.lifeEmbers}／3` },
                ].map((row, i) => (
                  <motion.div
                    key={row.label}
                    className="flex items-center justify-between border-b border-bone-100/10 pb-2 text-sm"
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2 + i * 0.12, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <span className="flex items-center gap-2 text-ash-400">
                      <span className="text-ember-300">{row.icon}</span>
                      {row.label}
                    </span>
                    <span className="font-cinzel text-base text-bone-100">{row.value}</span>
                  </motion.div>
                ))}
              </div>

              {/* 总评级 */}
              <div className="mt-5 flex items-center justify-center gap-5">
                <span className="font-serif text-base text-ash-400">总评级</span>
                <motion.span
                  className="relative font-cinzel text-7xl font-bold"
                  style={{
                    color: rankColor,
                    textShadow:
                      result.rank === 'S'
                        ? '0 0 30px rgba(245,242,234,.8), 0 0 60px rgba(255,184,77,.5)'
                        : '0 0 24px rgba(255,184,77,.45)',
                  }}
                  initial={{ scale: 2, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.9, duration: 0.4, ease: 'easeOut' }}
                >
                  {result.rank}
                  {/* 评级落定粒子环 */}
                  <motion.span
                    className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-ember-300/70"
                    initial={{ scale: 0.3, opacity: 0.9 }}
                    animate={{ scale: 2.4, opacity: 0 }}
                    transition={{ delay: 1.25, duration: 0.7, ease: 'easeOut' }}
                  />
                </motion.span>
              </div>

              {/* 解锁提示 */}
              <motion.div
                className="mt-4 text-center text-sm text-ember-500"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.2, duration: 0.6 }}
              >
                <motion.span
                  className="mr-1 inline-block"
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 1.4, repeat: Infinity }}
                >
                  ✦
                </motion.span>
                {isFinalLevel
                  ? '困难模式已解锁 · Boss Rush「再战」已在标题屏开放'
                  : `下一幕「${levelId === 'l1' ? '锈蚀铁城' : '永夜王宫'}」已解锁`}
                {isFinalLevel && result.lifeEmbers >= 3 && (
                  <p className="mt-1 text-ember-300">✦ 集齐生命余烬：标题屏已燃起金色徽记</p>
                )}
              </motion.div>

              <motion.div
                className="mt-6 flex justify-center gap-4"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.35, duration: 0.5 }}
              >
                <EmberButton onClick={onBackToTitle}>Esc · 回到标题</EmberButton>
                {isFinalLevel ? (
                  <EmberButton onClick={restartHard} className="border-ember-500/50">
                    再战（困难）
                  </EmberButton>
                ) : (
                  <EmberButton onClick={continueNext} className="border-ember-500/50">
                    F · 进入下一幕
                  </EmberButton>
                )}
              </motion.div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 跳过提示 */}
      {phase !== 'results' && phase !== 'ignite' && (
        <button
          type="button"
          onClick={skipToResults}
          className="absolute bottom-5 right-8 z-20 cursor-pointer font-serif text-xs text-ash-400/80 transition-colors hover:text-ember-300"
        >
          Esc 跳过 ▸
        </button>
      )}
    </div>
  )
}
