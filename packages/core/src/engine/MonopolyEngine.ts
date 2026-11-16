import {
  TileDefinition,
  TileRuntimeState,
  PlayerState,
  GameConfig,
  TurnPhase,
  DiceRollResult,
  CardDefinition,
  GameEvent,
  GameEventType,
  RentCalculation,
  ColorGroup,
  AuctionState,
  DebtState,
  ActionResult,
} from '../types/index.js';
import {
  BOARD_TILES,
  AIRPORT_RENTS,
  UTILITY_MULTIPLIERS,
  DEFAULT_GAME_CONFIG,
  getTile,
  getColorGroupTiles,
  getNearestAirportTileId,
  getNearestUtilityTileId,
} from '../board/index.js';
import { CardDeckManager } from '../cards/index.js';
import { DiceRoller } from './dice.js';

export interface EngineInitPlayer {
  id: string;
  name: string;
  isAI?: boolean;
  color?: string;
}

export interface GameStateSnapshot {
  round: number;
  currentTurnIndex: number;
  currentPlayerId: string;
  turnPhase: TurnPhase;
  freeParkingPool: number;
  lastRoll: DiceRollResult | null;
  mustRollAgain: boolean;
  consecutiveDoubles: number;
  players: PlayerState[];
  tiles: TileRuntimeState[];
  winner: PlayerState | null;
  isGameOver: boolean;
  auction: AuctionState | null;
  pendingDebt: DebtState | null;
}

/**
 * 《大富翁·世界之旅》核心规则引擎 (Monopoly Headless Engine)
 * 纯 TypeScript 实现，零 DOM/网络依赖，实现完整的 40 格棋盘生命周期管理与商业规则仲裁
 */
export class MonopolyEngine {
  public readonly config: GameConfig;
  public readonly diceRoller: DiceRoller;
  public readonly cardDeck: CardDeckManager;

  private players: PlayerState[] = [];
  private tiles: TileRuntimeState[] = [];
  private currentPlayerIndex: number = 0;
  private currentRound: number = 1;
  private turnPhase: TurnPhase = 'GAME_NOT_STARTED';

  private freeParkingPoolAmount: number = 0;
  private lastRollResult: DiceRollResult | null = null;
  private consecutiveDoubles: number = 0;
  private mustRollAgain: boolean = false;
  private winner: PlayerState | null = null;

  // 阶段二新增状态：公开拍卖与债务清算
  private auctionState: AuctionState | null = null;
  private pendingDebt: DebtState | null = null;

  private listeners: ((event: GameEvent) => void)[] = [];
  private eventHistory: GameEvent[] = [];

  constructor(
    players: EngineInitPlayer[],
    config: Partial<GameConfig> = {},
    customRng?: () => number
  ) {
    if (players.length < 2 || players.length > 6) {
      throw new Error(`Player count must be between 2 and 6. Given: ${players.length}`);
    }

    this.config = { ...DEFAULT_GAME_CONFIG, ...config };
    this.diceRoller = new DiceRoller(customRng);
    this.cardDeck = new CardDeckManager(customRng);

    this.initBoardTiles();
    this.initPlayers(players);
  }

  /**
   * 初始化棋盘所有 40 格的动态运行时状态
   */
  private initBoardTiles(): void {
    this.tiles = BOARD_TILES.map((t) => ({
      id: t.id,
      ownerId: null,
      houses: 0,
      isMortgaged: false,
    }));
  }

  /**
   * 初始化所有参赛玩家状态
   */
  private initPlayers(players: EngineInitPlayer[]): void {
    const defaultColors = ['#E53935', '#1E88E5', '#43A047', '#FB8C00', '#8E24AA', '#00ACC1'];

    this.players = players.map((p, index) => ({
      id: p.id,
      name: p.name,
      isAI: !!p.isAI,
      cash: this.config.startingCash,
      position: 0,
      inJail: false,
      jailTurns: 0,
      getOutOfJailCards: 0,
      properties: [],
      isBankrupt: false,
      bankruptTo: null,
      color: p.color || defaultColors[index % defaultColors.length],
    }));
  }

  // ==========================================
  // 事件与监听体系 (Event System)
  // ==========================================

