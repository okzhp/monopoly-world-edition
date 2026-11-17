# 阶段一/二代码审查报告（Code Review Report）

> **审查对象**：`packages/core` 纯逻辑规则引擎（阶段一：核心规则 + 阶段二：资产运作系统）
> **审查基准**：`AGENTS.md` 规则规范与避坑指南
> **审查日期**：2026-11-17
> **审查方式**：源码逐行审阅 + 27 项现有单测回归（全部 PASS）+ 5 个针对性复现脚本验证
> **结论**：架构质量高（纯 TS 无头引擎、RNG 可注入、事件系统、快照序列化均符合规范），但存在 **5 项严重缺陷（已逐一复现）** 与 6 项中等规则还原度缺口。**必须在进入阶段三（前端 UI）之前全部修复严重缺陷并补齐守恒测试，否则前端渲染的资产将与引擎账目对不上。**

---

## 一、严重缺陷（P0，已脚本复现验证）

### BUG-01：PAY_TO_PLAYERS 卡的资金凭空消失
- **位置**：`packages/core/src/engine/MonopolyEngine.ts:1467`（`chargePlayerMoney`）
- **描述**：`creditor === 'PLAYERS'` 时，债务人的钱被扣除但不支付给任何玩家，直接蒸发。
- **复现**：A 触发「当选商会会长」向 B、C 各付 500,000 → 全场总资金 45,000,000 → 44,000,000（净蒸发 1,000,000）。
- **影响**：该卡每触发一次，货币体系净蒸发 `amount × 玩家数`。
- **修复建议**：`PAY_TO_PLAYERS` 分支改为逐个玩家调用 `chargePlayerMoney(player, amount, other.id, 'CARD')`，移除 `'PLAYERS'` 特殊债权人标识；或在 `chargePlayerMoney` 内将 `'PLAYERS'` 展开为逐人转账。

### BUG-02：COLLECT_FROM_PLAYERS 多玩家欠款时 pendingDebt 被覆盖丢失
- **位置**：`packages/core/src/engine/MonopolyEngine.ts:1493`（`chargePlayerMoney`）
- **描述**：`pendingDebt` 为全局单例。循环向多个玩家收款时，后一个欠款人覆盖前一个的债务记录，前者的债务凭空消失（保留现金不付）。
- **复现**：B、C 同时欠 A 钱且均现金不足（有清算资产）→ `getDebtState().debtorId === 'C'`，B 的债务丢失。
- **根因**：全局单一 `BANKRUPTCY_CLEARING` 状态机无法表达"多个并行债务人"。
- **修复建议**：`pendingDebt` 改为队列（`pendingDebts: DebtState[]`），逐个清算；或 COLLECT_FROM_PLAYERS 场景下采用"欠款玩家立即强制清算（自动拆房/抵押变现）"的简化结算，避免并行债务状态。

### BUG-03：抵押后总资产虚增，污染胜负判定
- **位置**：`packages/core/src/engine/MonopolyEngine.ts:1834`（`calculateTotalAsset`）
- **描述**：总资产按地价全款计算，不扣除已抵押部分。抵押获得的现金 + 全价地价 = 资产凭空虚增。
- **复现**：抵押新加坡（得现款 2,000,000）后总资产 19,000,000 → 21,000,000（虚增 200 万）。
- **影响**：`TARGET_CASH` 竞速制可被"抵押刷资产"作弊触发胜利；`MAX_TURNS` 结算排名同样失真。
- **修复建议**：已抵押地块按 `price - mortgageValue`（或仅抵押残值）计入总资产。

### BUG-04：出狱许可证归还污染牌堆
- **位置**：`packages/core/src/engine/MonopolyEngine.ts:345-352`（`useGetOutOfJailCard`）
- **描述**：使用后向 CHANCE 弃牌堆归还一张伪造卡（`id: 'used_get_out_of_jail'`）：
  1. 牌堆总数 32 → 33（卡在玩家手中本应净 -1，凭空多一张）；
  2. 若许可证来自命运行李箱牌堆，却归还到机会牌堆，两堆数量永久漂移。
- **根因**：`PlayerState.getOutOfJailCards` 只存数量不存卡对象，无法溯源归属牌堆。
- **修复建议**：`PlayerState` 改为持有 `getOutOfJailCards: CardDefinition[]`（或记录来源 deck），使用时归还原牌堆原卡。

### BUG-05：税/罚金先入奖池、后扣款，破产时资金凭空产生
- **位置**：`packages/core/src/engine/MonopolyEngine.ts:459`（TAX）、`:1320`（PAY_MONEY 卡）
- **描述**：`freeParkingPoolAmount += amount` 发生在 `chargePlayerMoney` 之前。若玩家因此破产（实际一分未付、现金清零），奖池却已计入这笔钱 → 货币凭空创造。
- **修复建议**：先扣款成功后再注入奖池；或破产路径下回滚奖池金额。

---

## 二、中等问题（P1，规则还原度缺口）

