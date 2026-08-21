/**
 * AABB 碰撞与平台求解 —— 骨架冻结文件。
 * 全局手感常量见 design.md §6。
 */
import type { Rect } from '../types'

/** 重力 px/s²(design.md §6) */
export const GRAVITY = 2200

export function aabb(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

export interface BodyLike {
  pos: { x: number; y: number }
  vel: { x: number; y: number }
  w: number
  h: number
  onGround: boolean
}

/**
 * 轴分离平台碰撞求解:先 X 后 Y。
 * 返回碰撞标记。实体的 pos 为碰撞盒左上角。
 */
export function moveAndCollide(
  body: BodyLike,
  platforms: Rect[],
  dt: number,
  worldBounds?: Rect,
): { hitWall: boolean; landed: boolean; hitCeiling: boolean } {
  let hitWall = false
  let landed = false
  let hitCeiling = false

  // ---- X 轴 ----
  body.pos.x += body.vel.x * dt
  for (const p of platforms) {
    if (!aabb(bodyRect(body), p)) continue
    if (body.vel.x > 0) body.pos.x = p.x - body.w
    else if (body.vel.x < 0) body.pos.x = p.x + p.w
    else continue
    body.vel.x = 0
    hitWall = true
  }
  if (worldBounds) {
    if (body.pos.x < worldBounds.x) {
      body.pos.x = worldBounds.x
      body.vel.x = 0
      hitWall = true
    }
    if (body.pos.x + body.w > worldBounds.x + worldBounds.w) {
      body.pos.x = worldBounds.x + worldBounds.w - body.w
      body.vel.x = 0
      hitWall = true
    }
  }

  // ---- Y 轴 ----
  const wasAirborne = !body.onGround
  body.onGround = false
  body.pos.y += body.vel.y * dt
  for (const p of platforms) {
    if (!aabb(bodyRect(body), p)) continue
    if (body.vel.y > 0) {
      body.pos.y = p.y - body.h
      body.vel.y = 0
      body.onGround = true
      landed = wasAirborne
    } else if (body.vel.y < 0) {
      body.pos.y = p.y + p.h
      body.vel.y = 0
      hitCeiling = true
    }
  }
  if (worldBounds && body.pos.y + body.h > worldBounds.y + worldBounds.h) {
    body.pos.y = worldBounds.y + worldBounds.h - body.h
    body.vel.y = 0
    body.onGround = true
    landed = wasAirborne
  }

  return { hitWall, landed, hitCeiling }
}

export function bodyRect(b: BodyLike): Rect {
  return { x: b.pos.x, y: b.pos.y, w: b.w, h: b.h }
}

/** 以脚底中心为锚点的实体,获取其 AABB */
export function feetRect(x: number, y: number, w: number, h: number): Rect {
  return { x: x - w / 2, y: y - h, w, h }
}
