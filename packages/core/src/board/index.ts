import { TileDefinition, ColorGroup } from '../types/index.js';
import { BOARD_TILES, AIRPORT_RENTS, UTILITY_MULTIPLIERS, DEFAULT_GAME_CONFIG } from './boardData.js';

export { BOARD_TILES, AIRPORT_RENTS, UTILITY_MULTIPLIERS, DEFAULT_GAME_CONFIG };
export * from './mortgage.js';

/**
 * 根据格子索引获取地块静态定义
 */
export function getTile(id: number): TileDefinition {
  const tile = BOARD_TILES[id];
  if (!tile) {
    throw new Error(`Invalid tile ID: ${id}`);
  }
  return tile;
}

/**
 * 获取指定颜色组的所有地块
 */
export function getColorGroupTiles(colorGroup: ColorGroup): readonly TileDefinition[] {
  return BOARD_TILES.filter((tile) => tile.colorGroup === colorGroup);
}

/**
 * 获取指定颜色组的土地总数量
 */
export function getColorGroupSize(colorGroup: ColorGroup): number {
  return getColorGroupTiles(colorGroup).length;
}

/**
 * 获取所有火车站地块
 */
export function getAllAirportTiles(): readonly TileDefinition[] {
  return BOARD_TILES.filter((tile) => tile.type === 'AIRPORT');
}

/**
 * 获取所有公用设施地块
 */
export function getAllUtilityTiles(): readonly TileDefinition[] {
  return BOARD_TILES.filter((tile) => tile.type === 'UTILITY');
}

/**
 * 寻找距离指定位置顺时针方向最近的火车站索引
 */
export function getNearestAirportTileId(currentPosition: number): number {
  const airportIds = [5, 15, 25, 35];
  for (const id of airportIds) {
    if (id > currentPosition) {
      return id;
    }
  }
  return airportIds[0]; // 跨过起点后的第一个
}

/**
 * 寻找距离指定位置顺时针方向最近的公用设施索引
 */
export function getNearestUtilityTileId(currentPosition: number): number {
  const utilityIds = [12, 28];
  for (const id of utilityIds) {
    if (id > currentPosition) {
      return id;
    }
  }
  return utilityIds[0];
}

/**
 * 是否属于四角特殊功能格
 */
export function isCornerTile(id: number): boolean {
  return id === 0 || id === 10 || id === 20 || id === 30;
}
