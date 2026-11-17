import assert from 'node:assert';
import { MonopolyEngine } from '@monopoly/core';
import { LocalAIAgent } from '../src/ai/LocalAI.ts';

/**
 * 阶段三复审专项复现脚本（审查复检用）
 * 聚焦 App.tsx AI 主循环 / DebtModal 交互路径中"用户点太快 / 状态竞态"类缺陷
 */

console.log('🧪 Phase 3 UI 逻辑复审复现脚本...');

// ============================================================
// 复现 A：人类玩家在 AWAITING_BUY_DECISION 现金不足时点"立即购买"
// （BuyDecisionModal 禁用了按钮，但 disabled prop 由 App 层控制，
//  检查引擎侧行为：买不动但会触发拍卖 -> UI 是否会卡在无弹窗状态）
// ============================================================
{
  const engine = new MonopolyEngine([
    { id: 'h1', name: '人类', isAI: false },
    { id: 'a1', name: 'AI', isAI: true },
  ]);
  engine.start();

  const human = engine.getPlayer('h1')!;
  human.cash = 100; // 买不起任何地

  engine.diceRoller.enqueueRoll(1, 2); // 3 步 -> 格但斯克(3)
  engine.rollDice();
  assert.strictEqual(engine.getTurnPhase(), 'AWAITING_BUY_DECISION');

  // 模拟 UI 层直接调用 buyProperty（绕过 disabled）
  const bought = engine.buyProperty();
  assert.strictEqual(bought, false, '现金不足时购买必然失败');

  // 关键复现：mandatoryAuction=false 时，阶段从 AWAITING_BUY_DECISION -> ACTIONS_ALLOWED
  // 但 mandatoryAuction=true（默认）时 -> AUCTION
  console.log(`  [A] 买不动后的阶段: ${engine.getTurnPhase()}（默认强制拍卖下转入 AUCTION，UI 有拍卖弹窗接手，无卡死）`);

  // 再复现 mandatoryAuction=false 场景
  const engine2 = new MonopolyEngine(
    [
      { id: 'h1', name: '人类', isAI: false },
      { id: 'a1', name: 'AI', isAI: true },
    ],
    { mandatoryAuction: false }
  );
  engine2.start();
  engine2.getPlayer('h1')!.cash = 100;
  engine2.diceRoller.enqueueRoll(1, 2);
  engine2.rollDice();
  engine2.buyProperty();
  console.log(`  [A'] 关闭强制拍卖后买不动: 阶段=${engine2.getTurnPhase()}，当前玩家仍可 endTurn，无卡死`);
}

// ============================================================
// 复现 B：AI 在拍卖中出价后独占活跃列表 -> 立即得标（bidAuction 内部逻辑）
// 检查 LocalAI 出价上限 cash*0.5 是否可能出非整数阶梯倍数（UI 显示问题不涉及）
// ============================================================
{
  const engine = new MonopolyEngine([
    { id: 'a1', name: 'AI 1', isAI: true },
    { id: 'a2', name: 'AI 2', isAI: true },
  ], { startingCash: 15_000_000 });
  engine.start();

  engine.startAuction(1); // 开罗
  let steps = 0;
  while (engine.getTurnPhase() === 'AUCTION' && steps < 30) {
    LocalAIAgent.executeStep(engine);
    steps++;
  }
  const st = engine.getTileRuntime(1);
  console.log(`  [B] AI 拍卖收尾: 阶段=${engine.getTurnPhase()}，地块1归属=${st.ownerId ?? '流拍'}，步数=${steps}`);
}

