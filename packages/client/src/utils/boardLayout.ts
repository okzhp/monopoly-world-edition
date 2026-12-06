import { roundDisplayMoney } from '@monopoly/protocol';
import { DEFAULT_GAME_COLORS, makeColorGroupPalette } from '../theme/gameColors.js';

export interface BoardTileRect {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  side: 'BOTTOM' | 'LEFT' | 'TOP' | 'RIGHT' | 'CORNER';
  centerX: number;
  centerY: number;
}

// Freeze the former minimum width at the existing 1050px board-height baseline.
// Only the nine horizontal columns shrink; corners remain square.
const FIXED_BOARD_HEIGHT = 1050;
const FIXED_CORNER_SIZE = Math.round(FIXED_BOARD_HEIGHT * 0.138);
export const FIXED_COLUMN_WIDTH = ((FIXED_BOARD_HEIGHT * 1.55 - 2 * FIXED_CORNER_SIZE) / 9) * 0.75;
export const FIXED_BOARD_SIZE = Object.freeze({
  width: FIXED_CORNER_SIZE * 2 + FIXED_COLUMN_WIDTH * 9,
  height: FIXED_BOARD_HEIGHT,
});

export const COLOR_GROUP_PALETTE = makeColorGroupPalette(DEFAULT_GAME_COLORS);

/**
 * 计算 40 格棋盘所有地块在画布中的矩形区域与坐标
 */
export function computeBoardLayout(boardWidth: number, boardHeight: number = boardWidth): BoardTileRect[] {
  const corner = Math.round(boardHeight * 0.138);
  const columnWidth = (boardWidth - 2 * corner) / 9;
  const rowHeight = (boardHeight - 2 * corner) / 9;
  const rects: BoardTileRect[] = new Array(40);
  const add = (id: number, x: number, y: number, width: number, height: number, side: BoardTileRect['side']) => {
    rects[id] = { id, x, y, width, height, side, centerX: x + width / 2, centerY: y + height / 2 };
  };
  add(0, boardWidth - corner, boardHeight - corner, corner, corner, 'CORNER');
  add(10, 0, boardHeight - corner, corner, corner, 'CORNER');
  add(20, 0, 0, corner, corner, 'CORNER');
  add(30, boardWidth - corner, 0, corner, corner, 'CORNER');
  for (let i = 1; i <= 9; i++) {
    add(i, boardWidth - corner - i * columnWidth, boardHeight - corner, columnWidth, corner, 'BOTTOM');
    add(10 + i, 0, boardHeight - corner - i * rowHeight, corner, rowHeight, 'LEFT');
    add(20 + i, corner + (i - 1) * columnWidth, 0, columnWidth, corner, 'TOP');
    add(30 + i, boardWidth - corner, corner + (i - 1) * rowHeight, corner, rowHeight, 'RIGHT');
  }
  return rects;
}

/**
 * 计算多玩家同格分布偏移量
 */
export function getTokenOffset(index: number, total: number, radius: number = 14): { dx: number; dy: number } {
  if (total <= 1) return { dx: 0, dy: 0 };
  if (total === 2) {
    return index === 0 ? { dx: -radius * 0.9, dy: 0 } : { dx: radius * 0.9, dy: 0 };
  }
  if (total === 3) {
    const angle = (index * 2 * Math.PI) / 3 - Math.PI / 2;
    return { dx: Math.cos(angle) * radius, dy: Math.sin(angle) * radius };
  }
  if (total === 4) {
    const d = radius * 0.85;
    const offsets = [
      { dx: -d, dy: -d },
      { dx: d, dy: -d },
      { dx: -d, dy: d },
      { dx: d, dy: d },
    ];
    return offsets[index] || { dx: 0, dy: 0 };
  }
  // 5 ~ 6 人环状
  const angle = (index * 2 * Math.PI) / total - Math.PI / 2;
  return { dx: Math.cos(angle) * (radius * 1.2), dy: Math.sin(angle) * (radius * 1.2) };
}

/** Shared logical tile anchor. Never offset tokens into the central grass. */
export function getTileCenter(rect: BoardTileRect) {
  return { x: rect.centerX, y: rect.centerY };
}

/** The sprite's bottom is its ground contact; reserve space below for its badge. */
export function getTokenPlacement(rect: BoardTileRect, slot=0, occupants=1) {
  const scale=occupants>2?.74:1;
  const width=54*scale,height=62*scale;
  const center=getTileCenter(rect),{dx,dy}=getTokenOffset(slot,occupants,occupants===2?30:16);
  const x=Math.max(rect.x+width/2+2,Math.min(rect.x+rect.width-width/2-2,center.x+dx));
  const y=Math.max(rect.y+height+2,Math.min(rect.y+rect.height-13,center.y+height*.3+dy));
  return {x,y,width,height,scale};
}

/** Outer-edge ownership stays inside the deed, separate from the inner group band. */
export function getOwnershipMarkLayout(rect:BoardTileRect){
  const {x,y,width:w,height:h,side}=rect;
  const thickness = 10;
  const strip=side==='TOP'?{x:x+4,y:y+1,width:w-8,height:thickness}:
    side==='LEFT'?{x:x+1,y:y+4,width:thickness,height:h-8}:
    side==='RIGHT'?{x:x+w-thickness-1,y:y+4,width:thickness,height:h-8}:
    {x:x+4,y:y+h-thickness-1,width:w-8,height:thickness};
  return { strip };
}

/**
 * 显示金额四舍五入到整数。编辑金额的换算保留引擎精度。
 */
export function formatCurrency(amount: number): string {
  return '$' + roundDisplayMoney(amount);
}

/**
 * 统一货币格式化（无英文逗号，使用 $ 符号）
 */
export function toDisplayMoney(amount: number): number {
  return amount / 10_000;
}

export function fromDisplayMoney(amount: number): number {
  return Number.isFinite(amount) ? Math.round(amount * 10_000) : 0;
}

export function formatFullCurrency(amount: number): string {
  return formatCurrency(amount);
}

/**
 * 格式化行动日志与事件描述（去除千分位英文逗号，将数值格式化为 $X）
 */
export function formatActionLogMessage(desc: string): string {
  if (!desc) return '';
  // 1. 将 4 位及以上大额数字 (>=1000) 格式化为 $X
  const normalized = desc.replace(/\d{1,3}(?:,\d{3})+/g, (value) => value.replace(/,/g, ''));
  let res = normalized.replace(/\$?\b(\d{4,})\b/g, (_, numStr) => {
    const val = parseInt(numStr, 10);
    return formatCurrency(val);
  });
  // 2. 移除所有千分位逗号
  res = res.replace(/(\d),(\d)/g, '$1$2');
  return res;
}

/**
 * 需求 4：获取玩家编号标识（绝不使用“玩”、“电”等字眼，统一提取数字编号例如 "1"、"2"）
 */
export function getPlayerShortBadge(player: { id: string; name: string }): string {
  const match = player.id.match(/\d+/) || player.name.match(/\d+/);
  return match ? match[0] : '1';
}
