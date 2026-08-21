import { useEffect, useRef } from 'react'
import { Game } from './Game'
import { startLoop } from './engine/loop'
import { input } from './engine/input'
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from './constants'

/**
 * GameCanvas —— 骨架冻结文件。
 * 960×540 逻辑分辨率,letterbox 等比缩放,image-rendering: pixelated。
 * 挂载主循环并创建/持有 Game 实例。
 */
interface GameCanvasProps {
  levelId: string
  /** 外部暂停态(PAUSE 屏幕时冻结逻辑,渲染最后一帧) */
  paused: boolean
  onPause: () => void
  onGameOver: () => void
  onVictory: () => void
  /** 暴露 Game 实例(复活等操作) */
  gameRef?: React.MutableRefObject<Game | null>
}

export default function GameCanvas({ levelId, paused, onPause, onGameOver, onVictory, gameRef }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const pausedRef = useRef(paused)
  const cbRef = useRef({ onPause, onGameOver, onVictory })

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  useEffect(() => {
    cbRef.current = { onPause, onGameOver, onVictory }
  }, [onPause, onGameOver, onVictory])

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // 固定逻辑分辨率 backing store
    canvas.width = LOGICAL_WIDTH
    canvas.height = LOGICAL_HEIGHT
    ctx.imageSmoothingEnabled = false

    // letterbox 等比缩放
    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      const scale = Math.min(rect.width / LOGICAL_WIDTH, rect.height / LOGICAL_HEIGHT)
      canvas.style.width = `${Math.floor(LOGICAL_WIDTH * scale)}px`
      canvas.style.height = `${Math.floor(LOGICAL_HEIGHT * scale)}px`
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(wrap)

    input.init()
    const game = new Game(levelId, {
      onPause: () => cbRef.current.onPause(),
      onGameOver: () => cbRef.current.onGameOver(),
      onVictory: () => cbRef.current.onVictory(),
    })
    if (gameRef) gameRef.current = game

    const stop = startLoop(
      (dt) => {
        if (!pausedRef.current) game.update(dt)
      },
      () => game.render(ctx),
    )

    return () => {
      stop()
      input.destroy()
      ro.disconnect()
      if (gameRef) gameRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelId])

  return (
    <div ref={wrapRef} className="absolute inset-0 flex items-center justify-center bg-night-950">
      <canvas
        ref={canvasRef}
        className="game-canvas"
        style={{ imageRendering: 'pixelated', width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT }}
      />
    </div>
  )
}
