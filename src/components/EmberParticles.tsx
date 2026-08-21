import { memo, useEffect, useRef } from 'react'

/**
 * EmberParticles(design.md §5.4 / home.md §2.1)
 * 可复用 Canvas 粒子层:余烬自底部上升、正弦漂移、透明度呼吸;
 * 另含冷色"雪灰"粒子缓慢下落,冷暖对撞。离开屏幕时由父组件卸载即销毁。
 */
interface EmberParticlesProps {
  /** 余烬数量,默认 80(标题屏) */
  count?: number
  /** 冷色灰烬数量,默认 12 */
  ashCount?: number
  className?: string
  style?: React.CSSProperties
}

interface P {
  x: number
  y: number
  r: number
  vy: number
  driftPhase: number
  driftAmp: number
  color: string
  alpha: number
  breathPhase: number
  breathSpeed: number
  ash: boolean
}

const EMBER_COLORS = ['#FF7A2F', '#FFB84D', '#E8462B']

function EmberParticlesInner({ count = 80, ashCount = 12, className, style }: EmberParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rafRef = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let w = 0
    let h = 0
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = rect.width
      h = rect.height
      canvas.width = Math.max(1, Math.round(w * dpr))
      canvas.height = Math.max(1, Math.round(h * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    const mk = (ash: boolean): P => ({
      x: Math.random() * w,
      y: ash ? Math.random() * h : h * 0.4 + Math.random() * h * 0.6,
      r: ash ? 0.8 + Math.random() * 1.2 : 1 + Math.random() * 2,
      vy: ash ? 12 + Math.random() * 18 : 20 + Math.random() * 40,
      driftPhase: Math.random() * Math.PI * 2,
      driftAmp: 10 + Math.random() * 22,
      color: ash ? '#8B8598' : EMBER_COLORS[(Math.random() * EMBER_COLORS.length) | 0],
      alpha: ash ? 0.3 : 0.5 + Math.random() * 0.5,
      breathPhase: Math.random() * Math.PI * 2,
      breathSpeed: 1 + Math.random() * 2,
      ash,
    })
    const particles: P[] = [
      ...Array.from({ length: count }, () => mk(false)),
      ...Array.from({ length: ashCount }, () => mk(true)),
    ]

    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      ctx.clearRect(0, 0, w, h)
      const t = now / 1000
      for (const p of particles) {
        p.y += p.ash ? p.vy * dt : -p.vy * dt
        if (!p.ash && p.y < -8) {
          p.y = h + 8
          p.x = Math.random() * w
        }
        if (p.ash && p.y > h + 8) {
          p.y = -8
          p.x = Math.random() * w
        }
        const x = p.x + Math.sin(t * 0.7 + p.driftPhase) * p.driftAmp
        const breath = 0.55 + 0.45 * Math.sin(t * p.breathSpeed + p.breathPhase)
        ctx.globalAlpha = p.alpha * breath
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.arc(x, p.y, p.r, 0, Math.PI * 2)
        ctx.fill()
        if (!p.ash) {
          // 余烬微光晕
          ctx.globalAlpha = p.alpha * breath * 0.25
          ctx.beginPath()
          ctx.arc(x, p.y, p.r * 2.4, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafRef.current)
      ro.disconnect()
    }
  }, [count, ashCount])

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', ...style }}
    />
  )
}

const EmberParticles = memo(EmberParticlesInner)
export default EmberParticles
