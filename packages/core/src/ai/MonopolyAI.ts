import { MonopolyEngine } from '../engine/MonopolyEngine.js';
import { getTile, getColorGroupTiles } from '../board/index.js';
import { calculateUnmortgageCost } from '../board/mortgage.js';
import type { TradeProposal, PlayerState } from '../types/index.js';
import { allied, cashBuffer, expectedRent, propertyMultiplier, purchaseBudget, chooseLiquidation, type AIView, type LiquidationOption } from './strategy.js';

/**
 * 本地轻量 AI 决策代理
 * 提供合理的单机博弈决策：投骰、买地、理性竞拍、落点自动建房、债务自救、智能交易
 */
export class MonopolyAI {
  // 记录最近一次主动提议交易的玩家与轮次标识，防止同一回合内无限重复提议
  private static memory = new WeakMap<MonopolyEngine,{round:number;proactive:Set<string>; counters:Map<string,number>}>();
  private static view(engine:MonopolyEngine):AIView {
    return {players:engine.getAllPlayers(),tiles:engine.getAllTileRuntimes(),config:engine.config};
  }
  private static recall(engine:MonopolyEngine){
    let data=this.memory.get(engine);
    if(!data){data={round:engine.getCurrentRound(),proactive:new Set(),counters:new Map()};this.memory.set(engine,data);}
    if(data.round!==engine.getCurrentRound()){data.round=engine.getCurrentRound();data.proactive.clear();data.counters.clear();}
    return data;
  }

  /**
   * 执行单步 AI 决策并返回是否执行了动作
   */
  public static executeStep(engine: MonopolyEngine, automatedPlayers?: ReadonlySet<string>): boolean {
    if (engine.isGameOver()) return false;
    const controls = (player: PlayerState) => automatedPlayers ? automatedPlayers.has(player.id) : player.isAI;

    // 0. 交易阶段响应：若存在待处理交易且接收方为 AI 玩家
    const activeTrade = engine.getActiveTrade();
    if (activeTrade && activeTrade.status === 'PENDING') {
      const receiver = engine.getPlayer(activeTrade.receiverId);
      if (receiver && controls(receiver)) {
        return this.handleAITradeResponse(engine, activeTrade);
      }
      return false; // A human recipient owns this decision; do not cancel their offer.
    }

    const phase = engine.getTurnPhase();

    // 1. 拍卖阶段：轮到出价的玩家可能是任何 AI 玩家
    if (phase === 'AUCTION') {
      const auction = engine.getAuctionState();
      if (!auction) return false;

      const currentBidder = engine.getPlayer(auction.currentBidderId);
      if (!currentBidder || !controls(currentBidder)) return false;

      // Never bid against a teammate, even if completing a personal colour set.
      if(auction.highestBidderId && engine.areTeammates(currentBidder.id,auction.highestBidderId)){
        return engine.passAuction().success;
      }
      const maxBidLimit = purchaseBudget(this.view(engine),currentBidder,auction.tileId);
      const nextBid = auction.highestBid + auction.minIncrement;

      if (nextBid <= maxBidLimit && nextBid <= currentBidder.cash) {
        return engine.bidAuction(nextBid).success;
      } else {
        return engine.passAuction().success;
      }
    }

    // 2. 债务清算阶段：可能是被动受害者（如交租金的玩家）
    if (phase === 'BANKRUPTCY_CLEARING') {
      const debt = engine.getDebtState();
      if (!debt) return false;

      const debtor = engine.getPlayer(debt.debtorId);
      if (!debtor || !controls(debtor)) return false;

      // 若现金已足够，直接偿还
      if (debtor.cash >= debt.amount) {
        engine.resolveDebt();
        return true;
      }

      const options:LiquidationOption[]=[];
      for(const tileId of debtor.properties){
        if(engine.canMortgageProperty(debtor.id,tileId).success)options.push({type:'MORTGAGE',tileId});
        if(engine.canSellHouse(debtor.id,tileId).success)options.push({type:'SELL',tileId});
      }
      const option=chooseLiquidation(this.view(engine),debtor,options);
      if(option)return option.type==='SELL'?engine.sellHouse(option.tileId).success:engine.mortgageProperty(option.tileId).success;

      // 若筹措后资金达到债务要求
      if (debtor.cash >= debt.amount) {
        engine.resolveDebt();
        return true;
      }

      // 确实资不抵债，宣告破产
      engine.bankrupt();
      return true;
    }

    // 3. 正常回合流转：必须是当前行动玩家且为 AI
    const currentPlayer = engine.getCurrentPlayer();
    if (!currentPlayer || !controls(currentPlayer)) return false;

    switch (phase) {
      case 'TURN_START': {
        if (currentPlayer.inJail) {
          if (currentPlayer.getOutOfJailCards > 0) {
            engine.useGetOutOfJailCard();
            return true;
          }
          if (currentPlayer.jailTurns >= 2 && currentPlayer.cash >= engine.config.bailCost) {
            engine.payBail();
            return true;
          }
        }
        engine.rollDice();
        return true;
      }

      case 'AWAITING_BUY_DECISION': {
        const tile = getTile(currentPlayer.position);
        const price = tile.price || 0;
        if (price <= purchaseBudget(this.view(engine),currentPlayer,tile.id)) {
          engine.buyProperty();
        } else {
          engine.passProperty();
        }
        return true;
      }

      case 'ACTIONS_ALLOWED': {
        const view=this.view(engine),buffer=cashBuffer(view,currentPlayer);
        // Recover earning power after debt instead of leaving mortgages idle forever.
        const redeem=currentPlayer.properties.filter(id=>engine.getTileRuntime(id).isMortgaged && engine.canUnmortgageProperty(currentPlayer.id,id).success && currentPlayer.cash-calculateUnmortgageCost(getTile(id),engine.getTileRuntime(id))>=buffer)
          .sort((a,b)=>propertyMultiplier(view,currentPlayer,b)-propertyMultiplier(view,currentPlayer,a)||a-b)[0];
        if(redeem!==undefined)return engine.unmortgageProperty(redeem).success;
        // Paid construction only on legal, evenly built complete groups; keep a reserve
        // and leave at least eight house pieces for free teammate landing upgrades.
        const supply=32-view.tiles.reduce((sum,t)=>sum+(t.houses<5?t.houses:0),0);
        if(view.config.gameMode!=='TEAM_2V2'||supply>8){
          const builds=currentPlayer.properties.filter(id=>engine.canBuildHouse(currentPlayer.id,id).success && currentPlayer.cash-(getTile(id).houseCost??0)>=buffer+view.config.salaryAmount*.5);
          builds.sort((a,b)=>{
            const gain=(id:number)=>{const t=getTile(id),level=engine.getTileRuntime(id).houses;return ((t.rentTiers?.[level+1]??0)-expectedRent(view,id))/Math.max(1,t.houseCost??1);};
            return gain(b)-gain(a)||a-b;
          });
          if(builds.length)return engine.buildHouse(builds[0]).success;
        }

        // 尝试主动交易：同一回合至多尝试一次，如果 AI 仅差 1 块地产集齐色组垄断，且手头现金充裕 (>5,000,000)
        const tradeKey = `${currentPlayer.id}_${engine.getCurrentRound()}`;
        const memory=this.recall(engine);
        if (!memory.proactive.has(tradeKey) && currentPlayer.cash > buffer+1_000_000 && engine.config.allowTrading) {
          memory.proactive.add(tradeKey);
          const proposed = this.tryProactiveTrade(engine, currentPlayer);
          if (proposed) {
            return true;
          }
        }

        // 结束回合
        engine.endTurn();
        return true;
      }

      default:
        return false;
    }
  }

