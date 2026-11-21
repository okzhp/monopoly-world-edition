---
name: game-feel-juice
description: 棋牌与桌游游戏打击感（Game Feel / Juice）、微交互与动效反馈规范。在编写按钮点击反馈、金额变动滚动动效、掷骰震屏、金币粒子轨迹或倒计时警告视觉时使用。
---

# 棋牌与桌游游戏打击感（Juice）与微交互规范 (`game-feel-juice`)

> **适用范围**：任何参与本项目的 AI 助手（Antigravity、ChatGPT、Claude 等）在编写交互按钮、资金结算动效、骰子动作、倒计时警报及棋子移动逻辑时，必须引入“富有弹性的游戏操作爽感（Juice）”。

---

## 💥 一、 核心法则：操作必有即时物理回响

棋牌桌游的电子化必须消除“点击网页死板按钮”的钝感，遵循以下物理交互原则：
1. **即时弹性形变（Squash & Stretch）**：按压有深度，抬起有轻微回弹。
2. **渐进数字滚动（Animated Counter）**：大额资金结算避免瞬间跳变，必须有滚动感。
3. **空间因果流动（Cause & Effect Trajectory）**：交租金必须能感知到资金从 P1 流向 P2 的方向性。

---

## 🕹️ 二、 核心动效与微交互配方库

### 1. 实体按钮触觉反馈（Button Press Feel）
所有主要操作按钮（掷骰、购买、结束回合）必须具备如下物理下沉效果：
```html
<button class="px-5 py-2.5 rounded-xl font-bold text-white 
               bg-gradient-to-b from-emerald-500 to-emerald-600 
               border-b-4 border-emerald-800 
               shadow-lg shadow-emerald-950/40
               transition-all duration-75 select-none
               hover:brightness-110
               active:border-b-0 active:translate-y-1 active:shadow-inner active:brightness-95">
  掷骰 (Roll Dice)
</button>
```
*注：通过 `border-b-4` 配合 `active:border-b-0 active:translate-y-1` 实现 3D 实体按键的压感。*

---

### 2. 资金数字缓动与漂字动效（Floating Deltas）
现金数字变更时，必须挂载浮动增减微动效：
- **收入资金**：在数字右上侧弹出绿色 `+$200`，向上平移 16px 并于 1 秒内渐隐淡出。
- **扣除资金**：在数字右上侧弹出红色 `-$150`，向下平移 12px 渐隐。
- **CSS / Tailwind 漂字关键帧建议**：
```css
@keyframes floatUp {
  0% { opacity: 0; transform: translateY(10px) scale(0.8); }
  20% { opacity: 1; transform: translateY(0px) scale(1.1); }
  100% { opacity: 0; transform: translateY(-20px) scale(1); }
}
.animate-float-up {
  animation: floatUp 1.2s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
```

---

### 3. 倒计时临界状态红光预警（Ticking Urgency）
思考倒计时仅显示纯数字，当时间进入紧迫状态（剩余 <= 5 秒）时：
- 数字颜色切换为明亮鲜红（`text-rose-500`）。
- 伴随平缓的心跳脉冲呼吸（`animate-pulse`），提醒玩家即将超时托管，但严禁大幅晃动引发视觉疲劳。
```html
<div class="text-2xl font-black font-mono transition-colors duration-300
            ${timeLeft <= 5 ? 'text-rose-500 animate-pulse drop-shadow-[0_0_8px_rgba(244,63,94,0.6)]' : 'text-amber-400'}">
  ${timeLeft}s
</div>
```

---

### 4. 棋子沿格跳跃（Token Hop & Easing）
棋子跳跃至目标格禁止生硬的直线匀速平移：
- 采用 **抛物线跳动（Parabolic Hop）**：X/Y 平移的同时，Z/Y轴带有负向偏移（类似跳高离开棋盘），并在每经过一个格子时触发轻微的缩放反馈 `scale(1.15) -> scale(1.0)`。
- 落定最后一格时，触发 150ms 棋盘微震或地块边缘高亮波纹。

---

## 🤖 三、 ChatGPT / 多 AI 协同提示词

在 **ChatGPT** 中实现操作动效时，可直接发送：
> “请遵循 `.agents/skills/game-feel-juice/SKILL.md` 的规范：为 [组件名称] 注入交互爽感（Juice）。包含按键物理下沉与回弹类名、资金变动漂字与滚动过渡、倒计时临界警报效果，避免没有反馈的生硬状态切换。”
