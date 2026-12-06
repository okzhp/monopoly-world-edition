import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getTile, type GameStateSnapshot, type PlayerState } from '@monopoly/core';
import { playerLogLabel, type RoomPacket } from '@monopoly/protocol';
import { EventPresentationQueue, type PresentationFrame, type VisualMovement } from '../animations/EventPresentationQueue.js';
import { BoardCanvas } from '../components/BoardCanvas.js';
import { GameStage } from '../components/GameStage.js';
import { useGameViewport } from '../utils/gameViewport.js';
import { DiceView, JailActions } from '../components/DiceView.js';
import { PlayerCard } from '../components/PlayerCard.js';
import { PropertyModal } from '../components/PropertyModal.js';
import { MortgageConfirmModal } from '../components/MortgageConfirmModal.js';
import { DebtActions } from '../components/DebtActions.js';
import { TradeModal } from '../components/TradeModal.js';
import { GameOverModal } from '../components/GameOverModal.js';
import { ManagedControls } from '../components/ManagedControls.js';
import { RentTransferAnimation } from '../components/RentTransferAnimation.js';
import { SurrenderButton } from '../components/SurrenderButton.js';
import { EventLog } from '../components/EventLog.js';
import { BuyDecisionModal } from '../components/BuyDecisionModal.js';
import { BoardCenterInfo } from '../components/BoardCenterInfo.js';
import { FullscreenOverlay } from '../components/FullscreenOverlay.js';
import { useGameFullscreen } from '../utils/gameFullscreen.js';
import { formatCurrency } from '../utils/boardLayout.js';
import { soundFx } from '../utils/audio.js';
import { RoomConnection } from './connection.js';
import { readModel } from './readModel.js';
import './game.css';

