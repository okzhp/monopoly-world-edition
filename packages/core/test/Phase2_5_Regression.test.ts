import assert from 'node:assert';
import { MonopolyEngine, getTile } from '../dist/index.js';
import type { CardDefinition, GameEvent } from '../dist/index.js';

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✅ PASS: ${name}`);
  } catch (error) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(error);
    process.exit(1);
  }
}

console.log('🧪 Starting Monopoly Phase 2.5 Defect Fix & Invariant Regression Tests...\n');

// ========================================================
// 1. BUG-01: PAY_TO_PLAYERS 资金全额转移且守恒（无蒸发）
// ========================================================
runTest('BUG-01: PAY_TO_PLAYERS 卡牌资金全额转移至其他非破产玩家，无资金蒸发', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
      { id: 'p3', name: '伽马' },
    ],
    { startingCash: 10_000_000, mandatoryAuction: false }
  );
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  const p3 = engine.getPlayer('p3')!;

  const totalBefore = p1.cash + p2.cash + p3.cash;
  assert.strictEqual(totalBefore, 30_000_000);

  // 模拟 p1 触发 PAY_TO_PLAYERS（每位玩家 500,000）
  const card: CardDefinition = {
    id: 'test_pay_to_players',
    deck: 'CHANCE',
    title: '当选商会会长',
    description: '向每位玩家发放礼金 500,000',
    action: 'PAY_TO_PLAYERS',
    amount: 500_000,
  };

  // 通过私有方法调用或直接触发执行
  // 这里通过模拟卡牌执行
  (engine as unknown as { executeCardAction: (p: typeof p1, c: CardDefinition, sum: number) => void })
    .executeCardAction(p1, card, 7);

  // p1 支付 1,000,000 (向 p2 和 p3 各付 500,000)
  assert.strictEqual(p1.cash, 9_000_000);
  assert.strictEqual(p2.cash, 10_500_000);
  assert.strictEqual(p3.cash, 10_500_000);

  const totalAfter = p1.cash + p2.cash + p3.cash;
  assert.strictEqual(totalAfter, 30_000_000, '全场总资金必须严格守恒，严禁蒸发');
});

// ========================================================
// 2. BUG-02: COLLECT_FROM_PLAYERS 多玩家债务队列清算
// ========================================================
runTest('BUG-02: COLLECT_FROM_PLAYERS 多个玩家欠款时进入队列依次清算，无债务覆盖遗漏', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
      { id: 'p3', name: '伽马' },
    ],
    { startingCash: 10_000_000, mandatoryAuction: false }
  );
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  const p3 = engine.getPlayer('p3')!;

  // 配置 p2 和 p3 现金均严重不足，但拥有可抵押资产
  p2.cash = 100_000;
  p2.properties = [39]; // 新加坡 (买价 400万, 抵押 200万)
  engine.getTileRuntime(39).ownerId = 'p2';

  p3.cash = 50_000;
  p3.properties = [37]; // 蒙特利尔 (买价 350万, 抵押 175万)
  engine.getTileRuntime(37).ownerId = 'p3';

  // p1 抽取 COLLECT_FROM_PLAYERS，向每人收取 500,000
  const card: CardDefinition = {
    id: 'test_collect_players',
    deck: 'COMMUNITY_CHEST',
    title: '生日礼金',
    description: '向每位玩家收取 500,000',
    action: 'COLLECT_FROM_PLAYERS',
    amount: 500_000,
  };

  (engine as unknown as { executeCardAction: (p: typeof p1, c: CardDefinition, sum: number) => void })
    .executeCardAction(p1, card, 7);

  // 此时应当进入债务清算状态
  assert.strictEqual(engine.getTurnPhase(), 'BANKRUPTCY_CLEARING');
  const debt = engine.getDebtState()!;
  assert.strictEqual(debt.debtorId, 'p2', '首个债务人应为 p2');
  assert.strictEqual(debt.amount, 500_000);

  // 债务队列中应当存在 p3 的债务
  const queue = engine.getDebtQueue();
  assert.strictEqual(queue.length, 1, 'p3 的债务应保存在等待队列中');
  assert.strictEqual(queue[0].debtorId, 'p3');

  // p2 抵押新加坡筹集 200万 现金并结清债务
  const mRes = engine.mortgageProperty(39);
  assert.strictEqual(mRes.success, true);
  assert.strictEqual(p2.cash, 2_100_000);

  const resolveRes1 = engine.resolveDebt();
  assert.strictEqual(resolveRes1.success, true);
  assert.strictEqual(p2.cash, 1_600_000); // 210万 - 50万

  // p2 结清后，引擎必须自动推进至队列中的 p3
  assert.strictEqual(engine.getTurnPhase(), 'BANKRUPTCY_CLEARING');
  const nextDebt = engine.getDebtState()!;
  assert.strictEqual(nextDebt.debtorId, 'p3', '队列应自动推进至 p3');
  assert.strictEqual(engine.getDebtQueue().length, 0);

  // p3 抵押蒙特利尔筹集 175万 现金并结清债务
  const mRes2 = engine.mortgageProperty(37);
  assert.strictEqual(mRes2.success, true);
  assert.strictEqual(p3.cash, 1_800_000); // 5万 + 175万

  const resolveRes2 = engine.resolveDebt();
  assert.strictEqual(resolveRes2.success, true);
  assert.strictEqual(p3.cash, 1_300_000); // 180万 - 50万

  // 全部债务结清，恢复正常行动阶段
  assert.strictEqual(engine.getTurnPhase(), 'ACTIONS_ALLOWED');
  assert.strictEqual(p1.cash, 11_000_000, 'p1 必须足额收到两人共 100万 资金');
});

// ========================================================
// 3. BUG-03: 抵押后总净资产估值不虚增
// ========================================================
runTest('BUG-03: 抵押后计算 calculateTotalAsset 净资产不虚增', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { startingCash: 10_000_000 }
  );
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  // 给 p1 购置新加坡 (tile 39: 买价 4,000,000, 抵押价值 2,000,000)
  p1.properties.push(39);
  p1.cash -= 4_000_000;
  engine.getTileRuntime(39).ownerId = 'p1';

  const assetBefore = engine.calculateTotalAsset(p1);
  assert.strictEqual(assetBefore, 10_000_000, '买地后总资产仍为 1000万 (600万现金 + 400万地产)');

  // 抵押新加坡获得 2,000,000 现金
  engine.mortgageProperty(39);
  assert.strictEqual(p1.cash, 8_000_000);

  const assetAfterMortgage = engine.calculateTotalAsset(p1);
  assert.strictEqual(
    assetAfterMortgage,
    10_000_000,
    '抵押后总净资产应保持 1000万 (800万现金 + 200万抵押净权益)，严禁虚增'
  );

  // 赎回解抵押：支付 2,200,000 (含 10% 利息)
  engine.unmortgageProperty(39);
  assert.strictEqual(p1.cash, 5_800_000);

  const assetAfterUnmortgage = engine.calculateTotalAsset(p1);
  assert.strictEqual(
    assetAfterUnmortgage,
    9_800_000,
    '赎回后总资产应准确扣除支付给银行的 20万 利息成本'
  );
});

// ========================================================
// 4. BUG-04: 出狱许可证生命周期与牌堆精准溯源归还
// ========================================================
runTest('BUG-04: 出狱许可证抽得、持有与使用后归还原牌堆，牌堆计数无污染与漂移', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { startingCash: 10_000_000 }
  );
  engine.start();

  const p1 = engine.getPlayer('p1')!;

  const status0 = engine.cardDeck.getDeckStatus();
  assert.strictEqual(status0.chanceRemaining + status0.chanceDiscarded, 16);
  assert.strictEqual(status0.chestRemaining + status0.chestDiscarded, 16);

  // 模拟从 COMMUNITY_CHEST 抽得出狱许可证
  const chestCard: CardDefinition = {
    id: 'chest_jail_free',
    deck: 'COMMUNITY_CHEST',
    title: '出狱许可证',
    description: '免费出狱。',
    action: 'GET_OUT_OF_JAIL_FREE',
  };

  (engine as unknown as { executeCardAction: (p: typeof p1, c: CardDefinition, sum: number) => void })
    .executeCardAction(p1, chestCard, 7);

  assert.strictEqual(p1.getOutOfJailCards, 1);
  assert.strictEqual(p1.heldJailCards?.length, 1);
  assert.strictEqual(p1.heldJailCards[0].deck, 'COMMUNITY_CHEST');

  // 将 p1 投入监狱
  engine.sendPlayerToJail(p1);
  assert.strictEqual(p1.inJail, true);

  // 回合重置到 TURN_START 使用出狱许可证
  (engine as unknown as { turnPhase: string }).turnPhase = 'TURN_START';
  const used = engine.useGetOutOfJailCard();
  assert.strictEqual(used, true);
  assert.strictEqual(p1.inJail, false);
  assert.strictEqual(p1.getOutOfJailCards, 0);

  // 检查牌堆：必须精准归还至 COMMUNITY_CHEST 弃牌堆，CHANCE 牌堆分毫不动
  const status1 = engine.cardDeck.getDeckStatus();
  assert.strictEqual(status1.chanceRemaining + status1.chanceDiscarded, 16);
  assert.strictEqual(status1.chestRemaining + status1.chestDiscarded, 17, '归还一张卡至箱子弃牌堆');
});

// ========================================================
// 5. BUG-05: 税/罚金破产不凭空制造奖池资金
// ========================================================
runTest('BUG-05: 玩家因税收向银行破产时，奖池仅能计入其实际缴纳的现金，不得凭空产生', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { startingCash: 10_000_000, freeParkingPool: true }
  );
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  // 将 p1 现金设为 0，且无任何名下房产地契
  p1.cash = 0;
  p1.properties = [];

  // p1 踩中所得税 (tax 2,000,000)
  p1.position = 0;
  engine.diceRoller.enqueueRoll(2, 2); // 走 4 步落点 4: 所得税
  engine.rollDice();

  // p1 资产为 0，资不抵债，直接破产
  assert.strictEqual(p1.isBankrupt, true);
  assert.strictEqual(engine.getFreeParkingPool(), 0, '玩家分文未付即破产，奖池金额必须为 0，严禁虚空造币');
});

// ========================================================
// 6. BUG-06: AWAITING_BUY_DECISION 允许抵押或卖房筹款买地
// ========================================================
runTest('BUG-06: 在 AWAITING_BUY_DECISION 阶段允许抵押地产筹集资金买地', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { startingCash: 10_000_000 }
  );
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  // p1 持有北京(8)，但手头现金仅剩 500,000
  p1.properties = [8];
  p1.cash = 500_000;
  engine.getTileRuntime(8).ownerId = 'p1';

  // p1 掷骰走到格但斯克 (3: 售价 600,000)
  engine.diceRoller.enqueueRoll(1, 2); // 移动 3 格
  engine.rollDice();

  assert.strictEqual(engine.getTurnPhase(), 'AWAITING_BUY_DECISION');

  // 此时 p1 现金 500,000 不足以购买 600,000 的格但斯克
  // 为了在失败时不进入拍卖，配置引擎 mandatoryAuction: false
  const buyAttempt1 = engine.buyProperty();
  assert.strictEqual(buyAttempt1, false, '现金不足时买地应被拒绝');

  // 在 AWAITING_BUY_DECISION 阶段抵押北京 (买价 100万, 抵押价值 50万)
  // 因为上面失败时 mandatoryAuction: false 会切到 ACTIONS_ALLOWED，我们把 turnPhase 保持或切回 AWAITING_BUY_DECISION
  (engine as unknown as { turnPhase: string }).turnPhase = 'AWAITING_BUY_DECISION';

  const mRes = engine.mortgageProperty(8);
  assert.strictEqual(mRes.success, true, '买地决策阶段必须允许抵押地产变现');
  assert.strictEqual(p1.cash, 1_000_000);
  assert.strictEqual(engine.getTurnPhase(), 'AWAITING_BUY_DECISION', '抵押后仍保留买地决策状态');

  // 资金充裕后成功买下格但斯克
  const buyAttempt2 = engine.buyProperty();
  assert.strictEqual(buyAttempt2, true);
  assert.strictEqual(p1.cash, 400_000);
  assert.strictEqual(p1.properties.includes(3), true);
});

// ========================================================
// 7. BUG-07: 狱中强制保释债务清算后，该次掷骰步数正常补执行
// ========================================================
runTest('BUG-07: 狱中第 3 回合强制保释清算后，移动步数保留并补执行', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { startingCash: 10_000_000, bailCost: 500_000 }
  );
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  engine.sendPlayerToJail(p1);
  p1.jailTurns = 2; // 已服刑 2 回合，下一次掷非双数将触发第 3 回合强制保释

  // p1 现金不足以支付 500,000 保释金，但有名下地产可抵押
  p1.cash = 100_000;
  p1.properties = [6]; // 利马 (抵押价值 50万)
  engine.getTileRuntime(6).ownerId = 'p1';

  // 掷出 [1, 2] 总计 3 点（非双数）
  engine.diceRoller.enqueueRoll(1, 2);
  engine.rollDice();

  // 触发强制保释但现金不足，进入清算
  assert.strictEqual(engine.getTurnPhase(), 'BANKRUPTCY_CLEARING');
  assert.strictEqual(p1.inJail, false);

  // 抵押利马获得 500,000 现金
  engine.mortgageProperty(6);
  assert.strictEqual(p1.cash, 600_000);

  // 还清保释金债务
  const rRes = engine.resolveDebt();
  assert.strictEqual(rRes.success, true);

  // 关键断言：还清债务后，刚才投出的 3 步移动必须被补执行！
  // 监狱在 10，移动 3 格后应落在 13 (开普敦)
  assert.strictEqual(p1.position, 13, '保释清算后必须完整补执行掷骰步数，不可被吞');
});

// ========================================================
// 8. BUG-08: 事件顶层 playerId 正确标注主体玩家与 seq 序列号
// ========================================================
runTest('BUG-08: 事件系统拥有递增序列号 seq，且涉及第三方的事件标记正确的主体 playerId', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { startingCash: 10_000_000 }
  );

  const capturedEvents: GameEvent[] = [];
  engine.on((e) => capturedEvents.push(e));

  engine.start();

  // 触发一个针对 p2 的债务事件
  const p2 = engine.getPlayer('p2')!;
  p2.cash = 100_000;
  p2.properties = [8];
  engine.getTileRuntime(8).ownerId = 'p2';

  // p1 行动，向 p2 收租（p1 为当前行动玩家，p2 为欠款债务人）
  (engine as unknown as { chargePlayerMoney: (p: typeof p2, amt: number, cred: string, src: string) => void })
    .chargePlayerMoney(p2, 500_000, 'p1', 'RENT');

  const debtEvent = capturedEvents.find((e) => e.type === 'DEBT_PENDING');
  assert.ok(debtEvent, '必须发出 DEBT_PENDING 事件');
  assert.strictEqual(debtEvent.playerId, 'p2', '债务事件的主体 playerId 必须是债务人 p2，而非行动玩家 p1');
  assert.ok(debtEvent.seq > 0, '事件必须具备正向递增的 seq');
});

// ========================================================
// 9. BUG-09: 公用事业卡牌落点他人领地时重新掷骰计租
// ========================================================
runTest('BUG-09: ADVANCE_NEAREST_UTILITY 落点为他人已拥有公用设施时重新掷骰计租', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { startingCash: 10_000_000 }
  );
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;

  // p2 拥有太阳能发电厂 (12)
  p2.properties = [12];
  engine.getTileRuntime(12).ownerId = 'p2';

  // p1 位于 7 (机会)，旧掷骰点数为 3 点
  p1.position = 7;

  // 预先装填重掷点数：总和 10 点 [5, 5]
  engine.diceRoller.enqueueRoll(5, 5);

  const card: CardDefinition = {
    id: 'test_utility_card',
    deck: 'CHANCE',
    title: '前往最近公用事业',
    description: '前往最近的公用事业。若已有人拥有，重新掷骰并按 10 倍缴租。',
    action: 'ADVANCE_NEAREST_UTILITY',
  };

  const p1CashBefore = p1.cash;
  (engine as unknown as { executeCardAction: (p: typeof p1, c: CardDefinition, sum: number) => void })
    .executeCardAction(p1, card, 3);

  // p1 移动到 12，且重掷骰子为 10 点，单处公用设施租金为 10 点 * 40,000 = 400,000 (而非旧点数 3 * 40,000 = 120,000)
  assert.strictEqual(p1.position, 12);
  assert.strictEqual(p1.cash, p1CashBefore - 400_000, '必须按重新掷出的 10 点计算公用事业租金');
});

// ========================================================
// 10. BUG-10: 全局 32 房 / 12 地标大厦库存短缺限制
// ========================================================
runTest('BUG-10: 房屋加盖受全局 32 栋普通房屋与 12 座地标大厦库存硬上限限制', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { startingCash: 50_000_000 }
  );
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  // 给 p1 棕色组 (1, 3: 开罗、格但斯克)
  p1.properties = [1, 3];
  engine.getTileRuntime(1).ownerId = 'p1';
  engine.getTileRuntime(3).ownerId = 'p1';

  // 人为将其他地块铺满 32 栋普通房屋
  // 例如 8 块地产各 4 栋 = 32 栋
  const dummyTiles = [6, 8, 9, 11, 13, 14, 16, 18];
  for (const id of dummyTiles) {
    engine.getTileRuntime(id).houses = 4;
  }

  assert.strictEqual(engine.getTotalBuiltHouses(), 32);

  // 此时 p1 试图在开罗加盖第 1 栋房屋，因库存耗尽应被拒绝
  const buildCheck = engine.canBuildHouse('p1', 1);
  assert.strictEqual(buildCheck.success, false);
  assert.ok(buildCheck.message.includes('售罄') || buildCheck.message.includes('上限 32'));
});

// ========================================================
// 11. 全局资金守恒与无异常推演 Invariant 校验
// ========================================================
runTest('INVARIANT: 模拟推演全生命周期中资金与资产守恒验证', () => {
  // 使用可复现的伪随机数种子运行 15 回合
  let seed = 12345;
  const deterministicRng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };

  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
      { id: 'p3', name: '伽马' },
    ],
    { startingCash: 15_000_000, freeParkingPool: true, mandatoryAuction: true },
    deterministicRng
  );

  engine.start();

  for (let turn = 0; turn < 40 && !engine.isGameOver(); turn++) {
    const phase = engine.getTurnPhase();

    if (phase === 'TURN_START') {
      const p = engine.getCurrentPlayer();
      if (p.inJail) {
        if (p.getOutOfJailCards > 0) {
          engine.useGetOutOfJailCard();
        } else if (p.cash >= 500_000) {
          engine.payBail();
        }
      }
      engine.rollDice();
    } else if (engine.getTurnPhase() === 'AWAITING_BUY_DECISION') {
      const p = engine.getCurrentPlayer();
      const tile = getTile(p.position);
      if (p.cash >= (tile.price ?? 0) * 1.5) {
        engine.buyProperty();
      } else {
        engine.passProperty();
      }
    } else if (engine.getTurnPhase() === 'AUCTION') {
      const a = engine.getAuctionState();
      if (a) {
        const bidder = engine.getPlayer(a.currentBidderId);
        if (bidder && bidder.cash > a.highestBid + a.minIncrement) {
          engine.bidAuction(a.highestBid + a.minIncrement);
        } else {
          engine.passAuction();
        }
      }
    } else if (engine.getTurnPhase() === 'BANKRUPTCY_CLEARING') {
      const debt = engine.getDebtState();
      if (debt) {
        const debtor = engine.getPlayer(debt.debtorId)!;
        // 尝试抵押名下房产自救
        let saved = false;
        for (const tid of debtor.properties) {
          if (!engine.getTileRuntime(tid).isMortgaged) {
            engine.mortgageProperty(tid);
            if (debtor.cash >= debt.amount) {
              engine.resolveDebt();
              saved = true;
              break;
            }
          }
        }
        if (!saved) {
          engine.bankrupt();
        }
      }
    } else if (engine.getTurnPhase() === 'ACTIONS_ALLOWED') {
      engine.endTurn();
    }
  }

  // 终局断言：所有有效玩家资金必须非负，已破产玩家现金清零
  for (const p of engine.getAllPlayers()) {
    if (p.isBankrupt) {
      assert.strictEqual(p.cash, 0, '破产玩家现金必须为 0');
      assert.strictEqual(p.properties.length, 0, '破产玩家名下不得持有地块');
    } else {
      assert.ok(p.cash >= 0, `存活玩家【${p.name}】现金余额不得为负数`);
      assert.ok(engine.calculateTotalAsset(p) >= p.cash, '总资产必须大于等于现金');
    }
  }
  assert.ok(engine.getFreeParkingPool() >= 0, '免费停车场奖池不得为负');
});

// ========================================================
// 12. BUG-12: 破产换人后双数连掷状态不跨玩家污染
// ========================================================
runTest('BUG-12: 玩家因租金破产换人后，双数计数重置，下家连续投两次双数不会被误送入狱', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'A', name: '玩家A' },
      { id: 'B', name: '玩家B' },
      { id: 'C', name: '玩家C' },
    ],
    { startingCash: 15_000_000 }
  );
  engine.start();

  const a = engine.getPlayer('A')!;
  const b = engine.getPlayer('B')!;

  // B 拥有太阳能发电厂 (12)，A 现金极少且无资产
  engine.getTileRuntime(12).ownerId = 'B';
  b.properties.push(12);
  a.cash = 100;
  a.properties = [];

  // A 投出 6+6 双数，前进 12 步落到 12 号发电厂，租金 480,000 -> A 破产
  engine.diceRoller.enqueueRoll(6, 6);
  engine.rollDice();

  assert.strictEqual(a.isBankrupt, true);
  const snap1 = engine.getSnapshot();
  assert.strictEqual(snap1.currentPlayerId, 'B', 'A 破产后应轮换至 B');
  assert.strictEqual(snap1.consecutiveDoubles, 0, '换人后连续双数计数必须清零');
  assert.strictEqual(snap1.mustRollAgain, false, '换人后再掷标记必须清零');

  // 轮到 B 行动：B 连续掷出 2 次双数
  engine.diceRoller.enqueueRoll(2, 2); // B 双数 #1
  engine.rollDice();
  if (engine.getTurnPhase() === 'AWAITING_BUY_DECISION') engine.passProperty();
  if (engine.getTurnPhase() === 'ACTIONS_ALLOWED') engine.endTurn();

  engine.diceRoller.enqueueRoll(3, 3); // B 双数 #2（若有污染会被误判为 #3 入狱）
  engine.rollDice();

  assert.strictEqual(b.inJail, false, 'B 仅掷出 2 次双数，绝不能被误判三连双数入狱');
  assert.strictEqual(engine.getSnapshot().consecutiveDoubles, 2);
});

// ========================================================
// 13. BUG-13: 拍卖中最高出价者弃权后不得错误得标
// ========================================================
runTest('BUG-13: 拍卖最高出价者弃权退出后，后续全员弃权应流拍，弃权者不得得标扣款', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'A', name: '玩家A' },
      { id: 'B', name: '玩家B' },
      { id: 'C', name: '玩家C' },
    ],
    { startingCash: 15_000_000, mandatoryAuction: true }
  );
  engine.start();

  // A 掷 6 点落在利马 (6: 无主地)，放弃购买触发公开拍卖
  engine.diceRoller.enqueueRoll(2, 4);
  engine.rollDice();
  engine.passProperty();

  assert.strictEqual(engine.getTurnPhase(), 'AUCTION');

  // A 出价 200,000
  engine.bidAuction(200_000);
  // B 出价 300,000
  engine.bidAuction(300_000);
  assert.strictEqual(engine.getAuctionState()?.highestBidderId, 'B');

  // B 主动弃权退出竞价
  (engine as unknown as { auctionState: { currentBidderId: string } }).auctionState.currentBidderId = 'B';
  engine.passAuction();

  // A 和 C 也全部弃权
  (engine as unknown as { auctionState: { currentBidderId: string } }).auctionState.currentBidderId = 'A';
  engine.passAuction();
  if (engine.getTurnPhase() === 'AUCTION') {
    (engine as unknown as { auctionState: { currentBidderId: string } }).auctionState.currentBidderId = 'C';
    engine.passAuction();
  }

  // 终局断言：地块 6 必须流拍（无主地），B 现金不被扣除
  const tile6 = engine.getTileRuntime(6);
  const b = engine.getPlayer('B')!;
  assert.strictEqual(tile6.ownerId, null, '已弃权的最高出价者不得得标，地块必须流拍');
  assert.strictEqual(b.cash, 15_000_000, '弃权者现金不得被扣除');
});

// ========================================================
// 14. BUG-14: 挂起移动在多债务队列清空后正确补执行
// ========================================================
runTest('BUG-14: 狱中强制保释挂起的移动在债务队列完全清空后统一执行，不丢失移动', () => {
  const engine = new MonopolyEngine(
    [
      { id: 'p1', name: '阿尔法' },
      { id: 'p2', name: '贝塔' },
    ],
    { startingCash: 10_000_000, bailCost: 500_000 }
  );
  engine.start();

  const p1 = engine.getPlayer('p1')!;
  engine.sendPlayerToJail(p1);
  p1.jailTurns = 2; // 第 3 回合将强制保释

  // p1 现金不足需抵押
  p1.cash = 100_000;
  p1.properties = [6];
  engine.getTileRuntime(6).ownerId = 'p1';

  // 掷出 4 点 (1+3)
  engine.diceRoller.enqueueRoll(1, 3);
  engine.rollDice();

  assert.strictEqual(engine.getTurnPhase(), 'BANKRUPTCY_CLEARING');

  // 人为在队列中塞入第二个债务以测试队列场景
  (engine as unknown as { debtQueue: unknown[] }).debtQueue.push({
    debtorId: 'p1',
    creditorId: 'BANK',
    amount: 100_000,
    source: 'TAX',
  });

  // p1 抵押利马获得 500,000 现金
  engine.mortgageProperty(6);
  assert.strictEqual(p1.cash, 600_000);

  // 结清保释金首笔债务
  engine.resolveDebt();
  assert.strictEqual(engine.getTurnPhase(), 'BANKRUPTCY_CLEARING', '第二笔债务进入清算');

  // 结清第二笔债务，队列清空
  engine.resolveDebt();

  // 关键断言：全部债务清空后，刚才保释的 4 步移动必须补执行！
  // 监狱 10 + 4 = 14 (伦敦)
  assert.strictEqual(p1.position, 14, '债务队列完全清空后，挂起的移动必须被完整补执行');
});

console.log('\n🎉 ALL Phase 2.5 Regression & Invariant Tests PASSED Successfully!\n');
