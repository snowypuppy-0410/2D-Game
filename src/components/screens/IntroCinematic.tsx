import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { assetUrl } from '@/lib/assetUrl'
import ScreenFrame from '@/components/ScreenFrame'
import { useScreenStore } from '@/store/screenStore'
import { setBGM, playSFX } from '@/game/engine/audio'
import { useTypewriter } from './useTypewriter'

/**
 * 开场过场(intro.md):4 幅画卷 Ken Burns + 打字机旁白 + 可跳过。
 * 阶段:'act' 四幕 → 'dim' 画卷压暗 → 'title' 幕名字卡 → 'slit' 睁眼亮缝 → GAME。
 * 交互:点击 = 补全当前旁白 / 再点 = 下一幕;「跳过 ▸」或 Esc = 直接进入转场。
 */

interface Act {
  img: string
  text: string
  /** Ken Burns 该幕时长(秒) */
  dur: number
}

const ACTS: Act[] = [
  {
    img: assetUrl('/intro-panel-1.png'),
    text: '百年前，太阳熄灭了。没有预言，没有征兆。长夜自此笼罩大地，寒冷与黑暗成了唯一的永恒。',
    dur: 12,
  },
  {
    img: assetUrl('/intro-panel-2.png'),
    text: '人类围聚在最后的火光旁，以体温喂养薪火。执火者一族，世代守护着烽火塔，守着人类最后的黎明。',
    dur: 12,
  },
  {
    img: assetUrl('/intro-panel-3.png'),
    text: '直到永夜教团踏碎雪原。他们说，光是谎言，黑暗才是归宿。三名灭烬使徒，正在掐灭大地最后的火焰。',
    dur: 12,
  },
  {
    img: assetUrl('/intro-panel-4.png'),
    text: '族人尽殁的那一夜，她从灰烬里捡起了那柄残剑。——剑身仍有余温。她叫烬。她要亲手，把黎明讨回来。',
    dur: 14,
  },
]

type Phase = 'act' | 'dim' | 'title' | 'slit' | 'done'

const TITLE_TEXT = '第一幕 · 灰烬荒原'

