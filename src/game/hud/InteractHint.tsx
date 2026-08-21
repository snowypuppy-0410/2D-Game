import { motion, AnimatePresence } from 'framer-motion'
import { useGameStore } from '../state/gameStore'

/**
 * 交互提示(hud.md §7,DOM 版):F 键帽(骨白描边)+ 动作文字,
 * 1.5s 呼吸浮动 ±4px。世界内跟锚版本由引擎 Canvas 绘制,
 * 此处以底部居中 DOM 提示呈现 store 中的 interactHint。
 */
export default function InteractHint() {
  const hint = useGameStore((s) => s.flags.interactHint)

  return (
    <AnimatePresence>
      {hint && (
        <motion.div
          key={hint}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 4 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="absolute bottom-[130px] left-0 right-0 flex justify-center"
        >
          <div className="hud-breathe flex items-center gap-2 rounded border border-bone-100/25 bg-night-950/85 px-3 py-1.5">
            <kbd>F</kbd>
            <span className="font-serif text-sm text-bone-100">{hint}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
