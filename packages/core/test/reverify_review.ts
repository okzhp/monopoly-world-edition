import { MonopolyEngine } from '../dist/index.js';
import type { EngineInitPlayer } from '../dist/index.js';

/**
 * 阶段 2.5 修复后的复核性复现脚本（审查复检用，非正式单测）
 */

function makePlayers(): EngineInitPlayer[] {
  return [
    { id: 'A', name: '玩家A' },
    { id: 'B', name: '玩家B' },
    { id: 'C', name: '玩家C' },
  ];
}

function newEngine(config: any = {}): MonopolyEngine {
  return new MonopolyEngine(makePlayers(), config);
}

// ============================================================
// 复检 1：BUG-01 PAY_TO_PLAYERS 资金守恒
// ============================================================
function checkBug01() {
  const engine = newEngine();
  engine.start();
  const a = engine.getPlayer('A')!;
  const b = engine.getPlayer('B')!;
  const c = engine.getPlayer('C')!;
  const before = a.cash + b.cash + c.cash;

  const totalPay = 500_000 * 2;
  (engine as any).chargePlayerMoney(a, totalPay, 'PLAYERS', 'CARD');

  const after = a.cash + b.cash + c.cash;
  console.log(`[BUG-01] 转账前总现金 ${before}，转账后 ${after}，B=${b.cash}，C=${c.cash}`);
  console.log(before === after ? '  ✅ 守恒 OK（修复生效）' : '  ❌ 资金蒸发/凭空产生！');
}

// ============================================================
// 复检 2：BUG-07 狱中第 3 回合强制保释 -> 资不抵债 -> 破产路径
// ============================================================
function checkBug07() {
  const engine = newEngine({ bailCost: 999_000_000 });
  engine.start();
  const a = engine.getPlayer('A')!;
  (engine as any).sendPlayerToJail(a);
  (engine as any).currentPlayerIndex = 0;
  (engine as any).turnPhase = 'TURN_START';

  engine.diceRoller.enqueueRoll(1, 2);
  engine.rollDice();
  console.log(`[BUG-07] 第1掷后阶段=${engine.getTurnPhase()}，jailTurns=${a.jailTurns}`);
  (engine as any).turnPhase = 'TURN_START'; // 直接模拟回到 A 的回合（避免轮换玩家）

  engine.diceRoller.enqueueRoll(2, 3);
  engine.rollDice();
  console.log(`[BUG-07] 第2掷后阶段=${engine.getTurnPhase()}，jailTurns=${a.jailTurns}`);
  (engine as any).turnPhase = 'TURN_START';

  engine.diceRoller.enqueueRoll(1, 3); // 第3掷，仍非双数 -> 强制保释
  engine.rollDice();
  console.log(`[BUG-07] 第3掷后阶段=${engine.getTurnPhase()}，A位置=${a.position}，A破产=${a.isBankrupt}`);
  const s = engine.getSnapshot();
  console.log(`  挂起移动 pendingMove = ${JSON.stringify((engine as any).pendingMoveAfterDebtClear)}`);
  console.log(`  当前玩家=${s.currentPlayerId}（破产换人正常）`);
}

// ============================================================
// 复检 3：BUG-07 正向路径 —— 保释金付得起、但有挂起债务场景
// ============================================================
function checkBug07b() {
  // 保释金 5,000,000：现金不足但可抵押自救（A 有一块地）
  const engine = newEngine({ bailCost: 5_000_000 });
  engine.start();
  const a = engine.getPlayer('A')!;
  (engine as any).sendPlayerToJail(a);
  // 给 A 一块无房地产（新加坡 39）
  (engine as any).tiles[39].ownerId = 'A';
  a.properties.push(39);
  a.cash = 1_000_000;
  (engine as any).turnPhase = 'TURN_START';

  (engine as any).turnPhase = 'TURN_START';
  engine.diceRoller.enqueueRoll(1, 2);
  engine.rollDice();
  (engine as any).turnPhase = 'TURN_START';
  engine.diceRoller.enqueueRoll(1, 2);
  engine.rollDice();
  (engine as any).turnPhase = 'TURN_START';
  engine.diceRoller.enqueueRoll(1, 3); // 4 步
  engine.rollDice();

  console.log(`[BUG-07b] 第3掷后阶段=${engine.getTurnPhase()}，A位置=${a.position}（监狱10），现金=${a.cash}`);
  if (engine.getTurnPhase() === 'BANKRUPTCY_CLEARING') {
    console.log('  ✅ 进入债务清算，A 抵押新加坡筹资...');
    engine.mortgageProperty(39); // 得 2,000,000，现金 3,000,000 仍不够
    a.cash += 3_000_000; // 测试捷径：补足现金（模拟再抵押其他资产）
    const r = engine.resolveDebt();
    console.log(`  resolveDebt: ${r.success}，A位置=${a.position}（应为 10+4=14 伦敦），阶段=${engine.getTurnPhase()}`);
    console.log(a.position === 14 ? '  ✅ 补移动正确执行（BUG-07 修复生效）' : '  ❌ 移动丢失！');
  }
}

