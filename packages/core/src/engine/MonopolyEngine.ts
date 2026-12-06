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
  TradeProposal,
  TradeStatus,
  RoundAssetRecord,
  TeamId,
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
  calculateMortgageValue,
  getMortgagePrincipal,
  calculateUnmortgageCost,
} from '../board/index.js';
import { CardDeckManager, type CardDeckSave } from '../cards/index.js';
import { DiceRoller } from './dice.js';

export interface EngineInitPlayer {
  id: string;
  name: string;
  isAI?: boolean;
  color?: string;
  teamId?: TeamId;
}

export interface GameStateSnapshot {
  round: number;
  startedAt?: number;
  endedAt?: number;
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
  winnerTeamId: TeamId | null;
  isGameOver: boolean;
  auction: AuctionState | null;
  pendingDebt: DebtState | null;
  debtQueue?: DebtState[];
  activeTrade: TradeProposal | null;
  assetHistory: RoundAssetRecord[];
}
/** Private server storage. Never broadcast this object to clients. */
export interface EngineSave {
  version: 1; config: GameConfig; snapshot: GameStateSnapshot; cards: CardDeckSave;
  pendingMove: { playerId: string; steps: number; diceSum: number } | null;
  eventSeq: number; events: GameEvent[];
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
  private startedAt: number | undefined;
  private endedAt: number | undefined;
  private turnPhase: TurnPhase = 'GAME_NOT_STARTED';

  private freeParkingPoolAmount: number = 0;
  private lastRollResult: DiceRollResult | null = null;
  private consecutiveDoubles: number = 0;
  private mustRollAgain: boolean = false;
  private winner: PlayerState | null = null;
  private winnerTeamId: TeamId | null = null;

  // 阶段二新增状态：公开拍卖与债务清算（含债务清算队列）
  private auctionState: AuctionState | null = null;
  private pendingDebt: DebtState | null = null;
  private debtQueue: DebtState[] = [];
  private pendingMoveAfterDebtClear: { playerId: string; steps: number; diceSum: number } | null = null;

  // 阶段四新增状态：自由交易提议与回合资产历史
  private activeTrade: TradeProposal | null = null;
  private assetHistory: RoundAssetRecord[] = [];

  private eventSeq: number = 0;
  private listeners: ((event: GameEvent) => void)[] = [];
  private eventHistory: GameEvent[] = [];

