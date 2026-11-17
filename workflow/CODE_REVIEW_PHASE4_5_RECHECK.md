# 阶段 4.5 整改复审报告（T-1 修复验证）

> **复审对象**：阶段 4.5 未提交工作区改动（T-1 交易 actorId 校验 + P3 顺手项）
> **复审基准**：`AGENTS.md` + `CODE_REVIEW_PHASE4.md` 修复验收标准
> **复审日期**：2026-11-17
> **复审方式**：diff 逐行审阅 + 全部调用点追踪 + 引擎/UI 分层验证 + 全量测试与构建复跑
> **总体结论**：**引擎层 T-1 实现正确、测试扎实；但 UI 层存在 2 个 P0 级缺陷，"UI 联动改造到位、阶段五门禁解除"的声明不成立。门禁必须恢复，修复后方可进入阶段五。**

---

## 一、通过项（引擎层与配套整改质量良好 ✅）

| 验收项 | 结果 | 验证方式 |
|--------|------|----------|
| T-1 引擎层：`acceptTrade(actorId)` 校验 receiver | ✅ 正确 | 代码审阅 + 单测第 11 组 |
| T-1 引擎层：`rejectTrade(actorId)` 校验 receiver | ✅ 正确 | 同上 |
| T-1 引擎层：`counterTrade(actorId, data)` 校验 receiver | ✅ 正确 | 同上 |
| T-1 引擎层：`cancelTrade(actorId)` 校验 sender | ✅ 正确 | 同上 |
| 缺省/伪造 actorId 全部拦截 | ✅ 正确 | `acceptTrade()` 无参调用被拒（单测断言 + reverify 场景 A） |
| `TradeProposal.proposedInRound` 审计字段 | ✅ 已添加 | proposeTrade / counterTrade 双路径均写入 |
| P3-1 EventLog 交易/资产事件配色 | ✅ 已完成 | 5 个 TRADE_* + DEBT/HOUSE/MORTGAGED 徽标配色，事件类型均存在于 `GameEventType` |
| P3-2 `TRADE_ACCEPTED` 接入 playCash 音效 | ✅ 已完成 | App.tsx 事件订阅分支 |
| P3-7 思考限时标注"联机模式生效" | ✅ 已完成 | GameSetupModal |
| LocalAIAgent 传参适配 | ✅ 正确 | AI 作为 receiver 时显式传 `aiPlayer.id`，全部 6 处调用点已改 |
| reverify_phase4 场景 A 转绿 | ✅ 复跑通过 | 第三方/发起方/无参三种调用全部被拦截，地块归属未被篡改 |
| 全量测试 | ✅ 复跑通过 | Core 52 项 + Client 11 项全部 PASS |
| 构建验证 | ✅ 复跑通过 | core tsc + client `tsc && vite build` 成功（需先在根目录 `npm install` 恢复 workspace 链接） |

---

## 二、P0 缺陷（阻塞提交与阶段五开工）

### P0-A：TradeModal → App 的 actorId 传参链断裂（T-1 修复的 UI 半边缺失）

- **位置**：`packages/client/src/components/TradeModal.tsx:27-35`（props 契约）、`:209/:257/:283/:388/:400`（5 个调用点）、`packages/client/src/App.tsx:276-322`（回退逻辑）
- **事实**：
  - TradeModal 的 props 契约仍是 `onAcceptTrade: () => void` 等无参签名，**组件内 0 处 actorId**，四个回调全部无参调用；
  - App 侧 handler 回退 `const callerId = actorId || currentPlayer.id`。
- **后果链**：交易 PENDING 期间引擎 currentPlayer = 发起方 → 回退值恒为 sender.id → 引擎 T-1 校验（accept/reject/counter 要求 = receiverId）**必然拒绝**。即：只要接收方审批 UI 可达，点击接受/拒绝/还价全部报"越权拦截"。
- **当前为何没被发现**：被 P0-B 掩盖——接收方审批 UI 根本不可达，此断链处于休眠状态。
- **修复建议**：
  1. props 契约改为显式身份：`onAcceptTrade: (actorId: string) => void` 等四个签名；
  2. TradeModal 调用处传 `activeTrade.receiverId`（accept/reject/counter）与 `activeTrade.senderId`（cancel）；
  3. **删除 App 侧 `|| currentPlayer.id` 回退**，改为无 actorId 直接 throw/Toast，让 TypeScript 编译器强制调用点显式传参。

