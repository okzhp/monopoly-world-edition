import React, { useEffect, useState, useMemo } from 'react';
import { PlayerState, MonopolyEngine, getTile, getColorGroupTiles } from '@monopoly/core';
import { formatCurrency, formatFullCurrency } from '../utils/boardLayout.js';
import { useColorGroupPalette } from '../theme/ColorTheme.js';
import { playerLogLabel } from '@monopoly/protocol';
import { soundFx } from '../utils/audio.js';
import { formatGameDuration } from '../utils/gameDuration.js';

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
  const COLOR_GROUP_PALETTE = useColorGroupPalette();

  useEffect(() => {
    soundFx.playFanfare();
  }, []);

  const snapshot = useMemo(() => engine.getSnapshot(), [engine]);
  const assetHistory = useMemo(() => engine.getAssetHistory(), [engine]);
  const duration = snapshot.startedAt !== undefined && snapshot.endedAt !== undefined
    ? formatGameDuration(snapshot.startedAt, snapshot.endedAt)
    : undefined;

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
      getX,
    };
  }, [assetHistory, players]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="game-result-title"
      className="game-result-overlay bg-slate-950/85 backdrop-blur-md z-50">
      <div className="game-result-card bg-slate-900 border border-amber-500/50 rounded-3xl shadow-2xl text-slate-100">
        <header className="game-result-header bg-gradient-to-b from-amber-500/20 to-slate-900">
          <div className="game-result-heading">
            <h2 id="game-result-title" className="font-black text-amber-400">对局结算</h2>
            {duration && <span className="game-result-duration">游戏时长 <time data-testid="game-result-duration" dateTime={duration.dateTime}>{duration.text}</time></span>}
          </div>
          {snapshot.winnerTeamId ? (
            <div className="game-result-winner">
              <strong>{snapshot.winnerTeamId} 队获胜</strong>
              <span>{players.filter(p => p.teamId === snapshot.winnerTeamId).map(playerLogLabel).join(' · ')}</span>
              <span>{formatFullCurrency(engine.calculateTeamAsset(snapshot.winnerTeamId))}</span>
            </div>
          ) : winner && (
            <div className="game-result-winner">
              <strong>{playerLogLabel(winner)} 获胜</strong>
              <span>{formatFullCurrency(engine.calculateTotalAsset(winner))}</span>
            </div>
          )}
        </header>

        {/* 标签栏 */}
        <div className="game-result-tabs flex border-b border-slate-800 bg-slate-950/60 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('CHART')}
            className={`py-2 px-3 font-bold border-b-2 transition ${
              activeTab === 'CHART'
                ? 'border-amber-400 text-amber-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            资产走势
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
            地产分布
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
            财富排行
          </button>
        </div>

        {/* 面板内容 */}
        <div className={activeTab === 'CHART' ? 'game-result-body game-result-chart-tab' : 'game-result-body game-result-list text-xs'}>
          {/* TAB 1: 资产趋势折线图 */}
          {activeTab === 'CHART' && (
            <div className="game-result-chart">
              <ul className="game-result-legend">
                {players.map(p => (
                  <li key={p.id} title={playerLogLabel(p)}>
                    <i style={{ backgroundColor: p.color }} aria-hidden="true"/>
                    <span>{playerLogLabel(p)}</span>
                  </li>
                ))}
              </ul>

              {chartData ? (
                <div className="game-result-plot bg-slate-950/90 border border-slate-800/80">
                  <svg
                    viewBox={`0 0 ${chartData.svgWidth} ${chartData.svgHeight}`}
                    role="img" aria-label="各玩家净资产折线图" className="select-none"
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
                          fontSize="12"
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

                    {/* X 轴仅标注最终轮数，避免长局标签重叠。 */}
                    <text
                      x={chartData.getX(chartData.maxRound)}
                      y={chartData.svgHeight - 12}
                      fill="#94a3b8"
                      fontSize="9"
                      textAnchor="end"
                      fontFamily="sans-serif"
                    >
                      第{chartData.maxRound}轮
                    </text>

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
        <div className="game-result-footer bg-slate-950/80 border-t border-slate-800">
          <button
            onClick={onRestart}
            disabled={restartDisabled}
            className="w-full rounded-xl font-black bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 shadow-lg shadow-amber-500/20 active:scale-95 transition text-sm flex items-center justify-center gap-2"
          >
            <span>{restartLabel ?? '开启新一轮世界之旅'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
