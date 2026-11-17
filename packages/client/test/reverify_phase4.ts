import assert from 'node:assert';
import { MonopolyEngine } from '@monopoly/core';

/**
 * 阶段四交易系统复审专项复现脚本（审查复检用）
 * 聚焦交易 FSM 的并发竞态、越权调用与资产守恒边界
 */

console.log('🧪 Phase 4 Trading 复审复现脚本...\n');

function mkEngine(config: any = {}, players: any[] = [
  { id: 'p1', name: '玩家1', isAI: false },
  { id: 'p2', name: '玩家2', isAI: false },
  { id: 'p3', name: '玩家3', isAI: false },
]) {
  const engine = new MonopolyEngine(players, config);
  engine.start();
  return engine;
}

function toActions(engine: MonopolyEngine) {
  (engine as any).turnPhase = 'ACTIONS_ALLOWED';
}

// ============================================================
// A. 竞态复现：交易 PENDING 期间，第三方玩家（非交易双方）能否调用 acceptTrade？
// acceptTrade 没有校验调用者身份 —— 但这是本地热座模式，任何 UI 操作都来自"当前人类"。
// 风险场景：p1 向 p2 发起交易，AI/误操作让 p3 界面调用 acceptTrade -> 交割仍然执行
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  p1.properties.push(1);
  (engine as any).tiles[1].ownerId = 'p1';
  toActions(engine);

  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 1_000_000,
  });

  // 关键点：引擎没有任何"调用者身份"概念（无参数）。任何人调 acceptTrade 都会执行交割。
  // 在热座模式下当前 UI 只有 receiver/sender 视图弹窗，所以实际暴露面有限。
  // 复现：直接调用（模拟 p3 视图误触或脚本注入）
  const res = engine.acceptTrade();
  console.log(`  [A] 交易双方之外的调用者触发 acceptTrade: success=${res.success}，地块1归属=${(engine as any).tiles[1].ownerId}`);
  // 若 success=true，说明引擎层不做身份校验（联机阶段必须由服务器仲裁调用者身份）
}

// ============================================================
// B. 竞态复现：p1 发起交易 PENDING 中，p1 能否在同回合先建房/抵押再 accept？
// 交割时 acceptTrade 重新复核资金，但复核 canOfferPropertyForTrade 不校验"现金是否被建房耗尽"以外的状态变化
// 场景：p1 提议出资 500 万 -> 之后 p1 建房花掉 400 万（现金剩 6,00万->…）-> p2 accept -> 现金复核拦截？
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;

  // p1 拥有棕色组完整两块（可建房）
  p1.properties.push(1, 3);
  (engine as any).tiles[1].ownerId = 'p1';
  (engine as any).tiles[3].ownerId = 'p1';
  toActions(engine);

  // p1 提议：出资 800 万换 p2 的 200 万（净送 600 万给对方？反向：offered 800 requested 200）
  const prop = engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [],
    offeredCash: 8_000_000,
    requestedPropertyIds: [],
    requestedCash: 0,
  });
  assert.strictEqual(prop.success, true);

  // 提议后 p1 建房花掉 100 万*2（现金 10,000,000 -> 8,000,000... 实际建筑成本按数据）
  const build1 = engine.buildHouse(1);
  console.log(`  [B] PENDING 期间 p1 建房: success=${build1.success}，p1 现金=${p1.cash}（提议出资 8,000,000）`);

  // p2 接受 -> 引擎复核 sender.cash >= 8,000,000？
  const acc = engine.acceptTrade();
  console.log(`  [B] p2 接受交割: success=${acc.success}，msg="${acc.message.slice(0, 40)}"`);
  if (!acc.success) {
    console.log('      ✅ 复核拦截生效：提议后状态变化导致现金不足时交割被拒绝');
  } else {
    console.log(`      p1 现金=${p1.cash}，p2 现金=${p2.cash}（若为负数则为严重缺陷！）`);
    assert.ok(p1.cash >= 0, '现金不能为负！');
  }
}

// ============================================================
// C. 边界复现：还价 counterTrade 后原提议是否彻底失效？
// 原提议 status='COUNTERED'，activeTrade 换新。原 sender 现在是 receiver，
// 但引擎不校验 endTurn 时只清 activeTrade —— 检查 COUNTERED 的旧提议没有残留引用
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  p1.properties.push(1);
  (engine as any).tiles[1].ownerId = 'p1';
  toActions(engine);

  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 1_000_000,
  });

  // p2 还价
  const counter = engine.counterTrade({
    offeredPropertyIds: [],
    offeredCash: 400_000,
    requestedPropertyIds: [1],
    requestedCash: 0,
  });
  assert.strictEqual(counter.success, true);
  const active = engine.getActiveTrade()!;
  assert.strictEqual(active.senderId, 'p2');

  // 此时若 p1（现在是 receiver）调用 rejectTrade —— 拒绝的是还价新提议，正常
  const rej = engine.rejectTrade();
  console.log(`  [C] 还价后被拒: success=${rej.success}，activeTrade=${engine.getActiveTrade()}（应为 null）`);

  // 双方资产应无任何变化（提议均未成交）
  assert.strictEqual(p1.cash, 10_000_000);
  assert.strictEqual(p2.cash, 10_000_000);
  assert.ok(p1.properties.includes(1));
  console.log('  [C] ✅ 未成交的提议链（原始+还价）不产生任何资产变动');
}

