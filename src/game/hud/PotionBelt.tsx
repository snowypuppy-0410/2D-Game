import { useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../state/gameStore'
import { useDeltaWatcher } from './hooks'
import { assetUrl } from '../../lib/assetUrl'

/** 每瓶 1.5s 持续回复(design.md §6) */
const HEAL_DURATION_MS = 1500

interface PickupBounce {
  id: number
}

/**
 * 左下道具栏(hud.md §3):烬药 ×N。
 * 使用(R):图标"举瓶"上抛(y −8px,200ms)+ 1.5s 回复进度环;
 * 拾取:+1 数字弹跳。进场由父级控制(y +30 弹入,延迟 300ms)。
 */
export default function PotionBelt() {
  const potions = useGameStore((s) => s.potions)
  const maxPotions = useGameStore((s) => s.maxPotions)

  const [drinkKey, setDrinkKey] = useState(0)
  const [pickups, setPickups] = useState<PickupBounce[]>([])
  const pickupIdRef = useRef(0)

  useDeltaWatcher(potions, {
    onDrop: () => setDrinkKey((k) => k + 1),
    onRise: () => {
      const id = ++pickupIdRef.current
      setPickups((list) => [...list, { id }])
      window.setTimeout(() => setPickups((list) => list.filter((p) => p.id !== id)), 700)
    },
  })

  const empty = potions <= 0

  return (
    <div className="flex items-end gap-2">
      <div className="relative">
        {/* 举瓶上抛动画 */}
        <motion.div
          key={drinkKey}
          initial={drinkKey > 0 ? { y: 0, rotate: 0 } : false}
          animate={drinkKey > 0 ? { y: [0, -8, 0], rotate: [0, -12, 0] } : {}}
          transition={{ duration: 0.4, times: [0, 0.5, 1], ease: 'easeOut' }}
          className="relative flex h-10 w-10 items-center justify-center rounded border bg-night-950/75"
          style={{
            borderColor: empty ? 'rgba(139,133,152,0.4)' : 'rgba(255,184,77,0.5)',
            opacity: empty ? 0.45 : 1,
            transition: 'opacity 200ms, border-color 200ms',
          }}
        >
          <img
            src={assetUrl('/obj-potion.png')}
            alt="烬药"
            width={32}
            height={32}
            draggable={false}
            style={{ imageRendering: 'pixelated' }}
          />
          {/* 1.5s 回复进度环 */}
          {drinkKey > 0 && (
            <motion.svg
              key={`ring-${drinkKey}`}
              className="pointer-events-none absolute -inset-1"
              viewBox="0 0 48 48"
              initial={{ opacity: 1 }}
              animate={{ opacity: [1, 1, 0] }}
              transition={{ duration: HEAL_DURATION_MS / 1000, times: [0, 0.85, 1] }}
            >
              <motion.circle
                cx="24"
                cy="24"
                r="21"
                fill="none"
                stroke="#A8C256"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 21}
                initial={{ strokeDashoffset: 2 * Math.PI * 21 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: HEAL_DURATION_MS / 1000, ease: 'linear' }}
                style={{ transform: 'rotate(-90deg)', transformOrigin: 'center' }}
              />
            </motion.svg>
          )}
        </motion.div>

        {/* 拾取 +1 弹跳 */}
        <AnimatePresence>
          {pickups.map((p) => (
            <motion.span
              key={p.id}
              initial={{ opacity: 0, y: 4, scale: 0.6 }}
              animate={{ opacity: 1, y: -18, scale: [0.6, 1.3, 1] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 font-cinzel text-sm font-bold"
              style={{ color: '#FFB84D', textShadow: '0 0 8px rgba(255,184,77,0.7)' }}
            >
              +1
            </motion.span>
          ))}
        </AnimatePresence>
      </div>

      <div className="flex flex-col leading-none">
        <span
          className="font-cinzel text-base font-bold"
          style={{ color: empty ? '#8B8598' : '#EDE6D6' }}
        >
          ×{potions}
        </span>
        <span className="mt-1 font-serif text-[10px] text-ash-400">
          烬药 <kbd className="ml-0.5 !min-w-0 !px-1 !py-0 text-[9px]">R</kbd>
        </span>
        {/* 药瓶存量刻度 */}
        <div className="mt-1 flex gap-1">
          {Array.from({ length: maxPotions }).map((_, i) => (
            <span
              key={i}
              className="h-1 w-3 rounded-full"
              style={{ background: i < potions ? '#FF7A2F' : 'rgba(139,133,152,0.35)' }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
