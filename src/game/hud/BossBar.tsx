import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../state/gameStore'
import { useGhostBar } from './hooks'

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as [number, number, number, number]

/** 阶段刻度位置(hud.md §6:50% 处一道金色竖线) */
const PHASE_MARK = 0.5

/** 两端菱形装饰 */
function Diamond({ side }: { side: 'left' | 'right' }) {
  return (
    <div
      className="absolute top-1/2 h-3 w-3 -translate-y-1/2 rotate-45 border border-ember-300/80 bg-night-950"
      style={{
        [side]: -7,
        boxShadow: '0 0 6px rgba(255,184,77,0.5)',
      } as CSSProperties}
    />
  )
}

/**
 * Boss 血条(hud.md §6,底部居中):
 * 底板 560×28 深黑紫底 + 烬金双线框 + 两端菱形;Ma Shan Zheng 名字板字符级登场;
 * 幽灵白条延迟 0.4s;50% 阶段刻度,入 P2 刻度闪光 + 边框变紫;死亡碎裂粒子消散 0.8s。
 */
export default function BossBar() {
  const bossName = useGameStore((s) => s.bossName)
  const bossHp = useGameStore((s) => s.bossHp)
  const bossMaxHp = useGameStore((s) => s.bossMaxHp)

  const active = bossName !== null && bossHp !== null && bossMaxHp !== null

  // 幽灵白条:延迟 0.4s
  const ghost = useGhostBar(bossHp ?? 0, 400, 500)

  // 阶段(store bossPhase 骨架恒为 0,HUD 按 HP 比例派生 P2)
  const ratio = active && bossMaxHp! > 0 ? (bossHp ?? 0) / bossMaxHp! : 1
  const phase2 = active && ratio <= PHASE_MARK
  const [phaseFlashKey, setPhaseFlashKey] = useState(0)
  const prevPhaseRef = useRef(false)
  useEffect(() => {
    if (phase2 && !prevPhaseRef.current) setPhaseFlashKey((k) => k + 1)
    prevPhaseRef.current = phase2
  }, [phase2])

  // 死亡碎裂:Boss 条从激活变为消失时,残影碎裂成粒子消散(0.8s)
  const [shatterKey, setShatterKey] = useState(0)
  const prevActiveRef = useRef(false)
  useEffect(() => {
    if (prevActiveRef.current && !active) setShatterKey((k) => k + 1)
    prevActiveRef.current = active
  }, [active])

  // 名字拆分:「腐殖巨像 · 葛罗姆」→ 称号 + 名
  const raw = bossName ?? ''
  const parts = raw.split('·').map((p) => p.trim())
  const title = parts.length > 1 ? parts[0] : ''
  const name = parts.length > 1 ? parts.slice(1).join(' · ') : raw

  const hpPct = Math.max(0, ratio * 100)
  const ghostPct = active && bossMaxHp! > 0 ? Math.min(100, (ghost.ghost / bossMaxHp!) * 100) : 0

  return (
    <>
      <AnimatePresence>
        {active && (
          <motion.div
            key="boss-bar"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
            className="flex w-[560px] flex-col items-center"
          >
            {/* 名字板:Ma Shan Zheng 22px 骨白,字符级登场;称号 12px 烬灰 */}
            <div className="mb-1.5 flex flex-col items-center">
              <div className="flex overflow-hidden">
                {name.split('').map((ch, i) => (
                  <motion.span
                    key={`${raw}-${i}`}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15 + i * 0.06, duration: 0.45, ease: EASE_OUT_EXPO }}
                    className="font-display text-[22px] leading-none tracking-[0.08em] text-bone-100"
                    style={{
                      textShadow: '0 0 18px rgba(232,70,43,0.5), 0 2px 0 rgba(0,0,0,0.6)',
                    }}
                  >
                    {ch}
                  </motion.span>
                ))}
              </div>
              {title && (
                <motion.span
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.15 + name.length * 0.06 + 0.1, duration: 0.4 }}
                  className="mt-1 font-serif text-xs tracking-[0.3em] text-ash-400"
                >
                  {title}
                </motion.span>
              )}
            </div>

            {/* 底板 560×28:深黑紫底 + 烬金双线框 + 菱形端饰(P2 边框变紫) */}
            <motion.div
              className="relative w-full"
              animate={{ borderColor: phase2 ? 'rgba(124,77,255,0.85)' : 'rgba(255,184,77,0.65)' }}
              transition={{ duration: 0.4 }}
              style={{ borderWidth: 1, borderStyle: 'solid' }}
            >
              <Diamond side="left" />
              <Diamond side="right" />
              <div
                className="m-[3px] h-[20px] border bg-night-950/85"
                style={{ borderColor: phase2 ? 'rgba(124,77,255,0.4)' : 'rgba(255,184,77,0.3)' }}
              >
                <div className="relative h-full w-full overflow-hidden">
                  {/* 幽灵白条 */}
                  <div
                    className="absolute inset-y-0 left-0"
                    style={{
                      width: `${ghostPct}%`,
                      background: 'rgba(245,242,234,0.6)',
                      transition: ghost.shrinking ? `width ${ghost.shrinkMs}ms ease-out` : 'none',
                    }}
                  />
                  {/* 当前 HP:烬红 → 深红渐变 */}
                  <div
                    className="absolute inset-y-0 left-0"
                    style={{
                      width: `${hpPct}%`,
                      background: 'linear-gradient(90deg, #8F1D0F 0%, #E8462B 100%)',
                      transition: 'width 80ms linear',
                    }}
                  />
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-[40%] bg-white/10" />
                  {/* 阶段刻度:50% 金色竖线 */}
                  <div
                    key={phaseFlashKey}
                    className={`absolute inset-y-0 w-[2px] ${phaseFlashKey > 0 ? 'hud-phase-flash' : ''}`}
                    style={{ left: `${PHASE_MARK * 100}%`, background: '#FFB84D' }}
                  />
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Boss 死亡:血条碎裂粒子消散(0.8s) */}
      {shatterKey > 0 && (
        <div key={shatterKey} className="pointer-events-none relative h-0 w-[560px]">
          {Array.from({ length: 16 }).map((_, i) => (
            <motion.span
              key={i}
              initial={{
                x: (i / 16) * 560 - 280,
                y: 0,
                opacity: 0.9,
                scale: 1,
              }}
              animate={{
                x: (i / 16) * 560 - 280 + (Math.sin(i * 7.3) * 60),
                y: -30 - Math.abs(Math.cos(i * 3.1)) * 50,
                opacity: 0,
                scale: 0.2,
                rotate: Math.sin(i * 5.7) * 120,
              }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className="absolute bottom-2 left-1/2 h-[6px] w-[10px]"
              style={{ background: i % 3 ? '#E8462B' : 'rgba(245,242,234,0.7)' }}
            />
          ))}
        </div>
      )}
    </>
  )
}
