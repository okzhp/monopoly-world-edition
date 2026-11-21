---
name: tabletop-canvas-animation
description: 棋盘坐标系统映射、多棋子避让与插值平滑动效规范。在开发 2D Canvas/Pixi 棋盘渲染、格子索引与像素坐标转换、抛物线跳跃与相机平移动画时使用。
---

# 棋盘坐标映射与平滑插值动效规范 (`tabletop-canvas-animation`)

> **适用范围**：任何参与本项目的 AI 助手（Antigravity、ChatGPT、Claude 等）在开发 HTML5 Canvas / Pixi.js / CSS 棋盘渲染、棋子跳跃移动、同格多棋子避让布局及坐标换算时，必须严格执行本规范。

---

## 📐 一、 40 格环形长方形棋盘坐标映射几何学

必须建立统一的纯数学映射函数，将逻辑格索引 `index (0 ~ 39)` 转换为画布上的绝对中心像素坐标 `(x, y)`：

```
[20 免费停车场] --- [21~29 上边缘 9 格] --- [30 前往监狱]
      |                                              |
 [11~19] 左边缘 9 格                           [31~39] 右边缘 9 格
      |                                              |
[10 探监/监狱]  --- [ 9~ 1  下边缘 9 格] --- [ 0 起点 GO]
```

### 1. 几何尺寸基准（严格符合项目定制要求）
- **画布固定主视口**：宽 $W = 1293.125\text{px}$，高 $H = 1050\text{px}$。
- **四角正方形边长**：$C = 111.458\text{px}$（与路宽一致，四角严格保持正方形）。
- **上下边每格宽度**：$W_{edge} = \frac{1293.125 - 2 \times 111.458}{9} \approx 118.91\text{px}$。
- **左右边每格高度**：$H_{edge} = \frac{1050 - 2 \times 111.458}{9} \approx 91.898\text{px}$。

### 2. 标准坐标获取公式（Tile Center Calculation）
```typescript
export interface Point { x: number; y: number; }

export function getTileCenter(index: number): Point {
  const norm = ((index % 40) + 40) % 40;
  // 底部边路 (0 ~ 10): 从右向左
  if (norm <= 10) {
    if (norm === 0) return { x: W - C / 2, y: H - C / 2 };
    if (norm === 10) return { x: C / 2, y: H - C / 2 };
    return { x: W - C - (norm - 0.5) * W_edge, y: H - C / 2 };
  }
  // 左侧边路 (11 ~ 20): 从下向上
  if (norm <= 20) {
    if (norm === 20) return { x: C / 2, y: C / 2 };
    return { x: C / 2, y: H - C - (norm - 10 - 0.5) * H_edge };
  }
  // 顶部边路 (21 ~ 30): 从左向右
  if (norm <= 30) {
    if (norm === 30) return { x: W - C / 2, y: C / 2 };
    return { x: C + (norm - 20 - 0.5) * W_edge, y: C / 2 };
  }
  // 右侧边路 (31 ~ 39): 从上向下
  return { x: W - C / 2, y: C + (norm - 30 - 0.5) * H_edge };
}
```

---

## 👥 二、 同格多棋子避让算法（Collision & Slot Offsets）

当 2~4 名玩家停留在同一个地块时，**严禁图层完全重合覆盖**。必须根据在场同格人数与玩家编号赋予微位移偏移量：

```typescript
const SLOT_OFFSETS_4: Point[] = [
  { x: -14, y: -14 }, // 槽位 0 (左上)
  { x:  14, y: -14 }, // 槽位 1 (右上)
  { x: -14, y:  14 }, // 槽位 2 (左下)
  { x:  14, y:  14 }, // 槽位 3 (右下)
];

export function getTokenRenderPos(tileIndex: number, playerIndex: number, playersOnTileCount: number): Point {
  const center = getTileCenter(tileIndex);
  if (playersOnTileCount <= 1) return center;
  const offset = SLOT_OFFSETS_4[playerIndex % 4];
  return { x: center.x + offset.x, y: center.y + offset.y };
}
```

---

## 🦘 三、 抛物线跳跃与平滑插值（Parabolic Hop Animation）

棋子移动必须模拟物理棋子的跳跃手感：
1. **逐格跳跃节奏**：每跨 1 格耗时约 $130\sim 160\text{ms}$。
2. **二次抛物线垂直提升（Z-Hop）**：
   在跨越从格 $A$ 到格 $B$ 的归一化时间 $t \in [0, 1]$ 过程中：
   $$X(t) = X_A + (X_B - X_A) \times t$$
   $$Y(t) = Y_A + (Y_B - Y_A) \times t - 4 \times H_{hop} \times t \times (1 - t)$$
   *其中 $H_{hop} \approx 20\text{px}$ 为跳跃腾空高度，使棋子具有极富生动感的跳跃弧线。*
3. **落地回弹**：落至最终目标格时，棋子执行 `scale: 1.2 -> 1.0` 回弹，并伴随落点地块的呼吸发光。

---

## 🖥️ 四、 高清屏（Retina / HiDPI）防模糊标准

在使用 HTML5 Canvas 时，必须按设备像素比对齐物理像素：
```typescript
const dpr = window.devicePixelRatio || 1;
canvas.width = Math.round(1293.125 * dpr);
canvas.height = Math.round(1050 * dpr);
canvas.style.width = '1293.125px';
canvas.style.height = '1050px';
ctx.scale(dpr, dpr);
```

---

## 🤖 五、 ChatGPT / 多 AI 协同提示词

当你在 **ChatGPT** 中开发棋盘渲染与动画代码时，可直接发送：
> “请遵循 `.agents/skills/tabletop-canvas-animation/SKILL.md` 的规范：实现 [模块，如：棋子移动动画 / 画布渲染逻辑]。必须严格复用 1293×1050 几何尺寸基准、同格多棋子 2x2 避让偏移、逐格抛物线跳跃插值公式以及 HiDPI 高清屏适配。”
