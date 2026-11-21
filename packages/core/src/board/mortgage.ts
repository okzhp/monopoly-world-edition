import type { TileDefinition, TileRuntimeState } from '../types/index.js';

/** Internal integers: $1 = 1,000. Level 5 contributes five building units. */
export function buildingMortgageUnit(tile:TileDefinition):number {
  if(tile.type!=='PROPERTY')return 0;
  return (tile.id<10?250:tile.id<20?500:tile.id<30?750:1000)*1000;
}
export function calculateMortgageValue(tile:TileDefinition,houses=0):number {
  return Math.floor((tile.price??0)*.5)+Math.max(0,Math.min(5,houses))*buildingMortgageUnit(tile);
}
/** Persist the actual loan so transfer/redemption cannot silently re-price it. */
export function getMortgagePrincipal(tile:TileDefinition,runtime:TileRuntimeState):number {
  return runtime.mortgagePrincipal??calculateMortgageValue(tile,runtime.houses);
}
export function calculateUnmortgageCost(tile:TileDefinition,runtime:TileRuntimeState):number {
  return Math.round(getMortgagePrincipal(tile,runtime)*1.1);
}
