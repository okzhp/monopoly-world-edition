import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MonopolyEngine,
  GameStateSnapshot,
  GameEvent,
  GameConfig,
  PlayerState,
  getTile,
} from '@monopoly/core';
import { BoardCanvas } from './components/BoardCanvas.js';
import { DiceView } from './components/DiceView.js';
import { PlayerCard } from './components/PlayerCard.js';
import { BuyDecisionModal } from './components/BuyDecisionModal.js';
import { AuctionModal } from './components/AuctionModal.js';
import { DebtModal } from './components/DebtModal.js';
import { PropertyModal } from './components/PropertyModal.js';
import { TradeModal } from './components/TradeModal.js';
import { GameHeader } from './components/GameHeader.js';
import { EventLog } from './components/EventLog.js';
import { GameSetupModal } from './components/GameSetupModal.js';
import { GameOverModal } from './components/GameOverModal.js';
import { LocalAIAgent } from './ai/LocalAI.js';
import { PlayerSetupConfig, GameSpeed } from './types/client.js';
import { soundFx } from './utils/audio.js';

const INITIAL_PLAYERS: PlayerSetupConfig[] = [
  { id: 'p1', name: '玩家 1 (人类)', isAI: false, color: '#ef4444' },
  { id: 'p2', name: '电脑 2 (AI)', isAI: true, color: '#3b82f6' },
  { id: 'p3', name: '电脑 3 (AI)', isAI: true, color: '#10b981' },
  { id: 'p4', name: '电脑 4 (AI)', isAI: true, color: '#f59e0b' },
];