| 编号 | 问题 | 位置 | 修复建议 |
|------|------|------|----------|
| BUG-06 | 买地前无法抵押筹资：`AWAITING_BUY_DECISION` 阶段 `canMortgageProperty`/`canSellHouse` 均被拒绝，官方规则允许玩家变卖资产凑钱买地 | `MonopolyEngine.ts:526`、`:1176` | 将 `AWAITING_BUY_DECISION` 加入抵押/卖房允许阶段列表 |
| BUG-07 | 强制保释清算后移动丢失：狱中第 3 回合付保释金触发债务清算时跳过 `executePlayerMove`，`resolveDebt` 后直接 `ACTIONS_ALLOWED`，该次掷骰步数被吞 | `MonopolyEngine.ts:276-283` | 记录"清算完成后需补移动"的挂起状态，`resolveDebt` 后补执行 |
| BUG-08 | 事件顶层 `playerId` 恒为当前行动玩家：`DEBT_PENDING` 等涉及第三方的事件（B 欠 A 钱）顶层 `playerId` 是行动者而非债务人，前端按此消费必出错 | `MonopolyEngine.ts:132`（`emit`） | `emit` 增加 `subjectPlayerId` 参数，事件主体显式传入 |
| BUG-09 | 公用事业卡牌落点租金沿用旧骰子点数：官方「前往最近公用事业」卡要求重新掷骰计租 | `executeCardAction` → `ADVANCE_NEAREST_UTILITY` | 落点为 UTILITY 时重新掷骰或按规范固定口径并写入文档 |
| BUG-10 | 房屋短缺上限未实现：官方规则全局 32 房 / 12 地标的短缺博弈是重要策略层，目前无全局房屋库存概念 | `buildHouse` | 引擎内维护全局房屋/地标库存，短缺时拒绝建造或触发抢购 |
| BUG-11 | 文档与实现口径冲突：AGENTS.md 写公用事业租金「点数 ×4 / ×10」，实现是「每点 40,000 / 100,000」；所得税 200 万与经典值差异亦未标注 | `boardData.ts` + `AGENTS.md` | 统一口径：更新 AGENTS.md 标注世界之旅币值换算，或调整实现 |

---

## 三、轻微问题（P2）

- `GameConfig.playerCount` 与构造函数实际 `players.length` 无交叉校验，`start()` 也不检查。
- `DEFAULT_GAME_CONFIG` 中 `doubleSalaryOnGo`、`freeParkingPool` 等房规默认全开；AGENTS.md 定义为可选房规，默认值建议保守（关）。
- 面向阶段五的 Action 序列号/流水号尚未预留（AGENTS.md 避坑指南 #4 要求状态可重现），建议现在就在 `GameEvent` 上加单调递增 `seq`。
- 拍卖出价上限只看现金（`bidAuction`），不允许"出价后抵押筹资"，属可接受简化，建议注释标注。

---

## 四、测试覆盖盲区（现有 27 项单测全部通过但未拦截以上问题）

1. **资金守恒断言**：全场总现金在交易/卡牌/税收前后不变的 invariant 测试。
2. **多玩家同时欠款**的 COLLECT_FROM_PLAYERS 场景。
3. **抵押状态下的总资产/胜负判定**（TARGET_CASH / MAX_TURNS）。
4. **出狱许可证完整生命周期**（抽取 → 持有 → 使用 → 归还）后的牌堆计数。
5. **破产路径下奖池金额**的正确性。

---

## 五、值得肯定的设计（保持不动）

- 逻辑/表现解耦彻底：零 DOM/网络依赖，`getSnapshot()` 深拷贝序列化，前后端可复用。
- 均匀建造/均匀拆除判定（`houses > min` / `houses < max`）严格正确。
- 抵押期间免收租、同色组有抵押取消空地翻倍——细节到位。
- `DiceRoller` / `CardDeckManager` 支持注入 RNG，测试确定性良好。
- 拍卖 FSM 的"出价后仅剩一人即成交 / 全员弃权流拍"边界处理正确（已验证）。

---

## 六、修复验收标准（进入阶段三的前置门禁）

- [x] BUG-01 ~ BUG-05 全部修复，每个缺陷附一个能复现原问题的回归单测（位于 `packages/core/test/Phase2_5_Regression.test.ts`）
- [x] 新增"资金守恒 invariant"测试：随机种子下跑完推演，资金、资产与奖池严格守恒，无蒸发无凭空造币
- [x] BUG-06 ~ BUG-11 逐项修复（买地阶段抵押变现、强制保释清算后补移、事件序列号与主体纠偏、公用设施卡重掷、32房/12地标全局上限、文档口径对齐）
- [x] `npm test`（原 27 项 + 新增 11 项回归单测共 38 项）100% PASS
- [x] `npm run simulate` 25 回合推演无异常
- [x] 修复完成后更新 `current_state.json` 与 `STAGE_PROGRESS.md`，阶段 2.5 验收通过，阶段三前置门禁解除
