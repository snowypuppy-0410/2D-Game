import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../state/gameStore'
import { useDeltaWatcher } from './hooks'

const RED_VIGNETTE =
  'radial-gradient(ellipse at center, transparent 42%, rgba(232,70,43,0.55) 78%, rgba(143,29,15,0.85) 100%)'
const LOW_HP_VIGNETTE =
  'radial-gradient(ellipse at center, transparent 48%, rgba(232,70,43,0.7) 88%, rgba(143,29,15,0.95) 100%)'
const DEATH_VIGNETTE =
  'radial-gradient(ellipse at center, transparent 8%, rgba(11,7,20,0.85) 55%, #0B0714 90%)'

interface HurtFlash {
  id: number
  intensity: number
}

/**
 * 屏幕效果层(hud.md §8,DOM 叠加,固定于视口、不随相机震动):
 * 受击红晕 0.3s(强度随伤害)+ 受击白闪;低 HP 持续红晕 + 心跳脉冲;
 * 燃刃下缘火焰光晕;弹反处决窗口「破」+ 白线框闪;死亡 vignette 收缩 + 去饱和。
 */
export default function ScreenEffects() {
  const hp = useGameStore((s) => s.hp)
  const maxHp = useGameStore((s) => s.maxHp)
  const burnBlade = useGameStore((s) => s.flags.burnBlade)
  const executeWindow = useGameStore((s) => s.flags.executeWindow)
  const isDead = useGameStore((s) => s.flags.isDead)

  const [flashes, setFlashes] = useState<HurtFlash[]>([])
  const [flashId, setFlashId] = useState(0)

  useDeltaWatcher(hp, {
    onDrop: (dmg) => {
      const id = flashId + 1
      setFlashId(id)
      const intensity = Math.min(1, 0.35 + dmg / 50)
      setFlashes((list) => [...list.slice(-2), { id, intensity }])
      window.setTimeout(() => setFlashes((list) => list.filter((f) => f.id !== id)), 450)
    },
  })

  const lowHp = maxHp > 0 && hp > 0 && hp / maxHp < 0.25

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* 低 HP:持续红晕 8% + 心跳节律脉冲 */}
      {lowHp && !isDead && (
        <div className="hud-heartbeat absolute inset-0" style={{ background: LOW_HP_VIGNETTE }} />
      )}

      {/* 受击红晕 + 白闪 */}
      <AnimatePresence>
        {flashes.map((f) => (
          <motion.div
            key={f.id}
            className="absolute inset-0"
            initial={{ opacity: f.intensity }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            style={{ background: RED_VIGNETTE }}
          />
        ))}
        {flashes.map((f) => (
          <motion.div
            key={`white-${f.id}`}
            className="absolute inset-0 bg-white"
            initial={{ opacity: 0.28 * f.intensity }}
            animate={{ opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12, ease: 'easeOut' }}
          />
        ))}
      </AnimatePresence>

      {/* 燃刃状态:屏幕下缘火焰光晕常驻 */}
      <AnimatePresence>
        {burnBlade && !isDead && (
          <motion.div
            key="burnblade-glow"
            className="hud-flame-glow absolute inset-x-0 bottom-0 h-[22%]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
          />
        )}
      </AnimatePresence>

      {/* 弹反处决窗口:边缘白线框闪 + 「破」 */}
      <AnimatePresence>
        {executeWindow && !isDead && (
          <motion.div key="execute" className="absolute inset-0">
            <motion.div
              className="absolute inset-3 border border-bone-100/90"
              initial={{ opacity: 0.9 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              style={{ boxShadow: '0 0 24px rgba(245,242,234,0.35) inset' }}
            />
            <div className="absolute inset-0 flex items-center justify-center">
              <motion.span
                initial={{ opacity: 0, scale: 1.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                className="font-display text-6xl tracking-[0.1em]"
                style={{
                  color: '#F5F2EA',
                  textShadow:
                    '0 0 18px rgba(255,184,77,0.9), 0 0 42px rgba(255,122,47,0.6), 0 2px 0 rgba(0,0,0,0.6)',
                }}
              >
                破
              </motion.span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 死亡:vignette 从四周收缩至中心(1.5s)+ 去饱和 */}
      <AnimatePresence>
        {isDead && (
          <motion.div
            key="death"
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.5, ease: 'easeIn' }}
            style={{
              background: DEATH_VIGNETTE,
              backdropFilter: 'grayscale(0.9)',
              WebkitBackdropFilter: 'grayscale(0.9)',
            }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
