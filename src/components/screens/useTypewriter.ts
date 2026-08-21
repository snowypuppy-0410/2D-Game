import { useCallback, useEffect, useState } from 'react'

/** 标点停顿集(intro.md:标点 +200ms) */
const PAUSE_CHARS = new Set(['，', '。', '、', '!', '?', ';', ':', '!', '?', ';', ':', '—', '…'])

export interface Typewriter {
  /** 已显示文本 */
  shown: string
  /** 是否全部显示完 */
  done: boolean
  /** 立即补全 */
  complete: () => void
}

/**
 * 打字机(SCREENS-AGENT 共享):逐字显示,标点额外停顿。
 * @param text    完整文本(变化时从头开始)
 * @param active  为 false 时暂停(用于延迟启动)
 * @param msPerChar 每字毫秒(intro 45 / gameover 30 / victory 40)
 */
export function useTypewriter(text: string, active = true, msPerChar = 45): Typewriter {
  const [progress, setProgress] = useState({ text, n: 0 })
  const n = progress.text === text ? progress.n : 0
  const done = n >= text.length

  useEffect(() => {
    if (!active || n >= text.length) return
    const ch = text[n] ?? ''
    const extra = PAUSE_CHARS.has(ch) ? 200 : 0
    const t = window.setTimeout(
      () => setProgress((p) => ({ text, n: p.text === text ? p.n + 1 : 1 })),
      msPerChar + extra,
    )
    return () => window.clearTimeout(t)
  }, [n, active, text, msPerChar])

  const complete = useCallback(() => setProgress({ text, n: text.length }), [text])

  return { shown: text.slice(0, n), done, complete }
}
