import type { ReactNode } from 'react'

/**
 * ScreenFrame(design.md §5.4)
 * 所有全屏屏幕的外框:1px 内描边 + 四角 24px 烬金装饰角线 + 全局暗角 vignette。
 */
export default function ScreenFrame({ children }: { children?: ReactNode }) {
  const corner = 'absolute w-6 h-6 border-ember-300/70 pointer-events-none'
  return (
    <div className="pointer-events-none absolute inset-0 z-40">
      {/* 1px 内描边 */}
      <div className="absolute inset-3 border border-bone-100/[0.12]" />
      {/* 四角装饰角线 */}
      <div className={`${corner} left-3 top-3 border-l border-t`} />
      <div className={`${corner} right-3 top-3 border-r border-t`} />
      <div className={`${corner} bottom-3 left-3 border-b border-l`} />
      <div className={`${corner} bottom-3 right-3 border-b border-r`} />
      {/* 全局暗角 */}
      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.55) 100%)' }}
      />
      {children}
    </div>
  )
}
