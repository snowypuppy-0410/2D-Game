import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { motion } from 'framer-motion'
import GameCanvas from '@/game/GameCanvas'
import type { Game } from '@/game/Game'
import HUDOverlay from '@/game/hud/HUDOverlay'
import { useGameStore } from '@/game/state/gameStore'
import { useScreenStore } from '@/store/screenStore'
import { useSettingsStore } from '@/store/settingsStore'
import { effects } from '@/game/engine/effects'
import { setBGM } from '@/game/engine/audio'
import { input } from '@/game/engine/input'
import IntroCinematic from '@/components/screens/IntroCinematic'
import PauseMenu from '@/components/screens/PauseMenu'
import GameOverScreen from '@/components/screens/GameOverScreen'
import VictoryScreen from '@/components/screens/VictoryScreen'
import { useRunStatsTracker } from '@/components/screens/runStats'

/**
 * 游戏屏:'/game' 路由,承载 INTRO / GAME / PAUSE / GAME_OVER / VICTORY 状态。
 * 层级:GameCanvas(引擎)→ HUDOverlay(DOM)→ 各屏幕挂载点。
 *
 * 挂载点约定(后续 agent 填充,勿改挂载结构):
 *   #intro-mount     → INTRO-AGENT 开场过场(intro.md)
 *   #pause-mount     → PAUSE-AGENT 暂停菜单(pause.md)
 *   #gameover-mount  → GAMEOVER-AGENT 死亡屏(gameover.md)
 *   #victory-mount   → VICTORY-AGENT 胜利屏(victory.md)
 * 当前各挂载点内为最小占位 UI,保证骨架可玩。
 */