// ============================================================
// 新问题 1：双数计数在「掷双数 -> 落地 -> 破产换人」时污染下家
// ============================================================
function checkDoubleCarryover() {
  const engine = newEngine();
  engine.start();
  const a = engine.getPlayer('A')!;
  const b = engine.getPlayer('B')!;

  // B 拥有 12 号公用设施，A 现金极少
  (engine as any).tiles[12].ownerId = 'B';
  a.cash = 100;

  engine.diceRoller.enqueueRoll(6, 6); // 双数，12 步 -> 落 12 号，租金 480,000 -> A 破产
  engine.rollDice();

  const s = engine.getSnapshot();
  console.log(`[新问题1] A破产=${a.isBankrupt}，B现金=${b.cash}（应收 A 的 100）`);
  console.log(`  破产换人后：当前玩家=${s.currentPlayerId}，consecutiveDoubles=${s.consecutiveDoubles}，mustRollAgain=${s.mustRollAgain}`);

  // 让下一位玩家 B 连续掷两次双数，验证第三次双数误判
  (engine as any).turnPhase = 'TURN_START';
  engine.diceRoller.enqueueRoll(2, 2);
  engine.rollDice(); // B 双数#1（被污染为 #2）
  if (engine.getTurnPhase() === 'ACTIONS_ALLOWED' || engine.getTurnPhase() === 'AWAITING_BUY_DECISION') {
    if (engine.getTurnPhase() === 'AWAITING_BUY_DECISION') engine.buyProperty();
    (engine as any).turnPhase = 'ACTIONS_ALLOWED';
    engine.endTurn(); // 双数再掷
  }
  engine.diceRoller.enqueueRoll(3, 3);
  engine.rollDice(); // B 双数#2（被误判为 #3 -> 直接入狱？）
  const s2 = engine.getSnapshot();
  console.log(`  B 第二次掷双数后：inJail=${b.inJail}，consecutiveDoubles=${s2.consecutiveDoubles}`);
  if (b.inJail) {
    console.log('  ❌ B 仅掷出 2 次双数即被误判“三连双数”入狱 —— 双数计数跨玩家污染实锤！');
  } else {
    console.log('  ✅ 未被误判');
  }
}

// ============================================================
// 新问题 2：拍卖中最高出价者弃权后，剩余全员弃权时错误得标
// ============================================================
function checkAuctionDroppedBidderWins() {
  const engine = newEngine();
  engine.start();

  engine.diceRoller.enqueueRoll(2, 4); // 6 -> 利马（无主地）
  engine.rollDice();
  engine.passProperty(); // 强制拍卖（默认 mandatoryAuction=true）

  const st = engine.getAuctionState()!;
  console.log(`[新问题2] 拍卖开始，当前叫价人=${st.currentBidderId}，活跃=${st.activeBidderIds.join(',')}`);

  // A 出价 200,000（A 是起始叫价人）
  engine.bidAuction(200_000);
  let st2 = engine.getAuctionState()!;
  console.log(`  A 出价后：highestBidder=${st2.highestBidderId}，下一叫价人=${st2.currentBidderId}`);

  // 轮到 B：出价 300,000
  if (st2.currentBidderId !== 'B') (engine as any).auctionState.currentBidderId = 'B';
  engine.bidAuction(300_000);
  st2 = engine.getAuctionState()!;
  console.log(`  B 出价后：highestBidder=${st2.highestBidderId}，下一叫价人=${st2.currentBidderId}，活跃=${st2.activeBidderIds.join(',')}`);

  // B 弃权（不合理但接口允许）
  (engine as any).auctionState.currentBidderId = 'B';
  engine.passAuction();
  st2 = engine.getAuctionState()!;
  console.log(`  B 弃权后：活跃=${st2.activeBidderIds.join(',')}（B 已退出但仍是最高出价者）`);

  // A、C 依次全部弃权 -> 活跃清空 -> conclude
  (engine as any).auctionState.currentBidderId = 'A';
  engine.passAuction();
  const st3 = engine.getAuctionState();
  if (st3) {
    (engine as any).auctionState.currentBidderId = 'C';
    engine.passAuction();
  }

  const tile = engine.getTileRuntime(6);
  const b = engine.getPlayer('B')!;
  console.log(`  最终地块6归属=${tile.ownerId}，B现金=${b.cash}`);
  if (tile.ownerId === 'B') {
    console.log('  ❌ 已弃权的 B 依然以 300,000 得标并扣款 —— concludeAuction 未校验得标者是否仍在活跃列表！');
  } else {
    console.log('  ✅ 流拍或归属正确');
  }
}

// ============================================================
// 新问题 3：resolveDebt 债务队列分支丢弃挂起移动（静态路径确认）
// ============================================================
function checkPendingMoveLostWithQueue() {
  console.log('[新问题3] resolveDebt 中 debtQueue 非空分支不执行 pendingMoveAfterDebtClear —— 见代码 1719-1745 行，静态审查结论');
}

checkBug01();
console.log('---');
checkBug07();
checkBug07b();
console.log('---');
checkDoubleCarryover();
console.log('---');
checkAuctionDroppedBidderWins();
checkPendingMoveLostWithQueue();
console.log('\n复核脚本执行完毕');