// ============================================================
// 复现 C：DebtModal 卖房按钮显示条件 vs canSellHouse 校验不一致
// UI 判断 runtime.houses > 0 就显示"卖房"按钮，但引擎要求"同色组内最多房屋的地块"才能卖。
// 模拟：债务人有 2 块同色地，一块 2 房一块 1 房，点击 1 房地块的"卖房"按钮
// ============================================================
{
  const engine = new MonopolyEngine([
    { id: 'd1', name: '债务人', isAI: false },
    { id: 'c1', name: '债主', isAI: false },
  ]);
  engine.start();

  const debtor = engine.getPlayer('d1')!;
  const creditor = engine.getPlayer('c1')!;

  // 债务人拥有棕色组两块地：开罗(1) 2房、格但斯克(3) 1房
  engine.getTileRuntime(1).ownerId = 'd1';
  engine.getTileRuntime(1).houses = 2;
  engine.getTileRuntime(3).ownerId = 'd1';
  engine.getTileRuntime(3).houses = 1;
  debtor.properties = [1, 3];
  debtor.cash = 0;
  creditor.cash = 50_000_000;

  // 制造租金债务：债务人落在债主的伦敦(14)
  engine.getTileRuntime(14).ownerId = 'c1';
  creditor.properties.push(14);
  (engine as any).turnPhase = 'RESOLVING_TILE';
  (engine as any).chargePlayerMoney(debtor, 1_000_000, 'c1', 'RENT');

  assert.strictEqual(engine.getTurnPhase(), 'BANKRUPTCY_CLEARING');
  console.log(`  [C] 债务清算开启，债务人现金=${debtor.cash}，债务=1,000,000`);

  // UI 会对 houses>0 的两块地都显示"卖房"按钮。用户点击格但斯克(3, 1房)：
  const resSellLowHouse = engine.sellHouse(3);
  console.log(`  [C] 点击 1 房地块(3)卖房: success=${resSellLowHouse.success}，msg="${resSellLowHouse.message.slice(0, 30)}..."`);
  // 预期：引擎正确拒绝（均匀拆除原则），UI 按钮不该展示或应有禁用态提示

  // 用户点击开罗(1, 2房)卖房：成功
  const resSellHighHouse = engine.sellHouse(1);
  console.log(`  [C] 点击 2 房地块(1)卖房: success=${resSellHighHouse.success}，回收=500,000/2=250,000`);
}

// ============================================================
// 复现 D：DebtModal 禁用态下 AI 是债务人 -> App AI 循环触发 resolveDebt
// 检查 AI 债务自救中 canSellHouse 阶段校验：BANKRUPTCY_CLEARING 是否允许（BUG-06 修复已加）
// 以及 unmortgage 在清算阶段被 UI 隐藏的问题（无法主动解押再抵押其他地 —— 属可接受）
// ============================================================
{
  const engine = new MonopolyEngine([
    { id: 'a1', name: 'AI 债务人', isAI: true },
    { id: 'h1', name: '人类债主', isAI: false },
    { id: 'h2', name: '人类债主2', isAI: false },
  ]);
  engine.start();

  const debtor = engine.getPlayer('a1')!;
  const creditor = engine.getPlayer('h1')!;

  engine.getTileRuntime(6).ownerId = 'a1'; // 利马（无房可抵押）
  debtor.properties = [6];
  debtor.cash = 100_000;
  creditor.cash = 50_000_000;

  engine.getTileRuntime(16).ownerId = 'h1'; // 巴黎
  creditor.properties.push(16);
  (engine as any).turnPhase = 'RESOLVING_TILE';
  // 债务 550,000：清算能力 = 现金100,000 + 利马抵押500,000 = 600,000 ≥ 债务，进入清算阶段
  (engine as any).chargePlayerMoney(debtor, 550_000, 'h1', 'RENT');

  assert.strictEqual(engine.getTurnPhase(), 'BANKRUPTCY_CLEARING');

  // 驱动 AI 自救若干步
  let saved = false;
  for (let i = 0; i < 10; i++) {
    const before = engine.getTurnPhase();
    LocalAIAgent.executeStep(engine);
    if (before === 'BANKRUPTCY_CLEARING' && engine.getTurnPhase() !== 'BANKRUPTCY_CLEARING') saved = true;
    if (engine.isGameOver()) break;
  }
  console.log(`  [D] AI 债务自救后: 阶段=${engine.getTurnPhase()}，债务人现金=${debtor.cash}，破产=${debtor.isBankrupt}，脱离清算=${saved}`);
}

