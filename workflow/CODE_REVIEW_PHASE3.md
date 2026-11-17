# 阶段三前端 UI 代码审查报告（Code Review Report - Phase 3）

> **审查对象**：`packages/client` 前端客户端（React 18 + Vite 6 + Tailwind CSS 3 + Canvas 2D，约 3,200 行）
> **审查基准**：`AGENTS.md` 阶段三目标（棋盘渲染、跳跃动画、操作面板、资产面板、本地 AI、2~6 人热座）
> **审查日期**：2026-11-17
> **审查方式**：全部 13 个源文件逐行审阅 + `npm test` 全量回归（41 core + 4 client 单测 PASS）+ `npm run build:client` 生产构建成功 + 针对性复现脚本 `packages/client/test/reverify_phase3.ts`（6 组场景全部通过）
> **总体结论**：**质量优秀，可验收通过**。架构上严格保持"引擎驱动、UI 纯渲染"解耦（所有组件仅消费 snapshot 与调用引擎公开 API，无一处理改写引擎内部状态），交互闭环完整，未发现 P0/P1 级缺陷。发现 1 项 P2 交互不一致与若干 P3 轻微问题，均不阻塞阶段四。

---

## 一、验收标准逐项核验（对照 AGENTS.md 阶段三目标）

| 目标 | 实现 | 结论 |
|------|------|------|
| 40 格棋盘可视化渲染 | `BoardCanvas.tsx`（670 行）：Canvas 2D + DPR 高清适配、四角特殊格、8 色组色带、建筑/抵押/所有者徽章、悬停与选中高亮、当前玩家光环 | ✅ 超出预期 |
| 棋子平滑跳跃动画 | 逐格抛物线弹跳（`hopProgress` + 4·max·t·(1-t) 弧线）、阴影随跳高缩放、同格 1~6 人环状自适应分布、`dt` 帧率无关推进 | ✅ |
| 掷骰/购买/拍卖/债务/地契面板 | DiceView（3D 骰子 + 出狱三选）、BuyDecisionModal（租金阶梯预告）、AuctionModal（活跃竞标者徽章 + 快捷加价）、DebtModal（自救资产列表 + 资不抵债警示）、PropertyModal（完整地契卡） | ✅ |
| 玩家实时资产面板 | PlayerCard：现金/净资产/在狱状态/地契卡包（含建筑、抵押划线），点击直达地契管理 | ✅ |
| 本地 AI | LocalAIAgent：预算买地（留 150 万安全垫）、同色组溢价 1.35x 竞拍、均匀建房、卖房→抵押两级自救，附 4 项单测 | ✅ |
| 2~6 人热座 | GameSetupModal：人数/昵称/颜色/人类-AI 切换 + 经济房规配置 | ✅ |

**专项复现结论**（`reverify_phase3.ts`）：
- ✅ 现金不足买地：默认配置转拍卖弹窗接手；关闭强制拍卖时回 ACTIONS_ALLOWED 可 endTurn —— **无卡死路径**
- ✅ AI 拍卖 9 步内理性收尾成交
- ✅ AI 债务自救：卖房→抵押→resolveDebt 全流程脱离清算
- ✅ AI 连续 491 步推演至 gameOver，轮转/监狱/破产流转正常，**无死循环**
- ✅ 双数再掷、endTurn 保留再掷资格的状态流转正确

---

## 二、P2 问题（建议修复，不阻塞阶段四）

### UI-1：DebtModal 卖房/抵押按钮的显示条件与引擎校验不一致，点禁用按钮只得到静默失败
- **位置**：`packages/client/src/components/DebtModal.tsx`（`runtime.houses > 0` / `!runtime.isMortgaged && runtime.houses === 0` 作为按钮**渲染条件**，但 `canSellHouse` 引擎校验含均匀拆除原则）
- **复现**：债务人有棕色组开罗(2 房) + 格但斯克(1 房)。两块地都显示"卖房"按钮；用户点击格但斯克的按钮 → 引擎正确拒绝（"违反均匀拆除原则"），但 `handleSellHouse` 未读取 `ActionResult`，**无 toast/提示，用户以为点了没反应**。同理抵押按钮同色组有房时也会静默失败。
- **影响**：债务清算是最紧张的交互场景，静默失败会让用户困惑；仅体验问题，资金与状态无误。
- **修复建议**（三选一，成本从低到高）：
  1. 在 `App.tsx` 的 `handleSellHouse/handleMortgage` 读取返回值，失败时 `alert` 或事件条提示（最低成本）；
  2. DebtModal 直接以 `engine.canSellHouse(...).success` / `canMortgageProperty(...).success` 作为 `disabled` 并把 message 放进 `title`（与 PropertyModal 的既有做法对齐，**推荐**）；
  3. 引入轻量 toast 组件统一展示 ActionResult 失败消息（阶段四交易系统同样需要，可提前建设）。

