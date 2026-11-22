import React, { useEffect, useMemo, useRef, useState } from 'react';
import { calculateUnmortgageCost, getTile, type CardDeckType, type GameStateSnapshot } from '@monopoly/core';
import type { RoomPacket } from '@monopoly/protocol';
import { EventPresentationQueue, type PresentationFrame, type VisualMovement } from '../animations/EventPresentationQueue.js';
import { BoardCanvas } from '../components/BoardCanvas.js';
import { DiceView } from '../components/DiceView.js';
import { PlayerCard } from '../components/PlayerCard.js';
import { PropertyModal } from '../components/PropertyModal.js';
import { DebtActions } from '../components/DebtActions.js';
import { TradeModal } from '../components/TradeModal.js';
import { GameOverModal } from '../components/GameOverModal.js';
import { CardsModal } from '../components/CardsModal.js';
import { EventLog } from '../components/EventLog.js';
import { BuyDecisionModal } from '../components/BuyDecisionModal.js';
import { FullscreenOverlay } from '../components/FullscreenOverlay.js';
import { useGameFullscreen } from '../utils/gameFullscreen.js';
import { formatCurrency } from '../utils/boardLayout.js';
import { formatPopupEvent } from '../utils/actionLog.js';
import { soundFx } from '../utils/audio.js';
import { RoomConnection } from './connection.js';
import { readModel } from './readModel.js';
import './game.css';

