import { BOARD_TILES } from '@monopoly/core';

/** A presentation sandbox, deliberately separate from a live game's economy. */
export const SAMPLE_TILES = BOARD_TILES.slice(0, 8);
export const PLAYER_COLORS = ['#ef655b', '#548de7', '#e4b640', '#9b78d5'];
export const SAMPLE_POINTS: readonly [number, number][] = [[8,3.6],[5,3.6],[2,3.6],[-1,3.6],[-4,3.6],[-7,3.6],[-7,.5],[-7,-2.6]];
export interface SampleAsset { owner: number | null; level: number; mortgaged: boolean }
export interface SampleState {
  cash: number[]; positions: number[]; assets: Record<number, SampleAsset>;
  player: number; selected: number; paused: boolean; notice: string;
  movement: { player: number; from: number; to: number } | null;
}
export function initialSample(): SampleState {
  return { cash: [8_000_000,8_000_000,8_000_000,8_000_000], positions: [0,0,0,0],
    assets: {1:{owner:0,level:2,mortgaged:false},3:{owner:1,level:5,mortgaged:false},5:{owner:null,level:0,mortgaged:false},6:{owner:null,level:0,mortgaged:false}},
    player:0, selected:6, paused:false, movement:null, notice:'点击地块查看，或移动棋子体验逐格跳跃。' };
}
export type SampleAction = {type:'select'; tile:number} | {type:'player'; player:number} | {type:'move'; steps:number} | {type:'arrive'} | {type:'buy'} | {type:'build'} | {type:'mortgage'} | {type:'pause'} | {type:'reset'};
export const HOP_SECONDS=.15;
export function sampleTokenPose(s:SampleState, player:number, elapsed:number, reduced=false){
  let [x,z]=SAMPLE_POINTS[s.positions[player]],hop=0;
  if(s.movement?.player===player){
    const m=s.movement,travel=Math.min(m.to-m.from,Math.max(0,elapsed)/(reduced?.1:HOP_SECONDS));
    const i=Math.floor(travel),t=travel-i,a=SAMPLE_POINTS[Math.min(m.to,m.from+i)],b=SAMPLE_POINTS[Math.min(m.to,m.from+i+1)];
    x=a[0]+(b[0]-a[0])*t;z=a[1]+(b[1]-a[1])*t;hop=reduced?0:4*.65*t*(1-t);
  }
  const sharing=s.positions.filter((pos,index)=>pos===s.positions[player]&&index!==s.movement?.player).length;
  const offset=sharing>1?.44:0;
  // Once moving, leave the shared starting slot; settle into the destination slot on arrival.
  const slot=s.movement?.player===player?0:offset;
  return {x:x+(player%2?slot:-slot),y:.6+hop,z:z+.2+(player<2?-slot:slot)};
}
export function sampleReducer(s: SampleState, a: SampleAction): SampleState {
  if(a.type==='reset') return initialSample();
  if(a.type==='select') return SAMPLE_TILES[a.tile] ? {...s,selected:a.tile}:s;
  if(a.type==='pause') return {...s,paused:!s.paused};
  if(s.paused) return s;
  if(a.type==='arrive') {
    if(!s.movement) return s;
    const {player,to}=s.movement, positions=[...s.positions];positions[player]=to;
    return {...s,positions,movement:null,selected:to,notice:`P${player+1}到达${SAMPLE_TILES[to].name}`};
  }
  if(s.movement) return s;
  if(a.type==='player') return a.player>=0&&a.player<4 ? {...s,player:a.player}:s;
  if(a.type==='move') {
    if(!Number.isInteger(a.steps)||a.steps<1||a.steps>3) return s;
    const from=s.positions[s.player],to=Math.min(7,from+a.steps);
    return to===from ? {...s,notice:'已到样板终点，可切换玩家或重置样板。'} : {...s,movement:{player:s.player,from,to},notice:`P${s.player+1}移动中`};
  }
  const tile=SAMPLE_TILES[s.selected], asset=s.assets[s.selected];
  if(!asset) return s;
  if(a.type==='buy' && asset.owner===null && (tile.price??Infinity)<=s.cash[s.player]) {
    const cash=[...s.cash];cash[s.player]-=tile.price!;
    return {...s,cash,assets:{...s.assets,[tile.id]:{...asset,owner:s.player}},notice:`P${s.player+1}购买${tile.name}`};
  }
  if(a.type==='build' && tile.type==='PROPERTY' && asset.owner===s.player && !asset.mortgaged && asset.level<5) {
    return {...s,assets:{...s.assets,[tile.id]:{...asset,level:asset.level+1}},notice:`${tile.name}${asset.level===4?'升级地标':'加盖房屋'}（样板免费预览）`};
  }
  // Mortgage preview follows the live rule that the owner's whole colour group must be clear.
  const groupHasBuildings=tile.colorGroup && SAMPLE_TILES.some(t=>t.colorGroup===tile.colorGroup && s.assets[t.id]?.owner===s.player && s.assets[t.id].level>0);
  if(a.type==='mortgage' && asset.owner===s.player && !groupHasBuildings) {
    const cost=asset.mortgaged ? Math.ceil((tile.mortgageValue??0)*1.1) : -(tile.mortgageValue??0);
    if(s.cash[s.player]<cost)return s;
    const cash=[...s.cash];cash[s.player]-=cost;
    return {...s,cash,assets:{...s.assets,[tile.id]:{...asset,mortgaged:!asset.mortgaged}},notice:`${tile.name}${asset.mortgaged?'已赎回':'已抵押'}`};
  }
  return s;
}
