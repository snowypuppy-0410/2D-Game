import type { LevelData } from '../types'
import { L1 } from './l1'
import { L2 } from './l2'
import { L3 } from './l3'

/**
 * 关卡注册表 —— 三大关完整实现(见 levels.md):
 *   L1 灰烬荒原 6400px / L2 锈蚀铁城 7200px / L3 永夜王宫 6400px。
 * LevelData 结构见 ../types.ts(冻结);机关/分区/氛围/结算等扩展数据
 * 见 ./extras.ts 与各关 *Extras.ts(levels/ 内兼容扩展)。
 */
export const LEVELS: LevelData[] = [L1, L2, L3]

export function getLevel(id: string): LevelData {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0]
}

export { L1, L2, L3 }
export { LEVEL_EXTRAS, getLevelExtras } from './extras'
export type { LevelExtras, EnemySpawnEx } from './extras'