export function NetworkGame({ packet, memberId, connection, connected, onLeave, error, onError, bgmControls }: {
  packet: RoomPacket; memberId: string; connection: RoomConnection; connected: boolean;
  onLeave: () => void; error: string; onError: (message: string) => void;
  bgmControls?: React.ReactNode;
}) {
  const fullscreen = useGameFullscreen();
  const room = packet.room, authoritative = room.game!;
  const latest = useRef(packet); latest.current = packet;
  const [snapshot, setSnapshot] = useState(authoritative), [busy, setBusy] = useState(false), [pending, setPending] = useState(false), [rolling, setRolling] = useState(false);
  const [movement, setMovement] = useState<VisualMovement | null>(null), [notice, setNotice] = useState<PresentationFrame | null>(null);
  const [selected, setSelected] = useState<number | null>(null), [ownerHighlight, setOwnerHighlight] = useState<string | null>(null);
  const [interaction, setInteraction] = useState<'MORTGAGE' | 'UNMORTGAGE' | null>(null), [confirmation, setConfirmation] = useState<number | null>(null);
  const [showTrade, setShowTrade] = useState(false), [showLogs, setShowLogs] = useState(false), [cards, setCards] = useState<CardDeckType | null>(null);
  const [now, setNow] = useState(Date.now()), [leaveConfirm, setLeaveConfirm] = useState(false), [bankruptConfirm, setBankruptConfirm] = useState(false);
  const [bid, setBid] = useState(0);
  const [autoNotice, setAutoNotice] = useState<{ text: string; until: number } | null>(null);
  const seenAutoNotices = useRef(new Set<string>());
  const queue = useRef<EventPresentationQueue | null>(null), rollTimer = useRef<ReturnType<typeof setTimeout> | null>(null), lastSeq = useRef(0);
  const offset = useRef(room.serverNow - Date.now());
  const myself = room.members.find(m => m.id === memberId)!, playerId = myself.playerId!;
  const current = snapshot.players.find(p => p.id === snapshot.currentPlayerId)!;
  const operating = snapshot.players.find(p => p.id === room.decision?.playerId) ?? current;
  const local = snapshot.players.find(p => p.id === playerId)!;
  const managed = room.managedIds.includes(playerId), host = room.hostId === memberId;
  const model = useMemo(() => readModel({ ...room, game: snapshot }), [room, snapshot]);
  const locked = !connected || pending || busy || now + offset.current < room.notBefore;
  const canAct = !locked && !managed && room.decision?.playerId === playerId;
  const debt = snapshot.pendingDebt;
  const makeQueue = (initial: GameStateSnapshot) => new EventPresentationQueue(initial, {
    paused: () => false, busy: value => setBusy(value),
    idle: () => { setSnapshot(latest.current.room.game!); setMovement(null); setNotice(null); },
    frame: frame => {
      setSnapshot(frame.snapshot); setMovement(frame.movement ?? null); setNotice(frame.notice ? frame : null);
      if (frame.event.type === 'HOUSE_BUILT') soundFx.playBuild();
      if (frame.event.type === 'CARD_DRAWN') soundFx.playPaper();
      if (['RENT_PAID', 'PASS_GO', 'PROPERTY_BOUGHT'].includes(frame.event.type)) soundFx.playCash();
    },
  });
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(timer); }, []);
  useEffect(() => {
    offset.current = room.serverNow - Date.now();
    if (packet.full) setAutoNotice(null);
    else for (const notice of packet.autoPlayed ?? []) if (!seenAutoNotices.current.has(notice.id)) {
      seenAutoNotices.current.add(notice.id);
      const number = room.members.find(m => m.playerId === notice.playerId)?.number;
      setAutoNotice({ text: `P${number ?? notice.playerId.replace('p', '')}${notice.reason === 'TIMEOUT' ? '思考超时' : '离线'}，已进入托管。`, until: Date.now() + 2500 });
    }
    if (packet.full || !queue.current) {
      queue.current?.dispose(); if (rollTimer.current) clearTimeout(rollTimer.current);
      queue.current = makeQueue(authoritative); setSnapshot(authoritative); setMovement(null); setNotice(null); setBusy(false); setRolling(false);
      lastSeq.current = room.events.at(-1)?.seq ?? 0;
    } else {
      const frames = packet.frames.filter(f => f.event.seq > lastSeq.current);
      if (frames.length) {
        lastSeq.current = frames.at(-1)!.event.seq;
        const enqueue = () => { for (const f of frames) queue.current?.enqueue(f.event, f.snapshot); };
        if (frames.some(f => f.event.type === 'DICE_ROLLED')) { setBusy(true); setRolling(true); soundFx.playDiceRoll(); rollTimer.current = setTimeout(() => { setRolling(false); enqueue(); }, 700); }
        else enqueue();
      } else if (!queue.current.busy && !rolling) setSnapshot(authoritative);
    }
    if (!authoritative.activeTrade) setShowTrade(false);
    setInteraction(null); setConfirmation(null); setBankruptConfirm(false);
  }, [packet]);
  useEffect(() => () => { queue.current?.dispose(); queue.current = null; if (rollTimer.current) clearTimeout(rollTimer.current); }, []);
  useEffect(() => { setBid((snapshot.auction?.highestBid ?? 0) + (snapshot.auction?.minIncrement ?? 0)); }, [snapshot.auction?.highestBid, snapshot.auction?.currentBidderId]);
  const send = async (type: string, payload: Record<string, unknown> = {}) => {
    if (!connected || pending) return;
    setPending(true); onError('');
    try { await connection.command(type, payload, { roomId: room.id, decisionId: room.decision?.id, configRevision: room.configRevision }); }
    catch (e) { onError(e instanceof Error ? e.message : '操作失败'); }
    finally { setPending(false); }
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || (e.target as HTMLElement).closest('input,select,textarea,button,[role=dialog]') || !canAct || snapshot.activeTrade || debt) return;
      if (snapshot.turnPhase === 'TURN_START' || snapshot.mustRollAgain) { e.preventDefault(); void send('ROLL'); }
      else if (snapshot.turnPhase === 'ACTIONS_ALLOWED') { e.preventDefault(); void send('END'); }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [canAct, snapshot, debt, room.decision?.id]);
  const btn = (label: string, click: () => void, disabled = !canAct) => <button className="net-button" disabled={disabled} onClick={click}>{label}</button>;
  const highlight = interaction ? snapshot.tiles.filter(t => (interaction === 'MORTGAGE' ? room.permissions[playerId]?.[t.id]?.mortgage : room.permissions[playerId]?.[t.id]?.redeem)?.success).map(t => t.id) : undefined;
  const tileClick = (id: number) => {
    if (interaction) {
      if (canAct && highlight?.includes(id)) { if (debt) void send('MORTGAGE', { tileId: id }); else setConfirmation(id); }
      return;
    }
    const tile = getTile(id); if (tile.type === 'CHANCE') setCards('CHANCE'); else if (tile.type === 'CHEST') setCards('COMMUNITY_CHEST'); else setSelected(id);
  };
  const cardsFor = (ids: string[]) => <div className="player-list-panel" data-player-count={ids.length}>{snapshot.players.filter(p => ids.includes(p.id)).map(p => <PlayerCard key={p.id} player={p} isCurrentTurn={p.id === operating.id} tiles={snapshot.tiles} engine={model} pendingDebtAmount={model.debt(p.id)} isManaged={!p.isAI && room.managedIds.includes(p.id)} managedDisabled={!connected || pending} onToggleManaged={p.id === playerId && !p.isAI ? () => send('MANAGED', { enabled: !managed }) : undefined} onHighlightChange={setOwnerHighlight}/>)}</div>;
  const left = room.team ? snapshot.players.filter(p => p.teamId === 'A') : snapshot.players.filter((_, i) => i % 2 === 0);
  const right = snapshot.players.filter(p => !left.some(q => q.id === p.id));
  const seconds = room.decision?.deadline ? Math.max(0, Math.ceil((room.decision.deadline - Math.max(now + offset.current, room.notBefore)) / 1000)) : null;
  const incoming = snapshot.activeTrade && [snapshot.activeTrade.senderId, snapshot.activeTrade.receiverId].includes(playerId);
  let special: React.ReactNode = null;
  if (confirmation !== null && interaction) special = <div className="net-special"><strong>{interaction === 'MORTGAGE' ? '抵押' : '赎回'}{getTile(confirmation).name}</strong><p>{interaction === 'MORTGAGE' ? '可获得' : '需支付'} {formatCurrency(interaction === 'MORTGAGE' ? Number(room.permissions[playerId][confirmation].mortgage.data?.mortgageValue ?? 0) : calculateUnmortgageCost(getTile(confirmation), snapshot.tiles[confirmation]))}</p>{btn('确认', () => { send(interaction === 'MORTGAGE' ? 'MORTGAGE' : 'REDEEM', { tileId: confirmation }); setConfirmation(null); })}{btn('取消', () => setConfirmation(null), false)}</div>;
  else if (snapshot.auction) special = <div className="net-special"><strong>拍卖 · {getTile(snapshot.auction.tileId).name}</strong><p>最高出价 {formatCurrency(snapshot.auction.highestBid)}</p><label>你的出价（$）<input type="number" min={(snapshot.auction.highestBid + snapshot.auction.minIncrement) / 10000} step="1" value={bid / 10000} disabled={!canAct} onChange={e => setBid(Number(e.target.value) * 10000)}/></label>{btn('出价', () => send('BID', { amount: bid }), !canAct || !Number.isSafeInteger(bid) || bid < snapshot.auction.highestBid + snapshot.auction.minIncrement || bid > operating.cash)}{btn('弃权', () => send('PASS_AUCTION'))}</div>;
  else if (debt) special = <><DebtActions engine={model} debt={debt} player={operating} disabled={!canAct} onMortgage={id => send('MORTGAGE', { tileId: id })} onSellHouse={id => send('SELL', { tileId: id })} onResolve={() => send('RESOLVE_DEBT')}/>{canAct && <div className="net-bankrupt">{bankruptConfirm ? <>{btn('确认破产', () => send('BANKRUPT'))}{btn('取消', () => setBankruptConfirm(false), false)}</> : <button onClick={() => setBankruptConfirm(true)}>宣告破产</button>}</div>}</>;
  return <div ref={fullscreen.ref} data-game-fullscreen={fullscreen.active} className="game-screen online-game h-screen w-screen flex flex-col overflow-hidden bg-slate-950">
    <header className="net-game-header"><strong>大富翁 · 世界之旅</strong><span>房间 {room.code} · 第 {snapshot.round} 轮</span><span>{myself.nickname} · P{myself.number}{room.team ? ` · ${local.teamId}队` : ''}</span><div>{bgmControls}<button type="button" className="net-button" aria-label="进入全屏" onClick={fullscreen.toggle}>⛶ 全屏</button>{btn(showLogs ? '关闭日志' : '行动日志', () => setShowLogs(!showLogs), false)}{btn(leaveConfirm ? '确认离开（本局托管）' : '离开游戏', () => leaveConfirm ? onLeave() : setLeaveConfirm(true), pending || !connected)}{leaveConfirm && btn('取消', () => setLeaveConfirm(false), false)}</div></header>
    <FullscreenOverlay active={fullscreen.active} error={fullscreen.error} onExit={fullscreen.toggle}>{bgmControls}</FullscreenOverlay>
    {!connected && <div role="status" className="net-warning">连接已断开，正在恢复；当前操作已禁用。</div>}
    {error && <div role="alert" className="net-warning">{error}</div>}
    {autoNotice && autoNotice.until > now && <div role="status" className="net-auto-notice">{autoNotice.text}</div>}
    <main className="flex-1 min-h-0 overflow-auto relative"><section className="min-w-max min-h-full p-2 flex items-center justify-center">
      <BoardCanvas players={snapshot.players} tiles={snapshot.tiles} currentPlayerId={snapshot.currentPlayerId} onTileClick={tileClick} selectedTileId={selected} movingPlayerId={movement?.playerId ?? null} targetPosition={movement?.to ?? null} freeParkingPool={snapshot.freeParkingPool} highlightTileIds={highlight} highlightOwnerId={ownerHighlight} interactionMode={interaction} managedMotion movement={movement} onMovementComplete={() => { if (movement) queue.current?.completeMovement(movement.id); }} salaryAmount={room.config.salaryAmount}>
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none"><div className="board-hub-grid pointer-events-auto">{cardsFor(left.map(p => p.id))}<div className="h-full min-h-0">
          {special ? <div className="dice-panel h-full rounded-2xl p-3 flex flex-col gap-2"><div className="net-decision"><span>P{operating.id.replace('p', '')}</span><span role="timer">{seconds === null ? '不限时' : `${seconds}s`}</span><span>{canAct ? '轮到你操作' : '等待对方'}</span></div>{special}<div className="net-property-actions">{btn(interaction === 'MORTGAGE' ? '取消抵押' : '抵押', () => setInteraction(interaction === 'MORTGAGE' ? null : 'MORTGAGE'), !canAct || !snapshot.tiles.some(t => room.permissions[playerId]?.[t.id]?.mortgage.success))}{btn(interaction === 'UNMORTGAGE' ? '取消赎回' : '赎回', () => setInteraction(interaction === 'UNMORTGAGE' ? null : 'UNMORTGAGE'), !canAct || !snapshot.tiles.some(t => room.permissions[playerId]?.[t.id]?.redeem.success))}</div></div> : <DiceView lastRoll={snapshot.lastRoll} currentPlayer={operating} turnPhase={snapshot.turnPhase} mustRollAgain={snapshot.mustRollAgain} consecutiveDoubles={snapshot.consecutiveDoubles} onRollDice={() => send('ROLL')} onPayBail={() => send('BAIL')} onUseJailCard={() => send('JAIL_CARD')} onEndTurn={() => send('END')} onOpenTrade={() => setShowTrade(true)} allowTrading={room.config.allowTrading && !snapshot.activeTrade} disabled={!canAct || !!snapshot.activeTrade} rolling={rolling} countdown={seconds === null ? null : { seconds }} canMortgage={canAct && snapshot.tiles.some(t => room.permissions[playerId]?.[t.id]?.mortgage.success)} canUnmortgage={canAct && snapshot.tiles.some(t => room.permissions[playerId]?.[t.id]?.redeem.success)} interactionMode={interaction} onToggleMortgageMode={() => setInteraction(interaction === 'MORTGAGE' ? null : 'MORTGAGE')} onToggleUnmortgageMode={() => setInteraction(interaction === 'UNMORTGAGE' ? null : 'UNMORTGAGE')}/>} 
        </div>{cardsFor(right.map(p => p.id))}</div></div>
        {notice && <div className="absolute inset-x-0 action-popup-position flex justify-center pointer-events-none"><div key={notice.event.seq} className="action-popup-animation rounded-xl px-6 py-3 bg-slate-900/95 text-amber-100 border border-amber-400/40 shadow-xl" style={{ animationDuration: `${notice.durationMs}ms` }}>{formatPopupEvent(notice.event, notice.snapshot.players)}</div></div>}
      </BoardCanvas>
    </section>{incoming && !showTrade && !busy && <div className="net-trade-prompt">交易等待处理 {btn('查看交易', () => setShowTrade(true), locked || managed)}</div>}</main>
    {showTrade && !busy && <TradeModal embedded currentPlayer={current} viewingPlayerId={playerId} players={snapshot.players} tiles={snapshot.tiles} engine={model} activeTrade={snapshot.activeTrade} onClose={() => setShowTrade(false)} onProposeTrade={data => send('PROPOSE_TRADE', data).then(() => setShowTrade(false))} onAcceptTrade={() => send('ACCEPT_TRADE')} onRejectTrade={() => send('REJECT_TRADE')} onCounterTrade={(_, data) => send('COUNTER_TRADE', data)} onCancelTrade={() => send('CANCEL_TRADE')}/>} 
    {snapshot.turnPhase === 'AWAITING_BUY_DECISION' && room.decision?.playerId === playerId && !managed && !busy && !rolling && !interaction && <BuyDecisionModal tileId={current.position} player={current} onBuy={() => send('BUY')} onPass={() => send('PASS')} disabled={!canAct} isAuctionEnabled={room.config.mandatoryAuction}/>}
    {selected !== null && <PropertyModal tileId={selected} tiles={snapshot.tiles} players={snapshot.players} currentPlayerId={playerId} engine={model} onClose={() => setSelected(null)}/>} 
    {cards && <CardsModal deck={cards} onClose={() => setCards(null)}/>} 
    {showLogs && <EventLog events={room.events} players={snapshot.players} onClose={() => setShowLogs(false)}/>} 
    {snapshot.isGameOver && !busy && <GameOverModal winner={snapshot.winner} players={snapshot.players} engine={model} restartDisabled={!host || pending || !connected} restartLabel={host ? '返回房间再来一局' : '等待房主返回房间'} onRestart={() => send('RETURN_LOBBY')}/>} 
  </div>;
}
