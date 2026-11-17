# 阶段四交易系统与房间配置代码审查报告（Code Review Report - Phase 4）

> **审查对象**：阶段四交付 —— 引擎交易系统（`MonopolyEngine.ts` 新增约 400 行 Trading FSM + `RoundAssetRecord` 资产历史）、`TradeModal.tsx`（约 600 行交互式交易中心）、`GameSetupModal` 升级（胜利模式/限时/房规全量配置）、`GameOverModal` 升级（SVG 资产折线图 + 产业矩阵）、`LocalAIAgent` 交易决策拓展、`Phase4_Trading.test.ts`（10 项）与 `Phase4_Client.test.ts`（3 项 AI 交易）
> **审查基准**：`AGENTS.md` 阶段四目标（开局参数自定义、玩家自由交易、结算与胜利画面）
> **审查日期**：2026-11-17
> **审查方式**：引擎交易代码逐行审阅 + 全部 UI 组件复核 + `npm test` 62 项全绿 + Monorepo 构建成功 + 针对性竞态复现脚本 `packages/client/test/reverify_phase4.ts`（7 组场景）
> **总体结论**：**功能完整、守恒正确、验收通过**。交易 FSM 的状态流转、双向校验、还价角色对调、撤销与破产清理全部正确；7 组竞态复现场景中 6 组通过。发现 **1 项 P2 设计留白（T-1，本地热座无害但阶段五联机前必须补）** 与少量 P3，不阻塞验收。

---

## 一、验收标准逐项核验（对照 AGENTS.md 阶段四目标）

| 目标 | 实现 | 结论 |
|------|------|------|
| 开局配置面板（人数/资金/胜负模式/限时/房规） | GameSetupModal：三种胜利模式联动（TARGET_CASH 目标资产输入、MAX_TURNS 轮数上限）、思考限时、自由交易/狱中收租/奖池/双薪/强制拍卖全开关 | ✅ 阶段三遗留 P3-6 一并补齐 |
| 交易系统状态机（双向地契+现金、同意/拒绝/还价） | 引擎 `proposeTrade/acceptTrade/rejectTrade/counterTrade/cancelTrade` + `validateTradeProposal` 全量校验；`TradeProposal` 类型 + 5 个 TRADE_* 事件 | ✅ 完整闭环 |
| 结算与胜利画面（资产折线图/排行榜） | `RoundAssetRecord` 每轮快照（开局/每轮结束/交易达成即时更新）+ GameOverModal SVG 纯代码折线图（Y 轴自适应、多玩家彩线、图例）+ 产业分布矩阵 | ✅ 超出预期 |

**专项复现结论**（`reverify_phase4.ts`，7 组）：
- ✅ C：还价链（原提议→还价→拒绝）不产生任何资产变动，提议链状态干净
- ✅ D：交易交割后全场总现金严格守恒（30,000,000 → 30,000,000）
- ✅ E：抵押地契过户后 `calculateTotalAsset` 按净权益正确计入（+200,000 精确）
- ✅ F：发起方 endTurn 自动撤销提议，撤销后 acceptTrade 被拒，资产安全
- ✅ G：AI 还价后角色对调正确，App AI 循环自然停止，人类资产不受影响
- ✅ B：PENDING 期间发起方建房耗资 → 交割时现金复核正确拦截（无负现金）
- ⚠️ A：见下文 T-1

---

## 二、P2 问题（不阻塞阶段五开发，但阶段五联机前必须解决）

### T-1：交易 API 无"调用者身份"概念 —— `acceptTrade()` 可被交易双方之外的调用者触发
- **位置**：`MonopolyEngine.ts` — `acceptTrade()/rejectTrade()/counterTrade()/cancelTrade()` 均无参数、不校验调用者
- **复现**（reverify_phase4.ts 场景 A）：p1 向 p2 发起交易后，**p3（第三方）调用 `acceptTrade()` → 交割照常执行**，地块过户、现金划转全部完成。
- **本地热座下的实际风险评估**：UI 层弹窗只对交易双方（`receiverId === currentPlayer.id || senderId === currentPlayer.id`）渲染，且人类操作天然代表自己——**当前模式无害**。
- **阶段五风险**：联机模式下客户端 A 伪造/重放 B 的 accept 意图，服务器若直接转发调用将放行越权交割。AGENTS.md 避坑指南 #4 要求"服务端权威仲裁"，交易正是最需要仲裁的路径。
- **修复建议**（阶段五开工前）：
  1. 所有交易 API 增加显式 `actorId` 参数：`acceptTrade(actorId)` 校验 `actorId === trade.receiverId`；`rejectTrade(actorId)` 同理；`counterTrade(actorId, data)` 校验为 receiver；`cancelTrade(actorId)` 校验为 sender。本地 UI 传当前玩家 id，零成本兼容；
  2. 顺手在 `proposeTrade` 的 `TradeProposal` 中冗余记录 `proposedInRound`（当前轮次），便于联机日志审计。

