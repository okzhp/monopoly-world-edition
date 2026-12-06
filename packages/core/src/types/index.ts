/**
 * @monopoly/core - 全局类型定义
 * 包含棋盘地块、玩家状态、游戏配置、状态机状态与事件
 */

export type TileType =
  | 'GO'             // 起点
  | 'PROPERTY'       // 世界城市地产
  | 'AIRPORT'        // 铁路交通/火车站交通枢纽
  | 'UTILITY'        // 公共事业（自来水公司 / 电力公司）
  | 'CHANCE'         // 机会
  | 'CHEST'          // 命运
  | 'TAX'            // 税收格（所得税 / 奢侈税）
  | 'JAIL'           // 探监 / 监狱
  | 'FREE_PARKING'   // 免费停车场
  | 'GO_TO_JAIL';    // 前往监狱

export type ColorGroup =
  | 'BROWN'          // 棕色（2格）：开罗、格但斯克
  | 'LIGHT_BLUE'     // 浅蓝（3格）：利马、北京、墨尔本
  | 'PINK'           // 粉红（3格）：雅典、开普敦、伦敦
  | 'ORANGE'         // 橙色（3格）：巴黎、纽约、柏林
  | 'RED'            // 红色（3格）：东京、悉尼、阿姆斯特丹
  | 'YELLOW'         // 黄色（3格）：罗马、里约热内卢、夏威夷
  | 'GREEN'          // 绿色（3格）：温哥华、香港、马德里
  | 'DARK_BLUE';     // 深蓝（2格）：蒙特利尔、新加坡

export type TeamId = 'A' | 'B';
export type GameMode = 'FREE_FOR_ALL' | 'TEAM_2V2';

/**
 * 棋盘地块元数据（静态不可变定义）
 */
export interface TileDefinition {
  readonly id: number;              // 0 ~ 39
  readonly name: string;            // 中文名称
  readonly nameEn: string;          // 英文名称
  readonly type: TileType;          // 地块类型
  readonly colorGroup?: ColorGroup; // 城市地产所属色组
  readonly price?: number;          // 购买价格（货币单位）
  readonly rentTiers?: readonly [number, number, number, number, number, number]; // [基础租金, 1房, 2房, 3房, 4房, 地标大厦]
  readonly houseCost?: number;      // 单栋加盖/地标升级成本
  readonly mortgageValue?: number;  // 空地基础抵押值；完整报价使用calculateMortgageValue
  readonly taxAmount?: number;      // 税额
  readonly description?: string;    // 功能格补充说明
}

/**
 * 棋盘地块动态运行时状态
 */
export interface TileRuntimeState {
  readonly id: number;
  ownerId: string | null;           // 拥有者玩家 ID（null 为无主地）
  houses: number;                   // 0: 空地, 1~4: 房屋, 5: 地标大厦(Hotel/Landmark)
  isMortgaged: boolean;             // 是否已抵押
  mortgagePrincipal?: number;       // 实际抵押本金，包含当时的建筑价值；赎回/过户保留
}

/**
 * 玩家状态
 */
export interface PlayerState {
  readonly id: string;
  readonly name: string;
  readonly isAI: boolean;
  readonly teamId?: TeamId;          // 2v2 队伍，个人模式不设置
  cash: number;                     // 现金余额
  position: number;                 // 当前所处棋盘格子索引 (0 ~ 39)
  inJail: boolean;                  // 是否正在监狱服刑
  jailTurns: number;                // 连续在狱回合数 (0 ~ 3)
  getOutOfJailCards: number;        // 持有的“出狱许可证”数量
  heldJailCards?: CardDefinition[]; // 持有的“出狱许可证”实体卡列表（用于精确溯源与归还）
  properties: number[];             // 持有的地块 ID 列表
  isBankrupt: boolean;              // 是否已破产淘汰
  bankruptTo?: string | null;       // 破产清算对象（'BANK' 或 获胜债权人 ID）
  color: string;                    // 玩家棋子颜色标记
}

/**
 * 游戏开局配置参数
 */
