import { useCallback, useEffect, useState } from 'react'
import type { MutableRefObject } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Lock } from 'lucide-react'
import EmberButton from '@/components/EmberButton'
import EmberParticles from '@/components/EmberParticles'
import { useScreenStore } from '@/store/screenStore'
import { useSettingsStore } from '@/store/settingsStore'
import { useGameStore } from '@/game/state/gameStore'
import { playSFX } from '@/game/engine/audio'
import type { Game } from '@/game/Game'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'

/**
 * 暂停菜单(pause.md):
 * 背板压暗 + Canvas brightness(.6);左侧「暂停/PAUSED」+ 四项菜单;
 * 右侧操作参考卡 + 当前目标;↑↓/Enter 键盘导航,Esc 由 GameScreen 兜底恢复。
 * 「回到薪火龛」带确认弹窗(Boss 战中文案变化);设置 Modal 叠加在暂停层上。
 */

interface PauseMenuProps {
  gameRef: MutableRefObject<Game | null>
  onBackToTitle: () => void
}

/* 操作参考(精简 8 行,键位以 ENGINE_CONTRACT §input 为准) */
const CONTROLS: Array<[string, string]> = [
  ['移动／跳跃', 'A D · Space'],
  ['轻击／重击', 'J · U（蓄力）'],
  ['向上斩', 'W／↑ ＋ J'],
  ['翻滚／空中冲刺（无敌）', 'L／Shift'],
  ['格挡／弹反', 'I'],
  ['烬技·燃刃／烬浪斩', 'Q · E'],
  ['烬药', 'R'],
  ['交互／点燃', 'F'],
  ['暂停', 'Esc／P'],
]

/* 当前目标(按关卡 / Boss 战切换) */
const OBJECTIVES: Record<string, string> = {
  l1: '向东穿过灰烬荒原，找到并点燃烽火塔',
  l2: '穿越锈蚀铁城，夺回被窃的族火',
  l3: '登上永夜王座，向夜之王讨回黎明',
}

type ModalKind = 'settings' | 'shrine' | null

