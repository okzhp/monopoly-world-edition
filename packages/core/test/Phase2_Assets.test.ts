import assert from 'node:assert';
import {
  MonopolyEngine,
  getTile,
  getColorGroupTiles,
} from '../dist/index.js';

console.log('🧪 Starting Monopoly Phase 2 Asset Operation Unit Tests...\n');

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✅ PASS: ${name}`);
  } catch (err: any) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// ========================================================
// 1. 同色组集齐判定与均匀建造机制 (Even Building)
// ========================================================
runTest('未集齐同色组时禁止加盖房屋', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  // 仅给 p1 棕色组的一块地：1 (开罗)，另一块 3 (格但斯克) 未购买
  p1.properties.push(1);
  engine.getTileRuntime(1).ownerId = 'p1';

  const check = engine.canBuildHouse('p1', 1);
  assert.strictEqual(check.success, false);
  assert.match(check.message, /必须集齐该颜色组/);

  const res = engine.buildHouse(1);
  assert.strictEqual(res.success, false);
  assert.strictEqual(engine.getTileRuntime(1).houses, 0);
});

runTest('色组内存在已抵押地契时禁止加盖房屋', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  // 给 p1 棕色组两块地：1 与 3
  p1.properties.push(1, 3);
  engine.getTileRuntime(1).ownerId = 'p1';
  engine.getTileRuntime(3).ownerId = 'p1';
  // 将 3 抵押
  engine.getTileRuntime(3).isMortgaged = true;

  const check = engine.canBuildHouse('p1', 1);
  assert.strictEqual(check.success, false);
  assert.match(check.message, /存在已抵押的地契/);
});

runTest('严格遵守均匀建造原则 (Even Building) 与升级地标大厦', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  // 浅蓝色组有 3 格：6 (利马), 8 (北京), 9 (墨尔本)
  const lightBlueTiles = getColorGroupTiles('LIGHT_BLUE');
  for (const t of lightBlueTiles) {
    p1.properties.push(t.id);
    engine.getTileRuntime(t.id).ownerId = 'p1';
  }

  // 1. 在利马(6)建第 1 栋房
  const res1 = engine.buildHouse(6);
  assert.strictEqual(res1.success, true);
  assert.strictEqual(engine.getTileRuntime(6).houses, 1);
  assert.strictEqual(engine.getTileRuntime(8).houses, 0);

  // 2. 尝试在利马(6)继续建第 2 栋房 -> 必须被拒绝（因为北京和墨尔本还是 0 栋）
  const res2 = engine.buildHouse(6);
  assert.strictEqual(res2.success, false);
  assert.match(res2.message, /违反均匀建造原则/);

  // 3. 将北京(8)和墨尔本(9)依次加盖至 1 栋
  assert.strictEqual(engine.buildHouse(8).success, true);
  assert.strictEqual(engine.buildHouse(9).success, true);
  assert.strictEqual(engine.getTileRuntime(6).houses, 1);
  assert.strictEqual(engine.getTileRuntime(8).houses, 1);
  assert.strictEqual(engine.getTileRuntime(9).houses, 1);

  // 4. 现在所有地块都是 1 栋，允许在利马(6)加盖第 2 栋
  assert.strictEqual(engine.buildHouse(6).success, true);
  assert.strictEqual(engine.getTileRuntime(6).houses, 2);

  // 5. 循环加盖至 4 栋
  assert.strictEqual(engine.buildHouse(8).success, true);
  assert.strictEqual(engine.buildHouse(9).success, true);
  // 现在各 2 栋
  for (const t of lightBlueTiles) engine.buildHouse(t.id);
  // 现在各 3 栋
  for (const t of lightBlueTiles) engine.buildHouse(t.id);
  // 现在各 4 栋
  for (const t of lightBlueTiles) {
    assert.strictEqual(engine.getTileRuntime(t.id).houses, 4);
  }

  // 6. 升级利马(6)为第 5 级：地标大厦 (Hotel/Landmark)
  const hotelRes = engine.buildHouse(6);
  assert.strictEqual(hotelRes.success, true);
  assert.strictEqual(engine.getTileRuntime(6).houses, 5);

  // 7. 升级其他两处为地标大厦
  assert.strictEqual(engine.buildHouse(8).success, true);
  assert.strictEqual(engine.buildHouse(9).success, true);

  // 8. 已达地标大厦封顶，再次加盖被拒
  const maxRes = engine.buildHouse(6);
  assert.strictEqual(maxRes.success, false);
  assert.match(maxRes.message, /已达到最高级别/);

  // 9. 校验地标大厦租金试算
  const rentCalc = engine.calculateRent(6);
  const tile6Def = getTile(6);
  assert.strictEqual(rentCalc.finalRent, tile6Def.rentTiers![5]);
  assert.strictEqual(rentCalc.multiplierReason, '地标大厦阶梯租金');
});

// ========================================================
// 2. 均匀拆除变卖房屋机制 (Even Selling)
// ========================================================
runTest('均匀拆除变卖房屋并折现 50% 回收资金', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  const brownTiles = getColorGroupTiles('BROWN'); // 1 (开罗), 3 (格但斯克), cost: 500,000/栋
  for (const t of brownTiles) {
    p1.properties.push(t.id);
    engine.getTileRuntime(t.id).ownerId = 'p1';
  }

  // 建房：开罗 2 栋，格但斯克 1 栋
  engine.buildHouse(1);
  engine.buildHouse(3);
  engine.buildHouse(1);
  assert.strictEqual(engine.getTileRuntime(1).houses, 2);
  assert.strictEqual(engine.getTileRuntime(3).houses, 1);

  const cashBeforeSell = p1.cash;

  // 尝试拆除格但斯克(3)的房子（现有 1 栋，而开罗有 2 栋）-> 违反均匀拆除
  const sellCheck = engine.canSellHouse('p1', 3);
  assert.strictEqual(sellCheck.success, false);
  assert.match(sellCheck.message, /需先拆除同色组内房屋较多/);

  // 拆除开罗(1)的房子 -> 允许，回收 500,000 * 50% = 250,000
  const sellRes = engine.sellHouse(1);
  assert.strictEqual(sellRes.success, true);
  assert.strictEqual(engine.getTileRuntime(1).houses, 1);
  assert.strictEqual(p1.cash, cashBeforeSell + 250_000);
});

// ========================================================
// 3. 地产抵押与解抵押机制 (Mortgage & Unmortgage)
// ========================================================
runTest('城市地产带建筑可整体抵押并冻结建筑', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  p1.properties.push(1, 3);
  engine.getTileRuntime(1).ownerId = 'p1';
  engine.getTileRuntime(3).ownerId = 'p1';

  // 开罗建了 1 栋房，格但斯克为 0 栋
  engine.buildHouse(1);

  // Same-group buildings no longer prevent whole-property collateral.
  const check = engine.canMortgageProperty('p1', 3);
  assert.strictEqual(check.success, true);
  assert.strictEqual(engine.mortgageProperty(1).success,true);
  assert.strictEqual(engine.getTileRuntime(1).houses,1);
  assert.strictEqual(engine.getTileRuntime(1).mortgagePrincipal,550_000);
  assert.strictEqual(engine.canSellHouse('p1',1).success,false);
});

runTest('无建筑地产正常抵押折现 50%，抵押后免收租金且取消同色组翻倍', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  p1.properties.push(1, 3);
  engine.getTileRuntime(1).ownerId = 'p1';
  engine.getTileRuntime(3).ownerId = 'p1';

  const tile3Def = getTile(3);
  const expectedMortgageValue = tile3Def.mortgageValue!; // 300,000
  const cashBefore = p1.cash;

  // 抵押格但斯克(3)
  const mRes = engine.mortgageProperty(3);
  assert.strictEqual(mRes.success, true);
  assert.strictEqual(engine.getTileRuntime(3).isMortgaged, true);
  assert.strictEqual(p1.cash, cashBefore + expectedMortgageValue);

  // 抵押后，同色组另一块未抵押地 1 (开罗) 的租金：不享受翻倍，只收基础单格租金
  const rentCalc1 = engine.calculateRent(1);
  assert.strictEqual(rentCalc1.finalRent, getTile(1).rentTiers![0]);
  assert.match(rentCalc1.multiplierReason, /同色组有抵押地块/);
});

runTest('支付本金加 10% 利息成功赎回解抵押', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  p1.properties.push(5); // 机场 5 (北京首都国际机场)
  engine.getTileRuntime(5).ownerId = 'p1';

  // 抵押
  engine.mortgageProperty(5);
  assert.strictEqual(engine.getTileRuntime(5).isMortgaged, true);

  const tile5Def = getTile(5);
  const principal = tile5Def.mortgageValue!;
  const expectedCost = Math.round(principal * 1.1); // 本金 + 10% 利息

  const cashBeforeUnmortgage = p1.cash;

  // 解抵押
  const unRes = engine.unmortgageProperty(5);
  assert.strictEqual(unRes.success, true);
  assert.strictEqual(engine.getTileRuntime(5).isMortgaged, false);
  assert.strictEqual(p1.cash, cashBeforeUnmortgage - expectedCost);
});

// ========================================================
// 4. 无主地公开拍卖系统 (Auction FSM)
// ========================================================
runTest('玩家放弃购买后触发公开拍卖并由最高出价者拍得', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
      { id: 'p3', name: '伽马' },
    ],
    { mandatoryAuction: true }
  );
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  const p3 = engine.getPlayer('p3')!;

  // 将 p1 放置在 39 号，掷出 [1, 2] 前进 3 步到达 2 号 (命运行李箱)；或者从 38 掷出 [1, 2] 到 1 号 (开罗)
  p1.position = 38;
  engine.diceRoller.enqueueRoll(1, 2); // 移动 3 格至 1 (开罗，售价 600,000)
  engine.rollDice();
  assert.strictEqual(p1.position, 1);
  assert.strictEqual(engine.getTurnPhase(), 'AWAITING_BUY_DECISION');

  // p1 放弃购买 -> 触发公开拍卖
  engine.passProperty();
  assert.strictEqual(engine.getTurnPhase(), 'AUCTION');

  const auction = engine.getAuctionState();
  assert.ok(auction);
  assert.strictEqual(auction.tileId, 1);
  assert.strictEqual(auction.highestBid, 0);

  // 1. p1 叫价 200,000
  const bid1 = engine.bidAuction(200_000);
  assert.strictEqual(bid1.success, true);
  assert.strictEqual(engine.getAuctionState()?.highestBid, 200_000);
  assert.strictEqual(engine.getAuctionState()?.highestBidderId, 'p1');

  // 2. 轮到 p2 叫价 350,000
  const bid2 = engine.bidAuction(350_000);
  assert.strictEqual(bid2.success, true);
  assert.strictEqual(engine.getAuctionState()?.highestBid, 350_000);
  assert.strictEqual(engine.getAuctionState()?.highestBidderId, 'p2');

  // 3. 轮到 p3 弃权
  const pass3 = engine.passAuction();
  assert.strictEqual(pass3.success, true);

  // 4. 轮到 p1 再次加价到 500,000
  const bid1Again = engine.bidAuction(500_000);
  assert.strictEqual(bid1Again.success, true);
  assert.strictEqual(engine.getAuctionState()?.highestBid, 500_000);
  assert.strictEqual(engine.getAuctionState()?.highestBidderId, 'p1');

  // 5. 轮到 p2 弃权
  const p1CashBefore = p1.cash;
  const pass2 = engine.passAuction();
  assert.strictEqual(pass2.success, true);

  // 此时 p3 已弃权，p2 弃权，只剩 p1 且 p1 是最高出价者 -> 拍卖结束，p1 获胜！
  assert.strictEqual(engine.getTurnPhase(), 'ACTIONS_ALLOWED');
  assert.strictEqual(engine.getAuctionState(), null);
  assert.strictEqual(engine.getTileRuntime(1).ownerId, 'p1');
  assert.strictEqual(p1.properties.includes(1), true);
  assert.strictEqual(p1.cash, p1CashBefore - 500_000);
});

runTest('拍卖中全员弃权导致流拍，地产保持无主', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { mandatoryAuction: true }
  );
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  p1.position = 38;
  engine.diceRoller.enqueueRoll(1, 2); // 到达 1 (开罗)
  engine.rollDice();
  engine.passProperty();

  assert.strictEqual(engine.getTurnPhase(), 'AUCTION');

  // p1 弃权
  engine.passAuction();
  // p2 也弃权
  engine.passAuction();

  // 全员弃权流拍
  assert.strictEqual(engine.getTurnPhase(), 'ACTIONS_ALLOWED');
  assert.strictEqual(engine.getTileRuntime(1).ownerId, null);
});

// ========================================================
// 5. 债务清算与破产自救机制 (Debt & Bankruptcy FSM)
// ========================================================
runTest('现金不足但总清算资产充足时进入债务清算阶段，通过抵押地产成功自救', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;

  // 给 p2 配置 3 (格但斯克)，且建造 2 栋房屋（租金 600,000）
  p2.properties.push(1, 3);
  engine.getTileRuntime(1).ownerId = 'p2';
  engine.getTileRuntime(3).ownerId = 'p2';
  engine.getTileRuntime(3).houses = 2; // 租金 600,000

  // 给 p1 仅保留 200,000 现金（不足以付 600,000 租金），但名下持有机场 5 (抵押值 1,000,000)
  p1.cash = 200_000;
  p1.properties.push(5);
  engine.getTileRuntime(5).ownerId = 'p1';

  // 计算 p1 清算潜力: 200,000 + 1,000,000 = 1,200,000 >= 600,000
  const maxLiquidation = engine.calculateLiquidationValue(p1);
  assert.ok(maxLiquidation >= 600_000, 'p1 变现潜力必须足以偿债');

  // 让 p1 移动踩中 3 号格但斯克 (从 0 掷出 1, 2 到达 3，不经过起点)
  p1.position = 0;
  engine.diceRoller.enqueueRoll(1, 2); // 前进 3 步到达 3
  engine.rollDice();
  assert.strictEqual(p1.position, 3);

  // 此时 p1 现金(20万) < 租金(60万)，但变现潜力(120万)充足 -> 进入 BANKRUPTCY_CLEARING！
  assert.strictEqual(engine.getTurnPhase(), 'BANKRUPTCY_CLEARING');
  assert.strictEqual(p1.isBankrupt, false);

  const debt = engine.getDebtState();
  assert.ok(debt);
  assert.strictEqual(debt.debtorId, 'p1');
  assert.strictEqual(debt.creditorId, 'p2');
  assert.strictEqual(debt.amount, 600_000);

  // 尝试在现金不足时强行结清债务 -> 被拒绝
  const earlyResolve = engine.resolveDebt();
  assert.strictEqual(earlyResolve.success, false);
  assert.match(earlyResolve.message, /现金依然不足/);

  // p1 通过抵押机场 5 筹集资金 1,000,000
  const mRes = engine.mortgageProperty(5);
  assert.strictEqual(mRes.success, true);
  // 抵押后 p1 现金增加为 1,200,000 >= 600,000
  assert.strictEqual(p1.cash, 1_200_000);

  // 现在调用 resolveDebt 偿还债务
  const p2CashBefore = p2.cash;
  const resolveRes = engine.resolveDebt();
  assert.strictEqual(resolveRes.success, true);
  assert.strictEqual(engine.getTurnPhase(), 'ACTIONS_ALLOWED');
  assert.strictEqual(engine.getDebtState(), null);
  assert.strictEqual(p1.isBankrupt, false);
  assert.strictEqual(p1.cash, 600_000); // 120万 - 60万
  assert.strictEqual(p2.cash, p2CashBefore + 600_000); // p2 成功收到 60 万租金
});

runTest('彻底资不抵债宣告破产，所有资产全部过户移交给债权人', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;

  // p1 只有 100,000 现金，且只有一块廉价地 1 (开罗, 抵押值 300,000)
  p1.cash = 100_000;
  p1.properties = [1];
  engine.getTileRuntime(1).ownerId = 'p1';

  // p2 拥有 39 号地标，租金 20,000,000
  p2.properties = [37, 39];
  engine.getTileRuntime(37).ownerId = 'p2';
  engine.getTileRuntime(39).ownerId = 'p2';
  engine.getTileRuntime(39).houses = 5;

  // p1 踩中 39，欠款 20,000,000，但全部资产加起来只有 400,000 -> 彻底资不抵债！
  p1.position = 36;
  engine.diceRoller.enqueueRoll(1, 2); // 前进 3 步到达 39 (新加坡地标)
  engine.rollDice();
  assert.strictEqual(p1.position, 39);

  // 自动触发破产清算
  assert.strictEqual(p1.isBankrupt, true);
  assert.strictEqual(p1.bankruptTo, 'p2');
  assert.strictEqual(p1.properties.length, 0);

  // p1 的地块 1 自动移交给 p2
  assert.strictEqual(engine.getTileRuntime(1).ownerId, 'p2');
  assert.strictEqual(p2.properties.includes(1), true);

  // 仅剩 p2 一人存活，直接决出大富翁胜利！
  assert.strictEqual(engine.isGameOver(), true);
  assert.strictEqual(engine.getWinner()?.id, 'p2');
});

// 需求 8：落到自己地块免费自动建房（不扣款；均匀建造/色组集齐/抵押约束保留）
{
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '玩家一' },
      { id: 'p2', name: '玩家二' },
    ],
    { freeParkingPool: false, mandatoryAuction: false, allowTrading: true }
  );
  engine.start();
  const p1 = engine.getPlayer('p1')!;

  // p1 集齐棕色组 (1 开罗→马尔代夫 / 3 格但斯克→夏威夷)
  p1.properties.push(1, 3);
  engine['tiles'][1].ownerId = 'p1';
  engine['tiles'][3].ownerId = 'p1';
  const cashBefore = p1.cash;

  // 1. 落地自动建房：免费且房屋 +1
  const built = (engine as any).tryAutoBuildOnLanding(p1, 1);
  assert.strictEqual(built, true, '落地应自动建房');
  assert.strictEqual(engine['tiles'][1].houses, 1, '房屋数应 +1');
  assert.strictEqual(p1.cash, cashBefore, '免费建造不得扣款');

  // 2. 再次落地自动加盖：房屋继续 +1
  const builtAgain = (engine as any).tryAutoBuildOnLanding(p1, 1);
  assert.strictEqual(builtAgain, true, '再次落地应继续自动加盖');
  assert.strictEqual(engine['tiles'][1].houses, 2, '房屋数应达到 2 栋');

  // 3. 抵押约束：若地契已抵押，则禁止自动建造
  engine['tiles'][1].isMortgaged = true;
  const blockedByMortgage = (engine as any).tryAutoBuildOnLanding(p1, 1);
  assert.strictEqual(blockedByMortgage, false, '已抵押地契应拒绝自动建造');

  console.log('  ✅ PASS: 需求8 - 再次落地免费自动建房，抵押约束保留，不扣款');
}

console.log('\n🎉 ALL Phase 2 Asset Operation Unit Tests PASSED Successfully!\n');
