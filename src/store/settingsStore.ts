import { create } from 'zustand'

/**
 * 全局设置(home.md §3.1):即改即存 localStorage。
 * 音频 agent 读取 musicVolume/sfxVolume/muted 驱动 Web Audio 增益。
 */
export type Difficulty = 'normal' | 'hard'

interface SettingsState {
  musicVolume: number // 0-100,默认 70
  sfxVolume: number // 0-100,默认 80
  screenShake: boolean
  difficulty: Difficulty
  cursorFx: boolean
  muted: boolean
  hardUnlocked: boolean

  set: (patch: Partial<SettingsState>) => void
  toggleMute: () => void
  resetDefaults: () => void
}

const KEY = 'emberblade-settings'

const DEFAULTS = {
  musicVolume: 70,
  sfxVolume: 80,
  screenShake: true,
  difficulty: 'normal' as Difficulty,
  cursorFx: true,
  muted: false,
  hardUnlocked: false,
}

function load(): typeof DEFAULTS {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) }
  } catch {
    /* ignore */
  }
  return { ...DEFAULTS }
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...load(),
  set: (patch) => {
    set(patch)
    const state = get()
    const data = {
      musicVolume: state.musicVolume,
      sfxVolume: state.sfxVolume,
      screenShake: state.screenShake,
      difficulty: state.difficulty,
      cursorFx: state.cursorFx,
      muted: state.muted,
      hardUnlocked: state.hardUnlocked,
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(data))
    } catch {
      /* ignore */
    }
  },
  toggleMute: () => get().set({ muted: !get().muted }),
  resetDefaults: () => get().set({ ...DEFAULTS, hardUnlocked: get().hardUnlocked }),
}))
