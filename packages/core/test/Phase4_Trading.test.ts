import assert from 'node:assert';
import {
  MonopolyEngine,
  getTile,
} from '../dist/index.js';
import type { GameConfig } from '../src/types/index.js';

interface TestPlayer {
  id: string;
  name: string;
  isAI?: boolean;
  color?: string;
}

const TEST_PLAYERS: TestPlayer[] = [
  { id: 'p1', name: '玩家1', isAI: false },
  { id: 'p2', name: '玩家2', isAI: false },
  { id: 'p3', name: '玩家3', isAI: false },
  { id: 'p4', name: '玩家4', isAI: false },
];

function setupEngine(configOverrides: Partial<GameConfig> = {}): MonopolyEngine {
  // 交易测试默认开启自由交易（需求 12 后全局默认关闭，显式 false 仍可覆盖）
  const engine = new MonopolyEngine(TEST_PLAYERS, { allowTrading: true, ...configOverrides });
  engine.start();
  return engine;
}

function advanceToActionsAllowed(engine: MonopolyEngine): void {
  // 模拟掷骰进入 ACTIONS_ALLOWED 阶段
  engine['turnPhase'] = 'ACTIONS_ALLOWED';
}

console.log('🧪 Starting Monopoly Phase 4 Trading & Room Rules Unit Tests...\n');

// 1. 交易基础前置条件拦截
{
  const engine = setupEngine({ allowTrading: true });
  const resSelf = engine.canTrade('p1', 'p1');
  assert.strictEqual(resSelf.success, false, '不能与自己交易');

  const resWrongPhase = engine.canTrade('p1', 'p2');
  assert.strictEqual(resWrongPhase.success, false, '非 ACTIONS_ALLOWED 阶段禁止发起交易');

  advanceToActionsAllowed(engine);

  const resWrongPlayer = engine.canTrade('p2', 'p1');
  assert.strictEqual(resWrongPlayer.success, false, '非当前行动玩家禁止发起交易');

  const resValid = engine.canTrade('p1', 'p2');
  assert.strictEqual(resValid.success, true, '当前行动玩家在 ACTIONS_ALLOWED 阶段允许发起交易');
  console.log('  ✅ PASS: 交易发起权限与回合阶段校验');
}

// 2. 交易开关控制 (allowTrading: false)
{
  const engine = setupEngine({ allowTrading: false });
  advanceToActionsAllowed(engine);
  const res = engine.canTrade('p1', 'p2');
  assert.strictEqual(res.success, false);
  assert.match(res.message, /未开启自由交易/);
  console.log('  ✅ PASS: 房规开关 allowTrading 拦截生效');
}

// 3. 现金与地契合法性校验
{
  const engine = setupEngine({ startingCash: 15_000_000, allowTrading: true });
  advanceToActionsAllowed(engine);

  // 空交易校验
  const emptyRes = engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 0,
  });
  assert.strictEqual(emptyRes.success, false, '空交易提议应被拦截');

  // 超额现金校验
  const overCashRes = engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [],
    offeredCash: 20_000_000, // 超过持有 15,000,000
    requestedPropertyIds: [],
    requestedCash: 1_000_000,
  });
  assert.strictEqual(overCashRes.success, false);
  assert.match(overCashRes.message, /现金不足/);

  // 未持有地产校验
  const unownedRes = engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1], // 未购买格但斯克
    offeredCash: 1_000_000,
    requestedPropertyIds: [],
    requestedCash: 0,
  });
  assert.strictEqual(unownedRes.success, false);
  assert.match(unownedRes.message, /未拥有该地产/);
  console.log('  ✅ PASS: 现金与地契持有权合法性校验');
}

// 4. 色组内有建筑时禁止交易地契 (Even Building / 拆房规则)
{
  const engine = setupEngine({ allowTrading: true });
  const p1 = engine.getPlayer('p1')!;
  // 给 p1 分配棕色组两块地: 1 (格但斯克) 和 3 (开罗)
  p1.properties.push(1, 3);
  engine['tiles'][1].ownerId = 'p1';
  engine['tiles'][3].ownerId = 'p1';

  // 在格但斯克加盖 1 栋房屋
  engine['tiles'][1].houses = 1;

  advanceToActionsAllowed(engine);

  // 尝试交易 3 (开罗，虽然开罗本身 0 房，但同色组内格但斯克有 1 房)
  const tradeWithHouse = engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [3],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 500_000,
  });
  assert.strictEqual(tradeWithHouse.success, false);
  assert.match(tradeWithHouse.message, /色组【BROWN】内已有建筑.*必须全部拆除变卖房屋后方可交易/);

  // 将房屋拆除后重试
  engine['tiles'][1].houses = 0;
  const tradeWithoutHouse = engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [3],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 500_000,
  });
  assert.strictEqual(tradeWithoutHouse.success, true, '拆光房屋后允许交易');
  console.log('  ✅ PASS: 严格执行官方规则：同色组有房时禁止交易地契，拆除后恢复');
}

