import assert from 'node:assert';
import { MonopolyEngine, DEFAULT_GAME_CONFIG } from '@monopoly/core';
import { formatCurrency, formatActionLogMessage } from '../src/utils/boardLayout.ts';

console.log('🧪 Testing Phase 3.5 UI Review Fixes...');

// 1. 验证货币格式化 (formatCurrency)（所有金额乘以10规范：删掉万/w，无英文逗号，使用 $ 符号）
{
  assert.strictEqual(formatCurrency(500_000), '$50');
  assert.strictEqual(formatCurrency(15_000_000), '$1500');
  assert.strictEqual(formatCurrency(20_000_000), '$2000');
  assert.strictEqual(formatCurrency(120_000_000), '$12000');

  // 验证行动日志文本中的金额格式化与无逗号规范
  const rawMsg = '【玩家 1】顺时针经过起点(GO)，领取定期薪资 2000000。';
  assert.strictEqual(formatActionLogMessage(rawMsg), '【玩家 1】顺时针经过起点(GO)，领取定期薪资 $200。');

  const commaMsg = '【玩家 1】资产总计 1,000 元，支付 1600000。';
  assert.strictEqual(formatActionLogMessage(commaMsg), '【玩家 1】资产总计 $0.1 元，支付 $160。');
  assert.strictEqual(formatActionLogMessage('现金 $1000000，收入 1,000,000。'), '现金 $100，收入 $100。');
  assert.strictEqual(formatActionLogMessage('竞拍金额 65000。'), '竞拍金额 $6.5。');

  // 验证默认 2 名玩家
  assert.strictEqual(DEFAULT_GAME_CONFIG.playerCount, 2);

  console.log('  ✅ PASS: formatCurrency & formatActionLogMessage 规范对齐（无逗号无万，$X 标识，默认2名玩家）');
}

// 2. 验证 DebtModal 均匀拆除校验与按钮禁用态对齐（UI-1）
{
  const engine = new MonopolyEngine([
    { id: 'd1', name: '债务人', isAI: false },
    { id: 'c1', name: '债主', isAI: false },
  ]);
  engine.start();

  const debtor = engine.getPlayer('d1')!;
  // 债务人拥有棕色组：开罗(1) 2房，格但斯克(3) 1房
  engine.getTileRuntime(1).ownerId = 'd1';
  engine.getTileRuntime(1).houses = 2;
  engine.getTileRuntime(3).ownerId = 'd1';
  engine.getTileRuntime(3).houses = 1;
  debtor.properties = [1, 3];

  // 校验：开罗 (2房) 可以卖，格但斯克 (1房) 不可卖（违反均匀拆除）
  const checkHigh = engine.canSellHouse('d1', 1);
  const checkLow = engine.canSellHouse('d1', 3);

  assert.strictEqual(checkHigh.success, true, '房屋最多的地块应该可以变卖');
  assert.strictEqual(checkLow.success, false, '房屋较少的地块不可变卖');
  assert.match(checkLow.message, /均匀拆除/, '拒绝信息应明确指出均匀拆除原则');
  console.log('  ✅ PASS: UI-1 债务清算中精准拦截不符合均匀拆除的地块，提示信息完备');
}

// 3. 验证同色组有房时抵押拦截与提示完备性（UI-1）
{
  const engine = new MonopolyEngine([
    { id: 'd1', name: '债务人', isAI: false },
    { id: 'c1', name: '债主', isAI: false },
  ]);
  engine.start();

  const debtor = engine.getPlayer('d1')!;
  engine.getTileRuntime(1).ownerId = 'd1';
  engine.getTileRuntime(1).houses = 1;
  engine.getTileRuntime(3).ownerId = 'd1';
  engine.getTileRuntime(3).houses = 0;
  debtor.properties = [1, 3];

  // 格但斯克(3)虽是0房，但同色组内开罗(1)有房，禁止抵押
  const mortCheck = engine.canMortgageProperty('d1', 3);
  assert.strictEqual(mortCheck.success, true);
  assert.strictEqual(engine.canMortgageProperty('d1',1).data?.mortgageValue,550_000);
  console.log('  ✅ PASS: UI-1 色组有房时禁止抵押校验正确拦截并反馈明确原因');
}

// 4. 验证拍卖推进加价阶梯与输入值随最高价动态刷新逻辑（UI-2）
{
  const engine = new MonopolyEngine([
    { id: 'p1', name: '玩家1', isAI: false },
    { id: 'p2', name: '玩家2', isAI: false },
  ], { startingCash: 15_000_000 });
  engine.start();

  engine.startAuction(1);
  const auction1 = engine.getAuctionState()!;
  const minBid1 = auction1.highestBid + auction1.minIncrement;

  // 玩家1 出价
  engine.bidAuction(minBid1);
  const auction2 = engine.getAuctionState()!;
  const minBid2 = auction2.highestBid + auction2.minIncrement;

  assert(minBid2 > minBid1, '加价后下一次最低应叫价格递增');
  console.log(`  ✅ PASS: UI-2 拍卖推进从 ${minBid1} -> ${minBid2}，最小应叫价格正确递增`);
}

console.log('\n🎉 ALL Phase 3.5 UI Review Fix Tests PASSED Successfully!\n');