  /**
   * AI 评估并响应对方发起的交易提议
   */
  private static handleAITradeResponse(engine: MonopolyEngine, trade: TradeProposal): boolean {
    const aiPlayer = engine.getPlayer(trade.receiverId);
    const opponent = engine.getPlayer(trade.senderId);
    if (!aiPlayer || !opponent) {
      engine.rejectTrade(trade.receiverId);
      return true;
    }

    const view=this.view(engine);
    const afterTrade=new Set(aiPlayer.properties.filter(id=>!trade.requestedPropertyIds.includes(id)).concat(trade.offeredPropertyIds));
    // Evaluate the bundle together; two received deeds may complete one group.
    let receivedVal = trade.offeredCash;
    for (const tileId of trade.offeredPropertyIds) {
      const tile = getTile(tileId);
      const base = tile.price ?? 1_000_000;
      let val = base*propertyMultiplier(view,aiPlayer,tileId,afterTrade);
      if(engine.getTileRuntime(tileId).isMortgaged)val=Math.max(0,val-calculateUnmortgageCost(tile,engine.getTileRuntime(tileId)));
      receivedVal += val;
    }

    // 2. 评估 AI 出让内容的价值
    let givenVal = trade.requestedCash;
    for (const tileId of trade.requestedPropertyIds) {
      const tile = getTile(tileId);
      const base = tile.price ?? 1_000_000;
      let val = base;
      if (tile.colorGroup) {
        const groupTiles = getColorGroupTiles(tile.colorGroup);
        const ownedInGroup = aiPlayer.properties.filter((id) => getTile(id).colorGroup === tile.colorGroup);
        if (ownedInGroup.length >= groupTiles.length) {
          val = base * 3.5; // 破坏 AI 现有垄断，极大溢价
        } else {
          const opponentAfter=new Set(opponent.properties.filter(id=>!trade.offeredPropertyIds.includes(id)).concat(trade.requestedPropertyIds));
          if (!allied(view,aiPlayer,opponent) && groupTiles.every(t=>opponentAfter.has(t.id))) {
            val = base * 2.2; // 极力阻止对手集齐垄断
          } else {
            val = base * 1.1;
          }
        }
      } else if (tile.type === 'AIRPORT') {
        val = base * 1.4;
      }
      if(engine.getTileRuntime(tileId).isMortgaged)val=Math.max(0,val-calculateUnmortgageCost(tile,engine.getTileRuntime(tileId)));
      givenVal += val;
    }

    // Incoming cash counts towards liquidity; strategically priced deeds do not.
    const reserve=cashBuffer(view,aiPlayer);
    if (trade.requestedCash>trade.offeredCash && aiPlayer.cash+trade.offeredCash-trade.requestedCash<reserve) {
      return engine.rejectTrade(aiPlayer.id).success;
    }

    // 4. 决策与还价
    if (receivedVal >= givenVal * 1.05) {
      // 达到预期价值，接受交易
      const result=engine.acceptTrade(aiPlayer.id);
      return result.success || engine.rejectTrade(aiPlayer.id).success;
    } else if (receivedVal >= givenVal * 0.6) {
      // 差距在可商量还价区间（60%~105%），尝试还价弥补差额
      const diffCash = Math.round((givenVal * 1.1 - receivedVal) / 100_000) * 100_000;
      const counterCash = trade.offeredCash + diffCash;
      const memory=this.recall(engine),key=[aiPlayer.id,opponent.id].sort().join(':');
      const attempts=memory.counters.get(key)??0;
      if (attempts<2 && opponent.cash >= counterCash && counterCash > trade.offeredCash && aiPlayer.cash+counterCash-trade.requestedCash>=reserve) {
        const counterRes = engine.counterTrade(aiPlayer.id, {
          offeredPropertyIds: trade.requestedPropertyIds,
          offeredCash: trade.requestedCash,
          requestedPropertyIds: trade.offeredPropertyIds,
          requestedCash: counterCash,
        });
        if (counterRes.success) {
          memory.counters.set(key,attempts+1);
          return true;
        }
      }
      engine.rejectTrade(aiPlayer.id);
      return true;
    } else {
      // 严重亏损，直接拒绝
      engine.rejectTrade(aiPlayer.id);
      return true;
    }
  }

