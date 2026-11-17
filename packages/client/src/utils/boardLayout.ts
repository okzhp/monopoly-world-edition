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

export const COLOR_GROUP_PALETTE: Record<string, { bg: string; border: string; text: string }> = {
  BROWN: { bg: '#8B4513', border: '#a0522d', text: '#ffffff' },
  LIGHT_BLUE: { bg: '#38bdf8', border: '#0284c7', text: '#0f172a' },
  PINK: { bg: '#ec4899', border: '#be185d', text: '#ffffff' },
  ORANGE: { bg: '#f97316', border: '#c2410c', text: '#ffffff' },
  RED: { bg: '#ef4444', border: '#b91c1c', text: '#ffffff' },
  YELLOW: { bg: '#eab308', border: '#a16207', text: '#0f172a' },
  GREEN: { bg: '#22c55e', border: '#15803d', text: '#ffffff' },
  DARK_BLUE: { bg: '#2563eb', border: '#1d4ed8', text: '#ffffff' },
};

/**
 * 计算 40 格棋盘所有地块在画布中的矩形区域与坐标
 */
export function computeBoardLayout(boardSize: number): BoardTileRect[] {
  const cornerRatio = 0.138; // 角格占总边长的比例
  const cornerSize = Math.round(boardSize * cornerRatio);
  const totalMiddle = boardSize - 2 * cornerSize;
  const tileWidth = totalMiddle / 9;

  const rects: BoardTileRect[] = new Array(40);

  // 1. 四个角格
  // 0: 起点 GO (右下)
  rects[0] = {
    id: 0,
    x: boardSize - cornerSize,
    y: boardSize - cornerSize,
    width: cornerSize,
    height: cornerSize,
    side: 'CORNER',
    centerX: boardSize - cornerSize / 2,
    centerY: boardSize - cornerSize / 2,
  };

  // 10: 探监 / 监狱 (左下)
  rects[10] = {
    id: 10,
    x: 0,
    y: boardSize - cornerSize,
    width: cornerSize,
    height: cornerSize,
    side: 'CORNER',
    centerX: cornerSize / 2,
    centerY: boardSize - cornerSize / 2,
  };

  // 20: 免费停车场 (左上)
  rects[20] = {
    id: 20,
    x: 0,
    y: 0,
    width: cornerSize,
    height: cornerSize,
    side: 'CORNER',
    centerX: cornerSize / 2,
    centerY: cornerSize / 2,
  };

  // 30: 前往监狱 (右上)
  rects[30] = {
    id: 30,
    x: boardSize - cornerSize,
    y: 0,
    width: cornerSize,
    height: cornerSize,
    side: 'CORNER',
    centerX: boardSize - cornerSize / 2,
    centerY: cornerSize / 2,
  };

  // 2. 底边：1 ~ 9 (从右往左)
  for (let i = 1; i <= 9; i++) {
    const x = boardSize - cornerSize - i * tileWidth;
    const y = boardSize - cornerSize;
    rects[i] = {
      id: i,
      x,
      y,
      width: tileWidth,
      height: cornerSize,
      side: 'BOTTOM',
      centerX: x + tileWidth / 2,
      centerY: y + cornerSize / 2,
    };
  }

  // 3. 左边：11 ~ 19 (从下往上)
  for (let i = 1; i <= 9; i++) {
    const id = 10 + i;
    const x = 0;
    const y = boardSize - cornerSize - i * tileWidth;
    rects[id] = {
      id,
      x,
      y,
      width: cornerSize,
      height: tileWidth,
      side: 'LEFT',
      centerX: cornerSize / 2,
      centerY: y + tileWidth / 2,
    };
  }

  // 4. 顶边：21 ~ 29 (从左往右)
  for (let i = 1; i <= 9; i++) {
    const id = 20 + i;
    const x = cornerSize + (i - 1) * tileWidth;
    const y = 0;
    rects[id] = {
      id,
      x,
      y,
      width: tileWidth,
      height: cornerSize,
      side: 'TOP',
      centerX: x + tileWidth / 2,
      centerY: cornerSize / 2,
    };
  }

  // 5. 右边：31 ~ 39 (从上往下)
  for (let i = 1; i <= 9; i++) {
    const id = 30 + i;
    const x = boardSize - cornerSize;
    const y = cornerSize + (i - 1) * tileWidth;
    rects[id] = {
      id,
      x,
      y,
      width: cornerSize,
      height: tileWidth,
      side: 'RIGHT',
      centerX: boardSize - cornerSize / 2,
      centerY: y + tileWidth / 2,
    };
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

/**
 * 格式化货币金额 (如 1500万 或 2,000,000)
 */
export function formatCurrency(amount: number): string {
  if (amount >= 100_000_000) {
    const yi = (amount / 100_000_000).toFixed(1);
    return `¥${yi}亿`;
  }
  if (amount >= 10_000) {
    const wan = Math.floor(amount / 10_000);
    return `¥${wan.toLocaleString()}万`;
  }
  return `¥${amount.toLocaleString()}`;
}

export function formatFullCurrency(amount: number): string {
  return `¥${amount.toLocaleString()}`;
}
