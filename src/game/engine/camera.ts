/**
 * 相机 —— 骨架冻结文件。
 * 参数(design.md §6):死区 80×60,lerp 0.08,前视 40px,钳制在关卡边界内。
 */
import type { Rect } from '../types'
import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../constants'

const DEADZONE_W = 80
const DEADZONE_H = 60
const LERP = 0.08
const LOOKAHEAD = 40

export class Camera {
  x = 0
  y = 0
  bounds: Rect = { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT }

  setBounds(b: Rect) {
    this.bounds = b
    this.clamp()
  }

  /** 立即跳到目标(关卡加载/复活时用) */
  snapTo(tx: number, ty: number) {
    this.x = tx - LOGICAL_WIDTH / 2
    this.y = ty - LOGICAL_HEIGHT / 2
    this.clamp()
  }

  /**
   * @param targetX 目标中心(世界坐标)
   * @param facing  朝向,用于 40px 前视
   */
  update(targetX: number, targetY: number, facing: 1 | -1) {
    const lookX = targetX + facing * LOOKAHEAD
    // 死区:目标在死区内不移动相机
    const dzL = this.x + LOGICAL_WIDTH / 2 - DEADZONE_W / 2
    const dzR = this.x + LOGICAL_WIDTH / 2 + DEADZONE_W / 2
    const dzT = this.y + LOGICAL_HEIGHT / 2 - DEADZONE_H / 2
    const dzB = this.y + LOGICAL_HEIGHT / 2 + DEADZONE_H / 2

    let desiredX = this.x
    let desiredY = this.y
    if (lookX < dzL) desiredX = lookX - LOGICAL_WIDTH / 2 + DEADZONE_W / 2
    else if (lookX > dzR) desiredX = lookX - LOGICAL_WIDTH / 2 - DEADZONE_W / 2
    if (targetY < dzT) desiredY = targetY - LOGICAL_HEIGHT / 2 + DEADZONE_H / 2
    else if (targetY > dzB) desiredY = targetY - LOGICAL_HEIGHT / 2 - DEADZONE_H / 2

    this.x += (desiredX - this.x) * LERP
    this.y += (desiredY - this.y) * LERP
    this.clamp()
  }

  private clamp() {
    const maxX = this.bounds.x + this.bounds.w - LOGICAL_WIDTH
    const maxY = this.bounds.y + this.bounds.h - LOGICAL_HEIGHT
    this.x = Math.min(Math.max(this.x, this.bounds.x), Math.max(this.bounds.x, maxX))
    this.y = Math.min(Math.max(this.y, this.bounds.y), Math.max(this.bounds.y, maxY))
  }
}
