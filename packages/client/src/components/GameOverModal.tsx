import React, { useEffect, useState, useMemo } from 'react';
import { PlayerState, MonopolyEngine, getTile, getColorGroupTiles } from '@monopoly/core';
import { COLOR_GROUP_PALETTE, formatCurrency, formatFullCurrency, getPlayerShortBadge } from '../utils/boardLayout.js';
import { soundFx } from '../utils/audio.js';

interface GameOverModalProps {
  restartDisabled?: boolean;
  restartLabel?: string;
  winner: PlayerState | null;
  players: readonly PlayerState[];
  engine: Pick<MonopolyEngine, 'getSnapshot' | 'getAssetHistory' | 'calculateTotalAsset' | 'calculateTeamAsset'>;
  onRestart: () => void;
}

type TabType = 'CHART' | 'PROPERTIES' | 'LEADERBOARD';

export const GameOverModal: React.FC<GameOverModalProps> = ({
  restartDisabled = false,
  restartLabel,
  winner,
  players,
  engine,
  onRestart,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('CHART');

  useEffect(() => {
    soundFx.playFanfare();
  }, []);

  const snapshot = useMemo(() => engine.getSnapshot(), [engine]);
  const assetHistory = useMemo(() => engine.getAssetHistory(), [engine]);

  // 按最终总资产降序排序排行榜
  const ranked = useMemo(() => {
    return [...players].sort((a, b) => {
      if (a.isBankrupt && !b.isBankrupt) return 1;
      if (!a.isBankrupt && b.isBankrupt) return -1;
      return engine.calculateTotalAsset(b) - engine.calculateTotalAsset(a);
    });
  }, [players, engine]);

  // 折线图坐标计算
  const chartData = useMemo(() => {
    if (!assetHistory || assetHistory.length === 0) return null;

    const rounds = assetHistory.map((h) => h.round);
    const minRound = Math.min(...rounds);
    const maxRound = Math.max(...rounds);

    let maxVal = 10_000_000;
    for (const h of assetHistory) {
      for (const p of players) {
        const val = h.assets[p.id] || 0;
        if (val > maxVal) maxVal = val;
      }
    }
    // 向上取整至整百万
    maxVal = Math.ceil(maxVal / 5_000_000) * 5_000_000;

    const svgWidth = 520;
    const svgHeight = 220;
    const padding = { top: 20, right: 25, bottom: 35, left: 65 };
    const plotWidth = svgWidth - padding.left - padding.right;
    const plotHeight = svgHeight - padding.top - padding.bottom;

    const getX = (round: number) => {
      if (maxRound === minRound) return padding.left + plotWidth / 2;
      return padding.left + ((round - minRound) / (maxRound - minRound)) * plotWidth;
    };

    const getY = (val: number) => {
      return padding.top + plotHeight - (Math.max(0, val) / maxVal) * plotHeight;
    };

    const lines = players.map((p) => {
      const points = assetHistory.map((h) => {
        const val = h.assets[p.id] || 0;
        return {
          round: h.round,
          val,
          x: getX(h.round),
          y: getY(val),
        };
      });

      const pathStr = points
        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
        .join(' ');

      return {
        player: p,
        points,
        pathStr,
      };
    });

    // Y轴刻度线 (4档)
    const yTicks = [0, maxVal * 0.33, maxVal * 0.66, maxVal].map((val) => ({
      val,
      y: getY(val),
    }));

    return {
      svgWidth,
      svgHeight,
      padding,
      minRound,
      maxRound,
      maxVal,
      lines,
      yTicks,
      rounds,
      getX,
    };
  }, [assetHistory, players]);

  return (
    <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-300">
      <div className="bg-slate-900 border border-amber-500/50 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col text-slate-100 max-h-[92vh]">
        {/* 顶部冠军展台 */}
        <div className="bg-gradient-to-b from-amber-500/25 via-amber-600/10 to-slate-900 p-5 flex flex-col items-center text-center">
          <div className="text-4xl mb-1 animate-bounce">👑</div>
          <h2 className="text-2xl font-black text-amber-400">大富翁终局揭晓</h2>
          <div className="text-xs text-slate-300 mt-0.5">
            恭喜本局最终傲视群雄的商业领袖！
          </div>

          {snapshot.winnerTeamId && (
            <div className="mt-3 rounded-2xl border border-amber-500/70 bg-slate-800/90 px-5 py-3">
              <div className="text-xl font-black text-amber-300">{snapshot.winnerTeamId} 队获胜</div>
              <div className="mt-1 text-sm">{players.filter((p) => p.teamId === snapshot.winnerTeamId).map((p) => p.name).join(' · ')}</div>
              <div className="mt-1 text-xs text-amber-400">队伍总资产：{formatFullCurrency(engine.calculateTeamAsset(snapshot.winnerTeamId))}</div>
            </div>
          )}
          {winner && !snapshot.winnerTeamId && (
            <div className="mt-3 flex items-center gap-3 bg-slate-800/90 border border-amber-500/70 py-2 px-5 rounded-2xl shadow-xl">
              <span
                className="w-9 h-9 rounded-full flex items-center justify-center text-white text-base font-black shadow-md shrink-0"
                style={{ backgroundColor: winner.color }}
              >
                P{getPlayerShortBadge(winner)}
              </span>
              <div className="text-left">
                <div className="font-extrabold text-base text-slate-100">{winner.name}</div>
                <div className="text-xs text-amber-400 font-bold">
                  最终总资产: {formatFullCurrency(engine.calculateTotalAsset(winner))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 标签栏 */}
        <div className="flex border-b border-slate-800 bg-slate-950/60 px-5 pt-1 gap-2 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('CHART')}
            className={`py-2 px-3 font-bold border-b-2 transition ${
              activeTab === 'CHART'
                ? 'border-amber-400 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            📈 资产走势折线图
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('PROPERTIES')}
            className={`py-2 px-3 font-bold border-b-2 transition ${
              activeTab === 'PROPERTIES'
                ? 'border-amber-400 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            🏙️ 地产势力分布
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('LEADERBOARD')}
            className={`py-2 px-3 font-bold border-b-2 transition ${
              activeTab === 'LEADERBOARD'
                ? 'border-amber-400 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            🏆 财富排行榜
          </button>
        </div>

        {/* 面板内容 */}
        <div className="p-4 flex-1 overflow-y-auto min-h-0 text-xs">
          {/* TAB 1: 资产趋势折线图 */}
          {activeTab === 'CHART' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-slate-400 text-[11px] px-1">
                <span>资产演化轨迹 (单位：$)</span>
                <div className="flex items-center gap-3">
                  {players.map((p) => (
                    <div key={p.id} className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                      <span className="text-slate-300 font-semibold">{p.name}</span>
                    </div>
                  ))}
                </div>
              </div>

              {chartData ? (
                <div className="bg-slate-950/90 rounded-2xl border border-slate-800/80 p-2 overflow-x-auto flex justify-center">
                  <svg
                    viewBox={`0 0 ${chartData.svgWidth} ${chartData.svgHeight}`}
                    className="w-full max-w-lg h-auto select-none"
                  >
                    {/* 背景水平网格线与 Y 轴刻度 */}
                    {chartData.yTicks.map((tick, i) => (
                      <g key={i}>
                        <line
                          x1={chartData.padding.left}
                          y1={tick.y}
                          x2={chartData.svgWidth - chartData.padding.right}
                          y2={tick.y}
                          stroke="#334155"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                        <text
                          x={chartData.padding.left - 8}
                          y={tick.y + 3}
                          fill="#94a3b8"
                          fontSize="9"
                          textAnchor="end"
                          fontFamily="sans-serif"
                        >
                          {formatCurrency(tick.val)}
                        </text>
                      </g>
                    ))}

                    {/* X 轴底部线 */}
                    <line
                      x1={chartData.padding.left}
                      y1={chartData.svgHeight - chartData.padding.bottom}
                      x2={chartData.svgWidth - chartData.padding.right}
                      y2={chartData.svgHeight - chartData.padding.bottom}
                      stroke="#475569"
                      strokeWidth="1.5"
                    />

                    {/* X 轴轮数标注 */}
                    {chartData.rounds.map((r, i) => {
                      if (chartData.rounds.length > 10 && i % 2 !== 0 && i !== chartData.rounds.length - 1) {
                        return null;
                      }
                      const x = chartData.getX(r);
                      return (
                        <text
                          key={r}
                          x={x}
                          y={chartData.svgHeight - 12}
                          fill="#94a3b8"
                          fontSize="9"
                          textAnchor="middle"
                          fontFamily="sans-serif"
                        >
                          第{r}轮
                        </text>
                      );
                    })}

                    {/* 各玩家折线 */}
                    {chartData.lines.map(({ player, points, pathStr }) => (
                      <g key={player.id}>
                        <path
                          d={pathStr}
                          fill="none"
                          stroke={player.color}
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity="0.9"
                        />
                        {points.map((pt, i) => (
                          <circle
                            key={i}
                            cx={pt.x}
                            cy={pt.y}
                            r="3"
                            fill={player.color}
                            stroke="#0f172a"
                            strokeWidth="1.5"
                          />
                        ))}
                      </g>
                    ))}
                  </svg>
                </div>
              ) : (
                <div className="text-center py-10 text-slate-500">对局未记录足够的回合资产数据</div>
              )}
            </div>
          )}

          {/* TAB 2: 地产势力分布 */}
          {activeTab === 'PROPERTIES' && (
            <div className="space-y-3">
              {ranked.map((p) => {
                const ownedTiles = p.properties.map((id) => getTile(id));
                const airports = ownedTiles.filter((t) => t.type === 'AIRPORT');
                const utilities = ownedTiles.filter((t) => t.type === 'UTILITY');
                const cities = ownedTiles.filter((t) => t.type === 'PROPERTY');

                let totalHouses = 0;
                let totalHotels = 0;
                for (const id of p.properties) {
                  const r = snapshot.tiles[id];
                  if (r) {
                    if (r.houses === 5) totalHotels += 1;
                    else if (r.houses > 0) totalHouses += r.houses;
                  }
                }

                return (
                  <div
                    key={p.id}
                    className="p-3 rounded-2xl bg-slate-800/50 border border-slate-700/60 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: p.color }} />
                        <span className="font-extrabold text-sm text-slate-200">{p.name}</span>
                        {p.isBankrupt && <span className="text-[10px] text-rose-400 font-bold">(已破产)</span>}
                      </div>
                      <div className="text-amber-400 font-bold">
                        持有地产: {p.properties.length} 处
                      </div>
                    </div>

                    {/* 地产标签矩阵 */}
                    <div className="flex flex-wrap gap-1.5">
                      {ownedTiles.length === 0 ? (
                        <span className="text-slate-500 italic">暂无名下地产</span>
                      ) : (
                        ownedTiles.map((t) => {
                          const pal = t.colorGroup ? COLOR_GROUP_PALETTE[t.colorGroup] : null;
                          const r = snapshot.tiles[t.id];
                          return (
                            <span
                              key={t.id}
                              className="px-2 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1 border"
                              style={{
                                backgroundColor: pal ? `${pal.bg}22` : '#334155',
                                borderColor: pal?.bg || '#475569',
                                color: pal?.bg || '#94a3b8',
                              }}
                            >
                              <span>{t.name}</span>
                              {r?.houses === 5 ? (
                                <span className="text-amber-300">🏨</span>
                              ) : r && r.houses > 0 ? (
                                <span className="text-emerald-300">🏠x{r.houses}</span>
                              ) : null}
                              {r?.isMortgaged && <span className="text-rose-400">(抵)</span>}
                            </span>
                          );
                        })
                      )}
                    </div>

                    {/* 汇总徽章 */}
                    <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-400 border-t border-slate-700/40">
                      <span>城市: <strong className="text-slate-200">{cities.length}</strong></span>
                      <span>火车站: <strong className="text-sky-300">{airports.length}</strong></span>
                      <span>公共设施: <strong className="text-yellow-300">{utilities.length}</strong></span>
                      <span>房屋: <strong className="text-emerald-300">{totalHouses}</strong> 栋</span>
                      <span>地标大厦: <strong className="text-amber-300">{totalHotels}</strong> 座</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 3: 财富排行榜 */}
          {activeTab === 'LEADERBOARD' && (
            <div className="space-y-2">
              <div className="grid grid-cols-12 gap-1 px-3 py-1 text-slate-400 font-bold text-[11px]">
                <span className="col-span-1 text-center">排名</span>
                <span className="col-span-4">玩家</span>
                <span className="col-span-3 text-right">流动现金</span>
                <span className="col-span-4 text-right">总资产净值</span>
              </div>

              {ranked.map((p, idx) => {
                const totalAsset = engine.calculateTotalAsset(p);
                return (
                  <div
                    key={p.id}
                    className={`grid grid-cols-12 gap-1 items-center p-3 rounded-2xl border ${
                      idx === 0
                        ? 'bg-amber-950/30 border-amber-500/60 shadow-md'
                        : 'bg-slate-800/40 border-slate-700/50'
                    }`}
                  >
                    <div className="col-span-1 text-center font-black">
                      {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                    </div>
                    <div className="col-span-4 flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                      <span className="font-extrabold text-slate-200 truncate">{p.name}</span>
                      {p.isBankrupt && <span className="text-[10px] text-rose-400 font-bold shrink-0">(破产)</span>}
                    </div>
                    <div className="col-span-3 text-right font-bold text-slate-300">
                      {formatCurrency(p.cash)}
                    </div>
                    <div className="col-span-4 text-right font-black text-emerald-400 text-sm">
                      {formatFullCurrency(totalAsset)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 底部再来一局按钮 */}
        <div className="p-4 bg-slate-950/80 border-t border-slate-800">
          <button
            onClick={onRestart}
            disabled={restartDisabled}
            className="w-full py-3 rounded-2xl font-black bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 shadow-lg shadow-amber-500/20 active:scale-95 transition text-sm flex items-center justify-center gap-2"
          >
            <span>{restartLabel ?? '开启新一轮世界之旅'}</span>
            <span>🚀</span>
          </button>
        </div>
      </div>
    </div>
  );
};
