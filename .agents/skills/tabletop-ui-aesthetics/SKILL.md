---
name: tabletop-ui-aesthetics
description: 桌游与棋牌类游戏 UI 微质感、拟物光影与色彩视觉美化规范。在涉及游戏界面美化、地契卡片、钞票/筹码、棋盘格子样式、颜色主题及阴影高光设计时使用。
---

# 桌游与棋牌类游戏 UI 微质感与视觉美化规范 (`tabletop-ui-aesthetics`)

> **适用范围**：任何参与本项目的 AI 助手（Antigravity、ChatGPT、Claude、Cursor 等）在进行游戏界面美化、Tailwind CSS 配色、地契卡片、钞票筹码及棋盘格子微质感设计时，必须严格执行本规范。

---

## 🎨 一、 核心设计基调：实体桌游的“微拟物与触感”

棋牌桌游区别于通用管理后台（SaaS），**严禁使用单调纯平、冰冷苍白的扁平框体**。界面必须具备实体桌游的“物理厚度与光泽质感”：
1. **微内阴影与表面光泽**：卡片与面板边缘应具有细微的顶光高光（`inset 0 1px 1px rgba(255,255,255,0.15)`）与深层落阴影（`shadow-xl`）。
2. **材质分级**：
   - **游戏操作底板**：深色半透明磨砂亚克力（`bg-slate-900/90 backdrop-blur-md`）。
   - **地契卡与纸质凭证**：米白/浅象牙纸质微纹理，卡头采用色块加封顶微渐变。
   - **金属与徽章装饰**：金边高光（`border-amber-400/40`）与微铜质感，用于高亮地产、胜利标志与筹码。

---

## 🌈 二、 经典地产 8 色街区与资产视觉语义 Token

| 街区 / 类别 | 色系名称 | 亮态 Tailwind 类名 | 暗态 / 抵押遮罩 | 语义用途 |
| :--- | :--- | :--- | :--- | :--- |
| **棕色** | Brown | `bg-amber-800 text-amber-100` | `grayscale opacity-60` | 开罗、格但斯克 |
| **浅蓝** | Light Blue | `bg-sky-400 text-sky-950` | `grayscale opacity-60` | 利马、北京、墨尔本 |
| **粉红** | Pink | `bg-pink-500 text-white` | `grayscale opacity-60` | 雅典、开普敦、伦敦 |
| **橙色** | Orange | `bg-orange-500 text-white` | `grayscale opacity-60` | 巴黎、纽约、柏林 |
| **红色** | Red | `bg-rose-600 text-white` | `grayscale opacity-60` | 东京、悉尼、阿姆斯特丹 |
| **黄色** | Yellow | `bg-yellow-400 text-yellow-950` | `grayscale opacity-60` | 罗马、里约、夏威夷 |
| **绿色** | Green | `bg-emerald-600 text-white` | `grayscale opacity-60` | 温哥华、香港、马德里 |
| **深蓝** | Dark Blue | `bg-blue-700 text-white` | `grayscale opacity-60` | 蒙特利尔、新加坡 |
| **交通枢纽** | Transport | `bg-slate-700 text-slate-100` | `grayscale opacity-60` | 四大跨洲机场 |
| **公共事业** | Utility | `bg-teal-700 text-teal-100` | `grayscale opacity-60` | 水电与新能源 |

### 地产状态视觉编码：
- **无主地（可购买）**：格子边缘带有微弱呼吸微光（`ring-1 ring-emerald-400/50 hover:ring-2`）。
- **己方已拥有**：地块所属色边角标或所属玩家专属旗帜颜色。
- **队友地产（2v2）**：地块角标显示队友专属盾牌标记与浅金描边。
- **已抵押地产**：表面叠加 45° 斜向黑白斑马纹遮罩（`repeating-linear-gradient`）并呈现 60% 灰度，中间盖红色半透明“MORTGAGED / 已抵押”微倾斜印章。

---

## 🛠️ 三、 Tailwind CSS 常用微质感配方（Copy-Paste 预设）

### 1. 拟物桌游控制面板（Game Console Panel）
```html
<!-- 具备边缘倒角反光与深邃质感的面板 -->
<div class="rounded-2xl bg-gradient-to-b from-slate-800/95 to-slate-900/95 
            border border-white/10 shadow-[0_12px_36px_rgba(0,0,0,0.5)] 
            p-4 backdrop-blur-md relative overflow-hidden">
  <!-- 顶边缘高光条 -->
  <div class="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent"></div>
  <!-- 内容 -->
</div>
```

### 2. 实体纸质地契卡片（Property Deed Card）
```html
<div class="w-56 rounded-xl bg-[#FAF8F5] text-slate-900 border border-slate-300 
            shadow-[0_8px_20px_rgba(0,0,0,0.25)] p-3 font-sans select-none">
  <!-- 顶部色条与城市名 -->
  <div class="rounded-t-lg bg-emerald-600 text-white font-black text-center py-2 px-1 tracking-wider shadow-sm">
    <div class="text-[10px] tracking-widest opacity-80 uppercase">World Tour Deed</div>
    <div class="text-base font-bold">香港 / HONG KONG</div>
  </div>
  <!-- 租金明细列表：斑马线与清晰对齐 -->
  <div class="mt-2 text-xs divide-y divide-slate-200">
    <div class="flex justify-between py-1"><span>基础租金</span><span class="font-bold">$22</span></div>
    <div class="flex justify-between py-1 text-emerald-800"><span>1 栋房屋</span><span class="font-bold">$110</span></div>
    <div class="flex justify-between py-1 font-black text-rose-600"><span>地标大厦</span><span>$1,050</span></div>
  </div>
</div>
```

### 3. 已抵押印章盖章效果（Stamp Effect）
```html
<div class="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-grayscale pointer-events-none">
  <div class="border-2 border-dashed border-red-500/80 text-red-500 font-black text-sm px-3 py-1 
              -rotate-12 uppercase tracking-widest bg-red-950/60 rounded">
    已抵押
  </div>
</div>
```

---

## 🤖 四、 ChatGPT / 多 AI 协同提示词

当你在 **ChatGPT** 中开发或优化本项目的 UI 时，可直接使用以下 Prompt：
> “请遵循 `.agents/skills/tabletop-ui-aesthetics/SKILL.md` 的规范：为 [组件名称] 添加桌游拟物微质感。使用深色半透明磨砂亚克力面板、顶部高光细线、8 色街区语义色彩与阴影层次，避免扁平的 SaaS 后台风格。”