// 5. 交易达成与双向资产交割（含已抵押地契过户与保留抵押状态）
{
  const engine = setupEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;

  // p1 拥有 1 (格但斯克) 与 5 (第一跨洲机场)
  p1.properties.push(1, 5);
  engine['tiles'][1].ownerId = 'p1';
  engine['tiles'][5].ownerId = 'p1';
  // 将格但斯克设为抵押状态
  engine['tiles'][1].isMortgaged = true;

  // p2 拥有 6 (雅典)
  p2.properties.push(6);
  engine['tiles'][6].ownerId = 'p2';

  advanceToActionsAllowed(engine);

  // p1 提议：出让 1 (抵押) + 500,000 现金，换取 p2 的 6 (雅典) + 200,000 现金
  const res = engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 500_000,
    requestedPropertyIds: [6],
    requestedCash: 200_000,
  });
  assert.strictEqual(res.success, true);
  assert.strictEqual(engine.getActiveTrade()?.status, 'PENDING');

  // p2 接受交易
  const acceptRes = engine.acceptTrade('p2');
  assert.strictEqual(acceptRes.success, true);
  assert.strictEqual(engine.getActiveTrade(), null, '交易完成后 activeTrade 清空');

  // 验证现金交割
  // p1 净付出: 500,000 - 200,000 = 300,000 => 9,700,000
  // p2 净收入: 300,000 => 10,300,000
  assert.strictEqual(p1.cash, 9_700_000);
  assert.strictEqual(p2.cash, 10_300_000);

  // 验证地产归属转移
  assert.strictEqual(p1.properties.includes(1), false, 'p1 不再拥有地块 1');
  assert.strictEqual(p1.properties.includes(6), true, 'p1 获得地块 6');
  assert.strictEqual(p2.properties.includes(1), true, 'p2 获得地块 1');
  assert.strictEqual(p2.properties.includes(6), false, 'p2 不再拥有地块 6');

  assert.strictEqual(engine['tiles'][1].ownerId, 'p2');
  assert.strictEqual(engine['tiles'][6].ownerId, 'p1');

  // 验证抵押状态保持转移
  assert.strictEqual(engine['tiles'][1].isMortgaged, true, '地块 1 抵押状态保留在买方手中');

  console.log('  ✅ PASS: 交易达成资产双向过户、现金划转与抵押状态保留');
}

// 6. 交易拒绝与发起方主动撤回
{
  const engine = setupEngine({ allowTrading: true });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  p1.properties.push(1);
  engine['tiles'][1].ownerId = 'p1';

  advanceToActionsAllowed(engine);

  // 发起交易后被拒绝
  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 1_000_000,
  });
  assert.strictEqual(engine.getActiveTrade()?.status, 'PENDING');

  const rejectRes = engine.rejectTrade('p2');
  assert.strictEqual(rejectRes.success, true);
  assert.strictEqual(engine.getActiveTrade(), null);

  // 再次发起交易后主动撤回
  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 2_000_000,
  });
  const cancelRes = engine.cancelTrade('p1');
  assert.strictEqual(cancelRes.success, true);
  assert.strictEqual(engine.getActiveTrade(), null);

  console.log('  ✅ PASS: 交易提议拒绝与撤回流程正常');
}

// 7. 还价机制 (Counter-offer) 交互闭环
{
  const engine = setupEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;

  p1.properties.push(1);
  engine['tiles'][1].ownerId = 'p1';
  p2.properties.push(3);
  engine['tiles'][3].ownerId = 'p2';

  advanceToActionsAllowed(engine);

  // p1 提议: 用地块 1 换地块 3 + p2 出 1,000,000
  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [3],
    requestedCash: 1_000_000,
  });

  // p2 觉得 1,000,000 太多，提出还价：只出 200,000 现金
  const counterRes = engine.counterTrade('p2', {
    offeredPropertyIds: [3],
    offeredCash: 200_000,
    requestedPropertyIds: [1],
    requestedCash: 0,
  });
  assert.strictEqual(counterRes.success, true);

  const active = engine.getActiveTrade();
  assert.ok(active);
  assert.strictEqual(active?.senderId, 'p2', '还价方成为新的提议发起人');
  assert.strictEqual(active?.receiverId, 'p1', '原发起人成为还价的目标对象');
  assert.strictEqual(active?.offeredCash, 200_000);
  assert.deepStrictEqual(active?.offeredPropertyIds, [3]);

  // p1 接受还价
  const acceptCounterRes = engine.acceptTrade('p1');
  assert.strictEqual(acceptCounterRes.success, true);
  assert.strictEqual(p1.properties.includes(3), true, 'p1 获得地块 3');
  assert.strictEqual(p2.properties.includes(1), true, 'p2 获得地块 1');
  assert.strictEqual(p1.cash, 10_200_000, 'p1 获得 200,000 还价款');
  assert.strictEqual(p2.cash, 9_800_000, 'p2 扣减 200,000 还价款');

  console.log('  ✅ PASS: 双方还价 (Counter-offer) 流程与角色切换交割正常');
}

