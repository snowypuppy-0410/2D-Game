import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { LOGICAL_WIDTH, LOGICAL_HEIGHT } from '../constants'
import { useScreenStore } from '@/store/screenStore'
import { useHudScale } from './hooks'
import ResourcePanel from './ResourcePanel'
import PotionBelt from './PotionBelt'
import ComboMeter from './ComboMeter'
import BossBar from './BossBar'
import AreaBanner from './AreaBanner'
import ScreenEffects from './ScreenEffects'
import InteractHint from './InteractHint'
import './hud.css'

/** 「Esc 菜单」右下提示:5s 后淡出(hud.md §9) */
function EscHint() {
  const [show, setShow] = useState(true)
  useEffect(() => {
    const t = window.setTimeout(() => setShow(false), 5000)
    return () => window.clearTimeout(t)
  }, [])
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5 }}
          className="absolute bottom-5 right-5 font-serif text-xs text-ash-400"
        >
          <kbd className="mr-1">Esc</kbd>菜单
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/**
 * HUDOverlay —— 游戏内 HUD 总装(hud.md)。
 * DOM 层覆盖于 Canvas 之上(pointer-events-none),订阅 useGameStore;
 * 整体按 min(vw/960, vh/540) 缩放并与 Canvas letterbox 对齐(§10);
 * PAUSE 时整体透明度 → 0.25(300ms),不卸载(§9);
 * 进出场:资源区 x −60 滑入 stagger / 道具栏 y +30 弹入(§9)。
 *
 * 说明:伤害数字 / 敌人头顶血条 / 预警圈 / 世界内交互锚点属世界内元素,
 * 由引擎 Canvas 层绘制(effects.spawnDamageNumber 等,见 hud.md §7),不在此 DOM 层重复。
 */
export default function HUDOverlay() {
  const { scale, narrow } = useHudScale()
  const paused = useScreenStore((s) => s.screen === 'PAUSE')

  // <720px:资源区 / 连击区缩至 0.8(hud.md §10)
  const zoneScale = narrow ? 0.8 : 1

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {/* 屏幕特效层(不随 HUD 缩放,覆盖整个视口) */}
      <ScreenEffects />

      {/* 960×540 逻辑坐标容器,与 Canvas letterbox 对齐 */}
      <motion.div
        className="absolute left-1/2 top-1/2"
        style={{
          width: LOGICAL_WIDTH,
          height: LOGICAL_HEIGHT,
          transformOrigin: 'center center',
          scale,
          x: '-50%',
          y: '-50%',
        }}
        animate={{ opacity: paused ? 0.25 : 1 }}
        transition={{ duration: 0.3 }}
      >
        {/* 左上:资源区(20px 安全区) */}
        <motion.div
          className="absolute left-5 top-5"
          style={{ scale: zoneScale, transformOrigin: 'top left' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          <ResourcePanel />
        </motion.div>

        {/* 右上:连击计数 */}
        <motion.div
          className="absolute right-5 top-5"
          style={{ scale: zoneScale, transformOrigin: 'top right' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.15 }}
        >
          <ComboMeter />
        </motion.div>

        {/* 顶部居中:区域名 + 目标提示 */}
        <div className="absolute left-0 right-0 top-8 flex justify-center">
          <AreaBanner />
        </div>

        {/* 左下:道具栏(y +30 弹入,spring,延迟 300ms) */}
        <motion.div
          className="absolute bottom-5 left-5"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 24, delay: 0.3 }}
        >
          <PotionBelt />
        </motion.div>

        {/* 底部居中:Boss 血条 */}
        <div className="absolute bottom-5 left-0 right-0 flex flex-col items-center">
          <BossBar />
        </div>

        {/* 交互提示(底部居中,道具栏/Boss 条上方) */}
        <InteractHint />

        {/* 右下:Esc 菜单提示 */}
        <EscHint />
      </motion.div>
    </div>
  )
}
