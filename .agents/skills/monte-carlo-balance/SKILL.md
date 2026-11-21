---
name: monte-carlo-balance
description: 数值平衡、经济模型调优与蒙特卡洛对战模拟规范。在评估地产地价、租金阶梯、抽卡概率分布、起点薪资倍率及通过大规模无头模拟验证游戏时长与破产率时使用。
---

# 数值平衡与蒙特卡洛对战模拟规范 (`monte-carlo-balance`)

> **适用范围**：任何参与本项目的 AI 助手（Antigravity、ChatGPT、Claude 等）在调整游戏基础数值（地价、租金倍率、过路费、税率、卡牌收益）、设计新模式经济规则，或评估游戏整体平衡性时，必须严格执行本规范。

---

## 📊 一、 核心设计哲学：用概率与模拟终结“直觉拍脑袋”

大富翁与棋牌类游戏本质是**概率驱动的离散经济体系**。数值设计的成败直接决定游戏是否会出现“游戏时间拖沓成无底洞（死局）”或“一人垄断后其他人过快丧失逆转希望（极度滚雪球）”：
1. **闭环资金流守恒分析（Cash Flow Equilibrium）**：
   - **资金注入源（Faucet）**：经过/精确停留在起点薪水（默认 $2000）、机会/命运卡固定分红、免费停车场奖金池。
   - **资金沉淀与消耗源（Sink）**：购地与加盖建房款项、银行税收（所得税/奢侈税）、保释金（$500）、维修费用卡。
   - **玩家间转移（Player Transfer）**：租金、私人交易、拍卖溢价。
2. **黄金对战时长指标**：
   - 4 人局淘汰标准：**期望在 40~60 轮内决出胜负**，首位玩家破产期望在 **25~35 轮** 发生。

---

## 🎲 二、 核心理论基准：40 格棋盘非均匀概率与 ROI 模型

### 1. 真实棋盘落点热力图分布（Landing Probability）
由于以下规则的存在，40 格的落点分布**不是均匀的 1/40 (2.5%)**：
- **监狱核心引力格**：投出 3 次双数进监狱、抽到进监狱卡、精确踩中格 30（前往监狱），都会将玩家传送到格 10（探监/狱中）。
- **高频踩中街区（The Sweet Spots）**：从格 10 出狱后，掷出 6、7、8、9 点是双骰最高概率和，因此 **橙色街区（格 16~19，巴黎/纽约/柏林）** 与 **红色街区（格 21~24，东京/悉尼/阿姆斯特丹）** 拥有全棋盘最高的落点率（~3.1% / 轮），其定价与租金对胜负影响极大。

### 2. 地产投资回报期（Payback Period / ROI）计算公式
$$\text{预期单轮租金收益} = \text{该地块单轮踩中概率} \times \text{当前星级租金} \times (\text{存活对手人数})$$
$$\text{回本轮数 (Payback Rounds)} = \frac{\text{地价} + \text{房屋建筑累计成本}}{\text{预期单轮租金收益}}$$
- **健康数值区间**：
  - 1~2 栋房屋回本期通常在 15~20 轮。
  - 3 栋房屋及以上是“质变点”，回本期应骤降至 6~10 轮，保证积极建房的进攻型玩家获得确定性优势。

---

## 💻 三、 蒙特卡洛无头模拟器（Headless Simulator）架构

当修改底层数值时，严禁人工手动测试几十盘，必须编写或运行无头模拟脚本（在 Node.js 中以无 UI 形式运行 10,000 场完整游戏）：

```typescript
// 蒙特卡洛模拟运行器标准结构示例
interface SimulationResult {
  totalGames: number;
  avgTurnsToFirstBankruptcy: number; // 首位破产平均回合数
  avgGameLengthTurns: number;        // 整局平均结束回合数
  colorGroupWinRates: Record<string, number>; // 8色街区主导胜率
  frequentBankruptCauses: Record<string, number>; // 破产诱因分布（租金/税收/抽卡）
}

export function runMonteCarloSim(gameCount = 10000): SimulationResult {
  // 利用 packages/core 的纯 TypeScript MonopolyEngine 运行无头对局
  // 仅需传入轻量 LocalAI 策略，无任何 DOM/Canvas 依赖
  // ...
}
```

---

## 🤖 四、 ChatGPT / 多 AI 协同提示词

当你在 **ChatGPT** 中探讨或调整游戏平衡时，可直接发送：
> “请遵循 `.agents/skills/monte-carlo-balance/SKILL.md` 的规范：评估 [修改项，如：起点薪资从$2000提高到$3000 / 降低绿色街区加盖成本]。从资金注入/消耗比、落点热力图预期、回本周期（ROI）以及对 4 人局平均破产轮数的影响进行定量分析，并提供蒙特卡洛模拟验证思路。”
