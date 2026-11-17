# 阶段 2.5 修复后复审报告（Code Review Recheck Report）

> **审查对象**：`packages/core` 阶段 2.5 缺陷修复后的规则引擎（BUG-01 ~ BUG-11 修复复检 + 全量逻辑复审）
> **审查基准**：`AGENTS.md` 规则规范 + `workflow/CODE_REVIEW_PHASE1_2.md` 验收标准
> **审查日期**：2026-11-17（复审）
> **审查方式**：源码逐行审阅 + `npm test` 全量回归（38 项单测 100% PASS）+ `npm run simulate` 25 回合推演（正常）+ 针对性复现脚本 `packages/core/test/reverify_review.ts`
> **结论**：**上轮 11 项缺陷（BUG-01 ~ BUG-11）全部确认修复生效、资金守恒复检通过**；但本轮复审**新发现 2 项严重缺陷（BUG-12、BUG-13，均已脚本实锤复现）**与 1 项潜在设计缺陷（BUG-14）及若干轻微问题。**建议在进入阶段三前端开发前修复 BUG-12 与 BUG-13**（二者都会直接破坏前端可见的游戏公平性）。

---

## 一、上轮缺陷修复复检结论（BUG-01 ~ BUG-11）

| 编号 | 复检方式 | 结论 |
|------|----------|------|
| BUG-01 | 脚本复现：PAY_TO_PLAYERS 转账前后全场现金 45,000,000 → 45,000,000 | ✅ 修复生效，守恒 OK |
| BUG-02 | 回归单测 PASS（债务队列依次清算） | ✅ 修复生效 |
| BUG-03 | 回归单测 PASS（抵押后总资产按净权益计算） | ✅ 修复生效 |
| BUG-04 | 回归单测 PASS（实体卡持有 → 使用 → 归还原牌堆，计数无漂移） | ✅ 修复生效 |
| BUG-05 | 回归单测 PASS（破产路径奖池仅计实缴现金） | ✅ 修复生效 |
| BUG-06 | 回归单测 PASS（AWAITING_BUY_DECISION 阶段可抵押/卖房筹资） | ✅ 修复生效 |
| BUG-07 | 脚本复现：狱中第 3 回合强制保释 → 清算 → resolveDebt 后位置 10 → 14 补移动正确 | ✅ 修复生效（主路径） |
| BUG-08 | 回归单测 PASS（seq 单调递增，事件主体 playerId 正确） | ✅ 修复生效 |
| BUG-09 | 回归单测 PASS（他人公用设施落点重掷计租） | ✅ 修复生效 |
| BUG-10 | 回归单测 PASS（32 房 / 12 地标全局硬上限） | ✅ 修复生效 |
| BUG-11 | 源码核对：`UTILITY_MULTIPLIERS = { single: 40_000, both: 100_000 }` 注释已标注 1:10,000 换算口径 | ✅ 修复生效 |

资金守恒 Invariant 测试与 25 回合推演均通过。

---

## 二、新发现的严重缺陷（P0，已脚本实锤复现）

### BUG-12：双数计数跨玩家污染 —— 换人后下一位玩家“两次双数”即被误判入狱
- **位置**：`packages/core/src/engine/MonopolyEngine.ts`
  - `rollDice()`（掷出双数后先设置 `consecutiveDoubles` / `mustRollAgain`，再执行移动与落点结算）
  - `declareBankruptcy()` → `advanceToNextPlayer()`（换人流转时**未重置** `consecutiveDoubles` / `mustRollAgain`）
- **描述**：`consecutiveDoubles` 与 `mustRollAgain` 是"当前行动玩家"的回合内状态，但仅在 `endTurn()` 正常路径与入狱路径重置。当玩家掷出双数后因落地租金/税金**破产换人**时，该计数原样残留给下一位玩家。
- **复现**（`reverify_review.ts` → checkDoubleCarryover）：
  1. A 掷出 6+6（双数#1），落到 B 拥有的公用设施，租金付不起 → A 破产换人至 B；
  2. 换人后快照：`consecutiveDoubles=1`、`mustRollAgain=true`（**这是 A 的残留状态**）；
  3. B 第一次掷出 2+2 → 被引擎计为“连续第 2 次双数”；
  4. B 获得再掷机会后掷出 3+3 → 计为第 3 次 → **B 仅实际掷出 2 次双数即被强制入狱**。
