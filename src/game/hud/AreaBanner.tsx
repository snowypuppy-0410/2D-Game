import { motion, AnimatePresence } from 'framer-motion'
import { Check } from 'lucide-react'
import { useGameStore } from '../state/gameStore'
import { getLevel } from '../levels'

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as [number, number, number, number]

/** 目标提示文案(store 未承载目标字段,HUD 按关卡派生) */
const OBJECTIVES: Record<string, string> = {
  l1: '向东，找到烽火塔',
  l2: '穿越锈蚀铁城，夺回火种',
  l3: '登上永夜王座，直面夜之王',
}

/**
 * 顶部居中:区域名 + 目标提示(hud.md §4)。
 * 区域名:Ma Shan Zheng 32px 骨白 + 下方 1px 烬金线 120px;
 * 字符级淡入(stagger 60ms,y 12→0)→ 停留 2s → 上飘 20px 淡出 0.8s。
 * 目标提示:区域名消失后浮现,停留 4s 后隐去。
 */
export default function AreaBanner() {
  const levelId = useGameStore((s) => s.levelId)
  const level = getLevel(levelId)
  const name = level.name
  const objective = OBJECTIVES[levelId] ?? '继续前行'

  const charIn = name.length * 0.06 + 0.45 // 字符入场完成时刻
  const holdSec = 2
  const fadeOutAt = charIn + holdSec // 整体上飘淡出开始
  const objectiveAt = fadeOutAt + 0.8 // 目标提示浮现

  return (
    <div className="pointer-events-none flex flex-col items-center">
      {/* 区域名 */}
      <AnimatePresence>
        <motion.div
          key={`area-${levelId}`}
          className="flex flex-col items-center"
          initial="hidden"
          animate="show"
        >
          <div className="flex overflow-visible">
            {name.split('').map((ch, i) => (
              <motion.span
                key={i}
                variants={{
                  hidden: { opacity: 0, y: 12 },
                  show: {
                    opacity: [0, 1, 1, 0],
                    y: [12, 0, 0, -20],
                    transition: {
                      times: [0, 0.18, 0.82, 1],
                      delay: i * 0.06,
                      duration: fadeOutAt + 0.8 - i * 0.06,
                      ease: EASE_OUT_EXPO,
                    },
                  },
                }}
                className="font-display text-[32px] leading-tight tracking-[0.08em] text-bone-100"
                style={{
                  textShadow: '0 0 24px rgba(255,122,47,0.45), 0 2px 0 rgba(0,0,0,0.6)',
                }}
              >
                {ch}
              </motion.span>
            ))}
          </div>
          {/* 副标题 + 烬金线 120px */}
          <motion.div
            variants={{
              hidden: { opacity: 0 },
              show: {
                opacity: [0, 1, 1, 0],
                y: [4, 0, 0, -20],
                transition: {
                  times: [0, 0.15, 0.8, 1],
                  delay: 0.2,
                  duration: fadeOutAt + 0.6,
                },
              },
            }}
            className="mt-1 flex flex-col items-center gap-1.5"
          >
            <span className="font-serif text-xs tracking-[0.4em] text-ash-400">{level.subtitle}</span>
            <div className="h-px w-[120px]" style={{ background: 'linear-gradient(90deg, transparent, #FFB84D, transparent)' }} />
          </motion.div>
        </motion.div>
      </AnimatePresence>

      {/* 目标提示:区域名消失后浮现,4s 后隐去 */}
      <motion.div
        key={`obj-${levelId}`}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: [0, 1, 1, 0], y: [6, 0, 0, 0] }}
        transition={{
          delay: objectiveAt,
          duration: 4.6,
          times: [0, 0.09, 0.87, 1],
          ease: 'easeOut',
        }}
        className="mt-3 flex items-center gap-1.5"
      >
        <Check className="h-3 w-3 text-ember-300" strokeWidth={2} />
        <span className="font-serif text-sm text-ash-400">{objective}</span>
      </motion.div>
    </div>
  )
}
