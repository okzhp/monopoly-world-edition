import { TileDefinition } from '../types/index.js';

/**
 * 《大富翁·世界之旅》40 格棋盘所有地块元数据定义
 * 包含 22 处世界知名城市（8 种颜色组）、4 处跨洲航班交通枢纽、2 处公用设施、税收格与特殊功能格
 */
export const BOARD_TILES: readonly TileDefinition[] = [
  // 0: 起点 (GO)
  {
    id: 0,
    name: '起点',
    nameEn: 'GO',
    type: 'GO',
    description: '顺时针经过或精准停留在起点，可领取定期薪资。',
  },
  // 1: 棕色 1 (开罗)
  {
    id: 1,
    name: '开罗',
    nameEn: 'Cairo',
    type: 'PROPERTY',
    colorGroup: 'BROWN',
    price: 600_000,
    rentTiers: [20_000, 100_000, 300_000, 900_000, 1_600_000, 2_500_000],
    houseCost: 500_000,
    mortgageValue: 300_000,
  },
  // 2: 命运行李箱 (Community Chest)
  {
    id: 2,
    name: '命运行李箱',
    nameEn: 'Community Chest',
    type: 'CHEST',
    description: '抽取一张命运行李箱卡片，执行卡面指令。',
  },
  // 3: 棕色 2 (格但斯克)
  {
    id: 3,
    name: '格但斯克',
    nameEn: 'Gdynia',
    type: 'PROPERTY',
    colorGroup: 'BROWN',
    price: 600_000,
    rentTiers: [40_000, 200_000, 600_000, 1_800_000, 3_200_000, 4_500_000],
    houseCost: 500_000,
    mortgageValue: 300_000,
  },
  // 4: 所得税 (Income Tax)
  {
    id: 4,
    name: '所得税',
    nameEn: 'Income Tax',
    type: 'TAX',
    taxAmount: 2_000_000,
    description: '缴纳所得税 2,000,000。',
  },
  // 5: 跨洲航班 1 (北京首都国际机场)
  {
    id: 5,
    name: '北京首都国际机场',
    nameEn: 'Beijing Capital Airport',
    type: 'AIRPORT',
    price: 2_000_000,
    mortgageValue: 1_000_000,
    description: '拥有 1/2/3/4 座机场时，租金分别为 25万 / 50万 / 100万 / 200万。',
  },
  // 6: 浅蓝 1 (利马)
  {
    id: 6,
    name: '利马',
    nameEn: 'Lima',
    type: 'PROPERTY',
    colorGroup: 'LIGHT_BLUE',
    price: 1_000_000,
    rentTiers: [60_000, 300_000, 900_000, 2_700_000, 4_000_000, 5_500_000],
    houseCost: 500_000,
    mortgageValue: 500_000,
  },
  // 7: 机会 (Chance)
  {
    id: 7,
    name: '机会',
    nameEn: 'Chance',
    type: 'CHANCE',
    description: '抽取一张机会卡片，执行卡面指令。',
  },
  // 8: 浅蓝 2 (北京)
  {
    id: 8,
    name: '北京',
    nameEn: 'Beijing',
    type: 'PROPERTY',
    colorGroup: 'LIGHT_BLUE',
    price: 1_000_000,
    rentTiers: [60_000, 300_000, 900_000, 2_700_000, 4_000_000, 5_500_000],
    houseCost: 500_000,
    mortgageValue: 500_000,
  },
  // 9: 浅蓝 3 (墨尔本)
  {
    id: 9,
    name: '墨尔本',
    nameEn: 'Melbourne',
    type: 'PROPERTY',
    colorGroup: 'LIGHT_BLUE',
    price: 1_200_000,
    rentTiers: [80_000, 400_000, 1_000_000, 3_000_000, 4_500_000, 6_000_000],
    houseCost: 500_000,
    mortgageValue: 600_000,
  },
  // 10: 探监 / 监狱 (Jail / Just Visiting)
  {
    id: 10,
    name: '监狱 / 仅探监',
    nameEn: 'Jail / Just Visiting',
    type: 'JAIL',
    description: '正常路过停留属于探监无惩罚；若被捕入狱则在此服刑。',
  },
  // 11: 粉红 1 (雅典)
  {
    id: 11,
    name: '雅典',
    nameEn: 'Athens',
    type: 'PROPERTY',
    colorGroup: 'PINK',
    price: 1_400_000,
    rentTiers: [100_000, 500_000, 1_500_000, 4_500_000, 6_250_000, 7_500_000],
    houseCost: 1_000_000,
    mortgageValue: 700_000,
  },
  // 12: 公用设施 1 (太阳能发电厂)
  {
    id: 12,
    name: '太阳能发电厂',
    nameEn: 'Solar Energy Plant',
    type: 'UTILITY',
    price: 1_500_000,
    mortgageValue: 750_000,
    description: '拥有 1 处：租金为掷骰点数之和 × 40,000；拥有 2 处：掷骰点数之和 × 100,000。',
  },
  // 13: 粉红 2 (开普敦)
  {
    id: 13,
    name: '开普敦',
    nameEn: 'Cape Town',
    type: 'PROPERTY',
    colorGroup: 'PINK',
    price: 1_400_000,
    rentTiers: [100_000, 500_000, 1_500_000, 4_500_000, 6_250_000, 7_500_000],
    houseCost: 1_000_000,
    mortgageValue: 700_000,
  },
  // 14: 粉红 3 (伦敦)
  {
    id: 14,
    name: '伦敦',
    nameEn: 'London',
    type: 'PROPERTY',
    colorGroup: 'PINK',
    price: 1_600_000,
    rentTiers: [120_000, 600_000, 1_800_000, 5_000_000, 7_000_000, 9_000_000],
    houseCost: 1_000_000,
    mortgageValue: 800_000,
  },
  // 15: 跨洲航班 2 (伦敦希思罗机场)
  {
    id: 15,
    name: '伦敦希思罗机场',
    nameEn: 'London Heathrow Airport',
    type: 'AIRPORT',
    price: 2_000_000,
    mortgageValue: 1_000_000,
    description: '拥有 1/2/3/4 座机场时，租金分别为 25万 / 50万 / 100万 / 200万。',
  },
  // 16: 橙色 1 (巴黎)
  {
    id: 16,
    name: '巴黎',
    nameEn: 'Paris',
    type: 'PROPERTY',
    colorGroup: 'ORANGE',
    price: 1_800_000,
    rentTiers: [140_000, 700_000, 2_000_000, 5_500_000, 7_500_000, 9_500_000],
    houseCost: 1_000_000,
    mortgageValue: 900_000,
  },
  // 17: 命运行李箱 (Community Chest)
  {
    id: 17,
    name: '命运行李箱',
    nameEn: 'Community Chest',
    type: 'CHEST',
    description: '抽取一张命运行李箱卡片，执行卡面指令。',
  },
  // 18: 橙色 2 (纽约)
  {
    id: 18,
    name: '纽约',
    nameEn: 'New York',
    type: 'PROPERTY',
    colorGroup: 'ORANGE',
    price: 1_800_000,
    rentTiers: [140_000, 700_000, 2_000_000, 5_500_000, 7_500_000, 9_500_000],
    houseCost: 1_000_000,
    mortgageValue: 900_000,
  },
  // 19: 橙色 3 (柏林)
  {
    id: 19,
    name: '柏林',
    nameEn: 'Berlin',
    type: 'PROPERTY',
    colorGroup: 'ORANGE',
    price: 2_000_000,
    rentTiers: [160_000, 800_000, 2_200_000, 6_000_000, 8_000_000, 10_000_000],
    houseCost: 1_000_000,
    mortgageValue: 1_000_000,
  },
  // 20: 免费停车场 (Free Parking)
  {
    id: 20,
    name: '免费停车场',
    nameEn: 'Free Parking',
    type: 'FREE_PARKING',
    description: '安全休息区域；若开启累积奖池房规，可领取全部奖金。',
  },
  // 21: 红色 1 (东京)
  {
    id: 21,
    name: '东京',
    nameEn: 'Tokyo',
    type: 'PROPERTY',
    colorGroup: 'RED',
    price: 2_200_000,
    rentTiers: [180_000, 900_000, 2_500_000, 7_000_000, 8_750_000, 10_500_000],
    houseCost: 1_500_000,
    mortgageValue: 1_100_000,
  },
  // 22: 机会 (Chance)
  {
    id: 22,
    name: '机会',
    nameEn: 'Chance',
    type: 'CHANCE',
    description: '抽取一张机会卡片，执行卡面指令。',
  },
  // 23: 红色 2 (悉尼)
  {
    id: 23,
    name: '悉尼',
    nameEn: 'Sydney',
    type: 'PROPERTY',
    colorGroup: 'RED',
    price: 2_200_000,
    rentTiers: [180_000, 900_000, 2_500_000, 7_000_000, 8_750_000, 10_500_000],
    houseCost: 1_500_000,
    mortgageValue: 1_100_000,
  },
  // 24: 红色 3 (阿姆斯特丹)
  {
    id: 24,
    name: '阿姆斯特丹',
    nameEn: 'Amsterdam',
    type: 'PROPERTY',
    colorGroup: 'RED',
    price: 2_400_000,
    rentTiers: [200_000, 1_000_000, 3_000_000, 7_500_000, 9_250_000, 11_000_000],
    houseCost: 1_500_000,
    mortgageValue: 1_200_000,
  },
  // 25: 跨洲航班 3 (纽约肯尼迪机场)
  {
    id: 25,
    name: '纽约肯尼迪国际机场',
    nameEn: 'New York JFK Airport',
    type: 'AIRPORT',
    price: 2_000_000,
    mortgageValue: 1_000_000,
    description: '拥有 1/2/3/4 座机场时，租金分别为 25万 / 50万 / 100万 / 200万。',
  },
  // 26: 黄色 1 (罗马)
  {
    id: 26,
    name: '罗马',
    nameEn: 'Rome',
    type: 'PROPERTY',
    colorGroup: 'YELLOW',
    price: 2_600_000,
    rentTiers: [220_000, 1_100_000, 3_300_000, 8_000_000, 9_750_000, 11_500_000],
    houseCost: 1_500_000,
    mortgageValue: 1_300_000,
  },
  // 27: 黄色 2 (里约热内卢)
  {
    id: 27,
    name: '里约热内卢',
    nameEn: 'Rio de Janeiro',
    type: 'PROPERTY',
    colorGroup: 'YELLOW',
    price: 2_600_000,
    rentTiers: [220_000, 1_100_000, 3_300_000, 8_000_000, 9_750_000, 11_500_000],
    houseCost: 1_500_000,
    mortgageValue: 1_300_000,
  },
  // 28: 公用设施 2 (海水淡化厂)
  {
    id: 28,
    name: '海水淡化厂',
    nameEn: 'Desalination Plant',
    type: 'UTILITY',
    price: 1_500_000,
    mortgageValue: 750_000,
    description: '拥有 1 处：租金为掷骰点数之和 × 40,000；拥有 2 处：掷骰点数之和 × 100,000。',
  },
  // 29: 黄色 3 (夏威夷)
  {
    id: 29,
    name: '夏威夷',
    nameEn: 'Hawaii',
    type: 'PROPERTY',
    colorGroup: 'YELLOW',
    price: 2_800_000,
    rentTiers: [240_000, 1_200_000, 3_600_000, 8_500_000, 10_250_000, 12_000_000],
    houseCost: 1_500_000,
    mortgageValue: 1_400_000,
  },
  // 30: 前往监狱 (Go To Jail)
  {
    id: 30,
    name: '前往监狱',
    nameEn: 'Go To Jail',
    type: 'GO_TO_JAIL',
    description: '立即强制移至监狱服刑，不可经过起点，不领薪水。',
  },
  // 31: 绿色 1 (温哥华)
  {
    id: 31,
    name: '温哥华',
    nameEn: 'Vancouver',
    type: 'PROPERTY',
    colorGroup: 'GREEN',
    price: 3_000_000,
    rentTiers: [260_000, 1_300_000, 3_900_000, 9_000_000, 11_000_000, 12_750_000],
    houseCost: 2_000_000,
    mortgageValue: 1_500_000,
  },
  // 32: 绿色 2 (香港)
  {
    id: 32,
    name: '香港',
    nameEn: 'Hong Kong',
    type: 'PROPERTY',
    colorGroup: 'GREEN',
    price: 3_000_000,
    rentTiers: [260_000, 1_300_000, 3_900_000, 9_000_000, 11_000_000, 12_750_000],
    houseCost: 2_000_000,
    mortgageValue: 1_500_000,
  },
  // 33: 命运行李箱 (Community Chest)
  {
    id: 33,
    name: '命运行李箱',
    nameEn: 'Community Chest',
    type: 'CHEST',
    description: '抽取一张命运行李箱卡片，执行卡面指令。',
  },
  // 34: 绿色 3 (马德里)
  {
    id: 34,
    name: '马德里',
    nameEn: 'Madrid',
    type: 'PROPERTY',
    colorGroup: 'GREEN',
    price: 3_200_000,
    rentTiers: [280_000, 1_500_000, 4_500_000, 10_000_000, 12_000_000, 14_000_000],
    houseCost: 2_000_000,
    mortgageValue: 1_600_000,
  },
  // 35: 跨洲航班 4 (悉尼金斯福德机场)
  {
    id: 35,
    name: '悉尼金斯福德机场',
    nameEn: 'Sydney Kingsford Smith Airport',
    type: 'AIRPORT',
    price: 2_000_000,
    mortgageValue: 1_000_000,
    description: '拥有 1/2/3/4 座机场时，租金分别为 25万 / 50万 / 100万 / 200万。',
  },
  // 36: 机会 (Chance)
  {
    id: 36,
    name: '机会',
    nameEn: 'Chance',
    type: 'CHANCE',
    description: '抽取一张机会卡片，执行卡面指令。',
  },
  // 37: 深蓝 1 (蒙特利尔)
  {
    id: 37,
    name: '蒙特利尔',
    nameEn: 'Montreal',
    type: 'PROPERTY',
    colorGroup: 'DARK_BLUE',
    price: 3_500_000,
    rentTiers: [350_000, 1_750_000, 5_000_000, 11_000_000, 13_000_000, 15_000_000],
    houseCost: 2_000_000,
    mortgageValue: 1_750_000,
  },
  // 38: 超级奢侈税 (Luxury Tax)
  {
    id: 38,
    name: '超级奢侈税',
    nameEn: 'Luxury Tax',
    type: 'TAX',
    taxAmount: 1_000_000,
    description: '缴纳超级奢侈税 1,000,000。',
  },
  // 39: 深蓝 2 (新加坡)
  {
    id: 39,
    name: '新加坡',
    nameEn: 'Singapore',
    type: 'PROPERTY',
    colorGroup: 'DARK_BLUE',
    price: 4_000_000,
    rentTiers: [500_000, 2_000_000, 6_000_000, 14_000_000, 17_000_000, 20_000_000],
    houseCost: 2_000_000,
    mortgageValue: 2_000_000,
  },
];

/**
 * 机场租金阶梯 (拥有 1/2/3/4 座)
 */
export const AIRPORT_RENTS = [250_000, 500_000, 1_000_000, 2_000_000] as const;

/**
 * 公用设施租金乘数 (每点骰子点数对应的金额)
 * 世界之旅版按 1:10,000 货币换算体系对齐经典版：
 * 拥有 1 处：骰子点数 * 40,000（等价于经典版点数之和 * 4 倍）
 * 拥有 2 处：骰子点数 * 100,000（等价于经典版点数之和 * 10 倍）
 */
export const UTILITY_MULTIPLIERS = {
  single: 40_000,
  both: 100_000,
} as const;

/**
 * 默认游戏参数配置
 */
export const DEFAULT_GAME_CONFIG = {
  playerCount: 4,
  turnTimeoutSeconds: 30,
  startingCash: 15_000_000,
  salaryAmount: 2_000_000,
  doubleSalaryOnGo: true,
  victoryCondition: 'LAST_MAN_STANDING' as const,
  targetCashGoal: 50_000_000,
  maxTurnLimit: 50,
  mandatoryAuction: true,
  freeParkingPool: true,
  jailRentCollection: true,
  allowTrading: true,
  bailCost: 500_000,
};