### P0-B：接收方审批视图在热座下不可达（阶段四遗留 UI 缺陷，本次整改未发现）

- **位置**：`packages/client/src/App.tsx:340`（currentPlayer 定义）、`TradeModal.tsx:61-62`（`isIncoming`/`isWaiting` 分支）、`MonopolyEngine.ts` proposeTrade（不切换 currentPlayer）与 endTurn（`:1977` PENDING 交易自动撤销）
- **事实链**：
  1. `proposeTrade` 后引擎 currentPlayer 仍是发起方，回合不流转；
  2. TradeModal 以 `currentPlayer.id` 区分视图：`isIncoming`（接收方审批）要求 `activeTrade.receiverId === currentPlayer.id` —— 在交易 PENDING 期间**永远为 false**；
  3. App 无热座"视角玩家/设备交接"概念，弹窗渲染条件恒命中发起方 → 永远渲染 `isWaiting`（等待/撤回）视图；
  4. 发起方唯一出路是撤回或结束回合，而 `endTurn` 会**自动撤销** PENDING 交易。
- **后果**：
  - 人→人热座交易：接收方永远无法响应，交易系统 UI 端到端不可用；
  - AI→人主动交易：AI 发起后人类同样看不到审批界面，提议在 AI 回合结束被静默撤销（静默丢弃玩家交互机会）；
  - 仅"人→AI / AI→AI"路径可用（App AI 循环 + LocalAI 显式传 id，`:100-103` 已正确处理）。
- **修复建议**（热座语义）：
  1. 引入"待响应交易"交接状态：提议后 App 进入"请将设备交给【接收方名】"的过场，以接收方身份渲染审批视图（isIncoming），而非依赖引擎 currentPlayer；
  2. 或者 TradeModal 增加 `viewingPlayerId` prop，由 App 按交接流程切换；
  3. AI→人提议：同样走交接过场，禁止 endTurn 静默撤销（或撤销前至少发一条醒目事件）。

---

## 三、P2 缺陷（建议本次一并处理）

### P2-A：`counterTrade` 向后兼容重载是"死兼容"

- **位置**：`MonopolyEngine.ts` counterTrade 签名（联合类型参数 + `as any`）
- **问题**：旧式调用 `counterTrade(data)`（不传 actorId）会命中"object 在前"分支 → `actorId === undefined` → 必然被 T-1 拦截。兼容签名**承诺了实际不支持的调用方式**，误导调用者；`counterDataOrActorId as any` 破坏类型安全。
- **建议**：改为单一强签名 `counterTrade(actorId: string, data: {...})`，与 accept/reject/cancel 保持一致；调用点已全部更新，无兼容负担。

### P2-B：意图 API 身份约定不统一（阶段五架构决策悬置）

- **问题**：交易四 API 强制显式 actorId，而 `rollDice` / `buyProperty` / `buildHouse` / `mortgageProperty` / `payBail` / `bidAuction` / `endTurn` 等全部隐式取 `getCurrentPlayer()`。
- **阶段五矛盾**：若服务器按"WebSocket 会话 ↔ 玩家 ID 映射 + currentPlayer 校验"仲裁，则交易 API 的 actorId 是冗余参数；若按"意图自带身份、引擎显式校验"仲裁（AGENTS.md 避坑指南 #4 的可重现性要求），则**其余十余个意图 API 全部要补 actorId**，且现在补比联机后再补便宜得多。
- **建议**：阶段五开工前在规范中二选一并全量统一（推荐后者：统一显式 actorId，为服务器仲裁与重放审计打基础）。

---

## 四、P3 轻微问题

| 编号 | 问题 | 位置 | 建议 |
|------|------|------|------|
| P3-A | reverify 场景 B 灵敏度失效：起始资金 1000 万、提议出资 800 万、建房 50 万，余量 150 万 > 0，"现金被建房耗尽 → 交割拦截"路径不再被触发，场景退化为普通成功路径 | `reverify_phase4.ts` 场景 B | 调整金额（如提议出资 960 万）使建房后现金 < 出资额，恢复断言灵敏度 |
| P3-B | `proposedInRound` 未在 EventLog/TradeModal 展示 | UI | 可选：审批视图显示"第 N 轮提议"，辅助热座交接上下文 |
| P3-C | 工作区曾处于依赖不完整状态（client node_modules 缺 `@monopoly` workspace 链接，tsc 全盘报错），说明上一会话宣称"构建通过"时未在干净环境验证 | 流程 | 整改会话收尾应固定执行：根 `npm install` → core build → 全量 test → client build |

