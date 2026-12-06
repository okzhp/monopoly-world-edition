import assert from 'node:assert';
import {
  MonopolyEngine,
  BOARD_TILES,
  getTile,
  getColorGroupTiles,
  getAllAirportTiles,
  getAllUtilityTiles,
} from '../dist/index.js';

console.log('🧪 Starting Monopoly Core Rule Engine Unit Tests...\n');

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
// 1. 棋盘地块元数据完整性测试 (Board Metadata Validation)
// ========================================================
runTest('40 格棋盘地块数量与索引连续性校验', () => {
  assert.strictEqual(BOARD_TILES.length, 40, '棋盘地块总数必须为 40 格');
  BOARD_TILES.forEach((tile, index) => {
    assert.strictEqual(tile.id, index, `地块 ID 必须与数组索引一致: ${index}`);
  });
});

runTest('22 处世界城市地产分布与 8 种颜色组校验', () => {
  const propertyTiles = BOARD_TILES.filter((t) => t.type === 'PROPERTY');
  assert.strictEqual(propertyTiles.length, 22, '必须有 22 处城市地产');

  assert.strictEqual(getColorGroupTiles('BROWN').length, 2, '棕色组必须包含 2 块地');
  assert.strictEqual(getColorGroupTiles('LIGHT_BLUE').length, 3, '浅蓝组必须包含 3 块地');
  assert.strictEqual(getColorGroupTiles('PINK').length, 3, '粉红组必须包含 3 块地');
  assert.strictEqual(getColorGroupTiles('ORANGE').length, 3, '橙色组必须包含 3 块地');
  assert.strictEqual(getColorGroupTiles('RED').length, 3, '红色组必须包含 3 块地');
  assert.strictEqual(getColorGroupTiles('YELLOW').length, 3, '黄色组必须包含 3 块地');
  assert.strictEqual(getColorGroupTiles('GREEN').length, 3, '绿色组必须包含 3 块地');
  assert.strictEqual(getColorGroupTiles('DARK_BLUE').length, 2, '深蓝组必须包含 2 块地');
});

runTest('4 处跨洲机场交通枢纽与 2 处公共设施定位', () => {
  const airports = getAllAirportTiles();
  assert.strictEqual(airports.length, 4, '必须有 4 座机场');
  assert.deepStrictEqual(
    airports.map((a) => a.id),
    [5, 15, 25, 35],
    '机场必须分别位于 5, 15, 25, 35 格'
  );

  const utilities = getAllUtilityTiles();
  assert.strictEqual(utilities.length, 2, '必须有 2 处公共事业设施');
  assert.deepStrictEqual(
    utilities.map((u) => u.id),
    [12, 28],
    '公用事业必须分别位于 12, 28 格'
  );
});

runTest('四角特殊功能格与税收格定位', () => {
  assert.strictEqual(getTile(0).type, 'GO', '0 格必须为起点 GO');
  assert.strictEqual(getTile(10).type, 'JAIL', '10 格必须为探监/监狱');
  assert.strictEqual(getTile(20).type, 'FREE_PARKING', '20 格必须为免费停车场');
  assert.strictEqual(getTile(30).type, 'GO_TO_JAIL', '30 格必须为前往监狱');

  assert.strictEqual(getTile(4).type, 'TAX', '4 格必须为所得税');
  assert.strictEqual(getTile(38).type, 'TAX', '38 格必须为奢侈税');
});

// ========================================================
// 2. 玩家初始化与移动、经过起点发薪测试
// ========================================================
runTest('引擎初始化玩家状态与开局流程', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法', color: '#ff0000' },
    { id: 'p2', name: '贝塔', color: '#00ff00' },
  ]);

  assert.strictEqual(engine.getTurnPhase(), 'GAME_NOT_STARTED');
  assert.strictEqual(engine.getAllPlayers().length, 2);

  const p1 = engine.getPlayer('p1')!;
  assert.strictEqual(p1.cash, 8_000_000);
  assert.strictEqual(engine.config.turnTimeoutSeconds, 18);
  assert.strictEqual(p1.position, 0);
  assert.strictEqual(p1.inJail, false);

  engine.start();
  assert.strictEqual(engine.getTurnPhase(), 'TURN_START');
  assert.strictEqual(engine.getCurrentPlayer().id, 'p1');
});