export default function GameScreen() {
  const navigate = useNavigate()
  const { screen, levelId, setScreen, addDeath, unlockLevel } = useScreenStore()
  const screenShake = useSettingsStore((s) => s.screenShake)
  const gameRef = useRef<Game | null>(null)
  const [showControls, setShowControls] = useState(() => levelId === 'l1')
  const [bossClear, setBossClear] = useState<string | null>(null)
  const victoryTimer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (victoryTimer.current !== null) window.clearTimeout(victoryTimer.current)
    },
    [],
  )

  const dismissControls = useCallback(() => {
    // 消费介绍层期间积累的按键边沿，避免关闭后立刻触发攻击或暂停。
    input.update()
    setShowControls(false)
  }, [])

  useEffect(() => {
    if (!showControls || screen !== 'GAME') return
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape' || e.code === 'KeyF') {
        e.preventDefault()
        dismissControls()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dismissControls, screen, showControls])

  // 设置 → 引擎(震屏开关)
  useEffect(() => {
    effects.shakeEnabled = screenShake
  }, [screenShake])

  // PAUSE 时 Esc 恢复(游戏逻辑冻结期间 input 单例不轮询,此处 DOM 层兜底)
  useEffect(() => {
    if (screen !== 'PAUSE') return
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        // 消费暂停期间积累的按键边沿,避免恢复后的第一帧立刻再次暂停。
        input.update()
        setScreen('GAME')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen, setScreen])

  const onPause = useCallback(() => setScreen('PAUSE'), [setScreen])
  const onGameOver = useCallback(() => {
    addDeath()
    setBGM('gameover')
    setScreen('GAME_OVER')
  }, [addDeath, setScreen])
  const onVictory = useCallback(() => {
    const n = Number(levelId.replace('l', '')) || 1
    unlockLevel(n + 1)
    const name = useGameStore.getState().bossName ?? '灭烬使徒'
    setBossClear(name)
    victoryTimer.current = window.setTimeout(() => {
      setBossClear(null)
      setScreen('VICTORY')
    }, 2400)
  }, [levelId, unlockLevel, setScreen])

  const backToTitle = () => {
    setBGM('title')
    setScreen('TITLE')
    navigate('/')
  }

  const respawn = () => {
    gameRef.current?.respawn()
    setScreen('GAME')
  }

  // 屏幕层运行统计(击杀/最高连击/存活时长,只读轮询引擎)
  useRunStatsTracker(gameRef)

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-night-950">
      <GameCanvas
        levelId={levelId}
        paused={screen !== 'GAME' || showControls || bossClear !== null}
        onPause={onPause}
        onGameOver={onGameOver}
        onVictory={onVictory}
        gameRef={gameRef}
      />

      {/* HUD(GAME / PAUSE 期间可见) */}
      {(screen === 'GAME' || screen === 'PAUSE') && <HUDOverlay />}

      {screen === 'GAME' && bossClear && (
        <motion.div
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden bg-night-950/45 backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35 }}
        >
          <motion.div
            className="absolute h-px w-[80%] bg-gradient-to-r from-transparent via-ember-300 to-transparent"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: [0, 1, 0.7], opacity: [0, 1, 0.45] }}
            transition={{ duration: 2.1, times: [0, 0.35, 1] }}
          />
          <div className="text-center">
            <motion.p
              className="font-cinzel text-xs tracking-[.55em] text-ember-300"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25, duration: 0.5 }}
            >
              BOSS DEFEATED
            </motion.p>
            <motion.h2
              className="mt-3 font-display text-7xl tracking-[.18em] text-bone-100 title-glow"
              initial={{ opacity: 0, scale: 1.35, filter: 'blur(12px)' }}
              animate={{ opacity: [0, 1, 1, 0], scale: [1.35, 1, 1, 0.98], filter: ['blur(12px)', 'blur(0px)', 'blur(0px)', 'blur(4px)'] }}
              transition={{ duration: 2.25, times: [0, 0.25, 0.78, 1] }}
            >
              使徒已灭
            </motion.h2>
            <motion.p
              className="mt-3 font-serif text-sm tracking-[.15em] text-ash-400"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 1, 0] }}
              transition={{ delay: 0.45, duration: 1.65 }}
            >
              {bossClear} 的余烬正在消散
            </motion.p>
          </div>
        </motion.div>
      )}

      {screen === 'GAME' && showControls && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-night-950/80 px-5 backdrop-blur-sm">
          <div className="w-[min(92vw,760px)] rounded-lg border border-ember-300/45 bg-night-900/95 p-7 shadow-[0_0_60px_rgba(255,122,47,.12)]">
            <div className="mb-5 flex items-end justify-between gap-4">
              <div>
                <p className="font-cinzel text-xs tracking-[.35em] text-ember-500">COMBAT GUIDE</p>
                <h2 className="mt-1 font-display text-4xl tracking-[.12em] text-bone-100 title-glow">战斗键位</h2>
              </div>
              <p className="text-xs text-ash-400">游戏已暂停</p>
            </div>
            <div className="grid grid-cols-2 gap-x-7 gap-y-3 text-sm max-sm:grid-cols-1">
              {[
                ['A / D', '移动'],
                ['Space / K', '跳跃'],
                ['J', '轻击；连续按下发动三连斩'],
                ['W / ↑ + J', '向上斩；攻击头顶敌人并将小怪挑空'],
                ['U', '重击；轻按快速重斩，按住约 0.45 秒蓄满可破防并附加燃烧'],
                ['I', '格挡；敌人命中前约 0.22 秒按下可弹反'],
                ['Shift / L', '无敌冲刺；空中每次滞空可使用一次'],
                ['Q', '燃刃：40 烬力，8 秒强化伤害并附加燃烧'],
                ['E', '烬浪斩：25 烬力，释放穿透型远程剑气'],
                ['R', '使用烬药恢复生命'],
                ['F', '交互／点燃薪火龛'],
              ].map(([key, text]) => (
                <div key={key} className="flex items-center gap-3 border-b border-bone-100/10 pb-2">
                  <kbd className="min-w-[86px] text-center font-cinzel text-[11px] text-ember-300">{key}</kbd>
                  <span className="leading-5 text-ash-400">{text}</span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={dismissControls}
              className="mx-auto mt-6 block border border-ember-500/50 px-7 py-2 font-serif text-sm tracking-[.2em] text-bone-100 transition-colors hover:bg-ember-500/15 hover:text-ember-300"
            >
              开始战斗
            </button>
            <p className="mt-3 text-center text-[11px] text-ash-400/70">Enter／Space／F 也可关闭</p>
          </div>
        </div>
      )}

      {/* INTRO 挂载点(intro.md 画卷过场) */}
      {screen === 'INTRO' && (
        <div id="intro-mount" className="absolute inset-0 z-30">
          <IntroCinematic />
        </div>
      )}

      {/* PAUSE 挂载点(pause.md 暂停菜单) */}
      {screen === 'PAUSE' && (
        <div id="pause-mount" className="absolute inset-0 z-30">
          <PauseMenu gameRef={gameRef} onBackToTitle={backToTitle} />
        </div>
      )}

      {/* GAME_OVER 挂载点(gameover.md「烬灭」演出) */}
      {screen === 'GAME_OVER' && (
        <div id="gameover-mount" className="absolute inset-0 z-30">
          <GameOverScreen onRespawn={respawn} onBackToTitle={backToTitle} />
        </div>
      )}

      {/* VICTORY 挂载点(victory.md 结局屏) */}
      {screen === 'VICTORY' && (
        <div id="victory-mount" className="absolute inset-0 z-30">
          <VictoryScreen gameRef={gameRef} onBackToTitle={backToTitle} />
        </div>
      )}
    </div>
  )
}
