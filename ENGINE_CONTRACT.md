# ENGINE_CONTRACT — 《烬夜之刃》引擎骨架契约

> ⚠️ **骨架文件冻结规则**:下列标注【冻结】的文件,后续 agent **不得修改**(包括签名、字段名、导出结构)。
> 发现骨架缺陷时,向 lead 报告,由 scaffold agent 统一修复并通知全组。
> 数值/内容型文件(标注【可扩充】)只能由对应 owner 修改。

---

## 1. 模块导出签名(冻结)

### `src/game/constants.ts`【冻结】
```ts
export const LOGICAL_WIDTH = 960
export const LOGICAL_HEIGHT = 540
```

### `src/game/types.ts`【冻结】
共享类型全集:`Vec2 / Rect / Facing / Hitbox / Hurtbox / Entity / Damageable / DamageResult /
PlayerState / EnemyType / BossId / EnemyState / BossState / LevelData / ParallaxLayer /
EnemySpawn / BossSpawn / ShrineData / PickupData / GameContext / Projectile / GameSnapshot /
ComboRank / COMBO_THRESHOLDS`。
- 锚点约定:精灵绘制与敌人 `pos` = **脚底中心**;玩家 `pos` = **碰撞盒左上角**(用 `feetX/feetY` 取锚点)。
- `GameContext` 是实体与 Game 之间的唯一接口(见 types.ts 注释)。

### `src/game/engine/loop.ts`【冻结】
```ts
export const FIXED_DT: number           // 1/60
export function startLoop(
  update: (dt: number) => void,
  render: () => void,
): () => void                            // 返回停止函数,卸载必须调用
```
固定步长 60Hz 累加器,最多补 3 步。

### `src/game/engine/input.ts`【冻结】
```ts
export type InputAction = 'left'|'right'|'up'|'down'|'jump'|'light'|'heavy'
                        |'roll'|'block'|'skill1'|'skill2'|'potion'|'interact'|'pause'
export const input: {
  init(): void; destroy(): void
  update(): void                          // 每个固定步开始调用(Game 已做)
  isDown(a: InputAction): boolean
  pressed(a: InputAction): boolean        // 按下边沿
  released(a: InputAction): boolean
  buffered(a: InputAction, windowSec: number): boolean  // 消费式输入缓冲
  peekBuffered(a: InputAction, windowSec: number): boolean
}
```
键位(combat.md §2):移动 A/D/←/→ · 跳 Space/K · 轻击 J · 重击 U · 翻滚 L/Shift ·
格挡 I · 烬技 Q/E · 烬药 R · 交互 F · 暂停 Esc/P。

### `src/game/engine/physics.ts`【冻结】
```ts
export const GRAVITY = 2200
export function aabb(a: Rect, b: Rect): boolean
export function moveAndCollide(body, platforms: Rect[], dt, worldBounds?):
  { hitWall: boolean; landed: boolean; hitCeiling: boolean }
export function bodyRect(b): Rect
export function feetRect(x, y, w, h): Rect
```

### `src/game/engine/camera.ts`【冻结】
```ts
export class Camera {
  x: number; y: number; bounds: Rect
  setBounds(b: Rect): void
  snapTo(tx: number, ty: number): void
  update(targetX: number, targetY: number, facing: 1 | -1): void
}
```
死区 80×60,lerp 0.08,前视 40px,边界钳制。

### `src/game/engine/effects.ts`【冻结】
```ts
export const effects: {
  hitStopTimer: number; trauma: number; shakeEnabled: boolean
  reset(): void
  hitStop(ms: number): void               // 顿帧(取最大,不叠加)
  slowMo(scale: number, durationSec: number): void
  addTrauma(amount: number): void         // 震屏 trauma² × 12px,衰减 1.2/s
  getTimeScale(): number
  getShakeOffset(now: number): { x: number; y: number }
  spawnHitSparks(x, y, dir: Facing, count: number, big?): void
  spawnEmberBurst(x, y, count): void      // 敌人崩解
  spawnDust(x, y): void
  spawnDamageNumber(x, y, amount, kind: 'normal'|'crit'|'heal'): void
  update(dt): void                        // Game 每步调用
  renderWorld(ctx): void                  // 相机变换后调用
  renderDamageNumbers(ctx): void
}
```
粒子池上限 400。

### `src/game/engine/audio.ts`【冻结接口 / AUDIO-AGENT 实现函数体】
```ts
export function playSFX(name: string): void
export function setBGM(mode: string): void        // 'title'|'intro'|'l1'..'l3'|'boss1'..'boss3'|'gameover'|'victory'|'none'
export function unlockAudio(): void
export function syncAudioSettings(musicVolume: number, sfxVolume: number, muted: boolean): void
```
⚠️ 其他 agent **只调用,不实现**;SFX 名称表见文件头注释。