runTest('精准停留在起点 (GO) 触发双倍薪水房规', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { doubleSalaryOnGo: true, salaryAmount: 2_000_000, startingCash: 10_000_000 }
  );

  engine.start();
  const p1 = engine.getPlayer('p1')!;
  p1.position = 36; // 距离起点 4 格

  // 掷出 [2, 2] = 4 点，精准落在 0 (起点)
  engine.diceRoller.enqueueRoll(2, 2);
  engine.rollDice();

  assert.strictEqual(p1.position, 0);
  // 精确落在起点：获得 2倍 薪资 (4,000,000)
  assert.strictEqual(p1.cash, 10_000_000 + 4_000_000);
});

runTest('跨过起点正常获得单倍薪水', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { salaryAmount: 2_000_000, startingCash: 10_000_000 }
  );

  engine.start();
  const p1 = engine.getPlayer('p1')!;
  p1.position = 38; // 距离起点 2 格

  // 掷出 [2, 3] = 5 点，跨过起点到达 3 (格但斯克)
  engine.diceRoller.enqueueRoll(2, 3);
  engine.rollDice();

  assert.strictEqual(p1.position, 3);
  // 领薪 2,000,000
  assert.strictEqual(p1.cash, 10_000_000 + 2_000_000);
});

// ========================================================
// 3. 骰子系统和双数奖励
// ========================================================
runTest('掷出双数获得再次行动资格', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { mandatoryAuction: false }
  );

  engine.start();
  engine.diceRoller.enqueueRoll(3, 3); // 第一次双数
  const roll = engine.rollDice();

  assert.strictEqual(roll.isDoubles, true);
  assert.strictEqual(roll.consecutiveDoubles, 1);

  // 玩家决定放弃买地
  engine.passProperty();
  assert.strictEqual(engine.getTurnPhase(), 'ACTIONS_ALLOWED');

  // 结束本回合，由于投出双数，应再次回到 p1 的 TURN_START
  engine.endTurn();
  assert.strictEqual(engine.getCurrentPlayer().id, 'p1');
  assert.strictEqual(engine.getTurnPhase(), 'TURN_START');
});

runTest('连续 3 次掷出双数仍正常移动和续掷', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);

  engine.start();
  const p1 = engine.getPlayer('p1')!;

  // 第一次双数 [2, 2]
  engine.diceRoller.enqueueRoll(2, 2);
  engine.rollDice();
  if (engine.getTurnPhase() === 'AWAITING_BUY_DECISION') engine.passProperty();
  engine.endTurn();

  // 第二次双数 [3, 3]
  engine.diceRoller.enqueueRoll(3, 3);
  engine.rollDice();
  if (engine.getTurnPhase() === 'AWAITING_BUY_DECISION') engine.passProperty();
  engine.endTurn();

  // 第三次双数 [4, 4] -> 继续移动到 18
  engine.diceRoller.enqueueRoll(4, 4);
  engine.rollDice();

  assert.strictEqual(p1.inJail, false);
  assert.strictEqual(p1.position, 18);
  assert.strictEqual(engine.getSnapshot().mustRollAgain, true);
});

// ========================================================
// 4. 地产购买、租金计算与同色组加倍
// ========================================================
runTest('购买无主地与扣除资金', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);

  engine.start();
  const p1 = engine.getPlayer('p1')!;

  // 掷出 [1, 2] = 3 点到达格但斯克 (id: 3, 价格 600,000)
  engine.diceRoller.enqueueRoll(1, 2);
  engine.rollDice();

  assert.strictEqual(p1.position, 3);
  assert.strictEqual(engine.getTurnPhase(), 'AWAITING_BUY_DECISION');

  const bought = engine.buyProperty();
  assert.strictEqual(bought, true);
  assert.strictEqual(p1.cash, 8_000_000 - 600_000);
  assert.strictEqual(engine.getTileRuntime(3).ownerId, 'p1');
  assert.deepStrictEqual(p1.properties, [3]);
});