---

## 三、P3 轻微问题（记录在案，择机处理）

| 编号 | 问题 | 位置 | 说明 |
|------|------|------|------|
| P3-1 | EventLog `getBadgeColor` 未覆盖 5 个 TRADE_* 事件与 DEBT_RESOLVED/HOUSE_BUILT 等，全部落入默认灰色 | `EventLog.tsx:16` | 交易事件应有专属色徽（如琥珀/天蓝），一行 case 即可 |
| P3-2 | 交易达成无音效反馈（TRADE_ACCEPTED 未接入 soundFx，现有 playCash 可复用） | `App.tsx` 事件订阅 | 一行代码 |
| P3-3 | `TradeModal` 还价校验用本地 `currentPlayer.cash < offeredCash` 等手写判断，未复用引擎 `counterTrade` 的完整校验（含色组有房拦截）——引擎侧兜底存在，仅提示时机会滞后到点击后 | `TradeModal.tsx` validationResult | 可在 useMemo 中调用引擎侧模拟校验或接受现状（有 Toast 兜底） |
| P3-4 | `Phase4_Trading.test.ts` 通过 `engine['turnPhase'] = 'ACTIONS_ALLOWED'` 私有字段直写推进阶段（测试便利性可接受，但绕过了真实流转路径） | 测试 | 建议封装 helper 时注释标注 |
| P3-5 | 交易 PENDING 时接收方若为人类但不在自己的回合（发起方仍可 endTurn 撤销），接收方无"对方撤回"的显式提示事件类型（复用 TRADE_CANCELLED，消息文案可区分主动撤回/超时撤销） | 引擎 | 文案层面优化 |
| P3-6 | `RoundAssetRecord` 在交易达成的 `acceptTrade` 与每轮 `advanceToNextPlayer` 双路径记录，同一轮多条记录采用"覆盖同轮"策略 —— 正确，但注释中未说明设计意图 | `recordAssetSnapshot` | 补一行注释 |
| P3-7 | GameSetupModal 的 `turnTimeoutSeconds` 配置后引擎并不消费（阶段五服务端倒计时才用），UI 未标注"联机模式生效" | `GameSetupModal.tsx` | 加提示文案 |

---

## 四、值得肯定的设计（保持不动）

1. **交易校验纵深防御**：`proposeTrade` 全量校验（持有权/色组无房/现金/去重/非空）→ `acceptTrade` **二次复核**（资金+地产最新状态）——复现场景 B 证明 PENDING 期间的状态变化（建房耗资）会被交割时正确拦截，无负现金可能。
2. **还价机制的角色对调实现干净**：`counterTrade` 将原 receiver 变为新 sender，`counterProposalId` 链式溯源，旧提议 `COUNTERED` 状态封闭不可复活；复现场景 C/G 确认提议链无资产泄漏。
3. **回合边界与破产清理完备**：endTurn 自动撤销 pending 提议、破产玩家相关提议即时作废（`declareBankruptcy` 内清理）——两类最常见的"悬空提议"竞态都被覆盖。
4. **`canOfferPropertyForTrade` 的官方规则还原准确**：同色组任一地块有房即整组禁售（含地标），与"抵押须先拆房"的既有规则口径一致；UI 侧同步用引擎方法做禁用态（复用阶段 3.5 的 UI-1 经验）。
5. **AI 交易决策质量高**：垄断集齐 2.2x 溢价、被破坏垄断 3.5x 惜售、阻止对手集齐溢价、100 万安全底线、60%~105% 区间还价补差——分层估值逻辑清晰可解释，且 3 项专项单测覆盖接受/拒绝/还价三分支。
6. **协同预警（synergyAlerts）**：交易面板实时提示"达成后我将集齐垄断/警惕对方集齐垄断"，把深度策略信息可视化，体验加分。
7. **资产折线图零依赖**：纯 SVG path 计算 + Y 轴自适应取整，不引第三方图表库，与音效的零资源哲学一致。

---

## 五、修复验收标准（T-1 随阶段五开工前处理；P3 择机）

- [ ] T-1：交易 API 增加 actorId 校验（acceptTrade/rejectTrade/counterTrade/cancelTrade 四处 + UI 传参改造 + 回归 62 项单测）
- [ ] P3-1/P3-2：EventLog 交易事件配色与达成音效（5 分钟工作量）
- [ ] 回归：`npm test` 62 项 + `reverify_phase4.ts` 场景 A 转绿（第三方调用被拒）

---

## 六、结论

阶段四交付完整且严谨：交易 FSM 状态闭环、双向校验纵深、还价对调、撤销与破产清理全部正确，资金守恒与净资产口径经复现验证无误；开局配置与终局可视化超出验收基线。**T-1（交易 API 无调用者身份）是唯一需要在阶段五联机开工前补的洞**——本地热座无害，但它是权威服务器仲裁的第一块拼图，建议作为阶段五的前置任务。**同意验收通过，进入阶段五。**