export const App: React.FC = () => {
  const [engine, setEngine] = useState<MonopolyEngine>(() => {
    const eng = new MonopolyEngine(INITIAL_PLAYERS);
    eng.start();
    return eng;
  });

  const [snapshot, setSnapshot] = useState<GameStateSnapshot>(() => engine.getSnapshot());
  const [events, setEvents] = useState<GameEvent[]>(() => [...engine.getEventHistory()]);
  const [selectedTileId, setSelectedTileId] = useState<number | null>(null);
  const [showLogs, setShowLogs] = useState<boolean>(false);
  const [showSetup, setShowSetup] = useState<boolean>(false);
  const [showTradeModal, setShowTradeModal] = useState<boolean>(false);
  const [tradeTargetPlayerId, setTradeTargetPlayerId] = useState<string | undefined>(undefined);
  const [speed, setSpeed] = useState<GameSpeed>(1.0);
  const [toast, setToast] = useState<{ message: string; type: 'error' | 'info' | 'success' } | null>(null);

  const showToast = useCallback((message: string, type: 'error' | 'info' | 'success' = 'error') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  }, []);

  const aiTimerRef = useRef<NodeJS.Timeout | null>(null);

  // 绑定引擎事件与状态同步
  const syncSnapshot = useCallback(() => {
    setSnapshot(engine.getSnapshot());
    setEvents([...engine.getEventHistory()]);
  }, [engine]);

  useEffect(() => {
    const unsub = engine.on((ev) => {
      setEvents((prev) => [...prev, ev]);
      setSnapshot(engine.getSnapshot());

      // 自动播放对应音效
      if (ev.type === 'PROPERTY_BOUGHT') soundFx.playBuy();
      else if (ev.type === 'RENT_PAID' || ev.type === 'PASS_GO' || ev.type === 'FREE_PARKING_COLLECTED') {
        soundFx.playCash();
      } else if (ev.type === 'SENT_TO_JAIL') {
        soundFx.playJail();
      }
    });

    return () => unsub();
  }, [engine]);

  // AI 驱动主循环
  useEffect(() => {
    if (aiTimerRef.current) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }

    if (snapshot.isGameOver) return;

    // 检查是否需要 AI 执行决策
    const phase = snapshot.turnPhase;
    let shouldRunAI = false;

    if (snapshot.activeTrade && snapshot.activeTrade.status === 'PENDING') {
      const receiver = snapshot.players.find((p) => p.id === snapshot.activeTrade!.receiverId);
      if (receiver?.isAI) shouldRunAI = true;
    } else if (phase === 'AUCTION') {
      const auction = snapshot.auction;
      if (auction) {
        const bidder = snapshot.players.find((p) => p.id === auction.currentBidderId);
        if (bidder?.isAI) shouldRunAI = true;
      }
    } else if (phase === 'BANKRUPTCY_CLEARING') {
      const debt = snapshot.pendingDebt;
      if (debt) {
        const debtor = snapshot.players.find((p) => p.id === debt.debtorId);
        if (debtor?.isAI) shouldRunAI = true;
      }
    } else {
      const currentP = snapshot.players.find((p) => p.id === snapshot.currentPlayerId);
      if (currentP?.isAI) {
        shouldRunAI = true;
      }
    }

    if (shouldRunAI) {
      const delay = speed === 0.3 ? 80 : Math.round(750 / speed);
      aiTimerRef.current = setTimeout(() => {
        LocalAIAgent.executeStep(engine);
        syncSnapshot();
      }, delay);
    }

    return () => {
      if (aiTimerRef.current) {
        clearTimeout(aiTimerRef.current);
      }
    };
  }, [snapshot, engine, speed, syncSnapshot]);

  // 操作处理函数
  const handleRollDice = () => {
    try {
      engine.rollDice();
      syncSnapshot();
    } catch (e: any) {
      showToast(e.message || '掷骰失败', 'error');
    }
  };

  const handlePayBail = () => {
    const success = engine.payBail();
    if (!success) {
      showToast('缴纳保释金失败（现金不足或不在狱中）', 'error');
    }
    syncSnapshot();
  };

  const handleUseJailCard = () => {
    const success = engine.useGetOutOfJailCard();
    if (!success) {
      showToast('使用出狱卡失败（无有效出狱卡或不在狱中）', 'error');
    }
    syncSnapshot();
  };

  const handleBuyProperty = () => {
    const success = engine.buyProperty();
    if (!success) {
      showToast('购买地产失败（现金不足或已处于非购买阶段）', 'error');
    }
    syncSnapshot();
  };

  const handlePassProperty = () => {
    engine.passProperty();
    syncSnapshot();
  };

  const handleAuctionBid = (amount: number) => {
    const res = engine.bidAuction(amount);
    if (!res.success) {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleAuctionPass = () => {
    const res = engine.passAuction();
    if (!res.success) {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleBuildHouse = (tileId: number) => {
    const res = engine.buildHouse(tileId);
    if (res.success) {
      soundFx.playBuy();
    } else {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleSellHouse = (tileId: number) => {
    const res = engine.sellHouse(tileId);
    if (res.success) {
      soundFx.playCash();
    } else {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleMortgage = (tileId: number) => {
    const res = engine.mortgageProperty(tileId);
    if (res.success) {
      soundFx.playCash();
    } else {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleUnmortgage = (tileId: number) => {
    const res = engine.unmortgageProperty(tileId);
    if (res.success) {
      soundFx.playCash();
    } else {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleResolveDebt = () => {
    const res = engine.resolveDebt();
    if (res.success) {
      soundFx.playCash();
      showToast('债务清偿完毕！', 'success');
    } else {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleBankrupt = () => {
    const res = engine.bankrupt();
    if (res.success) {
      showToast('已宣告破产清算并退出对局', 'info');
    } else {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleEndTurn = () => {
    engine.endTurn();
    syncSnapshot();
  };

  // 交易处理函数
  const handleProposeTrade = (proposalData: {
    receiverId: string;
    offeredPropertyIds: number[];
    offeredCash: number;
    requestedPropertyIds: number[];
    requestedCash: number;
  }) => {
    const res = engine.proposeTrade(proposalData);
    if (res.success) {
      soundFx.playBuy();
      showToast('交易提议已发出，等待对方响应...', 'info');
    } else {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleAcceptTrade = () => {
    const res = engine.acceptTrade();
    if (res.success) {
      soundFx.playCash();
      showToast('交易达成！资产已完成交割。', 'success');
    } else {
      showToast(res.message, 'error');
    }
    setShowTradeModal(false);
    syncSnapshot();
  };

  const handleRejectTrade = () => {
    const res = engine.rejectTrade();
    if (res.success) {
      showToast('已拒绝该交易提议。', 'info');
    } else {
      showToast(res.message, 'error');
    }
    setShowTradeModal(false);
    syncSnapshot();
  };

  const handleCounterTrade = (counterData: {
    offeredPropertyIds: number[];
    offeredCash: number;
    requestedPropertyIds: number[];
    requestedCash: number;
  }) => {
    const res = engine.counterTrade(counterData);
    if (res.success) {
      soundFx.playBuy();
      showToast('还价方案已发出！', 'info');
    } else {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleCancelTrade = () => {
    const res = engine.cancelTrade();
    if (res.success) {
      showToast('已撤回交易提议。', 'info');
    } else {
      showToast(res.message, 'error');
    }
    setShowTradeModal(false);
    syncSnapshot();
  };

  // 重启 / 新建游戏
  const handleStartNewGame = (playersConfig: PlayerSetupConfig[], config: Partial<GameConfig>) => {
    const newEngine = new MonopolyEngine(playersConfig, config);
    newEngine.start();
    setEngine(newEngine);
    setSnapshot(newEngine.getSnapshot());
    setEvents([...newEngine.getEventHistory()]);
    setShowSetup(false);
  };

  const currentPlayer = snapshot.players.find((p) => p.id === snapshot.currentPlayerId) || snapshot.players[0];
  const isHumanTurn = !currentPlayer.isAI;

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-950 font-sans">
      {/* 顶部状态与控制栏 */}
      <GameHeader
        round={snapshot.round}
        freeParkingPool={snapshot.freeParkingPool}
        builtHouses={engine.getTotalBuiltHouses()}
        builtHotels={engine.getTotalBuiltLandmarks()}
        speed={speed}
        onSpeedChange={setSpeed}
        onOpenSetup={() => setShowSetup(true)}
        onToggleLogs={() => setShowLogs(!showLogs)}
        showLogs={showLogs}
      />

      {/* 主对局舞台 */}
      <main className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* 左侧/居中：40 格棋盘与中央操作面板 */}
        <section className="flex-1 flex items-center justify-center p-2 relative overflow-hidden min-h-0">
          <BoardCanvas
            players={snapshot.players}
            tiles={snapshot.tiles}
            currentPlayerId={snapshot.currentPlayerId}
            onTileClick={(id) => setSelectedTileId(id)}
            selectedTileId={selectedTileId}
            movingPlayerId={snapshot.currentPlayerId}
            targetPosition={currentPlayer.position}
            freeParkingPool={snapshot.freeParkingPool}
          />
        </section>

        {/* 右侧边栏：玩家资产概览与骰子操作卡 */}
        <aside className="w-full lg:w-80 xl:w-96 bg-slate-950/80 backdrop-blur-md border-t lg:border-t-0 lg:border-l border-slate-800 p-3 flex flex-col gap-3 overflow-y-auto z-10 max-h-[40vh] lg:max-h-full">
          {/* 行动控制与骰子面板 */}
          <DiceView
            lastRoll={snapshot.lastRoll}
            currentPlayer={currentPlayer}
            turnPhase={snapshot.turnPhase}
            mustRollAgain={snapshot.mustRollAgain}
            consecutiveDoubles={snapshot.consecutiveDoubles}
            onRollDice={handleRollDice}
            onPayBail={handlePayBail}
            onUseJailCard={handleUseJailCard}
            onEndTurn={handleEndTurn}
            onOpenTrade={() => {
              setTradeTargetPlayerId(undefined);
              setShowTradeModal(true);
            }}
            allowTrading={engine.config.allowTrading}
            disabled={!isHumanTurn}
          />

          {/* 所有玩家卡片列表 */}
          <div className="flex-1 flex flex-col gap-2">
            <div className="text-[11px] font-bold text-slate-400 px-1 flex items-center justify-between">
              <span>对局玩家列表 ({snapshot.players.length})</span>
              <span className="text-[10px] text-slate-500">点击地契可管理加盖/抵押</span>
            </div>
            {snapshot.players.map((p) => (
              <PlayerCard
                key={p.id}
                player={p}
                isCurrentTurn={p.id === snapshot.currentPlayerId}
                tiles={snapshot.tiles}
                engine={engine}
                onSelectProperty={(id) => setSelectedTileId(id)}
                onInitiateTrade={
                  engine.config.allowTrading && isHumanTurn && snapshot.turnPhase === 'ACTIONS_ALLOWED'
                    ? (targetId) => {
                        setTradeTargetPlayerId(targetId);
                        setShowTradeModal(true);
                      }
                    : undefined
                }
              />
            ))}
          </div>
        </aside>
      </main>

      {/* 弹窗：购买地产决定 */}
      {snapshot.turnPhase === 'AWAITING_BUY_DECISION' && isHumanTurn && (
        <BuyDecisionModal
          tileId={currentPlayer.position}
          player={currentPlayer}
          onBuy={handleBuyProperty}
          onPass={handlePassProperty}
        />
      )}

      {/* 弹窗：全员公开拍卖 */}
      {snapshot.turnPhase === 'AUCTION' && snapshot.auction && (
        <AuctionModal
          auction={snapshot.auction}
          players={snapshot.players}
          onBid={handleAuctionBid}
          onPass={handleAuctionPass}
          disabled={snapshot.auction.currentBidderId !== currentPlayer.id || currentPlayer.isAI}
        />
      )}

      {/* 弹窗：债务清算与破产清算 */}
      {snapshot.turnPhase === 'BANKRUPTCY_CLEARING' && snapshot.pendingDebt && (
        <DebtModal
          debt={snapshot.pendingDebt}
          debtor={snapshot.players.find((p) => p.id === snapshot.pendingDebt!.debtorId) || currentPlayer}
          creditor={
            snapshot.pendingDebt.creditorId !== 'BANK'
              ? snapshot.players.find((p) => p.id === snapshot.pendingDebt!.creditorId) || null
              : null
          }
          tiles={snapshot.tiles}
          engine={engine}
          onResolveDebt={handleResolveDebt}
          onBankrupt={handleBankrupt}
          onSellHouse={handleSellHouse}
          onMortgage={handleMortgage}
          disabled={snapshot.pendingDebt.debtorId !== currentPlayer.id || currentPlayer.isAI}
        />
      )}

      {/* 弹窗：地契详情与加盖/变卖/抵押面板 */}
      {selectedTileId !== null && (
        <PropertyModal
          tileId={selectedTileId}
          tiles={snapshot.tiles}
          players={snapshot.players}
          currentPlayerId={snapshot.currentPlayerId}
          engine={engine}
          onClose={() => setSelectedTileId(null)}
          onBuildHouse={handleBuildHouse}
          onSellHouse={handleSellHouse}
          onMortgage={handleMortgage}
          onUnmortgage={handleUnmortgage}
        />
      )}

      {/* 抽屉：历史动态与日志 */}
      {showLogs && <EventLog events={events} onClose={() => setShowLogs(false)} />}

      {/* 弹窗：自由商业交易中心 */}
      {(showTradeModal ||
        (snapshot.activeTrade &&
          snapshot.activeTrade.status === 'PENDING' &&
          (snapshot.activeTrade.receiverId === currentPlayer.id ||
            snapshot.activeTrade.senderId === currentPlayer.id))) && (
        <TradeModal
          currentPlayer={currentPlayer}
          players={snapshot.players}
          tiles={snapshot.tiles}
          engine={engine}
          activeTrade={snapshot.activeTrade}
          initialTargetPlayerId={tradeTargetPlayerId}
          onClose={() => {
            setShowTradeModal(false);
            setTradeTargetPlayerId(undefined);
          }}
          onProposeTrade={handleProposeTrade}
          onAcceptTrade={handleAcceptTrade}
          onRejectTrade={handleRejectTrade}
          onCounterTrade={handleCounterTrade}
          onCancelTrade={handleCancelTrade}
        />
      )}

      {/* 弹窗：开局设置 */}
      {showSetup && (
        <GameSetupModal
          onStartGame={handleStartNewGame}
          onClose={() => setShowSetup(false)}
        />
      )}

      {/* 终局揭晓画面 */}
      {snapshot.isGameOver && (
        <GameOverModal
          winner={snapshot.winner}
          players={snapshot.players}
          engine={engine}
          onRestart={() => setShowSetup(true)}
        />
      )}
      {/* 操作提示与警告 Toast */}
      {toast && (
        <div className="fixed top-12 left-1/2 -translate-x-1/2 z-50 animate-in pointer-events-none">
          <div
            className={`px-4 py-2 rounded-xl shadow-2xl border text-xs font-bold flex items-center gap-2 backdrop-blur-md ${
              toast.type === 'error'
                ? 'bg-rose-950/95 text-rose-200 border-rose-600/80 shadow-rose-950/50'
                : toast.type === 'success'
                ? 'bg-emerald-950/95 text-emerald-200 border-emerald-600/80 shadow-emerald-950/50'
                : 'bg-slate-900/95 text-slate-200 border-slate-700 shadow-slate-950/50'
            }`}
          >
            <span className="text-sm">
              {toast.type === 'error' ? '⚠️' : toast.type === 'success' ? '✅' : 'ℹ️'}
            </span>
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
};
