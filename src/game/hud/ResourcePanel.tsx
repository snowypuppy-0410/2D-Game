import { useEffect, useRef, useState } from 'react'
import type { ReactNode, CSSProperties } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Flame, Waves, Sword } from 'lucide-react'
import { useGameStore } from '../state/gameStore'
import { useGhostBar, useDeltaWatcher } from './hooks'

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as [number, number, number, number]

/** 烬技消耗(Player.ts):Q 燃刃 40 / E 烬浪斩 25 */
const SKILL_Q_COST = 40
const SKILL_E_COST = 25

interface HealFloat {
  id: number
  amount: number
}

/** 头像框:64×64 圆角菱形(45°),烬金描边;燃刃时 conic 火焰旋转(hud.md §2) */
function Avatar({ burnBlade }: { burnBlade: boolean }) {
  return (
    <div className="relative h-16 w-16 shrink-0">
      {/* 燃刃火焰环 */}
      {burnBlade && (
        <div className="hud-burnblade-ring absolute -inset-[3px] rounded-[10px] opacity-90" />
      )}
      <div
        className="absolute inset-0 overflow-hidden rounded-lg border bg-night-950/85"
        style={{ borderColor: burnBlade ? '#FFB84D' : 'rgba(255,184,77,0.55)' }}
      >
        {/* 程序化头像:夜色中执剑的执火者剪影(无精灵图资源,见 ENGINE_CONTRACT §5) */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 72%, rgba(255,122,47,0.5) 0%, rgba(232,70,43,0.18) 38%, transparent 70%), linear-gradient(180deg, #1E1638 0%, #0B0714 100%)',
          }}
        />
        <Sword
          className="absolute left-1/2 top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rotate-45 text-ember-500"
          strokeWidth={1.6}
          style={{ filter: 'drop-shadow(0 0 5px rgba(255,122,47,0.85))' }}
        />
        <div
          className="absolute bottom-1 left-1/2 h-2.5 w-6 -translate-x-1/2 rounded-full"
          style={{ background: 'radial-gradient(ellipse, rgba(255,184,77,0.65), transparent 70%)' }}
        />
      </div>
      {/* 菱形外饰(45° 旋转方框) */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[70px] w-[70px] -translate-x-1/2 -translate-y-1/2 rotate-45 border"
        style={{ borderColor: 'rgba(255,184,77,0.35)' }}
      />
    </div>
  )
}

/** 通用条形容器 */
function BarShell({
  width,
  height,
  children,
  className = '',
  style,
}: {
  width: number
  height: number
  children: ReactNode
  className?: string
  style?: CSSProperties
}) {
  return (
    <div
      className={`relative overflow-hidden border bg-night-950/75 ${className}`}
      style={{ width, height, borderColor: 'rgba(237,230,214,0.25)', ...style }}
    >
      {children}
    </div>
  )
}

/** 技能键帽图标:烬力不足 40% 灰;施放时白闪放大 1.15(150ms) */
function SkillIcon({
  hotkey,
  cost,
  ember,
  flashKey,
  icon,
  name,
}: {
  hotkey: string
  name: string
  cost: number
  ember: number
  flashKey: number
  icon: ReactNode
}) {
  const ready = ember >= cost
  return (
    <div className="flex flex-col items-center gap-0.5">
      <motion.div
        key={flashKey}
        initial={flashKey > 0 ? { scale: 1.15, filter: 'brightness(2.4)' } : false}
        animate={{ scale: 1, filter: 'brightness(1)' }}
        transition={{ duration: 0.15, ease: 'easeOut' }}
        className="flex h-6 w-6 items-center justify-center rounded-sm border"
        style={{
          borderColor: ready ? 'rgba(255,184,77,0.8)' : 'rgba(237,230,214,0.25)',
          background: ready ? 'rgba(255,122,47,0.18)' : 'rgba(11,7,20,0.75)',
          color: ready ? '#FFB84D' : '#8B8598',
          opacity: ready ? 1 : 0.4,
          boxShadow: ready ? '0 0 8px rgba(255,122,47,0.5)' : 'none',
          transition: 'opacity 200ms, box-shadow 200ms, border-color 200ms',
        }}
      >
        {icon}
      </motion.div>
      <span
        className="whitespace-nowrap font-serif text-[9px] leading-none"
        style={{ color: ready ? '#EDE6D6' : '#8B8598', opacity: ready ? 0.9 : 0.4 }}
      >
        {hotkey} · {name}
      </span>
    </div>
  )
}

/**
 * 左上资源区(hud.md §2):头像 / HP(幽灵白条)/ 体力 / 烬力 + Q·E 烬技图标。
 * 进场 stagger 由父级 variants 驱动(头像 0ms → HP 100ms → 体力 180ms → 烬力 260ms)。
 */
