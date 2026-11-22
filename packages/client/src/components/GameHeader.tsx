import React from 'react';
import { GameSpeed } from '../types/client.js';
import { formatCurrency } from '../utils/boardLayout.js';
import { soundFx } from '../utils/audio.js';

interface GameHeaderProps {
  onExit?: () => void;
  onFullscreen?: () => void;
  bgmControls?: React.ReactNode;
  round: number;
  freeParkingPool: number;
  builtHouses: number;
  builtHotels: number;
  speed: GameSpeed;
  onSpeedChange: (speed: GameSpeed) => void;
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
  builtHouses,
  builtHotels,
  speed,
  onSpeedChange,
  onOpenSetup,
  onToggleLogs,
  showLogs,
  isPaused = false,
  onTogglePause,
}) => {
  const [soundEnabled, setSoundEnabled] = React.useState<boolean>(soundFx.enabled);

  const toggleSound = () => {
    soundFx.enabled = !soundFx.enabled;
    setSoundEnabled(soundFx.enabled);
  };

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
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 font-bold">
          <span>💰 停车奖池:</span>
          <span>{formatCurrency(freeParkingPool)}</span>
        </div>

        {/* 房屋库存 */}
        <div className="flex items-center gap-2 text-slate-400">
          <span>🏠 房屋库存: <strong className="text-slate-200">{32 - builtHouses}/32</strong></span>
          <span>🏛️ 地标库存: <strong className="text-slate-200">{12 - builtHotels}/12</strong></span>
        </div>
      </div>

      {/* 控制与开关 */}
      <div className="flex items-center gap-2">
        {bgmControls}
        {/* 速度切换 */}
        <div className="flex rounded-lg bg-slate-800 p-0.5 border border-slate-700">
          <button
            onClick={() => onSpeedChange(1.0)}
            className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
              speed === 1.0 ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            1x
          </button>
          <button
            onClick={() => onSpeedChange(2.5)}
            className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
              speed === 2.5 ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            2.5x 快
          </button>
          <button
            onClick={() => onSpeedChange(0.3)}
            className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
              speed === 0.3 ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            极速
          </button>
        </div>

        {/* 声音切换 */}
        <button
          onClick={toggleSound}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 transition"
          title={soundEnabled ? '音效开启' : '音效静音'}
        >
          {soundEnabled ? '🔊' : '🔇'}
        </button>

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
          📜 动态日志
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
