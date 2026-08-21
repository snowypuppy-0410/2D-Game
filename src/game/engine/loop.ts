/**
 * 固定时间步长主循环(design.md §3)—— 骨架冻结文件。
 * 逻辑 60Hz 累加器,掉帧最多补 3 步防"死亡螺旋";渲染跟随 rAF。
 * startLoop 返回停止函数(组件卸载时必须调用)。
 */
export const FIXED_DT = 1 / 60
const MAX_CATCH_UP_STEPS = 3

export function startLoop(
  update: (dt: number) => void,
  render: () => void,
): () => void {
  let raf = 0
  let running = true
  let last = performance.now()
  let acc = 0

  const frame = (now: number) => {
    if (!running) return
    let elapsed = (now - last) / 1000
    last = now
    // 防止后台标签页回来后的巨额步长
    if (elapsed > 0.25) elapsed = 0.25
    acc += elapsed
    let steps = 0
    while (acc >= FIXED_DT && steps < MAX_CATCH_UP_STEPS) {
      update(FIXED_DT)
      acc -= FIXED_DT
      steps++
    }
    // 补满 3 步仍有积压则丢弃(防螺旋)
    if (steps === MAX_CATCH_UP_STEPS) acc = 0
    render()
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)

  return () => {
    running = false
    cancelAnimationFrame(raf)
  }
}