export function NetworkGame({ packet, memberId, connection, connected, onLeave, error, onError, bgmControls }: {
  packet: RoomPacket; memberId: string; connection: RoomConnection; connected: boolean;
  onLeave: () => void; error: string; onError: (message: string) => void;
  bgmControls?: React.ReactNode;
}) {
  const viewport = useGameViewport();
  const fullscreen = useGameFullscreen();
  const room = packet.room, authoritative = room.game!;
  const latest = useRef(packet); latest.current = packet;
  const [snapshot, setSnapshot] = useState(authoritative), [busy, setBusy] = useState(false), [pending, setPending] = useState(false), [rolling, setRolling] = useState(false);
  const [manualDiceRoll, setManualDiceRoll] = useState(false);
  const requestedRoll = useRef(false);
  const [movement, setMovement] = useState<VisualMovement | null>(null), [notice, setNotice] = useState<PresentationFrame | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [interaction, setInteraction] = useState<'MORTGAGE' | 'UNMORTGAGE' | null>(null), [confirmation, setConfirmation] = useState<number | null>(null);
  const [showTrade, setShowTrade] = useState(false), [showLogs, setShowLogs] = useState(false);
  const [tradeTarget, setTradeTarget] = useState<string>();
  const [now, setNow] = useState(Date.now()), [leaveConfirm, setLeaveConfirm] = useState(false), [bankruptConfirm, setBankruptConfirm] = useState(false);
  const [bid, setBid] = useState(0);
  const [autoNotice, setAutoNotice] = useState<{ text: string; until: number } | null>(null);
  const seenAutoNotices = useRef(new Set<string>());
  const queue = useRef<EventPresentationQueue | null>(null), lastSeq = useRef(0);
  const offset = useRef(room.serverNow - Date.now());
  const previousBgm = useRef(room.bgmId);
  const myself = room.members.find(m => m.id === memberId)!, playerId = myself.playerId!;
  const localPlayer = snapshot.players.find(p => p.id === playerId)!;
  const current = snapshot.players.find(p => p.id === snapshot.currentPlayerId)!;
  const operating = snapshot.players.find(p => p.id === (snapshot.pendingDebt?.debtorId ?? room.decision?.playerId)) ?? current;
  const managed = room.managedIds.includes(playerId), host = room.hostId === memberId;
  const model = useMemo(() => readModel({ ...room, game: snapshot }), [room, snapshot]);
  const locked = !connected || pending || busy || now + offset.current < room.notBefore;
  const canAct = !locked && !managed && room.decision?.playerId === playerId;
  const debt = snapshot.pendingDebt;
  const onMovementComplete = useCallback(() => {
    if (movement) queue.current?.completeMovement(movement.id);
  }, [movement]);
  const makeQueue = (initial: GameStateSnapshot) => new EventPresentationQueue(initial, {
    animateRolls: true, paused: () => false, busy: value => setBusy(value),
    idle: () => { setSnapshot(latest.current.room.game!); setMovement(null); setNotice(null); },
    frame: frame => {
      setSnapshot(frame.snapshot); setMovement(frame.movement ?? null); setNotice(frame.notice || frame.rentTransfer ? frame : null);
      setRolling(!!frame.rolling);
      if (frame.rolling) {
        const ownRoll = frame.event.playerId === playerId;
        setManualDiceRoll(ownRoll && requestedRoll.current && !latest.current.room.managedIds.includes(playerId));
        if (ownRoll) requestedRoll.current = false;
        soundFx.playDiceRoll();
        return;
      }
      if (frame.event.type === 'HOUSE_BUILT') soundFx.playBuild();
      if (frame.event.type === 'CARD_DRAWN') soundFx.playPaper();
      if (frame.rentTransfer || ['PASS_GO', 'PROPERTY_BOUGHT'].includes(frame.event.type)) soundFx.playCash();
    },
  });
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(timer); }, []);
  useEffect(() => {
    offset.current = room.serverNow - Date.now();
    const bgmChanged = previousBgm.current !== room.bgmId;
    previousBgm.current = room.bgmId;
    // A track change leaves open decisions and queued presentations intact.
    if (!packet.full && bgmChanged && !packet.frames.length && room.events.at(-1)?.seq === lastSeq.current) return;
    if (packet.full) setAutoNotice(null);
    else for (const notice of packet.autoPlayed ?? []) if (!seenAutoNotices.current.has(notice.id)) {
      seenAutoNotices.current.add(notice.id);
      const name = room.members.find(m => m.playerId === notice.playerId)?.nickname ?? notice.playerId.toUpperCase();
      setAutoNotice({ text: '【' + name + '】' + (notice.reason === 'TIMEOUT' ? '思考超时' : '离线') + '，已进入托管。', until: Date.now() + 2500 });
    }
    if (packet.full || !queue.current) {
      requestedRoll.current = false;
      queue.current?.dispose();
      queue.current = makeQueue(authoritative); setSnapshot(authoritative); setMovement(null); setNotice(null); setBusy(false); setRolling(false);
      lastSeq.current = room.events.at(-1)?.seq ?? 0;
    } else {
      const frames = packet.frames.filter(f => f.event.seq > lastSeq.current);
      if (frames.length) {
        lastSeq.current = frames.at(-1)!.event.seq;
        queue.current.enqueueBatch(frames);
      } else if (!queue.current.busy) setSnapshot(authoritative);
    }
    if (!authoritative.activeTrade) setShowTrade(false);
    setInteraction(authoritative.pendingDebt?.debtorId === playerId && !managed ? 'MORTGAGE' : null); setConfirmation(null); setBankruptConfirm(false);
  }, [packet]);
  useEffect(() => () => {
    queue.current?.dispose(); queue.current = null;
  }, []);
  useEffect(() => { setBid((snapshot.auction?.highestBid ?? 0) + (snapshot.auction?.minIncrement ?? 0)); }, [snapshot.auction?.highestBid, snapshot.auction?.currentBidderId]);
  const sending = useRef(false);
  const send = async (type: string, payload: Record<string, unknown> = {}) => {
    if (!connected || sending.current) return;
    if (type === 'ROLL') {
      if (!canAct || managed) return;
      requestedRoll.current = true;
    }
    sending.current = true;
    setPending(true); onError('');
    try { await connection.command(type, payload, { roomId: room.id, decisionId: room.decision?.id, configRevision: room.configRevision }); }
    catch (e) { if (type === 'ROLL') requestedRoll.current = false; onError(e instanceof Error ? e.message : '操作失败'); }
    finally { sending.current = false; setPending(false); }
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || (e.target as HTMLElement).closest('input,select,textarea,button,[role=dialog]') || !canAct || snapshot.activeTrade || debt) return;
      if (snapshot.turnPhase === 'ACTIONS_ALLOWED' && !snapshot.mustRollAgain) { e.preventDefault(); void send('END'); }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [canAct, snapshot, debt, room.decision?.id]);
  const btn = (label: string, click: () => void, disabled = !canAct) => <button className="net-button" disabled={disabled} onClick={click}>{label}</button>;
  const highlight = interaction ? snapshot.tiles.filter(t => (interaction === 'MORTGAGE' ? room.permissions[playerId]?.[t.id]?.mortgage : room.permissions[playerId]?.[t.id]?.redeem)?.success).map(t => t.id) : undefined;
  const tileClick = (id: number) => {
    if (interaction) {
      if (canAct && highlight?.includes(id)) setConfirmation(id);
      return;
    }
    setSelected(id);
  };
  const openTrade = (target?: string) => { setTradeTarget(target); setShowTrade(true); };
  const canOfferTrade = room.config.allowTrading && canAct && !snapshot.activeTrade && !debt && snapshot.turnPhase === 'ACTIONS_ALLOWED';
  const canSurrender = canAct && ['TURN', 'DEBT'].includes(room.decision?.kind ?? '') && !snapshot.activeTrade && !snapshot.auction;
  const renderPlayerCard = (p: PlayerState, compact = false) => (
    <PlayerCard key={p.id} player={p} compact={compact}
      avatarSeed={room.members.find(member => member.playerId === p.id)?.id ?? p.id}
      isCurrentTurn={!snapshot.isGameOver && p.id === operating.id}
      tiles={snapshot.tiles} engine={model} pendingDebtAmount={model.debt(p.id)}
      isManaged={!p.isAI && room.managedIds.includes(p.id)}
      onInitiateTrade={compact && p.id !== playerId && canOfferTrade ? openTrade : undefined}
      actions={compact && p.id === playerId && !p.isAI && !p.isBankrupt && !snapshot.isGameOver &&
        <ManagedControls players={[p]} managedIds={new Set(room.managedIds)}
          onToggle={() => { void send('MANAGED', { enabled: !managed }); }} disabled={!connected || pending}
          surrender={<SurrenderButton playerLabel={playerLogLabel(p)} disabled={!canSurrender}
            onConfirm={() => { void send('SURRENDER'); }}/>}/>}
    />
  );
  const cardsFor = (players: PlayerState[]) =>
    <div className="player-list-panel" data-player-count={players.length}>
      {players.map(p => renderPlayerCard(p))}
    </div>;
  const left = room.team ? snapshot.players.filter(p => p.teamId === 'A') : snapshot.players.filter((_, i) => i % 2 === 0);
  const right = snapshot.players.filter(p => !left.some(q => q.id === p.id));
  const seconds = room.decision?.deadline ? Math.max(0, Math.ceil((room.decision.deadline - Math.max(now + offset.current, room.notBefore)) / 1000)) : null;
  const incoming = snapshot.activeTrade && [snapshot.activeTrade.senderId, snapshot.activeTrade.receiverId].includes(playerId);
  const canMortgage = canAct && snapshot.tiles.some(t => room.permissions[playerId]?.[t.id]?.mortgage.success);
  let special: React.ReactNode = null;
  if (snapshot.auction) special = <div className="net-special"><strong>拍卖 · {getTile(snapshot.auction.tileId).name}</strong><p>最高出价 {formatCurrency(snapshot.auction.highestBid)}</p><label>你的出价（$）<input type="number" min={(snapshot.auction.highestBid + snapshot.auction.minIncrement) / 10000} step="1" value={bid / 10000} disabled={!canAct} onChange={e => setBid(Number(e.target.value) * 10000)}/></label>{btn('出价', () => send('BID', { amount: bid }), !canAct || !Number.isSafeInteger(bid) || bid < snapshot.auction.highestBid + snapshot.auction.minIncrement || bid > operating.cash)}{btn('弃权', () => send('PASS_AUCTION'))}</div>;
  else if (debt) special = <><DebtActions remaining={Math.max(0, debt.amount - operating.cash)} canMortgage={canMortgage}/>{canAct && <div className="net-bankrupt">{bankruptConfirm ? <>{btn('确认破产', () => send('BANKRUPT'))}{btn('取消', () => setBankruptConfirm(false), false)}</> : <button onClick={() => setBankruptConfirm(true)}>宣告破产</button>}</div>}</>;
  const operationPanel = <DiceView
    bailCost={room.config.bailCost}
    mobile={viewport.mobile}
    lastRoll={snapshot.lastRoll} currentPlayer={operating} turnPhase={snapshot.turnPhase}
    mustRollAgain={snapshot.mustRollAgain} onRollDice={() => send('ROLL')}
    onPayBail={() => send('BAIL')} onUseJailCard={() => send('JAIL_CARD')} onEndTurn={() => send('END')}
    onOpenTrade={openTrade} allowTrading={room.config.allowTrading && !snapshot.activeTrade}
    disabled={!canAct || !!snapshot.activeTrade} rolling={rolling} vibrateOnRoll={manualDiceRoll}
    countdown={seconds === null ? null : { seconds }}
    decisionControls={special}
    managedControls={!viewport.mobile && !snapshot.isGameOver && <ManagedControls
      players={[localPlayer]} managedIds={new Set(room.managedIds)}
      onToggle={() => { void send('MANAGED', { enabled: !managed }); }} disabled={!connected || pending}
      surrender={!localPlayer.isAI && !localPlayer.isBankrupt && !managed &&
        <SurrenderButton playerLabel={playerLogLabel(localPlayer)} disabled={!canSurrender} onConfirm={() => { void send('SURRENDER'); }}/>}/>}
    canMortgage={!debt && canMortgage}
    canUnmortgage={canAct && snapshot.tiles.some(t => room.permissions[playerId]?.[t.id]?.redeem.success)}
    interactionMode={interaction}
    onToggleMortgageMode={() => setInteraction(interaction === 'MORTGAGE' ? null : 'MORTGAGE')}
    onToggleUnmortgageMode={() => setInteraction(interaction === 'UNMORTGAGE' ? null : 'UNMORTGAGE')}/>;
  const boardInfo = <BoardCenterInfo isMobile={viewport.mobile} roomCode={room.code} round={snapshot.round}
    startedAt={snapshot.startedAt} endedAt={snapshot.endedAt} clockOffset={offset.current}/>;
  const actionNotice = notice?.notice && <div data-testid="action-popup" aria-live="polite" className="absolute inset-x-0 action-popup-position flex justify-center pointer-events-none">
    <div key={notice.event.seq} className="action-popup-animation rounded-xl px-6 py-3 bg-slate-900/95 text-amber-100 border border-amber-400/40 shadow-xl"
      style={{ animationDuration: `${notice.durationMs}ms` }}>{notice.notice}</div>
  </div>;
  return <div ref={fullscreen.ref} data-game-fullscreen={fullscreen.active} className={`game-screen online-game h-screen w-screen flex flex-col overflow-hidden ${viewport.mobile ? 'mobile-ui' : ''}`} style={viewport.mobile ? { width: viewport.width, height: viewport.height, left: viewport.left, top: viewport.top } : undefined}>
    <header className="net-game-header"><strong>大富翁 · 世界之旅</strong><span className="net-room-status">房间 {room.code} · 第 {snapshot.round} 轮</span><div>{room.config.freeParkingPool && <span className="net-parking-pool">💰 停车奖池：{formatCurrency(snapshot.freeParkingPool)}</span>}{bgmControls}<button type="button" className="net-button" aria-label="进入全屏" onClick={fullscreen.toggle}>⛶ 全屏</button>{btn(showLogs ? '关闭详细日志' : '详细日志', () => setShowLogs(!showLogs), false)}{btn(leaveConfirm ? '确认离开（本局托管）' : '离开游戏', () => leaveConfirm ? onLeave() : setLeaveConfirm(true), pending || !connected)}{leaveConfirm && btn('取消', () => setLeaveConfirm(false), false)}</div></header>
    {!viewport.mobile && <FullscreenOverlay active={fullscreen.active} error={fullscreen.error} onExit={fullscreen.toggle}>{bgmControls}</FullscreenOverlay>}
    {!connected && <div role="status" className="net-warning">连接已断开，正在恢复；当前操作已禁用。</div>}
    {error && <div role="alert" className="net-warning">{error}</div>}
    {autoNotice && autoNotice.until > now && <div role="status" className="net-auto-notice">{autoNotice.text}</div>}
    <GameStage mobile={viewport.mobile} portrait={viewport.portrait} awake={!snapshot.isGameOver} online controls={operationPanel}
      boardInfo={boardInfo} actionNotice={actionNotice}
      jailActions={!snapshot.isGameOver && operating.id === playerId && localPlayer.inJail && snapshot.turnPhase === 'TURN_START' && !debt &&
        <JailActions player={localPlayer} bailCost={room.config.bailCost} disabled={!canAct || rolling}
          onPayBail={() => send('BAIL')} onUseJailCard={() => send('JAIL_CARD')}/>}
      players={(room.team ? [...left, ...right] : snapshot.players).map(p => renderPlayerCard(p, true))}
      logs={<EventLog embedded visible={showLogs} events={room.events} players={snapshot.players} onClose={() => setShowLogs(false)}/>}
      showLogs={showLogs} onToggleLogs={() => setShowLogs(v => !v)} bgmControls={bgmControls} fullscreen={fullscreen.active} fullscreenError={fullscreen.error} onFullscreen={fullscreen.toggle} onLeave={onLeave} leaveDisabled={!connected || pending}
      extra={incoming && !showTrade && !busy && <div className="net-trade-prompt">交易等待处理 {btn('查看交易', () => openTrade(), locked || managed)}</div>}>
      <BoardCanvas players={snapshot.players} tiles={snapshot.tiles} onTileClick={tileClick} selectedTileId={selected} movingPlayerId={movement?.playerId ?? null} targetPosition={movement?.to ?? null} freeParkingPool={snapshot.freeParkingPool} highlightTileIds={highlight} interactionMode={interaction} managedMotion movement={movement} onMovementComplete={onMovementComplete}>
        {!viewport.mobile && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none"><div className="board-hub-grid pointer-events-auto">{cardsFor(left)}<div className="h-full min-h-0">
          {operationPanel}
        </div>{cardsFor(right)}</div></div>
        )}
        {!viewport.mobile && <>
          <div className="board-center-info-position pointer-events-none z-20">{boardInfo}</div>
          {actionNotice}
        </>}
      </BoardCanvas>
    </GameStage>
    {notice?.rentTransfer && <RentTransferAnimation key={notice.event.seq} transfer={notice.rentTransfer} players={notice.snapshot.players}/>}
    {showTrade && !busy && <TradeModal embedded currentPlayer={current} viewingPlayerId={playerId} players={snapshot.players} tiles={snapshot.tiles} engine={model} activeTrade={snapshot.activeTrade} initialTargetPlayerId={tradeTarget} onClose={() => setShowTrade(false)} onProposeTrade={data => send('PROPOSE_TRADE', data).then(() => setShowTrade(false))} onAcceptTrade={() => send('ACCEPT_TRADE')} onRejectTrade={() => send('REJECT_TRADE')} onCounterTrade={(_, data) => send('COUNTER_TRADE', data)} onCancelTrade={() => send('CANCEL_TRADE')}/>}
    {snapshot.turnPhase === 'AWAITING_BUY_DECISION' && room.decision?.playerId === playerId && !managed && !busy && !rolling && !interaction && <BuyDecisionModal tileId={current.position} player={current} onBuy={() => send('BUY')} onPass={() => send('PASS')} disabled={!canAct} isAuctionEnabled={room.config.mandatoryAuction}/>}
    {confirmation !== null && interaction && <MortgageConfirmModal tileId={confirmation} mode={interaction} tileRuntime={snapshot.tiles[confirmation]} playerCash={operating.cash} disabled={!canAct} onCancel={() => setConfirmation(null)} onConfirm={() => {
      if (!canAct) return;
      void send(interaction === 'MORTGAGE' ? 'MORTGAGE' : 'REDEEM', { tileId: confirmation });
      setConfirmation(null);
    }}/>}
    {selected !== null && <PropertyModal tileId={selected} tiles={snapshot.tiles} players={snapshot.players} currentPlayerId={playerId} engine={model} onClose={() => setSelected(null)}/>} 
    {showLogs && !viewport.mobile && <EventLog events={room.events} players={snapshot.players} onClose={() => setShowLogs(false)}/>}
    {snapshot.isGameOver && !busy && <GameOverModal winner={snapshot.winner} players={snapshot.players} engine={model} restartDisabled={!host || pending || !connected} restartLabel={host ? '返回房间再来一局' : '等待房主返回房间'} onRestart={() => send('RETURN_LOBBY')}/>} 
  </div>;
}