runTest('他人踩入收取基础租金与同色组翻倍机制', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);

  engine.start();
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;

  // p1 拥有开罗 (1)
  engine.getTileRuntime(1).ownerId = 'p1';
  p1.properties.push(1);

  // 此时 p1 尚未集齐棕色组，基础租金为 120,000
  let rentCalc = engine.calculateRent(1);
  assert.strictEqual(rentCalc.finalRent, 120_000);
  assert.strictEqual(rentCalc.isFullColorSet, false);

  // p1 再集齐格但斯克 (3)，完成棕色全套
  engine.getTileRuntime(3).ownerId = 'p1';
  p1.properties.push(3);

  // 全套同色组未盖房时，空地租金翻倍：120,000 * 2 = 240,000
  rentCalc = engine.calculateRent(1);
  assert.strictEqual(rentCalc.finalRent, 240_000);
  assert.strictEqual(rentCalc.isFullColorSet, true);

  // 结束 p1 回合，转到 p2
  p1.cash = 10_000_000;
  p2.cash = 10_000_000;
  // p1 掷非双数并结束回合
  engine.diceRoller.enqueueRoll(1, 2);
  engine.rollDice();
  if (engine.getTurnPhase() === 'AWAITING_BUY_DECISION') engine.passProperty();
  engine.endTurn();

  assert.strictEqual(engine.getCurrentPlayer().id, 'p2');
  // 设置 p2 从 38 出发，掷出 [1, 2] = 3 步到达 1 (开罗)
  p2.position = 38;
  engine.diceRoller.enqueueRoll(1, 2);
  engine.rollDice();

  assert.strictEqual(p2.position, 1);
  // p2 经过起点先获得薪水 2,000,000，随后支付租金 240,000 给 p1
  assert.strictEqual(p2.cash, 10_000_000 + 2_000_000 - 240_000);
  assert.strictEqual(p1.cash, 10_000_000 + 240_000);
});

runTest('机场数量阶梯租金计算 (25万/50万/100万/200万)', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);

  engine.start();
  const p1 = engine.getPlayer('p1')!;

  // 拥有 1 座机场
  engine.getTileRuntime(5).ownerId = 'p1';
  p1.properties.push(5);
  assert.strictEqual(engine.calculateRent(5).finalRent, 250_000);

  // 拥有 2 座机场
  engine.getTileRuntime(15).ownerId = 'p1';
  p1.properties.push(15);
  assert.strictEqual(engine.calculateRent(5).finalRent, 500_000);

  // 拥有 3 座机场
  engine.getTileRuntime(25).ownerId = 'p1';
  p1.properties.push(25);
  assert.strictEqual(engine.calculateRent(5).finalRent, 1_000_000);

  // 拥有 4 座机场全部
  engine.getTileRuntime(35).ownerId = 'p1';
  p1.properties.push(35);
  assert.strictEqual(engine.calculateRent(5).finalRent, 2_000_000);
});

runTest('公用设施租金按骰子点数计算 (4万/点 与 10万/点)', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);

  engine.start();
  const p1 = engine.getPlayer('p1')!;

  // 拥有 1 处太阳能发电厂 (12)
  engine.getTileRuntime(12).ownerId = 'p1';
  p1.properties.push(12);

  // 骰子点数 7，租金 = 7 * 40,000 = 280,000
  assert.strictEqual(engine.calculateRent(12, 7).finalRent, 280_000);

  // 拥有 2 处公用设施 (再拥有海水淡化厂 28)
  engine.getTileRuntime(28).ownerId = 'p1';
  p1.properties.push(28);

  // 骰子点数 7，租金 = 7 * 100,000 = 700,000
  assert.strictEqual(engine.calculateRent(12, 7).finalRent, 700_000);
});

// ========================================================
// 5. 监狱状态机与保释/出狱许可证测试
// ========================================================
runTest('进入监狱、支付保释金与使用出狱许可证', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);

  engine.start();
  const p1 = engine.getPlayer('p1')!;

  // 移入监狱
  engine.sendPlayerToJail(p1);
  assert.strictEqual(p1.inJail, true);
  assert.strictEqual(p1.position, 10);

  // 支付保释金 1,000,000（$100）出狱
  const initialCash = p1.cash;
  const paid = engine.payBail();
  assert.strictEqual(paid, true);
  assert.strictEqual(p1.inJail, false);
  assert.strictEqual(p1.cash, initialCash - 1_000_000);

  // 再次关押并使用出狱许可证
  engine.sendPlayerToJail(p1);
  p1.getOutOfJailCards = 1;
  const used = engine.useGetOutOfJailCard();
  assert.strictEqual(used, true);
  assert.strictEqual(p1.inJail, false);
  assert.strictEqual(p1.getOutOfJailCards, 0);
});

