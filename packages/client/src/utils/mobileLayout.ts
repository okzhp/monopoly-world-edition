import { FIXED_BOARD_SIZE } from './boardLayout.js';

export function mobileColumns(width: number, height: number) {
  const tools = 44, gap = 4;
  const available = Math.max(0, width - tools - gap * 2);
  const minInfo = Math.min(184, width * .32, available);
  const board = Math.min(height * FIXED_BOARD_SIZE.width / FIXED_BOARD_SIZE.height, available - minInfo);
  return { board, info: available - board, tools, gap };
}

export function fitBoard(width: number, height: number) {
  return Math.min(width / FIXED_BOARD_SIZE.width, height / FIXED_BOARD_SIZE.height);
}

export function clampCamera(x: number, y: number, scale: number, width: number, height: number) {
  const w = FIXED_BOARD_SIZE.width * scale, h = FIXED_BOARD_SIZE.height * scale;
  return {
    x: w <= width ? (width - w) / 2 : Math.max(width - w, Math.min(0, x)),
    y: h <= height ? (height - h) / 2 : Math.max(height - h, Math.min(0, y)),
  };
}
