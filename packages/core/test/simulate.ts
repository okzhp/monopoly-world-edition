import {
  MonopolyEngine,
  getTile,
} from '../dist/index.js';
import type { GameEvent } from '../dist/index.js';

console.log('='.repeat(70));
console.log('🎲《大富翁·世界之旅》4人 25 回合实战推演模拟器（阶段二·资产运作增强版）');
console.log('='.repeat(70) + '\n');

const players = [
  { id: 'p1', name: '孙小美', isAI: true, color: '#FF4081' },
  { id: 'p2', name: '阿土伯', isAI: true, color: '#4CAF50' },
  { id: 'p3', name: '钱夫人', isAI: true, color: '#9C27B0' },
  { id: 'p4', name: '沙隆巴斯', isAI: true, color: '#FF9800' },
];

const engine = new MonopolyEngine(players, {
  playerCount: 4,
  startingCash: 15_000_000,
  salaryAmount: 2_000_000,
  doubleSalaryOnGo: true,
  freeParkingPool: true,
  mandatoryAuction: true,
  victoryCondition: 'MAX_TURNS',
  maxTurnLimit: 25,
});

// 监听游戏全局事件流并格式化打印
engine.on((e: GameEvent) => {
  const prefix = `[${e.type.padEnd(22)}]`;
  switch (e.type) {
    case 'GAME_START':
      console.log(`\n📢 ${prefix} ${e.message}\n`);
      break;
    case 'TURN_START':
      console.log(`👉 ${prefix} ${e.message}`);
      break;
    case 'DICE_ROLLED':
      console.log(`   🎲 ${e.message}`);
      break;
    case 'PLAYER_MOVE':
      console.log(`   🚶 ${e.message}`);
      break;
    case 'PASS_GO':
      console.log(`   💰 ${e.message}`);
      break;
    case 'PROPERTY_BOUGHT':
      console.log(`   🏠 ${e.message}`);
      break;
    case 'PROPERTY_PASSED':
      console.log(`   ⏭️ ${e.message}`);
      break;
    case 'HOUSE_BUILT':
      console.log(`   🏗️ ${e.message}`);
      break;
    case 'HOUSE_SOLD':
      console.log(`   🏚️ ${e.message}`);
      break;
    case 'PROPERTY_MORTGAGED':
      console.log(`   🏦 ${e.message}`);
      break;
    case 'PROPERTY_UNMORTGAGED':
      console.log(`   🔓 ${e.message}`);
      break;
    case 'AUCTION_START':
      console.log(`   📢 ${e.message}`);
      break;
    case 'AUCTION_BID':
      console.log(`   🏷️ ${e.message}`);
      break;
    case 'AUCTION_PASS':
      console.log(`   🏳️ ${e.message}`);
      break;
    case 'AUCTION_CONCLUDED':
      console.log(`   🔨 ${e.message}`);
      break;
    case 'DEBT_PENDING':
      console.log(`   ⚠️ ${e.message}`);
      break;
    case 'DEBT_RESOLVED':
      console.log(`   ✅ ${e.message}`);
      break;
    case 'RENT_PAID':
      console.log(`   💸 ${e.message}`);
      break;
    case 'TAX_PAID':
      console.log(`   🧾 ${e.message}`);
      break;
    case 'FREE_PARKING_COLLECTED':
      console.log(`   🎁 ${e.message}`);
      break;
    case 'CARD_DRAWN':
      console.log(`   🎴 ${e.message}`);
      break;
    case 'SENT_TO_JAIL':
      console.log(`   🚨 ${e.message}`);
      break;
    case 'OUT_OF_JAIL':
      console.log(`   🔓 ${e.message}`);
      break;
    case 'BANKRUPT':
      console.log(`   💥 ${e.message}`);
      break;
    case 'TURN_END':
      console.log(`   🏁 ${e.message}\n`);
      break;
    case 'GAME_OVER':
      console.log(`\n🏆 ${prefix} ${e.message}\n`);
      break;
  }
});

// 启动游戏引擎
engine.start();

let turnCount = 0;
const MAX_SAFETY_STEPS = 500;

