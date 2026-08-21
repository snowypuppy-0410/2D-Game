/**
 * 音频接口 —— 骨架冻结文件(仅接口/占位)。
 * ⚠️ 内部空实现,由 AUDIO-AGENT 用 Web Audio 程序合成替换函数体(见 audio.md);
 *    其他 agent 只允许调用下列导出,不得新建音频文件或绕过此模块。
 *
 * BGM 模式约定(setBGM 参数):
 *   'title'  标题屏「长夜」 | 'intro' 过场 | 'l1'/'l2'/'l3' 关卡探索
 *   'boss1'/'boss2'/'boss3' Boss 战 | 'gameover' 烬灭 | 'victory' 黎明 | 'none' 停止
 *
 * SFX 名称约定(playSFX 参数,详见 audio.md §3 配方):
 *   'ui-hover' 'ui-confirm'
 *   'hit-light' 'hit-heavy' 'hit-l3' 'parry' 'guard-break'
 *   'player-hurt' 'player-death' 'enemy-die'
 *   'swing-light' 'swing-heavy' 'charge-full'
 *   'roll' 'jump' 'land' 'block-hold'
 *   'potion' 'ember-skill-burn' 'ember-skill-wave'
 *   'shrine-light' 'pickup' 'level-clear'
 *
 * 实现:全部音频由 Web Audio API 程序合成(零资源文件),见 ./audio/ 目录:
 *   engine.ts 三总线/混响/懒初始化/设置与暂停订阅 · bgm.ts 9 套 BGM 程序化模式 · sfx.ts 配方表
 */
import { engine } from './audio/engine'
import { setBGMMode, bgmSetCombat, bgmSetPhase2 } from './audio/bgm'
import { playSFXInternal } from './audio/sfx'

// 引擎事件 → BGM 自适应分层(战斗鼓层 / Boss P2 加层 / 解锁后补播待播模式)
engine.onCombatChange = bgmSetCombat
engine.onPhase2Change = bgmSetPhase2
engine.onUnlock = () => {
  if (engine.pendingMode) setBGMMode(engine.pendingMode)
}

/** 播放合成音效 */
export function playSFX(name: string): void {
  playSFXInternal(name)
}

/** 切换 BGM 情绪模式,1.5s 交叉淡化 */
export function setBGM(mode: string): void {
  setBGMMode(mode)
}

/** 浏览器自动播放策略:首次用户手势时解锁 AudioContext */
export function unlockAudio(): void {
  engine.unlock()
}

/** 音量/静音同步(0-100,来自 settingsStore) */
export function syncAudioSettings(musicVolume: number, sfxVolume: number, muted: boolean): void {
  engine.setVolumes(musicVolume, sfxVolume, muted)
}
