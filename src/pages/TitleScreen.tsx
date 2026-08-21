import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { motion, AnimatePresence } from 'framer-motion'
import gsap from 'gsap'
import { Volume2, VolumeX, Lock } from 'lucide-react'
import EmberParticles from '@/components/EmberParticles'
import EmberButton from '@/components/EmberButton'
import ScreenFrame from '@/components/ScreenFrame'
import { useScreenStore, hasProgress } from '@/store/screenStore'
import { useSettingsStore } from '@/store/settingsStore'
import { setBGM, playSFX, unlockAudio } from '@/game/engine/audio'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { assetUrl } from '@/lib/assetUrl'

/* ------------------------------------------------------------------ */
/* 背景层(GSAP 隔离组件):keyart 呼吸 + 鼠标视差                       */
/* ------------------------------------------------------------------ */
function TitleBackground() {
  const wrapRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const img = imgRef.current
    const wrap = wrapRef.current
    if (!img || !wrap) return
    // 入场:opacity 0 / scale 1.08 → 1,1.6s;随后 12s 呼吸 yoyo(home.md §4)
    const intro = gsap.fromTo(
      img,
      { opacity: 0, scale: 1.08 },
      {
        opacity: 1,
        scale: 1,
        duration: 1.6,
        ease: 'power2.out',
        onComplete: () => {
          gsap.to(img, { scale: 1.03, duration: 12, yoyo: true, repeat: -1, ease: 'sine.inOut' })
        },
      },
    )
    // 鼠标视差:底图反向 ±10px,lerp 0.06(quickTo)
    const qx = gsap.quickTo(img, 'x', { duration: 0.6, ease: 'power2.out' })
    const qy = gsap.quickTo(img, 'y', { duration: 0.6, ease: 'power2.out' })
    const onMove = (e: MouseEvent) => {
      const nx = e.clientX / window.innerWidth - 0.5
      const ny = e.clientY / window.innerHeight - 0.5
      qx(-nx * 20)
      qy(-ny * 20)
    }
    window.addEventListener('mousemove', onMove)
    return () => {
      intro.kill()
      gsap.killTweensOf(img)
      window.removeEventListener('mousemove', onMove)
    }
  }, [])

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden">
      <img
        ref={imgRef}
        src={assetUrl('/title-keyart.png')}
        alt=""
        className="h-full w-full object-cover"
        style={{ opacity: 0, willChange: 'transform, opacity' }}
        draggable={false}
      />
      {/* 可读性渐变(home.md §2.1) */}
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(180deg, rgba(11,7,20,.25), rgba(11,7,20,.78) 85%)' }}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 主标题:四字逐字入场 + 落定余烬迸溅(Framer Motion,UI 层)            */
/* ------------------------------------------------------------------ */
const TITLE_CHARS = ['烬', '夜', '之', '刃']

function CharBurst({ delay }: { delay: number }) {
  // 落定瞬间 6 颗余烬:上升 40px 后 0.5s 消散
  return (
    <span className="pointer-events-none absolute -bottom-1 left-1/2">
      {Array.from({ length: 6 }).map((_, i) => (
        <motion.span
          key={i}
          className="absolute h-1 w-1 rounded-full"
          style={{ background: i % 2 ? '#FFB84D' : '#FF7A2F' }}
          initial={{ opacity: 0, x: 0, y: 0 }}
          animate={{
            opacity: [0, 1, 0],
            x: (i - 2.5) * 9,
            y: -40 - (i % 3) * 8,
          }}
          transition={{ delay, duration: 0.5, ease: 'easeOut' }}
        />
      ))}
    </span>
  )
}

