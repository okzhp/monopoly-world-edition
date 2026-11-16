import {
  MonopolyEngine,
  getTile,
} from '../dist/index.js';
import type { GameEvent } from '../dist/index.js';

console.log('='.repeat(70));
console.log('🎲《大富翁·世界之旅》4人 20 回合虚拟玩家实战推演模拟器');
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
  victoryCondition: 'MAX_TURNS',
  maxTurnLimit: 20,
});

// 监听游戏全局事件流并格式化打印
engine.on((e: GameEvent) => {
  const prefix = `[${e.type.padEnd(20)}]`;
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
const MAX_SAFETY_TURNS = 200;

while (!engine.isGameOver() && turnCount < MAX_SAFETY_TURNS) {
  turnCount++;
  const currentPlayer = engine.getCurrentPlayer();

  // 若当前玩家在监狱
  if (currentPlayer.inJail) {
    if (currentPlayer.getOutOfJailCards > 0) {
      engine.useGetOutOfJailCard();
    } else if (currentPlayer.cash >= 2_000_000 && currentPlayer.jailTurns >= 1) {
      engine.payBail();
    }
  }

  // 掷骰子
  engine.rollDice();

  // 处于买地决策阶段
  while (engine.getTurnPhase() === 'AWAITING_BUY_DECISION') {
    const tileDef = getTile(currentPlayer.position);
    const price = tileDef.price ?? 0;
    // 简易 AI 决策：若买下后手中现金依然 >= 200 万安全储备金，则购买
    if (currentPlayer.cash - price >= 2_000_000) {
      engine.buyProperty();
    } else {
      engine.passProperty();
    }
  }

  // 结束回合
  if (engine.getTurnPhase() === 'ACTIONS_ALLOWED') {
    engine.endTurn();
  }

  // 如果达到 20 轮，检查游戏结束
  if (engine.getCurrentRound() > 20) {
    break;
  }
}

// 输出最终资产结算报告
console.log('='.repeat(70));
console.log('📊 20 回合推演完毕 - 终局资产结算排行榜');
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

console.log('\n🌟 各玩家名下产业详情：');
for (const p of ranking) {
  if (p.properties.length === 0) {
    console.log(`- ${p.name}: 无任何房产`);
  } else {
    const propNames = p.properties.map((id) => `${getTile(id).name}(${getTile(id).price! / 10_000}万)`).join('、');
    console.log(`- ${p.name} (${p.properties.length}处): ${propNames}`);
  }
}

console.log(`\n🎁 免费停车场累计剩余奖池: ¥${(engine.getFreeParkingPool() / 10_000).toLocaleString()}万`);
console.log('='.repeat(70));
