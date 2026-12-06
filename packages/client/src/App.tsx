import {EventPresentationQueue,type PresentationFrame,type VisualMovement} from './animations/EventPresentationQueue.js';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MonopolyEngine,
  GameStateSnapshot,
  GameEvent,
  GameConfig,
  PlayerState,
  getTile,
  calculateMortgageValue,
} from '@monopoly/core';
import { BoardCanvas } from './components/BoardCanvas.js';
import { FullscreenOverlay } from './components/FullscreenOverlay.js';
import { useGameFullscreen } from './utils/gameFullscreen.js';
import { BgmAudio, BgmControls } from './components/BgmControls.js';
import { useBgm } from './utils/bgm.js';
import { DEFAULT_BGM_ID, DICE_ROLL_DURATION_MS, isBgmId, type BgmId, type GameFrame } from '@monopoly/protocol';
import { GameStage } from './components/GameStage.js';
import { useGameViewport } from './utils/gameViewport.js';
import { DiceView, JailActions } from './components/DiceView.js';
import { BoardCenterInfo } from './components/BoardCenterInfo.js';
import { PlayerCard } from './components/PlayerCard.js';
import { BuyDecisionModal } from './components/BuyDecisionModal.js';
import { AuctionModal } from './components/AuctionModal.js';
import { DebtActions } from './components/DebtActions.js';
import { PropertyModal } from './components/PropertyModal.js';
import { MortgageConfirmModal } from './components/MortgageConfirmModal.js';
import { TradeModal } from './components/TradeModal.js';
import { ManagedControls } from './components/ManagedControls.js';
import { RentTransferAnimation } from './components/RentTransferAnimation.js';
import { SurrenderButton } from './components/SurrenderButton.js';
import { playerLogLabel } from '@monopoly/protocol';
import { GameHeader } from './components/GameHeader.js';
import { EventLog } from './components/EventLog.js';
import { GameSetupModal } from './components/GameSetupModal.js';
import { GameOverModal } from './components/GameOverModal.js';
import { LocalAIAgent } from './ai/LocalAI.js';
import { PlayerSetupConfig } from './types/client.js';
import { soundFx } from './utils/audio.js';
import { formatCurrency } from './utils/boardLayout.js';
import { ThinkingClock, getDecisionContext } from './utils/turnTimeout.js';

const INITIAL_PLAYERS: PlayerSetupConfig[] = [
  { id: 'p1', name: '玩家 1 (人类)', isAI: false, color: '#ef4444' },
  { id: 'p2', name: '电脑 2 (AI)', isAI: true, color: '#3b82f6' },
];

