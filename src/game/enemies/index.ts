/**
 * 敌人注册表(enemies.md)—— 5 种杂兵 + 精英变体 + 3 名 Boss。
 *
 * 杂兵:烬奴 thrall / 掷火者 lobber / 影刃刺客 assassin / 铁卫 warden / 怨烛妖 wraith
 * 精英(§1.6):由生成坐标确定性派生(约 1/4),HP×2 / 伤害×1.5 / 冷却×0.8 / 硬直×0.5,
 *   体型×1.15,轮廓光转烬红 + 焰冠(drawEnemy 经类型后缀 ':elite' 识别)。
 * Boss:葛罗姆 gromm / 薇丝 vess / 厄瑞珀斯 erebos(见各自文件与 enemies.md §3–5)。
 */
import { Enemy } from '../Enemy'
import type { BossId, EnemyType } from '../types'
import { Thrall } from './thrall'
import { Lobber } from './lobber'
import { Assassin } from './assassin'
import { Warden } from './warden'
import { Wraith } from './wraith'
import { Gromm } from './gromm'
import { Vess } from './vess'
import { Erebos } from './erebos'
import { eliteHash, type BaseEnemy } from './common'

/** 敌人工厂:按类型实例化;精英由 (type,x,y) 哈希确定性决定 */
export function createEnemy(type: EnemyType, x: number, y: number): Enemy | null {
  let e: BaseEnemy
  switch (type) {
    case 'thrall':
      e = new Thrall(x, y)
      break
    case 'lobber':
      e = new Lobber(x, y)
      break
    case 'assassin':
      e = new Assassin(x, y)
      break
    case 'warden':
      e = new Warden(x, y)
      break
    case 'wraith':
      e = new Wraith(x, y)
      break
    default:
      return null
  }
  if (eliteHash(type, x, y)) e.makeElite()
  return e
}

/** Boss 工厂(契约约定接口) */
export function createBoss(boss: BossId, x: number, y: number): Enemy | null {
  switch (boss) {
    case 'gromm':
      return new Gromm(x, y)
    case 'vess':
      return new Vess(x, y)
    case 'erebos':
      return new Erebos(x, y)
    default:
      return null
  }
}

export { Thrall, Lobber, Assassin, Warden, Wraith, Gromm, Vess, Erebos }