export interface GameConfig {
  playerCount: number;              // 2 ~ 4 人
  gameMode: GameMode;               // 个人对战或四人 2v2
  turnTimeoutSeconds: number;       // 回合思考限时，默认 18 秒，0 表示不限时
  startingCash: number;             // 初始资金：默认 8,000,000（显示 $800）
  salaryAmount: number;             // 经过起点薪资（默认 2,000,000 或 200）
  doubleSalaryOnGo: boolean;        // 房规：精准落入起点薪资翻倍
  victoryCondition:
    | 'LAST_MAN_STANDING'           // 经典淘汰制（战至最后一人）
    | 'TARGET_CASH'                 // 资产竞速制（首个总资产达到目标值获胜）
    | 'MAX_TURNS';                  // 限轮回合制（达到指定回合数，资产最高者胜）
  targetCashGoal?: number;          // 目标资产金额（竞速制使用，如 50,000,000）
  maxTurnLimit?: number;            // 回合上限（限轮制使用，如 50）
  mandatoryAuction: boolean;        // 是否开启强制公开拍卖（玩家放弃购买时自动拍卖）
  freeParkingPool: boolean;         // 是否开启免费停车场累计奖金池
  jailRentCollection: boolean;      // 在狱中时是否允许收取地产租金
  allowTrading: boolean;            // 是否允许玩家间自由交易
  bailCost: number;                 // 保释金金额（默认 1,000,000，显示 $100）
}

/**
 * 回合流转状态机阶段
 */
export type TurnPhase =
  | 'GAME_NOT_STARTED'              // 游戏未启动
  | 'TURN_START'                    // 回合开始：等待掷骰（或在狱中选择出狱方式）
  | 'DICE_ROLLED'                   // 骰子已掷出
  | 'MOVING'                        // 棋子行进中
  | 'RESOLVING_TILE'                // 正在结算落点效果
  | 'AWAITING_BUY_DECISION'         // 等待当前玩家决定是否购买无主地
  | 'AUCTION'                       // 拍卖中（阶段二深入）
  | 'CARD_DRAWN'                    // 抽取机会/命运卡并展示
  | 'ACTIONS_ALLOWED'               // 回合内自由管理阶段（可建房、抵押、结束回合）
  | 'BANKRUPTCY_CLEARING'           // 欠款债务清算
  | 'TURN_END'                      // 回合结束
  | 'GAME_OVER';                    // 游戏终局

/**
 * 骰子投掷结果
 */
export interface DiceRollResult {
  die1: number;                     // 1 ~ 6
  die2: number;                     // 1 ~ 6
  total: number;                    // die1 + die2
  isDoubles: boolean;               // 是否双数（相同点数）
  consecutiveDoubles: number;       // 当前玩家本轮连续掷出双数次数
}

/**
 * 卡牌类型与行为
 */
export type CardDeckType = 'CHANCE' | 'COMMUNITY_CHEST';

export type CardActionType =
  | 'ADVANCE_TO'                    // 移动到指定格子（顺时针，经过起点领薪）
  | 'ADVANCE_SPACES'                // 前进指定格数
  | 'GO_BACK_TO'                   // 后退到指定地块
  | 'ADVANCE_NEAREST_AIRPORT'       // 前往最近的火车站交通枢纽
  | 'ADVANCE_NEAREST_UTILITY'       // 前往最近的公共设施
  | 'COLLECT_MONEY'                 // 从银行领取资金
  | 'PAY_MONEY'                     // 向银行或公共奖金池支付资金
  | 'COLLECT_FROM_PLAYERS'          // 向其他所有玩家各收取资金（生日礼金等）
  | 'PAY_TO_PLAYERS'                // 向其他所有玩家各支付资金
  | 'GO_TO_JAIL'                    // 直接入狱（不经过起点）
  | 'GET_OUT_OF_JAIL_FREE'          // 获得出狱许可证
  | 'PROPERTY_REPAIRS'              // 缴纳房屋维修费（按拥有的房屋数和地标数计费）
  | 'GO_BACK_SPACES';               // 后退指定格数

