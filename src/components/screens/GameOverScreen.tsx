import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Timer, Swords, Zap } from 'lucide-react'
import EmberButton from '@/components/EmberButton'
import EmberParticles from '@/components/EmberParticles'
import { playSFX } from '@/game/engine/audio'
import { useTypewriter } from './useTypewriter'
import { getRunStats, formatRunTime } from './runStats'

/**
 * 死亡屏(gameover.md):「烬灭」演出 → 复活选项 + 死亡统计 → 复活转场。
 * 阶段:'enter'(≈2.5s 不可操作)→ 'menu' → 'revive'(火星—火焰—凝聚 2s)→ onRespawn。
 * 情绪目标:不是惩罚,而是"余烬未熄"。
 */

interface GameOverScreenProps {
  onRespawn: () => void
  onBackToTitle: () => void
}

const NARRATIONS = [
  '火熄了，但灰还是暖的。',
  '守灯婆婆：孩子，回来。火还没散。',
  '长夜不在乎你倒下几次，只在乎你不再站起。',
]

type Phase = 'enter' | 'menu' | 'revive'

export default function GameOverScreen({ onRespawn, onBackToTitle }: GameOverScreenProps) {
  const [phase, setPhase] = useState<Phase>('enter')
  const [narrationActive, setNarrationActive] = useState(false)
  const [selected, setSelected] = useState(0)
  const stats = useMemo(() => getRunStats(), [])
  const narration = NARRATIONS[(stats.lifeKills + stats.lifeMaxCombo + Math.floor(stats.lifePlaySec)) % NARRATIONS.length]
  const { shown } = useTypewriter(narration, narrationActive, 30)

  // 定格帧:去饱和 + 极端压暗 + 落灰;卸载时恢复
  useEffect(() => {
    const cv = document.querySelector<HTMLCanvasElement>('canvas.game-canvas')
    if (!cv) return
    cv.style.transition = 'filter 1.5s'
    cv.style.filter = 'saturate(.2) brightness(.25) blur(10px)'
    return () => {
      cv.style.filter = ''
    }
  }, [])

  // 进入序列:2.0s 旁白打字机,2.5s 菜单
  useEffect(() => {
    const t1 = window.setTimeout(() => setNarrationActive(true), 2000)
    const t2 = window.setTimeout(() => setPhase('menu'), 2500)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [])

  // 复活转场:火星 → 火焰充满 → 交还控制
  const revive = useCallback(() => {
    setPhase((p) => (p === 'menu' ? 'revive' : p))
  }, [])
  useEffect(() => {
    if (phase !== 'revive') return
    playSFX('shrine-light')
    const t = window.setTimeout(onRespawn, 1600)
    return () => window.clearTimeout(t)
  }, [phase, onRespawn])

  const toTitle = useCallback(() => {
    playSFX('ui-confirm')
    onBackToTitle()
  }, [onBackToTitle])

  // 键盘：F 复活，Esc 返回；同时保留方向键与 Enter。
  useEffect(() => {
    if (phase !== 'menu') return
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyF' && !e.repeat) {
        e.preventDefault()
        revive()
      } else if (e.code === 'Escape' && !e.repeat) {
        e.preventDefault()
        toTitle()
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        playSFX('ui-hover')
        setSelected((s) => (s + 1) % 2)
      } else if (e.key === 'Enter') {
        if (selected === 0) revive()
        else toTitle()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, selected, revive, toTitle])

  const reviving = phase === 'revive'

  return (
    <motion.div
      className="absolute inset-0 overflow-hidden"
      style={{ background: 'rgba(11,7,20,.94)' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 1.2 }}
    >
      {/* 缓慢落灰(灰色向下 30 颗) */}
      <EmberParticles count={0} ashCount={30} />

      {/* 字落定瞬间:灰烬冲击环 */}
      <motion.span
        className="pointer-events-none absolute left-1/2 top-[38%] h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ash-400/60"
        initial={{ scale: 0.2, opacity: 0 }}
        animate={{ scale: [0.2, 6], opacity: [0.7, 0] }}
        transition={{ delay: 1.5, duration: 0.9, ease: 'easeOut' }}
      />

      {/* 「烬灭」二字:垂直排列,blur(20px) scale1.6 聚焦落定,随后冷却为暗灰红 */}
      <div className="absolute left-1/2 top-[38%] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
        {['烬', '灭'].map((c, i) => (
          <motion.span
            key={c}
            className="font-display text-[160px] leading-[0.95]"
            initial={{ opacity: 0, scale: 1.6, filter: 'blur(20px)', color: '#E8462B' }}
            animate={
              reviving
                ? { opacity: [1, 1, 0], color: '#EDE6D6', filter: 'blur(14px)', y: -14 }
                : { opacity: 1, scale: 1, filter: 'blur(0px)', color: ['#E8462B', '#7A2A20'] }
            }
            transition={
              reviving
                ? { duration: 1.2, ease: 'easeOut' }
                : {
                    opacity: { delay: 0.8 + i * 0.15, duration: 1.0, ease: 'easeOut' },
                    scale: { delay: 0.8 + i * 0.15, duration: 1.0, ease: 'easeOut' },
                    filter: { delay: 0.8 + i * 0.15, duration: 1.0, ease: 'easeOut' },
                    color: { delay: 1.9 + i * 0.15, duration: 2.0 },
                  }
            }
          >
            {c}
          </motion.span>
        ))}
      </div>

      {/* 死亡旁白(打字机 30ms/字) */}
      <p className="absolute left-1/2 top-[64%] min-h-6 w-full -translate-x-1/2 px-6 text-center font-serif text-base text-ash-400">
        {shown}
        {narrationActive && shown.length < narration.length && (
          <span className="animate-caret-blink text-ember-300">▏</span>
        )}
      </p>

      {/* 菜单:2.5s 后淡入 */}
      <AnimatePresence>
        {phase === 'menu' && (
          <motion.div
            className="absolute bottom-[16%] left-1/2 flex -translate-x-1/2 flex-col items-center gap-4"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
          >
            <EmberButton
              active={selected === 0}
              className="animate-ember-glow border-ember-500/50"
              onHover={() => setSelected(0)}
              onClick={revive}
            >
              F · 从薪火龛复活
            </EmberButton>
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12, duration: 0.5 }}
            >
              <EmberButton active={selected === 1} onHover={() => setSelected(1)} onClick={toTitle}>
                Esc · 回到标题
              </EmberButton>
            </motion.div>
            {/* 本次存活统计 */}
            <motion.p
              className="mt-2 flex items-center gap-4 text-xs text-ash-400"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.5 }}
            >
              <span className="flex items-center gap-1">
                <Timer size={12} /> 本次存活{' '}
                <span className="font-cinzel text-bone-100">{formatRunTime(stats.lifePlaySec)}</span>
              </span>
              <span className="flex items-center gap-1">
                <Swords size={12} /> 击杀{' '}
                <span className="font-cinzel text-bone-100">{stats.lifeKills}</span>
              </span>
              <span className="flex items-center gap-1">
                <Zap size={12} /> 最高连击{' '}
                <span className="font-cinzel text-bone-100">{stats.lifeMaxCombo}</span>
              </span>
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 复活转场:中心火星 → 暖橙径向光扩散全屏 */}
      {reviving && (
        <>
          <motion.div
            className="pointer-events-none absolute left-1/2 top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              background: 'radial-gradient(circle, #FFE9C4 0%, #FF7A2F 45%, transparent 70%)',
            }}
            initial={{ scale: 0.1, opacity: 0 }}
            animate={{ scale: [0.1, 3, 240], opacity: [0, 1, 1] }}
            transition={{ duration: 1.5, times: [0, 0.15, 1], ease: 'easeIn' }}
          />
          <motion.div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(255,184,77,.9) 0%, rgba(255,122,47,.55) 35%, transparent 70%)',
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0, 1] }}
            transition={{ duration: 1.5, times: [0, 0.4, 1] }}
          />
        </>
      )}
    </motion.div>
  )
}