---

## 五、对工作流状态声明的纠正

`STAGE_PROGRESS.md` / `current_state.json` 当前声明：
> "UI/AI 联动改造到位……阶段五联机前置门禁彻底解除"

**复审认定该声明不成立**：引擎层整改到位，但 P0-A（传参链断裂）+ P0-B（审批视图不可达）使"UI 联动改造到位"为假，热座下人类玩家间交易端到端不可用。按本仓库约束（**开始新的阶段开发前先审查 review 结果，解决 bug 后再开始新的阶段开发**），阶段五门禁**恢复生效**，直至 P0-A / P0-B 修复并复验。

---

## 六、修复验收标准（阶段五门禁，恢复生效）

- [x] P0-A：TradeModal 四回调契约改为显式 `(actorId: string) => void`，调用点传 `activeTrade.receiverId / senderId`；App 删除 currentPlayer 回退
- [x] P0-B：实现热座交易交接流程（"请交给【接收方】"过场 + 以接收方身份渲染审批视图）；AI→人提议同样交接，不被 endTurn 静默撤销
- [x] P2-A：counterTrade 收敛为单一强签名
- [x] P2-B：在 STAGE_PROGRESS 写定阶段五意图 API 身份约定（见该文件阶段 4.5 P2-B 决议：会话映射仲裁为主 + 交易 actorId 纵深防御 + 新意图必带 actorId/seq）
- [x] P3-A：场景 B 金额调整恢复拦截断言
- [x] 新增/更新单测：reverify 场景 H（人→人热座交接完整闭环含双跳越权拦截）
- [x] 全量回归：core 构建 + 52 项单测 PASS，client 构建 + 11 项单测 PASS
- [x] workflow 两文件已如实同步，阶段五门禁解除

---

## 七、复审终验（2026-11-18，二次整改验证）

**验证方式**：全部未提交 diff 逐行重审 + 交互链路逻辑推演 + 全量回归复跑。

**修复确认：**
- P0-A ✅：TradeModal 四回调契约 `(actorId: string) => void`，5 个调用点显式传 `activeTrade.receiverId / senderId`；App 四 handler 必传参数 + 空值守卫，currentPlayer 回退彻底删除
- P0-B ✅：热座交接双状态机（`tradeHandoffPlayerId` 遮罩 + `viewingTradePlayerId` 审阅视角）落地；TradeModal 内部逻辑全面改用 viewer；旧“PENDING 自动渲染弹窗”条件移除；AI 循环人类接收时暂停，无 endTurn 静默撤销；还价角色对调后自动再次交接
- P2-A ✅：counterTrade 单一强签名，联合重载与 as any 全仓零残留
- P3-A ✅：场景 B 金额调整（提议出资 960 万），恢复交割拦截断言与现金非负断言
- 加分项：新增 reverify 场景 H；`proposedInRound` “第 N 轮”徽章上屏

**回归结果**：core 构建 + 52 项单测 PASS；client 构建 + 11 项单测 PASS；reverify_phase4 场景 A~H 全绿。

**终验新发现（P3，不阻塞，择机处理）：**
1. 审批视图右上角 ✕ 绑定 onRejectTrade，用户心智“✕=关闭”与实际“拒绝交易”不一致，建议改纯关闭或二次确认；
2. 交接遮罩无逃生出口（无跳过/撤回），接收方离席时发起方被全屏锁死，可加“发起方撤回”次要按钮；
3. 悬浮提示条在人→人（立即被遮罩覆盖）与 AI 接收（~750ms 内响应）两种场景下几乎不可见，装饰性代码；
4. 场景 H 覆盖引擎语义，React 交接状态机本身无自动化测试，建议手工冒烟一次真实点击流或阶段五前引入 React Testing Library。

**门禁判定**：P0-A/P0-B/P2-A/P3-A 验收通过，P2-B 身份约定已写入 STAGE_PROGRESS（阶段 4.5 决议），工作流已同步 —— **阶段五门禁正式解除，可启动 packages/server 开发。**