export default function IntroCinematic() {
  const setScreen = useScreenStore((s) => s.setScreen)
  const levelId = useScreenStore((s) => s.levelId)
  const [phase, setPhase] = useState<Phase>('act')
  const [act, setAct] = useState(0)
  const [blackout, setBlackout] = useState(false) // 过幕黑场
  const timers = useRef<number[]>([])

  const { shown, done, complete } = useTypewriter(
    ACTS[act].text,
    phase === 'act' && !blackout,
    45,
  )

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms))
  }, [])
  useEffect(() => {
    const bag = timers.current
    return () => bag.forEach((t) => window.clearTimeout(t))
  }, [])

  // 进入过场:叙事版 BGM
  useEffect(() => {
    setBGM('intro')
  }, [])

  // 点题转场:压暗 → 幕名 → 亮缝 → 进入游戏
  const startOutro = useCallback(() => {
    setPhase((p) => (p === 'act' ? 'dim' : p))
  }, [])

  useEffect(() => {
    if (phase === 'dim') {
      // 第 4 幅画卷压暗(1.2s)→ 全黑 → 幕名
      later(() => setPhase('title'), 1400)
    } else if (phase === 'title') {
      playSFX('ui-confirm')
      later(() => setPhase('slit'), 2400)
    } else if (phase === 'slit') {
      later(() => {
        setPhase('done')
        setBGM(levelId)
        setScreen('GAME')
      }, 1100)
    }
  }, [phase, later, levelId, setScreen])

  // 过幕:黑场 0.7s 后切下一幅
  const nextAct = useCallback(() => {
    if (act >= ACTS.length - 1) {
      startOutro()
      return
    }
    setBlackout(true)
    later(() => {
      setAct((a) => a + 1)
      setBlackout(false)
    }, 700)
  }, [act, later, startOutro])

  // 旁白显示完毕 → 停留 2s 自动过幕
  useEffect(() => {
    if (phase !== 'act' || !done) return
    const t = window.setTimeout(nextAct, 2000)
    return () => window.clearTimeout(t)
  }, [done, phase, nextAct])

  // 点击:未显示完 = 补全;已完 = 立即过幕
  const onTap = useCallback(() => {
    if (phase !== 'act') return
    if (!done) complete()
    else nextAct()
  }, [phase, done, complete, nextAct])

  // Esc 跳过(0.4s 黑场 → 转场)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') startOutro()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [startOutro])

  const dir = act % 2 === 0 ? 1 : -1 // Ken Burns 方向交替

  return (
    <div
      className="absolute inset-0 cursor-pointer select-none bg-night-950"
      onClick={onTap}
      role="presentation"
    >
      {/* 画卷层 */}
      <AnimatePresence>
        {phase !== 'done' && (
          <motion.div key="stage" className="absolute inset-0 overflow-hidden">
            <AnimatePresence mode="popLayout">
              <motion.img
                key={act}
                src={ACTS[act].img}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-cover"
                initial={{ opacity: 0, scale: 1, x: -20 * dir, filter: 'blur(6px)' }}
                animate={{
                  opacity: blackout ? 0 : 1,
                  scale: 1.06,
                  x: 20 * dir,
                  filter: blackout ? 'blur(6px)' : 'blur(0px)',
                }}
                exit={{ opacity: 0 }}
                transition={{
                  opacity: { duration: blackout ? 0.7 : 1.0 },
                  filter: { duration: 0.8 },
                  scale: { duration: ACTS[act].dur, ease: 'linear' },
                  x: { duration: ACTS[act].dur, ease: 'linear' },
                }}
              />
            </AnimatePresence>
            {/* 画卷压暗(转场 §3-1:只剩剑身橘光,径向 mask 收缩) */}
            <motion.div
              className="absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: phase === 'act' ? 0 : 1 }}
              transition={{ duration: 1.2 }}
              style={{
                background:
                  'radial-gradient(circle at 50% 62%, transparent 6%, rgba(11,7,20,.96) 34%, #0B0714 60%)',
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* 电影遮幅:上下 12vh,进场展开 0.8s */}
      <motion.div
        className="absolute left-0 top-0 z-10 w-full bg-black"
        initial={{ height: 0 }}
        animate={{ height: '12vh' }}
        transition={{ duration: 0.8, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute bottom-0 left-0 z-10 w-full bg-black"
        initial={{ height: 0 }}
        animate={{ height: '12vh' }}
        transition={{ duration: 0.8, ease: 'easeInOut' }}
      />

      {/* 旁白框:底部居中,打字机 */}
      {phase === 'act' && (
        <div className="absolute bottom-[14vh] left-1/2 z-20 w-full max-w-[720px] -translate-x-1/2 px-6">
          <div
            className="rounded-lg px-7 py-5"
            style={{ background: 'rgba(11,7,20,.55)', backdropFilter: 'blur(6px)' }}
          >
            <p className="min-h-[3.4em] font-serif text-lg leading-[1.9] text-bone-100">
              {shown}
              {!done && <span className="animate-caret-blink text-ember-300">▏</span>}
            </p>
          </div>
        </div>
      )}

      {/* 跳过按钮:右下 */}
      {phase === 'act' && (
        <motion.button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            startOutro()
          }}
          whileHover={{ x: 4 }}
          className="group absolute bottom-[13.5vh] right-8 z-20 font-serif text-sm text-ash-400 transition-colors hover:text-ember-500"
        >
          跳过{' '}
          <motion.span
            className="inline-block"
            animate={{ opacity: [1, 0.2, 1] }}
            transition={{ duration: 1.6, repeat: Infinity }}
          >
            ▸
          </motion.span>
        </motion.button>
      )}

      {/* 幕名字卡:第一幕 · 灰烬荒原(字符级淡入 stagger 80ms) */}
      {(phase === 'title' || phase === 'slit') && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black">
          {phase === 'title' && (
            <h2 className="font-display text-5xl tracking-[0.12em] text-ember-500 title-glow">
              {Array.from(TITLE_TEXT).map((c, i) => (
                <motion.span
                  key={i}
                  className="inline-block"
                  initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{ delay: 0.2 + i * 0.08, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                >
                  {c === ' ' ? ' ' : c}
                </motion.span>
              ))}
            </h2>
          )}
          {/* 睁眼亮缝:黑场收拢为水平亮缝 → 上下展开露出游戏首帧 */}
          {phase === 'slit' && (
            <>
              <motion.div
                className="absolute left-0 top-0 w-full bg-black"
                initial={{ height: '50%' }}
                animate={{ height: 0 }}
                transition={{ delay: 0.45, duration: 0.6, ease: 'easeInOut' }}
              />
              <motion.div
                className="absolute bottom-0 left-0 w-full bg-black"
                initial={{ height: '50%' }}
                animate={{ height: 0 }}
                transition={{ delay: 0.45, duration: 0.6, ease: 'easeInOut' }}
              />
              <motion.div
                className="absolute left-0 top-1/2 h-px w-full"
                style={{
                  background:
                    'linear-gradient(90deg, transparent, rgba(255,184,77,.9) 50%, transparent)',
                }}
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: [0, 1, 1], opacity: [0, 1, 0] }}
                transition={{ duration: 1.0, times: [0, 0.45, 1] }}
              />
            </>
          )}
        </div>
      )}

      <ScreenFrame />
    </div>
  )
}