- **影响**：直接违反“连续 3 次双数入狱”核心规则，可被前端肉眼观察到的不公平判定；同理 `mustRollAgain` 残留也可能影响下家回合语义。
- **修复建议**：在 `advanceToNextPlayer()` 内（换人即重置）加入 `this.consecutiveDoubles = 0; this.mustRollAgain = false;`。该函数是所有换人路径的必经收敛点，一处修复覆盖全部路径（破产换人、正常轮转等）。

### BUG-13：拍卖 FSM —— 已弃权的最高出价者仍能得标并扣款
- **位置**：`packages/core/src/engine/MonopolyEngine.ts` — `passAuction()` 与 `concludeAuction()`
- **描述**：`passAuction()` 将弃权者移出 `activeBidderIds`，但**不清理** `highestBidderId`；`concludeAuction()` 在全员弃权（`activeBidderIds.length === 0`）时直接按 `highestBidderId` 成交，**未校验得标者是否仍在活跃列表中**。
- **复现**（`reverify_review.ts` → checkAuctionDroppedBidderWins）：
  1. 利马拍卖，A 出价 200,000，B 出价 300,000（B 成为最高出价者）；
  2. B 弃权退出（活跃列表剩 A、C，但 `highestBidderId` 仍是 B）；
  3. A、C 依次全部弃权 → 活跃清空 → `concludeAuction()` 落槌；
  4. **结果：已弃权的 B 以 300,000 得标，被扣款 300,000，地块过户给 B** —— B 既退出了竞价又拿走了地。
- **影响**：资产错误过户 + 错误扣款；前端任意玩家“手滑弃权”即可触发，属于状态机公平性漏洞。
- **修复建议**（两处防御，任选或都做）：
  1. `passAuction()`：若弃权者即 `highestBidderId`，将 `highestBid` 归零、`highestBidderId` 置 null（竞价重新开始），或直接判流拍；
  2. `concludeAuction()`：成交前校验 `activeBidderIds.includes(highestBidderId)`，不满足则按流拍处理。

---

## 三、潜在设计缺陷（P2，当前不可达，建议防御性修复）

### BUG-14：`resolveDebt()` 债务队列非空分支丢弃挂起移动
- **位置**：`MonopolyEngine.ts` `resolveDebt()` 末段（推进 `debtQueue` 分支）
- **描述**：`pendingMoveAfterDebtClear` 在函数开头被取出并置 null，但仅在“队列清空”分支用于补执行移动；若推进队列时队列非空，`moveInfo` 被直接丢弃，狱中强制保释的本次掷骰移动丢失。
- **可达性分析**：当前公开 API 下该路径**暂不可达**——挂起移动仅在狱中第 3 回合强制保释时设置，而此时 `pendingDebt` 必为空（清算阶段无法掷骰），清算期间也无法产生新债务入队。故降级为 P2。
- **修复建议**：将 `moveInfo` 的补执行逻辑移到队列完全清空之后统一处理（即最终一笔债务结清时才执行挂起移动），保持状态机对未来扩展（如交易系统引入新债务源）的健壮性。

---

## 四、轻微问题（P3，不阻塞阶段三）