function TitleGroup() {
  return (
    <div className="absolute left-[10%] top-[18%] max-md:left-1/2 max-md:-translate-x-1/2 max-md:text-center">
      <h1 className="font-display text-[120px] leading-none tracking-[0.08em] text-bone-100 title-glow max-md:text-[72px]">
        {TITLE_CHARS.map((c, i) => {
          const landAt = 0.4 + i * 0.12 + 0.9
          return (
            <motion.span
              key={c}
              className="relative inline-block"
              initial={{ opacity: 0, y: 30, rotate: 4, filter: 'blur(8px)' }}
              animate={{ opacity: 1, y: 0, rotate: 0, filter: 'blur(0px)' }}
              transition={{ delay: 0.4 + i * 0.12, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            >
              {c}
              <CharBurst delay={landAt} />
            </motion.span>
          )
        })}
      </h1>
      <motion.p
        className="mt-3 font-cinzel text-2xl tracking-[0.55em] text-ember-500/80 max-md:text-lg"
        initial={{ opacity: 0, letterSpacing: '0.1em' }}
        animate={{ opacity: 1, letterSpacing: '0.55em' }}
        transition={{ delay: 1.2, duration: 1.2 }}
      >
        EMBERBLADE
      </motion.p>
      <motion.div
        className="mt-5 h-px bg-ember-300/80 max-md:mx-auto"
        initial={{ width: 0 }}
        animate={{ width: 48 }}
        transition={{ delay: 1.5, duration: 0.6 }}
      />
      <motion.p
        className="mt-3 text-base text-ash-400"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.5, duration: 0.8 }}
      >
        长夜将尽，以身为薪
      </motion.p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 设置 Modal(home.md §3.1)                                           */
/* ------------------------------------------------------------------ */
function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSettingsStore()
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="border-bone-100/15 bg-night-950/95 text-bone-100 backdrop-blur-md sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl tracking-[0.1em] text-bone-100 title-glow">设 置</DialogTitle>
        </DialogHeader>
        <div className="space-y-5 py-2 text-sm">
          <label className="block">
            <span className="mb-2 flex justify-between text-ash-400">
              音乐音量 <span className="font-cinzel text-ember-300">{s.musicVolume}</span>
            </span>
            <Slider value={[s.musicVolume]} max={100} step={1} onValueChange={([v]) => s.set({ musicVolume: v })} />
          </label>
          <label className="block">
            <span className="mb-2 flex justify-between text-ash-400">
              音效音量 <span className="font-cinzel text-ember-300">{s.sfxVolume}</span>
            </span>
            <Slider value={[s.sfxVolume]} max={100} step={1} onValueChange={([v]) => s.set({ sfxVolume: v })} />
          </label>
          <div className="flex items-center justify-between">
            <span className="text-ash-400">屏幕震动</span>
            <Switch checked={s.screenShake} onCheckedChange={(v) => s.set({ screenShake: v })} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-ash-400">光标特效</span>
            <Switch checked={s.cursorFx} onCheckedChange={(v) => s.set({ cursorFx: v })} />
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-ash-400">
              困难难度
              {!s.hardUnlocked && (
                <span className="flex items-center gap-1 text-xs text-ash-400/70">
                  <Lock size={12} /> 通关后解锁
                </span>
              )}
            </span>
            <Switch
              checked={s.difficulty === 'hard'}
              disabled={!s.hardUnlocked}
              onCheckedChange={(v) => s.set({ difficulty: v ? 'hard' : 'normal' })}
            />
          </div>
          <p className="-mt-3 text-[11px] leading-5 text-ash-400/75">
            困难模式：敌人生命 +30%、伤害 +40%、攻击冷却缩短 25%。精英敌人的强化会与这些倍率叠加。
          </p>
          <button
            type="button"
            onClick={() => s.resetDefaults()}
            className="pt-2 text-ash-400 transition-colors hover:text-ember-500"
          >
            恢复默认
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* 关卡选择 Modal(home.md §3.2)                                       */
/* ------------------------------------------------------------------ */
const LEVEL_CARDS = [
  { id: 'l1', num: 'I', name: '灰烬荒原', sub: '泥与火', img: assetUrl('/bg-l1-mid.png') },
  { id: 'l2', num: 'II', name: '锈蚀铁城', sub: '齿轮与雨', img: assetUrl('/bg-l2-mid.png') },
  { id: 'l3', num: 'III', name: '永夜王宫', sub: '王座与夜', img: assetUrl('/bg-l3-mid.png') },
]

function LevelSelectModal({
  open,
  onClose,
  onPick,
}: {
  open: boolean
  onClose: () => void
  onPick: (levelId: string) => void
}) {
  const unlocked = useScreenStore((s) => s.unlockedLevel)
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="border-bone-100/15 bg-night-950/95 text-bone-100 backdrop-blur-md sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl tracking-[0.1em] title-glow">关 卡 选 择</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-4 py-2 max-md:grid-cols-1">
          {LEVEL_CARDS.map((card, i) => {
            const locked = i + 1 > unlocked
            return (
              <motion.button
                key={card.id}
                type="button"
                disabled={locked}
                onClick={() => onPick(card.id)}
                whileHover={locked ? undefined : { y: -6 }}
                transition={{ duration: 0.3 }}
                className="group relative aspect-video overflow-hidden border border-bone-100/15 text-left"
              >
                <img
                  src={card.img}
                  alt={card.name}
                  className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.06] ${
                    locked ? 'grayscale-[80%]' : ''
                  }`}
                  draggable={false}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-night-950/90 via-transparent" />
                {/* hover 烬橙扫光 */}
                <span className="pointer-events-none absolute inset-0 border border-ember-500/0 transition-colors duration-300 group-hover:border-ember-500/70" />
                <div className="absolute bottom-2 left-3">
                  <div className="font-cinzel text-2xl text-ember-300">{card.num}</div>
                  <div className="font-serif text-lg font-semibold">{card.name}</div>
                  <div className="text-xs text-ash-400">{card.sub}</div>
                </div>
                {locked && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-night-950/60">
                    <Lock className="text-ash-400" size={22} />
                    <span className="px-3 text-center text-xs text-ash-400">击败前一关的使徒以解锁</span>
                  </div>
                )}
              </motion.button>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* 操作说明 Modal(home.md §3.3,键位与 combat.md §2 一致)               */
/* ------------------------------------------------------------------ */
const CONTROLS: Array<[string, string[]]> = [
  ['移动', ['A', 'D', '←', '→']],
  ['跳跃', ['Space', 'K']],
  ['轻击', ['J']],
  ['向上斩', ['W/↑', 'J']],
  ['重击（可蓄力）', ['U']],
  ['翻滚／空中冲刺（无敌）', ['L', 'Shift']],
  ['格挡／弹反', ['I']],
  ['烬技·燃刃', ['Q']],
  ['烬技·烬浪斩', ['E']],
  ['烬药', ['R']],
  ['交互', ['F']],
  ['暂停', ['Esc', 'P']],
]

function ControlsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="border-bone-100/15 bg-night-950/95 text-bone-100 backdrop-blur-md sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl tracking-[0.1em] title-glow">操 作 说 明</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-x-8 gap-y-3 py-2 text-sm">
          {CONTROLS.map(([action, keys]) => (
            <div key={action} className="flex items-center justify-between gap-3">
              <span className="text-ash-400">{action}</span>
              <span className="flex gap-1">
                {keys.map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </span>
            </div>
          ))}
        </div>
        <p className="text-xs text-ash-400/70">支持手柄(实验性)</p>
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ */
/* 标题屏主组件                                                        */
/* ------------------------------------------------------------------ */
type ModalKind = 'settings' | 'levels' | 'controls' | null

const MENU = ['开始游戏', '继续', '关卡选择', '设置', '操作说明'] as const

export default function TitleScreen() {
  const navigate = useNavigate()
  const { startLevel, unlockedLevel, setScreen } = useScreenStore()
  const { muted, toggleMute } = useSettingsStore()
  const [modal, setModal] = useState<ModalKind>(null)
  const [selected, setSelected] = useState(0)
  const canContinue = hasProgress()

  useEffect(() => {
    setScreen('TITLE')
  }, [setScreen])

  // 首次任意键按下 → 解锁 Web Audio + 标题 BGM(home.md §5/§7)
  useEffect(() => {
    const unlock = () => {
      unlockAudio()
      setBGM('title')
      window.removeEventListener('keydown', unlock)
      window.removeEventListener('pointerdown', unlock)
    }
    window.addEventListener('keydown', unlock)
    window.addEventListener('pointerdown', unlock)
    return () => {
      window.removeEventListener('keydown', unlock)
      window.removeEventListener('pointerdown', unlock)
    }
  }, [])

  const enterGame = useCallback(
    (levelId: string, withIntro: boolean) => {
      playSFX('ui-confirm')
      startLevel(levelId, withIntro)
      navigate('/game')
    },
    [startLevel, navigate],
  )

  const activate = useCallback(
    (idx: number) => {
      switch (idx) {
        case 0:
          enterGame('l1', true)
          break
        case 1:
          if (canContinue) enterGame(`l${unlockedLevel}`, false)
          break
        case 2:
          setModal('levels')
          break
        case 3:
          setModal('settings')
          break
        case 4:
          setModal('controls')
          break
      }
    },
    [enterGame, canContinue, unlockedLevel],
  )

  // 键盘导航:↑/↓ 选择,Enter 确认,Esc 关闭 Modal(home.md §5)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModal(null)
        return
      }
      if (modal) return
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        playSFX('ui-hover')
        setSelected((s) => (s + (e.key === 'ArrowDown' ? 1 : -1) + MENU.length) % MENU.length)
      } else if (e.key === 'Enter') {
        activate(selected)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modal, selected, activate])

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-night-950">
      <TitleBackground />
      <EmberParticles count={80} ashCount={12} />
      <TitleGroup />

      {/* 主菜单(top 58%,垂直间距 14px) */}
      <div className="absolute left-1/2 top-[58%] flex -translate-x-1/2 flex-col items-center gap-[14px]">
        {MENU.map((label, i) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.6 + i * 0.1, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <EmberButton
              active={selected === i}
              disabled={i === 1 && !canContinue}
              onHover={() => {
                setSelected(i)
                playSFX('ui-hover')
              }}
              onClick={() => activate(i)}
              className={i === 0 ? 'animate-ember-glow border-ember-500/40' : ''}
            >
              {label}
            </EmberButton>
          </motion.div>
        ))}
        {/* 菜单底部烬橙光带 */}
        <motion.div
          className="mt-2 h-px w-[240px]"
          style={{ background: 'linear-gradient(90deg, transparent, rgba(255,122,47,.7), transparent)' }}
          animate={{ opacity: [0.3, 0.8, 0.3] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>

      {/* 左下版本 / 右下音量 */}
      <div className="absolute bottom-5 left-6 z-10 text-xs text-ash-400">v1.0 · 推荐使用键盘体验</div>
      <motion.button
        type="button"
        aria-label="静音切换"
        onClick={() => toggleMute()}
        whileTap={{ rotate: 180 }}
        className="absolute bottom-5 right-6 z-10 text-ash-400 transition-[filter] hover:text-ember-300 hover:drop-shadow-[0_0_8px_rgba(255,184,77,.8)]"
      >
        {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
      </motion.button>

      <AnimatePresence>
        {modal === 'settings' && <SettingsModal open onClose={() => setModal(null)} />}
        {modal === 'levels' && (
          <LevelSelectModal
            open
            onClose={() => setModal(null)}
            onPick={(id) => {
              setModal(null)
              enterGame(id, false)
            }}
          />
        )}
        {modal === 'controls' && <ControlsModal open onClose={() => setModal(null)} />}
      </AnimatePresence>

      <ScreenFrame />
    </div>
  )
}
