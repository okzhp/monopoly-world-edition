import React from 'react';
import { formatCurrency } from '../utils/boardLayout.js';

interface GameHeaderProps {
  onExit?: () => void;
  onFullscreen?: () => void;
  bgmControls?: React.ReactNode;
  round: number;
  freeParkingPool: number;
  freeParkingPoolEnabled: boolean;
  onOpenSetup: () => void;
  onToggleLogs: () => void;
  showLogs: boolean;
  isPaused?: boolean;
  onTogglePause?: () => void;
}

export const GameHeader: React.FC<GameHeaderProps> = ({
  onExit,
  onFullscreen,
  bgmControls,
  round,
  freeParkingPool,
  freeParkingPoolEnabled,
  onOpenSetup,
  onToggleLogs,
  showLogs,
  isPaused = false,
  onTogglePause,
}) => {
  return (
    <header className="w-full bg-slate-900/80 backdrop-blur-md border-b border-slate-800 px-4 py-2.5 flex items-center justify-between text-xs text-slate-300 select-none z-20">
      {/* 标题与轮数 */}
      <div className="flex items-center gap-3">
        {onExit && <button onClick={onExit} className="rounded px-2 py-1 bg-slate-800">返回首页</button>}
        <div className="flex items-center gap-2">
          <span className="text-xl">🌍</span>
          <span className="font-black text-sm tracking-wide bg-gradient-to-r from-amber-400 to-amber-200 bg-clip-text text-transparent">
            大富翁 · 世界之旅
          </span>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-amber-300 font-bold text-[11px]">
          第 {round} 轮
        </span>
      </div>

      {/* 核心指标状态 */}
      <div className="hidden md:flex items-center gap-4">
        {/* 奖池 */}
        {freeParkingPoolEnabled && <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 font-bold">
          <span>💰 停车奖池:</span>
          <span>{formatCurrency(freeParkingPool)}</span>
        </div>}

      </div>

      {/* 控制与开关 */}
      <div className="flex items-center gap-2">
        {bgmControls}
        {/* 本地模式暂停 / 继续按钮 */}
        {onTogglePause && (
          <button
            type="button"
            onClick={onTogglePause}
            aria-label={isPaused ? '继续游戏' : '暂停游戏'}
            className={`px-2.5 py-1.5 rounded-lg font-bold border transition text-[11px] flex items-center gap-1.5 ${
              isPaused
                ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md animate-pulse'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
            }`}
          >
            <span>{isPaused ? '▶️' : '⏸️'}</span>
            <span>{isPaused ? '继续' : '暂停'}</span>
          </button>
        )}

        {/* 历史日志切换 */}
        <button
          onClick={onToggleLogs}
          className={`px-2.5 py-1.5 rounded-lg font-bold border transition text-[11px] ${
            showLogs
              ? 'bg-amber-500 text-slate-950 border-amber-400'
              : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
          }`}
        >
          📜 详细日志
        </button>

        {onFullscreen && <button type="button" onClick={onFullscreen} aria-label="进入全屏" className="px-2.5 py-1.5 rounded-lg font-bold border border-slate-700 bg-slate-800 hover:bg-slate-700 active:translate-y-px transition text-[11px]">⛶ 全屏</button>}

        {/* 新游戏 / 配置 */}
        <button
          onClick={onOpenSetup}
          className="px-3 py-1.5 rounded-lg font-bold bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 shadow-md transition text-[11px]"
        >
          ⚙️ 开局设置
        </button>
      </div>
    </header>
  );
};