function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useSettingsStore()
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="z-[60] border-bone-100/15 bg-night-950/95 text-bone-100 backdrop-blur-md sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl tracking-[0.1em] text-bone-100 title-glow">
            设 置
          </DialogTitle>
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
            困难模式：敌人生命 +30%、伤害 +40%、攻击冷却缩短 25%；精英强化额外叠加。
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default function PauseMenu({ gameRef, onBackToTitle }: PauseMenuProps) {
  const setScreen = useScreenStore((s) => s.setScreen)
  const levelId = useScreenStore((s) => s.levelId)
  const bossActive = useGameStore((s) => s.flags.bossActive)
  const bossName = useGameStore((s) => s.bossName)
  const [selected, setSelected] = useState(0)
  const [modal, setModal] = useState<ModalKind>(null)

  const resume = useCallback(() => {
    playSFX('ui-confirm')
    setScreen('GAME')
  }, [setScreen])

  const backToShrine = useCallback(() => {
    playSFX('shrine-light')
    gameRef.current?.respawn()
    setModal(null)
    setScreen('GAME')
  }, [gameRef, setScreen])

  // 冻结帧压暗:Canvas brightness(.6),卸载恢复(300ms 过渡)
  useEffect(() => {
    const cv = document.querySelector<HTMLCanvasElement>('canvas.game-canvas')
    if (!cv) return
    cv.style.transition = 'filter 300ms'
    cv.style.filter = 'brightness(.6)'
    return () => {
      cv.style.filter = ''
    }
  }, [])

  const MENU: Array<{ label: string; action: () => void }> = [
    { label: '继 续', action: resume },
    {
      label: bossActive ? '放弃挑战' : '回到薪火龛',
      action: () => {
        playSFX('ui-hover')
        setModal('shrine')
      },
    },
    {
      label: '设 置',
      action: () => {
        playSFX('ui-hover')
        setModal('settings')
      },
    },
    {
      label: '回到标题',
      action: () => {
        playSFX('ui-confirm')
        onBackToTitle()
      },
    },
  ]

  // 键盘:↑↓ 选择,Enter 确认(Esc 恢复由 GameScreen 处理)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // 弹窗打开时:Esc 只关弹窗,拦截冒泡到 GameScreen 的恢复逻辑
      if (modal) {
        if (e.key === 'Escape') {
          e.stopImmediatePropagation()
          setModal(null)
        }
        return
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        playSFX('ui-hover')
        setSelected((s) => (s + (e.key === 'ArrowDown' ? 1 : -1) + MENU.length) % MENU.length)
      } else if (e.key === 'Enter') {
        MENU[selected].action()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal, selected, bossActive])

  const objective = bossActive ? `击败 ${bossName ?? '灭烬使徒'}` : (OBJECTIVES[levelId] ?? OBJECTIVES.l1)

  return (
    <motion.div
      className="absolute inset-0"
      style={{ background: 'rgba(11,7,20,.72)', backdropFilter: 'blur(6px)' }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      {/* 左侧余烬(精简 12 颗) */}
      <div className="absolute bottom-0 left-0 top-0 w-1/3">
        <EmberParticles count={12} ashCount={0} />
      </div>

      {/* 左侧菜单组 */}
      <div className="absolute left-[12%] top-1/2 flex -translate-y-1/2 flex-col items-start gap-4 max-md:left-1/2 max-md:-translate-x-1/2 max-md:items-center">
        <h2 className="font-display text-[64px] leading-none tracking-[0.1em] text-bone-100 title-glow">
          {Array.from('暂停').map((c, i) => (
            <motion.span
              key={c}
              className="inline-block"
              initial={{ opacity: 0, scale: 1.4, filter: 'blur(6px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              transition={{ delay: i * 0.08, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              {c}
            </motion.span>
          ))}
        </h2>
        <motion.p
          className="mb-4 font-cinzel text-base tracking-[0.5em] text-ash-400"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.25, duration: 0.5 }}
        >
          PAUSED
        </motion.p>
        {MENU.map((item, i) => (
          <motion.div
            key={item.label}
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.15 + i * 0.07, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <EmberButton
              active={selected === i}
              onHover={() => {
                setSelected(i)
                playSFX('ui-hover')
              }}
              onClick={item.action}
            >
              {item.label}
            </EmberButton>
          </motion.div>
        ))}
      </div>

      {/* 右侧信息卡:操作参考 + 当前目标(<900px 折叠到菜单下方) */}
      <motion.aside
        className="absolute right-[10%] top-1/2 w-[340px] -translate-y-1/2 rounded-lg border border-ember-300/40 p-5 max-lg:right-[4%] max-md:static max-md:mx-auto max-md:mt-[62vh] max-md:w-[min(92vw,340px)] max-md:translate-y-0"
        style={{ background: 'rgba(20,16,36,.85)' }}
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: 0.2, duration: 0.35 }}
      >
        <h3 className="mb-3 font-serif text-base font-semibold tracking-[0.2em] text-ember-300">
          操作参考
        </h3>
        <div className="grid grid-cols-1 gap-y-2 text-[13px]">
          {CONTROLS.map(([action, keys]) => (
            <div key={action} className="flex items-center justify-between gap-3">
              <span className="text-ash-400">{action}</span>
              <kbd className="font-cinzel text-[11px] text-bone-100">{keys}</kbd>
            </div>
          ))}
        </div>
        <div className="mt-4 space-y-2 rounded border border-ember-500/20 bg-night-950/45 p-3 text-xs leading-5">
          <p className="text-bone-100">
            <kbd className="mr-2 text-ember-300">Q</kbd>
            <span className="text-ember-300">燃刃</span>
            <span className="ml-2 text-ash-400">消耗 40 烬力，8 秒内伤害提升 50%，攻击附加持续燃烧。</span>
          </p>
          <p className="text-bone-100">
            <kbd className="mr-2 text-ember-300">E</kbd>
            <span className="text-ember-300">烬浪斩</span>
            <span className="ml-2 text-ash-400">消耗 25 烬力，释放可穿透敌人的远程火焰剑气。</span>
          </p>
        </div>
        <div className="my-4 h-px bg-bone-100/10" />
        <h3 className="mb-1 font-serif text-base font-semibold tracking-[0.2em] text-ember-300">
          当前目标
        </h3>
        <p className="text-sm leading-6 text-ember-500">「{objective}」</p>
      </motion.aside>

      {/* 确认弹窗:回到薪火龛 */}
      <AnimatePresence>
        {modal === 'shrine' && (
          <motion.div
            className="absolute inset-0 z-50 flex items-center justify-center"
            style={{ background: 'rgba(11,7,20,.5)' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <motion.div
              className="w-[min(92vw,380px)] rounded-lg border border-ember-300/40 bg-night-900/95 p-6 text-center"
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ type: 'spring', damping: 20, stiffness: 300 }}
            >
              <p className="mb-1 font-serif text-lg text-bone-100">
                {bossActive ? '放弃挑战，从首领房外重来？' : '将放弃当前战斗进度？'}
              </p>
              <p className="mb-5 text-xs text-ash-400">从最近的薪火龛重生</p>
              <div className="flex justify-center gap-4">
                <EmberButton onClick={backToShrine}>确 认</EmberButton>
                <EmberButton onClick={() => setModal(null)}>取 消</EmberButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <SettingsModal open={modal === 'settings'} onClose={() => setModal(null)} />
    </motion.div>
  )
}