| 编号 | 问题 | 位置 | 说明 |
|------|------|------|------|
| P3-1 | `GO_BACK_SPACES` 事件 `from` 字段在回退跨过起点时计算错误（position 已先被修改） | `executeCardAction` | 仅影响事件数据展示，不影响状态 |
| P3-2 | `collectSalaryIfPassGo` 字段定义了但从未被读取（当前全部 ADVANCE 卡均为 true，无行为差异） | 卡牌系统 | 建议实现读取或删除字段 |
| P3-3 | 房规默认值仍全开（`doubleSalaryOnGo: true`、`freeParkingPool: true`），上轮 P2 建议未采纳 | `DEFAULT_GAME_CONFIG` | 建议保守默认（关），由开局设置显式开启 |
| P3-4 | `GameConfig.playerCount` 与实际 `players.length` 仍无交叉校验（上轮 P2 遗留） | 构造函数 / `start()` | 建议校验一致或直接以 players.length 为准 |
| P3-5 | 破产均分/转账使用 `Math.floor` 均分，零头（最多 n-1 元）蒸发 | `chargePlayerMoney` / `declareBankruptcy` | 金额量级下可忽略，建议注释标注或余数归银行 |
| P3-6 | 破产过户时抵押地块直接解除抵押、无赎回义务（官方规则：接收方需付抵押额或选择赎回） | `declareBankruptcy` | 属可接受简化，建议注释标注 |
| P3-7 | `useGetOutOfJailCard` 在 `heldJailCards` 为空但计数 > 0 时仍会伪造一张卡归还（降级回退路径） | `useGetOutOfJailCard` | 该路径仅外部直接篡改 `getOutOfJailCards` 时可达，建议改为抛错 |

---

## 五、值得肯定的设计（保持不动）

- 阶段 2.5 的 11 项修复全部真实生效，修复质量高：`debtQueue` 队列化、实体出狱许可证溯源归还、`seq` 单调序列号、按实扣款注入奖池等实现干净且都有对应回归单测。
- 资金守恒 Invariant 测试设计良好，25 回合推演全程无蒸发。
- 拍卖出价“仅剩一人即成交”、狱中双数出狱不再投、公用设施重掷计租等细节还原到位。

---

## 六、修复验收标准（建议作为阶段三启动前置门禁）

- [x] BUG-12 修复：`advanceToNextPlayer` 统一在换人时将 `consecutiveDoubles` 与 `mustRollAgain` 归零；附回归单测（复现“下家 2 次双数被误判入狱”场景）
- [x] BUG-13 修复：`passAuction` 弃权清理最高出价，`concludeAuction` 双重校验活跃列表，弃权者不得得标；附回归单测（复现“弃权者得标扣款”场景）
- [x] BUG-14 防御性修复：挂起移动在债务队列完全清空后统一补执行
- [x] `npm test` 全量回归 100% PASS（原 38 项 + 新增 3 项回归单测共 41 项）
- [x] `npm run simulate` 推演无异常
- [x] 复现脚本 `packages/core/test/reverify_review.ts` 中的 ❌ 场景全部转为 ✅（复审验收通过，门禁再次解除）

---

## 七、终验结论（pi 独立复检，2026-11-17）

> 修复方声明完成后，由审查方独立重跑全部验证，结论如下：

| 验证项 | 结果 |
|--------|------|
| BUG-12 修复代码审阅（`advanceToNextPlayer` 内统一重置双数计数与再掷标记，覆盖全部换人路径） | ✅ 到位 |
| BUG-13 修复代码审阅（`passAuction` 弃权清理最高出价 + `concludeAuction` 得标者活跃列表双重校验，双保险） | ✅ 到位 |
| BUG-14 修复代码审阅（挂起移动仅在 `debtQueue` 完全清空后统一补执行） | ✅ 到位 |
| P3-1（`GO_BACK_SPACES` 事件 `from` 字段改用 `oldPos`） / P3-4（`playerCount` 构造校验）顺手修复 | ✅ 到位 |
| `npm test` 全量回归（38 + 3 = 41 项） | ✅ 100% PASS |
| `npm run simulate` 25 回合推演 | ✅ 无异常 |
| `reverify_review.ts` 独立复现脚本重跑 | ✅ 原 BUG-12/13 两个 ❌ 场景均转为 ✅ |

**终验结论：BUG-12 / BUG-13 / BUG-14 全部修复确认，阶段三前置门禁正式解除。**
P3 遗留项（房规默认值全开、`collectSalaryIfPassGo` 未消费、出狱许可证降级回退路径）不阻塞阶段三，可在阶段四开局配置面板落地时一并处理。