  /**
   * AI 尝试主动发起交易（渴望集齐最后一块缺失的色组地产）
   */
  private static tryProactiveTrade(engine: MonopolyEngine, ai: PlayerState): boolean {
    const colorGroups = [
      'BROWN',
      'LIGHT_BLUE',
      'PINK',
      'ORANGE',
      'RED',
      'YELLOW',
      'GREEN',
      'DARK_BLUE',
    ] as const;

    for (const group of colorGroups) {
      const groupTiles = getColorGroupTiles(group);
      const owned = ai.properties.filter((id) => getTile(id).colorGroup === group);

      if (owned.length === groupTiles.length - 1) {
        const missingTile = groupTiles.find((t) => !owned.includes(t.id));
        if (missingTile) {
          const targetTileState = engine.getTileRuntime(missingTile.id);
          if (targetTileState && targetTileState.ownerId && targetTileState.ownerId !== ai.id) {
            const opponent = engine.getPlayer(targetTileState.ownerId);
            if (opponent && !opponent.isBankrupt) {
              const check = engine.canOfferPropertyForTrade(opponent.id, missingTile.id);
              if (check.success) {
                const basePrice = missingTile.price ?? 1_000_000;
                // AI 愿溢价 30% 发起收购
                const reserve=cashBuffer(this.view(engine),ai);
                const mortgageDiscount=targetTileState.isMortgaged?calculateUnmortgageCost(missingTile,targetTileState):0;
                const offerCash = Math.min(Math.max(0,Math.round(basePrice * 1.3)-mortgageDiscount), ai.cash - reserve);
                if (offerCash > 0) {
                  const res = engine.proposeTrade({
                    receiverId: opponent.id,
                    offeredPropertyIds: [],
                    offeredCash: offerCash,
                    requestedPropertyIds: [missingTile.id],
                    requestedCash: 0,
                  });
                  if (res.success) {
                    return true;
                  }
                }
              }
            }
          }
        }
      }
    }
    return false;
  }
}