  public on(listener: (event: GameEvent) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private emit(type: GameEventType, message: string, data?: Record<string, unknown>): void {
    const event: GameEvent = {
      type,
      playerId: this.getCurrentPlayer()?.id,
      message,
      data,
      timestamp: Date.now(),
    };
    this.eventHistory.push(event);
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error('Error in event listener:', err);
      }
    }
  }

  public getEventHistory(): readonly GameEvent[] {
    return this.eventHistory;
  }

  // ==========================================
  // 游戏启动与生命周期 (Lifecycle)
  // ==========================================

  /**
   * 启动游戏
   */
  public start(): void {
    if (this.turnPhase !== 'GAME_NOT_STARTED') {
      throw new Error(`Game already started, current phase: ${this.turnPhase}`);
    }

    this.currentPlayerIndex = 0;
    this.currentRound = 1;
    this.turnPhase = 'TURN_START';
    this.consecutiveDoubles = 0;
    this.mustRollAgain = false;

    this.emit('GAME_START', '《大富翁·世界之旅》正式开局！', {
      playerCount: this.players.length,
      startingCash: this.config.startingCash,
      victoryCondition: this.config.victoryCondition,
    });

    const firstPlayer = this.getCurrentPlayer();
    this.emit('TURN_START', `第 ${this.currentRound} 轮开始，轮到玩家【${firstPlayer.name}】行动。`, {
      round: this.currentRound,
      playerId: firstPlayer.id,
      inJail: firstPlayer.inJail,
    });
  }

  // ==========================================
  // 核心回合操作：掷骰、移动、落点结算
  // ==========================================

  /**
   * 投掷骰子
   */
  public rollDice(): DiceRollResult {
    const player = this.getCurrentPlayer();

    if (this.turnPhase !== 'TURN_START' && !(this.turnPhase === 'ACTIONS_ALLOWED' && this.mustRollAgain)) {
      throw new Error(`Cannot roll dice during phase: ${this.turnPhase}`);
    }

    // 掷骰子
    const roll = this.diceRoller.roll(this.consecutiveDoubles);
    this.lastRollResult = roll;
    this.turnPhase = 'DICE_ROLLED';

    this.emit('DICE_ROLLED', `【${player.name}】掷出了 [${roll.die1}] 和 [${roll.die2}]，总和 ${roll.total} 点${roll.isDoubles ? '（双数！）' : ''}。`, {
      roll,
      playerId: player.id,
    });

    // 1. 若玩家在监狱中
    if (player.inJail) {
      this.handleJailDiceRoll(player, roll);
      return roll;
    }

    // 2. 正常玩家连续 3 次掷出双数 -> 直接进监狱超速羁押！
    if (roll.isDoubles) {
      this.consecutiveDoubles = roll.consecutiveDoubles;
      if (this.consecutiveDoubles >= 3) {
        this.emit('SENT_TO_JAIL', `【${player.name}】连续 3 次掷出双数超速，直接被逮捕送入监狱！`, {
          reason: 'TRIPLE_DOUBLES',
        });
        this.sendPlayerToJail(player);
        this.consecutiveDoubles = 0;
        this.mustRollAgain = false;
        this.turnPhase = 'ACTIONS_ALLOWED';
        return roll;
      }
      this.mustRollAgain = true;
    } else {
      this.consecutiveDoubles = 0;
      this.mustRollAgain = false;
    }

    // 3. 正常行进
    this.executePlayerMove(player, roll.total, roll.total);
    return roll;
  }

  /**
   * 处理在狱中的掷骰逻辑
   */
  private handleJailDiceRoll(player: PlayerState, roll: DiceRollResult): void {
    if (roll.isDoubles) {
      // 投出双数：成功免费出狱，并立即前进步数（双数出狱不获得再投一次奖励）
      player.inJail = false;
      player.jailTurns = 0;
      this.consecutiveDoubles = 0;
      this.mustRollAgain = false;

      this.emit('OUT_OF_JAIL', `【${player.name}】掷出双数 [${roll.die1}, ${roll.die2}]，成功免费出狱！`, {
        reason: 'DOUBLES_ROLLED',
      });

      this.executePlayerMove(player, roll.total, roll.total);
    } else {
      // 未投出双数
      player.jailTurns += 1;
      this.mustRollAgain = false;

      if (player.jailTurns >= 3) {
        // 已在狱中待满 3 回合，强制支付保释金出狱
        this.emit('OUT_OF_JAIL', `【${player.name}】已在狱中 3 回合，强制支付保释金 ${this.config.bailCost} 出狱。`, {
          reason: 'FORCED_BAIL_AFTER_3_TURNS',
          bailCost: this.config.bailCost,
        });

        this.chargePlayerMoney(player, this.config.bailCost, 'BANK', 'BAIL');
        player.inJail = false;
        player.jailTurns = 0;

        if (!player.isBankrupt && this.turnPhase !== 'BANKRUPTCY_CLEARING') {
          this.executePlayerMove(player, roll.total, roll.total);
        }
      } else {
        // 继续服刑
        this.emit('SENT_TO_JAIL', `【${player.name}】未掷出双数，继续在监狱服刑（第 ${player.jailTurns}/3 回合）。`, {
          jailTurns: player.jailTurns,
        });
        this.turnPhase = 'ACTIONS_ALLOWED';
      }
    }
  }

  /**
   * 监狱中自愿支付保释金出狱
   */
  public payBail(): boolean {
    const player = this.getCurrentPlayer();
    if (!player.inJail) {
      throw new Error(`Player ${player.name} is not in jail.`);
    }
    if (this.turnPhase !== 'TURN_START') {
      throw new Error(`Can only pay bail at TURN_START phase.`);
    }

    if (player.cash < this.config.bailCost) {
      this.emit('JAIL_PAY_FAILED', `【${player.name}】资金不足，无法支付保释金 ${this.config.bailCost}。`);
      return false;
    }

    this.chargePlayerMoney(player, this.config.bailCost, 'BANK', 'BAIL');
    player.inJail = false;
    player.jailTurns = 0;

    this.emit('OUT_OF_JAIL', `【${player.name}】支付保释金 ${this.config.bailCost}，重获自由！`, {
      reason: 'PAID_BAIL',
      cost: this.config.bailCost,
    });

    return true;
  }

  /**
   * 监狱中使用“出狱许可证”免罪出狱
   */
  public useGetOutOfJailCard(): boolean {
    const player = this.getCurrentPlayer();
    if (!player.inJail) {
      throw new Error(`Player ${player.name} is not in jail.`);
    }
    if (this.turnPhase !== 'TURN_START') {
      throw new Error(`Can only use Get Out Of Jail Card at TURN_START phase.`);
    }
    if (player.getOutOfJailCards <= 0) {
      throw new Error(`Player ${player.name} does not hold a Get Out Of Jail Free card.`);
    }

    player.getOutOfJailCards -= 1;
    player.inJail = false;
    player.jailTurns = 0;

    this.cardDeck.returnCard({
      id: 'used_get_out_of_jail',
      deck: 'CHANCE',
      title: '出狱许可证',
      description: '归还使用过的出狱许可证。',
      action: 'GET_OUT_OF_JAIL_FREE',
    });

    this.emit('OUT_OF_JAIL', `【${player.name}】使用了【出狱许可证】，立即无罪释放！`, {
      reason: 'USED_CARD',
    });

    return true;
  }

  /**
   * 执行玩家棋子在棋盘上的顺时针移动
   */
  private executePlayerMove(player: PlayerState, steps: number, diceSum: number): void {
    this.turnPhase = 'MOVING';

    const oldPos = player.position;
    const newPos = (oldPos + steps) % 40;
    const passedGo = oldPos + steps >= 40;

    player.position = newPos;

    this.emit('PLAYER_MOVE', `【${player.name}】前进了 ${steps} 格，从 [${oldPos}] 移动到 [${newPos}: ${getTile(newPos).name}]。`, {
      playerId: player.id,
      from: oldPos,
      to: newPos,
      steps,
      passedGo,
    });

    // 经过起点发薪结算
    if (passedGo) {
      let salary = this.config.salaryAmount;
      const isExactGoLanding = newPos === 0;

      if (isExactGoLanding && this.config.doubleSalaryOnGo) {
        salary *= 2;
        this.emit('PASS_GO', `【${player.name}】精准停留在起点(GO)！触发房规奖励，领取双倍薪水 ${salary}！`, {
          salary,
          exactLanding: true,
        });
      } else {
        this.emit('PASS_GO', `【${player.name}】顺时针经过起点(GO)，领取定期薪资 ${salary}。`, {
          salary,
          exactLanding: false,
        });
      }

      player.cash += salary;
    }

    // 落点地块规则结算
    this.resolveTileLanding(player, newPos, diceSum);
  }

  /**
   * 结算地块落点效果
   */
  private resolveTileLanding(player: PlayerState, tileId: number, diceSum: number): void {
    this.turnPhase = 'RESOLVING_TILE';
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];

    this.emit('LAND_ON_TILE', `【${player.name}】停留在【${tileDef.name}】(${tileDef.nameEn})。`, {
      tileId,
      tileType: tileDef.type,
    });

    switch (tileDef.type) {
      case 'GO': {
        this.turnPhase = 'ACTIONS_ALLOWED';
        break;
      }

      case 'PROPERTY':
      case 'AIRPORT':
      case 'UTILITY': {
        if (tileRuntime.ownerId === null) {
          // 无主地：进入购买决策阶段
          this.turnPhase = 'AWAITING_BUY_DECISION';
          this.emit('LAND_ON_TILE', `地块【${tileDef.name}】目前无主，售价 ${tileDef.price}。等待【${player.name}】决定是否购买。`, {
            tileId,
            price: tileDef.price,
            canAfford: player.cash >= (tileDef.price ?? 0),
          });
        } else if (tileRuntime.ownerId === player.id) {
          // 自有地：巡视名下产业
          this.emit('LAND_ON_TILE', `【${player.name}】巡视名下产业【${tileDef.name}】。`, {
            tileId,
          });
          this.turnPhase = 'ACTIONS_ALLOWED';
        } else {
          // 他人地产：结算租金
          this.handleRentPayment(player, tileRuntime, tileDef, diceSum);
          if (!this.pendingDebt && !this.isGameOver() && !player.isBankrupt) {
            this.turnPhase = 'ACTIONS_ALLOWED';
          }
        }
        break;
      }

      case 'TAX': {
        const tax = tileDef.taxAmount ?? 0;
        this.emit('TAX_PAID', `【${player.name}】缴纳【${tileDef.name}】${tax}。`, {
          tax,
          tileId,
        });

        if (this.config.freeParkingPool) {
          this.freeParkingPoolAmount += tax;
        }

        this.chargePlayerMoney(player, tax, 'BANK', 'TAX');
        if (!this.pendingDebt && !this.isGameOver() && !player.isBankrupt) {
          this.turnPhase = 'ACTIONS_ALLOWED';
        }
        break;
      }

      case 'FREE_PARKING': {
        if (this.config.freeParkingPool && this.freeParkingPoolAmount > 0) {
          const bonus = this.freeParkingPoolAmount;
          this.freeParkingPoolAmount = 0;
          player.cash += bonus;
          this.emit('FREE_PARKING_COLLECTED', `🎉【${player.name}】停留在免费停车场，赢得累积奖池全部奖金 ${bonus}！`, {
            bonus,
          });
        } else {
          this.emit('LAND_ON_TILE', `【${player.name}】在免费停车场休息，暂无事件发生。`);
        }
        this.turnPhase = 'ACTIONS_ALLOWED';
        break;
      }

      case 'GO_TO_JAIL': {
        this.emit('SENT_TO_JAIL', `【${player.name}】踩中【前往监狱】，立即被押送进监狱！`, {
          reason: 'LAND_ON_GO_TO_JAIL_TILE',
        });
        this.sendPlayerToJail(player);
        this.consecutiveDoubles = 0;
        this.mustRollAgain = false;
        this.turnPhase = 'ACTIONS_ALLOWED';
        break;
      }

      case 'JAIL': {
        this.emit('LAND_ON_TILE', `【${player.name}】路过监狱探望朋友（探监区无事发生）。`);
        this.turnPhase = 'ACTIONS_ALLOWED';
        break;
      }

      case 'CHANCE':
      case 'CHEST': {
        const cardDeckType = tileDef.type === 'CHANCE' ? 'CHANCE' : 'COMMUNITY_CHEST';
        const card = this.cardDeck.drawCard(cardDeckType);
        this.turnPhase = 'CARD_DRAWN';

        this.emit('CARD_DRAWN', `【${player.name}】抽取了【${card.title}】：${card.description}`, {
          card,
        });

        this.executeCardAction(player, card, diceSum);
        break;
      }
    }
  }

  // ==========================================
  // 地产购买与拍卖流转
  // ==========================================

  /**
   * 当前玩家购买当前落脚的无主地产
   */
  public buyProperty(): boolean {
    const player = this.getCurrentPlayer();
    if (this.turnPhase !== 'AWAITING_BUY_DECISION') {
      throw new Error(`Cannot buy property during phase: ${this.turnPhase}`);
    }

    const tileDef = getTile(player.position);
    const tileRuntime = this.tiles[player.position];
    const price = tileDef.price ?? 0;

    if (tileRuntime.ownerId !== null) {
      throw new Error(`Tile ${tileDef.name} is already owned by ${tileRuntime.ownerId}`);
    }

    if (player.cash < price) {
      this.emit('PROPERTY_BOUGHT', `【${player.name}】资金不足（需 ${price}，现有 ${player.cash}），无法直接按标价购买【${tileDef.name}】。`, {
        success: false,
      });

      // 资金不足时，若开启强制拍卖则自动转入公开拍卖
      if (this.config.mandatoryAuction) {
        this.startAuction(player.position);
      } else {
        this.turnPhase = 'ACTIONS_ALLOWED';
      }
      return false;
    }

    // 扣除买地现金
    player.cash -= price;
    tileRuntime.ownerId = player.id;
    player.properties.push(tileDef.id);

    this.emit('PROPERTY_BOUGHT', `【${player.name}】支付 ${price}，成功买下地产【${tileDef.name}】！`, {
      tileId: tileDef.id,
      price,
      success: true,
      remainingCash: player.cash,
    });

    this.turnPhase = 'ACTIONS_ALLOWED';
    return true;
  }

  /**
   * 当前玩家放弃以原价购买当前地块
   */
  public passProperty(): void {
    const player = this.getCurrentPlayer();
    if (this.turnPhase !== 'AWAITING_BUY_DECISION') {
      throw new Error(`Cannot pass property during phase: ${this.turnPhase}`);
    }

    const tileDef = getTile(player.position);
    this.emit('PROPERTY_PASSED', `【${player.name}】选择放弃以标价购买【${tileDef.name}】。`, {
      tileId: tileDef.id,
    });

    // 若开启强制拍卖（官方规则），立即触发全员公开拍卖
    if (this.config.mandatoryAuction) {
      this.startAuction(player.position);
    } else {
      this.turnPhase = 'ACTIONS_ALLOWED';
    }
  }

  // ==========================================
  // 无主地公开拍卖系统 (Auction FSM)
  // ==========================================

  /**
   * 启动地块公开拍卖
   */
  public startAuction(targetTileId?: number): ActionResult {
    const tileId = targetTileId !== undefined ? targetTileId : this.getCurrentPlayer().position;
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];

    if (tileRuntime.ownerId !== null) {
      return { success: false, message: `地块【${tileDef.name}】已有主人，无法拍卖` };
    }

    if (tileDef.type !== 'PROPERTY' && tileDef.type !== 'AIRPORT' && tileDef.type !== 'UTILITY') {
      return { success: false, message: `地块【${tileDef.name}】不可被买卖拍卖` };
    }

    const activePlayers = this.getActivePlayers();
    if (activePlayers.length === 0) {
      return { success: false, message: '没有有效玩家可参与竞拍' };
    }

    const activeBidderIds = activePlayers.map((p) => p.id);
    const minIncrement = Math.max(50_000, Math.floor((tileDef.price ?? 100_000) * 0.1));

    // 起始叫价人为当前行动玩家
    const currentBidderId = this.getCurrentPlayer().id;

    this.auctionState = {
      tileId,
      highestBid: 0,
      highestBidderId: null,
      currentBidderId,
      activeBidderIds,
      minIncrement,
    };

    this.turnPhase = 'AUCTION';

    this.emit('AUCTION_START', `📢 地产【${tileDef.name}】进入公开拍卖！加价阶梯为 ${minIncrement}。当前轮到【${this.getPlayer(currentBidderId)?.name}】叫价。`, {
      tileId,
      tileName: tileDef.name,
      minIncrement,
      activeBidderIds,
      currentBidderId,
    });

    return {
      success: true,
      message: `【${tileDef.name}】公开拍卖开始`,
      data: { ...this.auctionState },
    };
  }

  /**
   * 拍卖出价
   */
  public bidAuction(amount: number): ActionResult {
    if (this.turnPhase !== 'AUCTION' || !this.auctionState) {
      return { success: false, message: '当前并未处于拍卖阶段' };
    }

    const currentBidder = this.getPlayer(this.auctionState.currentBidderId);
    if (!currentBidder) {
      return { success: false, message: '当前叫价玩家不存在' };
    }

    const minRequired = this.auctionState.highestBid === 0
      ? this.auctionState.minIncrement
      : this.auctionState.highestBid + this.auctionState.minIncrement;

    if (amount < minRequired) {
      return { success: false, message: `出价过低，当前最低需出价 ${minRequired}` };
    }

    if (currentBidder.cash < amount) {
      return {
        success: false,
        message: `玩家【${currentBidder.name}】资金不足（需 ${amount}，现有 ${currentBidder.cash}）`,
      };
    }

    this.auctionState.highestBid = amount;
    this.auctionState.highestBidderId = currentBidder.id;

    const tileDef = getTile(this.auctionState.tileId);
    this.emit('AUCTION_BID', `🏷️【${currentBidder.name}】出价 ${amount} 竞拍【${tileDef.name}】！`, {
      tileId: tileDef.id,
      bidderId: currentBidder.id,
      bidderName: currentBidder.name,
      amount,
    });

    // 检查是否只剩下该出价者一人在 activeBidderIds 列表中
    if (
      this.auctionState.activeBidderIds.length === 1 &&
      this.auctionState.activeBidderIds[0] === currentBidder.id
    ) {
      this.concludeAuction();
      return { success: true, message: `出价成功，【${currentBidder.name}】以 ${amount} 成为最终得标者！` };
    }

    // 轮换到下一个活跃竞标者
    this.advanceAuctionBidder();

    return { success: true, message: `出价成功，当前最高出价 ${amount}` };
  }

  /**
   * 拍卖放弃叫价（弃权）
   */
  public passAuction(): ActionResult {
    if (this.turnPhase !== 'AUCTION' || !this.auctionState) {
      return { success: false, message: '当前并未处于拍卖阶段' };
    }

    const currentBidder = this.getPlayer(this.auctionState.currentBidderId);
    const tileDef = getTile(this.auctionState.tileId);

    this.emit('AUCTION_PASS', `🏳️【${currentBidder?.name ?? '玩家'}】放弃对【${tileDef.name}】的竞价。`, {
      playerId: this.auctionState.currentBidderId,
      tileId: tileDef.id,
    });

    // 从活跃列表中移除弃权者
    this.auctionState.activeBidderIds = this.auctionState.activeBidderIds.filter(
      (id) => id !== this.auctionState!.currentBidderId
    );

    // 检查竞拍结束判定
    if (this.auctionState.activeBidderIds.length === 0) {
      // 全员弃权
      this.concludeAuction();
      return { success: true, message: '全员弃权，拍卖结束' };
    }

    if (
      this.auctionState.activeBidderIds.length === 1 &&
      this.auctionState.highestBidderId !== null
    ) {
      // 只剩最后一人且该人即最高出价者
      if (this.auctionState.activeBidderIds[0] === this.auctionState.highestBidderId) {
        this.concludeAuction();
        return { success: true, message: '竞拍结束，产生得标者' };
      }
    }

    // 轮换至下一个活跃竞标者
    this.advanceAuctionBidder();

    return { success: true, message: '弃权成功，轮到下一位出价者' };
  }

  private advanceAuctionBidder(): void {
    if (!this.auctionState || this.auctionState.activeBidderIds.length === 0) {
      return;
    }

    const currentIndex = this.auctionState.activeBidderIds.indexOf(this.auctionState.currentBidderId);
    let nextIndex = 0;
    if (currentIndex !== -1) {
      nextIndex = (currentIndex + 1) % this.auctionState.activeBidderIds.length;
    }
    this.auctionState.currentBidderId = this.auctionState.activeBidderIds[nextIndex];
  }

  private concludeAuction(): void {
    if (!this.auctionState) return;

    const tileDef = getTile(this.auctionState.tileId);
    const tileRuntime = this.tiles[this.auctionState.tileId];

    if (this.auctionState.highestBidderId && this.auctionState.highestBid > 0) {
      const winner = this.getPlayer(this.auctionState.highestBidderId)!;
      winner.cash -= this.auctionState.highestBid;
      tileRuntime.ownerId = winner.id;
      winner.properties.push(tileDef.id);

      this.emit('AUCTION_CONCLUDED', `🔨 拍卖落槌成交！地产【${tileDef.name}】由【${winner.name}】以 ${this.auctionState.highestBid} 成功拍得！`, {
        tileId: tileDef.id,
        winnerId: winner.id,
        winnerName: winner.name,
        finalPrice: this.auctionState.highestBid,
        isSold: true,
      });
    } else {
      this.emit('AUCTION_CONCLUDED', `🔨 地产【${tileDef.name}】因全员弃权流拍，依然为无主地产。`, {
        tileId: tileDef.id,
        isSold: false,
      });
    }

    this.auctionState = null;
    this.turnPhase = 'ACTIONS_ALLOWED';
  }

  // ==========================================
  // 租金试算与支付
  // ==========================================

  /**
   * 结算他人地块租金
   */
  private handleRentPayment(
    payer: PlayerState,
    tileRuntime: TileRuntimeState,
    tileDef: TileDefinition,
    diceSum: number
  ): void {
    const owner = this.getPlayer(tileRuntime.ownerId!);
    if (!owner || owner.isBankrupt) {
      return;
    }

    // 若地契已处于抵押状态，则不收取任何租金
    if (tileRuntime.isMortgaged) {
      this.emit('RENT_PAID', `地块【${tileDef.name}】已被抵押，免收租金！`, {
        rent: 0,
        isMortgaged: true,
      });
      return;
    }

    // 若地主正在监狱服刑，且配置禁止狱中收租
    if (owner.inJail && !this.config.jailRentCollection) {
      this.emit('RENT_PAID', `地主【${owner.name}】正在服刑中，依法无法收取【${tileDef.name}】的租金！`, {
        rent: 0,
        ownerInJail: true,
      });
      return;
    }

    // 计算实际应付租金
    const rentCalc = this.calculateRent(tileDef.id, diceSum);
    const rent = rentCalc.finalRent;

    this.emit('RENT_PAID', `【${payer.name}】向地主【${owner.name}】支付【${tileDef.name}】租金 ${rent}（${rentCalc.multiplierReason}）。`, {
      tileId: tileDef.id,
      ownerId: owner.id,
      payerId: payer.id,
      rent,
      calcDetails: rentCalc,
    });

    this.chargePlayerMoney(payer, rent, owner.id, 'RENT');
  }

  /**
   * 精确试算指定地块的租金（含同色组翻倍加成与阶梯房屋计算）
   */
  public calculateRent(tileId: number, diceSum: number = 7): RentCalculation {
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];

    if (!tileRuntime.ownerId) {
      return { baseRent: 0, finalRent: 0, isFullColorSet: false, multiplierReason: '无主地无租金' };
    }

    const owner = this.getPlayer(tileRuntime.ownerId);
    if (!owner) {
      return { baseRent: 0, finalRent: 0, isFullColorSet: false, multiplierReason: '拥有者不存在' };
    }

    // 1. 世界城市地产 (PROPERTY)
    if (tileDef.type === 'PROPERTY') {
      const baseRent = tileDef.rentTiers ? tileDef.rentTiers[0] : 0;
      const houses = tileRuntime.houses;

      // 检查是否集齐同色组
      const colorGroup = tileDef.colorGroup!;
      const groupTiles = getColorGroupTiles(colorGroup);
      const isFullColorSet = groupTiles.every((t) => this.tiles[t.id].ownerId === owner.id);
      const hasMortgagedInGroup = groupTiles.some((t) => this.tiles[t.id].isMortgaged);

      if (houses === 0) {
        if (isFullColorSet && !hasMortgagedInGroup) {
          // 拥有全套同色组且无抵押，空地租金翻倍！
          return {
            baseRent,
            finalRent: baseRent * 2,
            isFullColorSet: true,
            multiplierReason: '同色组全套集齐（空地租金翻倍）',
          };
        }
        return {
          baseRent,
          finalRent: baseRent,
          isFullColorSet,
          multiplierReason: isFullColorSet && hasMortgagedInGroup
            ? '同色组有抵押地块（按单格空地基础租金）'
            : '单格空地基础租金',
        };
      } else {
        // 已建造 1~4 栋房屋，或 5 栋（地标大厦）
        const houseRent = tileDef.rentTiers![houses];
        const label = houses === 5 ? '地标大厦' : `${houses}栋房屋`;
        return {
          baseRent,
          finalRent: houseRent,
          isFullColorSet,
          multiplierReason: `${label}阶梯租金`,
        };
      }
    }

    // 2. 跨洲航班/机场 (AIRPORT)
    if (tileDef.type === 'AIRPORT') {
      const airportTiles = [5, 15, 25, 35];
      const count = airportTiles.filter((id) => this.tiles[id].ownerId === owner.id).length;
      const rent = AIRPORT_RENTS[Math.max(0, count - 1)] ?? AIRPORT_RENTS[0];

      return {
        baseRent: AIRPORT_RENTS[0],
        finalRent: rent,
        isFullColorSet: count === 4,
        multiplierReason: `拥有 ${count} 座跨洲机场枢纽`,
      };
    }

    // 3. 公共事业 (UTILITY)
    if (tileDef.type === 'UTILITY') {
      const utilityTiles = [12, 28];
      const count = utilityTiles.filter((id) => this.tiles[id].ownerId === owner.id).length;
      const multiplier = count === 2 ? UTILITY_MULTIPLIERS.both : UTILITY_MULTIPLIERS.single;
      const rent = diceSum * multiplier;

      return {
        baseRent: diceSum * UTILITY_MULTIPLIERS.single,
        finalRent: rent,
        isFullColorSet: count === 2,
        multiplierReason: `拥有 ${count} 处公共设施（${diceSum} 点 × ${multiplier}）`,
      };
    }

    return { baseRent: 0, finalRent: 0, isFullColorSet: false, multiplierReason: '非地产格' };
  }

  // ==========================================
  // 全套同色判定与均匀建造/变卖机制 (Even Building)
  // ==========================================

  /**
   * 检查指定玩家是否集齐某一颜色组所有地契且无抵押
   */
  public isColorGroupFullyOwnedAndUnmortgaged(playerId: string, colorGroup: ColorGroup): boolean {
    const groupTiles = getColorGroupTiles(colorGroup);
    return groupTiles.every(
      (tile) => this.tiles[tile.id].ownerId === playerId && !this.tiles[tile.id].isMortgaged
    );
  }

  /**
   * 校验是否可以在指定城市地产上加盖一栋房屋或升级为地标大厦
   */
  public canBuildHouse(playerId: string, tileId: number): ActionResult {
    const player = this.getPlayer(playerId);
    if (!player || player.isBankrupt) {
      return { success: false, message: '玩家不存在或已破产' };
    }

    if (this.turnPhase !== 'ACTIONS_ALLOWED' && this.turnPhase !== 'TURN_START') {
      return { success: false, message: `当前阶段 [${this.turnPhase}] 不允许进行房产加盖` };
    }

    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];

    if (tileDef.type !== 'PROPERTY' || !tileDef.colorGroup) {
      return { success: false, message: '只有世界城市地产可以建造房屋' };
    }

    if (tileRuntime.ownerId !== playerId) {
      return { success: false, message: `该地产不属于玩家【${player.name}】` };
    }

    if (tileRuntime.isMortgaged) {
      return { success: false, message: '已抵押的地产无法进行建造' };
    }

    const colorGroup = tileDef.colorGroup;
    const groupTiles = getColorGroupTiles(colorGroup);

    // 1. 必须集齐该色组全部地契
    const isFullSet = groupTiles.every((t) => this.tiles[t.id].ownerId === playerId);
    if (!isFullSet) {
      return { success: false, message: '必须集齐该颜色组的所有地产地契后方可盖房' };
    }

    // 2. 该色组内不能有任何地块处于抵押状态
    const hasMortgaged = groupTiles.some((t) => this.tiles[t.id].isMortgaged);
    if (hasMortgaged) {
      return { success: false, message: '该颜色组内存在已抵押的地契，必须先赎回解抵押方可建造' };
    }

    // 3. 房屋上限检查（最多 5 级: 4 栋房屋 + 1 栋地标大厦）
    if (tileRuntime.houses >= 5) {
      return { success: false, message: '该地产已达到最高级别（地标大厦），无法继续加盖' };
    }

    // 4. 严格遵守均匀建造原则（Even Building）
    // 当前地块现有房屋数不能大于同色组任何其他地块的房屋数
    const minHousesInGroup = Math.min(...groupTiles.map((t) => this.tiles[t.id].houses));
    if (tileRuntime.houses > minHousesInGroup) {
      return {
        success: false,
        message: `违反均匀建造原则：需先将同色组内其他房屋较少的地块加盖至 ${tileRuntime.houses} 栋`,
      };
    }

    // 5. 资金检查
    const cost = tileDef.houseCost ?? 0;
    if (player.cash < cost) {
      return { success: false, message: `资金不足，建造需要 ${cost}，当前现金仅有 ${player.cash}` };
    }

    return { success: true, message: '允许建造', data: { cost, nextLevel: tileRuntime.houses + 1 } };
  }

  /**
   * 在指定地产上加盖一栋房屋或升级为地标大厦
   */
  public buildHouse(tileId: number): ActionResult {
    const player = this.getCurrentPlayer();
    const check = this.canBuildHouse(player.id, tileId);
    if (!check.success) {
      return check;
    }

    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    const cost = tileDef.houseCost!;

    player.cash -= cost;
    tileRuntime.houses += 1;

    const isHotel = tileRuntime.houses === 5;
    const levelText = isHotel ? '地标大厦' : `${tileRuntime.houses} 栋房屋`;

    this.emit('HOUSE_BUILT', `🏗️【${player.name}】斥资 ${cost} 在【${tileDef.name}】加盖成功，现已升级为【${levelText}】！`, {
      playerId: player.id,
      tileId,
      cost,
      houses: tileRuntime.houses,
      isHotel,
      remainingCash: player.cash,
    });

    return {
      success: true,
      message: `成功在【${tileDef.name}】加盖为【${levelText}】`,
      data: { houses: tileRuntime.houses, cost, remainingCash: player.cash },
    };
  }

  /**
   * 校验是否可以拆除变卖一栋房屋
   */
  public canSellHouse(playerId: string, tileId: number): ActionResult {
    const player = this.getPlayer(playerId);
    if (!player || player.isBankrupt) {
      return { success: false, message: '玩家不存在或已破产' };
    }

    if (this.turnPhase !== 'ACTIONS_ALLOWED' && this.turnPhase !== 'TURN_START' && this.turnPhase !== 'BANKRUPTCY_CLEARING') {
      return { success: false, message: `当前阶段 [${this.turnPhase}] 不允许变卖房屋` };
    }

    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];

    if (tileDef.type !== 'PROPERTY' || !tileDef.colorGroup) {
      return { success: false, message: '只有世界城市地产可以变卖房屋' };
    }

    if (tileRuntime.ownerId !== playerId) {
      return { success: false, message: `该地产不属于玩家【${player.name}】` };
    }

    if (tileRuntime.houses <= 0) {
      return { success: false, message: '该地产上没有可变卖的房屋或地标大厦' };
    }

    const colorGroup = tileDef.colorGroup;
    const groupTiles = getColorGroupTiles(colorGroup);

    // 严格遵守均匀拆除原则（Even Selling）
    // 必须先从同色组中房屋数最多的地块拆除
    const maxHousesInGroup = Math.max(...groupTiles.map((t) => this.tiles[t.id].houses));
    if (tileRuntime.houses < maxHousesInGroup) {
      return {
        success: false,
        message: `违反均匀拆除原则：需先拆除同色组内房屋较多（${maxHousesInGroup} 栋）的地块`,
      };
    }

    const refund = Math.floor((tileDef.houseCost ?? 0) / 2);
    return { success: true, message: '允许变卖拆除', data: { refund, remainingHouses: tileRuntime.houses - 1 } };
  }

  /**
   * 变卖指定地产上的一栋房屋（折价 50% 回收现金）
   */
  public sellHouse(tileId: number): ActionResult {
    const actingPlayer =
      this.turnPhase === 'BANKRUPTCY_CLEARING' && this.pendingDebt
        ? this.getPlayer(this.pendingDebt.debtorId)!
        : this.getCurrentPlayer();

    const check = this.canSellHouse(actingPlayer.id, tileId);
    if (!check.success) {
      return check;
    }

    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    const refund = Math.floor((tileDef.houseCost ?? 0) / 2);

    tileRuntime.houses -= 1;
    actingPlayer.cash += refund;

    this.emit('HOUSE_SOLD', `🏚️【${actingPlayer.name}】拆除变卖了【${tileDef.name}】的一栋建筑，折现回收资金 ${refund}。现存房屋：${tileRuntime.houses}。`, {
      playerId: actingPlayer.id,
      tileId,
      refund,
      remainingHouses: tileRuntime.houses,
      cash: actingPlayer.cash,
    });

    return {
      success: true,
      message: `成功拆除变卖【${tileDef.name}】房屋，回收 ${refund}`,
      data: { remainingHouses: tileRuntime.houses, refund, currentCash: actingPlayer.cash },
    };
  }

  // ==========================================
  // 地产抵押与解抵押机制 (Mortgage & Unmortgage)
  // ==========================================

  /**
   * 校验是否可以抵押指定地产
   */
  public canMortgageProperty(playerId: string, tileId: number): ActionResult {
    const player = this.getPlayer(playerId);
    if (!player || player.isBankrupt) {
      return { success: false, message: '玩家不存在或已破产' };
    }

    if (this.turnPhase !== 'ACTIONS_ALLOWED' && this.turnPhase !== 'TURN_START' && this.turnPhase !== 'BANKRUPTCY_CLEARING') {
      return { success: false, message: `当前阶段 [${this.turnPhase}] 不允许进行抵押操作` };
    }

    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];

    if (tileRuntime.ownerId !== playerId) {
      return { success: false, message: `该地产不属于玩家【${player.name}】` };
    }

    if (tileRuntime.isMortgaged) {
      return { success: false, message: '该地产已经处于抵押状态，无法重复抵押' };
    }

    // 若为城市地产，该色组内所有地块房屋必须全部为 0 方可抵押
    if (tileDef.type === 'PROPERTY' && tileDef.colorGroup) {
      const groupTiles = getColorGroupTiles(tileDef.colorGroup);
      const hasAnyBuildings = groupTiles.some((t) => this.tiles[t.id].houses > 0);
      if (hasAnyBuildings) {
        return { success: false, message: '该颜色组内存在建有房屋或大厦的地块，必须先变卖所有房屋方可抵押' };
      }
    }

    const mortgageValue = tileDef.mortgageValue ?? Math.floor((tileDef.price ?? 0) / 2);
    return { success: true, message: '允许抵押', data: { mortgageValue } };
  }

  /**
   * 抵押指定地块折现 50%
   */
  public mortgageProperty(tileId: number): ActionResult {
    const actingPlayer =
      this.turnPhase === 'BANKRUPTCY_CLEARING' && this.pendingDebt
        ? this.getPlayer(this.pendingDebt.debtorId)!
        : this.getCurrentPlayer();

    const check = this.canMortgageProperty(actingPlayer.id, tileId);
    if (!check.success) {
      return check;
    }

    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    const mortgageValue = tileDef.mortgageValue ?? Math.floor((tileDef.price ?? 0) / 2);

    tileRuntime.isMortgaged = true;
    actingPlayer.cash += mortgageValue;

    this.emit('PROPERTY_MORTGAGED', `🏦【${actingPlayer.name}】将地产【${tileDef.name}】抵押给银行，获得资金 ${mortgageValue}（抵押期间不可收租）。`, {
      playerId: actingPlayer.id,
      tileId,
      mortgageValue,
      currentCash: actingPlayer.cash,
    });

    return {
      success: true,
      message: `成功抵押【${tileDef.name}】，获得 ${mortgageValue}`,
      data: { tileId, mortgageValue, currentCash: actingPlayer.cash },
    };
  }

  /**
   * 校验是否可以解除抵押（赎回）
   */
  public canUnmortgageProperty(playerId: string, tileId: number): ActionResult {
    const player = this.getPlayer(playerId);
    if (!player || player.isBankrupt) {
      return { success: false, message: '玩家不存在或已破产' };
    }

    if (this.turnPhase !== 'ACTIONS_ALLOWED' && this.turnPhase !== 'TURN_START') {
      return { success: false, message: `当前阶段 [${this.turnPhase}] 不允许进行赎回操作` };
    }

    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];

    if (tileRuntime.ownerId !== playerId) {
      return { success: false, message: `该地产不属于玩家【${player.name}】` };
    }

    if (!tileRuntime.isMortgaged) {
      return { success: false, message: '该地产未处于抵押状态' };
    }

    const principal = tileDef.mortgageValue ?? Math.floor((tileDef.price ?? 0) / 2);
    const cost = Math.round(principal * 1.1); // 本金 + 10% 利息

    if (player.cash < cost) {
      return { success: false, message: `资金不足，赎回需要 ${cost}（含10%利息），当前现金仅有 ${player.cash}` };
    }

    return { success: true, message: '允许赎回解抵押', data: { cost, principal } };
  }

  /**
   * 支付本金及 10% 利息解除抵押
   */
  public unmortgageProperty(tileId: number): ActionResult {
    const player = this.getCurrentPlayer();
    const check = this.canUnmortgageProperty(player.id, tileId);
    if (!check.success) {
      return check;
    }

    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    const principal = tileDef.mortgageValue ?? Math.floor((tileDef.price ?? 0) / 2);
    const cost = Math.round(principal * 1.1);

    player.cash -= cost;
    tileRuntime.isMortgaged = false;

    this.emit('PROPERTY_UNMORTGAGED', `🔓【${player.name}】支付 ${cost}（含 10% 利息）为【${tileDef.name}】解除抵押，恢复正常收租！`, {
      playerId: player.id,
      tileId,
      cost,
      remainingCash: player.cash,
    });

    return {
      success: true,
      message: `成功赎回【${tileDef.name}】`,
      data: { tileId, cost, remainingCash: player.cash },
    };
  }

  // ==========================================
  // 卡牌指令执行系统
  // ==========================================

  private executeCardAction(player: PlayerState, card: CardDefinition, diceSum: number): void {
    switch (card.action) {
      case 'ADVANCE_TO': {
        const targetId = card.targetTileId!;
        let steps = targetId - player.position;
        if (steps < 0) {
          steps += 40;
        }
        this.executePlayerMove(player, steps, diceSum);
        this.cardDeck.returnCard(card);
        break;
      }

      case 'ADVANCE_NEAREST_AIRPORT': {
        const targetId = getNearestAirportTileId(player.position);
        let steps = targetId - player.position;
        if (steps < 0) {
          steps += 40;
        }
        this.executePlayerMove(player, steps, diceSum);
        this.cardDeck.returnCard(card);
        break;
      }

      case 'ADVANCE_NEAREST_UTILITY': {
        const targetId = getNearestUtilityTileId(player.position);
        let steps = targetId - player.position;
        if (steps < 0) {
          steps += 40;
        }
        this.executePlayerMove(player, steps, diceSum);
        this.cardDeck.returnCard(card);
        break;
      }

      case 'COLLECT_MONEY': {
        const amount = card.amount ?? 0;
        player.cash += amount;
        this.turnPhase = 'ACTIONS_ALLOWED';
        this.cardDeck.returnCard(card);
        break;
      }

      case 'PAY_MONEY': {
        const amount = card.amount ?? 0;
        if (this.config.freeParkingPool) {
          this.freeParkingPoolAmount += amount;
        }
        this.chargePlayerMoney(player, amount, 'BANK', 'CARD');
        if (!this.pendingDebt && !this.isGameOver() && !player.isBankrupt) {
          this.turnPhase = 'ACTIONS_ALLOWED';
        }
        this.cardDeck.returnCard(card);
        break;
      }

      case 'COLLECT_FROM_PLAYERS': {
        const amount = card.amount ?? 0;
        const otherPlayers = this.players.filter((p) => p.id !== player.id && !p.isBankrupt);
        for (const other of otherPlayers) {
          this.chargePlayerMoney(other, amount, player.id, 'CARD');
        }
        if (!this.pendingDebt && !this.isGameOver() && !player.isBankrupt) {
          this.turnPhase = 'ACTIONS_ALLOWED';
        }
        this.cardDeck.returnCard(card);
        break;
      }

      case 'PAY_TO_PLAYERS': {
        const amount = card.amount ?? 0;
        const otherPlayers = this.players.filter((p) => p.id !== player.id && !p.isBankrupt);
        const totalPay = amount * otherPlayers.length;
        this.chargePlayerMoney(player, totalPay, 'PLAYERS', 'CARD');
        if (!this.pendingDebt && !this.isGameOver() && !player.isBankrupt) {
          this.turnPhase = 'ACTIONS_ALLOWED';
        }
        this.cardDeck.returnCard(card);
        break;
      }

      case 'GO_TO_JAIL': {
        this.sendPlayerToJail(player);
        this.consecutiveDoubles = 0;
        this.mustRollAgain = false;
        this.turnPhase = 'ACTIONS_ALLOWED';
        this.cardDeck.returnCard(card);
        break;
      }

      case 'GET_OUT_OF_JAIL_FREE': {
        player.getOutOfJailCards += 1;
        this.turnPhase = 'ACTIONS_ALLOWED';
        break;
      }

      case 'PROPERTY_REPAIRS': {
        const houseCost = card.houseAmount ?? 0;
        const hotelCost = card.hotelAmount ?? 0;
        let totalCost = 0;
        for (const tileId of player.properties) {
          const t = this.tiles[tileId];
          if (t.houses >= 1 && t.houses <= 4) {
            totalCost += t.houses * houseCost;
          } else if (t.houses === 5) {
            totalCost += hotelCost;
          }
        }
        this.chargePlayerMoney(player, totalCost, 'BANK', 'CARD');
        if (!this.pendingDebt && !this.isGameOver() && !player.isBankrupt) {
          this.turnPhase = 'ACTIONS_ALLOWED';
        }
        this.cardDeck.returnCard(card);
        break;
      }

      case 'GO_BACK_SPACES': {
        const steps = card.steps ?? 3;
        let targetPos = player.position - steps;
        if (targetPos < 0) {
          targetPos += 40;
        }
        player.position = targetPos;
        this.emit('PLAYER_MOVE', `【${player.name}】后退 ${steps} 格至 [${targetPos}: ${getTile(targetPos).name}]。`, {
          from: player.position + steps,
          to: targetPos,
          steps: -steps,
        });
        this.resolveTileLanding(player, targetPos, diceSum);
        this.cardDeck.returnCard(card);
        break;
      }
    }
  }

  // ==========================================
  // 逮捕入狱与扣款/债务清算机制 (Debt & Bankruptcy FSM)
  // ==========================================

  /**
   * 将玩家强制投入监狱
   */
  public sendPlayerToJail(player: PlayerState): void {
    player.position = 10;
    player.inJail = true;
    player.jailTurns = 0;
    this.emit('SENT_TO_JAIL', `【${player.name}】已被关押进监狱（位置 10）。`, {
      playerId: player.id,
      position: 10,
    });
  }

  /**
   * 计算玩家在紧急情况下的极限资产变现能力（现金 + 所有房产 50% 折现 + 所有未抵押土地抵押款）
   */
  public calculateLiquidationValue(player: PlayerState): number {
    let total = player.cash;

    for (const tileId of player.properties) {
      const tileDef = getTile(tileId);
      const tileRuntime = this.tiles[tileId];

      // 房屋变卖款（50%）
      if (tileRuntime.houses > 0 && tileDef.houseCost) {
        total += tileRuntime.houses * Math.floor(tileDef.houseCost / 2);
      }

      // 地皮抵押款
      if (!tileRuntime.isMortgaged) {
        const mValue = tileDef.mortgageValue ?? Math.floor((tileDef.price ?? 0) / 2);
        total += mValue;
      }
    }

    return total;
  }

  /**
   * 玩家扣除资金与债务清算状态机
   */
  private chargePlayerMoney(
    player: PlayerState,
    amount: number,
    creditor: string,
    source: 'RENT' | 'TAX' | 'BAIL' | 'CARD' = 'RENT'
  ): void {
    if (amount <= 0 || player.isBankrupt) {
      return;
    }

    if (player.cash >= amount) {
      // 现金充足，直接划拨
      player.cash -= amount;
      if (creditor !== 'BANK' && creditor !== 'PLAYERS') {
        const creditorPlayer = this.getPlayer(creditor);
        if (creditorPlayer && !creditorPlayer.isBankrupt) {
          creditorPlayer.cash += amount;
        }
      }
      return;
    }

    // 现金不足！计算最大变现筹资能力
    const liquidationValue = this.calculateLiquidationValue(player);

    if (liquidationValue < amount) {
      // 变卖全部资产仍资不抵债，直接触发破产
      this.emit('DEBT_PENDING', `💥【${player.name}】面临 ${amount} 债务，全部资产清算仅值 ${liquidationValue}，已彻底资不抵债！`, {
        playerId: player.id,
        amount,
        liquidationValue,
        creditor,
        source,
      });
      this.declareBankruptcy(player, creditor);
      return;
    }

    // 玩家有能力通过变卖房屋或抵押地产筹集资金，进入债务清算阶段！
    this.pendingDebt = {
      debtorId: player.id,
      creditorId: creditor,
      amount,
      source,
    };

    this.turnPhase = 'BANKRUPTCY_CLEARING';

    this.emit('DEBT_PENDING', `⚠️【${player.name}】欠付 ${amount}（现有现金 ${player.cash}），进入债务清算阶段！可通过拆卖房屋或抵押地产筹集资金（最大可筹措 ${liquidationValue}）。`, {
      debtorId: player.id,
      creditorId: creditor,
      amount,
      currentCash: player.cash,
      liquidationValue,
      source,
    });
  }

  /**
   * 债务人筹集足够现金后全额偿还债务，脱离债务清算危机
   */
  public resolveDebt(): ActionResult {
    if (this.turnPhase !== 'BANKRUPTCY_CLEARING' || !this.pendingDebt) {
      return { success: false, message: '当前并未处于债务清算阶段' };
    }

    const debtor = this.getPlayer(this.pendingDebt.debtorId);
    if (!debtor) {
      return { success: false, message: '债务人不存在' };
    }

    if (debtor.cash < this.pendingDebt.amount) {
      return {
        success: false,
        message: `现金依然不足以偿还债务（需 ${this.pendingDebt.amount}，现有 ${debtor.cash}），请继续拆房或抵押地产`,
      };
    }

    // 扣除债务人现金
    debtor.cash -= this.pendingDebt.amount;

    // 支付给债权人
    if (this.pendingDebt.creditorId !== 'BANK' && this.pendingDebt.creditorId !== 'PLAYERS') {
      const creditorPlayer = this.getPlayer(this.pendingDebt.creditorId);
      if (creditorPlayer && !creditorPlayer.isBankrupt) {
        creditorPlayer.cash += this.pendingDebt.amount;
      }
    }

    this.emit('DEBT_RESOLVED', `✅【${debtor.name}】成功筹齐资金并全额偿还了 ${this.pendingDebt.amount} 债务！脱离破产清算危机。`, {
      debtorId: debtor.id,
      amount: this.pendingDebt.amount,
      remainingCash: debtor.cash,
    });

    this.pendingDebt = null;
    this.turnPhase = 'ACTIONS_ALLOWED';

    return {
      success: true,
      message: '债务已结清',
      data: { remainingCash: debtor.cash },
    };
  }

  /**
   * 债务人在债务清算中主动宣告破产
   */
  public bankrupt(): ActionResult {
    if (this.turnPhase !== 'BANKRUPTCY_CLEARING' || !this.pendingDebt) {
      return { success: false, message: '只有在债务清算阶段方可宣告破产' };
    }

    const debtor = this.getPlayer(this.pendingDebt.debtorId);
    if (!debtor) {
      return { success: false, message: '债务人不存在' };
    }

    const creditorId = this.pendingDebt.creditorId;
    this.declareBankruptcy(debtor, creditorId);
    this.pendingDebt = null;

    return { success: true, message: `玩家【${debtor.name}】已正式宣告破产淘汰` };
  }

  /**
   * 执行破产资产清算
   */
  private declareBankruptcy(player: PlayerState, creditor: string): void {
    player.isBankrupt = true;
    player.bankruptTo = creditor;

    this.emit('BANKRUPT', `💥 玩家【${player.name}】资不抵债，宣告破产淘汰！`, {
      playerId: player.id,
      creditor,
      releasedPropertiesCount: player.properties.length,
    });

    // 资产移交或清算
    if (creditor !== 'BANK' && creditor !== 'PLAYERS') {
      const creditorPlayer = this.getPlayer(creditor);
      if (creditorPlayer && !creditorPlayer.isBankrupt) {
        // 现金全部转交债权人
        if (player.cash > 0) {
          creditorPlayer.cash += player.cash;
        }

        // 所有地产转交债权人
        for (const tileId of player.properties) {
          const tileRuntime = this.tiles[tileId];
          const tileDef = getTile(tileId);

          // 房屋折现转给债权人并清空
          if (tileRuntime.houses > 0 && tileDef.houseCost) {
            const refund = tileRuntime.houses * Math.floor(tileDef.houseCost / 2);
            creditorPlayer.cash += refund;
            tileRuntime.houses = 0;
          }

          tileRuntime.ownerId = creditorPlayer.id;
          creditorPlayer.properties.push(tileId);
        }
      }
    } else {
      // 归还银行，解除抵押，房屋清空，变回无主地
      for (const tileId of player.properties) {
        this.tiles[tileId].ownerId = null;
        this.tiles[tileId].houses = 0;
        this.tiles[tileId].isMortgaged = false;
      }
    }

    player.cash = 0;
    player.properties = [];

    // 检查游戏是否结束
    if (this.checkGameOverConditions()) {
      return;
    }

    // 若破产的是当前回合玩家，轮换至下一位玩家
    if (this.getCurrentPlayer().id === player.id) {
      this.advanceToNextPlayer();
    } else {
      this.turnPhase = 'ACTIONS_ALLOWED';
    }
  }

  // ==========================================
  // 回合流转与胜负判定 (Turn Management & Win Conditions)
  // ==========================================

  /**
   * 结束当前玩家回合，流转至下一位玩家
   */
  public endTurn(): void {
    const player = this.getCurrentPlayer();

    if (this.turnPhase !== 'ACTIONS_ALLOWED') {
      throw new Error(`Cannot end turn during phase: ${this.turnPhase}`);
    }

    this.emit('TURN_END', `【${player.name}】结束了本次行动。`, {
      playerId: player.id,
      cash: player.cash,
      position: player.position,
    });

    // 若投出双数且未进监狱，继续同位玩家投骰
    if (this.mustRollAgain && !player.inJail && !player.isBankrupt) {
      this.turnPhase = 'TURN_START';
      this.emit('TURN_START', `【${player.name}】此前投出双数，获得再次掷骰行动的机会！`, {
        playerId: player.id,
        isBonusRoll: true,
      });
      return;
    }

    // 重置双数状态
    this.consecutiveDoubles = 0;
    this.mustRollAgain = false;

    // 检查胜负条件
    if (this.checkGameOverConditions()) {
      return;
    }

    // 轮转到下一位未破产的玩家
    this.advanceToNextPlayer();
  }

  /**
   * 轮换至下一个有效玩家
   */
  private advanceToNextPlayer(): void {
    let nextIndex = (this.currentPlayerIndex + 1) % this.players.length;
    let loopCount = 0;

    // 寻找下一个未破产的玩家
    while (this.players[nextIndex].isBankrupt && loopCount < this.players.length) {
      nextIndex = (nextIndex + 1) % this.players.length;
      loopCount++;
    }

    // 若新玩家索引小于等于当前索引，说明完整走完了一轮
    if (nextIndex <= this.currentPlayerIndex) {
      this.currentRound += 1;
    }

    this.currentPlayerIndex = nextIndex;
    this.turnPhase = 'TURN_START';

    const nextPlayer = this.getCurrentPlayer();
    this.emit('TURN_START', `第 ${this.currentRound} 轮，轮到玩家【${nextPlayer.name}】行动。`, {
      round: this.currentRound,
      playerId: nextPlayer.id,
      inJail: nextPlayer.inJail,
    });
  }

  /**
   * 检查胜负条件判定
   */
  private checkGameOverConditions(): boolean {
    const activePlayers = this.getActivePlayers();

    // 1. 经典淘汰制 (LAST_MAN_STANDING)
    if (this.config.victoryCondition === 'LAST_MAN_STANDING') {
      if (activePlayers.length <= 1) {
        this.winner = activePlayers[0] ?? null;
        this.finishGame(`仅剩最后一名未破产玩家【${this.winner?.name}】，赢得最终大富翁胜利！`);
        return true;
      }
    }

    // 2. 资产竞速制 (TARGET_CASH)
    if (this.config.victoryCondition === 'TARGET_CASH') {
      const target = this.config.targetCashGoal ?? 50_000_000;
      const reachedPlayer = activePlayers.find((p) => this.calculateTotalAsset(p) >= target);
      if (reachedPlayer) {
        this.winner = reachedPlayer;
        this.finishGame(`玩家【${reachedPlayer.name}】总资产率先突破 ${target}，赢得游戏胜利！`);
        return true;
      }
    }

    // 3. 限轮回合制 (MAX_TURNS)
    if (this.config.victoryCondition === 'MAX_TURNS') {
      const maxTurns = this.config.maxTurnLimit ?? 50;
      if (this.currentRound > maxTurns) {
        let highestAsset = -Infinity;
        let topPlayer: PlayerState | null = null;
        for (const p of activePlayers) {
          const asset = this.calculateTotalAsset(p);
          if (asset > highestAsset) {
            highestAsset = asset;
            topPlayer = p;
          }
        }
        this.winner = topPlayer;
        this.finishGame(`游戏达到 ${maxTurns} 轮上限，玩家【${topPlayer?.name}】以总资产 ${highestAsset} 登顶大富翁！`);
        return true;
      }
    }

    return false;
  }

  private finishGame(reason: string): void {
    this.turnPhase = 'GAME_OVER';
    this.emit('GAME_OVER', `🏆 游戏结束！${reason}`, {
      winnerId: this.winner?.id,
      winnerName: this.winner?.name,
      totalRounds: this.currentRound,
    });
  }

  // ==========================================
  // 查询与状态接口 (Getters & Status)
  // ==========================================

  public getCurrentPlayer(): PlayerState {
    return this.players[this.currentPlayerIndex];
  }

  public getPlayer(id: string): PlayerState | undefined {
    return this.players.find((p) => p.id === id);
  }

  public getAllPlayers(): readonly PlayerState[] {
    return this.players;
  }

  public getActivePlayers(): PlayerState[] {
    return this.players.filter((p) => !p.isBankrupt);
  }

  public getTileRuntime(id: number): TileRuntimeState {
    return this.tiles[id];
  }

  public getAllTileRuntimes(): readonly TileRuntimeState[] {
    return this.tiles;
  }

  public getTurnPhase(): TurnPhase {
    return this.turnPhase;
  }

  public getCurrentRound(): number {
    return this.currentRound;
  }

  public getFreeParkingPool(): number {
    return this.freeParkingPoolAmount;
  }

  public getLastRoll(): DiceRollResult | null {
    return this.lastRollResult;
  }

  public getWinner(): PlayerState | null {
    return this.winner;
  }

  public isGameOver(): boolean {
    return this.turnPhase === 'GAME_OVER';
  }

  public getAuctionState(): AuctionState | null {
    return this.auctionState;
  }

  public getDebtState(): DebtState | null {
    return this.pendingDebt;
  }

  /**
   * 估算玩家的总资产（现金 + 名下土地买价 + 房屋原价）
   */
  public calculateTotalAsset(player: PlayerState): number {
    let asset = player.cash;
    for (const tileId of player.properties) {
      const tileDef = getTile(tileId);
      const tileRuntime = this.tiles[tileId];
      asset += tileDef.price ?? 0;
      if (tileRuntime.houses > 0 && tileDef.houseCost) {
        asset += tileRuntime.houses * tileDef.houseCost;
      }
    }
    return asset;
  }

  /**
   * 获取用于前端渲染或网络同步的纯数据快照
   */
  public getSnapshot(): GameStateSnapshot {
    return {
      round: this.currentRound,
      currentTurnIndex: this.currentPlayerIndex,
      currentPlayerId: this.getCurrentPlayer().id,
      turnPhase: this.turnPhase,
      freeParkingPool: this.freeParkingPoolAmount,
      lastRoll: this.lastRollResult,
      mustRollAgain: this.mustRollAgain,
      consecutiveDoubles: this.consecutiveDoubles,
      players: JSON.parse(JSON.stringify(this.players)),
      tiles: JSON.parse(JSON.stringify(this.tiles)),
      winner: this.winner ? JSON.parse(JSON.stringify(this.winner)) : null,
      isGameOver: this.isGameOver(),
      auction: this.auctionState ? JSON.parse(JSON.stringify(this.auctionState)) : null,
      pendingDebt: this.pendingDebt ? JSON.parse(JSON.stringify(this.pendingDebt)) : null,
    };
  }
}