while (!engine.isGameOver() && turnCount < MAX_SAFETY_STEPS) {
  turnCount++;
  const currentPlayer = engine.getCurrentPlayer();

  // 1. 若当前玩家在监狱服刑中
  if (currentPlayer.inJail && engine.getTurnPhase() === 'TURN_START') {
    if (currentPlayer.getOutOfJailCards > 0) {
      engine.useGetOutOfJailCard();
    } else if (currentPlayer.cash >= 2_000_000 && currentPlayer.jailTurns >= 1) {
      engine.payBail();
    }
  }

  // 2. 掷骰子阶段
  if (engine.getTurnPhase() === 'TURN_START') {
    engine.rollDice();
  }

  // 3. 处于买地决策阶段
  if (engine.getTurnPhase() === 'AWAITING_BUY_DECISION') {
    const tileDef = getTile(currentPlayer.position);
    const price = tileDef.price ?? 0;
    // 简易 AI 策略：若买下后手中现金依然 >= 200 万安全储备金，则购买；否则放弃
    if (currentPlayer.cash - price >= 2_000_000) {
      engine.buyProperty();
    } else {
      engine.passProperty();
    }
  }

  // 4. 公开拍卖阶段 (AUCTION)
  while (engine.getTurnPhase() === 'AUCTION') {
    const auction = engine.getAuctionState();
    if (!auction) break;

    const currentBidder = engine.getPlayer(auction.currentBidderId);
    if (!currentBidder) break;

    const tileDef = getTile(auction.tileId);
    const origPrice = tileDef.price ?? 1_000_000;
    const minBid = auction.highestBid === 0 ? auction.minIncrement : auction.highestBid + auction.minIncrement;

    // AI 竞拍策略：只要出价不超过原价 80%，且手上现金在扣除竞价后留有 150 万，就加价；否则放弃
    if (minBid <= origPrice * 0.8 && currentBidder.cash - minBid >= 1_500_000) {
      engine.bidAuction(minBid);
    } else {
      engine.passAuction();
    }
  }

  // 5. 债务清算阶段 (BANKRUPTCY_CLEARING)
  while (engine.getTurnPhase() === 'BANKRUPTCY_CLEARING') {
    const debt = engine.getDebtState();
    if (!debt) break;
    const debtor = engine.getPlayer(debt.debtorId);
    if (!debtor) break;

    // A. 尝试拆卖名下房屋换取现金
    let soldAnyHouse = false;
    for (const propId of debtor.properties) {
      if (engine.canSellHouse(debtor.id, propId).success) {
        engine.sellHouse(propId);
        soldAnyHouse = true;
        break; // 每次拆一栋再检查
      }
    }

    if (debtor.cash >= debt.amount) {
      engine.resolveDebt();
      break;
    }

    if (soldAnyHouse) {
      continue;
    }

    // B. 若无房可拆，尝试抵押未抵押的地产筹集现金
    let mortgagedAny = false;
    for (const propId of debtor.properties) {
      if (engine.canMortgageProperty(debtor.id, propId).success) {
        engine.mortgageProperty(propId);
        mortgagedAny = true;
        break;
      }
    }

    if (debtor.cash >= debt.amount) {
      engine.resolveDebt();
      break;
    }

    if (mortgagedAny) {
      continue;
    }

    // C. 若既无房可拆、又无可抵押地块，现金仍不足，宣告破产
    engine.bankrupt();
    break;
  }

  // 6. 自由行动管理阶段 (ACTIONS_ALLOWED)
  if (engine.getTurnPhase() === 'ACTIONS_ALLOWED') {
    const activePlayer = engine.getCurrentPlayer();

    // AI 房产升级策略：只要现金 > 400 万，扫描名下地产，若集齐同色组则自动均匀加盖
    if (activePlayer.cash > 4_000_000) {
      for (const propId of activePlayer.properties) {
        const canBuild = engine.canBuildHouse(activePlayer.id, propId);
        if (canBuild.success) {
          engine.buildHouse(propId);
          break; // 每回合最多加盖一次，稳健发展
        }
      }
    }

    // AI 赎回策略：若现金充裕 (> 600 万)，优先赎回已抵押的地产
    if (activePlayer.cash > 6_000_000) {
      for (const propId of activePlayer.properties) {
        const canUn = engine.canUnmortgageProperty(activePlayer.id, propId);
        if (canUn.success) {
          engine.unmortgageProperty(propId);
          break;
        }
      }
    }

    // 结束本回合
    if (engine.getTurnPhase() === 'ACTIONS_ALLOWED') {
      engine.endTurn();
    }
  }

  // 若回合轮数超过 25 轮则结束
  if (engine.getCurrentRound() > 25) {
    break;
  }
}

// 输出最终资产结算报告
console.log('='.repeat(70));
console.log('📊 25 回合推演完毕 - 终局资产结算排行榜');
console.log('='.repeat(70));

const allPlayers = engine.getAllPlayers();
const ranking = [...allPlayers].sort((a, b) => {
  return engine.calculateTotalAsset(b) - engine.calculateTotalAsset(a);
});

console.log('| 排名 | 玩家姓名 | 现金余额       | 名下地契数 | 总资产估值     | 状态   |');
console.log('| :--- | :------- | :------------- | :--------- | :------------- | :----- |');

ranking.forEach((p, idx) => {
  const asset = engine.calculateTotalAsset(p);
  const status = p.isBankrupt ? '❌ 破产' : p.inJail ? '⛓️ 服刑' : '✅ 正常';
  const cashStr = `¥${(p.cash / 10_000).toLocaleString()}万`.padEnd(12);
  const assetStr = `¥${(asset / 10_000).toLocaleString()}万`.padEnd(12);
  const propCount = `${p.properties.length} 块`.padEnd(8);
  console.log(`| 第${idx + 1}名 | ${p.name.padEnd(6)} | ${cashStr} | ${propCount} | ${assetStr} | ${status} |`);
});

console.log('\n🌟 各玩家名下产业与建筑详情：');
for (const p of ranking) {
  if (p.properties.length === 0) {
    console.log(`- ${p.name}: 无任何房产`);
  } else {
    const propDetails = p.properties.map((id) => {
      const tile = getTile(id);
      const runtime = engine.getTileRuntime(id);
      const houseStr = runtime.houses === 5 ? ' (🏨地标大厦)' : runtime.houses > 0 ? ` (${runtime.houses}栋房)` : '';
      const mortgagedStr = runtime.isMortgaged ? ' [已抵押]' : '';
      return `${tile.name}${houseStr}${mortgagedStr}`;
    }).join('、');
    console.log(`- ${p.name} (${p.properties.length}处): ${propDetails}`);
  }
}

console.log(`\n🎁 免费停车场累计剩余奖池: ¥${(engine.getFreeParkingPool() / 10_000).toLocaleString()}万`);
console.log('='.repeat(70));
