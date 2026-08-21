import { useEffect, useRef, useState } from 'react'
import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../constants'

/**
 * HUD 整体缩放(hud.md §10):按 min(vw/960, vh/540) 等比缩放,
 * 与 Canvas letterbox 保持一致;HUD 固定于视口,不随相机震动。
 */
export function useHudScale() {
  const compute = () => ({
    scale: Math.min(window.innerWidth / LOGICAL_WIDTH, window.innerHeight / LOGICAL_HEIGHT),
    narrow: window.innerWidth < 720,
  })
  const [state, setState] = useState(compute)

  useEffect(() => {
    const onResize = () => setState(compute())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return state
}

/**
 * 幽灵条(ghost bar,hud.md §2 / §6):
 * 数值下降时,幽灵条停留在损失前的位置,delayMs 后以 shrinkMs ease-out 回缩;
 * 数值上升时立即跟上。返回 ghost 显示值与是否处于回缩动画中。
 */
export function useGhostBar(value: number, delayMs: number, shrinkMs: number) {
  const [ghost, setGhost] = useState(value)
  const [shrinking, setShrinking] = useState(false)
  const ghostRef = useRef(value)
  const prevRef = useRef(value)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    const prev = prevRef.current
    prevRef.current = value

    if (value < prev) {
      // 受损:幽灵条保持(若已在回缩,取更高的残留值),重置延迟
      const hold = Math.max(ghostRef.current, prev)
      ghostRef.current = hold
      setShrinking(false)
      setGhost(hold)
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => {
        const target = prevRef.current
        ghostRef.current = target
        setShrinking(true)
        setGhost(target)
      }, delayMs)
    } else if (value > prev) {
      // 回复:立即跟上
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      timerRef.current = null
      ghostRef.current = value
      setShrinking(false)
      setGhost(value)
    }
  }, [value, delayMs])

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    [],
  )

  return { ghost, shrinking, shrinkMs }
}

/**
 * 数值变化沿侦测:返回 (curr - prev) 的最近一次增量并触发 bump。
 * onDrop / onRise 回调在对应方向变化时触发(用于受击闪红、治疗浮字等派生演出)。
 */
export function useDeltaWatcher(
  value: number,
  handlers: { onDrop?: (delta: number) => void; onRise?: (delta: number) => void },
) {
  const prevRef = useRef(value)
  const handlersRef = useRef(handlers)

  useEffect(() => {
    handlersRef.current = handlers
  }, [handlers])

  useEffect(() => {
    const prev = prevRef.current
    prevRef.current = value
    const delta = value - prev
    if (delta < 0) handlersRef.current.onDrop?.(-delta)
    else if (delta > 0) handlersRef.current.onRise?.(delta)
  }, [value])
}
