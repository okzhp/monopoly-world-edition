import assert from 'node:assert';
import { MonopolyEngine } from '@monopoly/core';

/**
 * 阶段四交易系统复审专项复现脚本（审查复检用）
 * 聚焦交易 FSM 的并发竞态、越权调用与资产守恒边界
 */

console.log('🧪 Phase 4 Trading 复审复现脚本...\n');

function mkEngine(config: any = {}, players: any[] = [
  { id: 'p1', name: '玩家1', isAI: false },
  { id: 'p2', name: '玩家2', isAI: false },
  { id: 'p3', name: '玩家3', isAI: false },
]) {
  const engine = new MonopolyEngine(players, config);
  engine.start();
  return engine;
}

function toActions(engine: MonopolyEngine) {
  (engine as any).turnPhase = 'ACTIONS_ALLOWED';
}

// ============================================================
// A. 竞态复现：交易 PENDING 期间，第三方玩家（非交易双方）能否调用 acceptTrade？
// 已修复 T-1：acceptTrade/rejectTrade/counterTrade/cancelTrade 严格校验调用者 actorId
// 风险场景：p1 向 p2 发起交易，AI/误操作让 p3 界面调用 acceptTrade -> 必须被严格拦截！
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  p1.properties.push(1);
  (engine as any).tiles[1].ownerId = 'p1';
  toActions(engine);

  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 1_000_000,
  });

  // 1. 第三方 p3 尝试调用 acceptTrade
  const resP3 = engine.acceptTrade('p3');
  console.log(`  [A] 交易双方之外的调用者 (p3) 触发 acceptTrade: success=${resP3.success}，msg="${resP3.message}"`);
  assert.strictEqual(resP3.success, false, '第三方调用 acceptTrade 必须被拒绝！');

  // 2. 发起方 p1 尝试接受自身提议
  const resP1 = engine.acceptTrade('p1');
  assert.strictEqual(resP1.success, false, '发起方调用 acceptTrade 必须被拒绝！');

  // 3. 省略 actorId 调用
  const resNoActor = engine.acceptTrade();
  assert.strictEqual(resNoActor.success, false, '未传 actorId 必须被拒绝！');

  // 4. 验证地块1归属未被篡改
  assert.strictEqual((engine as any).tiles[1].ownerId, 'p1', '地块1归属依然为 p1');
  console.log('      ✅ [A] T-1 越权拦截生效：第三方与非接收方调用 acceptTrade 全部被拒！');
}

// ============================================================
// B. 竞态复现：p1 发起交易 PENDING 中，p1 能否在同回合先建房/抵押再 accept？
// 交割时 acceptTrade 重新复核资金，但复核 canOfferPropertyForTrade 不校验"现金是否被建房耗尽"以外的状态变化
// 场景：p1 提议出资 960 万 -> 之后 p1 建房花掉 50 万 -> 现金剩 950 万 < 960 万 -> p2 accept -> 现金复核拦截！
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;

  // p1 拥有棕色组完整两块（可建房，每栋房 500,000）
  p1.properties.push(1, 3);
  (engine as any).tiles[1].ownerId = 'p1';
  (engine as any).tiles[3].ownerId = 'p1';
  toActions(engine);

  // p1 提议：出资 9,600,000
  const prop = engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [],
    offeredCash: 9_600_000,
    requestedPropertyIds: [],
    requestedCash: 0,
  });
  assert.strictEqual(prop.success, true);

  // 提议后 p1 建房花掉 500,000（现金 10,000,000 -> 9,500,000，已低于提议出资 9,600,000）
  const build1 = engine.buildHouse(1);
  assert.strictEqual(build1.success, true);
  console.log(`  [B] PENDING 期间 p1 建房: success=${build1.success}，p1 现存现金=${p1.cash}（提议出资 9,600,000）`);

  // p2 接受 -> 引擎复核 sender.cash >= 9,600,000 触发拦截
  const acc = engine.acceptTrade('p2');
  console.log(`  [B] p2 接受交割: success=${acc.success}，msg="${acc.message.slice(0, 40)}"`);
  assert.strictEqual(acc.success, false, '现金不足时交割必须被拦截！');
  assert.ok(p1.cash >= 0, '现金不能为负！');
  console.log('      ✅ [B] 复核拦截生效：提议后状态变化导致现金不足时交割被正确拦截，资金安全');
}

