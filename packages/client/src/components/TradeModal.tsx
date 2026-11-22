import React, { useState, useMemo } from 'react';
import {
  PlayerState,
  TileRuntimeState,
  MonopolyEngine,
  TradeProposal,
  getTile,
  getColorGroupTiles,
} from '@monopoly/core';
import { COLOR_GROUP_PALETTE, formatCurrency, formatFullCurrency, toDisplayMoney, fromDisplayMoney } from '../utils/boardLayout.js';

interface TradeModalProps {
  embedded?: boolean;
  currentPlayer: PlayerState;
  viewingPlayerId?: string; // P0-B: 支持热座切换视角玩家 ID
  players: readonly PlayerState[];
  tiles: readonly TileRuntimeState[];
  engine: Pick<MonopolyEngine, 'canOfferPropertyForTrade' | 'validateTradeProposal'>;
  activeTrade: TradeProposal | null;
  initialTargetPlayerId?: string;
  onClose: () => void;
  onProposeTrade: (proposal: {
    receiverId: string;
    offeredPropertyIds: number[];
    offeredCash: number;
    requestedPropertyIds: number[];
    requestedCash: number;
  }) => void;
  onAcceptTrade: (actorId: string) => void;
  onRejectTrade: (actorId: string) => void;
  onCounterTrade: (actorId: string, counter: {
    offeredPropertyIds: number[];
    offeredCash: number;
    requestedPropertyIds: number[];
    requestedCash: number;
  }) => void;
  onCancelTrade: (actorId: string) => void;
}