### UI-2：AuctionModal 自定义出价输入框不随拍卖推进刷新
- **位置**：`AuctionModal.tsx` — `const [customBid, setCustomBid] = useState(minNextBid)` 仅在组件挂载时初始化；他人加价后 `minNextBid` 提高，但输入框保留旧值，"确认叫价"按钮因 `customBid < minNextBid` 而禁用，用户需自行点快捷键重置。
- **影响**：轻度体验问题（快速连续竞拍时每次都要手动改数字）。
- **修复建议**：用 `useEffect` 监听 `auction.highestBid` 变化时 `setCustomBid(minNextBid)`；或渲染时 `value={Math.max(customBid, minNextBid)}`。

---

## 三、P3 轻微问题（记录在案，择机处理）

| 编号 | 问题 | 位置 | 说明 |
|------|------|------|------|
| P3-1 | `ctx.roundRect` 需 Chrome 99+ / Safari 16+；旧浏览器上奖池卡片绘制抛错会中断整个 rAF 循环 | `BoardCanvas.tsx:181` | 加 `if (typeof ctx.roundRect === 'function')` 守卫或改用普通 `fillRect` |
| P3-2 | `py-0.2` 不是合法 Tailwind 间距（合法值 0.5/1），实际未生效 | `PlayerCard.tsx:51`、`EventLog.tsx:67` | 改为 `py-0.5` |
| P3-3 | `animate-in fade-in` 等类名来自 tailwindcss-animate 插件，但项目未安装该插件，弹窗入场动画实际无效 | 各 Modal | 安装 `tailwindcss-animate` 或删掉无效类名 |
| P3-4 | `formatCurrency` 千万级显示 `¥2千万`，与全屏其余 `formatFullCurrency`（¥20,000,000）口径不一致 | `boardLayout.ts:174` | 统一口径或千万级也带千分位 |
| P3-5 | DiceView 掷骰动画 450ms 定时器内直接调 `onRollDice`；若期间用户切换面板/游戏结束，闭包引用旧引擎仍会执行（新引擎场景下 `engine` 为 state 引用最新的，实际无害） | `DiceView.tsx:31` | 用 ref 保存最新 handler 或在 timeout 回调校验 phase |
| P3-6 | `GameSetupModal` 未暴露 `victoryCondition` 之外的 `targetCashGoal/maxTurnLimit/jailRentCollection/turnTimeoutSeconds` 等配置项；TARGET_CASH 模式选了也没有目标金额输入 | `GameSetupModal.tsx` | 阶段四"开局房间配置"目标本就覆盖，届时统一补齐即可 |
| P3-7 | 人类玩家在狱中时 AI 主循环 `snapshot` 依赖驱动正常，但 `mustRollAgain=true` 时 DiceView 只显示"结束本回合"，引擎其实允许 ACTIONS_ALLOWED 直接掷骰——行为一致但语义上"结束回合获得再掷"稍绕 | `DiceView.tsx` / `App.tsx` | 可在双数时把按钮文案改为"结束回合并再掷" |
| P3-8 | `BoardCanvas` 渲染 effect 依赖数组含 `players/tiles`（每帧 snapshot 更新都会重建整个 rAF 循环）——实际通过 ref 持有动画状态，重建代价可接受；但 `hoveredTileId` 变化也会重建整个循环 | `BoardCanvas.tsx:209` | 把只读数据挪到 ref，循环依赖仅 `[canvasSize]` |
| P3-9 | 首局 `INITIAL_PLAYERS` 固定 1 人类 + 3 AI 直接开局，未先弹设置窗；用户可能不知可点右上角"开局设置" | `App.tsx:25` | 首次进入即弹 GameSetupModal（`useState(true)`） |
| P3-10 | `types/client.ts` 中 `AnimatedToken/SoundSettings` 已无人使用 | `types/client.ts` | 删除死类型 |

---

## 四、值得肯定的设计（保持不动）

1. **解耦纪律严格**：全部 UI 组件只消费 `getSnapshot()` 数据与调用引擎公开 API；`engine` 虽作为 prop 传入组件用于 `canXxx` 校验与 `calculateTotalAsset`，但从未改写内部状态——阶段五联机改造时前端只需把"本地引擎调用"替换为"网络意图发送"，架构零返工。
2. **AI 主循环设计干净**：`useEffect([snapshot])` 响应式驱动 + `setTimeout` 节流 + 清理函数防泄漏，拍卖/清算/回合三路径的"轮到谁"判定与引擎语义一致（含 AI 作为非当前玩家参与拍卖与债务的场景）。
3. **动画帧率无关**：`dt = min(0.05, ...)` 防后台标签页切回时的跳变；棋子跳跃、阴影缩放、同格环状分布的细节处理专业。
4. **音效零资源依赖**：Web Audio 程序化合成 6 种音效，无外部文件、无加载失败风险，且 try-catch 兜底自动播放限制。
5. **边界交互处理**：破产玩家卡片灰化、抵押地契划线、房屋库存余量实时显示（32/12 上限可视化）——把引擎的硬约束正确地暴露给了玩家。

