import assert from 'node:assert';
import { MonopolyEngine } from '@monopoly/core';
import { LocalAIAgent } from '../src/ai/LocalAI.ts';

console.log('🧪 Starting Phase 4 Client Trading & Settings Tests...\n');

// 1. AI 智能交易决策：评估高价值提议时果断同意 (Accept)
{
  const engine = new MonopolyEngine([
    { id: 'p1', name: '玩家 1', isAI: false },
    { id: 'a2', name: '电脑 2', isAI: true },
  ], { startingCash: 10_000_000, allowTrading: true });
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  const a2 = engine.getPlayer('a2')!;

  // p1 持有 6 (雅典，买价 1,000,000)
  p1.properties.push(6);
  engine['tiles'][6].ownerId = 'p1';

  // a2 持有 1 (格但斯克，买价 600,000)
  a2.properties.push(1);
  engine['tiles'][1].ownerId = 'a2';

  engine['turnPhase'] = 'ACTIONS_ALLOWED';

  // p1 提议：用 6 (雅典，价值 100万) + 500,000 现金，换取 a2 的 1 (格但斯克，价值 60万)
  // 对 a2 来说：接收价值 = 1,000,000 + 500,000 = 1,500,000；出让价值 = 600,000 * 1.1 = 660,000
  // 接收价值远大于出让价值，AI 应当同意！
  const res = engine.proposeTrade({
    receiverId: 'a2',
    offeredPropertyIds: [6],
    offeredCash: 500_000,
    requestedPropertyIds: [1],
    requestedCash: 0,
  });
  assert.strictEqual(res.success, true);

  // 执行 AI 决策步
  const aiActed = LocalAIAgent.executeStep(engine);
  assert.strictEqual(aiActed, true, 'AI 应成功响应交易');
  assert.strictEqual(engine.getActiveTrade(), null, '交易达成后 activeTrade 应清空');

  // 验证交易交割结果
  assert.strictEqual(a2.properties.includes(6), true, 'a2 应成功获得地块 6');
  assert.strictEqual(p1.properties.includes(1), true, 'p1 应成功获得地块 1');
  assert.strictEqual(a2.cash, 10_500_000, 'a2 应获得 500,000 现金');
  console.log('  ✅ PASS: AI 评估有利提议后果断同意交易 (Accept)');
}

// 2. AI 智能交易决策：评估明显亏损提议时果断拒绝 (Reject)
{
  const engine = new MonopolyEngine([
    { id: 'p1', name: '玩家 1', isAI: false },
    { id: 'a2', name: '电脑 2', isAI: true },
  ], { startingCash: 10_000_000, allowTrading: true });
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  const a2 = engine.getPlayer('a2')!;

  // a2 持有 39 (新加坡，深蓝顶级地，价格 4,000,000)
  a2.properties.push(39);
  engine['tiles'][39].ownerId = 'a2';

  engine['turnPhase'] = 'ACTIONS_ALLOWED';

  // p1 尝试空手套白狼：只出 50,000 现金索要新加坡
  const res = engine.proposeTrade({
    receiverId: 'a2',
    offeredPropertyIds: [],
    offeredCash: 50_000,
    requestedPropertyIds: [39],
    requestedCash: 0,
  });
  assert.strictEqual(res.success, true);

  // 执行 AI 决策
  const aiActed = LocalAIAgent.executeStep(engine);
  assert.strictEqual(aiActed, true);
  assert.strictEqual(engine.getActiveTrade(), null);
  // 新加坡依然在 a2 手中
  assert.strictEqual(a2.properties.includes(39), true, 'a2 拒绝后地产依然保留');
  console.log('  ✅ PASS: AI 识别不平等剥削提议后果断拒绝 (Reject)');
}

// 3. AI 智能交易决策：价值差距可商量时发起还价 (Counter-Offer)
{
  const engine = new MonopolyEngine([
    { id: 'p1', name: '玩家 1', isAI: false },
    { id: 'a2', name: '电脑 2', isAI: true },
  ], { startingCash: 10_000_000, allowTrading: true });
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  const a2 = engine.getPlayer('a2')!;

  // a2 持有 6 (雅典，1,000,000)
  a2.properties.push(6);
  engine['tiles'][6].ownerId = 'a2';

  // p1 持有 1 (格但斯克，600,000)
  p1.properties.push(1);
  engine['tiles'][1].ownerId = 'p1';

  engine['turnPhase'] = 'ACTIONS_ALLOWED';

  // p1 提议：用 1 (格但斯克，60万) + 150,000 现金，换取 a2 的 6 (雅典，100万)
  // 接收价值约 75万，出让价值约 110万 (比例约 68%~75%)，在还价区间内！
  const res = engine.proposeTrade({
    receiverId: 'a2',
    offeredPropertyIds: [1],
    offeredCash: 150_000,
    requestedPropertyIds: [6],
    requestedCash: 0,
  });
  assert.strictEqual(res.success, true);

  const aiActed = LocalAIAgent.executeStep(engine);
  assert.strictEqual(aiActed, true);

  const activeTrade = engine.getActiveTrade();
  assert.ok(activeTrade, '应当产生新的还价提议');
  assert.strictEqual(activeTrade?.senderId, 'a2', '还价提议的发起方应切换为 a2');
  assert.strictEqual(activeTrade?.receiverId, 'p1', '还价提议的目标方应切换为 p1');
  assert.ok(activeTrade?.requestedCash && activeTrade.requestedCash > 150_000, 'AI 还价应索要更高现金补足差价');
  console.log(`  ✅ PASS: AI 理性提出还价方案 (索要补足差价 ¥${activeTrade?.requestedCash})`);
}

console.log('\n🎉 ALL Phase 4 Client Trading & Settings Tests PASSED Successfully!\n');
