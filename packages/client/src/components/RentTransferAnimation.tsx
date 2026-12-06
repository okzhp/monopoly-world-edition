import React, { useLayoutEffect, useRef, useState } from 'react';
import type { PlayerState } from '@monopoly/core';
import { RENT_TRANSFER_DURATION_MS, type RentTransfer } from '@monopoly/protocol';
import { computeBoardLayout, FIXED_BOARD_SIZE, getTokenPlacement } from '../utils/boardLayout.js';

const tiles = computeBoardLayout(FIXED_BOARD_SIZE.width, FIXED_BOARD_SIZE.height);

function playerAnchor(screen: Element, player: PlayerState, other: PlayerState) {
  const card = [...screen.querySelectorAll<HTMLElement>('[data-player-id]')].find(element => element.dataset.playerId === player.id);
  const rect = card?.getBoundingClientRect();
  const viewport = card?.closest('.board-viewport, .mobile-info-pane')?.getBoundingClientRect();
  if (rect?.width && rect.height && viewport) {
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    if (x >= viewport.left && x <= viewport.right && y >= viewport.top && y <= viewport.bottom) return { x, y };
  }
  const board = screen.querySelector('canvas[data-testid="board-canvas"]')?.getBoundingClientRect();
  if (!board?.width || !board.height) return;
  const sameTile = player.position === other.position;
  const token = getTokenPlacement(tiles[player.position], Number(sameTile && player.id > other.id), sameTile ? 2 : 1);
  return {
    x: board.left + token.x * board.width / FIXED_BOARD_SIZE.width,
    y: board.top + token.y * board.height / FIXED_BOARD_SIZE.height,
  };
}

export function RentTransferAnimation({ transfer, players, paused = false }: {
  transfer: RentTransfer;
  players: readonly PlayerState[];
  paused?: boolean;
}) {
  const overlay = useRef<HTMLDivElement>(null);
  const [path, setPath] = useState<React.CSSProperties>();
  useLayoutEffect(() => {
    const screen = overlay.current?.closest('.game-screen');
    const bounds = overlay.current?.getBoundingClientRect();
    const payer = players.find(player => player.id === transfer.payerId);
    const recipient = players.find(player => player.id === transfer.recipientId);
    if (!screen || !bounds?.width || !bounds.height || !payer || !recipient) return;
    const from = playerAnchor(screen, payer, recipient);
    const to = playerAnchor(screen, recipient, payer);
    if (!from || !to) return;
    const keepOnScreen = (value: number, extent: number) => Math.max(22, Math.min(extent - 22, value));
    const x = keepOnScreen(from.x - bounds.left, bounds.width);
    const y = keepOnScreen(from.y - bounds.top, bounds.height);
    const dx = keepOnScreen(to.x - bounds.left, bounds.width) - x;
    const dy = keepOnScreen(to.y - bounds.top, bounds.height) - y;
    setPath({ left: x, top: y, '--rent-dx': dx + 'px', '--rent-dy': dy + 'px' } as React.CSSProperties);
  }, [transfer, players]);
  return <div ref={overlay} aria-hidden="true" className="rent-transfer-overlay">
    {path && <span className="rent-transfer-coin" data-testid="rent-transfer" data-from={transfer.payerId} data-to={transfer.recipientId}
      style={{ ...path, animationDuration: `${RENT_TRANSFER_DURATION_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }}>$</span>}
  </div>;
}