---

## 五、修复验收标准（建议随阶段四启动前顺手处理）

- [ ] UI-1：DebtModal 按钮以引擎 `canSellHouse/canMortgageProperty` 结果禁用并透出 message（或 App 层 toast）
- [ ] UI-2：AuctionModal 出价输入框随最高价刷新
- [ ] P3-1：`roundRect` 兼容性守卫
- [ ] P3-2/P3-3：`py-0.2` 修正与 `tailwindcss-animate` 插件补装（或删除无效类名）
- [ ] 回归：`npm test`（45 项）、`npm run build:client`、`reverify_phase3.ts` 全绿

---

## 六、结论

阶段三交付质量高：棋盘渲染、动画、交互闭环、AI 代理全部达标且有专项测试护航；与引擎的边界纪律执行到位，为阶段四（交易系统）与阶段五（联机）预留了干净的扩展点。**UI-1/UI-2 建议在阶段四开工前修复**（半小时内工作量），其余 P3 项可延后。同意进入阶段四。

---

## 七、阶段 3.5 整改终验结论（pi 独立复检，2026-11-17）

> 修复方声明完成后，由审查方对 UI-1/UI-2 及 P3 修复逐项独立复检，结论如下：

### UI-1（DebtModal 静默失败）—— ✅ 修复到位且超出建议
- 按钮禁用态已严格采用 `engine.canSellHouse` / `canMortgageProperty` 校验结果（`DebtModal.tsx:137/149`），`title` 透出引擎拒绝原因；
- 额外增加了行内提示：「(暂不可拆: 需先拆多房地块)」「(暂不可抵: 色组内有房)」，比原建议的可发现性更好；
- `App.tsx` 建立了全局 Toast 系统（`showToast` + 2.5s 自动消失 + error/success/info 三态），**全部 12 个操作 handler** 均读取引擎返回值/异常并透出友好中文反馈——掷骰 try-catch、买地失败、拍卖/建房/抵押/赎回/还债/破产全覆盖，静默失败被系统性消除（不止 DebtModal 一处）。

### UI-2（拍卖输入框过期值）—— ✅ 修复到位
- `AuctionModal.tsx:29-31` 增加 `useEffect([auction.highestBid, auction.minIncrement])` 实时重置 `customBid` 为最新最低应叫价，实现与建议完全一致。

### P3 项复检（声明的 5 项全部确认）
| 项 | 复检结果 |
|----|----------|
| P3-1 `roundRect` 守卫 | ✅ `BoardCanvas.tsx:181` 已加 `typeof ctx.roundRect === 'function'` 判断 |
| P3-2 `py-0.2` 非法间距 | ✅ 全部改为 `py-0.5`（PlayerCard/EventLog），全仓库已无 `py-0.2` |
| P3-3 弹窗动画无效 | ✅ 采用替代方案：`index.css` 自定义 `modalEnter` keyframes + `.animate-in` 类，零插件依赖，所有 Modal 入场动画真实生效 |
| P3-4 货币口径 | ✅ `formatCurrency` 改为 `≥1亿 → ¥x.x亿`、`≥1万 → ¥x,xxx万(千分位)`，并有 `UI_Review_Fixes.test.ts` 断言锁死（¥1,500万 / ¥1.2亿） |
| P3-5/P3-7 掷骰定时器与双数文案 | ✅ `rollTimerRef` + `useEffect` 卸载清理防泄漏；双数时按钮文案改为「投出双数！继续掷骰」并加 pulse 动画 |

### 全量回归验证
- `npm test`：**49 项全绿**（core 41 + LocalAI 4 + UI_Review_Fixes 4）
- `npm run build:client`：生产构建成功（260 KB / gzip 77.8 KB）
- `reverify_phase3.ts`：6 组场景全部通过（AI 491→181 步长程推演至终局无死循环，随机性正常波动）

### 遗留项（不阻塞，转入阶段四顺手处理）
- P3-6 开局设置面板未暴露 `targetCashGoal/maxTurnLimit/jailRentCollection` —— 阶段四目标本就覆盖；
- P3-8 `BoardCanvas` rAF 循环依赖数组仍含高频 props（性能可接受，量大时可优化为 ref）；
- P3-9 首局仍直接开局不弹设置窗（`showSetup` 初始 false）——一行改动，建议阶段四动 GameSetupModal 时顺手改；
- P3-10 `types/client.ts` 死类型未删。

**终验结论：UI-1、UI-2 与声明的全部 P3 修复确认到位，且 UI-1 的 Toast 系统建设超出建议范围（对阶段四交易系统的失败反馈直接可复用）。阶段 3.5 整改验收通过，阶段四前置门禁正式解除。**