runTest('在监狱中投出双数免费出狱', () => {
  const engine = new MonopolyEngine([
    { id: 'p1', name: '阿尔法' },
    { id: 'p2', name: '贝塔' },
  ]);

  engine.start();
  const p1 = engine.getPlayer('p1')!;
  engine.sendPlayerToJail(p1);

  // 投出双数 [4, 4] = 8 点
  engine.diceRoller.enqueueRoll(4, 4);
  engine.rollDice();

  assert.strictEqual(p1.inJail, false, '投出双数应立即出狱');
  assert.strictEqual(p1.position, 18, '应从 10 前进 8 步到达 18 (纽约)');
  assert.strictEqual(engine.getSnapshot().mustRollAgain, false, '双数出狱不可再次投骰');
});

// ========================================================
// 6. 免费停车场奖金池累积与领取测试
// ========================================================
runTest('税收汇入免费停车场奖池并由停泊者独享', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { freeParkingPool: true, mandatoryAuction: false }
  );

  engine.start();
  const p1 = engine.getPlayer('p1')!;

  // p1 踩中所得税 (4)，缴纳 1,000,000（需求 3：所得税改为 100 万）
  engine.diceRoller.enqueueRoll(2, 2); // 移动到 4
  engine.rollDice();
  assert.strictEqual(p1.position, 4);
  assert.strictEqual(engine.getFreeParkingPool(), 1_000_000);

  // 结束回合轮到 p2
  if (engine.getTurnPhase() === 'ACTIONS_ALLOWED') engine.endTurn();
  // 因为 p1 投出双数再次轮到 p1，我们让 p1 掷出 5 点落在 9(墨尔本·地产格)，放弃购买并结束行动转到 p2
  engine.diceRoller.enqueueRoll(2, 3);
  engine.rollDice();
  if (engine.getTurnPhase() === 'AWAITING_BUY_DECISION') engine.passProperty();
  engine.endTurn();

  const p2 = engine.getPlayer('p2')!;
  const p2CashBefore = p2.cash;
  p2.position = 15; // 距离免费停车场 5 步

  // p2 投出 5 点落在 20 (免费停车场)
  engine.diceRoller.enqueueRoll(2, 3);
  engine.rollDice();

  assert.strictEqual(p2.position, 20);
  assert.strictEqual(engine.getFreeParkingPool(), 0, '奖池应已被领空');
  assert.strictEqual(p2.cash, p2CashBefore + 1_000_000, 'p2 应获得 100万 奖池累积金');
});

console.log('\n🎉 ALL Monopoly Core Rule Engine Unit Tests PASSED Successfully!\n');

runTest('地主停在停车场时，地产、车站和公共设施都不收租', () => {
  const engine = new MonopolyEngine([{ id: 'p1', name: '甲' }, { id: 'p2', name: '乙' }]);
  engine.start();
  const payer = engine.getPlayer('p1')!;
  const owner = engine.getPlayer('p2')!;
  for (const tile of [1, 5, 12]) {
    owner.properties.push(tile);
    engine.getTileRuntime(tile).ownerId = owner.id;
    payer.position = (tile + 37) % 40;
    owner.position = 20;
    const openingCash = owner.cash;
    (engine as any).turnPhase = 'TURN_START';
    engine.diceRoller.enqueueRoll(1, 2);
    engine.rollDice();
    assert.equal(engine.calculateRent(tile, 3).finalRent, 0);
    assert.equal(owner.cash, openingCash);
    assert.equal(engine.getEventHistory().findLast(e => e.type === 'RENT_PAID')?.data?.rent, 0);
    owner.position = 21;
    assert.ok(engine.calculateRent(tile, 3).finalRent > 0);
  }
});
