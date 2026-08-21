import { useEffect, useRef } from 'react'
import type { MutableRefObject } from 'react'
import { useGameStore } from '@/game/state/gameStore'
import { useScreenStore } from '@/store/screenStore'
import type { Game } from '@/game/Game'

/**
 * 运行统计(SCREENS-AGENT 自有,只读引擎数据):
 * 引擎骨架未暴露击杀数/存活计时,这里通过只读轮询 gameRef + 订阅 gameStore.combo
 * 汇总:本局总计(击杀 / 最高连击 / 游玩时长)与「本次存活」三条死亡屏统计。
 * 数据均为易失内存态,死亡屏/胜利屏挂载时通过 getRunStats() 读取快照。
 */
export interface RunStats {
  /** 本局总击杀(杂兵 + Boss) */
  kills: number
  /** 本局最高连击 */
  maxCombo: number
  /** 本局实际游玩时长(秒,暂停/过场不计) */
  playSec: number
  /** 本次存活:击杀 */
  lifeKills: number
  /** 本次存活:最高连击 */
  lifeMaxCombo: number
  /** 本次存活:秒 */
  lifePlaySec: number
}

const stats: RunStats = {
  kills: 0,
  maxCombo: 0,
  playSec: 0,
  lifeKills: 0,
  lifeMaxCombo: 0,
  lifePlaySec: 0,
}

export function getRunStats(): RunStats {
  return { ...stats }
}

export function resetRunTotals(): void {
  stats.kills = 0
  stats.maxCombo = 0
  stats.playSec = 0
  resetLifeStats()
}

export function resetLifeStats(): void {
  stats.lifeKills = 0
  stats.lifeMaxCombo = 0
  stats.lifePlaySec = 0
}

/** 秒 → 4'32" 格式 */
export function formatRunTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}'${String(r).padStart(2, '0')}"`
}

/**
 * 常驻追踪器(GameScreen 挂载一次)。
 * - 切换关卡(levelId 变化)= 新一局,总计清零;
 * - GAME_OVER → GAME(复活)= 本次存活清零;
 * - 订阅 combo 记录峰值;250ms 轮询 Game 实例累加游玩时长、推断击杀数。
 */
export function useRunStatsTracker(gameRef: MutableRefObject<Game | null>): void {
  const levelId = useScreenStore((s) => s.levelId)
  const screen = useScreenStore((s) => s.screen)
  const previousScreen = useRef(screen)

  // 新一局(切关 / 再战切到别的关):总计清零
  useEffect(() => {
    resetRunTotals()
  }, [levelId])

  // 只有死亡后复活才重置本次存活；暂停恢复不能清空统计。
  useEffect(() => {
    if (previousScreen.current === 'GAME_OVER' && screen === 'GAME') resetLifeStats()
    previousScreen.current = screen
  }, [screen])

  // 最高连击(引擎每步写入 gameStore)
  useEffect(
    () =>
      useGameStore.subscribe((s) => {
        if (s.combo > stats.maxCombo) stats.maxCombo = s.combo
        if (s.combo > stats.lifeMaxCombo) stats.lifeMaxCombo = s.combo
      }),
    [],
  )

  // 轮询引擎:游玩时长(time 仅在逻辑推进时增长)+ 击杀(存活敌人数下降)
  useEffect(() => {
    let lastTime: number | null = null
    let lastAlive: number | null = null
    let lastBossAlive = false
    const id = window.setInterval(() => {
      const g = gameRef.current
      if (!g) {
        lastTime = null
        lastAlive = null
        lastBossAlive = false
        return
      }
      if (lastTime !== null && g.time > lastTime) {
        const d = g.time - lastTime
        stats.playSec += d
        stats.lifePlaySec += d
      }
      lastTime = g.time

      const alive = g.enemies.filter((e) => !e.dead && e.state !== 'death').length
      const bossAlive = !!(g.boss && !g.boss.dead && g.boss.state !== 'death')
      if (lastAlive !== null && alive <= lastAlive) {
        let delta = lastAlive - alive
        if (lastBossAlive && !bossAlive) delta += 1
        if (delta > 0) {
          stats.kills += delta
          stats.lifeKills += delta
        }
      }
      lastAlive = alive
      lastBossAlive = bossAlive
    }, 250)
    return () => window.clearInterval(id)
  }, [gameRef])
}