// ============================================================
// C. 边界复现：还价 counterTrade 后原提议是否彻底失效？
// 原提议 status='COUNTERED'，activeTrade 换新。原 sender 现在是 receiver，
// 但引擎不校验 endTurn 时只清 activeTrade —— 检查 COUNTERED 的旧提议没有残留引用
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  p1.properties.push(1);
  (engine as any).tiles[1].ownerId = 'p1';
  toActions(engine);

  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 1_000_000,
  });

  // p2 还价
  const counter = engine.counterTrade('p2', {
    offeredPropertyIds: [],
    offeredCash: 400_000,
    requestedPropertyIds: [1],
    requestedCash: 0,
  });
  assert.strictEqual(counter.success, true);
  const active = engine.getActiveTrade()!;
  assert.strictEqual(active.senderId, 'p2');

  // 此时若 p1（现在是 receiver）调用 rejectTrade —— 拒绝的是还价新提议，正常
  const rej = engine.rejectTrade('p1');
  console.log(`  [C] 还价后被拒: success=${rej.success}，activeTrade=${engine.getActiveTrade()}（应为 null）`);

  // 双方资产应无任何变化（提议均未成交）
  assert.strictEqual(p1.cash, 10_000_000);
  assert.strictEqual(p2.cash, 10_000_000);
  assert.ok(p1.properties.includes(1));
  console.log('  [C] ✅ 未成交的提议链（原始+还价）不产生任何资产变动');
}

// ============================================================
// D. 守恒复现：交易交割后全场总现金守恒
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  p1.properties.push(1);
  (engine as any).tiles[1].ownerId = 'p1';
  toActions(engine);

  const before = engine.getAllPlayers().reduce((s, p) => s + p.cash, 0);
  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 2_500_000,
    requestedPropertyIds: [],
    requestedCash: 1_200_000,
  });
  engine.acceptTrade('p2');
  const after = engine.getAllPlayers().reduce((s, p) => s + p.cash, 0);
  console.log(`  [D] 交割前后总现金: ${before} -> ${after} ${before === after ? '✅ 守恒' : '❌ 不守恒！'}`);
  assert.strictEqual(before, after);
  // 地契计数
  assert.strictEqual((engine as any).tiles[1].ownerId, 'p2');
}

// ============================================================
// E. 竞态复现：抵押地契交易后，接收方的 calculateTotalAsset 是否正确计入净权益
// （BUG-03 修复的延伸验证：过户后归属变化不影响净权益公式）
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  p1.properties.push(1); // 开罗 600,000，抵押值 300,000
  (engine as any).tiles[1].ownerId = 'p1';
  (engine as any).tiles[1].isMortgaged = true;
  toActions(engine);

  const p2AssetBefore = engine.calculateTotalAsset(p2);
  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 100_000,
  });
  engine.acceptTrade('p2');
  const p2AssetAfter = engine.calculateTotalAsset(p2);
  // p2 花 100,000 现金 + 获得净权益 300,000（600,000-300,000）
  console.log(`  [E] p2 资产: ${p2AssetBefore} -> ${p2AssetAfter}（差 ${p2AssetAfter - p2AssetBefore}，应为 +200,000）`);
  assert.strictEqual(p2AssetAfter - p2AssetBefore, 200_000);
  console.log('  [E] ✅ 抵押地契过户后净资产按净权益正确计算');
}

// ============================================================
// F. 撤销复现：交易 PENDING 中发起方 endTurn -> 提议自动撤销；接收方下一回合能否仍 accept？
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  p1.properties.push(1);
  (engine as any).tiles[1].ownerId = 'p1';
  toActions(engine);

  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 500_000,
  });

  // 发起方结束回合
  engine.endTurn();

  // 现在轮到 p2。此时还有 pending trade 吗？
  const trade = engine.getActiveTrade();
  console.log(`  [F] 发起方 endTurn 后 activeTrade=${trade ? '仍存在(❌)' : '已撤销(✅)'}`);
  assert.strictEqual(trade, null);

  // p2 若此时尝试 accept（如 UI 缓存了旧提议）
  const acc = engine.acceptTrade('p2');
  console.log(`  [F] 撤销后 acceptTrade: success=${acc.success}（应失败）`);
  assert.strictEqual(acc.success, false);
  assert.strictEqual((engine as any).tiles[1].ownerId, 'p1');
  console.log('  [F] ✅ 回合结束撤销后无法再交割，资产安全');
}

