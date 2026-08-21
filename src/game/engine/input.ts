/**
 * 键盘输入单例 —— 骨架冻结文件。
 * 键位以 combat.md §2 为准:
 *   移动 A/D/←/→ · 跳跃 Space/K · 轻击 J · 重击 U(蓄力)
 *   翻滚 L/Shift · 格挡/弹反 I · 烬技 Q/E · 烬药 R · 交互 F · 暂停 Esc/P
 *
 * 用法:
 *   input.init()                     —— 游戏挂载时调用一次
 *   input.update()                   —— 每个固定步开始时调用(滚动边沿)
 *   input.isDown('left')             —— 持续按住
 *   input.pressed('jump')            —— 本步按下边沿
 *   input.released('jump')           —— 本步松开边沿
 *   input.buffered('jump', 0.12)     —— 输入缓冲:过去 N 秒内按过(消费式)
 */
export type InputAction =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'jump'
  | 'light'
  | 'heavy'
  | 'roll'
  | 'block'
  | 'skill1' // Q 燃刃
  | 'skill2' // E 烬浪斩
  | 'potion' // R
  | 'interact' // F
  | 'pause' // Esc / P

const KEY_MAP: Record<string, InputAction[]> = {
  KeyA: ['left'],
  ArrowLeft: ['left'],
  KeyD: ['right'],
  ArrowRight: ['right'],
  KeyW: ['up'],
  ArrowUp: ['up'],
  KeyS: ['down'],
  ArrowDown: ['down'],
  Space: ['jump'],
  KeyK: ['jump'],
  KeyJ: ['light'],
  KeyU: ['heavy'],
  KeyL: ['roll'],
  ShiftLeft: ['roll'],
  ShiftRight: ['roll'],
  KeyI: ['block'],
  KeyQ: ['skill1'],
  KeyE: ['skill2'],
  KeyR: ['potion'],
  KeyF: ['interact'],
  Escape: ['pause'],
  KeyP: ['pause'],
}

class Input {
  private down = new Set<InputAction>()
  private pressedSet = new Set<InputAction>()
  private releasedSet = new Set<InputAction>()
  /** DOM 事件可能发生在两个固定步之间,先暂存到下一步再暴露。 */
  private pendingPressed = new Set<InputAction>()
  private pendingReleased = new Set<InputAction>()
  /** 动作 → 最近一次按下的时间戳(秒,performance.now()/1000),用于输入缓冲 */
  private pressTime = new Map<InputAction, number>()
  private inited = false

  init() {
    if (this.inited) return
    this.inited = true
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.clear)
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.clear)
    this.inited = false
    this.clear()
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.codeDown.add(e.code)
    const actions = KEY_MAP[e.code]
    if (!actions) return
    // 阻止 Space/方向键滚动页面
    e.preventDefault()
    if (e.repeat) return
    const now = performance.now() / 1000
    for (const a of actions) {
      if (!this.down.has(a)) {
        this.pendingPressed.add(a)
        this.pressTime.set(a, now)
      }
      this.down.add(a)
    }
  }

  private onKeyUp = (e: KeyboardEvent) => {
    this.codeDown.delete(e.code)
    const actions = KEY_MAP[e.code]
    if (!actions) return
    for (const a of actions) {
      // 该动作可能由多个键映射(如 Space/K),全部松开才算释放
      const stillHeld = Object.entries(KEY_MAP).some(
        ([code, acts]) => acts.includes(a) && code !== e.code && this.isCodeDown(code),
      )
      if (!stillHeld) {
        this.down.delete(a)
        this.pendingReleased.add(a)
      }
    }
  }

  private codeDown = new Set<string>()
  private isCodeDown(code: string) {
    return this.codeDown.has(code)
  }

  private clear = () => {
    this.down.clear()
    this.pressedSet.clear()
    this.releasedSet.clear()
    this.pendingPressed.clear()
    this.pendingReleased.clear()
    this.codeDown.clear()
    this.pressTime.clear()
  }

  /** 每个固定步开始时调用:将两个固定步之间收到的 DOM 边沿滚入当前步。 */
  update() {
    this.pressedSet = new Set(this.pendingPressed)
    this.releasedSet = new Set(this.pendingReleased)
    this.pendingPressed.clear()
    this.pendingReleased.clear()
  }

  isDown(a: InputAction): boolean {
    return this.down.has(a)
  }

  pressed(a: InputAction): boolean {
    return this.pressedSet.has(a)
  }

  released(a: InputAction): boolean {
    return this.releasedSet.has(a)
  }

  /**
   * 输入缓冲(消费式):过去 windowSec 内按过该键则返回 true 并清除记录。
   * 跳跃缓冲 0.12s / 连击窗缓冲 0.15s 等(combat.md §3/§4)。
   */
  buffered(a: InputAction, windowSec: number): boolean {
    const t = this.pressTime.get(a)
    if (t === undefined) return false
    if (performance.now() / 1000 - t <= windowSec) {
      this.pressTime.delete(a)
      return true
    }
    return false
  }

  /** 仅查询不消费 */
  peekBuffered(a: InputAction, windowSec: number): boolean {
    const t = this.pressTime.get(a)
    return t !== undefined && performance.now() / 1000 - t <= windowSec
  }
}

/** 全局输入单例 */
export const input = new Input()