export interface CardDefinition {
  readonly id: string;
  readonly deck: CardDeckType;
  readonly title: string;
  readonly description: string;
  readonly action: CardActionType;
  readonly amount?: number;
  readonly houseAmount?: number;
  readonly hotelAmount?: number;
  readonly targetTileId?: number;
  readonly collectSalaryIfPassGo?: boolean;
  readonly steps?: number;
}

/**
 * 引擎事件类型枚举
 */
export type GameEventType =
  | 'GAME_START'
  | 'TURN_START'
  | 'DICE_ROLLED'
  | 'PLAYER_MOVE'
  | 'PASS_GO'
  | 'LAND_ON_TILE'
  | 'PROPERTY_BOUGHT'
  | 'PROPERTY_PASSED'
  | 'HOUSE_BUILT'
  | 'HOUSE_SOLD'
  | 'PROPERTY_MORTGAGED'
  | 'PROPERTY_UNMORTGAGED'
  | 'AUCTION_START'
  | 'AUCTION_BID'
  | 'AUCTION_PASS'
  | 'AUCTION_CONCLUDED'
  | 'DEBT_PENDING'
  | 'DEBT_RESOLVED'
  | 'RENT_PAID'
  | 'TAX_PAID'
  | 'FREE_PARKING_COLLECTED'
  | 'CARD_DRAWN'
  | 'SENT_TO_JAIL'
  | 'OUT_OF_JAIL'
  | 'JAIL_PAY_FAILED'
  | 'BANKRUPT'
  | 'TRADE_PROPOSED'
  | 'TRADE_ACCEPTED'
  | 'TRADE_REJECTED'
  | 'TRADE_COUNTERED'
  | 'TRADE_CANCELLED'
  | 'TURN_END'
  | 'GAME_OVER';

/**
 * 引擎事件对象
 */
export interface GameEvent {
  seq: number;
  type: GameEventType;
  playerId?: string;
  message: string;
  data?: Record<string, unknown>;
  timestamp: number;
}

/**
 * 租金试算结果
 */
export interface RentCalculation {
  baseRent: number;
  finalRent: number;
  isFullColorSet: boolean;
  multiplierReason: string;
}

/**
 * 公开拍卖状态数据结构
 */
export interface AuctionState {
  readonly tileId: number;          // 正在竞拍的地块 ID
  highestBid: number;               // 当前最高竞价
  highestBidderId: string | null;   // 当前最高出价玩家 ID
  currentBidderId: string;          // 当前轮到发言叫价的玩家 ID
  activeBidderIds: string[];        // 仍在参与竞价的玩家 ID 列表（弃权即退出）
  minIncrement: number;             // 最小加价阶梯
}

/**
 * 债务清算状态数据结构
 */
export interface DebtState {
  readonly debtorId: string;        // 债务人 ID
  readonly creditorId: string;      // 债权人 ID ('BANK' | 玩家 ID)
  readonly amount: number;          // 应付总债务
  source: 'RENT' | 'TAX' | 'BAIL' | 'CARD'; // 债务诱因
}

/**
 * 规则操作校验与执行结果通用反馈
 */
export interface ActionResult {
  success: boolean;
  message: string;
  data?: Record<string, unknown>;
}

/**
 * 交易提议状态
 */
export type TradeStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'COUNTERED' | 'CANCELLED';

/**
 * 玩家间双向自由交易提议数据结构
 */
export interface TradeProposal {
  readonly id: string;
  readonly senderId: string;       // 发起方玩家 ID
  readonly receiverId: string;     // 目标方玩家 ID
  offeredPropertyIds: number[];    // 发起方出让的地契 ID 列表
  offeredCash: number;             // 发起方出资的现金金额
  requestedPropertyIds: number[];  // 发起方索要的地契 ID 列表
  requestedCash: number;           // 发起方索要的现金金额
  status: TradeStatus;
  createdAt: number;
  proposedInRound?: number;        // 提议所在游戏轮次（便于联机与日志审计）
  counterProposalId?: string;      // 关联的前序还价 ID
}

/**
 * 回合资产记录（用于结算阶段资产折线图）
 */
export interface RoundAssetRecord {
  round: number;
  assets: Record<string, number>;  // playerId -> 总资产折算值
}