export const App: React.FC<{ onExit?: () => void }> = ({ onExit }) => {
  const viewport = useGameViewport();
  const fullscreen = useGameFullscreen();
  const [bgmId, setBgmId] = useState<BgmId>(() => {
    try { const saved = localStorage.getItem('world-tour-local-bgm'); return isBgmId(saved) ? saved : DEFAULT_BGM_ID; } catch { return DEFAULT_BGM_ID; }
  });
  useEffect(() => { try { localStorage.setItem('world-tour-local-bgm', bgmId); } catch {} }, [bgmId]);
  const [engine, setEngine] = useState<MonopolyEngine>(() => {
    // 需求 12：当前的几个默认设置改为默认关闭
    const eng = new MonopolyEngine(INITIAL_PLAYERS, {
      mandatoryAuction: false,
      freeParkingPool: false,
      doubleSalaryOnGo: false,
      jailRentCollection: false,
      allowTrading: false,
    });
    eng.start();
    return eng;
  });

  const [snapshot, setSnapshot] = useState<GameStateSnapshot>(() => engine.getSnapshot());
  const [events, setEvents] = useState<GameEvent[]>(() => [...engine.getEventHistory()]);
  const [selectedTileId, setSelectedTileId] = useState<number | null>(null);
  const [interactionMode, setInteractionMode] = useState<'MORTGAGE' | 'UNMORTGAGE' | null>(null);
  const [confirmMortgage, setConfirmMortgage] = useState<{
    tileId: number;
    mode: 'MORTGAGE' | 'UNMORTGAGE';
  } | null>(null);
  const [showLogs, setShowLogs] = useState<boolean>(false);
  const [showSetup, setShowSetup] = useState<boolean>(false);
  const [showTradeModal, setShowTradeModal] = useState<boolean>(false);
  const [tradeTargetPlayerId, setTradeTargetPlayerId] = useState<string | undefined>(undefined);
  const [tradeHandoffPlayerId, setTradeHandoffPlayerId] = useState<string | null>(null);
  const [viewingTradePlayerId, setViewingTradePlayerId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'error' | 'info' | 'success' } | null>(null);

  // 需求 2：玩家棋子移动中状态守卫 (移动动画结束后方可展示购买弹窗)
  const [isTokenMoving, setIsTokenMoving] = useState<boolean>(false);
  const isTokenMovingRef = useRef<boolean>(false);
  const presentationRef=useRef<EventPresentationQueue|null>(null);
  const rollFramesRef = useRef<GameFrame[] | null>(null);
  const [visualMovement,setVisualMovement]=useState<VisualMovement|null>(null);
  const [noticeFrame, setNoticeFrame] = useState<PresentationFrame | null>(null);
  useEffect(() => {
    isTokenMovingRef.current = isTokenMoving;
  }, [isTokenMoving]);

  const showToast = useCallback((message: string, type: 'error' | 'info' | 'success' = 'error') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  }, []);

  const [isDiceRolling, setIsDiceRolling] = useState(false);
  const [manualDiceRoll, setManualDiceRoll] = useState(false);
  const isDiceRollingRef = useRef(false);
  const diceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [countdown, setCountdown] = useState<{ actorId: string; seconds: number } | null>(null);
  const [isGamePaused, setIsGamePaused] = useState(false);
  const bgm = useBgm(bgmId, true, isGamePaused);
  const portraitGuard = viewport.mobile && viewport.portrait;
  const pauseClockRef = useRef(false);
  pauseClockRef.current = showSetup || isGamePaused || portraitGuard;
  const aiTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [managedPlayerIds, setManagedPlayerIds] = useState<Set<string>>(() => new Set(engine.getAllPlayers().filter(p => p.isAI).map(p => p.id)));
  const managedPlayerIdsRef = useRef(new Set(managedPlayerIds));
  const clockActivityRef = useRef(0);
  const [localHumanPlayerId, setLocalHumanPlayerId] = useState<string | null>(() => engine.getAllPlayers().find(p => !p.isAI)?.id ?? null);

  // 绑定引擎事件与状态同步
  const syncSnapshot = useCallback(() => {
    if(!presentationRef.current?.busy){setSnapshot(engine.getSnapshot());setEvents([...engine.getEventHistory()]);}
  }, [engine]);

  useEffect(() => {
    const queue=new EventPresentationQueue(engine.getSnapshot(),{
      paused:()=>pauseClockRef.current,
      busy:value=>{isTokenMovingRef.current=value;setIsTokenMoving(value);},
      idle:()=>{setVisualMovement(null);setNoticeFrame(null);setSnapshot(engine.getSnapshot());},
      frame:frame=>{
        const ev=frame.event;
        setSnapshot(frame.snapshot);setVisualMovement(frame.movement??null);
        setNoticeFrame(frame.notice || frame.rentTransfer ? frame : null);
        setEvents(previous=>previous.some(e=>e.seq===ev.seq)?previous:[...previous,ev]);
        if(ev.type==='HOUSE_BUILT')soundFx.playBuild();
        else if(ev.type==='CARD_DRAWN')soundFx.playPaper();
        else if(ev.type==='PROPERTY_BOUGHT')soundFx.playBuy();
        else if(frame.rentTransfer || ['PASS_GO','FREE_PARKING_COLLECTED','TRADE_ACCEPTED'].includes(ev.type))soundFx.playCash();
        else if(ev.type==='SENT_TO_JAIL')soundFx.playJail();
      }
    });
    presentationRef.current=queue;
    const unsub=engine.on(ev=>{
      const valid=['DICE_ROLLED','PROPERTY_PASSED','HOUSE_BUILT','HOUSE_SOLD','PROPERTY_MORTGAGED','PROPERTY_UNMORTGAGED','OUT_OF_JAIL','AUCTION_BID','AUCTION_PASS','TRADE_PROPOSED','TRADE_ACCEPTED','TRADE_REJECTED','TRADE_COUNTERED','TRADE_CANCELLED','DEBT_RESOLVED'];
      if(valid.includes(ev.type)||(ev.type==='PROPERTY_BOUGHT'&&ev.data?.success===true))clockActivityRef.current++;
      const snapshot = engine.getSnapshot();
      if (rollFramesRef.current) rollFramesRef.current.push({ event: ev, snapshot });
      else queue.enqueue(ev, snapshot);
    });
    return ()=>{unsub();queue.dispose();if(presentationRef.current===queue)presentationRef.current=null;};
  },[engine]);
  const handleMovementComplete=useCallback(()=>{
    if(visualMovement)presentationRef.current?.completeMovement(visualMovement.id);
  },[visualMovement]);

  // Human, AI and timeout rolls share one animation and one engine commit.
  const beginDiceRoll = useCallback((manual = false) => {
    if (isDiceRollingRef.current || isTokenMovingRef.current || engine.isGameOver()) return;
    // The doubles button finishes the bonus-roll transition and rolls in one click.
    if (engine.getTurnPhase() === 'ACTIONS_ALLOWED' && engine.getSnapshot().mustRollAgain) engine.endTurn();
    if (engine.getTurnPhase() !== 'TURN_START') return;
    isDiceRollingRef.current = true;
    setManualDiceRoll(manual && !engine.getCurrentPlayer().isAI && !managedPlayerIdsRef.current.has(engine.getCurrentPlayer().id));
    setIsDiceRolling(true);
    soundFx.playDiceRoll();
    let remaining = DICE_ROLL_DURATION_MS, previous = Date.now();
    const finishRoll = () => {
      const now = Date.now();
      if (!pauseClockRef.current) remaining -= now - previous;
      previous = now;
      if (remaining > 0) { diceTimerRef.current = setTimeout(finishRoll, Math.min(50, remaining)); return; }
      const frames: GameFrame[] = [];
      rollFramesRef.current = frames;
      try { engine.rollDice(); }
      catch (error) { showToast(error instanceof Error ? error.message : '掷骰失败'); }
      finally {
        rollFramesRef.current = null;
        presentationRef.current?.enqueueBatch(frames);
        syncSnapshot();
        isDiceRollingRef.current = false;
        setIsDiceRolling(false);
      }
    };
    diceTimerRef.current = setTimeout(finishRoll, 50);
  }, [engine, syncSnapshot, showToast]);

  const executeAutomaticStep = useCallback(() => {
    if (pauseClockRef.current || isDiceRollingRef.current || isTokenMovingRef.current || presentationRef.current?.busy) return;
    const context = getDecisionContext(engine);
    if (!context || !managedPlayerIdsRef.current.has(context.actorId)) return;
    const jailAction = LocalAIAgent.getJailReleaseAction(engine);
    if (context.kind === 'TURN' && engine.getTurnPhase() === 'TURN_START' && !jailAction) beginDiceRoll();
    else LocalAIAgent.executeStep(engine, managedPlayerIdsRef.current);
    syncSnapshot();
  }, [engine, beginDiceRoll, syncSnapshot]);

  useEffect(() => () => {
    if (diceTimerRef.current) clearTimeout(diceTimerRef.current);
  }, [engine]);

  // Successful actions restart the active decision's thinking time.
  useEffect(() => {
    const clock = new ThinkingClock();
    let activity = clockActivityRef.current;
    const tick = () => {
      const context = getDecisionContext(engine);
      const paused = pauseClockRef.current || isDiceRollingRef.current || isTokenMovingRef.current;
      let remaining = clock.sample(context, engine.config.turnTimeoutSeconds, Date.now(), paused);
      if (activity !== clockActivityRef.current && context) {
        activity = clockActivityRef.current;
        clock.reset(context, engine.config.turnTimeoutSeconds);
        remaining = engine.config.turnTimeoutSeconds > 0 ? engine.config.turnTimeoutSeconds * 1000 : null;
      }
      const seconds = remaining === null ? null : Math.ceil(remaining / 1000);
      setCountdown(previous => {
        if (!context || seconds === null) return previous === null ? previous : null;
        return previous?.actorId === context.actorId && previous.seconds === seconds
          ? previous : { actorId: context.actorId, seconds };
      });
      if (remaining !== null && remaining <= 0 && !paused && context) {
        if (!managedPlayerIdsRef.current.has(context.actorId)) {
          managedPlayerIdsRef.current.add(context.actorId);
          setManagedPlayerIds(new Set(managedPlayerIdsRef.current));
        }
        setSelectedTileId(null);
        setConfirmMortgage(null);
        setInteractionMode(null);
        setShowTradeModal(false);
        setViewingTradePlayerId(null);
        setTradeHandoffPlayerId(null);
        executeAutomaticStep();
      }
    };
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [engine, executeAutomaticStep, syncSnapshot]);

  // AI 驱动主循环
  useEffect(() => {
    if (aiTimerRef.current) {
      clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }

    if (snapshot.isGameOver || isTokenMoving || isDiceRolling || showSetup || isGamePaused || portraitGuard) return;

    // Explicit automation state also permits handing a configured AI to a human.
    const decision = getDecisionContext(engine);
    const shouldRunManaged = !!decision && managedPlayerIds.has(decision.actorId);
    if (shouldRunManaged) {
      const delay = 750;
      aiTimerRef.current = setTimeout(() => {
        executeAutomaticStep();
      }, delay);
    }

    return () => {
      if (aiTimerRef.current) {
        clearTimeout(aiTimerRef.current);
      }
    };
  }, [snapshot, engine, isTokenMoving, isDiceRolling, showSetup, isGamePaused, portraitGuard, executeAutomaticStep, managedPlayerIds]);

  // 监听待响应的交易提议（若接收方为人类，触发热座交接）
  useEffect(() => {
    const trade = snapshot.activeTrade;
    if (trade && trade.status === 'PENDING') {
      const receiver = snapshot.players.find((p) => p.id === trade.receiverId);
      if (receiver && !managedPlayerIds.has(receiver.id) && !viewingTradePlayerId && !tradeHandoffPlayerId && !showTradeModal) {
        setTradeHandoffPlayerId(receiver.id);
      }
    } else {
      if (tradeHandoffPlayerId) setTradeHandoffPlayerId(null);
      if (viewingTradePlayerId) setViewingTradePlayerId(null);
    }
  }, [snapshot.activeTrade, snapshot.players, viewingTradePlayerId, tradeHandoffPlayerId, showTradeModal, managedPlayerIds]);

  // 操作处理函数
  const handleRollDice = () => beginDiceRoll(true);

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
      settleFundedDebts();
      soundFx.playCash();
    } else {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleMortgage = (tileId: number) => {
    const res = engine.mortgageProperty(tileId);
    if (res.success) {
      settleFundedDebts();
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

  const settleFundedDebts = () => {
    let pendingDebt = engine.getDebtState();
    while (pendingDebt && engine.getPlayer(pendingDebt.debtorId)!.cash >= pendingDebt.amount) {
      if (!engine.resolveDebt().success) break;
      pendingDebt = engine.getDebtState();
    }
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
    setInteractionMode(null);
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
      showToast('交易提议已发出！', 'info');
      const receiver = snapshot.players.find((p) => p.id === proposalData.receiverId);
      if (receiver && !managedPlayerIdsRef.current.has(receiver.id)) {
        setTradeHandoffPlayerId(receiver.id);
        setShowTradeModal(false);
        setViewingTradePlayerId(null);
      } else {
        setShowTradeModal(false);
      }
    } else {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleAcceptTrade = (actorId: string) => {
    if (!actorId) {
      showToast('操作失败：缺少调用者身份', 'error');
      return;
    }
    const res = engine.acceptTrade(actorId);
    if (res.success) {
      soundFx.playCash();
      showToast('交易达成！资产已完成交割。', 'success');
    } else {
      showToast(res.message, 'error');
    }
    setShowTradeModal(false);
    setViewingTradePlayerId(null);
    setTradeHandoffPlayerId(null);
    syncSnapshot();
  };

  const handleRejectTrade = (actorId: string) => {
    if (!actorId) {
      showToast('操作失败：缺少调用者身份', 'error');
      return;
    }
    const res = engine.rejectTrade(actorId);
    if (res.success) {
      showToast('已拒绝该交易提议。', 'info');
    } else {
      showToast(res.message, 'error');
    }
    setShowTradeModal(false);
    setViewingTradePlayerId(null);
    setTradeHandoffPlayerId(null);
    syncSnapshot();
  };

  const handleCounterTrade = (actorId: string, counterData: {
    offeredPropertyIds: number[];
    offeredCash: number;
    requestedPropertyIds: number[];
    requestedCash: number;
  }) => {
    if (!actorId) {
      showToast('操作失败：缺少调用者身份', 'error');
      return;
    }
    const res = engine.counterTrade(actorId, counterData);
    if (res.success) {
      soundFx.playBuy();
      showToast('还价方案已发出！', 'info');
      const updatedTrade = engine.getActiveTrade();
      if (updatedTrade && updatedTrade.status === 'PENDING') {
        const nextReceiver = snapshot.players.find((p) => p.id === updatedTrade.receiverId);
        if (nextReceiver && !managedPlayerIdsRef.current.has(nextReceiver.id)) {
          setTradeHandoffPlayerId(nextReceiver.id);
          setShowTradeModal(false);
          setViewingTradePlayerId(null);
        } else {
          setShowTradeModal(false);
          setViewingTradePlayerId(null);
          setTradeHandoffPlayerId(null);
        }
      } else {
        setShowTradeModal(false);
        setViewingTradePlayerId(null);
        setTradeHandoffPlayerId(null);
      }
    } else {
      showToast(res.message, 'error');
    }
    syncSnapshot();
  };

  const handleCancelTrade = (actorId: string) => {
    if (!actorId) {
      showToast('操作失败：缺少调用者身份', 'error');
      return;
    }
    const res = engine.cancelTrade(actorId);
    if (res.success) {
      showToast('已撤回交易提议。', 'info');
    } else {
      showToast(res.message, 'error');
    }
    setShowTradeModal(false);
    setViewingTradePlayerId(null);
    setTradeHandoffPlayerId(null);
    syncSnapshot();
  };

  // 重启 / 新建游戏
  const handleStartNewGame = (playersConfig: PlayerSetupConfig[], config: Partial<GameConfig>) => {
    const newEngine = new MonopolyEngine(playersConfig, config);
    newEngine.start();
    if (diceTimerRef.current) clearTimeout(diceTimerRef.current);
    isDiceRollingRef.current = false;
    setIsDiceRolling(false);
    setIsGamePaused(false);
    setCountdown(null);
    managedPlayerIdsRef.current = new Set(newEngine.getAllPlayers().filter(p => p.isAI).map(p => p.id));
    setManagedPlayerIds(new Set(managedPlayerIdsRef.current));
    setLocalHumanPlayerId(newEngine.getAllPlayers().find(p => !p.isAI)?.id ?? null);
    presentationRef.current?.dispose();setVisualMovement(null);
    setEngine(newEngine);
    setSnapshot(newEngine.getSnapshot());
    setEvents([...newEngine.getEventHistory()]);
    setSelectedTileId(null);
    setInteractionMode(null);
    setConfirmMortgage(null);
    setShowTradeModal(false);
    setTradeTargetPlayerId(undefined);
    setTradeHandoffPlayerId(null);
    setViewingTradePlayerId(null);
    isTokenMovingRef.current = false;
    setIsTokenMoving(false);
    setNoticeFrame(null);
    setToast(null);
    setShowSetup(false);
  };

  const currentPlayer = snapshot.players.find((p) => p.id === snapshot.currentPlayerId) || snapshot.players[0];
  const isHumanTurn = !managedPlayerIds.has(currentPlayer.id);
  useEffect(()=>{
    const key=(event:KeyboardEvent)=>{
      if(event.code!=='Space'||event.repeat||(event.target as HTMLElement)?.closest('input,select,textarea,button,[role="dialog"]'))return;
      if(!isHumanTurn||isGamePaused||portraitGuard||showSetup||isDiceRolling||isTokenMoving)return;
      if(snapshot.turnPhase==='ACTIONS_ALLOWED'&&!snapshot.mustRollAgain){event.preventDefault();handleEndTurn();}
    };window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[snapshot,isHumanTurn,isGamePaused,portraitGuard,showSetup,isDiceRolling,isTokenMoving,beginDiceRoll]);
  const debt = snapshot.turnPhase === 'BANKRUPTCY_CLEARING' ? snapshot.pendingDebt : null;
  const operatingPlayer = debt ? snapshot.players.find(p => p.id === debt.debtorId)! : currentPlayer;
  const canOperate = !managedPlayerIds.has(operatingPlayer.id);

  useEffect(() => {
    setConfirmMortgage(null);
    setInteractionMode(debt && canOperate ? 'MORTGAGE' : null);
  }, [debt?.debtorId, canOperate]);

  useEffect(() => {
    const decision = getDecisionContext(engine);
    const actor = decision ? engine.getPlayer(decision.actorId) : null;
    if (actor && !actor.isAI && !managedPlayerIds.has(actor.id)) setLocalHumanPlayerId(actor.id);
  }, [engine, snapshot, managedPlayerIds]);

  // 需求 11：计算当前玩家名下可抵押与可赎回地块
  const mortgageableTileIds = operatingPlayer.properties.filter((id) => {
    const t = snapshot.tiles[id];
    return t && engine.canMortgageProperty(operatingPlayer.id, id).success;
  });

  const unmortgageableTileIds = operatingPlayer.properties.filter((id) => {
    const t = snapshot.tiles[id];
    const def = getTile(id);
    if (!t || !t.isMortgaged || !def.mortgageValue) return false;
    return !debt && engine.canUnmortgageProperty(operatingPlayer.id, id).success;
  });

  const canMortgage = canOperate && mortgageableTileIds.length > 0;
  const canUnmortgage = canOperate && unmortgageableTileIds.length > 0;

  useEffect(() => {
    if (interactionMode === 'MORTGAGE' && mortgageableTileIds.length === 0) {
      setInteractionMode(null);
    }
    if (interactionMode === 'UNMORTGAGE' && unmortgageableTileIds.length === 0) {
      setInteractionMode(null);
    }
  }, [interactionMode, mortgageableTileIds.length, unmortgageableTileIds.length]);

  const handleTileClick = (tileId: number) => {
    if (interactionMode && (!canOperate || isTokenMoving || isDiceRolling)) return;
    if (debt && !mortgageableTileIds.includes(tileId)) return;
    if (interactionMode === 'MORTGAGE') {
      if (mortgageableTileIds.includes(tileId)) {
        // 需求 6：点击后弹出抵押价格，可以确认或取消
        setConfirmMortgage({ tileId, mode: 'MORTGAGE' });
        return;
      } else {
        setInteractionMode(null);
      }
    } else if (interactionMode === 'UNMORTGAGE') {
      if (unmortgageableTileIds.includes(tileId)) {
        // 需求 6：点击后弹出赎回价格，可以确认或取消
        setConfirmMortgage({ tileId, mode: 'UNMORTGAGE' });
        return;
      } else {
        setInteractionMode(null);
      }
    }

    // During debt clearing, only highlighted mortgage targets are actionable.
    if (debt) return;

    const def = getTile(tileId);
    if (def.type === 'TAX') return;

    // 默认打开属性详情或功能格弹窗 (需求 9)
    setSelectedTileId(tileId);
  };

  const teamMode = engine.config.gameMode === 'TEAM_2V2';
  const leftPlayers = snapshot.players.filter((p, index) => teamMode ? p.teamId === 'A' : index % 2 === 0);
  const rightPlayers = snapshot.players.filter((p, index) => teamMode ? p.teamId === 'B' : index % 2 === 1);
  const toggleManaged = (playerId: string) => {
    const player = engine.getPlayer(playerId);
    if (!player || player.isBankrupt || player.isAI) return;
    if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    if (managedPlayerIdsRef.current.has(playerId)) managedPlayerIdsRef.current.delete(playerId);
    else managedPlayerIdsRef.current.add(playerId);
    setManagedPlayerIds(new Set(managedPlayerIdsRef.current));
    if (getDecisionContext(engine)?.actorId === playerId) {
      clockActivityRef.current++;
      setInteractionMode(null);
      setConfirmMortgage(null);
      setShowTradeModal(false);
      setTradeHandoffPlayerId(null);
      setViewingTradePlayerId(null);
    }
  };
  const debtForDisplay=(id:string)=>(snapshot.pendingDebt?.debtorId===id?snapshot.pendingDebt.amount:0)+(snapshot.debtQueue??[]).filter(d=>d.debtorId===id).reduce((sum,d)=>sum+d.amount,0);
  const teamAssetForDisplay=(team:string)=>snapshot.players.filter(p=>p.teamId===team&&!p.isBankrupt).reduce((sum,p)=>sum+p.cash-debtForDisplay(p.id)+p.properties.reduce((value,id)=>value+(snapshot.tiles[id].isMortgaged?0:calculateMortgageValue(getTile(id),snapshot.tiles[id].houses)),0),0);
  const operationDisabled = !canOperate || isTokenMoving || isDiceRolling || isGamePaused;
  const canSurrender = !operationDisabled && !portraitGuard && !snapshot.activeTrade && !snapshot.auction;
  const renderPlayerCard = (p: PlayerState, compact = false) => (
    <PlayerCard
      key={p.id}
      player={p}
      compact={compact}
      avatarSeed={String(snapshot.startedAt) + p.id}
      isCurrentTurn={!showSetup && !snapshot.isGameOver && p.id === (snapshot.activeTrade?.receiverId ?? snapshot.auction?.currentBidderId ?? operatingPlayer.id)}
      pendingDebtAmount={debtForDisplay(p.id)}
      isManaged={!p.isAI && managedPlayerIds.has(p.id)}
      actions={compact && !snapshot.isGameOver && !showSetup && !p.isAI && !p.isBankrupt &&
        <ManagedControls players={[p]} managedIds={managedPlayerIds} onToggle={toggleManaged}
          disabled={isGamePaused || portraitGuard}
          surrender={<SurrenderButton playerLabel={playerLogLabel(p)}
            disabled={p.id !== operatingPlayer.id || !canSurrender} onConfirm={handleSurrender}/>}/>}
      tiles={snapshot.tiles}
      engine={engine}
      onSelectProperty={(id) => setSelectedTileId(id)}
      onInitiateTrade={
        engine.config.allowTrading && isHumanTurn && snapshot.turnPhase === 'ACTIONS_ALLOWED' &&
          (!compact || (!operationDisabled && !showSetup && !portraitGuard && !snapshot.activeTrade))
          ? (targetId) => {
              setTradeTargetPlayerId(targetId);
              setViewingTradePlayerId(currentPlayer.id);
              setShowTradeModal(true);
            }
          : undefined
      }
    />
  );

  const handleSurrender = () => {
    if (pauseClockRef.current || isTokenMovingRef.current || isDiceRollingRef.current || managedPlayerIdsRef.current.has(operatingPlayer.id)) return;
    const result = engine.surrender(operatingPlayer.id);
    if (!result.success) { showToast(result.message); return; }
    if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
    setInteractionMode(null); setConfirmMortgage(null); setSelectedTileId(null);
    syncSnapshot();
  };
  const operationPanel = (<DiceView
                    bailCost={engine.config.bailCost}
                    mobile={viewport.mobile}
                    paused={isGamePaused || showSetup || portraitGuard}
                    lastRoll={snapshot.lastRoll}
                    currentPlayer={operatingPlayer}
                    countdown={countdown ? { seconds: countdown.seconds } : null}
                    managedControls={!viewport.mobile && !snapshot.isGameOver && !showSetup && <ManagedControls players={snapshot.players}
                      managedIds={managedPlayerIds} onToggle={toggleManaged} disabled={isGamePaused || portraitGuard}
                      surrender={!operatingPlayer.isAI && !operatingPlayer.isBankrupt && canOperate &&
                        <SurrenderButton key={operatingPlayer.id} playerLabel={playerLogLabel(operatingPlayer)}
                          disabled={!canSurrender} onConfirm={handleSurrender}/>}/>}
                    decisionControls={debt ? <DebtActions remaining={Math.max(0, debt.amount - operatingPlayer.cash)}
                      canMortgage={canMortgage}/> : undefined}
                    turnPhase={snapshot.turnPhase}
                    mustRollAgain={snapshot.mustRollAgain}
                    onRollDice={handleRollDice}
                    onPayBail={handlePayBail}
                    onUseJailCard={handleUseJailCard}
                    onEndTurn={handleEndTurn}
                    canMortgage={!debt && canMortgage}
                    canUnmortgage={canUnmortgage}
                    interactionMode={interactionMode}
                    onToggleMortgageMode={() =>
                      setInteractionMode((prev) => (prev === 'MORTGAGE' ? null : 'MORTGAGE'))
                    }
                    onToggleUnmortgageMode={() =>
                      setInteractionMode((prev) => (prev === 'UNMORTGAGE' ? null : 'UNMORTGAGE'))
                    }
                    onOpenTrade={() => {
                      setTradeTargetPlayerId(undefined);
                      setShowTradeModal(true);
                    }}
                    allowTrading={engine.config.allowTrading}
                    rolling={isDiceRolling}
                    vibrateOnRoll={manualDiceRoll}
                    disabled={operationDisabled}
                  />);

  const boardInfo = <BoardCenterInfo isMobile={viewport.mobile} round={snapshot.round}
    startedAt={showSetup ? undefined : snapshot.startedAt} endedAt={snapshot.endedAt}/>;
  const actionNotice = noticeFrame?.notice && (
    <div key={noticeFrame.event.seq} data-testid="action-popup" aria-live="polite"
      className="action-popup-position absolute inset-x-0 flex items-center justify-center pointer-events-none z-50 px-4">
      <div style={{ animationDuration: `${noticeFrame.durationMs}ms`, animationPlayState: isGamePaused || showSetup || portraitGuard ? 'paused' : 'running' }}
        className="bg-slate-900/95 border-2 border-amber-400 text-amber-200 font-black text-lg md:text-xl px-7 py-3.5 rounded-3xl shadow-2xl shadow-amber-950/70 backdrop-blur-md flex items-center justify-center gap-3 max-w-[85%] text-center action-popup-animation">
        <span className="leading-snug text-center">{noticeFrame.notice}</span>
      </div>
    </div>
  );

  return (
    <div ref={fullscreen.ref} data-game-fullscreen={fullscreen.active} data-game-paused={isGamePaused || portraitGuard} style={viewport.mobile ? { width: viewport.width, height: viewport.height, left: viewport.left, top: viewport.top } : undefined} className={`game-screen flex flex-col h-screen w-screen overflow-hidden font-sans ${viewport.mobile ? 'mobile-ui' : ''}`}>
      {/* 顶部状态与控制栏 */}
      <GameHeader
        onExit={onExit}
        onFullscreen={fullscreen.toggle}
        bgmControls={<BgmControls player={bgm} onChange={setBgmId}/>}
        round={snapshot.round}
        freeParkingPool={snapshot.freeParkingPool}
        freeParkingPoolEnabled={engine.config.freeParkingPool}
        onOpenSetup={() => setShowSetup(true)}
        onToggleLogs={() => setShowLogs(!showLogs)}
        showLogs={showLogs}
        isPaused={isGamePaused}
        onTogglePause={() => setIsGamePaused((prev) => !prev)}
      />

      <BgmAudio player={bgm}/>
      {!viewport.mobile && <FullscreenOverlay active={fullscreen.active} error={fullscreen.error} onExit={fullscreen.toggle}><BgmControls player={bgm} onChange={setBgmId}/></FullscreenOverlay>}
      {/* 主对局舞台 */}
      <GameStage mobile={viewport.mobile} portrait={viewport.portrait} awake={!snapshot.isGameOver && !showSetup && !portraitGuard} controls={operationPanel}
        boardInfo={boardInfo} actionNotice={actionNotice}
        jailActions={!showSetup && !snapshot.isGameOver && !operatingPlayer.isAI && operatingPlayer.inJail && snapshot.turnPhase === 'TURN_START' && !debt &&
          <JailActions player={operatingPlayer} bailCost={engine.config.bailCost} disabled={operationDisabled || portraitGuard}
            onPayBail={handlePayBail} onUseJailCard={handleUseJailCard}/>}
        players={(teamMode ? [...leftPlayers, ...rightPlayers] : snapshot.players).map(p => renderPlayerCard(p, true))}
        logs={<EventLog embedded visible={showLogs} events={events} players={snapshot.players} onClose={() => setShowLogs(false)}/>}
        showLogs={showLogs} onToggleLogs={() => setShowLogs(v => !v)} bgmControls={<BgmControls player={bgm} onChange={setBgmId}/>}
        fullscreen={fullscreen.active} fullscreenError={fullscreen.error} onFullscreen={fullscreen.toggle} paused={isGamePaused} onPause={() => setIsGamePaused(v => !v)} onSetup={() => setShowSetup(true)} onLeave={onExit}>
          <BoardCanvas
            paused={isGamePaused || showSetup || portraitGuard}
            key={events[0]?.timestamp}
            managedMotion movement={visualMovement}
            players={snapshot.players}
            tiles={snapshot.tiles}
            onTileClick={handleTileClick}
            selectedTileId={selectedTileId}
            movingPlayerId={snapshot.currentPlayerId}
            targetPosition={currentPlayer.position}
            freeParkingPool={snapshot.freeParkingPool}
            highlightTileIds={
              interactionMode === 'MORTGAGE'
                ? mortgageableTileIds
                : interactionMode === 'UNMORTGAGE'
                ? unmortgageableTileIds
                : undefined
            }
            interactionMode={interactionMode}
            onMovementComplete={handleMovementComplete}
          >
            {!viewport.mobile && (
            <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
              <div className="board-hub-grid">
                <div data-testid="players-left" data-player-count={leftPlayers.length} className="player-list-panel relative pointer-events-auto">
                  <div className="absolute bottom-full left-0 right-0 mb-4 text-center text-sm font-black text-white drop-shadow-md">
                    {teamMode && 'A 队'}
                    {teamMode && <div className="text-xs text-amber-200 mt-1">队伍资产 {formatCurrency(teamAssetForDisplay('A'))}</div>}
                  </div>
                  {leftPlayers.map(p => renderPlayerCard(p))}
                </div>
                <div data-testid="dice-center" className="relative pointer-events-auto flex flex-col items-center h-full min-h-0">
                  {operationPanel}
                </div>
                <div data-testid="players-right" data-player-count={rightPlayers.length} className="player-list-panel relative pointer-events-auto">
                  <div className="absolute bottom-full left-0 right-0 mb-4 text-center text-sm font-black text-white drop-shadow-md">
                    {teamMode && 'B 队'}
                    {teamMode && <div className="text-xs text-amber-200 mt-1">队伍资产 {formatCurrency(teamAssetForDisplay('B'))}</div>}
                  </div>
                  {rightPlayers.map(p => renderPlayerCard(p))}
                </div>
              </div>
            </div>
            )}

            {!viewport.mobile && <>
              <div className="board-center-info-position pointer-events-none z-20">{boardInfo}</div>
              {actionNotice}
            </>}

            {/* 操作提示与警告 Toast (居中显示在棋盘顶部) */}
            {toast && (
              <div className="absolute top-4 inset-x-0 flex justify-center z-50 pointer-events-none px-4">
                <div
                  className={`px-4 py-2 rounded-xl shadow-2xl border text-xs font-bold flex items-center gap-2 backdrop-blur-md animate-in ${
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
          </BoardCanvas>
      </GameStage>
      {noticeFrame?.rentTransfer && !showSetup && <RentTransferAnimation key={noticeFrame.event.seq} transfer={noticeFrame.rentTransfer}
        players={noticeFrame.snapshot.players} paused={isGamePaused || portraitGuard}/>}

      {/* 弹窗：购买地产决定 (需求 2：移动动画完成后方可展示) */}
      {snapshot.turnPhase === 'AWAITING_BUY_DECISION' && isHumanTurn && !isTokenMoving && (
        <BuyDecisionModal
          tileId={currentPlayer.position}
          player={currentPlayer}
          onBuy={handleBuyProperty}
          onPass={handlePassProperty}
          isAuctionEnabled={engine.config.mandatoryAuction}
        />
      )}

      {/* 弹窗：抵押 / 赎回确认弹窗 (需求 6：点击后弹出抵押价格，可以确认或取消) */}
      {confirmMortgage && (
        <MortgageConfirmModal
          tileId={confirmMortgage.tileId}
          mode={confirmMortgage.mode}
          tileRuntime={snapshot.tiles[confirmMortgage.tileId]}
          playerCash={operatingPlayer.cash}
          disabled={!canOperate || isGamePaused || isTokenMoving || isDiceRolling || showSetup || portraitGuard}
          onConfirm={() => {
            const targetId = confirmMortgage.tileId;
            const targetMode = confirmMortgage.mode;
            setConfirmMortgage(null);
            if (targetMode === 'MORTGAGE') {
              handleMortgage(targetId);
            } else {
              handleUnmortgage(targetId);
            }
          }}
          onCancel={() => setConfirmMortgage(null)}
        />
      )}

      {/* 弹窗：全员公开拍卖 */}
      {snapshot.turnPhase === 'AUCTION' && snapshot.auction && (
        <AuctionModal
          auction={snapshot.auction}
          players={snapshot.players}
          onBid={handleAuctionBid}
          onPass={handleAuctionPass}
          disabled={managedPlayerIds.has(snapshot.auction.currentBidderId)}
        />
      )}

      {/* 弹窗：地契详情与加盖/变卖/抵押面板 */}
      {selectedTileId !== null && !debt && (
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
      {showLogs && !viewport.mobile && <EventLog events={events} players={snapshot.players} onClose={() => setShowLogs(false)} />}

      {/* 弹窗：自由商业交易中心 */}
      {showTradeModal && (
        <TradeModal
          currentPlayer={currentPlayer}
          viewingPlayerId={viewingTradePlayerId || undefined}
          players={snapshot.players}
          tiles={snapshot.tiles}
          engine={engine}
          activeTrade={snapshot.activeTrade}
          initialTargetPlayerId={tradeTargetPlayerId}
          onClose={() => {
            setShowTradeModal(false);
            setViewingTradePlayerId(null);
            setTradeTargetPlayerId(undefined);
          }}
          onProposeTrade={handleProposeTrade}
          onAcceptTrade={handleAcceptTrade}
          onRejectTrade={handleRejectTrade}
          onCounterTrade={handleCounterTrade}
          onCancelTrade={handleCancelTrade}
        />
      )}

      {/* 待处理交易悬浮提示条（当弹窗关闭但仍存在 pending 交易提议时） */}
      {snapshot.activeTrade && snapshot.activeTrade.status === 'PENDING' && !showTradeModal && !tradeHandoffPlayerId && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 bg-slate-900/95 border border-amber-500/80 text-slate-100 px-4 py-2 rounded-2xl shadow-2xl flex items-center gap-3 font-bold text-xs backdrop-blur-md animate-in slide-in-from-top-3">
          <span className="flex items-center gap-1.5 text-amber-300">
            <span>🤝</span>
            <span>当前有进行中的交易提议</span>
          </span>
          <button
            onClick={() => {
              setViewingTradePlayerId(snapshot.activeTrade!.receiverId);
              setShowTradeModal(true);
            }}
            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl transition text-[11px]"
          >
            以接收方审阅 ➔
          </button>
          <button
            onClick={() => {
              setViewingTradePlayerId(snapshot.activeTrade!.senderId);
              setShowTradeModal(true);
            }}
            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition text-[11px]"
          >
            发起方管理
          </button>
        </div>
      )}

      {/* 热座交易设备交接遮罩 (P0-B) */}
      {tradeHandoffPlayerId && (() => {
        const targetP = snapshot.players.find((p) => p.id === tradeHandoffPlayerId);
        const trade = snapshot.activeTrade;
        const senderP = trade ? snapshot.players.find((p) => p.id === trade.senderId) : null;
        return (
          <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-slate-900 border border-amber-500/70 rounded-3xl w-full max-w-md p-6 text-center shadow-2xl space-y-4">
              <div className="text-5xl animate-bounce">🤝</div>
              <div>
                <h2 className="text-xl font-black text-amber-400">热座交接：商业交易审阅</h2>
                <p className="text-xs text-slate-300 mt-2">
                  【<span className="font-bold text-amber-300">{senderP?.name || '对手'}</span>】向【<span className="font-bold text-emerald-400">{targetP?.name || tradeHandoffPlayerId}</span>】发起了交易提议！
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  请将设备交由【<span className="font-bold text-emerald-400">{targetP?.name || tradeHandoffPlayerId}</span>】进行审阅与决策
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-800/60 border border-slate-700/60 text-xs text-slate-400">
                为了保证交易博弈真实性与资产操作隐私，请在【{targetP?.name}】就绪后点击下方按钮。
              </div>
              <button
                onClick={() => {
                  setViewingTradePlayerId(tradeHandoffPlayerId);
                  setTradeHandoffPlayerId(null);
                  setShowTradeModal(true);
                }}
                className="w-full py-3 rounded-xl font-black bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 shadow-lg shadow-amber-500/20 active:scale-95 transition text-sm"
              >
                【{targetP?.name}】已就绪，查看提议 ➔
              </button>
            </div>
          </div>
        );
      })()}

      {/* 弹窗：开局设置 */}
      {showSetup && (
        <GameSetupModal
          onStartGame={handleStartNewGame}
          onClose={() => setShowSetup(false)}
        />
      )}

      {/* 终局揭晓画面 */}
      {snapshot.isGameOver && !showSetup && !isTokenMoving && (
        <GameOverModal
          winner={snapshot.winner}
          players={snapshot.players}
          engine={engine}
          onRestart={() => setShowSetup(true)}
        />
      )}

      {/* 本地模式暂停游戏弹窗覆盖层 */}
      {isGamePaused && (
        <div role="dialog" aria-modal="true" aria-label="游戏已暂停" className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border-2 border-amber-400 rounded-3xl p-6 shadow-2xl flex flex-col items-center gap-4 text-center max-w-sm animate-in zoom-in-95">
            <div className="text-5xl animate-pulse">⏸️</div>
            <div>
              <h3 className="text-xl font-black text-amber-300">游戏已暂停</h3>
              <p className="text-xs text-slate-400 mt-1">本地回合倒计时与自动行动均已暂停</p>
            </div>
            <button
              type="button"
              onClick={() => setIsGamePaused(false)}
              className="w-full py-2.5 px-6 rounded-xl font-black bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-yellow-300 transition text-sm flex items-center justify-center gap-2"
            >
              <span>▶️</span>
              <span>继续游戏</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
