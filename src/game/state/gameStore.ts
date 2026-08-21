import { create } from 'zustand'
import type { ComboRank, Vec2 } from '../types'

/**
 * 引擎 → HUD 桥接 store —— 骨架冻结文件。
 * 引擎(Game/Player)每帧(或变更时)调用 update() 写入;
 * HUDOverlay(DOM 层)用选择器订阅,保证 HUD 是 DOM 而非 Canvas 绘制。
 */
export interface HudFlags {
  isBlocking: boolean
  isRolling: boolean
  isCharging: boolean
  /** 燃刃激活中 */
  burnBlade: boolean
  /** 处决窗口(弹反后 0.5s,HUD 显示「破」) */
  executeWindow: boolean
  isDead: boolean
  /** 附近可交互(薪火龛等),HUD 显示提示 */
  interactHint: string | null
  /** Boss 战激活 */
  bossActive: boolean
}

interface GameHudState {
  hp: number
  maxHp: number
  stamina: number
  maxStamina: number
  ember: number
  maxEmber: number
  potions: number
  maxPotions: number
  combo: number
  comboRank: ComboRank
  bossHp: number | null
  bossMaxHp: number | null
  bossName: string | null
  bossPhase: number
  playerPos: Vec2
  levelId: string
  flags: HudFlags

  /** 引擎写入入口(部分更新) */
  update: (patch: Partial<Omit<GameHudState, 'update' | 'reset'>>) => void
  reset: () => void
}

export const HUD_DEFAULTS = {
  hp: 100,
  maxHp: 100,
  stamina: 100,
  maxStamina: 100,
  ember: 0,
  maxEmber: 100,
  potions: 3,
  maxPotions: 3,
  combo: 0,
  comboRank: 'D' as ComboRank,
  bossHp: null,
  bossMaxHp: null,
  bossName: null,
  bossPhase: 0,
  playerPos: { x: 0, y: 0 },
  levelId: 'l1',
  flags: {
    isBlocking: false,
    isRolling: false,
    isCharging: false,
    burnBlade: false,
    executeWindow: false,
    isDead: false,
    interactHint: null,
    bossActive: false,
  },
}

export const useGameStore = create<GameHudState>((set) => ({
  ...HUD_DEFAULTS,
  update: (patch) => set(patch),
  reset: () => set(HUD_DEFAULTS),
}))