// ============================================================
// D. 守恒复现：交易交割后全场总现金守恒
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  p1.properties.push(1);
  (engine as any).tiles[1].ownerId = 'p1';
  toActions(engine);

  const before = engine.getAllPlayers().reduce((s, p) => s + p.cash, 0);
  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 2_500_000,
    requestedPropertyIds: [],
    requestedCash: 1_200_000,
  });
  engine.acceptTrade();
  const after = engine.getAllPlayers().reduce((s, p) => s + p.cash, 0);
  console.log(`  [D] 交割前后总现金: ${before} -> ${after} ${before === after ? '✅ 守恒' : '❌ 不守恒！'}`);
  assert.strictEqual(before, after);
  // 地契计数
  assert.strictEqual((engine as any).tiles[1].ownerId, 'p2');
}

// ============================================================
// E. 竞态复现：抵押地契交易后，接收方的 calculateTotalAsset 是否正确计入净权益
// （BUG-03 修复的延伸验证：过户后归属变化不影响净权益公式）
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  p1.properties.push(1); // 开罗 600,000，抵押值 300,000
  (engine as any).tiles[1].ownerId = 'p1';
  (engine as any).tiles[1].isMortgaged = true;
  toActions(engine);

  const p2AssetBefore = engine.calculateTotalAsset(p2);
  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 100_000,
  });
  engine.acceptTrade();
  const p2AssetAfter = engine.calculateTotalAsset(p2);
  // p2 花 100,000 现金 + 获得净权益 300,000（600,000-300,000）
  console.log(`  [E] p2 资产: ${p2AssetBefore} -> ${p2AssetAfter}（差 ${p2AssetAfter - p2AssetBefore}，应为 +200,000）`);
  assert.strictEqual(p2AssetAfter - p2AssetBefore, 200_000);
  console.log('  [E] ✅ 抵押地契过户后净资产按净权益正确计算');
}

// ============================================================
// F. 撤销复现：交易 PENDING 中发起方 endTurn -> 提议自动撤销；接收方下一回合能否仍 accept？
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 });
  const p1 = engine.getPlayer('p1')!;
  const p2 = engine.getPlayer('p2')!;
  p1.properties.push(1);
  (engine as any).tiles[1].ownerId = 'p1';
  toActions(engine);

  engine.proposeTrade({
    receiverId: 'p2',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 500_000,
  });

  // 发起方结束回合
  engine.endTurn();

  // 现在轮到 p2。此时还有 pending trade 吗？
  const trade = engine.getActiveTrade();
  console.log(`  [F] 发起方 endTurn 后 activeTrade=${trade ? '仍存在(❌)' : '已撤销(✅)'}`);
  assert.strictEqual(trade, null);

  // p2 若此时尝试 accept（如 UI 缓存了旧提议）
  const acc = engine.acceptTrade();
  console.log(`  [F] 撤销后 acceptTrade: success=${acc.success}（应失败）`);
  assert.strictEqual(acc.success, false);
  assert.strictEqual((engine as any).tiles[1].ownerId, 'p1');
  console.log('  [F] ✅ 回合结束撤销后无法再交割，资产安全');
}

// ============================================================
// G. AI 交易竞态复现：AI 是 receiver 时 App AI 循环触发 handleAITradeResponse。
// 若 sender 是人类且 AI 还价 counterTrade 成功 -> activeTrade 新提议 sender=AI, receiver=人类。
// 检查此时 App AI 循环是否停止（receiver 不再是 AI）且人类获得新提议视图
// ============================================================
{
  const engine = mkEngine({ startingCash: 10_000_000 }, [
    { id: 'h1', name: '人类', isAI: false },
    { id: 'a1', name: 'AI', isAI: true },
    { id: 'a2', name: 'AI2', isAI: true },
  ]);
  const human = engine.getPlayer('h1')!;
  const ai = engine.getPlayer('a1')!;
  human.properties.push(1);
  (engine as any).tiles[1].ownerId = 'h1';
  toActions(engine);

  // 人类向 AI 提议：用地块1 换 AI 100 万（价值大致对等略亏 -> AI 应还价或拒绝）
  engine.proposeTrade({
    receiverId: 'a1',
    offeredPropertyIds: [1],
    offeredCash: 0,
    requestedPropertyIds: [],
    requestedCash: 1_000_000,
  });

  // 模拟 App AI 循环调 LocalAIAgent.executeStep
  // @ts-ignore 直接 import client AI
  const { LocalAIAgent } = await import('../src/ai/LocalAI.ts');
  LocalAIAgent.executeStep(engine);

  const t = engine.getActiveTrade();
  if (t) {
    console.log(`  [G] AI 响应后: 新提议 sender=${t.senderId}, receiver=${t.receiverId}, 状态=${t.status}`);
    if (t.senderId === 'a1' && t.receiverId === 'h1') {
      console.log('     ✅ AI 还价后角色对调，等待人类审阅（App AI 循环将停止，因 receiver 是人类）');
      // 人类拒绝
      const rej = engine.rejectTrade();
      assert.strictEqual(rej.success, true);
    }
  } else {
    console.log('  [G] AI 直接拒绝了提议（合理行为之一）');
  }
  // 无论如何资产不变
  assert.strictEqual(human.cash, 10_000_000);
  assert.strictEqual((engine as any).tiles[1].ownerId, 'h1');
  console.log('  [G] ✅ 人类资产未受 AI 拒绝/还价影响');
}

console.log('\n🎉 Phase 4 复审复现脚本执行完毕\n');
