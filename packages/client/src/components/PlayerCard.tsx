import {AnimatedMoney} from './AnimatedMoney.js';
import React from 'react';
import { PlayerState, TileRuntimeState, MonopolyEngine, getTile,calculateMortgageValue } from '@monopoly/core';
import { PixelAvatar } from './PixelAvatar.js';
import { playerLogLabel } from '@monopoly/protocol';

interface PlayerCardProps {
  compact?: boolean;
  player: PlayerState;
  avatarSeed?: string;
  isCurrentTurn: boolean;
  tiles: readonly TileRuntimeState[];
  engine: Pick<MonopolyEngine, 'config'>;
  onSelectProperty?: (tileId: number) => void;
  onInitiateTrade?: (playerId: string) => void;
  pendingDebtAmount?: number;
  isManaged?: boolean;
  actions?: React.ReactNode;
}

export const PlayerCard: React.FC<PlayerCardProps> = (props) => {
  const {
  player,
  avatarSeed = player.id,
  isCurrentTurn,
  engine,
  tiles,
  onInitiateTrade,
  pendingDebtAmount = 0,
  isManaged = false,
  compact = false,
  actions,
  } = props;
  const nickname = playerLogLabel(player);
  const totalAsset = player.cash-pendingDebtAmount+player.properties.reduce((sum,id)=>sum+(tiles[id]?.isMortgaged?0:calculateMortgageValue(getTile(id),tiles[id]?.houses??0)),0);

  return (
    <div
      data-player-id={player.id}
      data-managed={isManaged}
      data-current={isCurrentTurn && !player.isBankrupt}
      aria-label={nickname + (compact ? '玩家信息' : '玩家资产')}
      className={`${compact ? `mobile-player-summary${isCurrentTurn ? ' is-current' : ''}${player.isBankrupt ? ' is-bankrupt' : ''}` : ''} player-card rounded-2xl border transition-all duration-300 relative h-full min-h-0 ${
        player.isBankrupt
          ? 'bg-slate-950/40 border-slate-900 opacity-50 grayscale'
          : isCurrentTurn
          ? 'bg-slate-900 border-amber-500/80 shadow-lg shadow-amber-500/10'
          : 'bg-slate-900/70 border-slate-800/80 hover:border-slate-700'
      }`}
    >
      <div className="player-avatar-frame"><PixelAvatar seed={avatarSeed} className="player-avatar" transparent/></div>
      <div className="player-card-main">
        <span data-testid="player-nickname" title={nickname} className="player-name">{nickname}</span>
        <div className="player-assets" aria-label="现金 / 净资产" title="现金 / 净资产">
          <span className={player.cash < pendingDebtAmount ? 'asset-cash is-negative' : 'asset-cash'}>
            <AnimatedMoney value={player.cash - pendingDebtAmount} showCurrency={false}/>
          </span>
          <span className="player-assets-divider">/</span>
          <span className="asset-equity"><AnimatedMoney value={totalAsset} showCurrency={false} showDelta={false}/></span>
        </div>
        <div className="player-card-status">
          <span className="player-pawn" aria-label="玩家棋子" role="img" style={{ color: player.color }}>♞</span>
          {isManaged && <span role="img" aria-label="托管中" title="托管中">🤖</span>}
          {player.teamId && <span className="hud-chip player-team-label">{player.teamId} 队</span>}
          {player.getOutOfJailCards > 0 && <span role="img" data-testid="jail-card-icon" className="hud-chip hud-icon jail-card-icon"
            title={'出狱卡 ×' + player.getOutOfJailCards} aria-label={'出狱卡' + player.getOutOfJailCards + '张'}>
            <span aria-hidden="true">🎫</span><b className="jail-card-count" aria-hidden="true">{player.getOutOfJailCards}</b>
          </span>}
          {!isCurrentTurn && !player.isBankrupt && onInitiateTrade &&
            <button type="button" onClick={e => { e.stopPropagation(); onInitiateTrade(player.id); }}
              className="player-card-trade hud-secondary-button px-1.5 py-0.5 rounded text-[10px] font-bold" title={'与 ' + nickname + ' 发起交易'}>
              {compact ? '交易' : '🤝 交易'}
            </button>}
          {compact && actions}
        </div>
      </div>
    </div>
  );
};
