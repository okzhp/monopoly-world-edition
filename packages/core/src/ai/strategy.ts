import { getTile, getColorGroupTiles, AIRPORT_RENTS, UTILITY_MULTIPLIERS } from '../board/index.js';
import type { GameConfig, PlayerState, TileRuntimeState } from '../types/index.js';
import { calculateMortgageValue } from '../board/mortgage.js';

/** Read-only, DOM-free inputs shared by local AI, takeover and future server AI. */
export interface AIView {
  players: readonly PlayerState[];
  tiles: readonly TileRuntimeState[];
  config: GameConfig;
}
export function allied(view:AIView, a:PlayerState,b:PlayerState){
  return a.id===b.id || (view.config.gameMode==='TEAM_2V2' && !!a.teamId && a.teamId===b.teamId);
}
export function expectedRent(view:AIView,id:number){
  const state=view.tiles[id],tile=getTile(id),owner=view.players.find(p=>p.id===state.ownerId);
  if(!owner||owner.isBankrupt||state.isMortgaged||(!view.config.jailRentCollection&&owner.inJail))return 0;
  if(tile.type==='PROPERTY'){
    const full=getColorGroupTiles(tile.colorGroup!).every(t=>view.tiles[t.id].ownerId===owner.id&&!view.tiles[t.id].isMortgaged);
    return (tile.rentTiers?.[state.houses]??0)*(state.houses===0&&full?2:1);
  }
  const count=view.tiles.filter(t=>t.ownerId===owner.id&&getTile(t.id).type===tile.type).length;
  if(tile.type==='AIRPORT')return AIRPORT_RENTS[Math.max(0,count-1)]??0;
  if(tile.type==='UTILITY')return 7*(count>1?UTILITY_MULTIPLIERS.both:UTILITY_MULTIPLIERS.single);
  return 0;
}
export function cashBuffer(view:AIView,player:PlayerState){
  const rents=view.tiles.map(t=>{const owner=view.players.find(p=>p.id===t.ownerId);return owner&&!allied(view,player,owner)?expectedRent(view,t.id):0;}).filter(r=>r>0);
  const average=rents.length?rents.reduce((a,b)=>a+b,0)/rents.length:0;
  let upcoming=0;
  for(let sum=2;sum<=12;sum++){
    const id=(player.position+sum)%40,owner=view.players.find(p=>p.id===view.tiles[id].ownerId);
    if(owner&&!allied(view,player,owner))upcoming+=expectedRent(view,id)*(6-Math.abs(7-sum))/36;
  }
  return Math.ceil(Math.max(750_000,view.config.salaryAmount*.4,average,upcoming*1.5));
}
/** Strategic price multiplier; budget is enforced separately even for blocking. */
export function propertyMultiplier(view:AIView,player:PlayerState,id:number,owned:ReadonlySet<number>=new Set(player.properties)){
  const tile=getTile(id);
  if(tile.colorGroup){
    const others=getColorGroupTiles(tile.colorGroup).filter(t=>t.id!==id);
    if(others.every(t=>owned.has(t.id)))return 1.9;
    const enemies=view.players.filter(p=>!p.isBankrupt&&!allied(view,player,p));
    if(enemies.some(p=>others.every(t=>view.tiles[t.id].ownerId===p.id)))return 1.5;
    const teamComplete=others.every(t=>{const owner=view.players.find(p=>p.id===view.tiles[t.id].ownerId);return owner&&allied(view,player,owner);});
    if(teamComplete)return 1.4;
    return others.some(t=>owned.has(t.id))?1.25:1;
  }
  if(tile.type==='AIRPORT')return Math.min(1.6,1+[...owned].filter(p=>getTile(p).type==='AIRPORT'&&p!==id).length*.2);
  if(tile.type==='UTILITY')return [...owned].some(p=>p!==id&&getTile(p).type==='UTILITY')?1.3:.9;
  return 0;
}
export function purchaseBudget(view:AIView,player:PlayerState,id:number){
  return Math.max(0,Math.floor(Math.min(player.cash-cashBuffer(view,player),(getTile(id).price??0)*propertyMultiplier(view,player,id))));
}
export function liquidationPriority(view:AIView,player:PlayerState,id:number){
  const tile=getTile(id);
  if(!tile.colorGroup)return player.properties.filter(p=>getTile(p).type===tile.type).length>1?3:1;
  const group=getColorGroupTiles(tile.colorGroup);
  if(group.every(t=>view.tiles[t.id].ownerId===player.id))return 3;
  const broken=group.some(t=>{const owner=view.players.find(p=>p.id===view.tiles[t.id].ownerId);return owner&&!allied(view,player,owner);});
  return broken&&group.filter(t=>view.tiles[t.id].ownerId===player.id).length===1?0:1;
}
export interface LiquidationOption {type:'SELL'|'MORTGAGE';tileId:number}
export function chooseLiquidation(view:AIView,player:PlayerState,options:LiquidationOption[]):LiquidationOption|undefined {
  const score=(o:LiquidationOption)=>{
    const tile=getTile(o.tileId),state=view.tiles[o.tileId];
    const rank=o.type==='SELL'?2:liquidationPriority(view,player,o.tileId);
    const proceeds=o.type==='SELL'?(tile.houseCost??0)/2:calculateMortgageValue(tile,state.houses);
    const loss=o.type==='SELL'?(tile.rentTiers?.[state.houses]??0)-(tile.rentTiers?.[state.houses-1]??0):expectedRent(view,o.tileId);
    return rank*1e9+Math.max(0,loss)/Math.max(1,proceeds)*1e6+o.tileId;
  };
  return [...options].sort((a,b)=>score(a)-score(b))[0];
}