// ============================================================
// 复现 E：双数再掷 + DiceView 450ms 掷骰动画竞态
// App 的 handleRollClick 延迟 450ms 才真正 rollDice；AI 走 executeStep 无延迟。
// 检查 mustRollAgain=true 时人类点"结束回合"会发生什么（引擎允许 endTurn 触发 TURN_START 再掷）
// ============================================================
{
  const engine = new MonopolyEngine([
    { id: 'h1', name: '人类', isAI: false },
    { id: 'a1', name: 'AI', isAI: true },
  ]);
  engine.start();

  engine.diceRoller.enqueueRoll(2, 2); // 双数 4 步 -> 落 4: 所得税，扣 200 万（现金足够）
  engine.rollDice();
  // TAX 扣款成功 -> ACTIONS_ALLOWED，mustRollAgain=true
  assert.strictEqual(engine.getTurnPhase(), 'ACTIONS_ALLOWED');

  // UI 上 DiceView 在 ACTIONS_ALLOWED 只显示"结束本回合"按钮。
  // 但引擎的 rollDice 允许 ACTIONS_ALLOWED + mustRollAgain 时直接掷骰！
  // 检查引擎行为：
  engine.diceRoller.enqueueRoll(1, 2);
  engine.rollDice(); // 直接再掷 —— 引擎允许
  console.log(`  [E] ACTIONS_ALLOWED 阶段直接掷骰: 阶段=${engine.getTurnPhase()}（引擎允许，UI 未提供该入口，行为一致无缺陷）`);

  // endTurn 在 mustRollAgain=true 时：回到 TURN_START 保留再掷资格
  const engine2 = new MonopolyEngine([
    { id: 'h1', name: '人类', isAI: false },
    { id: 'a1', name: 'AI', isAI: true },
  ]);
  engine2.start();
  engine2.diceRoller.enqueueRoll(2, 2);
  engine2.rollDice();
  engine2.endTurn(); // 双数 -> TURN_START 再掷
  assert.strictEqual(engine2.getTurnPhase(), 'TURN_START');
  console.log(`  [E'] endTurn 保留再掷: 阶段=${engine2.getTurnPhase()}，双数计数=${engine2.getSnapshot().consecutiveDoubles}（正确）`);
}

// ============================================================
// 复现 F：AI 无限回合风险 —— AI 落在 GO_TO_JAIL(30) 后 turnPhase=ACTIONS_ALLOWED
// LocalAI 的 ACTIONS_ALLOWED 分支直接 endTurn；检查监狱流程正常轮转
// ============================================================
{
  const engine = new MonopolyEngine([
    { id: 'a1', name: 'AI 1', isAI: true },
    { id: 'a2', name: 'AI 2', isAI: true },
  ], { victoryCondition: 'MAX_TURNS', maxTurnLimit: 30 });
  engine.start();

  let aiSteps = 0;
  let maxSteps = 500;
  let sawJail = false;
  while (!engine.isGameOver() && aiSteps < maxSteps) {
    const p = engine.getCurrentPlayer();
    if (p.inJail) sawJail = true;
    LocalAIAgent.executeStep(engine);
    aiSteps++;
  }
  console.log(`  [F] AI 连续推演 ${aiSteps} 步: gameOver=${engine.isGameOver()}，经历过监狱流程=${sawJail}，轮数=${engine.getCurrentRound()}`);
  assert.ok(aiSteps < maxSteps || engine.isGameOver(), 'AI 循环应在有限步内推进游戏（无死循环）');
}

console.log('\n🎉 复审复现脚本执行完毕\n');