  constructor(
    players: EngineInitPlayer[],
    config: Partial<GameConfig> = {},
    customRng?: () => number
  ) {
    if (players.length < 2 || players.length > 4) {
      throw new Error(`Player count must be between 2 and 4. Given: ${players.length}`);
    }

    if (config.playerCount !== undefined && config.playerCount !== players.length) {
      throw new Error(
        `Config playerCount (${config.playerCount}) does not match players array length (${players.length})`
      );
    }

    this.config = { ...DEFAULT_GAME_CONFIG, ...config, playerCount: players.length };
    if (this.config.gameMode === 'TEAM_2V2') {
      if (players.length !== 4) throw new Error('2v2 模式必须恰好有 4 名玩家');
      const teams = players.map((p, index) => p.teamId ?? (index % 2 === 0 ? 'A' : 'B'));
      if (teams.filter((id) => id === 'A').length !== 2 || teams.filter((id) => id === 'B').length !== 2) {
        throw new Error('2v2 模式必须分为 A、B 两队，每队 2 人');
      }
    }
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
      teamId: this.config.gameMode === 'TEAM_2V2' ? p.teamId ?? (index % 2 === 0 ? 'A' : 'B') : undefined,
      cash: this.config.startingCash,
      position: 0,
      inJail: false,
      jailTurns: 0,
      getOutOfJailCards: 0,
      heldJailCards: [],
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

  private emit(
    type: GameEventType,
    message: string,
    data?: Record<string, unknown>,
    subjectPlayerId?: string
  ): void {
    const explicitPlayerId =
      subjectPlayerId ||
      (typeof data?.debtorId === 'string'
        ? data.debtorId
        : typeof data?.playerId === 'string'
        ? data.playerId
        : this.getCurrentPlayer()?.id);

    const event: GameEvent = {
      seq: ++this.eventSeq,
      type,
      playerId: explicitPlayerId,
      message,
      data,
      timestamp: Date.now(),
    };
    if (type === 'GAME_START') this.startedAt = event.timestamp;
    if (type === 'GAME_OVER') this.endedAt = event.timestamp;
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
    this.recordAssetSnapshot();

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

    this.consecutiveDoubles = roll.consecutiveDoubles;
    this.mustRollAgain = roll.isDoubles;

    // 3. 正常行进
    this.executePlayerMove(player, roll.total, roll.total, true);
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

      this.executePlayerMove(player, roll.total, roll.total, true);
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

        player.inJail = false;
        player.jailTurns = 0;

        // 修复 BUG-07：记录清算完成后补移动的挂起状态
        this.pendingMoveAfterDebtClear = {
          playerId: player.id,
          steps: roll.total,
          diceSum: roll.total,
        };

        this.chargePlayerMoney(player, this.config.bailCost, 'BANK', 'BAIL');

        if (!player.isBankrupt && this.turnPhase !== 'BANKRUPTCY_CLEARING') {
          this.pendingMoveAfterDebtClear = null;
          this.executePlayerMove(player, roll.total, roll.total, true);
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
    if (!player.heldJailCards) {
      player.heldJailCards = [];
    }

    let returnedCard: CardDefinition | undefined;
    if (player.heldJailCards.length > 0) {
      returnedCard = player.heldJailCards.pop()!;
    } else if (player.getOutOfJailCards > 0) {
      // 兼容直接修改数量的降级回退
      returnedCard = {
        id: 'chance_jail_free',
        deck: 'CHANCE',
        title: '出狱许可证',
        description: '归还使用过的出狱许可证。',
        action: 'GET_OUT_OF_JAIL_FREE',
      };
    } else {
      throw new Error(`Player ${player.name} does not hold a Get Out Of Jail Free card.`);
    }

    player.getOutOfJailCards = player.heldJailCards.length;
    player.inJail = false;
    player.jailTurns = 0;

    // 修复 BUG-04：归还原牌堆（CHANCE 或 COMMUNITY_CHEST）原卡
    this.cardDeck.returnJailCard(returnedCard);

    this.emit('OUT_OF_JAIL', `【${player.name}】使用了【出狱许可证】，立即无罪释放！`, {
      reason: 'USED_CARD',
    });

    return true;
  }

  /**
   * 执行玩家棋子在棋盘上的顺时针移动
   */
  private executePlayerMove(player: PlayerState, steps: number, diceSum: number, fromDice = false): void {
    this.turnPhase = 'MOVING';

    const oldPos = player.position;
    const newPos = (oldPos + steps + 40) % 40;
    const passedGo = oldPos + steps >= 40;
    const doubleSalary = newPos === 0 && this.config.doubleSalaryOnGo;
    const salary = passedGo ? this.config.salaryAmount * (doubleSalary ? 2 : 1) : 0;

    player.position = newPos;

    const direction = steps < 0 ? '后退' : '前进';
    this.emit('PLAYER_MOVE', `【${player.name}】${direction}到${getTile(newPos).name}。`, {
      playerId: player.id,
      from: oldPos,
      to: newPos,
      steps,
      passedGo,
      salary,
      fromDice,
    });

    // 经过起点发薪结算
    if (passedGo) {
      if (doubleSalary) {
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
        } else if (tileRuntime.ownerId === player.id || this.areTeammates(player.id, tileRuntime.ownerId)) {
          // 自有地：免费自动建造房屋（需求 8：无需付费，再次落到自己地块自动盖房）
          const owner = this.getPlayer(tileRuntime.ownerId)!;
          const teammateLanding = owner.id !== player.id;
          this.emit('LAND_ON_TILE', teammateLanding
            ? `【${player.name}】到达队友【${owner.name}】的地产【${tileDef.name}】，队友之间免收租金。`
            : `【${player.name}】回到名下产业【${tileDef.name}】。`, {
            tileId,
            ownerId: owner.id,
            teammateLanding,
          });
          if (tileDef.type === 'PROPERTY') {
            this.tryAutoBuildOnLanding(player, tileId);
          }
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

        // 修复 BUG-05：不再提前注入奖池，由 chargePlayerMoney / resolveDebt 成功扣款后注入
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
          this.emit('FREE_PARKING_COLLECTED', `🎉【${player.name}】停留在${tileDef.name}，赢得累积奖池全部奖金 ${bonus}！`, {
            bonus,
          });
        } else {
          this.emit('LAND_ON_TILE', `【${player.name}】在${tileDef.name}休息，暂无事件发生。`);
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

    if (!Number.isSafeInteger(amount) || amount <= 0) {
      return { success: false, message: '竞拍金额必须为正整数' };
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
    const passedBidderId = this.auctionState.currentBidderId;
    this.auctionState.activeBidderIds = this.auctionState.activeBidderIds.filter(
      (id) => id !== passedBidderId
    );

    // 修复 BUG-13：若最高出价者弃权退出，其最高竞价作废，避免弃权后仍被判定得标
    if (this.auctionState.highestBidderId === passedBidderId) {
      this.auctionState.highestBidderId = null;
      this.auctionState.highestBid = 0;
    }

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

    // 修复 BUG-13：得标结算时必须双重校验得标者存在、出价大于0且仍在活跃竞标者列表（未弃权）中
    const winnerId = this.auctionState.highestBidderId;
    const isWinnerActive =
      winnerId !== null && this.auctionState.activeBidderIds.includes(winnerId);

    if (winnerId && this.auctionState.highestBid > 0 && isWinnerActive) {
      const winner = this.getPlayer(winnerId)!;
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
    if (rent === 0) {
      this.emit('RENT_PAID', rentCalc.multiplierReason, { tileId: tileDef.id, ownerId: owner.id, payerId: payer.id, rent });
      return;
    }

    const paid = payer.cash >= rent;
    if (paid) this.chargePlayerMoney(payer, rent, owner.id, 'RENT');
    this.emit('RENT_PAID', `【${payer.name}】向地主【${owner.name}】${paid ? '支付' : '应付'}【${tileDef.name}】租金 ${rent}（${rentCalc.multiplierReason}）。`, {
      tileId: tileDef.id,
      ownerId: owner.id,
      payerId: payer.id,
      rent,
      paid,
      calcDetails: rentCalc,
    });

    if (!paid) this.chargePlayerMoney(payer, rent, owner.id, 'RENT');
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
    if(tileRuntime.isMortgaged)return {baseRent:0,finalRent:0,isFullColorSet:false,multiplierReason:'地产已抵押，暂停收租'};

    const owner = this.getPlayer(tileRuntime.ownerId);
    if (!owner) {
      return { baseRent: 0, finalRent: 0, isFullColorSet: false, multiplierReason: '拥有者不存在' };
    }
    if (getTile(owner.position).type === 'FREE_PARKING') {
      return { baseRent: 0, finalRent: 0, isFullColorSet: false, multiplierReason: '地主停在停车场，本次免租' };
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
          // 拥有全套同色组且无抵押，所有建筑等级的租金翻倍。
          return {
            baseRent,
            finalRent: baseRent * 2,
            isFullColorSet: true,
            multiplierReason: '同色组全套集齐（租金翻倍）',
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
          finalRent: houseRent * (isFullColorSet && !hasMortgagedInGroup ? 2 : 1),
          isFullColorSet,
          multiplierReason: `${label}阶梯租金${isFullColorSet && !hasMortgagedInGroup ? '（同色组全套集齐，租金翻倍）' : ''}`,
        };
      }
    }

    // 2. 铁路交通/火车站 (AIRPORT)
    if (tileDef.type === 'AIRPORT') {
      const airportTiles = [5, 15, 25, 35];
      const count = airportTiles.filter((id) => this.tiles[id].ownerId === owner.id).length;
      const rent = AIRPORT_RENTS[Math.max(0, count - 1)] ?? AIRPORT_RENTS[0];

      return {
        baseRent: AIRPORT_RENTS[0],
        finalRent: rent,
        isFullColorSet: count === 4,
        multiplierReason: `拥有 ${count} 座火车站`,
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
   * 统计全场当前已建造的普通房屋总数（1~4栋）
   */
  public getTotalBuiltHouses(): number {
    return this.tiles.reduce((acc, t) => {
      return acc + (t.houses >= 1 && t.houses <= 4 ? t.houses : 0);
    }, 0);
  }

  /**
   * 统计全场当前已建造的地标大厦总数（第5级）
   */
  public getTotalBuiltLandmarks(): number {
    return this.tiles.reduce((acc, t) => {
      return acc + (t.houses === 5 ? 1 : 0);
    }, 0);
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

    // 主动建造按地契成本付费；免费奖励只在再次落到自家地产时触发。
    const cost = tileDef.houseCost ?? 0;
    if (player.cash < cost) {
      return { success: false, message: '现金不足以支付建造费用' };
    }
    return { success: true, message: '允许建造', data: { cost, nextLevel: tileRuntime.houses + 1 } };
  }

  /**
   * 落到自己城市地产时的免费自动加盖（需求 8：再次落到自己的地块上自动建造房子，不扣款）
   * @returns 是否成功加盖
   */
  private tryAutoBuildOnLanding(player: PlayerState, tileId: number): boolean {
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];

    if (!tileDef.colorGroup || tileRuntime.isMortgaged || tileRuntime.houses >= 5) {
      return false;
    }

    tileRuntime.houses += 1;
    const isHotel = tileRuntime.houses === 5;
    const levelText = isHotel ? '地标大厦' : `${tileRuntime.houses} 栋房屋`;

    const owner = this.getPlayer(tileRuntime.ownerId!)!;
    const teammateLanding = owner.id !== player.id;
    this.emit('HOUSE_BUILT', teammateLanding
      ? `🏠【${player.name}】走到队友【${owner.name}】的地产【${tileDef.name}】，建筑+1（当前：${levelText}）。`
      : `🏠【${player.name}】回到自家地产【${tileDef.name}】，建筑+1（当前：${levelText}）。`, {
      playerId: player.id,
      ownerId: owner.id,
      teammateLanding,
      tileId,
      cost: 0,
      houses: tileRuntime.houses,
      isHotel,
      reason: 'AUTO_ON_LAND',
      remainingCash: player.cash,
    });
    return true;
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

    const cost = tileDef.houseCost ?? 0;
    player.cash -= cost;
    tileRuntime.houses += 1;

    const isHotel = tileRuntime.houses === 5;
    const levelText = isHotel ? '地标大厦' : `${tileRuntime.houses} 栋房屋`;

    this.emit('HOUSE_BUILT', `🏗️【${player.name}】在【${tileDef.name}】支付 ${cost} 加盖成功，现已升级为【${levelText}】！`, {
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

    // 修复 BUG-06：允许在 AWAITING_BUY_DECISION 阶段变卖房屋筹资买地
    if (
      this.turnPhase !== 'ACTIONS_ALLOWED' &&
      this.turnPhase !== 'TURN_START' &&
      this.turnPhase !== 'BANKRUPTCY_CLEARING' &&
      this.turnPhase !== 'AWAITING_BUY_DECISION'
    ) {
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

    if(tileRuntime.isMortgaged)return {success:false,message:'抵押期间建筑冻结，赎回后才能拆卖'};

    if (tileRuntime.houses <= 0) {
      return { success: false, message: '该地产上没有可变卖的房屋或地标大厦' };
    }

    const colorGroup = tileDef.colorGroup;
    const groupTiles = getColorGroupTiles(colorGroup);

    // 严格遵守均匀拆除原则（Even Selling）
    // 自动落地建房允许同色组分属多人；只比较本人持有的同色地产。
    // 必须先从本人同色组中房屋数最多的地块拆除。
    const maxHousesInGroup = Math.max(...groupTiles
      .filter(t => this.tiles[t.id].ownerId === playerId)
      .map(t => this.tiles[t.id].houses));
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

    // 修复 BUG-06：允许在 AWAITING_BUY_DECISION 阶段抵押地产筹资买地
    if (
      this.turnPhase !== 'ACTIONS_ALLOWED' &&
      this.turnPhase !== 'TURN_START' &&
      this.turnPhase !== 'BANKRUPTCY_CLEARING' &&
      this.turnPhase !== 'AWAITING_BUY_DECISION'
    ) {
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

    const mortgageValue = calculateMortgageValue(tileDef, tileRuntime.houses);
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
    const mortgageValue = calculateMortgageValue(tileDef,tileRuntime.houses);

    tileRuntime.isMortgaged = true;
    tileRuntime.mortgagePrincipal = mortgageValue;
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

    const principal = getMortgagePrincipal(tileDef,tileRuntime);
    const cost = calculateUnmortgageCost(tileDef,tileRuntime);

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
    const cost = calculateUnmortgageCost(tileDef,tileRuntime);

    player.cash -= cost;
    tileRuntime.isMortgaged = false;
    delete tileRuntime.mortgagePrincipal;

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
      case 'ADVANCE_TO':
      case 'GO_BACK_TO': {
        const difference = card.targetTileId! - player.position;
        const steps = card.action === 'ADVANCE_TO' ? (difference + 40) % 40 : -((40 - difference) % 40);
        this.cardDeck.returnCard(card);
        this.executePlayerMove(player, steps, diceSum);
        break;
      }
      case 'ADVANCE_SPACES':
      case 'GO_BACK_SPACES': {
        const steps = card.steps ?? 3;
        this.cardDeck.returnCard(card);
        this.executePlayerMove(player, card.action === 'ADVANCE_SPACES' ? steps : -steps, diceSum);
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
        // 修复 BUG-09：若目标公用设施已被他人拥有，按官方规则重新掷骰计租
        const targetRuntime = this.tiles[targetId];
        let utilityDiceSum = diceSum;
        if (targetRuntime.ownerId && targetRuntime.ownerId !== player.id) {
          const reRoll = this.diceRoller.roll();
          utilityDiceSum = reRoll.total;
        }
        this.executePlayerMove(player, steps, utilityDiceSum);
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
        // 修复 BUG-05：不再提前向奖池注资，由 chargePlayerMoney 扣款成功后注入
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
        // 修复 BUG-04：持有实体卡牌以便精确溯源与归还
        if (!player.heldJailCards) {
          player.heldJailCards = [];
        }
        player.heldJailCards.push(card);
        player.getOutOfJailCards = player.heldJailCards.length;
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
   * 极限变现能力：现金 + 未抵押地产的整体抵押价（已含建筑，避免重复计价）。
   */
  public calculateLiquidationValue(player: PlayerState): number {
    let total = player.cash;

    for (const tileId of player.properties) {
      const tileDef = getTile(tileId);
      const tileRuntime = this.tiles[tileId];

      // The whole-property quote already includes its buildings. Frozen collateral
      // cannot be sold again or counted twice towards emergency liquidity.
      if (!tileRuntime.isMortgaged) {
        total += calculateMortgageValue(tileDef,tileRuntime.houses);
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
      if (creditor === 'PLAYERS') {
        // 修复 BUG-01：向全体非破产的其他玩家均分转账
        const otherPlayers = this.players.filter((p) => p.id !== player.id && !p.isBankrupt);
        if (otherPlayers.length > 0) {
          const perPlayer = Math.floor(amount / otherPlayers.length);
          for (const other of otherPlayers) {
            other.cash += perPlayer;
          }
        }
      } else if (creditor !== 'BANK') {
        const creditorPlayer = this.getPlayer(creditor);
        if (creditorPlayer && !creditorPlayer.isBankrupt) {
          creditorPlayer.cash += amount;
        }
      }

      // 修复 BUG-05：仅在实际扣款成功后，将税金/罚款注入免费停车奖池
      if (
        this.config.freeParkingPool &&
        (source === 'TAX' || (source === 'CARD' && creditor === 'BANK'))
      ) {
        this.freeParkingPoolAmount += amount;
      }
      return;
    }

    // 现金不足！计算最大变现筹资能力
    const liquidationValue = this.calculateLiquidationValue(player);

    if (liquidationValue < amount) {
      // 变卖全部资产仍资不抵债，直接触发破产
      this.emit(
        'DEBT_PENDING',
        `💥【${player.name}】面临 ${amount} 债务，全部资产清算仅值 ${liquidationValue}，已彻底资不抵债！`,
        {
          debtorId: player.id,
          amount,
          liquidationValue,
          creditor,
          source,
        },
        player.id
      );
      this.declareBankruptcy(player, creditor, amount, source);
      return;
    }

    // 玩家有能力通过变卖房屋或抵押地产筹集资金，进入债务清算阶段！
    const debtState: DebtState = {
      debtorId: player.id,
      creditorId: creditor,
      amount,
      source,
    };

    // 修复 BUG-02：支持债务队列，避免多玩家欠款时 pendingDebt 被覆盖丢失
    if (this.pendingDebt) {
      this.debtQueue.push(debtState);
      this.emit(
        'DEBT_PENDING',
        `⚠️【${player.name}】欠付 ${amount}（现有现金 ${player.cash}），已加入债务清算等待队列。`,
        {
          debtorId: player.id,
          creditorId: creditor,
          amount,
          currentCash: player.cash,
          liquidationValue,
          source,
          queueLength: this.debtQueue.length,
        },
        player.id
      );
    } else {
      this.pendingDebt = debtState;
      this.turnPhase = 'BANKRUPTCY_CLEARING';

      this.emit(
        'DEBT_PENDING',
        `⚠️【${player.name}】欠付 ${amount}（现有现金 ${player.cash}），进入债务清算阶段！可通过拆卖房屋或抵押地产筹集资金（最大可筹措 ${liquidationValue}）。`,
        {
          debtorId: player.id,
          creditorId: creditor,
          amount,
          currentCash: player.cash,
          liquidationValue,
          source,
        },
        player.id
      );
    }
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

    let rentRecipientId: string | undefined;
    // 支付给债权人（修复 BUG-01）
    if (this.pendingDebt.creditorId === 'PLAYERS') {
      const otherPlayers = this.players.filter((p) => p.id !== debtor.id && !p.isBankrupt);
      if (otherPlayers.length > 0) {
        const perPlayer = Math.floor(this.pendingDebt.amount / otherPlayers.length);
        for (const other of otherPlayers) {
          other.cash += perPlayer;
        }
      }
    } else if (this.pendingDebt.creditorId !== 'BANK') {
      const creditorPlayer = this.getPlayer(this.pendingDebt.creditorId);
      if (creditorPlayer && !creditorPlayer.isBankrupt) {
        creditorPlayer.cash += this.pendingDebt.amount;
        if (this.pendingDebt.source === 'RENT') rentRecipientId = creditorPlayer.id;
      }
    }

    // 修复 BUG-05：还款成功后若属于税金/银行罚金，注入免费停车奖池
    if (
      this.config.freeParkingPool &&
      (this.pendingDebt.source === 'TAX' ||
        (this.pendingDebt.source === 'CARD' && this.pendingDebt.creditorId === 'BANK'))
    ) {
      this.freeParkingPoolAmount += this.pendingDebt.amount;
    }

    this.emit(
      'DEBT_RESOLVED',
      `✅【${debtor.name}】成功筹齐资金并全额偿还了 ${this.pendingDebt.amount} 债务！脱离破产清算危机。`,
      {
        debtorId: debtor.id,
        amount: this.pendingDebt.amount,
        remainingCash: debtor.cash,
        rentRecipientId,
        tileId: rentRecipientId ? debtor.position : undefined,
      },
      debtor.id
    );

    // 修复 BUG-02：推进债务队列
    if (this.debtQueue.length > 0) {
      this.pendingDebt = this.debtQueue.shift()!;
      this.turnPhase = 'BANKRUPTCY_CLEARING';
      const nextDebtor = this.getPlayer(this.pendingDebt.debtorId);
      this.emit(
        'DEBT_PENDING',
        `⚠️ 轮到下一位债务人【${nextDebtor?.name}】进行债务清算（欠付 ${this.pendingDebt.amount}）。`,
        {
          debtorId: this.pendingDebt.debtorId,
          creditorId: this.pendingDebt.creditorId,
          amount: this.pendingDebt.amount,
          currentCash: nextDebtor?.cash ?? 0,
          source: this.pendingDebt.source,
        },
        this.pendingDebt.debtorId
      );
    } else {
      this.pendingDebt = null;
      // 修复 BUG-07 / BUG-14：当全部债务结清后，统一补执行挂起的保释后移动（避免在多债务队列时丢失）
      if (this.pendingMoveAfterDebtClear) {
        const moveInfo = this.pendingMoveAfterDebtClear;
        this.pendingMoveAfterDebtClear = null;
        const movePlayer = this.getPlayer(moveInfo.playerId);
        if (movePlayer && !movePlayer.isBankrupt) {
          this.executePlayerMove(movePlayer, moveInfo.steps, moveInfo.diceSum);
        } else {
          this.turnPhase = 'ACTIONS_ALLOWED';
        }
      } else {
        this.turnPhase = 'ACTIONS_ALLOWED';
      }
    }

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
    return this.clearBankruptcy();
  }

  /** 本人回合或本人负债清算时，可主动投降退出对局。 */
  public surrender(playerId: string = this.getCurrentPlayer().id): ActionResult {
    const player = this.getPlayer(playerId);
    if (!player || player.isBankrupt || this.isGameOver()) {
      return { success: false, message: '玩家不存在、已淘汰或对局已结束' };
    }
    if (this.activeTrade || this.auctionState) {
      return { success: false, message: '请先完成当前交易或拍卖，再投降' };
    }
    if (this.turnPhase === 'BANKRUPTCY_CLEARING') {
      if (this.pendingDebt?.debtorId !== playerId) return { success: false, message: '当前不由该玩家操作' };
      return this.clearBankruptcy(true);
    }
    if (this.getCurrentPlayer().id !== playerId || !['TURN_START', 'ACTIONS_ALLOWED', 'AWAITING_BUY_DECISION'].includes(this.turnPhase)) {
      return { success: false, message: '请在本人回合投降' };
    }
    this.declareBankruptcy(player, 'BANK', undefined, undefined, true);
    return { success: true, message: '已投降，全部地产归公' };
  }

  private clearBankruptcy(surrendered = false): ActionResult {
    if (this.turnPhase !== 'BANKRUPTCY_CLEARING' || !this.pendingDebt) {
      return { success: false, message: '只有在债务清算阶段方可宣告破产' };
    }

    const debtor = this.getPlayer(this.pendingDebt.debtorId);
    if (!debtor) {
      return { success: false, message: '债务人不存在' };
    }

    const currentDebt = this.pendingDebt;
    this.pendingDebt = null;
    this.declareBankruptcy(debtor, currentDebt.creditorId, currentDebt.amount, currentDebt.source, surrendered);

    // 推进债务队列
    if (this.debtQueue.length > 0 && !this.isGameOver()) {
      this.pendingDebt = this.debtQueue.shift()!;
      this.turnPhase = 'BANKRUPTCY_CLEARING';
      const nextDebtor = this.getPlayer(this.pendingDebt.debtorId);
      this.emit(
        'DEBT_PENDING',
        `⚠️ 轮到下一位债务人【${nextDebtor?.name}】进行债务清算（欠付 ${this.pendingDebt.amount}）。`,
        {
          debtorId: this.pendingDebt.debtorId,
          creditorId: this.pendingDebt.creditorId,
          amount: this.pendingDebt.amount,
          currentCash: nextDebtor?.cash ?? 0,
          source: this.pendingDebt.source,
        },
        this.pendingDebt.debtorId
      );
    }

    return { success: true, message: `玩家【${debtor.name}】已正式宣告破产淘汰` };
  }

  /**
   * 执行破产资产清算
   */
  private declareBankruptcy(
    player: PlayerState,
    creditor: string,
    debtAmount?: number,
    debtSource?: string,
    surrendered = false
  ): void {
    const releasedPropertiesCount = player.properties.length;

    // 清除该玩家的挂起移动（若有）
    if (this.pendingMoveAfterDebtClear?.playerId === player.id) {
      this.pendingMoveAfterDebtClear = null;
    }

    // 当前债务优先，再按原队列顺序清偿该玩家的其他债务。
    const debts: { creditorId: string; amount: number; source?: string }[] = [];
    if (debtAmount !== undefined && debtAmount > 0) debts.push({ creditorId: creditor, amount: debtAmount, source: debtSource });
    debts.push(...this.debtQueue.filter(d => d.debtorId === player.id));
    this.debtQueue = this.debtQueue.filter((d) => d.debtorId !== player.id);

    // 有实际债务时先整体抵押所有未抵押地产；建筑已经包含在抵押价中，不能另行拆卖计价。
    let mortgageValue = 0;
    if (debts.length) for (const tileId of player.properties) {
      const tile = this.tiles[tileId];
      if (tile.isMortgaged) continue;
      const value = calculateMortgageValue(getTile(tileId), tile.houses);
      tile.isMortgaged = true;
      tile.mortgagePrincipal = value;
      player.cash += value;
      mortgageValue += value;
      this.emit('PROPERTY_MORTGAGED', `🏦【${player.name}】清算抵押【${getTile(tileId).name}】，获得 ${value} 用于偿债。`, {
        playerId: player.id, tileId, mortgageValue: value, currentCash: player.cash, bankruptcyLiquidation: true,
      }, player.id);
    }
    const liquidationValue = player.cash;
    const payments = debts.map(debt => {
      const amount = Math.min(player.cash, debt.amount);
      player.cash -= amount;
      if (debt.creditorId === 'PLAYERS') {
        const others = this.players.filter(p => p.id !== player.id && !p.isBankrupt);
        if (others.length) {
          const share = Math.floor(amount / others.length), remainder = amount % others.length;
          others.forEach((other, index) => { other.cash += share + (index < remainder ? 1 : 0); });
        }
      } else if (debt.creditorId !== 'BANK') {
        const recipient = this.getPlayer(debt.creditorId);
        if (recipient && !recipient.isBankrupt && recipient.id !== player.id) recipient.cash += amount;
      } else if (this.config.freeParkingPool && (debt.source === 'TAX' || debt.source === 'CARD')) {
        this.freeParkingPoolAmount += amount;
      }
      return { creditorId: debt.creditorId, amount, unpaidAmount: debt.amount - amount };
    });
    const repaidAmount = payments.reduce((sum, payment) => sum + payment.amount, 0);
    player.isBankrupt = true;
    player.bankruptTo = creditor;

    // 出狱卡沿用原债权规则；地产本身始终归公。
    const creditorPlayer = creditor !== 'BANK' && creditor !== 'PLAYERS' ? this.getPlayer(creditor) : undefined;
    const validCreditor = creditorPlayer && !creditorPlayer.isBankrupt ? creditorPlayer : undefined;
    if (validCreditor) {
      validCreditor.heldJailCards = (validCreditor.heldJailCards ?? []).concat(player.heldJailCards ?? []);
      validCreditor.getOutOfJailCards = validCreditor.heldJailCards.length;
    } else {
      for (const card of player.heldJailCards ?? []) this.cardDeck.returnJailCard(card);
    }

    // 不论债权人是谁，地产都恢复为无主空地，清除建筑与抵押。
    for (const tileId of player.properties) {
      const tile = this.tiles[tileId];
      tile.ownerId = null;
      tile.houses = 0;
      tile.isMortgaged = false;
      delete tile.mortgagePrincipal;
    }
    player.cash = 0;
    player.properties = [];
    player.heldJailCards = [];
    player.getOutOfJailCards = 0;

    // 若存在涉及破产玩家的待处理交易提议，撤销该提议
    if (this.activeTrade && (this.activeTrade.senderId === player.id || this.activeTrade.receiverId === player.id)) {
      this.activeTrade = null;
    }

    const settlementMessage = debts.length ? `清算偿还 ${repaidAmount}，` : '';
    this.emit('BANKRUPT', surrendered
      ? `🏳️ 玩家【${player.name}】投降，${settlementMessage}全部地产归公！`
      : `💥 玩家【${player.name}】宣告破产淘汰，${settlementMessage}全部地产归公！`, {
      playerId: player.id, creditor, surrendered, releasedPropertiesCount,
      mortgageValue, liquidationValue, amount: repaidAmount, payments,
    }, player.id);

    // 检查游戏是否结束
    if (this.checkGameOverConditions()) {
      return;
    }

    // 若破产的是当前回合玩家，轮换至下一位玩家
    if (this.getCurrentPlayer().id === player.id) {
      this.advanceToNextPlayer();
    } else {
      if (!this.pendingDebt && this.debtQueue.length === 0) {
        this.turnPhase = 'ACTIONS_ALLOWED';
      }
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

    // 若存在未结的交易提议，回合结束时自动撤销
    if (this.activeTrade) {
      this.emit('TRADE_CANCELLED', `回合结束，待处理的交易提议自动撤销。`, { tradeId: this.activeTrade.id });
      this.activeTrade = null;
    }

    this.emit('TURN_END', `【${player.name}】结束了本次行动。`, {
      playerId: player.id,
      isBonusRoll: this.mustRollAgain && !player.inJail && !player.isBankrupt,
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
      this.recordAssetSnapshot();
      if (this.checkGameOverConditions()) {
        return;
      }
    }

    this.currentPlayerIndex = nextIndex;
    this.turnPhase = 'TURN_START';

    // 修复 BUG-12：换人时必须重置双数连掷计数与再掷标记，避免跨玩家状态污染
    this.consecutiveDoubles = 0;
    this.mustRollAgain = false;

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

    if (this.config.gameMode === 'TEAM_2V2') {
      const activeTeams = [...new Set(activePlayers.map((p) => p.teamId!))];
      let winningTeam: TeamId | undefined;
      let reason = '';
      if (activeTeams.length <= 1) {
        winningTeam = activeTeams[0];
        reason = '对方队伍已全部破产';
      } else if (this.config.victoryCondition === 'TARGET_CASH') {
        winningTeam = activeTeams.find((team) => this.calculateTeamAsset(team) >= (this.config.targetCashGoal ?? 50_000_000));
        reason = '队伍总资产率先达到目标';
      } else if (this.config.victoryCondition === 'MAX_TURNS' && this.currentRound > (this.config.maxTurnLimit ?? 50)) {
        winningTeam = [...activeTeams].sort((a, b) => this.calculateTeamAsset(b) - this.calculateTeamAsset(a))[0];
        reason = '达到轮数上限，队伍总资产最高';
      }
      if (winningTeam) {
        this.winnerTeamId = winningTeam;
        this.winner = activePlayers.filter((p) => p.teamId === winningTeam)
          .sort((a, b) => this.calculateTotalAsset(b) - this.calculateTotalAsset(a))[0] ?? null;
        this.finishGame(`${winningTeam} 队获胜：${reason}！`);
        return true;
      }
      return false;
    }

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
      if (activePlayers.length <= 1) {
        this.winner = activePlayers[0] ?? null;
        this.finishGame(`其余玩家均已破产，幸存玩家【${this.winner?.name}】赢得最终胜利！`);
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
      if (activePlayers.length <= 1) {
        this.winner = activePlayers[0] ?? null;
        this.finishGame(`其余玩家均已破产，幸存玩家【${this.winner?.name}】赢得最终胜利！`);
        return true;
      }
    }

    return false;
  }

  private finishGame(reason: string): void {
    this.turnPhase = 'GAME_OVER';
    this.recordAssetSnapshot();
    this.emit('GAME_OVER', `🏆 游戏结束！${reason}`, {
      winnerId: this.winner?.id,
      winnerName: this.winner?.name,
      winnerTeamId: this.winnerTeamId,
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

  public areTeammates(firstId: string, secondId: string): boolean {
    if (this.config.gameMode !== 'TEAM_2V2' || firstId === secondId) return false;
    const first = this.getPlayer(firstId);
    const second = this.getPlayer(secondId);
    return !!first?.teamId && first.teamId === second?.teamId && !first.isBankrupt && !second.isBankrupt;
  }

  public calculateTeamAsset(teamId: TeamId): number {
    return this.players.filter((p) => p.teamId === teamId && !p.isBankrupt)
      .reduce((sum, player) => sum + this.calculateTotalAsset(player), 0);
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

  public getDebtQueue(): readonly DebtState[] {
    return this.debtQueue;
  }

  public getActiveTrade(): TradeProposal | null {
    return this.activeTrade ? JSON.parse(JSON.stringify(this.activeTrade)) : null;
  }

  public getAssetHistory(): RoundAssetRecord[] {
    return JSON.parse(JSON.stringify(this.assetHistory));
  }

  /**
   * 记录回合资产快照（用于阶段四终局结算资产折线图）
   */
  private recordAssetSnapshot(): void {
    const assets: Record<string, number> = {};
    for (const p of this.players) {
      assets[p.id] = p.isBankrupt ? 0 : this.calculateTotalAsset(p);
    }
    const lastRecord = this.assetHistory[this.assetHistory.length - 1];
    if (lastRecord && lastRecord.round === this.currentRound) {
      lastRecord.assets = assets;
    } else {
      this.assetHistory.push({
        round: this.currentRound,
        assets,
      });
    }
  }

  // ==========================================
  // 玩家间自由交易系统 (Trading System)
  // ==========================================

  /**
   * 检查两名玩家是否满足发起交易的基本资格
   */
  public canTrade(senderId: string, receiverId: string): ActionResult {
    if (!this.config.allowTrading) {
      return { success: false, message: '当前游戏规则未开启自由交易' };
    }
    if (this.isGameOver()) {
      return { success: false, message: '游戏已结束' };
    }
    if (senderId === receiverId) {
      return { success: false, message: '不能与自己进行交易' };
    }
    const sender = this.getPlayer(senderId);
    const receiver = this.getPlayer(receiverId);
    if (!sender || sender.isBankrupt) {
      return { success: false, message: '发起方玩家不存在或已破产' };
    }
    if (!receiver || receiver.isBankrupt) {
      return { success: false, message: '目标方玩家不存在或已破产' };
    }
    if (this.pendingDebt || this.debtQueue.length > 0) {
      return { success: false, message: '当前存在待清偿的债务，无法进行交易' };
    }
    if (this.turnPhase !== 'ACTIONS_ALLOWED') {
      return {
        success: false,
        message: `当前阶段 (${this.turnPhase}) 不允许发起交易，须在自身回合自由管理阶段 (ACTIONS_ALLOWED) 进行`,
      };
    }
    const currentP = this.getCurrentPlayer();
    if (currentP.id !== senderId) {
      return { success: false, message: '只有当前行动回合的玩家可发起交易' };
    }
    if (this.activeTrade && this.activeTrade.status === 'PENDING') {
      return { success: false, message: '当前已有正在进行的交易提议，请先处理完现有提议' };
    }
    return { success: true, message: '允许发起交易' };
  }

  /**
   * 检查特定地契是否符合交易资格
   * 规则：若属于城市地产颜色组，必须该颜色组内所有地块均无任何房屋或地标方可交易
   */
  public canOfferPropertyForTrade(playerId: string, tileId: number): ActionResult {
    const player = this.getPlayer(playerId);
    if (!player) {
      return { success: false, message: '玩家不存在' };
    }
    if (!player.properties.includes(tileId)) {
      return { success: false, message: `玩家【${player.name}】未拥有该地产 (ID: ${tileId})` };
    }

    const tileDef = getTile(tileId);
    if (tileDef.colorGroup) {
      const groupTiles = getColorGroupTiles(tileDef.colorGroup);
      for (const t of groupTiles) {
        const runtime = this.tiles[t.id];
        if (runtime && runtime.houses > 0) {
          return {
            success: false,
            message: `同色组【${tileDef.colorGroup}】内已有建筑（${t.name} 有 ${runtime.houses} 栋），根据规则必须全部拆除变卖房屋后方可交易地契`,
          };
        }
      }
    }

    return { success: true, message: '该地产可交易' };
  }

  /**
   * 校验交易提议的完整合法性
   */
  public validateTradeProposal(proposal: {
    senderId: string;
    receiverId: string;
    offeredPropertyIds: number[];
    offeredCash: number;
    requestedPropertyIds: number[];
    requestedCash: number;
  }): ActionResult {
    const canTradeCheck = this.canTrade(proposal.senderId, proposal.receiverId);
    if (!canTradeCheck.success) {
      return canTradeCheck;
    }

    const sender = this.getPlayer(proposal.senderId)!;
    const receiver = this.getPlayer(proposal.receiverId)!;

    if (
      !Number.isInteger(proposal.offeredCash) ||
      proposal.offeredCash < 0 ||
      !Number.isInteger(proposal.requestedCash) ||
      proposal.requestedCash < 0
    ) {
      return { success: false, message: '交易现金必须为非负整数' };
    }

    if (sender.cash < proposal.offeredCash) {
      return {
        success: false,
        message: `发起方【${sender.name}】现金不足（持有 $${sender.cash}，提议出资 $${proposal.offeredCash}）`,
      };
    }

    if (receiver.cash < proposal.requestedCash) {
      return {
        success: false,
        message: `目标方【${receiver.name}】现金不足（持有 $${receiver.cash}，提议索要 $${proposal.requestedCash}）`,
      };
    }

    const offeredSet = new Set(proposal.offeredPropertyIds);
    if (offeredSet.size !== proposal.offeredPropertyIds.length) {
      return { success: false, message: '出让地契列表中存在重复地产' };
    }
    const requestedSet = new Set(proposal.requestedPropertyIds);
    if (requestedSet.size !== proposal.requestedPropertyIds.length) {
      return { success: false, message: '索要地契列表中存在重复地产' };
    }

    for (const tileId of proposal.offeredPropertyIds) {
      const check = this.canOfferPropertyForTrade(sender.id, tileId);
      if (!check.success) {
        return check;
      }
    }

    for (const tileId of proposal.requestedPropertyIds) {
      const check = this.canOfferPropertyForTrade(receiver.id, tileId);
      if (!check.success) {
        return check;
      }
    }

    if (
      proposal.offeredPropertyIds.length === 0 &&
      proposal.offeredCash === 0 &&
      proposal.requestedPropertyIds.length === 0 &&
      proposal.requestedCash === 0
    ) {
      return { success: false, message: '交易提议内容不能全为空' };
    }

    return { success: true, message: '交易提议合法' };
  }

  /**
   * 发起交易提议
   */
  public proposeTrade(data: {
    receiverId: string;
    offeredPropertyIds: number[];
    offeredCash: number;
    requestedPropertyIds: number[];
    requestedCash: number;
  }): ActionResult {
    const sender = this.getCurrentPlayer();
    const validation = this.validateTradeProposal({
      senderId: sender.id,
      receiverId: data.receiverId,
      offeredPropertyIds: data.offeredPropertyIds,
      offeredCash: data.offeredCash,
      requestedPropertyIds: data.requestedPropertyIds,
      requestedCash: data.requestedCash,
    });

    if (!validation.success) {
      return validation;
    }

    const receiver = this.getPlayer(data.receiverId)!;
    const proposal: TradeProposal = {
      id: `trade_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      senderId: sender.id,
      receiverId: receiver.id,
      offeredPropertyIds: [...data.offeredPropertyIds],
      offeredCash: data.offeredCash,
      requestedPropertyIds: [...data.requestedPropertyIds],
      requestedCash: data.requestedCash,
      status: 'PENDING',
      createdAt: Date.now(),
      proposedInRound: this.currentRound,
    };

    this.activeTrade = proposal;

    this.emit('TRADE_PROPOSED', `【${sender.name}】向【${receiver.name}】发起了交易提议。`, {
      tradeId: proposal.id,
      senderId: sender.id,
      receiverId: receiver.id,
      offeredPropertyIds: proposal.offeredPropertyIds,
      offeredCash: proposal.offeredCash,
      requestedPropertyIds: proposal.requestedPropertyIds,
      requestedCash: proposal.requestedCash,
    });

    return { success: true, message: '交易提议已发出', data: { proposal } };
  }

  /**
   * 接受当前交易提议并执行资产交割
   * @param actorId 显式调用者玩家 ID（必须为提议的目标接收方，防止越权或第三方交割）
   */
  public acceptTrade(actorId?: string): ActionResult {
    if (!this.activeTrade || this.activeTrade.status !== 'PENDING') {
      return { success: false, message: '当前无待处理的有效交易提议' };
    }

    const trade = this.activeTrade;

    // T-1 身份校验：必须为交易接收方 (receiver)
    if (!actorId || actorId !== trade.receiverId) {
      return {
        success: false,
        message: `越权拦截：只有交易目标方【${this.getPlayer(trade.receiverId)?.name || trade.receiverId}】有权接受该提议`,
      };
    }

    const sender = this.getPlayer(trade.senderId);
    const receiver = this.getPlayer(trade.receiverId);

    if (!sender || sender.isBankrupt || !receiver || receiver.isBankrupt) {
      this.activeTrade = null;
      return { success: false, message: '交易双方中有人不存在或已破产，交易失效' };
    }

    // 重新复核当前最新资金与地产持有状态
    if (sender.cash < trade.offeredCash) {
      return { success: false, message: `发起方【${sender.name}】现金不足，无法交割` };
    }
    if (receiver.cash < trade.requestedCash) {
      return { success: false, message: `目标方【${receiver.name}】现金不足，无法交割` };
    }
    for (const tileId of trade.offeredPropertyIds) {
      const check = this.canOfferPropertyForTrade(sender.id, tileId);
      if (!check.success) return check;
    }
    for (const tileId of trade.requestedPropertyIds) {
      const check = this.canOfferPropertyForTrade(receiver.id, tileId);
      if (!check.success) return check;
    }

    // 1. 资金划转
    sender.cash -= trade.offeredCash;
    receiver.cash += trade.offeredCash;
    receiver.cash -= trade.requestedCash;
    sender.cash += trade.requestedCash;

    // 2. 发起方出让地产过户给目标方
    for (const tileId of trade.offeredPropertyIds) {
      sender.properties = sender.properties.filter((id) => id !== tileId);
      receiver.properties.push(tileId);
      this.tiles[tileId].ownerId = receiver.id;
    }

    // 3. 目标方出让地产过户给发起方
    for (const tileId of trade.requestedPropertyIds) {
      receiver.properties = receiver.properties.filter((id) => id !== tileId);
      sender.properties.push(tileId);
      this.tiles[tileId].ownerId = sender.id;
    }

    trade.status = 'ACCEPTED';
    this.recordAssetSnapshot();

    this.emit('TRADE_ACCEPTED', `【${receiver.name}】接受了【${sender.name}】的交易提议，交易达成！`, {
      tradeId: trade.id,
      senderId: sender.id,
      receiverId: receiver.id,
      offeredPropertyIds: trade.offeredPropertyIds,
      offeredCash: trade.offeredCash,
      requestedPropertyIds: trade.requestedPropertyIds,
      requestedCash: trade.requestedCash,
    });

    this.activeTrade = null;

    // 胜负判定（如 TARGET_CASH 条件触发）
    this.checkGameOverConditions();

    return { success: true, message: '交易已成功达成并完成资产交割！' };
  }

  /**
   * 拒绝当前交易提议
   * @param actorId 显式调用者玩家 ID（必须为提议的目标接收方，防止越权）
   */
  public rejectTrade(actorId?: string): ActionResult {
    if (!this.activeTrade || this.activeTrade.status !== 'PENDING') {
      return { success: false, message: '当前无待处理的有效交易提议' };
    }

    const trade = this.activeTrade;

    // T-1 身份校验：必须为交易接收方 (receiver)
    if (!actorId || actorId !== trade.receiverId) {
      return {
        success: false,
        message: `越权拦截：只有交易目标方【${this.getPlayer(trade.receiverId)?.name || trade.receiverId}】有权拒绝该提议`,
      };
    }

    const sender = this.getPlayer(trade.senderId);
    const receiver = this.getPlayer(trade.receiverId);

    trade.status = 'REJECTED';
    this.emit('TRADE_REJECTED', `【${receiver?.name || trade.receiverId}】拒绝了【${sender?.name || trade.senderId}】的交易提议。`, {
      tradeId: trade.id,
      senderId: trade.senderId,
      receiverId: trade.receiverId,
    });

    this.activeTrade = null;
    return { success: true, message: '已拒绝交易提议' };
  }

  /**
   * 目标方提出还价方案 (Counter-offer)
   * @param actorId 显式调用者玩家 ID（必须为提议的目标接收方，防止越权）
   * @param counterData 还价方案数据
   */
  public counterTrade(
    actorId: string,
    counterData: {
      offeredPropertyIds: number[];
      offeredCash: number;
      requestedPropertyIds: number[];
      requestedCash: number;
    }
  ): ActionResult {
    if (!this.activeTrade || this.activeTrade.status !== 'PENDING') {
      return { success: false, message: '当前无待处理的交易提议可供还价' };
    }

    const originalTrade = this.activeTrade;

    // T-1 身份校验：只有原提议的接收方可以发起还价
    if (!actorId || actorId !== originalTrade.receiverId) {
      return {
        success: false,
        message: `越权拦截：只有交易目标方【${this.getPlayer(originalTrade.receiverId)?.name || originalTrade.receiverId}】有权发起还价`,
      };
    }

    if (!counterData) {
      return { success: false, message: '还价提议内容不能为空' };
    }

    const counterSenderId = originalTrade.receiverId;
    const counterReceiverId = originalTrade.senderId;

    const counterSender = this.getPlayer(counterSenderId);
    const counterReceiver = this.getPlayer(counterReceiverId);

    if (!counterSender || counterSender.isBankrupt || !counterReceiver || counterReceiver.isBankrupt) {
      this.activeTrade = null;
      return { success: false, message: '交易方已不存在或破产' };
    }

    // 校验还价方案合法性（角色对调）
    if (
      !Number.isInteger(counterData.offeredCash) ||
      counterData.offeredCash < 0 ||
      !Number.isInteger(counterData.requestedCash) ||
      counterData.requestedCash < 0
    ) {
      return { success: false, message: '还价现金必须为非负整数' };
    }

    if (counterSender.cash < counterData.offeredCash) {
      return {
        success: false,
        message: `还价方【${counterSender.name}】现金不足（持有 $${counterSender.cash}，提议出资 $${counterData.offeredCash}）`,
      };
    }

    if (counterReceiver.cash < counterData.requestedCash) {
      return {
        success: false,
        message: `对方【${counterReceiver.name}】现金不足（持有 $${counterReceiver.cash}，提议索要 $${counterData.requestedCash}）`,
      };
    }

    for (const tileId of counterData.offeredPropertyIds) {
      const check = this.canOfferPropertyForTrade(counterSender.id, tileId);
      if (!check.success) return check;
    }

    for (const tileId of counterData.requestedPropertyIds) {
      const check = this.canOfferPropertyForTrade(counterReceiver.id, tileId);
      if (!check.success) return check;
    }

    if (
      counterData.offeredPropertyIds.length === 0 &&
      counterData.offeredCash === 0 &&
      counterData.requestedPropertyIds.length === 0 &&
      counterData.requestedCash === 0
    ) {
      return { success: false, message: '还价提议内容不能全为空' };
    }

    originalTrade.status = 'COUNTERED';

    const counterProposal: TradeProposal = {
      id: `trade_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      senderId: counterSender.id,
      receiverId: counterReceiver.id,
      offeredPropertyIds: [...counterData.offeredPropertyIds],
      offeredCash: counterData.offeredCash,
      requestedPropertyIds: [...counterData.requestedPropertyIds],
      requestedCash: counterData.requestedCash,
      status: 'PENDING',
      createdAt: Date.now(),
      proposedInRound: this.currentRound,
      counterProposalId: originalTrade.id,
    };

    this.activeTrade = counterProposal;

    this.emit('TRADE_COUNTERED', `【${counterSender.name}】对【${counterReceiver.name}】提出了还价方案。`, {
      previousTradeId: originalTrade.id,
      newTradeId: counterProposal.id,
      senderId: counterSender.id,
      receiverId: counterReceiver.id,
    });

    this.emit('TRADE_PROPOSED', `【${counterSender.name}】发起了还价提议。`, {
      tradeId: counterProposal.id,
      senderId: counterSender.id,
      receiverId: counterReceiver.id,
      offeredPropertyIds: counterProposal.offeredPropertyIds,
      offeredCash: counterProposal.offeredCash,
      requestedPropertyIds: counterProposal.requestedPropertyIds,
      requestedCash: counterProposal.requestedCash,
    });

    return { success: true, message: '还价提议已发出', data: { proposal: counterProposal } };
  }

  /**
   * 发起方主动撤回交易提议
   * @param actorId 显式调用者玩家 ID（必须为提议发起方 sender）
   */
  public cancelTrade(actorId?: string): ActionResult {
    if (!this.activeTrade || this.activeTrade.status !== 'PENDING') {
      return { success: false, message: '当前无待撤回的交易提议' };
    }

    const trade = this.activeTrade;

    // T-1 身份校验：必须为交易发起方 (sender)
    if (!actorId || actorId !== trade.senderId) {
      return {
        success: false,
        message: `越权拦截：只有交易发起方【${this.getPlayer(trade.senderId)?.name || trade.senderId}】有权撤回提议`,
      };
    }

    const sender = this.getPlayer(trade.senderId);

    trade.status = 'CANCELLED';
    this.emit('TRADE_CANCELLED', `【${sender?.name || trade.senderId}】撤回了交易提议。`, {
      tradeId: trade.id,
      senderId: trade.senderId,
    });

    this.activeTrade = null;
    return { success: true, message: '交易提议已成功撤回' };
  }

  /**
   * 估算玩家的总净资产：净资产 = 现金 + 所有地产的抵押价格 - 待付债务
   * 未抵押地产按抵押价格计入；已抵押地产现值已转为现金不再重复计入；不计加盖房屋原价；扣除待付债务。
   */
  public calculateTotalAsset(player: PlayerState): number {
    let asset = player.cash;

    // 1. 扣除待付债务 (若该玩家正处于债务清算中)
    if (this.pendingDebt && this.pendingDebt.debtorId === player.id) {
      asset -= this.pendingDebt.amount;
    }
    for (const debt of this.debtQueue) {
      if (debt.debtorId === player.id) {
        asset -= debt.amount;
      }
    }

    // 2. 加上所有地产的抵押价格 (未抵押地产拥有可折现抵押价值，已抵押地块现值已在现金中)
    for (const tileId of player.properties) {
      const tileDef = getTile(tileId);
      const tileRuntime = this.tiles[tileId];

      if (tileRuntime && !tileRuntime.isMortgaged) {
        asset += calculateMortgageValue(tileDef,tileRuntime.houses);
      }
    }
    return asset;
  }

  /**
   * 获取用于前端渲染或网络同步的纯数据快照
   */
  public getSnapshot(): GameStateSnapshot {
    return {
      startedAt: this.startedAt,
      endedAt: this.endedAt,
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
      winnerTeamId: this.winnerTeamId,
      isGameOver: this.isGameOver(),
      auction: this.auctionState ? JSON.parse(JSON.stringify(this.auctionState)) : null,
      pendingDebt: this.pendingDebt ? JSON.parse(JSON.stringify(this.pendingDebt)) : null,
      debtQueue: JSON.parse(JSON.stringify(this.debtQueue)),
      activeTrade: this.activeTrade ? JSON.parse(JSON.stringify(this.activeTrade)) : null,
      assetHistory: JSON.parse(JSON.stringify(this.assetHistory)),
    };
  }

  public exportState(): EngineSave {
    const lastStart = [...this.eventHistory].reverse().find(e => e.type === 'TURN_START');
    const events = this.eventHistory.slice(-256);
    if (lastStart && !events.some(e => e.seq === lastStart.seq)) events.unshift(lastStart);
    return JSON.parse(JSON.stringify({ version: 1, config: this.config, snapshot: this.getSnapshot(), cards: this.cardDeck.exportState(), pendingMove: this.pendingMoveAfterDebtClear, eventSeq: this.eventSeq, events }));
  }

  public static restoreState(save: EngineSave, rng?: () => number): MonopolyEngine {
    if (save.version !== 1 || save.snapshot.tiles.length !== 40) throw new Error('不支持的引擎存档');
    const data = JSON.parse(JSON.stringify(save)) as EngineSave, s = data.snapshot;
    if (!s.players.every(p => Number.isSafeInteger(p.cash)) || !s.tiles.every((t, i) => t.id === i && Number.isInteger(t.houses) && t.houses >= 0 && t.houses <= 5)) throw new Error('损坏的引擎存档');
    const engine = new MonopolyEngine(s.players, data.config, rng);
    engine.players = s.players; engine.tiles = s.tiles; engine.currentPlayerIndex = s.currentTurnIndex;
    engine.currentRound = s.round; engine.turnPhase = s.turnPhase; engine.freeParkingPoolAmount = s.freeParkingPool;
    engine.lastRollResult = s.lastRoll; engine.mustRollAgain = s.mustRollAgain; engine.consecutiveDoubles = s.consecutiveDoubles;
    engine.winner = s.winner; engine.winnerTeamId = s.winnerTeamId; engine.auctionState = s.auction;
    engine.pendingDebt = s.pendingDebt; engine.debtQueue = s.debtQueue ?? []; engine.pendingMoveAfterDebtClear = data.pendingMove;
    engine.activeTrade = s.activeTrade; engine.assetHistory = s.assetHistory; engine.eventSeq = data.eventSeq;
    engine.eventHistory = data.events; engine.cardDeck.restoreState(data.cards);
    engine.startedAt = s.startedAt ?? data.events.find(e => e.type === 'GAME_START')?.timestamp;
    engine.endedAt = s.endedAt ?? data.events.find(e => e.type === 'GAME_OVER')?.timestamp;
    return engine;
  }
}
