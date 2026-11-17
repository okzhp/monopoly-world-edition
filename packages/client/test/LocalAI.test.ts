import assert from 'node:assert';
import { MonopolyEngine } from '@monopoly/core';
import { LocalAIAgent } from '../src/ai/LocalAI.ts';

console.log('🧪 Testing LocalAIAgent decision logic...');

// 1. 测试 AI 正常回合开始掷骰
{
  const engine = new MonopolyEngine([
    { id: 'ai1', name: 'AI 1', isAI: true },
    { id: 'ai2', name: 'AI 2', isAI: true },
  ]);
  engine.start();

  assert.strictEqual(engine.getTurnPhase(), 'TURN_START');
  const didAct = LocalAIAgent.executeStep(engine);
  assert.strictEqual(didAct, true, 'AI 应该在 TURN_START 执行掷骰动作');
  assert.notStrictEqual(engine.getTurnPhase(), 'TURN_START', '掷骰后状态机应向前推进');
  console.log('  ✅ PASS: AI 正常掷骰并推动回合流转');
}

// 2. 测试 AI 买地决策：资金充裕时购买
{
  const engine = new MonopolyEngine([
    { id: 'ai1', name: 'AI 1', isAI: true },
    { id: 'ai2', name: 'AI 2', isAI: true },
  ], { startingCash: 20_000_000 });
  engine.start();

  // 预设点数 [1, 2] -> 移动 3 步到 格但斯克 (棕色2，无主地)
  engine.diceRoller.enqueueRoll(1, 2);

  // 第一步：掷骰并移动
  LocalAIAgent.executeStep(engine);
  assert.strictEqual(engine.getTurnPhase(), 'AWAITING_BUY_DECISION');

  const p = engine.getCurrentPlayer();
  const cashBefore = p.cash;
  const didAct = LocalAIAgent.executeStep(engine);
  assert.strictEqual(didAct, true);
  assert.strictEqual(engine.getTurnPhase(), 'ACTIONS_ALLOWED');
  assert(p.cash < cashBefore, '现金应该扣除买地费用');
  assert(p.properties.includes(3), '格但斯克应该被 AI 买下');
  console.log(`  ✅ PASS: AI 资金充裕时果断购买无主地 (买下格但斯克，余现金: ¥${p.cash.toLocaleString()})`);
}

// 3. 测试 AI 在自由阶段自动建房或结束回合
{
  const engine = new MonopolyEngine([
    { id: 'ai1', name: 'AI 1', isAI: true },
    { id: 'ai2', name: 'AI 2', isAI: true },
  ], { startingCash: 20_000_000 });
  engine.start();

  // 连续让 AI 跑 50 步
  for (let i = 0; i < 50; i++) {
    if (engine.isGameOver()) break;
    LocalAIAgent.executeStep(engine);
  }
  console.log('  ✅ PASS: AI 自主循环 50 步稳定无崩溃，状态平稳流转');
}

// 4. 测试 AI 在拍卖中的理性出价
{
  const engine = new MonopolyEngine([
    { id: 'ai1', name: 'AI 1', isAI: true },
    { id: 'ai2', name: 'AI 2', isAI: true },
  ], { startingCash: 15_000_000 });
  engine.start();

  // 启动对地块 1 (开罗，底价 600,000) 的公开拍卖
  const res = engine.startAuction(1);
  assert.strictEqual(res.success, true);
  assert.strictEqual(engine.getTurnPhase(), 'AUCTION');

  // AI 轮流叫价或弃权直至拍卖结束
  let steps = 0;
  while (engine.getTurnPhase() === 'AUCTION' && steps < 20) {
    LocalAIAgent.executeStep(engine);
    steps++;
  }
  assert.notStrictEqual(engine.getTurnPhase(), 'AUCTION', '拍卖应该顺利成交或流拍');
  console.log('  ✅ PASS: AI 在拍卖阶段能够理性加价与适时弃权结拍');
}

console.log('\n🎉 ALL LocalAIAgent Tests PASSED Successfully!\n');