export const TradeModal: React.FC<TradeModalProps> = ({
  embedded = false,
  currentPlayer,
  viewingPlayerId,
  players,
  tiles,
  engine,
  activeTrade,
  initialTargetPlayerId,
  onClose,
  onProposeTrade,
  onAcceptTrade,
  onRejectTrade,
  onCounterTrade,
  onCancelTrade,
}) => {
  // P0-B: 当前弹窗审阅者/查看者（优先 viewingPlayerId，回退 currentPlayer）
  const viewerId = viewingPlayerId || currentPlayer.id;
  const viewer = players.find((p) => p.id === viewerId) || currentPlayer;

  // 其他未破产玩家候选（相对于当前查看者 viewer）
  const opponentCandidates = useMemo(
    () => players.filter((p) => p.id !== viewer.id && !p.isBankrupt),
    [players, viewer.id]
  );

  // 模式状态：新建交易 / 接收审批 / 还价编辑
  const isIncoming = activeTrade && activeTrade.status === 'PENDING' && activeTrade.receiverId === viewer.id;
  const isWaiting = activeTrade && activeTrade.status === 'PENDING' && activeTrade.senderId === viewer.id;

  const [isCounterMode, setIsCounterMode] = useState<boolean>(false);

  // 目标玩家选择
  const [selectedOpponentId, setSelectedOpponentId] = useState<string>(() => {
    if (activeTrade) {
      return activeTrade.receiverId === viewer.id ? activeTrade.senderId : activeTrade.receiverId;
    }
    if (initialTargetPlayerId && opponentCandidates.some((p) => p.id === initialTargetPlayerId)) {
      return initialTargetPlayerId;
    }
    return opponentCandidates[0]?.id || '';
  });

  const selectedOpponent = players.find((p) => p.id === selectedOpponentId) || opponentCandidates[0];

  // 我方出资与索要出资表单状态
  const [offeredPropertyIds, setOfferedPropertyIds] = useState<number[]>([]);
  const [offeredCash, setOfferedCash] = useState<number>(0);
  const [requestedPropertyIds, setRequestedPropertyIds] = useState<number[]>([]);
  const [requestedCash, setRequestedCash] = useState<number>(0);

  // 进入还价模式时，预填对调后的方案
  const enterCounterMode = () => {
    if (!activeTrade) return;
    setIsCounterMode(true);
    // 对调：原接收方出让原索要的地契和现金，索要原出让的地契和现金
    setOfferedPropertyIds([...activeTrade.requestedPropertyIds]);
    setOfferedCash(activeTrade.requestedCash);
    setRequestedPropertyIds([...activeTrade.offeredPropertyIds]);
    setRequestedCash(activeTrade.offeredCash);
  };

  // 切换我方出让地产勾选
  const toggleOfferedProperty = (id: number) => {
    setOfferedPropertyIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // 切换索要对方地产勾选
  const toggleRequestedProperty = (id: number) => {
    setRequestedPropertyIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // 检查地产是否因同色组有房而不可交易
  const checkPropertyTradeable = (playerId: string, tileId: number) => {
    return engine.canOfferPropertyForTrade(playerId, tileId);
  };

  // 实时校验交易提议是否合法
  const validationResult = useMemo(() => {
    if (isIncoming && !isCounterMode) return { success: true, message: '' };
    if (!selectedOpponent) return { success: false, message: '请选择交易对象' };

    if (isCounterMode) {
      // 还价校验：我方为 counterSender，对方为 counterReceiver
      if (viewer.cash < offeredCash) {
        return { success: false, message: `您的现金不足（持有 ${formatCurrency(viewer.cash)}）` };
      }
      if (selectedOpponent.cash < requestedCash) {
        return { success: false, message: `对方现金不足（持有 ${formatCurrency(selectedOpponent.cash)}）` };
      }
      if (
        offeredPropertyIds.length === 0 &&
        offeredCash === 0 &&
        requestedPropertyIds.length === 0 &&
        requestedCash === 0
      ) {
        return { success: false, message: '还价提议内容不能全为空' };
      }
      return { success: true, message: '还价提议合法' };
    }

    return engine.validateTradeProposal({
      senderId: viewer.id,
      receiverId: selectedOpponent.id,
      offeredPropertyIds,
      offeredCash,
      requestedPropertyIds,
      requestedCash,
    });
  }, [
    isIncoming,
    isCounterMode,
    selectedOpponent,
    viewer,
    offeredPropertyIds,
    offeredCash,
    requestedPropertyIds,
    requestedCash,
    engine,
  ]);

  // 检测交易是否能帮助某一方集齐同色组
  const synergyAlerts = useMemo(() => {
    if (!selectedOpponent) return [];
    const alerts: { text: string; type: 'success' | 'warning' }[] = [];

    // 检测我方是否会集齐
    const myFutureProps = [
      ...viewer.properties.filter((id) => !offeredPropertyIds.includes(id)),
      ...requestedPropertyIds,
    ];
    for (const tileId of requestedPropertyIds) {
      const def = getTile(tileId);
      if (def.colorGroup) {
        const groupTiles = getColorGroupTiles(def.colorGroup);
        const count = myFutureProps.filter((id) => getTile(id).colorGroup === def.colorGroup).length;
        if (count >= groupTiles.length) {
          alerts.push({
            text: `🌟 达成后您将集齐【${def.colorGroup}】色组垄断！`,
            type: 'success',
          });
          break;
        }
      }
    }

    // 检测对方是否会集齐
    const oppFutureProps = [
      ...selectedOpponent.properties.filter((id) => !requestedPropertyIds.includes(id)),
      ...offeredPropertyIds,
    ];
    for (const tileId of offeredPropertyIds) {
      const def = getTile(tileId);
      if (def.colorGroup) {
        const groupTiles = getColorGroupTiles(def.colorGroup);
        const count = oppFutureProps.filter((id) => getTile(id).colorGroup === def.colorGroup).length;
        if (count >= groupTiles.length) {
          alerts.push({
            text: `⚠️ 警惕：达成后【${selectedOpponent.name}】将集齐【${def.colorGroup}】色组！`,
            type: 'warning',
          });
          break;
        }
      }
    }

    return alerts;
  }, [viewer, selectedOpponent, offeredPropertyIds, requestedPropertyIds]);

  const handleSubmit = () => {
    if (!selectedOpponent) return;

    if (isCounterMode) {
      if (!activeTrade) return;
      onCounterTrade(activeTrade.receiverId, {
        offeredPropertyIds,
        offeredCash,
        requestedPropertyIds,
        requestedCash,
      });
      setIsCounterMode(false);
    } else {
      onProposeTrade({
        receiverId: selectedOpponent.id,
        offeredPropertyIds,
        offeredCash,
        requestedPropertyIds,
        requestedCash,
      });
    }
  };

  // 1. 发起方等待响应视图
  if (isWaiting) {
    const receiver = players.find((p) => p.id === activeTrade.receiverId);
    return (
      <div className={embedded ? "network-trade-sheet" : "fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"}>
        <div className="bg-slate-900 border border-amber-500/50 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl p-6 text-center text-slate-100 space-y-4">
          <div className="text-4xl animate-pulse">⏳</div>
          <h2 className="text-xl font-black text-amber-400">交易提议已发出</h2>
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>正在等待【<strong className="text-amber-300">{receiver?.name || activeTrade.receiverId}</strong>】考虑与决策...</span>
            {activeTrade.proposedInRound && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-400">
                第 {activeTrade.proposedInRound} 轮
              </span>
            )}
          </div>

          <div className="p-3 rounded-2xl bg-slate-800/60 border border-slate-700/60 text-xs text-left space-y-2">
            <div>
              <span className="text-slate-400">我方提供：</span>
              <span className="font-bold text-amber-300">
                {activeTrade.offeredPropertyIds.map((id) => getTile(id).name).join('、') || '无地产'}
                {activeTrade.offeredCash > 0 && ` + ${formatCurrency(activeTrade.offeredCash)}`}
              </span>
            </div>
            <div>
              <span className="text-slate-400">我方索要：</span>
              <span className="font-bold text-sky-300">
                {activeTrade.requestedPropertyIds.map((id) => getTile(id).name).join('、') || '无地产'}
                {activeTrade.requestedCash > 0 && ` + ${formatCurrency(activeTrade.requestedCash)}`}
              </span>
            </div>
          </div>

          <button
            onClick={() => onCancelTrade(activeTrade.senderId)}
            className="w-full py-2.5 rounded-xl font-bold bg-rose-600/80 hover:bg-rose-600 text-white transition active:scale-95 text-xs shadow-md"
          >
            撤回交易提议
          </button>
        </div>
      </div>
    );
  }

  // 2. 审批别人发给我的交易提议视图（非还价编辑时）
  if (isIncoming && !isCounterMode) {
    const sender = players.find((p) => p.id === activeTrade.senderId);
    return (
      <div className={embedded ? "network-trade-sheet" : "fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"}>
        <div className="bg-slate-900 border border-amber-500/60 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
          {/* 头部 */}
          <div className="bg-gradient-to-r from-amber-600 to-yellow-600 p-5 text-slate-950 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="text-3xl">🤝</span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-black">收到来自【{sender?.name}】的交易提议</h2>
                  {activeTrade.proposedInRound && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/20 text-slate-900 font-bold">
                      第 {activeTrade.proposedInRound} 轮
                    </span>
                  )}
                </div>
                <div className="text-xs font-semibold opacity-90">请审阅对方出价并做出选择</div>
              </div>
            </div>
            <button
              onClick={() => onRejectTrade(activeTrade.receiverId)}
              className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center font-bold text-slate-900 transition"
            >
              ✕
            </button>
          </div>

          {/* 对比主体 */}
          <div className="p-5 flex-1 overflow-y-auto space-y-4 text-xs text-slate-200">
            <div className="grid grid-cols-2 gap-3">
              {/* 对方愿提供的 */}
              <div className="p-3.5 rounded-2xl bg-slate-800/70 border border-emerald-500/40 space-y-2">
                <div className="font-extrabold text-emerald-400 flex items-center gap-1.5 text-sm">
                  <span>📥</span> 对方愿意提供
                </div>
                <div className="text-[11px] text-slate-400">现金出资：</div>
                <div className="text-lg font-black text-emerald-300">
                  {formatFullCurrency(activeTrade.offeredCash)}
                </div>

                <div className="text-[11px] text-slate-400 pt-1">出让地契列表：</div>
                {activeTrade.offeredPropertyIds.length === 0 ? (
                  <div className="text-slate-500 italic">无地契</div>
                ) : (
                  <div className="space-y-1.5">
                    {activeTrade.offeredPropertyIds.map((id) => {
                      const t = getTile(id);
                      const pal = t.colorGroup ? COLOR_GROUP_PALETTE[t.colorGroup] : null;
                      const isMort = tiles[id]?.isMortgaged;
                      return (
                        <div
                          key={id}
                          className="p-1.5 rounded-lg bg-slate-900/80 border border-slate-700/60 flex items-center justify-between"
                        >
                          <div className="flex items-center gap-1.5">
                            {pal && <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pal.bg }} />}
                            <span className="font-bold text-slate-200">{t.name}</span>
                          </div>
                          {isMort && <span className="text-[10px] text-rose-400 font-semibold">(已抵押)</span>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 对方索要我的 */}
              <div className="p-3.5 rounded-2xl bg-slate-800/70 border border-amber-500/40 space-y-2">
                <div className="font-extrabold text-amber-400 flex items-center gap-1.5 text-sm">
                  <span>📤</span> 对方索要您的
                </div>
                <div className="text-[11px] text-slate-400">现金索要：</div>
                <div className="text-lg font-black text-amber-300">
                  {formatFullCurrency(activeTrade.requestedCash)}
                </div>

                <div className="text-[11px] text-slate-400 pt-1">索要地契列表：</div>
                {activeTrade.requestedPropertyIds.length === 0 ? (
                  <div className="text-slate-500 italic">无地契</div>
                ) : (
                  <div className="space-y-1.5">
                    {activeTrade.requestedPropertyIds.map((id) => {
                      const t = getTile(id);
                      const pal = t.colorGroup ? COLOR_GROUP_PALETTE[t.colorGroup] : null;
                      const isMort = tiles[id]?.isMortgaged;
                      return (
                        <div
                          key={id}
                          className="p-1.5 rounded-lg bg-slate-900/80 border border-slate-700/60 flex items-center justify-between"
                        >
                          <div className="flex items-center gap-1.5">
                            {pal && <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pal.bg }} />}
                            <span className="font-bold text-slate-200">{t.name}</span>
                          </div>
                          {isMort && <span className="text-[10px] text-rose-400 font-semibold">(已抵押)</span>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 协同提示 */}
            {synergyAlerts.length > 0 && (
              <div className="space-y-1">
                {synergyAlerts.map((alt, i) => (
                  <div
                    key={i}
                    className={`p-2 rounded-xl text-xs font-bold border ${
                      alt.type === 'success'
                        ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50'
                        : 'bg-amber-950/60 text-amber-300 border-amber-700/50'
                    }`}
                  >
                    {alt.text}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 审批操作按钮组 */}
          <div className="p-4 bg-slate-950/80 border-t border-slate-800 flex gap-2.5">
            <button
              onClick={() => onRejectTrade(activeTrade.receiverId)}
              className="flex-1 py-2.5 rounded-xl font-bold bg-slate-800 hover:bg-slate-700 text-rose-300 transition text-xs"
            >
              拒绝 ❌
            </button>
            <button
              onClick={enterCounterMode}
              className="flex-1 py-2.5 rounded-xl font-bold bg-sky-600 hover:bg-sky-500 text-white transition text-xs shadow-md"
            >
              发起还价 🔁
            </button>
            <button
              onClick={() => onAcceptTrade(activeTrade.receiverId)}
              className="flex-1 py-2.5 rounded-xl font-black bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 shadow-lg shadow-emerald-500/20 active:scale-95 transition text-xs"
            >
              同意交易 ✅
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. 发起新交易提议 / 还价提议编辑视图
  return (
    <div className={embedded ? "network-trade-sheet" : "fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"}>
      <div className="bg-slate-900 border border-slate-700/90 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* 顶部标题 */}
        <div className="bg-gradient-to-r from-amber-600 to-yellow-600 p-4 text-slate-950 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-3xl">🤝</span>
            <div>
              <h2 className="text-xl font-black">
                {isCounterMode ? '针对现有提议进行还价 (Counter-Offer)' : '商业交易中心 (自由置换)'}
              </h2>
              <div className="text-xs font-semibold opacity-90">
                双向自选地契与现金对价，达成互利共赢
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center font-bold text-slate-900 transition"
          >
            ✕
          </button>
        </div>

        {/* 目标对手切换（若非还价模式） */}
        {!isCounterMode && (
          <div className="px-5 pt-3 flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-800">
            <span className="text-xs font-bold text-slate-400 whitespace-nowrap">选择交易对象：</span>
            {opponentCandidates.map((opp) => (
              <button
                key={opp.id}
                type="button"
                onClick={() => {
                  setSelectedOpponentId(opp.id);
                  setRequestedPropertyIds([]);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap border ${
                  selectedOpponentId === opp.id
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: opp.color }} />
                <span>{opp.name}</span>
                <span className="text-[10px] opacity-75">({formatCurrency(opp.cash)})</span>
              </button>
            ))}
          </div>
        )}

        {/* 双向选择栏目 */}
        <div className="p-4 flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-200">
          {/* 左侧：我方出资 */}
          <div className="p-3.5 rounded-2xl bg-slate-800/50 border border-slate-700/60 flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-700/50">
              <span className="font-extrabold text-amber-400 flex items-center gap-1.5 text-sm">
                <span>📤</span> 我方出资 (My Offer)
              </span>
              <span className="text-[11px] text-slate-400">
                现金结余: <strong className="text-emerald-400">{formatCurrency(viewer.cash)}</strong>
              </span>
            </div>

            {/* 现金出资 */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-300 block">出资金额 ($)：</label>
              <input
                type="number"
                min={0}
                max={toDisplayMoney(viewer.cash)}
                step={1}
                value={toDisplayMoney(offeredCash)}
                onChange={(e) => setOfferedCash(Math.max(0, fromDisplayMoney(Number(e.target.value))))}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-sm font-black text-amber-300 focus:outline-none focus:border-amber-400"
              />
              <div className="flex gap-1.5 pt-0.5">
                {[500_000, 1_000_000, 2_000_000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setOfferedCash((prev) => Math.min(viewer.cash, prev + amt))}
                    className="flex-1 py-1 rounded-lg bg-slate-700/70 hover:bg-slate-700 text-[10px] font-bold text-slate-300 transition"
                  >
                    +{formatCurrency(amt)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setOfferedCash(0)}
                  className="px-2 py-1 rounded-lg bg-slate-700/70 hover:bg-slate-700 text-[10px] font-bold text-slate-400 transition"
                >
                  清零
                </button>
              </div>
            </div>

            {/* 地契出让列表 */}
            <div className="space-y-1.5 flex-1 flex flex-col min-h-0">
              <span className="text-[11px] font-bold text-slate-300 block">出让地契列表：</span>
              <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                {viewer.properties.length === 0 ? (
                  <div className="text-slate-500 italic py-2">您当前暂无任何地产</div>
                ) : (
                  viewer.properties.map((id) => {
                    const tile = getTile(id);
                    const pal = tile.colorGroup ? COLOR_GROUP_PALETTE[tile.colorGroup] : null;
                    const isMort = tiles[id]?.isMortgaged;
                    const tradeCheck = checkPropertyTradeable(viewer.id, id);
                    const isSelected = offeredPropertyIds.includes(id);

                    return (
                      <label
                        key={id}
                        className={`flex items-center justify-between p-2 rounded-xl border transition cursor-pointer ${
                          !tradeCheck.success
                            ? 'bg-slate-900/40 border-slate-800 opacity-50 cursor-not-allowed'
                            : isSelected
                            ? 'bg-amber-950/40 border-amber-500/70 text-amber-200'
                            : 'bg-slate-900/70 border-slate-700/60 hover:bg-slate-750 text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={!tradeCheck.success}
                            onChange={() => toggleOfferedProperty(id)}
                            className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                          />
                          {pal && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: pal.bg }} />}
                          <span className="font-bold truncate text-xs">{tile.name}</span>
                        </div>
                        <div className="text-right shrink-0 flex items-center gap-1.5">
                          {isMort && <span className="text-[9px] text-rose-400 font-semibold">(已抵押)</span>}
                          {!tradeCheck.success ? (
                            <span className="text-[9px] text-amber-400 font-bold">(有房禁售)</span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-semibold">{formatCurrency(tile.price || 0)}</span>
                          )}
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* 右侧：对方出资 */}
          <div className="p-3.5 rounded-2xl bg-slate-800/50 border border-slate-700/60 flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-700/50">
              <span className="font-extrabold text-sky-400 flex items-center gap-1.5 text-sm">
                <span>📥</span> 对方出资 (Their Offer)
              </span>
              <span className="text-[11px] text-slate-400">
                对方现金: <strong className="text-emerald-400">{formatCurrency(selectedOpponent?.cash || 0)}</strong>
              </span>
            </div>

            {/* 索要现金 */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-300 block">索要金额 ($)：</label>
              <input
                type="number"
                min={0}
                max={toDisplayMoney(selectedOpponent?.cash || 0)}
                step={1}
                value={toDisplayMoney(requestedCash)}
                onChange={(e) => setRequestedCash(Math.max(0, fromDisplayMoney(Number(e.target.value))))}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-sm font-black text-sky-300 focus:outline-none focus:border-sky-400"
              />
              <div className="flex gap-1.5 pt-0.5">
                {[500_000, 1_000_000, 2_000_000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setRequestedCash((prev) => Math.min(selectedOpponent?.cash || 0, prev + amt))}
                    className="flex-1 py-1 rounded-lg bg-slate-700/70 hover:bg-slate-700 text-[10px] font-bold text-slate-300 transition"
                  >
                    +{formatCurrency(amt)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setRequestedCash(0)}
                  className="px-2 py-1 rounded-lg bg-slate-700/70 hover:bg-slate-700 text-[10px] font-bold text-slate-400 transition"
                >
                  清零
                </button>
              </div>
            </div>

            {/* 索要地契列表 */}
            <div className="space-y-1.5 flex-1 flex flex-col min-h-0">
              <span className="text-[11px] font-bold text-slate-300 block">索要地契列表：</span>
              <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                {!selectedOpponent || selectedOpponent.properties.length === 0 ? (
                  <div className="text-slate-500 italic py-2">对方当前暂无任何地产</div>
                ) : (
                  selectedOpponent.properties.map((id) => {
                    const tile = getTile(id);
                    const pal = tile.colorGroup ? COLOR_GROUP_PALETTE[tile.colorGroup] : null;
                    const isMort = tiles[id]?.isMortgaged;
                    const tradeCheck = checkPropertyTradeable(selectedOpponent.id, id);
                    const isSelected = requestedPropertyIds.includes(id);

                    return (
                      <label
                        key={id}
                        className={`flex items-center justify-between p-2 rounded-xl border transition cursor-pointer ${
                          !tradeCheck.success
                            ? 'bg-slate-900/40 border-slate-800 opacity-50 cursor-not-allowed'
                            : isSelected
                            ? 'bg-sky-950/40 border-sky-500/70 text-sky-200'
                            : 'bg-slate-900/70 border-slate-700/60 hover:bg-slate-750 text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={!tradeCheck.success}
                            onChange={() => toggleRequestedProperty(id)}
                            className="rounded border-slate-700 text-sky-500 focus:ring-sky-500"
                          />
                          {pal && <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: pal.bg }} />}
                          <span className="font-bold truncate text-xs">{tile.name}</span>
                        </div>
                        <div className="text-right shrink-0 flex items-center gap-1.5">
                          {isMort && <span className="text-[9px] text-rose-400 font-semibold">(已抵押)</span>}
                          {!tradeCheck.success ? (
                            <span className="text-[9px] text-amber-400 font-bold">(有房禁购)</span>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-semibold">{formatCurrency(tile.price || 0)}</span>
                          )}
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 底部信息提示与按钮 */}
        <div className="p-4 bg-slate-950/90 border-t border-slate-800 space-y-3">
          {/* 色组达成提要 */}
          {synergyAlerts.length > 0 && (
            <div className="space-y-1">
              {synergyAlerts.map((alt, i) => (
                <div
                  key={i}
                  className={`p-2 rounded-xl text-xs font-bold border ${
                    alt.type === 'success'
                      ? 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50'
                      : 'bg-amber-950/60 text-amber-300 border-amber-700/50'
                  }`}
                >
                  {alt.text}
                </div>
              ))}
            </div>
          )}

          {/* 校验错误提示 */}
          {!validationResult.success && (
            <div className="text-xs text-rose-400 font-bold flex items-center gap-1.5">
              <span>⚠️</span>
              <span>{validationResult.message}</span>
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={() => {
                if (isCounterMode) setIsCounterMode(false);
                else onClose();
              }}
              className="flex-1 py-2.5 rounded-xl font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 transition text-xs"
            >
              {isCounterMode ? '取消还价' : '关闭'}
            </button>
            <button
              onClick={handleSubmit}
              disabled={!validationResult.success}
              className={`flex-1 py-2.5 rounded-xl font-black text-xs shadow-lg transition active:scale-95 ${
                validationResult.success
                  ? isCounterMode
                    ? 'bg-gradient-to-r from-sky-500 to-indigo-500 hover:from-sky-400 hover:to-indigo-400 text-white shadow-sky-500/20'
                    : 'bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 shadow-amber-500/20'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed shadow-none'
              }`}
            >
              {isCounterMode ? '确认并发送还价提议 🔁' : '发送交易提议 🤝'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
