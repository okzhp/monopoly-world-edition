import type { TileType } from '@monopoly/core';

/**
 * 样式重构：四个角落与机会/命运全面采用风格二现代微质感矢量 Canvas 绘制，
 * 彻底停用旧版位图图片。
 */
export function loadBoardArtwork(): Promise<void> {
  return Promise.resolve();
}

export function drawBoardArtwork(
  _ctx: CanvasRenderingContext2D,
  _type: TileType,
  _x: number,
  _y: number,
  _width: number,
  _height: number,
  _goSalaryLabel?: string,
): boolean {
  return false;
}