// 8. 胜负模式：TARGET_CASH (资产竞速制)
{
  const engine = setupEngine({
    victoryCondition: 'TARGET_CASH',
    targetCashGoal: 20_000_000,
    startingCash: 10_000_000,
  });

  const p1 = engine.getPlayer('p1')!;
  assert.strictEqual(engine.isGameOver(), false);

  // p1 通过交易或收益使总资产达到 20,000,000
  p1.cash = 21_000_000;
  advanceToActionsAllowed(engine);
  engine.endTurn();

  assert.strictEqual(engine.isGameOver(), true, '达到 targetCashGoal 应触发终局');
  assert.strictEqual(engine.getWinner()?.id, 'p1');
  console.log('  ✅ PASS: TARGET_CASH 资产竞速制胜利判定正常');
}

// 9. 胜负模式：MAX_TURNS (限轮回合制)
{
  const engine = setupEngine({
    victoryCondition: 'MAX_TURNS',
    maxTurnLimit: 2,
    startingCash: 10_000_000,
  });

  // 让 p1 资产最多
  engine.getPlayer('p1')!.cash = 15_000_000;

  // 推进 2 轮对局
  for (let round = 1; round <= 2; round++) {
    for (let p = 0; p < 4; p++) {
      if (engine.isGameOver()) break;
      advanceToActionsAllowed(engine);
      engine.endTurn();
    }
  }

  assert.strictEqual(engine.isGameOver(), true, '超过 maxTurnLimit 轮数后应触发终局');
  assert.strictEqual(engine.getWinner()?.id, 'p1', '总资产最高者获胜');
  console.log('  ✅ PASS: MAX_TURNS 限轮回合制按最高资产决出胜者');
}

// 10. 资产历史记录与快照同步 (RoundAssetRecord)
{
  const engine = setupEngine({ startingCash: 10_000_000 });
  const snapshot = engine.getSnapshot();
  assert.ok(snapshot.assetHistory.length >= 1, '开局应包含第 1 轮资产快照');
  assert.strictEqual(snapshot.assetHistory[0].round, 1);
  assert.strictEqual(snapshot.assetHistory[0].assets['p1'], 10_000_000);

  // 走完一轮
  for (let i = 0; i < 4; i++) {
    advanceToActionsAllowed(engine);
    engine.endTurn();
  }

  const history = engine.getAssetHistory();
  assert.ok(history.length >= 2, '走完一轮后应记录第 2 轮资产快照');
  assert.strictEqual(history[1].round, 2);
  console.log('  ✅ PASS: 回合资产快照 (RoundAssetRecord) 实时记录与快照完整');
}

// 11. T-1 专项：交易 API 调用者身份校验 (actorId 权限隔离与防越权)
{
  const engine = setupEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  p1.properties.push(1);
  engine['tiles'][1].ownerId = 'p1';
  advanceToActionsAllowed(engine);

  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 500_000,
  });

  // 1. 第三方 p3 尝试 acceptTrade 应被拦截
  const resP3Accept = engine.acceptTrade('p3');
  assert.strictEqual(resP3Accept.success, false);
  assert.match(resP3Accept.message, /越权拦截/);

  // 2. 发起方 p1 尝试 acceptTrade 应被拦截
  const resP1Accept = engine.acceptTrade('p1');
  assert.strictEqual(resP1Accept.success, false);
  assert.match(resP1Accept.message, /越权拦截/);

  // 3. 省略 actorId 应被拦截
  const resEmptyAccept = engine.acceptTrade();
  assert.strictEqual(resEmptyAccept.success, false);
  assert.match(resEmptyAccept.message, /越权拦截/);

  // 4. 第三方 p3 尝试 rejectTrade 应被拦截
  const resP3Reject = engine.rejectTrade('p3');
  assert.strictEqual(resP3Reject.success, false);
  assert.match(resP3Reject.message, /越权拦截/);

  // 5. 第三方 p3 尝试 counterTrade 应被拦截
  const resP3Counter = engine.counterTrade('p3', {
    offeredPropertyIds: [],
    offeredCash: 100_000,
    requestedPropertyIds: [1],
    requestedCash: 0,
  });
  assert.strictEqual(resP3Counter.success, false);
  assert.match(resP3Counter.message, /越权拦截/);

  // 6. 目标方 p2 尝试 cancelTrade 应被拦截 (仅 sender p1 可撤回)
  const resP2Cancel = engine.cancelTrade('p2');
  assert.strictEqual(resP2Cancel.success, false);
  assert.match(resP2Cancel.message, /越权拦截/);

  // 7. 发起方 p1 撤回提议成功
  const resP1Cancel = engine.cancelTrade('p1');
  assert.strictEqual(resP1Cancel.success, true);
  assert.strictEqual(engine.getActiveTrade(), null);

  console.log('  ✅ PASS: T-1 调用者身份 actorId 权限校验全面拦截越权与第三方操作');
}

console.log('\n🎉 ALL Phase 4 Trading & Room Rules Unit Tests PASSED Successfully!\n');