export default function ResourcePanel() {
  const hp = useGameStore((s) => s.hp)
  const maxHp = useGameStore((s) => s.maxHp)
  const stamina = useGameStore((s) => s.stamina)
  const maxStamina = useGameStore((s) => s.maxStamina)
  const ember = useGameStore((s) => s.ember)
  const maxEmber = useGameStore((s) => s.maxEmber)
  const burnBlade = useGameStore((s) => s.flags.burnBlade)

  const lowHp = maxHp > 0 && hp / maxHp < 0.25 && hp > 0

  // HP 幽灵白条:0.6s 延迟,500ms ease-out 回缩
  const hpGhost = useGhostBar(hp, 600, 500)

  // 治疗演出:烬金扫光 + 绿色 +N 浮字
  const [healFloats, setHealFloats] = useState<HealFloat[]>([])
  const [healSweepKey, setHealSweepKey] = useState(0)
  const healIdRef = useRef(0)
  useDeltaWatcher(hp, {
    onRise: (delta) => {
      setHealSweepKey((k) => k + 1)
      const id = ++healIdRef.current
      setHealFloats((list) => [...list.slice(-3), { id, amount: Math.round(delta) }])
      window.setTimeout(() => {
        setHealFloats((list) => list.filter((f) => f.id !== id))
      }, 900)
    },
  })

  // 体力耗尽:边框闪红 2 次
  const [staminaFlashKey, setStaminaFlashKey] = useState(0)
  const prevStaminaRef = useRef(stamina)
  useEffect(() => {
    if (prevStaminaRef.current > 0 && stamina <= 0) setStaminaFlashKey((k) => k + 1)
    prevStaminaRef.current = stamina
  }, [stamina])

  // 烬技施放侦测:烬力一次性大额扣减 → 对应图标白闪
  const [qFlash, setQFlash] = useState(0)
  const [eFlash, setEFlash] = useState(0)
  useDeltaWatcher(ember, {
    onDrop: (delta) => {
      if (delta >= SKILL_Q_COST - 5) setQFlash((k) => k + 1)
      else if (delta >= SKILL_E_COST - 5) setEFlash((k) => k + 1)
    },
  })

  const item = {
    hidden: { opacity: 0, x: -60 },
    show: (i: number) => ({
      opacity: 1,
      x: 0,
      transition: { delay: i * 0.08 + 0.02, duration: 0.5, ease: EASE_OUT_EXPO },
    }),
  }

  const hpPct = maxHp > 0 ? (hp / maxHp) * 100 : 0
  const ghostPct = maxHp > 0 ? (hpGhost.ghost / maxHp) * 100 : 0
  const stPct = maxStamina > 0 ? (stamina / maxStamina) * 100 : 0
  const emPct = maxEmber > 0 ? (ember / maxEmber) * 100 : 0

  return (
    <div className="flex items-start gap-3">
      <motion.div variants={item} custom={0} initial="hidden" animate="show">
        <Avatar burnBlade={burnBlade} />
      </motion.div>

      <div className="flex flex-col gap-[7px] pt-0.5">
        {/* HP 条 240×16:烬橙渐变 + 幽灵白条延迟回缩 */}
        <motion.div variants={item} custom={1} initial="hidden" animate="show" className="relative">
          <BarShell
            width={240}
            height={16}
            className={lowHp ? 'hud-lowhp-pulse' : ''}
            style={{ borderColor: lowHp ? 'rgba(232,70,43,0.8)' : 'rgba(237,230,214,0.3)' }}
          >
            {/* 幽灵白条(受伤残影) */}
            <div
              className="absolute inset-y-0 left-0"
              style={{
                width: `${ghostPct}%`,
                background: 'rgba(245,242,234,0.6)',
                transition: hpGhost.shrinking ? `width ${hpGhost.shrinkMs}ms ease-out` : 'none',
              }}
            />
            {/* 当前 HP:80ms 内跟到 */}
            <div
              className="absolute inset-y-0 left-0"
              style={{
                width: `${hpPct}%`,
                background: 'linear-gradient(90deg, #E8462B 0%, #FF7A2F 100%)',
                transition: 'width 80ms linear',
              }}
            />
            {/* 治疗烬金扫光 */}
            {healSweepKey > 0 && (
              <div key={healSweepKey} className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="hud-heal-sweep absolute inset-y-0 w-1/2" />
              </div>
            )}
            {/* 高光 */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[45%] bg-white/10" />
          </BarShell>
          {/* 治疗 +N 浮字(条右侧浮起) */}
          <div className="pointer-events-none absolute -right-1 top-0">
            <AnimatePresence>
              {healFloats.map((f) => (
                <motion.span
                  key={f.id}
                  initial={{ opacity: 0, y: 2 }}
                  animate={{ opacity: 1, y: -14 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5, ease: 'easeOut' }}
                  className="absolute right-0 whitespace-nowrap font-cinzel text-xs font-bold"
                  style={{ color: '#A8C256', textShadow: '0 0 6px rgba(168,194,86,0.6)' }}
                >
                  +{f.amount}
                </motion.span>
              ))}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* 体力条 200×8:绿金 */}
        <motion.div variants={item} custom={2} initial="hidden" animate="show">
          <BarShell
            key={staminaFlashKey}
            width={200}
            height={8}
            className={staminaFlashKey > 0 ? 'hud-stamina-flash' : ''}
          >
            <div
              className="absolute inset-y-0 left-0"
              style={{
                width: `${stPct}%`,
                background: 'linear-gradient(90deg, #7E9440 0%, #A8C256 100%)',
                transition: 'width 90ms linear',
              }}
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-white/10" />
          </BarShell>
        </motion.div>

        {/* 烬力条 200×8 + Q/E 技能图标 */}
        <motion.div variants={item} custom={3} initial="hidden" animate="show" className="flex items-center gap-2">
          <BarShell width={200} height={8}>
            <div
              className={`absolute inset-y-0 left-0 ${ember > 0 ? 'hud-ember-flow' : ''}`}
              style={{ width: `${emPct}%`, transition: 'width 120ms linear' }}
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-white/10" />
          </BarShell>
          <div className="flex items-start gap-1.5">
            <SkillIcon
              hotkey="Q"
              name="燃刃"
              cost={SKILL_Q_COST}
              ember={ember}
              flashKey={qFlash}
              icon={<Flame className="h-3.5 w-3.5" strokeWidth={1.8} />}
            />
            <SkillIcon
              hotkey="E"
              name="烬浪"
              cost={SKILL_E_COST}
              ember={ember}
              flashKey={eFlash}
              icon={<Waves className="h-3.5 w-3.5" strokeWidth={1.8} />}
            />
          </div>
        </motion.div>
      </div>
    </div>
  )
}