### `src/game/engine/sprites.ts`【冻结签名 / ENEMIES-AGENT 可改 drawEnemy、drawBoss 函数体】
```ts
export function drawPlayer(ctx, state: PlayerState, frame: number, x, y, facing: Facing, opts?: PlayerDrawOptions): void
export function drawEnemy(ctx, type: EnemyType, state: string, frame, x, y, facing): void
export function drawBoss(ctx, boss: BossId, state: string, frame, x, y, facing): void
```
锚点 = 脚底中心;面朝右绘制,facing=-1 内部翻转。

### `src/game/state/gameStore.ts`【冻结】
```ts
export const useGameStore: UseBoundStore<…>  // zustand
// 字段:hp maxHp stamina maxStamina ember maxEmber potions maxPotions
//      combo comboRank bossHp bossMaxHp bossName bossPhase playerPos levelId
//      flags: { isBlocking isRolling isCharging burnBlade executeWindow isDead interactHint bossActive }
// 方法:update(patch) 引擎写入 / reset()
```
HUD-AGENT 用选择器订阅,如 `useGameStore((s) => s.hp)`。

### `src/game/Game.ts`【冻结结构】
```ts
export class Game implements GameContext {
  level: LevelData; player: Player; enemies: Enemy[]; boss: Enemy | null
  bossActive: boolean; camera: Camera; projectiles: Projectile[]; time: number
  constructor(levelId: string, callbacks: { onPause; onGameOver; onVictory })
  update(dt: number): void                 // 固定步长
  render(ctx: CanvasRenderingContext2D): void
  respawn(): void                          // 从最近薪火龛复活
}
```

### `src/game/Player.ts`【冻结】
玩家完整实现(combat.md 全参数)。公开面:`state / hp / stamina / ember / potions /
combo / comboRank / burnBladeTimer / invulnTimer / feetX / feetY / facing /
hurtbox() / getHitbox() / takeDamage() / onHitLanded() / respawnAt() / executeActive /
rollIFrames / onDeath 回调`。

### `src/game/Enemy.ts`【冻结基类 / ENEMIES-AGENT 继承】
```ts
export abstract class Enemy implements Entity {
  state: EnemyState; stateTime: number; attackCooldown: number; parryStunTimer: number
  setState(next: EnemyState): void
  protected onEnterState(state): void       // 钩子
  abstract getHitbox(): Hitbox | null
  protected abstract think(dt, game): void  // 子类 AI
  takeDamage(hit, attacker, game): DamageResult
  onParried(game): void                     // 默认硬直 1.2s,Boss 覆写 0.8s
}
```

### `src/game/GameCanvas.tsx`【冻结】
```tsx
<GameCanvas levelId paused onPause onGameOver onVictory gameRef? />
```
960×540、letterbox、`image-rendering: pixelated`、挂载主循环。

---

## 2. 可扩充文件(owner 专属)

| 文件/目录 | Owner | 说明 |
|---|---|---|
| `src/game/levels/**` | LEVELS-AGENT | `LEVELS: LevelData[]` 扩充 l2/l3;不得改 types |
| `src/game/enemies/**` | ENEMIES-AGENT | 继承 `Enemy`;在 `index.ts` 登记 `createEnemy/createBoss`;可细化 `drawEnemy/drawBoss` 函数体 |
| `src/game/hud/HUDOverlay.tsx` | HUD-AGENT | 按 hud.md 完整实现,数据来自 `useGameStore` |
| `src/game/engine/audio.ts`(仅函数体) | AUDIO-AGENT | Web Audio 合成,签名不得改 |
| `src/pages/GameScreen.tsx` 中 `#intro-mount/#pause-mount/#gameover-mount/#victory-mount` 内部 | 各屏幕 AGENT | 替换占位 UI,不得改挂载结构与路由 |
| `src/pages/IntroCinematic.tsx` 等新文件 | INTRO-AGENT | 新建文件挂载到 `#intro-mount` |
| `src/pages/PauseMenu.tsx` 等 | PAUSE-AGENT | 同上 |

## 3. 路由与屏幕状态机(冻结)

- `/` → `TitleScreen`(已完成);`/game` → `GameScreen`。
- `src/store/screenStore.ts`:`TITLE → INTRO → GAME ⇄ PAUSE → GAME_OVER | VICTORY → TITLE`;
  `startLevel(levelId, withIntro)` / `setScreen()` / `unlockLevel(n)` / `respawn` 经 `gameRef.current.respawn()`。
- `src/store/settingsStore.ts`:音量/震屏/难度/光标,localStorage 持久化。

## 4. 共享 React 组件(冻结签名)

- `EmberButton`: `{ children: string; onClick; onHover; disabled; active; className; icon }`
- `ScreenFrame`: `{ children? }` 全屏外框 + 暗角
- `EmberParticles`: `{ count? = 80; ashCount? = 12; className?; style? }`

## 5. 资源引用

public/ 下资源一律以 `/<filename>` 引用(如 `/bg-l1-mid.png`)。清单:
title-keyart · victory-art · intro-panel-1..4 · bg-l{1,2,3}-{sky,far,mid,near} ·
obj-shrine(2 帧横排 96×128)· obj-potion · obj-ember-shard · logo-mark.svg。
角色精灵**无图片资源**,由 `engine/sprites.ts` 程序化矢量绘制。
