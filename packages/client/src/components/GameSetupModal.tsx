import React, { useState } from 'react';
import { GameConfig, DEFAULT_GAME_CONFIG } from '@monopoly/core';
import { PlayerSetupConfig } from '../types/client.js';

interface GameSetupModalProps {
  onStartGame: (players: PlayerSetupConfig[], config: Partial<GameConfig>) => void;
  onClose: () => void;
  initialPlayers?: PlayerSetupConfig[];
}

const DEFAULT_COLORS = [
  '#ef4444', // 红
  '#3b82f6', // 蓝
  '#10b981', // 绿
  '#f59e0b', // 黄
  '#8b5cf6', // 紫
  '#06b6d4', // 青
];

export const GameSetupModal: React.FC<GameSetupModalProps> = ({
  onStartGame,
  onClose,
  initialPlayers,
}) => {
  const [playerCount, setPlayerCount] = useState<number>(Math.min(4, initialPlayers?.length || 2));
  const [gameMode, setGameMode] = useState<GameConfig['gameMode']>('FREE_FOR_ALL');
  const [players, setPlayers] = useState<PlayerSetupConfig[]>(
    initialPlayers?.slice(0, 4) || [
      { id: 'p1', name: '玩家 1 (人类)', isAI: false, color: DEFAULT_COLORS[0] },
      { id: 'p2', name: '电脑 2 (AI)', isAI: true, color: DEFAULT_COLORS[1] },
    ]
  );

  const [startingCash, setStartingCash] = useState<number>(DEFAULT_GAME_CONFIG.startingCash);
  const [mandatoryAuction, setMandatoryAuction] = useState<boolean>(DEFAULT_GAME_CONFIG.mandatoryAuction);
  const [freeParkingPool, setFreeParkingPool] = useState<boolean>(DEFAULT_GAME_CONFIG.freeParkingPool);
  const [doubleSalaryOnGo, setDoubleSalaryOnGo] = useState<boolean>(DEFAULT_GAME_CONFIG.doubleSalaryOnGo);
  const [allowTrading, setAllowTrading] = useState<boolean>(DEFAULT_GAME_CONFIG.allowTrading);
  const [jailRentCollection, setJailRentCollection] = useState<boolean>(DEFAULT_GAME_CONFIG.jailRentCollection);
  const [turnTimeoutSeconds, setTurnTimeoutSeconds] = useState<number>(DEFAULT_GAME_CONFIG.turnTimeoutSeconds);

  // 胜利判定模式
  const [victoryCondition, setVictoryCondition] = useState<GameConfig['victoryCondition']>(
    DEFAULT_GAME_CONFIG.victoryCondition
  );
  const [targetCashGoal, setTargetCashGoal] = useState<number>(DEFAULT_GAME_CONFIG.targetCashGoal || 50_000_000);
  const [maxTurnLimit, setMaxTurnLimit] = useState<number>(DEFAULT_GAME_CONFIG.maxTurnLimit || 50);

  const handlePlayerCountChange = (count: number) => {
    setPlayerCount(count);
    const updated: PlayerSetupConfig[] = [];
    for (let i = 0; i < count; i++) {
      if (players[i]) {
        updated.push(players[i]);
      } else {
        updated.push({
          id: `p${i + 1}`,
          name: i === 0 ? `玩家 1 (人类)` : `电脑 ${i + 1} (AI)`,
          isAI: i > 0,
          color: DEFAULT_COLORS[i % DEFAULT_COLORS.length],
        });
      }
    }
    setPlayers(updated);
  };

  const handlePlayerField = (idx: number, field: keyof PlayerSetupConfig, val: unknown) => {
    const next = [...players];
    next[idx] = { ...next[idx], [field]: val };
    setPlayers(next);
  };

  const handleLaunch = () => {
    if (!validTeams) return;
    onStartGame(players.slice(0, playerCount).map((player, index) => ({
      ...player,
      teamId: gameMode === 'TEAM_2V2' ? player.teamId ?? (index % 2 === 0 ? 'A' : 'B') : undefined,
    })), {
      gameMode,
      startingCash,
      mandatoryAuction,
      freeParkingPool,
      doubleSalaryOnGo,
      allowTrading,
      jailRentCollection,
      turnTimeoutSeconds,
      victoryCondition,
      targetCashGoal,
      maxTurnLimit,
    });
  };

  const selectedTeams = players.slice(0, playerCount).map((player, index) => player.teamId ?? (index % 2 === 0 ? 'A' : 'B'));
  const validTeams = gameMode !== 'TEAM_2V2' || (playerCount === 4 && selectedTeams.filter((team) => team === 'A').length === 2 && selectedTeams.filter((team) => team === 'B').length === 2);

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* 标题 */}
        <div className="bg-gradient-to-r from-amber-600 to-yellow-600 p-5 text-slate-950 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-3xl">⚙️</span>
            <div>
              <h2 className="text-xl font-black">《大富翁·世界之旅》开局设置</h2>
              <div className="text-xs font-semibold opacity-90">定制胜利条件、对局人数与商业房规</div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 flex items-center justify-center font-bold text-slate-900 transition"
          >
            ✕
          </button>
        </div>

        {/* 表单内容 */}
        <div className="p-5 flex-1 overflow-y-auto space-y-4 text-xs text-slate-200">
          <div className="space-y-2">
            <div className="font-bold text-slate-300">对战模式</div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setGameMode('FREE_FOR_ALL')} className={`rounded-xl p-3 font-black border ${gameMode === 'FREE_FOR_ALL' ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-800 border-slate-700'}`}>个人对战</button>
              <button type="button" onClick={() => { setGameMode('TEAM_2V2'); handlePlayerCountChange(4); }} className={`rounded-xl p-3 font-black border ${gameMode === 'TEAM_2V2' ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-800 border-slate-700'}`}>2v2 团队对战</button>
            </div>
            {gameMode === 'TEAM_2V2' && <p className="text-slate-400 leading-relaxed">两队各 2 人，现金与地产分别持有。队友免租，落到队友城市地产时免费加盖；胜利条件按队伍资产或整队淘汰判定。</p>}
          </div>
          {/* 1. 胜利判定模式深度定制 */}
          <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-amber-500/30 space-y-2.5">
            <span className="font-extrabold text-amber-400 block text-xs flex items-center gap-1.5">
              <span>🏆</span> 胜利胜出模式：
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setVictoryCondition('LAST_MAN_STANDING')}
                className={`py-2 px-1 rounded-xl font-bold border transition text-center ${
                  victoryCondition === 'LAST_MAN_STANDING'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md font-extrabold'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div>经典淘汰制</div>
                <div className="text-[10px] opacity-75 font-normal">{gameMode === 'TEAM_2V2' ? '战至最后一队' : '战至最后一人'}</div>
              </button>

              <button
                type="button"
                onClick={() => setVictoryCondition('TARGET_CASH')}
                className={`py-2 px-1 rounded-xl font-bold border transition text-center ${
                  victoryCondition === 'TARGET_CASH'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md font-extrabold'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div>资产竞速制</div>
                <div className="text-[10px] opacity-75 font-normal">达标立即获胜</div>
              </button>

              <button
                type="button"
                onClick={() => setVictoryCondition('MAX_TURNS')}
                className={`py-2 px-1 rounded-xl font-bold border transition text-center ${
                  victoryCondition === 'MAX_TURNS'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md font-extrabold'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div>限轮回合制</div>
                <div className="text-[10px] opacity-75 font-normal">轮数上限结算</div>
              </button>
            </div>

            {/* 竞速制目标资产 */}
            {victoryCondition === 'TARGET_CASH' && (
              <div className="pt-2 flex items-center justify-between border-t border-slate-700/60">
                <span className="text-slate-400">竞速目标总资产：</span>
                <select
                  value={targetCashGoal}
                  onChange={(e) => setTargetCashGoal(Number(e.target.value))}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-amber-300 font-bold focus:outline-none"
                >
                  <option value={30_000_000}>$3000 (快速竞速)</option>
                  <option value={50_000_000}>$5000 (标准竞速)</option>
                  <option value={80_000_000}>$8000 (巅峰对决)</option>
                  <option value={100_000_000}>$10000 (千亿富豪)</option>
                </select>
              </div>
            )}

            {/* 限轮制轮数 */}
            {victoryCondition === 'MAX_TURNS' && (
              <div className="pt-2 flex items-center justify-between border-t border-slate-700/60">
                <span className="text-slate-400">对局轮数上限：</span>
                <select
                  value={maxTurnLimit}
                  onChange={(e) => setMaxTurnLimit(Number(e.target.value))}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-amber-300 font-bold focus:outline-none"
                >
                  <option value={20}>20 轮 (闪电快棋 ~10分钟)</option>
                  <option value={30}>30 轮 (标准对局 ~20分钟)</option>
                  <option value={50}>50 轮 (深度经营 ~35分钟)</option>
                  <option value={100}>100 轮 (持久马拉松)</option>
                </select>
              </div>
            )}
          </div>

          {/* 2. 人数选择 */}
          <div>
            <label className="font-bold text-slate-300 block mb-1.5">游戏参与人数 (2 ~ 4 人)：</label>
            <div className="grid grid-cols-3 gap-2">
              {[2, 3, 4].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => handlePlayerCountChange(count)}
                  disabled={gameMode === 'TEAM_2V2' && count !== 4}
                  className={`py-2 rounded-xl font-extrabold border transition ${
                    playerCount === count
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                    } disabled:opacity-30 disabled:cursor-not-allowed`}
                >
                  {count} 人
                </button>
              ))}
            </div>
          </div>

          {/* 3. 玩家列表配置 */}
          <div>
            <label className="font-bold text-slate-300 block mb-1.5">玩家阵营设置：</label>
            <div className="space-y-2">
              {players.slice(0, playerCount).map((p, idx) => (
                <div
                  key={p.id}
                  className="p-2.5 rounded-xl bg-slate-800/60 border border-slate-700/60 flex items-center gap-2.5"
                >
                  <input
                    type="color"
                    value={p.color}
                    onChange={(e) => handlePlayerField(idx, 'color', e.target.value)}
                    className="w-7 h-7 rounded-lg border-0 cursor-pointer bg-transparent"
                    title="选择棋子颜色"
                  />

                  <input
                    type="text"
                    value={p.name}
                    onChange={(e) => handlePlayerField(idx, 'name', e.target.value)}
                    className="flex-1 min-w-0 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-200 focus:outline-none focus:border-amber-400"
                    placeholder="玩家昵称"
                  />
                  {gameMode === 'TEAM_2V2' && <select aria-label={`${p.name}的队伍`} value={p.teamId ?? (idx % 2 === 0 ? 'A' : 'B')} onChange={(e) => handlePlayerField(idx, 'teamId', e.target.value)} className="bg-slate-900 border border-slate-700 rounded-lg p-1 font-bold text-amber-300">
                    <option value="A">A 队</option><option value="B">B 队</option>
                  </select>}

                  <div className="flex rounded-lg bg-slate-900 p-0.5 border border-slate-700">
                    <button
                      type="button"
                      onClick={() => handlePlayerField(idx, 'isAI', false)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
                        !p.isAI ? 'bg-sky-500 text-white' : 'text-slate-400'
                      }`}
                    >
                      人类
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePlayerField(idx, 'isAI', true)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
                        p.isAI ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                      }`}
                    >
                      AI
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 4. 经济与房规配置 */}
          <div className="p-3.5 rounded-2xl bg-slate-800/40 border border-slate-700/50 space-y-3">
            <span className="font-bold text-slate-300 block">初始经济与思考限时：</span>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-slate-400 block mb-1">初始资金：</span>
                <select
                  value={startingCash}
                  onChange={(e) => setStartingCash(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-200 font-semibold focus:outline-none"
                >
                  <option value={10_000_000}>$1000 (紧缩)</option>
                  <option value={15_000_000}>$1500 (经典标准)</option>
                  <option value={20_000_000}>$2000 (充裕)</option>
                  <option value={30_000_000}>$3000 (豪绅)</option>
                </select>
              </div>

              <div>
                <span className="text-slate-400 block mb-1">
                  回合思考限时 <span className="text-[10px] text-amber-400/90 font-medium">(超时自动行动)</span>：
                </span>
                <select
                  value={turnTimeoutSeconds}
                  onChange={(e) => setTurnTimeoutSeconds(Number(e.target.value))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-slate-200 font-semibold focus:outline-none"
                >
                  <option value={15}>15 秒 (紧张刺激)</option>
                  <option value={30}>30 秒 (标准推荐)</option>
                  <option value={60}>60 秒 (深思熟虑)</option>
                  <option value={0}>无限制 (随心而动)</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-1 border-t border-slate-700/60">
              <span className="font-bold text-slate-300 block">房规开关 (House Rules)：</span>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowTrading}
                  onChange={(e) => setAllowTrading(e.target.checked)}
                  className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                />
                <span className="font-bold text-amber-300">开启玩家间自由交易（地产与现金双向置换/还价）</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mandatoryAuction}
                  onChange={(e) => setMandatoryAuction(e.target.checked)}
                  className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                />
                <span>放弃购买时强制触发公开拍卖（强烈推荐，加速地权流转）</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={freeParkingPool}
                  onChange={(e) => setFreeParkingPool(e.target.checked)}
                  className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                />
                <span>免费停车场奖池累积（税费/罚款注入奖池，停泊者独享）</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={doubleSalaryOnGo}
                  onChange={(e) => setDoubleSalaryOnGo(e.target.checked)}
                  className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                />
                <span>精准停留在起点薪水翻倍 ($400)</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={jailRentCollection}
                  onChange={(e) => setJailRentCollection(e.target.checked)}
                  className="rounded border-slate-700 text-amber-500 focus:ring-amber-500"
                />
                <span>狱中服刑期间允许正常收取地产租金</span>
              </label>
            </div>
          </div>
        </div>

        {/* 底部确认按钮 */}
        <div className="p-4 bg-slate-950/80 border-t border-slate-800 flex gap-3">
          {!validTeams && <div role="alert" className="text-rose-400 font-bold">请将 A、B 队各设置为 2 人。</div>}
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl font-bold bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
          >
            取消
          </button>
          <button
            onClick={handleLaunch}
            disabled={!validTeams}
            className="flex-1 py-2.5 rounded-xl font-black bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 shadow-lg shadow-amber-500/20 active:scale-95 transition"
          >
            开启新对局 🚀
          </button>
        </div>
      </div>
    </div>
  );
};
