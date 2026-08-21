import { create } from 'zustand'

/**
 * 屏幕状态机(design.md §3):
 *   TITLE → INTRO → GAME ⇄ PAUSE → (GAME_OVER | VICTORY) → TITLE
 * 路由映射:'/' → TitleScreen(TITLE),'/game' → GameScreen(其余状态)。
 * 此文件为骨架冻结文件,后续 agent 只读调用,不得修改(见 ENGINE_CONTRACT.md)。
 */
export type Screen =
  | 'TITLE'
  | 'INTRO'
  | 'GAME'
  | 'PAUSE'
  | 'GAME_OVER'
  | 'VICTORY'

interface ScreenState {
  screen: Screen
  /** 当前/即将进入的关卡 id('l1' | 'l2' | 'l3') */
  levelId: string
  /** 已解锁的最高关卡序号(1..3),持久化到 localStorage */
  unlockedLevel: number
  /** 死亡次数等统计可由此扩展 */
  deaths: number

  setScreen: (s: Screen) => void
  /** 进入指定关卡:设置 levelId 并切到 GAME(或 INTRO) */
  startLevel: (levelId: string, withIntro?: boolean) => void
  unlockLevel: (n: number) => void
  addDeath: () => void
  resetToTitle: () => void
}

const SAVE_KEY = 'emberblade-save'

function loadSave(): { unlockedLevel: number } {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (raw) {
      const data = JSON.parse(raw)
      return { unlockedLevel: Math.min(3, Math.max(1, Number(data.unlockedLevel) || 1)) }
    }
  } catch {
    /* ignore */
  }
  return { unlockedLevel: 1 }
}

function persist(unlockedLevel: number) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ unlockedLevel }))
  } catch {
    /* ignore */
  }
}

export const useScreenStore = create<ScreenState>((set, get) => ({
  screen: 'TITLE',
  levelId: 'l1',
  unlockedLevel: loadSave().unlockedLevel,
  deaths: 0,

  setScreen: (s) => set({ screen: s }),
  startLevel: (levelId, withIntro = false) =>
    set({ levelId, screen: withIntro ? 'INTRO' : 'GAME' }),
  unlockLevel: (n) => {
    const next = Math.max(get().unlockedLevel, Math.min(3, n))
    set({ unlockedLevel: next })
    persist(next)
  },
  addDeath: () => set((s) => ({ deaths: s.deaths + 1 })),
  resetToTitle: () => set({ screen: 'TITLE' }),
}))

/** 是否有可"继续"的进度(已打过第一关或有存档) */
export function hasProgress(): boolean {
  return loadSave().unlockedLevel > 1
}
