import {
  MonopolyEngine,
  getTile,
  getColorGroupTiles,
} from '@monopoly/core';
import type { TradeProposal, PlayerState } from '@monopoly/core';

/**
 * 本地轻量 AI 决策代理
 * 提供合理的单机博弈决策：投骰、买地、理性竞拍、均匀建房、债务自救、智能交易
 */
export class LocalAIAgent {
  // 记录最近一次主动提议交易的玩家与轮次标识，防止同一回合内无限重复提议
  private static lastProactiveTradeKey = '';

  /**
   * 执行单步 AI 决策并返回是否执行了动作
   */
  public static executeStep(engine: MonopolyEngine): boolean {
    if (engine.isGameOver()) return false;

    // 0. 交易阶段响应：若存在待处理交易且接收方为 AI 玩家
    const activeTrade = engine.getActiveTrade();
    if (activeTrade && activeTrade.status === 'PENDING') {
      const receiver = engine.getPlayer(activeTrade.receiverId);
      if (receiver && receiver.isAI) {
        return this.handleAITradeResponse(engine, activeTrade);
      }
    }

    const phase = engine.getTurnPhase();

    // 1. 拍卖阶段：轮到出价的玩家可能是任何 AI 玩家
    if (phase === 'AUCTION') {
      const auction = engine.getAuctionState();
      if (!auction) return false;

      const currentBidder = engine.getPlayer(auction.currentBidderId);
      if (!currentBidder || !currentBidder.isAI) return false;

      const tile = getTile(auction.tileId);
      const basePrice = tile.price || 1_000_000;

      // 评估价值：若有同色组加成则溢价，否则按 85% 估值
      let valuation = basePrice * 0.85;
      if (tile.colorGroup) {
        const ownedInGroup = currentBidder.properties.filter((id) => getTile(id).colorGroup === tile.colorGroup);
        if (ownedInGroup.length > 0) {
          valuation = basePrice * 1.35; // 渴望集齐同色组
        }
      }

      // 出价上限受限于当前手头现金的 50%
      const maxBidLimit = Math.min(valuation, currentBidder.cash * 0.5);
      const nextBid = auction.highestBid + auction.minIncrement;

      if (nextBid <= maxBidLimit && nextBid <= currentBidder.cash) {
        engine.bidAuction(nextBid);
        return true;
      } else {
        engine.passAuction();
        return true;
      }
    }

    // 2. 债务清算阶段：可能是被动受害者（如交租金的玩家）
    if (phase === 'BANKRUPTCY_CLEARING') {
      const debt = engine.getDebtState();
      if (!debt) return false;

      const debtor = engine.getPlayer(debt.debtorId);
      if (!debtor || !debtor.isAI) return false;

      // 若现金已足够，直接偿还
      if (debtor.cash >= debt.amount) {
        engine.resolveDebt();
        return true;
      }

      // 自救策略一：变卖房屋
      for (const tileId of debtor.properties) {
        if (debtor.cash >= debt.amount) break;
        const res = engine.canSellHouse(debtor.id, tileId);
        if (res.success) {
          engine.sellHouse(tileId);
          return true; // 每一步逐步执行，触发动画/状态更新
        }
      }

      // 自救策略二：抵押地产
      for (const tileId of debtor.properties) {
        if (debtor.cash >= debt.amount) break;
        const res = engine.canMortgageProperty(debtor.id, tileId);
        if (res.success) {
          engine.mortgageProperty(tileId);
          return true;
        }
      }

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
    if (!currentPlayer || !currentPlayer.isAI) return false;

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
        // 留 1,500,000 安全储备金，防踩中高租金
        if (currentPlayer.cash >= price + 1_500_000) {
          engine.buyProperty();
        } else {
          engine.passProperty();
        }
        return true;
      }

      case 'ACTIONS_ALLOWED': {
        // 尝试建房升级
        let builtAny = false;
        if (currentPlayer.cash > 2_500_000) {
          for (const tileId of currentPlayer.properties) {
            const check = engine.canBuildHouse(currentPlayer.id, tileId);
            if (check.success) {
              const res = engine.buildHouse(tileId);
              if (res.success) {
                builtAny = true;
                break; // 下次循环继续
              }
            }
          }
        }

        if (builtAny) {
          return true;
        }

        // 尝试主动交易：同一回合至多尝试一次，如果 AI 仅差 1 块地产集齐色组垄断，且手头现金充裕 (>5,000,000)
        const tradeKey = `${currentPlayer.id}_${engine.getCurrentRound()}`;
        if (this.lastProactiveTradeKey !== tradeKey && currentPlayer.cash > 5_000_000 && engine.config.allowTrading) {
          this.lastProactiveTradeKey = tradeKey;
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

    // 1. 评估 AI 接收内容的价值
    let receivedVal = trade.offeredCash;
    for (const tileId of trade.offeredPropertyIds) {
      const tile = getTile(tileId);
      const base = tile.price ?? 1_000_000;
      let val = base;
      if (tile.colorGroup) {
        const groupTiles = getColorGroupTiles(tile.colorGroup);
        const ownedInGroup = aiPlayer.properties.filter((id) => getTile(id).colorGroup === tile.colorGroup);
        if (ownedInGroup.length + 1 >= groupTiles.length) {
          val = base * 2.2; // 能集齐同色组：溢价 2.2 倍
        } else if (ownedInGroup.length > 0) {
          val = base * 1.35;
        }
      } else if (tile.type === 'AIRPORT') {
        const airports = aiPlayer.properties.filter((id) => getTile(id).type === 'AIRPORT');
        val = base * (1 + (airports.length + 1) * 0.3);
      }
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
          const oppOwned = opponent.properties.filter((id) => getTile(id).colorGroup === tile.colorGroup);
          if (oppOwned.length + 1 >= groupTiles.length) {
            val = base * 2.2; // 极力阻止对手集齐垄断
          } else {
            val = base * 1.1;
          }
        }
      } else if (tile.type === 'AIRPORT') {
        val = base * 1.4;
      }
      givenVal += val;
    }

    // 3. 安全资金底线：索要现金后不能击穿 100 万储备金
    if (trade.requestedCash > 0 && aiPlayer.cash - trade.requestedCash < 1_000_000) {
      if (receivedVal < givenVal * 1.6) {
        engine.rejectTrade(aiPlayer.id);
        return true;
      }
    }

    // 4. 决策与还价
    if (receivedVal >= givenVal * 1.05) {
      // 达到预期价值，接受交易
      engine.acceptTrade(aiPlayer.id);
      return true;
    } else if (receivedVal >= givenVal * 0.6) {
      // 差距在可商量还价区间（60%~105%），尝试还价弥补差额
      const diffCash = Math.round((givenVal * 1.1 - receivedVal) / 100_000) * 100_000;
      const counterCash = trade.offeredCash + diffCash;
      if (opponent.cash >= counterCash && counterCash > trade.offeredCash) {
        const counterRes = engine.counterTrade(aiPlayer.id, {
          offeredPropertyIds: trade.requestedPropertyIds,
          offeredCash: trade.requestedCash,
          requestedPropertyIds: trade.offeredPropertyIds,
          requestedCash: counterCash,
        });
        if (counterRes.success) {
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
          const snapshot = engine.getSnapshot();
          const targetTileState = snapshot.tiles[missingTile.id];
          if (targetTileState && targetTileState.ownerId && targetTileState.ownerId !== ai.id) {
            const opponent = engine.getPlayer(targetTileState.ownerId);
            if (opponent && !opponent.isBankrupt) {
              const check = engine.canOfferPropertyForTrade(opponent.id, missingTile.id);
              if (check.success) {
                const basePrice = missingTile.price ?? 1_000_000;
                // AI 愿溢价 30% 发起收购
                const offerCash = Math.min(Math.round(basePrice * 1.3), ai.cash - 2_000_000);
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
