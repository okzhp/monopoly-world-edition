import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BOARD_TILES,MonopolyEngine,calculateMortgageValue,calculateUnmortgageCost,getTile} from '../dist/index.js';
const reference=JSON.parse(readFileSync(new URL('./fixtures/rents-v063.json',import.meta.url),'utf8'));
for(const tile of BOARD_TILES.filter(t=>t.type==='PROPERTY'))assert.deepEqual(tile.rentTiers,reference[tile.name].map((n:number)=>n*10_000),tile.name);
const make=()=>{const e=new MonopolyEngine([1,2,3,4].map(n=>({id:`p${n}`,name:`P${n}`})),{gameMode:'TEAM_2V2'});e.start();return e;};
for(const [id,unit]of [[1,250_000],[11,500_000],[21,750_000],[31,1_000_000]])for(let level=0;level<=5;level++){
  const e=make(),p=e.getPlayer('p1')!,t=e.getTileRuntime(id);p.properties.push(id);Object.assign(t,{ownerId:p.id,houses:level});
  const expected=getTile(id).price!*.5+level*unit,cash=p.cash,assets=e.calculateTotalAsset(p),liquid=e.calculateLiquidationValue(p);
  assert.equal(calculateMortgageValue(getTile(id),level),expected);
  assert.equal(e.mortgageProperty(id).success,true);assert.equal(t.mortgagePrincipal,expected);assert.equal(t.houses,level);
  assert.equal(p.cash,cash+expected);assert.equal(e.calculateTotalAsset(p),assets,'Loan does not inflate net assets');
  assert.equal(e.calculateLiquidationValue(p),liquid,'No double-counted frozen buildings');
  assert.equal(e.canSellHouse(p.id,id).success,false);assert.equal(e.canBuildHouse(p.id,id).success,false);
  assert.equal(e.calculateRent(id).finalRent,0);assert.equal(e.mortgageProperty(id).success,false);
  const owner=e.getPlayer('p3')!;owner.position=id;(e as any).resolveTileLanding(owner,id,7);assert.equal(t.houses,level,'Team landing cannot change frozen collateral');
  const cost=calculateUnmortgageCost(getTile(id),t);assert.equal(cost,Math.round(expected*1.1));
  assert.equal(e.unmortgageProperty(id).success,true);assert.equal(p.cash,cash+expected-cost);assert.equal(t.houses,level);assert.equal(t.mortgagePrincipal,undefined);
}
// Bankruptcy clears frozen buildings and the outstanding loan as the land returns to public ownership.
{
 const e=make(),p=e.getPlayer('p1')!,t=e.getTileRuntime(1);p.properties.push(1);Object.assign(t,{ownerId:'p1',houses:3});
 e.mortgageProperty(1);const receiver=e.getPlayer('p2')!,cash=receiver.cash;p.cash=0;
 (e as any).chargePlayerMoney(p,1_000_000,'p2','RENT');
 assert.equal(t.ownerId,null);assert.equal(t.houses,0);assert.equal(t.isMortgaged,false);assert.equal(t.mortgagePrincipal,undefined);assert.equal(receiver.cash,cash);assert.equal(receiver.properties.includes(1),false);
}
console.log('✅ v0.6.3: 22 rent tables, 4 sides × 6 mortgage levels, freeze/redemption/equity/liquidation/team/inheritance');
