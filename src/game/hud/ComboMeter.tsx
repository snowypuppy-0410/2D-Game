import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import type { ComboRank } from '../types'
import { useGameStore } from '../state/gameStore'

/** 连击窗口(Player.ts COMBO_WINDOW = 2.5s) */
const COMBO_WINDOW_SEC = 2.5

const RANK_ORDER: ComboRank[] = ['D', 'C', 'B', 'A', 'S', 'SS']

const RANK_STYLE: Record<ComboRank, { color: string; glow?: string }> = {
  D: { color: '#8B8598' },
  C: { color: '#A8C256' },
  B: { color: '#2EC4B6' },
  A: { color: '#FF7A2F' },
  S: { color: '#FFB84D', glow: '0 0 14px rgba(255,184,77,0.7), 0 2px 0 rgba(0,0,0,0.6)' },
  SS: { color: '#F5F2EA' },
}

/** 评级提升:字母炸开一圈粒子(hud.md §5) */
function RankBurst({ burstKey }: { burstKey: number }) {
  return (
    <div key={burstKey} className="pointer-events-none absolute left-3 top-1/2">
      {Array.from({ length: 10 }).map((_, i) => {
        const angle = (i / 10) * Math.PI * 2
        return (
          <motion.span
            key={i}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{
              x: Math.cos(angle) * 34,
              y: Math.sin(angle) * 34,
              opacity: 0,
              scale: 0.3,
            }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="absolute h-1 w-1 rounded-full"
            style={{ background: i % 2 ? '#FFB84D' : '#FF7A2F' }}
          />
        )
      })}
    </div>
  )
}

/**
 * 右上连击计数(hud.md §5):连击 ≥2 滑入;评级字母 D→SS;
 * 每次命中 ×N scale 1.25→1(120ms);评级提升粒子爆裂 + 字母切换;
 * 下方 2.5s 倒计时细条,超时整组淡出右滑。
 */
export default function ComboMeter() {
  const combo = useGameStore((s) => s.combo)
  const comboRank = useGameStore((s) => s.comboRank)

  const visible = combo >= 2

  // 评级提升侦测 → 粒子爆裂
  const [burstKey, setBurstKey] = useState(0)
  const prevRankRef = useRef(comboRank)
  useEffect(() => {
    const prev = RANK_ORDER.indexOf(prevRankRef.current)
    const next = RANK_ORDER.indexOf(comboRank)
    if (next > prev && prev >= 0) setBurstKey((k) => k + 1)
    prevRankRef.current = comboRank
  }, [comboRank])

  const style = RANK_STYLE[comboRank]

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="combo-meter"
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 40 }}
          transition={{ type: 'spring', stiffness: 380, damping: 28 }}
          className="relative flex flex-col items-end"
        >
          <div className="relative flex items-baseline gap-2">
            {burstKey > 0 && <RankBurst burstKey={burstKey} />}
            {/* 评级字母:旧字母碎裂切换 */}
            <AnimatePresence mode="popLayout">
              <motion.span
                key={comboRank}
                initial={{ opacity: 0, scale: 1.6, rotate: -8, filter: 'blur(3px)' }}
                animate={{ opacity: 1, scale: 1, rotate: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scale: 0.4, filter: 'blur(4px)' }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className={`font-cinzel text-[40px] font-bold leading-none ${comboRank === 'SS' ? 'hud-rank-ss' : ''}`}
                style={comboRank === 'SS' ? undefined : { color: style.color, textShadow: style.glow }}
              >
                {comboRank}
              </motion.span>
            </AnimatePresence>
            {/* 连击数:每次命中 scale 1.25→1(120ms) */}
            <motion.span
              key={combo}
              initial={{ scale: 1.25 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.12, ease: 'easeOut' }}
              className="font-cinzel text-2xl font-bold text-bone-100"
              style={{ textShadow: '0 2px 0 rgba(0,0,0,0.6)' }}
            >
              ×{combo}
            </motion.span>
          </div>
          {/* 2.5s 倒计时细条(宽 80 高 2),随连击刷新 */}
          <div className="mt-1.5 h-[2px] w-20 overflow-hidden bg-night-950/70">
            <motion.div
              key={combo}
              className="h-full"
              style={{ background: style.color }}
              initial={{ width: '100%' }}
              animate={{ width: '0%' }}
              transition={{ duration: COMBO_WINDOW_SEC, ease: 'linear' }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