// ============================================================
// G. AI 交易竞态复现：AI 是 receiver 时 App AI 循环触发 handleAITradeResponse。
// 若 sender 是人类且 AI 还价 counterTrade 成功 -> activeTrade 新提议 sender=AI, receiver=人类。
// 检查此时 App AI 循环是否停止（receiver 不再是 AI）且人类获得新提议视图
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 }, [
    { id: 'h1', name: '人类', isAI: false },
    { id: 'a1', name: 'AI', isAI: true },
    { id: 'a2', name: 'AI2', isAI: true },
  ]);
  const human = engine.getPlayer('h1')!;
  const ai = engine.getPlayer('a1')!;
  human.properties.push(1);
  (engine as any).tiles[1].ownerId = 'h1';
  toActions(engine);

  // 人类向 AI 提议：用地块1 换 AI 100 万（价值大致对等略亏 -> AI 应还价或拒绝）
  engine.proposeTrade({
    receiverId: 'a1',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 1_000_000,
  });

  // 模拟 App AI 循环调 LocalAIAgent.executeStep
  // @ts-ignore 直接 import client AI
  const { LocalAIAgent } = await import('../src/ai/LocalAI.ts');
  LocalAIAgent.executeStep(engine);

  const t = engine.getActiveTrade();
  if (t) {
    console.log(`  [G] AI 响应后: 新提议 sender=${t.senderId}, receiver=${t.receiverId}, 状态=${t.status}`);
    if (t.senderId === 'a1' && t.receiverId === 'h1') {
      console.log('     ✅ AI 还价后角色对调，等待人类审阅（App AI 循环将停止，因 receiver 是人类）');
      // 人类拒绝
      const rej = engine.rejectTrade('h1');
      assert.strictEqual(rej.success, true);
    }
  } else {
    console.log('  [G] AI 直接拒绝了提议（合理行为之一）');
  }
  // 无论如何资产不变
  assert.strictEqual(human.cash, 10_000_000);
  assert.strictEqual((engine as any).tiles[1].ownerId, 'h1');
  console.log('  [G] ✅ 人类资产未受 AI 拒绝/还价影响');
}

// ============================================================
// H. 热座交接复现：人→人热座模式下，p1 提议 -> p2 审阅交接 -> 还价 -> p1 接受交割
// 验证 P0-A (actorId 传参闭环) 与 P0-B (热座视角切换与审批可达性)
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 }, [
    { id: 'h1', name: '玩家1(人类)', isAI: false },
    { id: 'h2', name: '玩家2(人类)', isAI: false },
  ]);
  const h1 = engine.getPlayer('h1')!;
  const h2 = engine.getPlayer('h2')!;
  h1.properties.push(1);
  (engine as any).tiles[1].ownerId = 'h1';
  h2.properties.push(3);
  (engine as any).tiles[3].ownerId = 'h2';
  toActions(engine);

  // 1. h1 发起交易提议
  const prop = engine.proposeTrade({
    receiverId: 'h2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [3],
    requestedCash: 500_000,
  });
  assert.strictEqual(prop.success, true);
  assert.strictEqual(engine.getActiveTrade()?.status, 'PENDING');

  // 2. 热座交接：操作权交给 h2。h2 必须能以 actorId='h2' 发起还价
  // 校验：若误传 h1 (P0-A 缺陷)，则必须被拦截
  const wrongCounter = engine.counterTrade('h1', {
    offeredPropertyIds: [3],
    offeredCash: 200_000,
    requestedPropertyIds: [1],
    requestedCash: 0,
  });
  assert.strictEqual(wrongCounter.success, false, 'h1 伪造还价必须被越权拦截');

  // h2 以自身身份正确发起还价 (P0-A / P0-B 验证)
  const validCounter = engine.counterTrade('h2', {
    offeredPropertyIds: [3],
    offeredCash: 200_000,
    requestedPropertyIds: [1],
    requestedCash: 0,
  });
  assert.strictEqual(validCounter.success, true);
  const counterTrade = engine.getActiveTrade()!;
  assert.strictEqual(counterTrade.senderId, 'h2');
  assert.strictEqual(counterTrade.receiverId, 'h1');

  // 3. 热座再次交接：操作权交还给 h1。h1 以 actorId='h1' 接受还价
  // 校验：若 h2 尝试调用 acceptTrade（P0-A 缺陷），被拦截
  const wrongAccept = engine.acceptTrade('h2');
  assert.strictEqual(wrongAccept.success, false, '非目标方接受还价必须被拦截');

  // h1 正确接受还价交割
  const validAccept = engine.acceptTrade('h1');
  assert.strictEqual(validAccept.success, true);
  assert.strictEqual(engine.getActiveTrade(), null);

  // 4. 验证交割结果与守恒
  assert.strictEqual(h1.cash, 10_200_000);
  assert.strictEqual(h2.cash, 9_800_000);
  assert.strictEqual((engine as any).tiles[1].ownerId, 'h2');
  assert.strictEqual((engine as any).tiles[3].ownerId, 'h1');
  console.log('  [H] ✅ 人→人热座交接完整闭环：提议→还价交接→接受交割链路 100% 正确！');
}

console.log('\n🎉 Phase 4 复审复现脚本执行完毕\n');
