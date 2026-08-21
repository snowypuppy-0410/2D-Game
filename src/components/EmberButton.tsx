import { forwardRef, useState } from 'react'
import { motion } from 'framer-motion'
import type { ReactNode } from 'react'

/**
 * EmberButton(design.md §5.4 / home.md §2.3)
 * 主菜单按钮:骨白描边 → hover 描边点燃(烬橙渐变扫过)、字符逐个点亮、
 * 左侧 ✦ 滑入、按下缩放 0.96。Framer Motion 驱动(UI 交互层,不混 GSAP)。
 */
interface EmberButtonProps {
  children: string
  onClick?: () => void
  onHover?: () => void
  disabled?: boolean
  /** 选中态(键盘导航同步):左移 ✦ 点亮 */
  active?: boolean
  className?: string
  icon?: ReactNode
}

const EmberButton = forwardRef<HTMLButtonElement, EmberButtonProps>(function EmberButton(
  { children, onClick, onHover, disabled = false, active = false, className = '', icon },
  ref,
) {
  const [hover, setHover] = useState(false)
  const lit = hover || active
  const chars = Array.from(children)

  return (
    <motion.button
      ref={ref}
      type="button"
      disabled={disabled}
      onClick={onClick}
      onMouseEnter={() => {
        setHover(true)
        onHover?.()
      }}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      whileTap={{ scale: 0.96 }}
      transition={{ duration: 0.12 }}
      className={`group relative flex min-w-[190px] items-center justify-center border border-bone-100/25 bg-night-950/40 px-8 py-2.5 text-center font-serif text-xl font-semibold tracking-[0.2em] outline-none transition-colors duration-300 ${
        disabled ? 'pointer-events-none opacity-40' : ''
      } ${className}`}
      style={{ overflow: 'hidden' }}
    >
      {/* hover 烬橙渐变扫光(左→右 300ms) */}
      <span
        className="pointer-events-none absolute inset-0 transition-transform duration-300 ease-out"
        style={{
          background: 'linear-gradient(100deg, transparent 0%, rgba(255,122,47,.22) 45%, rgba(255,184,77,.35) 55%, transparent 100%)',
          transform: lit ? 'translateX(0%)' : 'translateX(-101%)',
        }}
      />
      {/* 选中菱形 ✦ */}
      <motion.span
        aria-hidden
        initial={false}
        animate={{ opacity: lit ? 1 : 0, x: lit ? 0 : -8 }}
        transition={{ duration: 0.25 }}
        className="absolute left-4 text-sm text-ember-300"
      >
        ✦
      </motion.span>
      {icon}
      {/* 字符逐个点亮(stagger 30ms) */}
      <span className="relative flex justify-center text-center">
        {chars.map((c, i) => (
          <motion.span
            key={i}
            initial={false}
            animate={{
              color: lit ? '#FF7A2F' : '#EDE6D6',
              textShadow: lit ? '0 0 14px rgba(255,122,47,.6)' : '0 0 0px rgba(255,122,47,0)',
            }}
            transition={{ duration: 0.2, delay: lit ? i * 0.03 : 0 }}
          >
            {c === ' ' ? ' ' : c}
          </motion.span>
        ))}
      </span>
      {/* 余烬微点 */}
      <span className="ember-dot pointer-events-none absolute -right-1 -top-1 h-1.5 w-1.5 rounded-full bg-ember-500 opacity-0 blur-[1px] transition-opacity duration-300 group-hover:animate-pulse group-hover:opacity-100" />
    </motion.button>
  )
})

export default EmberButton
