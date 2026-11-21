// packages/client/test/balance-simulation.ts
import { writeFileSync } from "node:fs";

// packages/core/dist/board/boardData.js
var BOARD_TILES = [
  // 0: 起点 (GO)
  {
    id: 0,
    name: "\u8D77\u70B9",
    nameEn: "GO",
    type: "GO",
    description: "\u987A\u65F6\u9488\u7ECF\u8FC7\u6216\u7CBE\u51C6\u505C\u7559\u5728\u8D77\u70B9\uFF0C\u53EF\u9886\u53D6\u5B9A\u671F\u85AA\u8D44\u3002"
  },
  // 1: 棕色 1 (开罗)
  {
    id: 1,
    name: "\u9A6C\u5C14\u4EE3\u592B",
    nameEn: "Maldives",
    type: "PROPERTY",
    colorGroup: "BROWN",
    price: 6e5,
    rentTiers: [12e4, 15e4, 45e4, 12e5, 22e5, 35e5],
    houseCost: 5e5,
    mortgageValue: 3e5
  },
  // 2: 命运 (Community Chest)
  {
    id: 2,
    name: "\u547D\u8FD0",
    nameEn: "Community Chest",
    type: "CHEST",
    description: "\u62BD\u53D6\u4E00\u5F20\u547D\u8FD0\u5361\u7247\uFF0C\u6267\u884C\u5361\u9762\u6307\u4EE4\u3002"
  },
  // 3: 棕色 2 (格但斯克)
  {
    id: 3,
    name: "\u590F\u5A01\u5937",
    nameEn: "Hawaii",
    type: "PROPERTY",
    colorGroup: "BROWN",
    price: 6e5,
    rentTiers: [12e4, 2e5, 6e5, 18e5, 32e5, 45e5],
    houseCost: 5e5,
    mortgageValue: 3e5
  },
  // 4: 所得税 (Income Tax)
  {
    id: 4,
    name: "\u6240\u5F97\u7A0E",
    nameEn: "Income Tax",
    type: "TAX",
    taxAmount: 1e6,
    description: "\u7F34\u7EB3\u6240\u5F97\u7A0E $100\u3002"
  },
  // 5: 铁路交通 1 (纽约火车站)
  {
    id: 5,
    name: "\u7EBD\u7EA6\u706B\u8F66\u7AD9",
    nameEn: "New York Railway Station",
    type: "AIRPORT",
    price: 2e6,
    mortgageValue: 1e6,
    description: "\u62E5\u6709 1/2/3/4 \u5EA7\u706B\u8F66\u7AD9\u65F6\uFF0C\u79DF\u91D1\u5206\u522B\u4E3A $25 / $50 / $100 / $200\u3002"
  },
  // 6: 浅蓝 1 (利马)
  {
    id: 6,
    name: "\u8FEA\u62DC",
    nameEn: "Dubai",
    type: "PROPERTY",
    colorGroup: "LIGHT_BLUE",
    price: 1e6,
    rentTiers: [2e5, 3e5, 9e5, 27e5, 4e6, 55e5],
    houseCost: 5e5,
    mortgageValue: 5e5
  },
  // 7: 机会 (Chance)
  {
    id: 7,
    name: "\u673A\u4F1A",
    nameEn: "Chance",
    type: "CHANCE",
    description: "\u62BD\u53D6\u4E00\u5F20\u673A\u4F1A\u5361\u7247\uFF0C\u6267\u884C\u5361\u9762\u6307\u4EE4\u3002"
  },
  // 8: 浅蓝 2 (北京)
  {
    id: 8,
    name: "\u5B5F\u4E70",
    nameEn: "Mumbai",
    type: "PROPERTY",
    colorGroup: "LIGHT_BLUE",
    price: 1e6,
    rentTiers: [2e5, 3e5, 9e5, 27e5, 4e6, 55e5],
    houseCost: 5e5,
    mortgageValue: 5e5
  },
  // 9: 浅蓝 3 (墨尔本)
  {
    id: 9,
    name: "\u83AB\u65AF\u79D1",
    nameEn: "Moscow",
    type: "PROPERTY",
    colorGroup: "LIGHT_BLUE",
    price: 12e5,
    rentTiers: [24e4, 4e5, 1e6, 3e6, 45e5, 6e6],
    houseCost: 5e5,
    mortgageValue: 6e5
  },
  // 10: 探监 / 监狱 (Jail / Just Visiting)
  {
    id: 10,
    name: "\u76D1\u72F1 / \u4EC5\u63A2\u76D1",
    nameEn: "Jail / Just Visiting",
    type: "JAIL",
    description: "\u6B63\u5E38\u8DEF\u8FC7\u505C\u7559\u5C5E\u4E8E\u63A2\u76D1\u65E0\u60E9\u7F5A\uFF1B\u82E5\u88AB\u6355\u5165\u72F1\u5219\u5728\u6B64\u670D\u5211\u3002"
  },
  // 11: 粉红 1 (雅典)
  {
    id: 11,
    name: "\u66FC\u8C37",
    nameEn: "Bangkok",
    type: "PROPERTY",
    colorGroup: "PINK",
    price: 14e5,
    rentTiers: [28e4, 5e5, 15e5, 45e5, 625e4, 75e5],
    houseCost: 1e6,
    mortgageValue: 7e5
  },
  // 12: 公用设施 1 (电力公司)
  {
    id: 12,
    name: "\u7535\u529B\u516C\u53F8",
    nameEn: "Electric Company",
    type: "UTILITY",
    price: 15e5,
    mortgageValue: 75e4,
    description: "\u62E5\u6709 1 \u5904\uFF1A\u79DF\u91D1\u4E3A\u63B7\u9AB0\u70B9\u6570\u4E4B\u548C \xD7 $4\uFF1B\u62E5\u6709 2 \u5904\uFF1A\u63B7\u9AB0\u70B9\u6570\u4E4B\u548C \xD7 $10\u3002"
  },
  // 13: 粉红 2 (开普敦)
  {
    id: 13,
    name: "\u5409\u9686\u5761",
    nameEn: "Kuala Lumpur",
    type: "PROPERTY",
    colorGroup: "PINK",
    price: 14e5,
    rentTiers: [28e4, 5e5, 15e5, 45e5, 625e4, 75e5],
    houseCost: 1e6,
    mortgageValue: 7e5
  },
  // 14: 粉红 3 (伦敦)
  {
    id: 14,
    name: "\u65B0\u52A0\u5761",
    nameEn: "Singapore",
    type: "PROPERTY",
    colorGroup: "PINK",
    price: 16e5,
    rentTiers: [32e4, 6e5, 18e5, 5e6, 7e6, 9e6],
    houseCost: 1e6,
    mortgageValue: 8e5
  },
  // 15: 铁路交通 2 (巴黎火车站)
  {
    id: 15,
    name: "\u5DF4\u9ECE\u706B\u8F66\u7AD9",
    nameEn: "Paris Railway Station",
    type: "AIRPORT",
    price: 2e6,
    mortgageValue: 1e6,
    description: "\u62E5\u6709 1/2/3/4 \u5EA7\u706B\u8F66\u7AD9\u65F6\uFF0C\u79DF\u91D1\u5206\u522B\u4E3A $25 / $50 / $100 / $200\u3002"
  },
  // 16: 橙色 1 (巴黎)
  {
    id: 16,
    name: "\u5927\u962A",
    nameEn: "Osaka",
    type: "PROPERTY",
    colorGroup: "ORANGE",
    price: 16e5,
    rentTiers: [32e4, 6e5, 18e5, 5e6, 7e6, 9e6],
    houseCost: 1e6,
    mortgageValue: 8e5
  },
  // 17: 命运 (Community Chest)
  {
    id: 17,
    name: "\u547D\u8FD0",
    nameEn: "Community Chest",
    type: "CHEST",
    description: "\u62BD\u53D6\u4E00\u5F20\u547D\u8FD0\u5361\u7247\uFF0C\u6267\u884C\u5361\u9762\u6307\u4EE4\u3002"
  },
  // 18: 橙色 2 (纽约)
  {
    id: 18,
    name: "\u9996\u5C14",
    nameEn: "Seoul",
    type: "PROPERTY",
    colorGroup: "ORANGE",
    price: 18e5,
    rentTiers: [36e4, 7e5, 2e6, 55e5, 75e5, 95e5],
    houseCost: 1e6,
    mortgageValue: 9e5
  },
  // 19: 橙色 3 (柏林)
  {
    id: 19,
    name: "\u4E1C\u4EAC",
    nameEn: "Tokyo",
    type: "PROPERTY",
    colorGroup: "ORANGE",
    price: 2e6,
    rentTiers: [4e5, 8e5, 22e5, 6e6, 8e6, 1e7],
    houseCost: 1e6,
    mortgageValue: 1e6
  },
  // 20: 免费停车场 (Free Parking)
  {
    id: 20,
    name: "\u514D\u8D39\u505C\u8F66\u573A",
    nameEn: "Free Parking",
    type: "FREE_PARKING",
    description: "\u5B89\u5168\u4F11\u606F\u533A\u57DF\uFF1B\u82E5\u5F00\u542F\u7D2F\u79EF\u5956\u6C60\u623F\u89C4\uFF0C\u53EF\u9886\u53D6\u5168\u90E8\u5956\u91D1\u3002"
  },
  // 21: 红色 1 (东京)
  {
    id: 21,
    name: "\u5DF4\u9ECE",
    nameEn: "Paris",
    type: "PROPERTY",
    colorGroup: "RED",
    price: 22e5,
    rentTiers: [44e4, 9e5, 25e5, 7e6, 875e4, 105e5],
    houseCost: 15e5,
    mortgageValue: 11e5
  },
  // 22: 机会 (Chance)
  {
    id: 22,
    name: "\u673A\u4F1A",
    nameEn: "Chance",
    type: "CHANCE",
    description: "\u62BD\u53D6\u4E00\u5F20\u673A\u4F1A\u5361\u7247\uFF0C\u6267\u884C\u5361\u9762\u6307\u4EE4\u3002"
  },
  // 23: 红色 2 (悉尼)
  {
    id: 23,
    name: "\u4F26\u6566",
    nameEn: "London",
    type: "PROPERTY",
    colorGroup: "RED",
    price: 22e5,
    rentTiers: [44e4, 9e5, 25e5, 7e6, 875e4, 105e5],
    houseCost: 15e5,
    mortgageValue: 11e5
  },
  // 24: 红色 3 (阿姆斯特丹)
  {
    id: 24,
    name: "\u67CF\u6797",
    nameEn: "Berlin",
    type: "PROPERTY",
    colorGroup: "RED",
    price: 24e5,
    rentTiers: [48e4, 1e6, 3e6, 75e5, 925e4, 11e6],
    houseCost: 15e5,
    mortgageValue: 12e5
  },
  // 25: 铁路交通 3 (东京火车站)
  {
    id: 25,
    name: "\u4E1C\u4EAC\u706B\u8F66\u7AD9",
    nameEn: "Tokyo Railway Station",
    type: "AIRPORT",
    price: 2e6,
    mortgageValue: 1e6,
    description: "\u62E5\u6709 1/2/3/4 \u5EA7\u706B\u8F66\u7AD9\u65F6\uFF0C\u79DF\u91D1\u5206\u522B\u4E3A $25 / $50 / $100 / $200\u3002"
  },
  // 26: 黄色 1 (罗马)
  {
    id: 26,
    name: "\u6D1B\u6749\u77F6",
    nameEn: "Los Angeles",
    type: "PROPERTY",
    colorGroup: "YELLOW",
    price: 26e5,
    rentTiers: [52e4, 11e5, 33e5, 8e6, 975e4, 115e5],
    houseCost: 15e5,
    mortgageValue: 13e5
  },
  // 27: 黄色 2 (里约热内卢)
  {
    id: 27,
    name: "\u829D\u52A0\u54E5",
    nameEn: "Chicago",
    type: "PROPERTY",
    colorGroup: "YELLOW",
    price: 26e5,
    rentTiers: [52e4, 11e5, 33e5, 8e6, 975e4, 115e5],
    houseCost: 15e5,
    mortgageValue: 13e5
  },
  // 28: 公用设施 2 (自来水公司)
  {
    id: 28,
    name: "\u81EA\u6765\u6C34\u516C\u53F8",
    nameEn: "Water Works",
    type: "UTILITY",
    price: 15e5,
    mortgageValue: 75e4,
    description: "\u62E5\u6709 1 \u5904\uFF1A\u79DF\u91D1\u4E3A\u63B7\u9AB0\u70B9\u6570\u4E4B\u548C \xD7 40,000\uFF1B\u62E5\u6709 2 \u5904\uFF1A\u63B7\u9AB0\u70B9\u6570\u4E4B\u548C \xD7 100,000\u3002"
  },
  // 29: 黄色 3 (夏威夷)
  {
    id: 29,
    name: "\u7EBD\u7EA6",
    nameEn: "New York",
    type: "PROPERTY",
    colorGroup: "YELLOW",
    price: 28e5,
    rentTiers: [56e4, 12e5, 36e5, 85e5, 115e5, 12e6],
    houseCost: 15e5,
    mortgageValue: 14e5
  },
  // 30: 前往监狱 (Go To Jail)
  {
    id: 30,
    name: "\u524D\u5F80\u76D1\u72F1",
    nameEn: "Go To Jail",
    type: "GO_TO_JAIL",
    description: "\u7ACB\u5373\u5F3A\u5236\u79FB\u81F3\u76D1\u72F1\u670D\u5211\uFF0C\u4E0D\u53EF\u7ECF\u8FC7\u8D77\u70B9\uFF0C\u4E0D\u9886\u85AA\u6C34\u3002"
  },
  // 31: 绿色 1 (温哥华)
  {
    id: 31,
    name: "\u6DF1\u5733",
    nameEn: "Shenzhen",
    type: "PROPERTY",
    colorGroup: "GREEN",
    price: 3e6,
    rentTiers: [6e5, 13e5, 39e5, 9e6, 11e6, 1275e4],
    houseCost: 2e6,
    mortgageValue: 15e5
  },
  // 32: 绿色 2 (香港)
  {
    id: 32,
    name: "\u9999\u6E2F",
    nameEn: "Hong Kong",
    type: "PROPERTY",
    colorGroup: "GREEN",
    price: 3e6,
    rentTiers: [6e5, 13e5, 39e5, 9e6, 11e6, 1275e4],
    houseCost: 2e6,
    mortgageValue: 15e5
  },
  // 33: 命运 (Community Chest)
  {
    id: 33,
    name: "\u547D\u8FD0",
    nameEn: "Community Chest",
    type: "CHEST",
    description: "\u62BD\u53D6\u4E00\u5F20\u547D\u8FD0\u5361\u7247\uFF0C\u6267\u884C\u5361\u9762\u6307\u4EE4\u3002"
  },
  // 34: 绿色 3 (马德里)
  {
    id: 34,
    name: "\u53F0\u5317",
    nameEn: "Taipei",
    type: "PROPERTY",
    colorGroup: "GREEN",
    price: 32e5,
    rentTiers: [64e4, 15e5, 45e5, 1e7, 12e6, 14e6],
    houseCost: 2e6,
    mortgageValue: 16e5
  },
  // 35: 铁路交通 4 (北京火车站)
  {
    id: 35,
    name: "\u5317\u4EAC\u706B\u8F66\u7AD9",
    nameEn: "Beijing Railway Station",
    type: "AIRPORT",
    price: 2e6,
    mortgageValue: 1e6,
    description: "\u62E5\u6709 1/2/3/4 \u5EA7\u706B\u8F66\u7AD9\u65F6\uFF0C\u79DF\u91D1\u5206\u522B\u4E3A $25 / $50 / $100 / $200\u3002"
  },
  // 36: 机会 (Chance)
  {
    id: 36,
    name: "\u673A\u4F1A",
    nameEn: "Chance",
    type: "CHANCE",
    description: "\u62BD\u53D6\u4E00\u5F20\u673A\u4F1A\u5361\u7247\uFF0C\u6267\u884C\u5361\u9762\u6307\u4EE4\u3002"
  },
  // 37: 深蓝 1 (蒙特利尔)
  {
    id: 37,
    name: "\u4E0A\u6D77",
    nameEn: "Shanghai",
    type: "PROPERTY",
    colorGroup: "DARK_BLUE",
    price: 35e5,
    rentTiers: [7e5, 175e4, 5e6, 11e6, 13e6, 15e6],
    houseCost: 2e6,
    mortgageValue: 175e4
  },
  // 38: 超级奢侈税 (Luxury Tax)
  {
    id: 38,
    name: "\u8D85\u7EA7\u5962\u4F88\u7A0E",
    nameEn: "Luxury Tax",
    type: "TAX",
    taxAmount: 1e6,
    description: "\u7F34\u7EB3\u8D85\u7EA7\u5962\u4F88\u7A0E $100\u3002"
  },
  // 39: 深蓝 2 (新加坡)
  {
    id: 39,
    name: "\u5317\u4EAC",
    nameEn: "Beijing",
    type: "PROPERTY",
    colorGroup: "DARK_BLUE",
    price: 4e6,
    rentTiers: [8e5, 2e6, 6e6, 14e6, 17e6, 2e7],
    houseCost: 2e6,
    mortgageValue: 2e6
  }
];
var AIRPORT_RENTS = [25e4, 5e5, 1e6, 2e6];
var UTILITY_MULTIPLIERS = {
  single: 4e4,
  both: 1e5
};
var DEFAULT_GAME_CONFIG = {
  playerCount: 2,
  // 需求 10：默认两个玩家
  gameMode: "FREE_FOR_ALL",
  turnTimeoutSeconds: 15,
  startingCash: 8e6,
  salaryAmount: 2e6,
  doubleSalaryOnGo: false,
  victoryCondition: "LAST_MAN_STANDING",
  targetCashGoal: 5e7,
  maxTurnLimit: 50,
  mandatoryAuction: false,
  freeParkingPool: false,
  jailRentCollection: false,
  allowTrading: false,
  bailCost: 5e5
};

// packages/core/dist/board/mortgage.js
function buildingMortgageUnit(tile) {
  if (tile.type !== "PROPERTY")
    return 0;
  return (tile.id < 10 ? 250 : tile.id < 20 ? 500 : tile.id < 30 ? 750 : 1e3) * 1e3;
}
function calculateMortgageValue(tile, houses = 0) {
  return Math.floor((tile.price ?? 0) * 0.5) + Math.max(0, Math.min(5, houses)) * buildingMortgageUnit(tile);
}
function getMortgagePrincipal(tile, runtime) {
  return runtime.mortgagePrincipal ?? calculateMortgageValue(tile, runtime.houses);
}
function calculateUnmortgageCost(tile, runtime) {
  return Math.round(getMortgagePrincipal(tile, runtime) * 1.1);
}

// packages/core/dist/board/index.js
function getTile(id) {
  const tile = BOARD_TILES[id];
  if (!tile) {
    throw new Error(`Invalid tile ID: ${id}`);
  }
  return tile;
}
function getColorGroupTiles(colorGroup) {
  return BOARD_TILES.filter((tile) => tile.colorGroup === colorGroup);
}
function getNearestAirportTileId(currentPosition) {
  const airportIds = [5, 15, 25, 35];
  for (const id of airportIds) {
    if (id > currentPosition) {
      return id;
    }
  }
  return airportIds[0];
}
function getNearestUtilityTileId(currentPosition) {
  const utilityIds = [12, 28];
  for (const id of utilityIds) {
    if (id > currentPosition) {
      return id;
    }
  }
  return utilityIds[0];
}

// packages/core/dist/cards/cardsData.js
var CHANCE_CARDS = [
  {
    id: "chance_advance_go",
    deck: "CHANCE",
    title: "\u76F4\u8FBE\u8D77\u70B9",
    description: "\u524D\u8FDB\u81F3\u8D77\u70B9(GO)\uFF0C\u9886\u53D6\u5B9A\u671F\u85AA\u8D44\u3002",
    action: "ADVANCE_TO",
    targetTileId: 0,
    collectSalaryIfPassGo: true
  },
  {
    id: "chance_advance_tokyo",
    deck: "CHANCE",
    title: "\u8FDB\u519B\u5DF4\u9ECE",
    description: "\u524D\u5F80\u5DF4\u9ECE(21)\u3002\u82E5\u7ECF\u8FC7\u8D77\u70B9\uFF0C\u9886\u53D6\u85AA\u6C34\u3002",
    action: "ADVANCE_TO",
    targetTileId: 21,
    collectSalaryIfPassGo: true
  },
  {
    id: "chance_advance_london",
    deck: "CHANCE",
    title: "\u76F4\u98DE\u65B0\u52A0\u5761",
    description: "\u524D\u5F80\u65B0\u52A0\u5761(14)\u3002\u82E5\u7ECF\u8FC7\u8D77\u70B9\uFF0C\u9886\u53D6\u85AA\u6C34\u3002",
    action: "ADVANCE_TO",
    targetTileId: 14,
    collectSalaryIfPassGo: true
  },
  {
    id: "chance_advance_beijing",
    deck: "CHANCE",
    title: "\u63A2\u8BBF\u5B5F\u4E70",
    description: "\u524D\u5F80\u5B5F\u4E70(8)\u3002\u82E5\u7ECF\u8FC7\u8D77\u70B9\uFF0C\u9886\u53D6\u85AA\u6C34\u3002",
    action: "ADVANCE_TO",
    targetTileId: 8,
    collectSalaryIfPassGo: true
  },
  {
    id: "chance_advance_singapore",
    deck: "CHANCE",
    title: "\u76F4\u8FBE\u5317\u4EAC",
    description: "\u524D\u5F80\u5317\u4EAC(39)\u3002\u82E5\u7ECF\u8FC7\u8D77\u70B9\uFF0C\u9886\u53D6\u85AA\u6C34\u3002",
    action: "ADVANCE_TO",
    targetTileId: 39,
    collectSalaryIfPassGo: true
  },
  {
    id: "chance_advance_airport",
    deck: "CHANCE",
    title: "\u642D\u4E58\u706B\u8F66",
    description: "\u524D\u8FDB\u81F3\u987A\u65F6\u9488\u65B9\u5411\u6700\u8FD1\u7684\u706B\u8F66\u7AD9\u3002\u82E5\u7ECF\u8FC7\u8D77\u70B9\uFF0C\u9886\u53D6\u85AA\u6C34\u3002",
    action: "ADVANCE_NEAREST_AIRPORT",
    collectSalaryIfPassGo: true
  },
  {
    id: "chance_advance_utility",
    deck: "CHANCE",
    title: "\u5DE1\u89C6\u516C\u7528\u4E8B\u4E1A",
    description: "\u524D\u8FDB\u81F3\u987A\u65F6\u9488\u65B9\u5411\u6700\u8FD1\u7684\u516C\u7528\u8BBE\u65BD\u3002\u82E5\u7ECF\u8FC7\u8D77\u70B9\uFF0C\u9886\u53D6\u85AA\u6C34\u3002",
    action: "ADVANCE_NEAREST_UTILITY",
    collectSalaryIfPassGo: true
  },
  {
    id: "chance_bank_dividend",
    deck: "CHANCE",
    title: "\u94F6\u884C\u5206\u7EA2",
    description: "\u94F6\u884C\u5411\u4F60\u652F\u4ED8\u6295\u8D44\u5206\u7EA2 500,000\u3002",
    action: "COLLECT_MONEY",
    amount: 5e5
  },
  {
    id: "chance_jail_free",
    deck: "CHANCE",
    title: "\u51FA\u72F1\u8BB8\u53EF\u8BC1",
    description: "\u4FDD\u7559\u6B64\u5361\u76F4\u81F3\u9700\u8981\uFF0C\u6216\u5728\u5165\u72F1\u65F6\u4F7F\u7528\u4EE5\u514D\u8D39\u83B7\u91CA\u3002",
    action: "GET_OUT_OF_JAIL_FREE"
  },
  {
    id: "chance_go_back_3",
    deck: "CHANCE",
    title: "\u8FF7\u5931\u65B9\u5411",
    description: "\u5012\u9000 3 \u683C\u3002",
    action: "GO_BACK_SPACES",
    steps: 3
  },
  {
    id: "chance_go_to_jail",
    deck: "CHANCE",
    title: "\u7ACB\u5373\u5165\u72F1",
    description: "\u76F4\u63A5\u524D\u5F80\u76D1\u72F1\u670D\u5211\uFF0C\u4E0D\u7ECF\u8FC7\u8D77\u70B9\uFF0C\u4E0D\u9886\u85AA\u6C34\u3002",
    action: "GO_TO_JAIL"
  },
  {
    id: "chance_repairs",
    deck: "CHANCE",
    title: "\u7269\u4E1A\u5168\u9762\u7EF4\u62A4",
    description: "\u7269\u4E1A\u7EF4\u62A4\uFF1A\u6BCF\u680B\u623F\u5C4B\u652F\u4ED8 150,000\uFF0C\u6BCF\u5EA7\u5730\u6807\u5927\u53A6\u652F\u4ED8 600,000\u3002",
    action: "PROPERTY_REPAIRS",
    houseAmount: 15e4,
    hotelAmount: 6e5
  },
  {
    id: "chance_speeding_fine",
    deck: "CHANCE",
    title: "\u8D85\u901F\u7F5A\u5355",
    description: "\u7F34\u7EB3\u4EA4\u901A\u8FDD\u7AE0\u7F5A\u6B3E 150,000\u3002",
    action: "PAY_MONEY",
    amount: 15e4
  },
  {
    id: "chance_pay_players",
    deck: "CHANCE",
    title: "\u5F53\u9009\u5546\u4F1A\u4F1A\u957F",
    description: "\u7B54\u8C22\u5546\u754C\u540C\u4EC1\uFF0C\u5411\u5176\u4ED6\u6BCF\u4F4D\u73A9\u5BB6\u652F\u4ED8 250,000\u3002",
    action: "PAY_TO_PLAYERS",
    amount: 25e4
  },
  {
    id: "chance_building_loan",
    deck: "CHANCE",
    title: "\u5EFA\u8BBE\u8D37\u6B3E\u5230\u671F\u83B7\u5229",
    description: "\u623F\u5730\u4EA7\u6295\u8D44\u57FA\u91D1\u6E05\u7B97\uFF0C\u83B7\u5F97\u6536\u76CA 1,000,000\u3002",
    action: "COLLECT_MONEY",
    amount: 1e6
  },
  {
    id: "chance_crossword_winner",
    deck: "CHANCE",
    title: "\u8DE8\u56FD\u7ADE\u8D5B\u593A\u51A0",
    description: "\u8D62\u5F97\u5168\u7403\u5546\u4E1A\u667A\u6167\u6311\u6218\u8D5B\u5956\u91D1 750,000\u3002",
    action: "COLLECT_MONEY",
    amount: 75e4
  }
];
var COMMUNITY_CHEST_CARDS = [
  {
    id: "chest_advance_go",
    deck: "COMMUNITY_CHEST",
    title: "\u76F4\u8FBE\u8D77\u70B9",
    description: "\u524D\u8FDB\u81F3\u8D77\u70B9(GO)\uFF0C\u9886\u53D6\u5B9A\u671F\u85AA\u8D44\u3002",
    action: "ADVANCE_TO",
    targetTileId: 0,
    collectSalaryIfPassGo: true
  },
  {
    id: "chest_bank_error",
    deck: "COMMUNITY_CHEST",
    title: "\u94F6\u884C\u5BF9\u8D26\u83B7\u76CA",
    description: "\u94F6\u884C\u5BF9\u8D26\u8865\u53D1\u5DEE\u989D 1,000,000\u3002",
    action: "COLLECT_MONEY",
    amount: 1e6
  },
  {
    id: "chest_doctor_fee",
    deck: "COMMUNITY_CHEST",
    title: "\u79C1\u4EBA\u533B\u751F\u8BCA\u7597\u8D39",
    description: "\u652F\u4ED8\u79C1\u4EBA\u533B\u751F\u5E74\u5EA6\u4F53\u68C0\u4E0E\u533B\u7597\u8D39\u7528 500,000\u3002",
    action: "PAY_MONEY",
    amount: 5e5
  },
  {
    id: "chest_stock_sale",
    deck: "COMMUNITY_CHEST",
    title: "\u8F6C\u8BA9\u4F18\u8D28\u80A1\u7968",
    description: "\u51FA\u552E\u6301\u6709\u7684\u79D1\u6280\u521B\u65B0\u80A1\uFF0C\u53D8\u73B0\u6536\u5165 500,000\u3002",
    action: "COLLECT_MONEY",
    amount: 5e5
  },
  {
    id: "chest_jail_free",
    deck: "COMMUNITY_CHEST",
    title: "\u51FA\u72F1\u8BB8\u53EF\u8BC1",
    description: "\u4FDD\u7559\u6B64\u5361\u76F4\u81F3\u9700\u8981\uFF0C\u6216\u5728\u5165\u72F1\u65F6\u4F7F\u7528\u4EE5\u514D\u8D39\u83B7\u91CA\u3002",
    action: "GET_OUT_OF_JAIL_FREE"
  },
  {
    id: "chest_go_to_jail",
    deck: "COMMUNITY_CHEST",
    title: "\u7ACB\u5373\u5165\u72F1",
    description: "\u76F4\u63A5\u524D\u5F80\u76D1\u72F1\u670D\u5211\uFF0C\u4E0D\u7ECF\u8FC7\u8D77\u70B9\uFF0C\u4E0D\u9886\u85AA\u6C34\u3002",
    action: "GO_TO_JAIL"
  },
  {
    id: "chest_opera_night",
    deck: "COMMUNITY_CHEST",
    title: "\u5C0A\u4EAB\u6B4C\u5267\u4E4B\u591C",
    description: "\u6B4C\u5267\u665A\u4F1A\uFF0C\u5411\u5176\u4ED6\u6BCF\u4F4D\u73A9\u5BB6\u6536\u53D6\u95E8\u7968 200,000\u3002",
    action: "COLLECT_FROM_PLAYERS",
    amount: 2e5
  },
  {
    id: "chest_holiday_fund",
    deck: "COMMUNITY_CHEST",
    title: "\u5047\u65E5\u57FA\u91D1\u5230\u671F",
    description: "\u5047\u65E5\u50A8\u84C4\u5230\u671F\uFF0C\u9886\u53D6\u6536\u76CA 750,000\u3002",
    action: "COLLECT_MONEY",
    amount: 75e4
  },
  {
    id: "chest_tax_refund",
    deck: "COMMUNITY_CHEST",
    title: "\u9000\u7A0E\u5230\u8D26",
    description: "\u6536\u5230\u6D77\u5916\u6240\u5F97\u7A0E\u9000\u7A0E\u652F\u7968 200,000\u3002",
    action: "COLLECT_MONEY",
    amount: 2e5
  },
  {
    id: "chest_birthday",
    deck: "COMMUNITY_CHEST",
    title: "\u751F\u65E5\u793C\u91D1",
    description: "\u4ECA\u5929\u662F\u4F60\u7684\u751F\u65E5\uFF0C\u5411\u5176\u4ED6\u6BCF\u4F4D\u73A9\u5BB6\u6536\u53D6\u8D3A\u793C 100,000\u3002",
    action: "COLLECT_FROM_PLAYERS",
    amount: 1e5
  },
  {
    id: "chest_life_insurance",
    deck: "COMMUNITY_CHEST",
    title: "\u4EBA\u5BFF\u4FDD\u9669\u5230\u671F",
    description: "\u4FDD\u9669\u6EE1\u671F\u7ED9\u4ED8\uFF0C\u83B7\u5F97 750,000\u3002",
    action: "COLLECT_MONEY",
    amount: 75e4
  },
  {
    id: "chest_hospital_fees",
    deck: "COMMUNITY_CHEST",
    title: "\u6D77\u5916\u533B\u7597\u5F00\u9500",
    description: "\u652F\u4ED8\u6D77\u5916\u533B\u9662\u8D26\u5355 750,000\u3002",
    action: "PAY_MONEY",
    amount: 75e4
  },
  {
    id: "chest_school_fees",
    deck: "COMMUNITY_CHEST",
    title: "\u5E38\u6625\u85E4\u5B66\u8D39",
    description: "\u652F\u4ED8\u56FD\u9645\u5546\u5B66\u9662\u8FDB\u4FEE\u5B66\u8D39 400,000\u3002",
    action: "PAY_MONEY",
    amount: 4e5
  },
  {
    id: "chest_consultancy",
    deck: "COMMUNITY_CHEST",
    title: "\u54A8\u8BE2\u4E13\u5BB6\u670D\u52A1\u8D39",
    description: "\u4E3A\u8DE8\u56FD\u4F01\u4E1A\u63D0\u4F9B\u6218\u7565\u54A8\u8BE2\uFF0C\u83B7\u5F97\u62A5\u916C 250,000\u3002",
    action: "COLLECT_MONEY",
    amount: 25e4
  },
  {
    id: "chest_street_repairs",
    deck: "COMMUNITY_CHEST",
    title: "\u8857\u533A\u73AF\u5883\u7FFB\u65B0",
    description: "\u8857\u533A\u73AF\u5883\u7FFB\u65B0\uFF1A\u6BCF\u680B\u623F\u5C4B\u652F\u4ED8 200,000\uFF0C\u6BCF\u5EA7\u5730\u6807\u5927\u53A6\u652F\u4ED8 800,000\u3002",
    action: "PROPERTY_REPAIRS",
    houseAmount: 2e5,
    hotelAmount: 8e5
  },
  {
    id: "chest_beauty_contest",
    deck: "COMMUNITY_CHEST",
    title: "\u73AF\u7403\u65C5\u884C\u5BB6\u8BC4\u9009\u5B63\u519B",
    description: "\u5728\u73AF\u7403\u65C5\u884C\u5BB6\u98CE\u91C7\u5927\u8D5B\u4E2D\u8363\u83B7\u7B2C\u4E09\u540D\uFF0C\u8D62\u5F97\u5956\u91D1 100,000\u3002",
    action: "COLLECT_MONEY",
    amount: 1e5
  }
];

// packages/core/dist/cards/index.js
var CardDeckManager = class {
  rng;
  chanceDrawPile = [];
  chestDrawPile = [];
  remaining = { CHANCE: 0, COMMUNITY_CHEST: 0 };
  constructor(rng = Math.random) {
    this.rng = rng;
    this.reset();
  }
  reset() {
    this.chanceDrawPile = this.shuffle([...CHANCE_CARDS]);
    this.chestDrawPile = this.shuffle([...COMMUNITY_CHEST_CARDS]);
    this.remaining.CHANCE = this.chanceDrawPile.length;
    this.remaining.COMMUNITY_CHEST = this.chestDrawPile.length;
  }
  shuffle(array) {
    const list = [...array];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  drawCard(deck2) {
    let pile = deck2 === "CHANCE" ? this.chanceDrawPile : this.chestDrawPile;
    if (!pile.length)
      throw new Error("\u6CA1\u6709\u53EF\u62BD\u53D6\u7684\u5361\u724C");
    if (this.remaining[deck2] === 0) {
      pile = this.shuffle(pile);
      if (deck2 === "CHANCE")
        this.chanceDrawPile = pile;
      else
        this.chestDrawPile = pile;
      this.remaining[deck2] = pile.length;
    }
    this.remaining[deck2]--;
    return pile.shift();
  }
  returnCard(card) {
    const pile = card.deck === "CHANCE" ? this.chanceDrawPile : this.chestDrawPile;
    pile.push(card);
  }
  getDeckStatus() {
    return {
      chanceRemaining: this.remaining.CHANCE,
      chanceDiscarded: this.chanceDrawPile.length - this.remaining.CHANCE,
      chestRemaining: this.remaining.COMMUNITY_CHEST,
      chestDiscarded: this.chestDrawPile.length - this.remaining.COMMUNITY_CHEST
    };
  }
};

// packages/core/dist/engine/dice.js
var DiceRoller = class {
  rng;
  customQueue = [];
  constructor(rng = Math.random) {
    this.rng = rng;
  }
  /**
   * 投掷两枚 6 面骰子
   * @param currentConsecutiveDoubles 当前玩家此前已连续掷出的双数次数
   */
  roll(currentConsecutiveDoubles = 0) {
    let die1;
    let die2;
    if (this.customQueue.length > 0) {
      const fixed = this.customQueue.shift();
      die1 = fixed[0];
      die2 = fixed[1];
    } else {
      die1 = Math.floor(this.rng() * 6) + 1;
      die2 = Math.floor(this.rng() * 6) + 1;
    }
    const isDoubles = die1 === die2;
    const consecutiveDoubles = isDoubles ? currentConsecutiveDoubles + 1 : 0;
    return {
      die1,
      die2,
      total: die1 + die2,
      isDoubles,
      consecutiveDoubles
    };
  }
  /**
   * 注入预设的骰子点数（用于单元测试或特定剧本演示）
   */
  enqueueRoll(die1, die2) {
    if (die1 < 1 || die1 > 6 || die2 < 1 || die2 > 6) {
      throw new Error(`Invalid dice values: [${die1}, ${die2}]`);
    }
    this.customQueue.push([die1, die2]);
  }
  /**
   * 清空预设骰子队列
   */
  clearQueue() {
    this.customQueue = [];
  }
};

// packages/core/dist/engine/MonopolyEngine.js
var MonopolyEngine = class {
  config;
  diceRoller;
  cardDeck;
  players = [];
  tiles = [];
  currentPlayerIndex = 0;
  currentRound = 1;
  turnPhase = "GAME_NOT_STARTED";
  freeParkingPoolAmount = 0;
  lastRollResult = null;
  consecutiveDoubles = 0;
  mustRollAgain = false;
  winner = null;
  winnerTeamId = null;
  // 阶段二新增状态：公开拍卖与债务清算（含债务清算队列）
  auctionState = null;
  pendingDebt = null;
  debtQueue = [];
  pendingMoveAfterDebtClear = null;
  // 阶段四新增状态：自由交易提议与回合资产历史
  activeTrade = null;
  assetHistory = [];
  eventSeq = 0;
  listeners = [];
  eventHistory = [];
  constructor(players, config = {}, customRng) {
    if (players.length < 2 || players.length > 4) {
      throw new Error(`Player count must be between 2 and 4. Given: ${players.length}`);
    }
    if (config.playerCount !== void 0 && config.playerCount !== players.length) {
      throw new Error(`Config playerCount (${config.playerCount}) does not match players array length (${players.length})`);
    }
    this.config = { ...DEFAULT_GAME_CONFIG, ...config, playerCount: players.length };
    if (this.config.gameMode === "TEAM_2V2") {
      if (players.length !== 4)
        throw new Error("2v2 \u6A21\u5F0F\u5FC5\u987B\u6070\u597D\u6709 4 \u540D\u73A9\u5BB6");
      const teams = players.map((p, index) => p.teamId ?? (index % 2 === 0 ? "A" : "B"));
      if (teams.filter((id) => id === "A").length !== 2 || teams.filter((id) => id === "B").length !== 2) {
        throw new Error("2v2 \u6A21\u5F0F\u5FC5\u987B\u5206\u4E3A A\u3001B \u4E24\u961F\uFF0C\u6BCF\u961F 2 \u4EBA");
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
  initBoardTiles() {
    this.tiles = BOARD_TILES.map((t) => ({
      id: t.id,
      ownerId: null,
      houses: 0,
      isMortgaged: false
    }));
  }
  /**
   * 初始化所有参赛玩家状态
   */
  initPlayers(players) {
    const defaultColors = ["#E53935", "#1E88E5", "#43A047", "#FB8C00", "#8E24AA", "#00ACC1"];
    this.players = players.map((p, index) => ({
      id: p.id,
      name: p.name,
      isAI: !!p.isAI,
      teamId: this.config.gameMode === "TEAM_2V2" ? p.teamId ?? (index % 2 === 0 ? "A" : "B") : void 0,
      cash: this.config.startingCash,
      position: 0,
      inJail: false,
      jailTurns: 0,
      getOutOfJailCards: 0,
      heldJailCards: [],
      properties: [],
      isBankrupt: false,
      bankruptTo: null,
      color: p.color || defaultColors[index % defaultColors.length]
    }));
  }
  // ==========================================
  // 事件与监听体系 (Event System)
  // ==========================================
  on(listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }
  emit(type, message, data, subjectPlayerId) {
    const explicitPlayerId = subjectPlayerId || (typeof data?.debtorId === "string" ? data.debtorId : typeof data?.playerId === "string" ? data.playerId : this.getCurrentPlayer()?.id);
    const event = {
      seq: ++this.eventSeq,
      type,
      playerId: explicitPlayerId,
      message,
      data,
      timestamp: Date.now()
    };
    this.eventHistory.push(event);
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (err) {
        console.error("Error in event listener:", err);
      }
    }
  }
  getEventHistory() {
    return this.eventHistory;
  }
  // ==========================================
  // 游戏启动与生命周期 (Lifecycle)
  // ==========================================
  /**
   * 启动游戏
   */
  start() {
    if (this.turnPhase !== "GAME_NOT_STARTED") {
      throw new Error(`Game already started, current phase: ${this.turnPhase}`);
    }
    this.currentPlayerIndex = 0;
    this.currentRound = 1;
    this.turnPhase = "TURN_START";
    this.consecutiveDoubles = 0;
    this.mustRollAgain = false;
    this.recordAssetSnapshot();
    this.emit("GAME_START", "\u300A\u5927\u5BCC\u7FC1\xB7\u4E16\u754C\u4E4B\u65C5\u300B\u6B63\u5F0F\u5F00\u5C40\uFF01", {
      playerCount: this.players.length,
      startingCash: this.config.startingCash,
      victoryCondition: this.config.victoryCondition
    });
    const firstPlayer = this.getCurrentPlayer();
    this.emit("TURN_START", `\u7B2C ${this.currentRound} \u8F6E\u5F00\u59CB\uFF0C\u8F6E\u5230\u73A9\u5BB6\u3010${firstPlayer.name}\u3011\u884C\u52A8\u3002`, {
      round: this.currentRound,
      playerId: firstPlayer.id,
      inJail: firstPlayer.inJail
    });
  }
  // ==========================================
  // 核心回合操作：掷骰、移动、落点结算
  // ==========================================
  /**
   * 投掷骰子
   */
  rollDice() {
    const player = this.getCurrentPlayer();
    if (this.turnPhase !== "TURN_START" && !(this.turnPhase === "ACTIONS_ALLOWED" && this.mustRollAgain)) {
      throw new Error(`Cannot roll dice during phase: ${this.turnPhase}`);
    }
    const roll = this.diceRoller.roll(this.consecutiveDoubles);
    this.lastRollResult = roll;
    this.turnPhase = "DICE_ROLLED";
    this.emit("DICE_ROLLED", `\u3010${player.name}\u3011\u63B7\u51FA\u4E86 [${roll.die1}] \u548C [${roll.die2}]\uFF0C\u603B\u548C ${roll.total} \u70B9${roll.isDoubles ? "\uFF08\u53CC\u6570\uFF01\uFF09" : ""}\u3002`, {
      roll,
      playerId: player.id
    });
    if (player.inJail) {
      this.handleJailDiceRoll(player, roll);
      return roll;
    }
    if (roll.isDoubles) {
      this.consecutiveDoubles = roll.consecutiveDoubles;
      if (this.consecutiveDoubles >= 3) {
        this.emit("SENT_TO_JAIL", `\u3010${player.name}\u3011\u8FDE\u7EED 3 \u6B21\u63B7\u51FA\u53CC\u6570\u8D85\u901F\uFF0C\u76F4\u63A5\u88AB\u902E\u6355\u9001\u5165\u76D1\u72F1\uFF01`, {
          reason: "TRIPLE_DOUBLES"
        });
        this.sendPlayerToJail(player);
        this.consecutiveDoubles = 0;
        this.mustRollAgain = false;
        this.turnPhase = "ACTIONS_ALLOWED";
        return roll;
      }
      this.mustRollAgain = true;
    } else {
      this.consecutiveDoubles = 0;
      this.mustRollAgain = false;
    }
    this.executePlayerMove(player, roll.total, roll.total);
    return roll;
  }
  /**
   * 处理在狱中的掷骰逻辑
   */
  handleJailDiceRoll(player, roll) {
    if (roll.isDoubles) {
      player.inJail = false;
      player.jailTurns = 0;
      this.consecutiveDoubles = 0;
      this.mustRollAgain = false;
      this.emit("OUT_OF_JAIL", `\u3010${player.name}\u3011\u63B7\u51FA\u53CC\u6570 [${roll.die1}, ${roll.die2}]\uFF0C\u6210\u529F\u514D\u8D39\u51FA\u72F1\uFF01`, {
        reason: "DOUBLES_ROLLED"
      });
      this.executePlayerMove(player, roll.total, roll.total);
    } else {
      player.jailTurns += 1;
      this.mustRollAgain = false;
      if (player.jailTurns >= 3) {
        this.emit("OUT_OF_JAIL", `\u3010${player.name}\u3011\u5DF2\u5728\u72F1\u4E2D 3 \u56DE\u5408\uFF0C\u5F3A\u5236\u652F\u4ED8\u4FDD\u91CA\u91D1 ${this.config.bailCost} \u51FA\u72F1\u3002`, {
          reason: "FORCED_BAIL_AFTER_3_TURNS",
          bailCost: this.config.bailCost
        });
        player.inJail = false;
        player.jailTurns = 0;
        this.pendingMoveAfterDebtClear = {
          playerId: player.id,
          steps: roll.total,
          diceSum: roll.total
        };
        this.chargePlayerMoney(player, this.config.bailCost, "BANK", "BAIL");
        if (!player.isBankrupt && this.turnPhase !== "BANKRUPTCY_CLEARING") {
          this.pendingMoveAfterDebtClear = null;
          this.executePlayerMove(player, roll.total, roll.total);
        }
      } else {
        this.emit("SENT_TO_JAIL", `\u3010${player.name}\u3011\u672A\u63B7\u51FA\u53CC\u6570\uFF0C\u7EE7\u7EED\u5728\u76D1\u72F1\u670D\u5211\uFF08\u7B2C ${player.jailTurns}/3 \u56DE\u5408\uFF09\u3002`, {
          jailTurns: player.jailTurns
        });
        this.turnPhase = "ACTIONS_ALLOWED";
      }
    }
  }
  /**
   * 监狱中自愿支付保释金出狱
   */
  payBail() {
    const player = this.getCurrentPlayer();
    if (!player.inJail) {
      throw new Error(`Player ${player.name} is not in jail.`);
    }
    if (this.turnPhase !== "TURN_START") {
      throw new Error(`Can only pay bail at TURN_START phase.`);
    }
    if (player.cash < this.config.bailCost) {
      this.emit("JAIL_PAY_FAILED", `\u3010${player.name}\u3011\u8D44\u91D1\u4E0D\u8DB3\uFF0C\u65E0\u6CD5\u652F\u4ED8\u4FDD\u91CA\u91D1 ${this.config.bailCost}\u3002`);
      return false;
    }
    this.chargePlayerMoney(player, this.config.bailCost, "BANK", "BAIL");
    player.inJail = false;
    player.jailTurns = 0;
    this.emit("OUT_OF_JAIL", `\u3010${player.name}\u3011\u652F\u4ED8\u4FDD\u91CA\u91D1 ${this.config.bailCost}\uFF0C\u91CD\u83B7\u81EA\u7531\uFF01`, {
      reason: "PAID_BAIL",
      cost: this.config.bailCost
    });
    return true;
  }
  /**
   * 监狱中使用“出狱许可证”免罪出狱
   */
  useGetOutOfJailCard() {
    const player = this.getCurrentPlayer();
    if (!player.inJail) {
      throw new Error(`Player ${player.name} is not in jail.`);
    }
    if (this.turnPhase !== "TURN_START") {
      throw new Error(`Can only use Get Out Of Jail Card at TURN_START phase.`);
    }
    if (!player.heldJailCards) {
      player.heldJailCards = [];
    }
    let returnedCard;
    if (player.heldJailCards.length > 0) {
      returnedCard = player.heldJailCards.pop();
    } else if (player.getOutOfJailCards > 0) {
      returnedCard = {
        id: "chance_jail_free",
        deck: "CHANCE",
        title: "\u51FA\u72F1\u8BB8\u53EF\u8BC1",
        description: "\u5F52\u8FD8\u4F7F\u7528\u8FC7\u7684\u51FA\u72F1\u8BB8\u53EF\u8BC1\u3002",
        action: "GET_OUT_OF_JAIL_FREE"
      };
    } else {
      throw new Error(`Player ${player.name} does not hold a Get Out Of Jail Free card.`);
    }
    player.getOutOfJailCards = player.heldJailCards.length;
    player.inJail = false;
    player.jailTurns = 0;
    this.cardDeck.returnCard(returnedCard);
    this.emit("OUT_OF_JAIL", `\u3010${player.name}\u3011\u4F7F\u7528\u4E86\u3010\u51FA\u72F1\u8BB8\u53EF\u8BC1\u3011\uFF0C\u7ACB\u5373\u65E0\u7F6A\u91CA\u653E\uFF01`, {
      reason: "USED_CARD"
    });
    return true;
  }
  /**
   * 执行玩家棋子在棋盘上的顺时针移动
   */
  executePlayerMove(player, steps, diceSum) {
    this.turnPhase = "MOVING";
    const oldPos = player.position;
    const newPos = (oldPos + steps) % 40;
    const passedGo = oldPos + steps >= 40;
    player.position = newPos;
    this.emit("PLAYER_MOVE", `\u3010${player.name}\u3011\u524D\u8FDB\u4E86 ${steps} \u683C\uFF0C\u4ECE [${oldPos}] \u79FB\u52A8\u5230 [${newPos}: ${getTile(newPos).name}]\u3002`, {
      playerId: player.id,
      from: oldPos,
      to: newPos,
      steps,
      passedGo
    });
    if (passedGo) {
      let salary = this.config.salaryAmount;
      const isExactGoLanding = newPos === 0;
      if (isExactGoLanding && this.config.doubleSalaryOnGo) {
        salary *= 2;
        this.emit("PASS_GO", `\u3010${player.name}\u3011\u7CBE\u51C6\u505C\u7559\u5728\u8D77\u70B9(GO)\uFF01\u89E6\u53D1\u623F\u89C4\u5956\u52B1\uFF0C\u9886\u53D6\u53CC\u500D\u85AA\u6C34 ${salary}\uFF01`, {
          salary,
          exactLanding: true
        });
      } else {
        this.emit("PASS_GO", `\u3010${player.name}\u3011\u987A\u65F6\u9488\u7ECF\u8FC7\u8D77\u70B9(GO)\uFF0C\u9886\u53D6\u5B9A\u671F\u85AA\u8D44 ${salary}\u3002`, {
          salary,
          exactLanding: false
        });
      }
      player.cash += salary;
    }
    this.resolveTileLanding(player, newPos, diceSum);
  }
  /**
   * 结算地块落点效果
   */
  resolveTileLanding(player, tileId, diceSum) {
    this.turnPhase = "RESOLVING_TILE";
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    this.emit("LAND_ON_TILE", `\u3010${player.name}\u3011\u505C\u7559\u5728\u3010${tileDef.name}\u3011(${tileDef.nameEn})\u3002`, {
      tileId,
      tileType: tileDef.type
    });
    switch (tileDef.type) {
      case "GO": {
        this.turnPhase = "ACTIONS_ALLOWED";
        break;
      }
      case "PROPERTY":
      case "AIRPORT":
      case "UTILITY": {
        if (tileRuntime.ownerId === null) {
          this.turnPhase = "AWAITING_BUY_DECISION";
          this.emit("LAND_ON_TILE", `\u5730\u5757\u3010${tileDef.name}\u3011\u76EE\u524D\u65E0\u4E3B\uFF0C\u552E\u4EF7 ${tileDef.price}\u3002\u7B49\u5F85\u3010${player.name}\u3011\u51B3\u5B9A\u662F\u5426\u8D2D\u4E70\u3002`, {
            tileId,
            price: tileDef.price,
            canAfford: player.cash >= (tileDef.price ?? 0)
          });
        } else if (tileRuntime.ownerId === player.id || this.areTeammates(player.id, tileRuntime.ownerId)) {
          const owner = this.getPlayer(tileRuntime.ownerId);
          const teammateLanding = owner.id !== player.id;
          this.emit("LAND_ON_TILE", teammateLanding ? `\u3010${player.name}\u3011\u5230\u8FBE\u961F\u53CB\u3010${owner.name}\u3011\u7684\u5730\u4EA7\u3010${tileDef.name}\u3011\uFF0C\u961F\u53CB\u4E4B\u95F4\u514D\u6536\u79DF\u91D1\u3002` : `\u3010${player.name}\u3011\u56DE\u5230\u540D\u4E0B\u4EA7\u4E1A\u3010${tileDef.name}\u3011\u3002`, {
            tileId,
            ownerId: owner.id,
            teammateLanding
          });
          if (tileDef.type === "PROPERTY") {
            this.tryAutoBuildOnLanding(player, tileId);
          }
          this.turnPhase = "ACTIONS_ALLOWED";
        } else {
          this.handleRentPayment(player, tileRuntime, tileDef, diceSum);
          if (!this.pendingDebt && !this.isGameOver() && !player.isBankrupt) {
            this.turnPhase = "ACTIONS_ALLOWED";
          }
        }
        break;
      }
      case "TAX": {
        const tax = tileDef.taxAmount ?? 0;
        this.emit("TAX_PAID", `\u3010${player.name}\u3011\u7F34\u7EB3\u3010${tileDef.name}\u3011${tax}\u3002`, {
          tax,
          tileId
        });
        this.chargePlayerMoney(player, tax, "BANK", "TAX");
        if (!this.pendingDebt && !this.isGameOver() && !player.isBankrupt) {
          this.turnPhase = "ACTIONS_ALLOWED";
        }
        break;
      }
      case "FREE_PARKING": {
        if (this.config.freeParkingPool && this.freeParkingPoolAmount > 0) {
          const bonus = this.freeParkingPoolAmount;
          this.freeParkingPoolAmount = 0;
          player.cash += bonus;
          this.emit("FREE_PARKING_COLLECTED", `\u{1F389}\u3010${player.name}\u3011\u505C\u7559\u5728\u514D\u8D39\u505C\u8F66\u573A\uFF0C\u8D62\u5F97\u7D2F\u79EF\u5956\u6C60\u5168\u90E8\u5956\u91D1 ${bonus}\uFF01`, {
            bonus
          });
        } else {
          this.emit("LAND_ON_TILE", `\u3010${player.name}\u3011\u5728\u514D\u8D39\u505C\u8F66\u573A\u4F11\u606F\uFF0C\u6682\u65E0\u4E8B\u4EF6\u53D1\u751F\u3002`);
        }
        this.turnPhase = "ACTIONS_ALLOWED";
        break;
      }
      case "GO_TO_JAIL": {
        this.emit("SENT_TO_JAIL", `\u3010${player.name}\u3011\u8E29\u4E2D\u3010\u524D\u5F80\u76D1\u72F1\u3011\uFF0C\u7ACB\u5373\u88AB\u62BC\u9001\u8FDB\u76D1\u72F1\uFF01`, {
          reason: "LAND_ON_GO_TO_JAIL_TILE"
        });
        this.sendPlayerToJail(player);
        this.consecutiveDoubles = 0;
        this.mustRollAgain = false;
        this.turnPhase = "ACTIONS_ALLOWED";
        break;
      }
      case "JAIL": {
        this.emit("LAND_ON_TILE", `\u3010${player.name}\u3011\u8DEF\u8FC7\u76D1\u72F1\u63A2\u671B\u670B\u53CB\uFF08\u63A2\u76D1\u533A\u65E0\u4E8B\u53D1\u751F\uFF09\u3002`);
        this.turnPhase = "ACTIONS_ALLOWED";
        break;
      }
      case "CHANCE":
      case "CHEST": {
        const cardDeckType = tileDef.type === "CHANCE" ? "CHANCE" : "COMMUNITY_CHEST";
        const card = this.cardDeck.drawCard(cardDeckType);
        this.turnPhase = "CARD_DRAWN";
        this.emit("CARD_DRAWN", `\u3010${player.name}\u3011\u62BD\u53D6\u4E86\u3010${card.title}\u3011\uFF1A${card.description}`, {
          card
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
  buyProperty() {
    const player = this.getCurrentPlayer();
    if (this.turnPhase !== "AWAITING_BUY_DECISION") {
      throw new Error(`Cannot buy property during phase: ${this.turnPhase}`);
    }
    const tileDef = getTile(player.position);
    const tileRuntime = this.tiles[player.position];
    const price = tileDef.price ?? 0;
    if (tileRuntime.ownerId !== null) {
      throw new Error(`Tile ${tileDef.name} is already owned by ${tileRuntime.ownerId}`);
    }
    if (player.cash < price) {
      this.emit("PROPERTY_BOUGHT", `\u3010${player.name}\u3011\u8D44\u91D1\u4E0D\u8DB3\uFF08\u9700 ${price}\uFF0C\u73B0\u6709 ${player.cash}\uFF09\uFF0C\u65E0\u6CD5\u76F4\u63A5\u6309\u6807\u4EF7\u8D2D\u4E70\u3010${tileDef.name}\u3011\u3002`, {
        success: false
      });
      if (this.config.mandatoryAuction) {
        this.startAuction(player.position);
      } else {
        this.turnPhase = "ACTIONS_ALLOWED";
      }
      return false;
    }
    player.cash -= price;
    tileRuntime.ownerId = player.id;
    player.properties.push(tileDef.id);
    this.emit("PROPERTY_BOUGHT", `\u3010${player.name}\u3011\u652F\u4ED8 ${price}\uFF0C\u6210\u529F\u4E70\u4E0B\u5730\u4EA7\u3010${tileDef.name}\u3011\uFF01`, {
      tileId: tileDef.id,
      price,
      success: true,
      remainingCash: player.cash
    });
    this.turnPhase = "ACTIONS_ALLOWED";
    return true;
  }
  /**
   * 当前玩家放弃以原价购买当前地块
   */
  passProperty() {
    const player = this.getCurrentPlayer();
    if (this.turnPhase !== "AWAITING_BUY_DECISION") {
      throw new Error(`Cannot pass property during phase: ${this.turnPhase}`);
    }
    const tileDef = getTile(player.position);
    this.emit("PROPERTY_PASSED", `\u3010${player.name}\u3011\u9009\u62E9\u653E\u5F03\u4EE5\u6807\u4EF7\u8D2D\u4E70\u3010${tileDef.name}\u3011\u3002`, {
      tileId: tileDef.id
    });
    if (this.config.mandatoryAuction) {
      this.startAuction(player.position);
    } else {
      this.turnPhase = "ACTIONS_ALLOWED";
    }
  }
  // ==========================================
  // 无主地公开拍卖系统 (Auction FSM)
  // ==========================================
  /**
   * 启动地块公开拍卖
   */
  startAuction(targetTileId) {
    const tileId = targetTileId !== void 0 ? targetTileId : this.getCurrentPlayer().position;
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    if (tileRuntime.ownerId !== null) {
      return { success: false, message: `\u5730\u5757\u3010${tileDef.name}\u3011\u5DF2\u6709\u4E3B\u4EBA\uFF0C\u65E0\u6CD5\u62CD\u5356` };
    }
    if (tileDef.type !== "PROPERTY" && tileDef.type !== "AIRPORT" && tileDef.type !== "UTILITY") {
      return { success: false, message: `\u5730\u5757\u3010${tileDef.name}\u3011\u4E0D\u53EF\u88AB\u4E70\u5356\u62CD\u5356` };
    }
    const activePlayers = this.getActivePlayers();
    if (activePlayers.length === 0) {
      return { success: false, message: "\u6CA1\u6709\u6709\u6548\u73A9\u5BB6\u53EF\u53C2\u4E0E\u7ADE\u62CD" };
    }
    const activeBidderIds = activePlayers.map((p) => p.id);
    const minIncrement = Math.max(5e4, Math.floor((tileDef.price ?? 1e5) * 0.1));
    const currentBidderId = this.getCurrentPlayer().id;
    this.auctionState = {
      tileId,
      highestBid: 0,
      highestBidderId: null,
      currentBidderId,
      activeBidderIds,
      minIncrement
    };
    this.turnPhase = "AUCTION";
    this.emit("AUCTION_START", `\u{1F4E2} \u5730\u4EA7\u3010${tileDef.name}\u3011\u8FDB\u5165\u516C\u5F00\u62CD\u5356\uFF01\u52A0\u4EF7\u9636\u68AF\u4E3A ${minIncrement}\u3002\u5F53\u524D\u8F6E\u5230\u3010${this.getPlayer(currentBidderId)?.name}\u3011\u53EB\u4EF7\u3002`, {
      tileId,
      tileName: tileDef.name,
      minIncrement,
      activeBidderIds,
      currentBidderId
    });
    return {
      success: true,
      message: `\u3010${tileDef.name}\u3011\u516C\u5F00\u62CD\u5356\u5F00\u59CB`,
      data: { ...this.auctionState }
    };
  }
  /**
   * 拍卖出价
   */
  bidAuction(amount) {
    if (this.turnPhase !== "AUCTION" || !this.auctionState) {
      return { success: false, message: "\u5F53\u524D\u5E76\u672A\u5904\u4E8E\u62CD\u5356\u9636\u6BB5" };
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      return { success: false, message: "\u7ADE\u62CD\u91D1\u989D\u5FC5\u987B\u4E3A\u6B63\u6574\u6570" };
    }
    const currentBidder = this.getPlayer(this.auctionState.currentBidderId);
    if (!currentBidder) {
      return { success: false, message: "\u5F53\u524D\u53EB\u4EF7\u73A9\u5BB6\u4E0D\u5B58\u5728" };
    }
    const minRequired = this.auctionState.highestBid === 0 ? this.auctionState.minIncrement : this.auctionState.highestBid + this.auctionState.minIncrement;
    if (amount < minRequired) {
      return { success: false, message: `\u51FA\u4EF7\u8FC7\u4F4E\uFF0C\u5F53\u524D\u6700\u4F4E\u9700\u51FA\u4EF7 ${minRequired}` };
    }
    if (currentBidder.cash < amount) {
      return {
        success: false,
        message: `\u73A9\u5BB6\u3010${currentBidder.name}\u3011\u8D44\u91D1\u4E0D\u8DB3\uFF08\u9700 ${amount}\uFF0C\u73B0\u6709 ${currentBidder.cash}\uFF09`
      };
    }
    this.auctionState.highestBid = amount;
    this.auctionState.highestBidderId = currentBidder.id;
    const tileDef = getTile(this.auctionState.tileId);
    this.emit("AUCTION_BID", `\u{1F3F7}\uFE0F\u3010${currentBidder.name}\u3011\u51FA\u4EF7 ${amount} \u7ADE\u62CD\u3010${tileDef.name}\u3011\uFF01`, {
      tileId: tileDef.id,
      bidderId: currentBidder.id,
      bidderName: currentBidder.name,
      amount
    });
    if (this.auctionState.activeBidderIds.length === 1 && this.auctionState.activeBidderIds[0] === currentBidder.id) {
      this.concludeAuction();
      return { success: true, message: `\u51FA\u4EF7\u6210\u529F\uFF0C\u3010${currentBidder.name}\u3011\u4EE5 ${amount} \u6210\u4E3A\u6700\u7EC8\u5F97\u6807\u8005\uFF01` };
    }
    this.advanceAuctionBidder();
    return { success: true, message: `\u51FA\u4EF7\u6210\u529F\uFF0C\u5F53\u524D\u6700\u9AD8\u51FA\u4EF7 ${amount}` };
  }
  /**
   * 拍卖放弃叫价（弃权）
   */
  passAuction() {
    if (this.turnPhase !== "AUCTION" || !this.auctionState) {
      return { success: false, message: "\u5F53\u524D\u5E76\u672A\u5904\u4E8E\u62CD\u5356\u9636\u6BB5" };
    }
    const currentBidder = this.getPlayer(this.auctionState.currentBidderId);
    const tileDef = getTile(this.auctionState.tileId);
    this.emit("AUCTION_PASS", `\u{1F3F3}\uFE0F\u3010${currentBidder?.name ?? "\u73A9\u5BB6"}\u3011\u653E\u5F03\u5BF9\u3010${tileDef.name}\u3011\u7684\u7ADE\u4EF7\u3002`, {
      playerId: this.auctionState.currentBidderId,
      tileId: tileDef.id
    });
    const passedBidderId = this.auctionState.currentBidderId;
    this.auctionState.activeBidderIds = this.auctionState.activeBidderIds.filter((id) => id !== passedBidderId);
    if (this.auctionState.highestBidderId === passedBidderId) {
      this.auctionState.highestBidderId = null;
      this.auctionState.highestBid = 0;
    }
    if (this.auctionState.activeBidderIds.length === 0) {
      this.concludeAuction();
      return { success: true, message: "\u5168\u5458\u5F03\u6743\uFF0C\u62CD\u5356\u7ED3\u675F" };
    }
    if (this.auctionState.activeBidderIds.length === 1 && this.auctionState.highestBidderId !== null) {
      if (this.auctionState.activeBidderIds[0] === this.auctionState.highestBidderId) {
        this.concludeAuction();
        return { success: true, message: "\u7ADE\u62CD\u7ED3\u675F\uFF0C\u4EA7\u751F\u5F97\u6807\u8005" };
      }
    }
    this.advanceAuctionBidder();
    return { success: true, message: "\u5F03\u6743\u6210\u529F\uFF0C\u8F6E\u5230\u4E0B\u4E00\u4F4D\u51FA\u4EF7\u8005" };
  }
  advanceAuctionBidder() {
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
  concludeAuction() {
    if (!this.auctionState)
      return;
    const tileDef = getTile(this.auctionState.tileId);
    const tileRuntime = this.tiles[this.auctionState.tileId];
    const winnerId = this.auctionState.highestBidderId;
    const isWinnerActive = winnerId !== null && this.auctionState.activeBidderIds.includes(winnerId);
    if (winnerId && this.auctionState.highestBid > 0 && isWinnerActive) {
      const winner = this.getPlayer(winnerId);
      winner.cash -= this.auctionState.highestBid;
      tileRuntime.ownerId = winner.id;
      winner.properties.push(tileDef.id);
      this.emit("AUCTION_CONCLUDED", `\u{1F528} \u62CD\u5356\u843D\u69CC\u6210\u4EA4\uFF01\u5730\u4EA7\u3010${tileDef.name}\u3011\u7531\u3010${winner.name}\u3011\u4EE5 ${this.auctionState.highestBid} \u6210\u529F\u62CD\u5F97\uFF01`, {
        tileId: tileDef.id,
        winnerId: winner.id,
        winnerName: winner.name,
        finalPrice: this.auctionState.highestBid,
        isSold: true
      });
    } else {
      this.emit("AUCTION_CONCLUDED", `\u{1F528} \u5730\u4EA7\u3010${tileDef.name}\u3011\u56E0\u5168\u5458\u5F03\u6743\u6D41\u62CD\uFF0C\u4F9D\u7136\u4E3A\u65E0\u4E3B\u5730\u4EA7\u3002`, {
        tileId: tileDef.id,
        isSold: false
      });
    }
    this.auctionState = null;
    this.turnPhase = "ACTIONS_ALLOWED";
  }
  // ==========================================
  // 租金试算与支付
  // ==========================================
  /**
   * 结算他人地块租金
   */
  handleRentPayment(payer, tileRuntime, tileDef, diceSum) {
    const owner = this.getPlayer(tileRuntime.ownerId);
    if (!owner || owner.isBankrupt) {
      return;
    }
    if (tileRuntime.isMortgaged) {
      this.emit("RENT_PAID", `\u5730\u5757\u3010${tileDef.name}\u3011\u5DF2\u88AB\u62B5\u62BC\uFF0C\u514D\u6536\u79DF\u91D1\uFF01`, {
        rent: 0,
        isMortgaged: true
      });
      return;
    }
    if (owner.inJail && !this.config.jailRentCollection) {
      this.emit("RENT_PAID", `\u5730\u4E3B\u3010${owner.name}\u3011\u6B63\u5728\u670D\u5211\u4E2D\uFF0C\u4F9D\u6CD5\u65E0\u6CD5\u6536\u53D6\u3010${tileDef.name}\u3011\u7684\u79DF\u91D1\uFF01`, {
        rent: 0,
        ownerInJail: true
      });
      return;
    }
    const rentCalc = this.calculateRent(tileDef.id, diceSum);
    const rent = rentCalc.finalRent;
    this.emit("RENT_PAID", `\u3010${payer.name}\u3011\u5411\u5730\u4E3B\u3010${owner.name}\u3011\u652F\u4ED8\u3010${tileDef.name}\u3011\u79DF\u91D1 ${rent}\uFF08${rentCalc.multiplierReason}\uFF09\u3002`, {
      tileId: tileDef.id,
      ownerId: owner.id,
      payerId: payer.id,
      rent,
      calcDetails: rentCalc
    });
    this.chargePlayerMoney(payer, rent, owner.id, "RENT");
  }
  /**
   * 精确试算指定地块的租金（含同色组翻倍加成与阶梯房屋计算）
   */
  calculateRent(tileId, diceSum = 7) {
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    if (!tileRuntime.ownerId) {
      return { baseRent: 0, finalRent: 0, isFullColorSet: false, multiplierReason: "\u65E0\u4E3B\u5730\u65E0\u79DF\u91D1" };
    }
    if (tileRuntime.isMortgaged)
      return { baseRent: 0, finalRent: 0, isFullColorSet: false, multiplierReason: "\u5730\u4EA7\u5DF2\u62B5\u62BC\uFF0C\u6682\u505C\u6536\u79DF" };
    const owner = this.getPlayer(tileRuntime.ownerId);
    if (!owner) {
      return { baseRent: 0, finalRent: 0, isFullColorSet: false, multiplierReason: "\u62E5\u6709\u8005\u4E0D\u5B58\u5728" };
    }
    if (tileDef.type === "PROPERTY") {
      const baseRent = tileDef.rentTiers ? tileDef.rentTiers[0] : 0;
      const houses = tileRuntime.houses;
      const colorGroup = tileDef.colorGroup;
      const groupTiles = getColorGroupTiles(colorGroup);
      const isFullColorSet = groupTiles.every((t) => this.tiles[t.id].ownerId === owner.id);
      const hasMortgagedInGroup = groupTiles.some((t) => this.tiles[t.id].isMortgaged);
      if (houses === 0) {
        if (isFullColorSet && !hasMortgagedInGroup) {
          return {
            baseRent,
            finalRent: baseRent * 2,
            isFullColorSet: true,
            multiplierReason: "\u540C\u8272\u7EC4\u5168\u5957\u96C6\u9F50\uFF08\u7A7A\u5730\u79DF\u91D1\u7FFB\u500D\uFF09"
          };
        }
        return {
          baseRent,
          finalRent: baseRent,
          isFullColorSet,
          multiplierReason: isFullColorSet && hasMortgagedInGroup ? "\u540C\u8272\u7EC4\u6709\u62B5\u62BC\u5730\u5757\uFF08\u6309\u5355\u683C\u7A7A\u5730\u57FA\u7840\u79DF\u91D1\uFF09" : "\u5355\u683C\u7A7A\u5730\u57FA\u7840\u79DF\u91D1"
        };
      } else {
        const houseRent = tileDef.rentTiers[houses];
        const label = houses === 5 ? "\u5730\u6807\u5927\u53A6" : `${houses}\u680B\u623F\u5C4B`;
        return {
          baseRent,
          finalRent: houseRent,
          isFullColorSet,
          multiplierReason: `${label}\u9636\u68AF\u79DF\u91D1`
        };
      }
    }
    if (tileDef.type === "AIRPORT") {
      const airportTiles = [5, 15, 25, 35];
      const count = airportTiles.filter((id) => this.tiles[id].ownerId === owner.id).length;
      const rent = AIRPORT_RENTS[Math.max(0, count - 1)] ?? AIRPORT_RENTS[0];
      return {
        baseRent: AIRPORT_RENTS[0],
        finalRent: rent,
        isFullColorSet: count === 4,
        multiplierReason: `\u62E5\u6709 ${count} \u5EA7\u706B\u8F66\u7AD9`
      };
    }
    if (tileDef.type === "UTILITY") {
      const utilityTiles = [12, 28];
      const count = utilityTiles.filter((id) => this.tiles[id].ownerId === owner.id).length;
      const multiplier = count === 2 ? UTILITY_MULTIPLIERS.both : UTILITY_MULTIPLIERS.single;
      const rent = diceSum * multiplier;
      return {
        baseRent: diceSum * UTILITY_MULTIPLIERS.single,
        finalRent: rent,
        isFullColorSet: count === 2,
        multiplierReason: `\u62E5\u6709 ${count} \u5904\u516C\u5171\u8BBE\u65BD\uFF08${diceSum} \u70B9 \xD7 ${multiplier}\uFF09`
      };
    }
    return { baseRent: 0, finalRent: 0, isFullColorSet: false, multiplierReason: "\u975E\u5730\u4EA7\u683C" };
  }
  // ==========================================
  // 全套同色判定与均匀建造/变卖机制 (Even Building)
  // ==========================================
  /**
   * 检查指定玩家是否集齐某一颜色组所有地契且无抵押
   */
  isColorGroupFullyOwnedAndUnmortgaged(playerId, colorGroup) {
    const groupTiles = getColorGroupTiles(colorGroup);
    return groupTiles.every((tile) => this.tiles[tile.id].ownerId === playerId && !this.tiles[tile.id].isMortgaged);
  }
  /**
   * 统计全场当前已建造的普通房屋总数（1~4栋）
   */
  getTotalBuiltHouses() {
    return this.tiles.reduce((acc, t) => {
      return acc + (t.houses >= 1 && t.houses <= 4 ? t.houses : 0);
    }, 0);
  }
  /**
   * 统计全场当前已建造的地标大厦总数（第5级）
   */
  getTotalBuiltLandmarks() {
    return this.tiles.reduce((acc, t) => {
      return acc + (t.houses === 5 ? 1 : 0);
    }, 0);
  }
  /**
   * 校验是否可以在指定城市地产上加盖一栋房屋或升级为地标大厦
   */
  canBuildHouse(playerId, tileId) {
    const player = this.getPlayer(playerId);
    if (!player || player.isBankrupt) {
      return { success: false, message: "\u73A9\u5BB6\u4E0D\u5B58\u5728\u6216\u5DF2\u7834\u4EA7" };
    }
    if (this.turnPhase !== "ACTIONS_ALLOWED" && this.turnPhase !== "TURN_START") {
      return { success: false, message: `\u5F53\u524D\u9636\u6BB5 [${this.turnPhase}] \u4E0D\u5141\u8BB8\u8FDB\u884C\u623F\u4EA7\u52A0\u76D6` };
    }
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    if (tileDef.type !== "PROPERTY" || !tileDef.colorGroup) {
      return { success: false, message: "\u53EA\u6709\u4E16\u754C\u57CE\u5E02\u5730\u4EA7\u53EF\u4EE5\u5EFA\u9020\u623F\u5C4B" };
    }
    if (tileRuntime.ownerId !== playerId) {
      return { success: false, message: `\u8BE5\u5730\u4EA7\u4E0D\u5C5E\u4E8E\u73A9\u5BB6\u3010${player.name}\u3011` };
    }
    if (tileRuntime.isMortgaged) {
      return { success: false, message: "\u5DF2\u62B5\u62BC\u7684\u5730\u4EA7\u65E0\u6CD5\u8FDB\u884C\u5EFA\u9020" };
    }
    const colorGroup = tileDef.colorGroup;
    const groupTiles = getColorGroupTiles(colorGroup);
    const isFullSet = groupTiles.every((t) => this.tiles[t.id].ownerId === playerId);
    if (!isFullSet) {
      return { success: false, message: "\u5FC5\u987B\u96C6\u9F50\u8BE5\u989C\u8272\u7EC4\u7684\u6240\u6709\u5730\u4EA7\u5730\u5951\u540E\u65B9\u53EF\u76D6\u623F" };
    }
    const hasMortgaged = groupTiles.some((t) => this.tiles[t.id].isMortgaged);
    if (hasMortgaged) {
      return { success: false, message: "\u8BE5\u989C\u8272\u7EC4\u5185\u5B58\u5728\u5DF2\u62B5\u62BC\u7684\u5730\u5951\uFF0C\u5FC5\u987B\u5148\u8D4E\u56DE\u89E3\u62B5\u62BC\u65B9\u53EF\u5EFA\u9020" };
    }
    if (tileRuntime.houses >= 5) {
      return { success: false, message: "\u8BE5\u5730\u4EA7\u5DF2\u8FBE\u5230\u6700\u9AD8\u7EA7\u522B\uFF08\u5730\u6807\u5927\u53A6\uFF09\uFF0C\u65E0\u6CD5\u7EE7\u7EED\u52A0\u76D6" };
    }
    if (tileRuntime.houses === 4) {
      if (this.getTotalBuiltLandmarks() >= 12) {
        return { success: false, message: "\u94F6\u884C\u5730\u6807\u5927\u53A6\u5E93\u5B58\u5DF2\u552E\u7F44\uFF08\u5168\u5C40\u4E0A\u9650 12 \u5EA7\uFF09\uFF0C\u6682\u65F6\u65E0\u6CD5\u5347\u7EA7" };
      }
    } else {
      if (this.getTotalBuiltHouses() >= 32) {
        return { success: false, message: "\u94F6\u884C\u623F\u5C4B\u5E93\u5B58\u5DF2\u552E\u7F44\uFF08\u5168\u5C40\u4E0A\u9650 32 \u680B\uFF09\uFF0C\u6682\u65F6\u65E0\u6CD5\u52A0\u76D6" };
      }
    }
    const minHousesInGroup = Math.min(...groupTiles.map((t) => this.tiles[t.id].houses));
    if (tileRuntime.houses > minHousesInGroup) {
      return {
        success: false,
        message: `\u8FDD\u53CD\u5747\u5300\u5EFA\u9020\u539F\u5219\uFF1A\u9700\u5148\u5C06\u540C\u8272\u7EC4\u5185\u5176\u4ED6\u623F\u5C4B\u8F83\u5C11\u7684\u5730\u5757\u52A0\u76D6\u81F3 ${tileRuntime.houses} \u680B`
      };
    }
    const cost = tileDef.houseCost ?? 0;
    if (player.cash < cost) {
      return { success: false, message: "\u73B0\u91D1\u4E0D\u8DB3\u4EE5\u652F\u4ED8\u5EFA\u9020\u8D39\u7528" };
    }
    return { success: true, message: "\u5141\u8BB8\u5EFA\u9020", data: { cost, nextLevel: tileRuntime.houses + 1 } };
  }
  /**
   * 落到自己城市地产时的免费自动加盖（需求 8：再次落到自己的地块上自动建造房子，不扣款）
   * @returns 是否成功加盖
   */
  tryAutoBuildOnLanding(player, tileId) {
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    if (!tileDef.colorGroup || tileRuntime.isMortgaged || tileRuntime.houses >= 5) {
      return false;
    }
    if (tileRuntime.houses === 4 ? this.getTotalBuiltLandmarks() >= 12 : this.getTotalBuiltHouses() >= 32) {
      return false;
    }
    tileRuntime.houses += 1;
    const isHotel = tileRuntime.houses === 5;
    const levelText = isHotel ? "\u5730\u6807\u5927\u53A6" : `${tileRuntime.houses} \u680B\u623F\u5C4B`;
    const owner = this.getPlayer(tileRuntime.ownerId);
    const teammateLanding = owner.id !== player.id;
    this.emit("HOUSE_BUILT", teammateLanding ? `\u{1F3E0}\u3010${player.name}\u3011\u8D70\u5230\u961F\u53CB\u3010${owner.name}\u3011\u7684\u5730\u4EA7\u3010${tileDef.name}\u3011\uFF0C\u5EFA\u7B51+1\uFF08\u5F53\u524D\uFF1A${levelText}\uFF09\u3002` : `\u{1F3E0}\u3010${player.name}\u3011\u56DE\u5230\u81EA\u5BB6\u5730\u4EA7\u3010${tileDef.name}\u3011\uFF0C\u5EFA\u7B51+1\uFF08\u5F53\u524D\uFF1A${levelText}\uFF09\u3002`, {
      playerId: player.id,
      ownerId: owner.id,
      teammateLanding,
      tileId,
      cost: 0,
      houses: tileRuntime.houses,
      isHotel,
      reason: "AUTO_ON_LAND",
      remainingCash: player.cash
    });
    return true;
  }
  /**
   * 在指定地产上加盖一栋房屋或升级为地标大厦
   */
  buildHouse(tileId) {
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
    const levelText = isHotel ? "\u5730\u6807\u5927\u53A6" : `${tileRuntime.houses} \u680B\u623F\u5C4B`;
    this.emit("HOUSE_BUILT", `\u{1F3D7}\uFE0F\u3010${player.name}\u3011\u5728\u3010${tileDef.name}\u3011\u652F\u4ED8 ${cost} \u52A0\u76D6\u6210\u529F\uFF0C\u73B0\u5DF2\u5347\u7EA7\u4E3A\u3010${levelText}\u3011\uFF01`, {
      playerId: player.id,
      tileId,
      cost,
      houses: tileRuntime.houses,
      isHotel,
      remainingCash: player.cash
    });
    return {
      success: true,
      message: `\u6210\u529F\u5728\u3010${tileDef.name}\u3011\u52A0\u76D6\u4E3A\u3010${levelText}\u3011`,
      data: { houses: tileRuntime.houses, cost, remainingCash: player.cash }
    };
  }
  /**
   * 校验是否可以拆除变卖一栋房屋
   */
  canSellHouse(playerId, tileId) {
    const player = this.getPlayer(playerId);
    if (!player || player.isBankrupt) {
      return { success: false, message: "\u73A9\u5BB6\u4E0D\u5B58\u5728\u6216\u5DF2\u7834\u4EA7" };
    }
    if (this.turnPhase !== "ACTIONS_ALLOWED" && this.turnPhase !== "TURN_START" && this.turnPhase !== "BANKRUPTCY_CLEARING" && this.turnPhase !== "AWAITING_BUY_DECISION") {
      return { success: false, message: `\u5F53\u524D\u9636\u6BB5 [${this.turnPhase}] \u4E0D\u5141\u8BB8\u53D8\u5356\u623F\u5C4B` };
    }
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    if (tileDef.type !== "PROPERTY" || !tileDef.colorGroup) {
      return { success: false, message: "\u53EA\u6709\u4E16\u754C\u57CE\u5E02\u5730\u4EA7\u53EF\u4EE5\u53D8\u5356\u623F\u5C4B" };
    }
    if (tileRuntime.ownerId !== playerId) {
      return { success: false, message: `\u8BE5\u5730\u4EA7\u4E0D\u5C5E\u4E8E\u73A9\u5BB6\u3010${player.name}\u3011` };
    }
    if (tileRuntime.isMortgaged)
      return { success: false, message: "\u62B5\u62BC\u671F\u95F4\u5EFA\u7B51\u51BB\u7ED3\uFF0C\u8D4E\u56DE\u540E\u624D\u80FD\u62C6\u5356" };
    if (tileRuntime.houses <= 0) {
      return { success: false, message: "\u8BE5\u5730\u4EA7\u4E0A\u6CA1\u6709\u53EF\u53D8\u5356\u7684\u623F\u5C4B\u6216\u5730\u6807\u5927\u53A6" };
    }
    const colorGroup = tileDef.colorGroup;
    const groupTiles = getColorGroupTiles(colorGroup);
    const maxHousesInGroup = Math.max(...groupTiles.filter((t) => this.tiles[t.id].ownerId === playerId).map((t) => this.tiles[t.id].houses));
    if (tileRuntime.houses < maxHousesInGroup) {
      return {
        success: false,
        message: `\u8FDD\u53CD\u5747\u5300\u62C6\u9664\u539F\u5219\uFF1A\u9700\u5148\u62C6\u9664\u540C\u8272\u7EC4\u5185\u623F\u5C4B\u8F83\u591A\uFF08${maxHousesInGroup} \u680B\uFF09\u7684\u5730\u5757`
      };
    }
    const refund = Math.floor((tileDef.houseCost ?? 0) / 2);
    return { success: true, message: "\u5141\u8BB8\u53D8\u5356\u62C6\u9664", data: { refund, remainingHouses: tileRuntime.houses - 1 } };
  }
  /**
   * 变卖指定地产上的一栋房屋（折价 50% 回收现金）
   */
  sellHouse(tileId) {
    const actingPlayer = this.turnPhase === "BANKRUPTCY_CLEARING" && this.pendingDebt ? this.getPlayer(this.pendingDebt.debtorId) : this.getCurrentPlayer();
    const check = this.canSellHouse(actingPlayer.id, tileId);
    if (!check.success) {
      return check;
    }
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    const refund = Math.floor((tileDef.houseCost ?? 0) / 2);
    tileRuntime.houses -= 1;
    actingPlayer.cash += refund;
    this.emit("HOUSE_SOLD", `\u{1F3DA}\uFE0F\u3010${actingPlayer.name}\u3011\u62C6\u9664\u53D8\u5356\u4E86\u3010${tileDef.name}\u3011\u7684\u4E00\u680B\u5EFA\u7B51\uFF0C\u6298\u73B0\u56DE\u6536\u8D44\u91D1 ${refund}\u3002\u73B0\u5B58\u623F\u5C4B\uFF1A${tileRuntime.houses}\u3002`, {
      playerId: actingPlayer.id,
      tileId,
      refund,
      remainingHouses: tileRuntime.houses,
      cash: actingPlayer.cash
    });
    return {
      success: true,
      message: `\u6210\u529F\u62C6\u9664\u53D8\u5356\u3010${tileDef.name}\u3011\u623F\u5C4B\uFF0C\u56DE\u6536 ${refund}`,
      data: { remainingHouses: tileRuntime.houses, refund, currentCash: actingPlayer.cash }
    };
  }
  // ==========================================
  // 地产抵押与解抵押机制 (Mortgage & Unmortgage)
  // ==========================================
  /**
   * 校验是否可以抵押指定地产
   */
  canMortgageProperty(playerId, tileId) {
    const player = this.getPlayer(playerId);
    if (!player || player.isBankrupt) {
      return { success: false, message: "\u73A9\u5BB6\u4E0D\u5B58\u5728\u6216\u5DF2\u7834\u4EA7" };
    }
    if (this.turnPhase !== "ACTIONS_ALLOWED" && this.turnPhase !== "TURN_START" && this.turnPhase !== "BANKRUPTCY_CLEARING" && this.turnPhase !== "AWAITING_BUY_DECISION") {
      return { success: false, message: `\u5F53\u524D\u9636\u6BB5 [${this.turnPhase}] \u4E0D\u5141\u8BB8\u8FDB\u884C\u62B5\u62BC\u64CD\u4F5C` };
    }
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    if (tileRuntime.ownerId !== playerId) {
      return { success: false, message: `\u8BE5\u5730\u4EA7\u4E0D\u5C5E\u4E8E\u73A9\u5BB6\u3010${player.name}\u3011` };
    }
    if (tileRuntime.isMortgaged) {
      return { success: false, message: "\u8BE5\u5730\u4EA7\u5DF2\u7ECF\u5904\u4E8E\u62B5\u62BC\u72B6\u6001\uFF0C\u65E0\u6CD5\u91CD\u590D\u62B5\u62BC" };
    }
    const mortgageValue = calculateMortgageValue(tileDef, tileRuntime.houses);
    return { success: true, message: "\u5141\u8BB8\u62B5\u62BC", data: { mortgageValue } };
  }
  /**
   * 抵押指定地块折现 50%
   */
  mortgageProperty(tileId) {
    const actingPlayer = this.turnPhase === "BANKRUPTCY_CLEARING" && this.pendingDebt ? this.getPlayer(this.pendingDebt.debtorId) : this.getCurrentPlayer();
    const check = this.canMortgageProperty(actingPlayer.id, tileId);
    if (!check.success) {
      return check;
    }
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    const mortgageValue = calculateMortgageValue(tileDef, tileRuntime.houses);
    tileRuntime.isMortgaged = true;
    tileRuntime.mortgagePrincipal = mortgageValue;
    actingPlayer.cash += mortgageValue;
    this.emit("PROPERTY_MORTGAGED", `\u{1F3E6}\u3010${actingPlayer.name}\u3011\u5C06\u5730\u4EA7\u3010${tileDef.name}\u3011\u62B5\u62BC\u7ED9\u94F6\u884C\uFF0C\u83B7\u5F97\u8D44\u91D1 ${mortgageValue}\uFF08\u62B5\u62BC\u671F\u95F4\u4E0D\u53EF\u6536\u79DF\uFF09\u3002`, {
      playerId: actingPlayer.id,
      tileId,
      mortgageValue,
      currentCash: actingPlayer.cash
    });
    return {
      success: true,
      message: `\u6210\u529F\u62B5\u62BC\u3010${tileDef.name}\u3011\uFF0C\u83B7\u5F97 ${mortgageValue}`,
      data: { tileId, mortgageValue, currentCash: actingPlayer.cash }
    };
  }
  /**
   * 校验是否可以解除抵押（赎回）
   */
  canUnmortgageProperty(playerId, tileId) {
    const player = this.getPlayer(playerId);
    if (!player || player.isBankrupt) {
      return { success: false, message: "\u73A9\u5BB6\u4E0D\u5B58\u5728\u6216\u5DF2\u7834\u4EA7" };
    }
    if (this.turnPhase !== "ACTIONS_ALLOWED" && this.turnPhase !== "TURN_START") {
      return { success: false, message: `\u5F53\u524D\u9636\u6BB5 [${this.turnPhase}] \u4E0D\u5141\u8BB8\u8FDB\u884C\u8D4E\u56DE\u64CD\u4F5C` };
    }
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    if (tileRuntime.ownerId !== playerId) {
      return { success: false, message: `\u8BE5\u5730\u4EA7\u4E0D\u5C5E\u4E8E\u73A9\u5BB6\u3010${player.name}\u3011` };
    }
    if (!tileRuntime.isMortgaged) {
      return { success: false, message: "\u8BE5\u5730\u4EA7\u672A\u5904\u4E8E\u62B5\u62BC\u72B6\u6001" };
    }
    const principal = getMortgagePrincipal(tileDef, tileRuntime);
    const cost = calculateUnmortgageCost(tileDef, tileRuntime);
    if (player.cash < cost) {
      return { success: false, message: `\u8D44\u91D1\u4E0D\u8DB3\uFF0C\u8D4E\u56DE\u9700\u8981 ${cost}\uFF08\u542B10%\u5229\u606F\uFF09\uFF0C\u5F53\u524D\u73B0\u91D1\u4EC5\u6709 ${player.cash}` };
    }
    return { success: true, message: "\u5141\u8BB8\u8D4E\u56DE\u89E3\u62B5\u62BC", data: { cost, principal } };
  }
  /**
   * 支付本金及 10% 利息解除抵押
   */
  unmortgageProperty(tileId) {
    const player = this.getCurrentPlayer();
    const check = this.canUnmortgageProperty(player.id, tileId);
    if (!check.success) {
      return check;
    }
    const tileDef = getTile(tileId);
    const tileRuntime = this.tiles[tileId];
    const cost = calculateUnmortgageCost(tileDef, tileRuntime);
    player.cash -= cost;
    tileRuntime.isMortgaged = false;
    delete tileRuntime.mortgagePrincipal;
    this.emit("PROPERTY_UNMORTGAGED", `\u{1F513}\u3010${player.name}\u3011\u652F\u4ED8 ${cost}\uFF08\u542B 10% \u5229\u606F\uFF09\u4E3A\u3010${tileDef.name}\u3011\u89E3\u9664\u62B5\u62BC\uFF0C\u6062\u590D\u6B63\u5E38\u6536\u79DF\uFF01`, {
      playerId: player.id,
      tileId,
      cost,
      remainingCash: player.cash
    });
    return {
      success: true,
      message: `\u6210\u529F\u8D4E\u56DE\u3010${tileDef.name}\u3011`,
      data: { tileId, cost, remainingCash: player.cash }
    };
  }
  // ==========================================
  // 卡牌指令执行系统
  // ==========================================
  executeCardAction(player, card, diceSum) {
    switch (card.action) {
      case "ADVANCE_TO": {
        const targetId = card.targetTileId;
        let steps = targetId - player.position;
        if (steps < 0) {
          steps += 40;
        }
        this.executePlayerMove(player, steps, diceSum);
        this.cardDeck.returnCard(card);
        break;
      }
      case "ADVANCE_NEAREST_AIRPORT": {
        const targetId = getNearestAirportTileId(player.position);
        let steps = targetId - player.position;
        if (steps < 0) {
          steps += 40;
        }
        this.executePlayerMove(player, steps, diceSum);
        this.cardDeck.returnCard(card);
        break;
      }
      case "ADVANCE_NEAREST_UTILITY": {
        const targetId = getNearestUtilityTileId(player.position);
        let steps = targetId - player.position;
        if (steps < 0) {
          steps += 40;
        }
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
      case "COLLECT_MONEY": {
        const amount = card.amount ?? 0;
        player.cash += amount;
        this.turnPhase = "ACTIONS_ALLOWED";
        this.cardDeck.returnCard(card);
        break;
      }
      case "PAY_MONEY": {
        const amount = card.amount ?? 0;
        this.chargePlayerMoney(player, amount, "BANK", "CARD");
        if (!this.pendingDebt && !this.isGameOver() && !player.isBankrupt) {
          this.turnPhase = "ACTIONS_ALLOWED";
        }
        this.cardDeck.returnCard(card);
        break;
      }
      case "COLLECT_FROM_PLAYERS": {
        const amount = card.amount ?? 0;
        const otherPlayers = this.players.filter((p) => p.id !== player.id && !p.isBankrupt);
        for (const other of otherPlayers) {
          this.chargePlayerMoney(other, amount, player.id, "CARD");
        }
        if (!this.pendingDebt && !this.isGameOver() && !player.isBankrupt) {
          this.turnPhase = "ACTIONS_ALLOWED";
        }
        this.cardDeck.returnCard(card);
        break;
      }
      case "PAY_TO_PLAYERS": {
        const amount = card.amount ?? 0;
        const otherPlayers = this.players.filter((p) => p.id !== player.id && !p.isBankrupt);
        const totalPay = amount * otherPlayers.length;
        this.chargePlayerMoney(player, totalPay, "PLAYERS", "CARD");
        if (!this.pendingDebt && !this.isGameOver() && !player.isBankrupt) {
          this.turnPhase = "ACTIONS_ALLOWED";
        }
        this.cardDeck.returnCard(card);
        break;
      }
      case "GO_TO_JAIL": {
        this.sendPlayerToJail(player);
        this.consecutiveDoubles = 0;
        this.mustRollAgain = false;
        this.turnPhase = "ACTIONS_ALLOWED";
        this.cardDeck.returnCard(card);
        break;
      }
      case "GET_OUT_OF_JAIL_FREE": {
        if (!player.heldJailCards) {
          player.heldJailCards = [];
        }
        player.heldJailCards.push(card);
        player.getOutOfJailCards = player.heldJailCards.length;
        this.turnPhase = "ACTIONS_ALLOWED";
        break;
      }
      case "PROPERTY_REPAIRS": {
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
        this.chargePlayerMoney(player, totalCost, "BANK", "CARD");
        if (!this.pendingDebt && !this.isGameOver() && !player.isBankrupt) {
          this.turnPhase = "ACTIONS_ALLOWED";
        }
        this.cardDeck.returnCard(card);
        break;
      }
      case "GO_BACK_SPACES": {
        const steps = card.steps ?? 3;
        const oldPos = player.position;
        let targetPos = oldPos - steps;
        if (targetPos < 0) {
          targetPos += 40;
        }
        player.position = targetPos;
        this.emit("PLAYER_MOVE", `\u3010${player.name}\u3011\u540E\u9000 ${steps} \u683C\u81F3 [${targetPos}: ${getTile(targetPos).name}]\u3002`, {
          from: oldPos,
          to: targetPos,
          steps: -steps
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
  sendPlayerToJail(player) {
    player.position = 10;
    player.inJail = true;
    player.jailTurns = 0;
    this.emit("SENT_TO_JAIL", `\u3010${player.name}\u3011\u5DF2\u88AB\u5173\u62BC\u8FDB\u76D1\u72F1\uFF08\u4F4D\u7F6E 10\uFF09\u3002`, {
      playerId: player.id,
      position: 10
    });
  }
  /**
   * 计算玩家在紧急情况下的极限资产变现能力（现金 + 所有房产 50% 折现 + 所有未抵押土地抵押款）
   */
  calculateLiquidationValue(player) {
    let total = player.cash;
    for (const tileId of player.properties) {
      const tileDef = getTile(tileId);
      const tileRuntime = this.tiles[tileId];
      if (!tileRuntime.isMortgaged) {
        total += calculateMortgageValue(tileDef, tileRuntime.houses);
      }
    }
    return total;
  }
  /**
   * 玩家扣除资金与债务清算状态机
   */
  chargePlayerMoney(player, amount, creditor, source = "RENT") {
    if (amount <= 0 || player.isBankrupt) {
      return;
    }
    if (player.cash >= amount) {
      player.cash -= amount;
      if (creditor === "PLAYERS") {
        const otherPlayers = this.players.filter((p) => p.id !== player.id && !p.isBankrupt);
        if (otherPlayers.length > 0) {
          const perPlayer = Math.floor(amount / otherPlayers.length);
          for (const other of otherPlayers) {
            other.cash += perPlayer;
          }
        }
      } else if (creditor !== "BANK") {
        const creditorPlayer = this.getPlayer(creditor);
        if (creditorPlayer && !creditorPlayer.isBankrupt) {
          creditorPlayer.cash += amount;
        }
      }
      if (this.config.freeParkingPool && (source === "TAX" || source === "CARD" && creditor === "BANK")) {
        this.freeParkingPoolAmount += amount;
      }
      return;
    }
    const liquidationValue = this.calculateLiquidationValue(player);
    if (liquidationValue < amount) {
      this.emit("DEBT_PENDING", `\u{1F4A5}\u3010${player.name}\u3011\u9762\u4E34 ${amount} \u503A\u52A1\uFF0C\u5168\u90E8\u8D44\u4EA7\u6E05\u7B97\u4EC5\u503C ${liquidationValue}\uFF0C\u5DF2\u5F7B\u5E95\u8D44\u4E0D\u62B5\u503A\uFF01`, {
        debtorId: player.id,
        amount,
        liquidationValue,
        creditor,
        source
      }, player.id);
      this.declareBankruptcy(player, creditor, amount, source);
      return;
    }
    const debtState = {
      debtorId: player.id,
      creditorId: creditor,
      amount,
      source
    };
    if (this.pendingDebt) {
      this.debtQueue.push(debtState);
      this.emit("DEBT_PENDING", `\u26A0\uFE0F\u3010${player.name}\u3011\u6B20\u4ED8 ${amount}\uFF08\u73B0\u6709\u73B0\u91D1 ${player.cash}\uFF09\uFF0C\u5DF2\u52A0\u5165\u503A\u52A1\u6E05\u7B97\u7B49\u5F85\u961F\u5217\u3002`, {
        debtorId: player.id,
        creditorId: creditor,
        amount,
        currentCash: player.cash,
        liquidationValue,
        source,
        queueLength: this.debtQueue.length
      }, player.id);
    } else {
      this.pendingDebt = debtState;
      this.turnPhase = "BANKRUPTCY_CLEARING";
      this.emit("DEBT_PENDING", `\u26A0\uFE0F\u3010${player.name}\u3011\u6B20\u4ED8 ${amount}\uFF08\u73B0\u6709\u73B0\u91D1 ${player.cash}\uFF09\uFF0C\u8FDB\u5165\u503A\u52A1\u6E05\u7B97\u9636\u6BB5\uFF01\u53EF\u901A\u8FC7\u62C6\u5356\u623F\u5C4B\u6216\u62B5\u62BC\u5730\u4EA7\u7B79\u96C6\u8D44\u91D1\uFF08\u6700\u5927\u53EF\u7B79\u63AA ${liquidationValue}\uFF09\u3002`, {
        debtorId: player.id,
        creditorId: creditor,
        amount,
        currentCash: player.cash,
        liquidationValue,
        source
      }, player.id);
    }
  }
  /**
   * 债务人筹集足够现金后全额偿还债务，脱离债务清算危机
   */
  resolveDebt() {
    if (this.turnPhase !== "BANKRUPTCY_CLEARING" || !this.pendingDebt) {
      return { success: false, message: "\u5F53\u524D\u5E76\u672A\u5904\u4E8E\u503A\u52A1\u6E05\u7B97\u9636\u6BB5" };
    }
    const debtor = this.getPlayer(this.pendingDebt.debtorId);
    if (!debtor) {
      return { success: false, message: "\u503A\u52A1\u4EBA\u4E0D\u5B58\u5728" };
    }
    if (debtor.cash < this.pendingDebt.amount) {
      return {
        success: false,
        message: `\u73B0\u91D1\u4F9D\u7136\u4E0D\u8DB3\u4EE5\u507F\u8FD8\u503A\u52A1\uFF08\u9700 ${this.pendingDebt.amount}\uFF0C\u73B0\u6709 ${debtor.cash}\uFF09\uFF0C\u8BF7\u7EE7\u7EED\u62C6\u623F\u6216\u62B5\u62BC\u5730\u4EA7`
      };
    }
    debtor.cash -= this.pendingDebt.amount;
    if (this.pendingDebt.creditorId === "PLAYERS") {
      const otherPlayers = this.players.filter((p) => p.id !== debtor.id && !p.isBankrupt);
      if (otherPlayers.length > 0) {
        const perPlayer = Math.floor(this.pendingDebt.amount / otherPlayers.length);
        for (const other of otherPlayers) {
          other.cash += perPlayer;
        }
      }
    } else if (this.pendingDebt.creditorId !== "BANK") {
      const creditorPlayer = this.getPlayer(this.pendingDebt.creditorId);
      if (creditorPlayer && !creditorPlayer.isBankrupt) {
        creditorPlayer.cash += this.pendingDebt.amount;
      }
    }
    if (this.config.freeParkingPool && (this.pendingDebt.source === "TAX" || this.pendingDebt.source === "CARD" && this.pendingDebt.creditorId === "BANK")) {
      this.freeParkingPoolAmount += this.pendingDebt.amount;
    }
    this.emit("DEBT_RESOLVED", `\u2705\u3010${debtor.name}\u3011\u6210\u529F\u7B79\u9F50\u8D44\u91D1\u5E76\u5168\u989D\u507F\u8FD8\u4E86 ${this.pendingDebt.amount} \u503A\u52A1\uFF01\u8131\u79BB\u7834\u4EA7\u6E05\u7B97\u5371\u673A\u3002`, {
      debtorId: debtor.id,
      amount: this.pendingDebt.amount,
      remainingCash: debtor.cash
    }, debtor.id);
    if (this.debtQueue.length > 0) {
      this.pendingDebt = this.debtQueue.shift();
      this.turnPhase = "BANKRUPTCY_CLEARING";
      const nextDebtor = this.getPlayer(this.pendingDebt.debtorId);
      this.emit("DEBT_PENDING", `\u26A0\uFE0F \u8F6E\u5230\u4E0B\u4E00\u4F4D\u503A\u52A1\u4EBA\u3010${nextDebtor?.name}\u3011\u8FDB\u884C\u503A\u52A1\u6E05\u7B97\uFF08\u6B20\u4ED8 ${this.pendingDebt.amount}\uFF09\u3002`, {
        debtorId: this.pendingDebt.debtorId,
        creditorId: this.pendingDebt.creditorId,
        amount: this.pendingDebt.amount,
        currentCash: nextDebtor?.cash ?? 0,
        source: this.pendingDebt.source
      }, this.pendingDebt.debtorId);
    } else {
      this.pendingDebt = null;
      if (this.pendingMoveAfterDebtClear) {
        const moveInfo = this.pendingMoveAfterDebtClear;
        this.pendingMoveAfterDebtClear = null;
        const movePlayer = this.getPlayer(moveInfo.playerId);
        if (movePlayer && !movePlayer.isBankrupt) {
          this.executePlayerMove(movePlayer, moveInfo.steps, moveInfo.diceSum);
        } else {
          this.turnPhase = "ACTIONS_ALLOWED";
        }
      } else {
        this.turnPhase = "ACTIONS_ALLOWED";
      }
    }
    return {
      success: true,
      message: "\u503A\u52A1\u5DF2\u7ED3\u6E05",
      data: { remainingCash: debtor.cash }
    };
  }
  /**
   * 债务人在债务清算中主动宣告破产
   */
  bankrupt() {
    if (this.turnPhase !== "BANKRUPTCY_CLEARING" || !this.pendingDebt) {
      return { success: false, message: "\u53EA\u6709\u5728\u503A\u52A1\u6E05\u7B97\u9636\u6BB5\u65B9\u53EF\u5BA3\u544A\u7834\u4EA7" };
    }
    const debtor = this.getPlayer(this.pendingDebt.debtorId);
    if (!debtor) {
      return { success: false, message: "\u503A\u52A1\u4EBA\u4E0D\u5B58\u5728" };
    }
    const currentDebt = this.pendingDebt;
    this.pendingDebt = null;
    this.declareBankruptcy(debtor, currentDebt.creditorId, currentDebt.amount, currentDebt.source);
    if (this.debtQueue.length > 0 && !this.isGameOver()) {
      this.pendingDebt = this.debtQueue.shift();
      this.turnPhase = "BANKRUPTCY_CLEARING";
      const nextDebtor = this.getPlayer(this.pendingDebt.debtorId);
      this.emit("DEBT_PENDING", `\u26A0\uFE0F \u8F6E\u5230\u4E0B\u4E00\u4F4D\u503A\u52A1\u4EBA\u3010${nextDebtor?.name}\u3011\u8FDB\u884C\u503A\u52A1\u6E05\u7B97\uFF08\u6B20\u4ED8 ${this.pendingDebt.amount}\uFF09\u3002`, {
        debtorId: this.pendingDebt.debtorId,
        creditorId: this.pendingDebt.creditorId,
        amount: this.pendingDebt.amount,
        currentCash: nextDebtor?.cash ?? 0,
        source: this.pendingDebt.source
      }, this.pendingDebt.debtorId);
    }
    return { success: true, message: `\u73A9\u5BB6\u3010${debtor.name}\u3011\u5DF2\u6B63\u5F0F\u5BA3\u544A\u7834\u4EA7\u6DD8\u6C70` };
  }
  /**
   * 执行破产资产清算
   */
  declareBankruptcy(player, creditor, debtAmount, debtSource) {
    player.isBankrupt = true;
    player.bankruptTo = creditor;
    this.emit("BANKRUPT", `\u{1F4A5} \u73A9\u5BB6\u3010${player.name}\u3011\u8D44\u4E0D\u62B5\u503A\uFF0C\u5BA3\u544A\u7834\u4EA7\u6DD8\u6C70\uFF01`, {
      playerId: player.id,
      creditor,
      releasedPropertiesCount: player.properties.length
    }, player.id);
    if (this.pendingMoveAfterDebtClear?.playerId === player.id) {
      this.pendingMoveAfterDebtClear = null;
    }
    this.debtQueue = this.debtQueue.filter((d) => d.debtorId !== player.id);
    if (creditor === "PLAYERS") {
      const otherPlayers = this.players.filter((p) => p.id !== player.id && !p.isBankrupt);
      let totalDistributedCash = player.cash;
      for (const tileId of player.properties) {
        const tileRuntime = this.tiles[tileId];
        const tileDef = getTile(tileId);
        if (!tileRuntime.isMortgaged && tileRuntime.houses > 0 && tileDef.houseCost) {
          totalDistributedCash += tileRuntime.houses * Math.floor(tileDef.houseCost / 2);
          tileRuntime.houses = 0;
        }
        tileRuntime.ownerId = null;
        tileRuntime.isMortgaged = false;
        tileRuntime.houses = 0;
        delete tileRuntime.mortgagePrincipal;
      }
      if (otherPlayers.length > 0 && totalDistributedCash > 0) {
        const perPlayer = Math.floor(totalDistributedCash / otherPlayers.length);
        for (const other of otherPlayers) {
          other.cash += perPlayer;
        }
      }
      if (player.heldJailCards && player.heldJailCards.length > 0) {
        for (const c of player.heldJailCards) {
          this.cardDeck.returnCard(c);
        }
      }
    } else if (creditor !== "BANK") {
      const creditorPlayer = this.getPlayer(creditor);
      if (creditorPlayer && !creditorPlayer.isBankrupt) {
        if (player.cash > 0) {
          creditorPlayer.cash += player.cash;
        }
        for (const tileId of player.properties) {
          const tileRuntime = this.tiles[tileId];
          const tileDef = getTile(tileId);
          if (!tileRuntime.isMortgaged && tileRuntime.houses > 0 && tileDef.houseCost) {
            const refund = tileRuntime.houses * Math.floor(tileDef.houseCost / 2);
            creditorPlayer.cash += refund;
            tileRuntime.houses = 0;
          }
          tileRuntime.ownerId = creditorPlayer.id;
          creditorPlayer.properties.push(tileId);
        }
        if (player.heldJailCards && player.heldJailCards.length > 0) {
          creditorPlayer.heldJailCards = (creditorPlayer.heldJailCards || []).concat(player.heldJailCards);
          creditorPlayer.getOutOfJailCards = creditorPlayer.heldJailCards.length;
        }
      }
    } else {
      if (this.config.freeParkingPool && (debtSource === "TAX" || debtSource === "CARD") && player.cash > 0) {
        this.freeParkingPoolAmount += player.cash;
      }
      for (const tileId of player.properties) {
        this.tiles[tileId].ownerId = null;
        this.tiles[tileId].houses = 0;
        this.tiles[tileId].isMortgaged = false;
        delete this.tiles[tileId].mortgagePrincipal;
      }
      if (player.heldJailCards && player.heldJailCards.length > 0) {
        for (const c of player.heldJailCards) {
          this.cardDeck.returnCard(c);
        }
      }
    }
    player.cash = 0;
    player.properties = [];
    player.heldJailCards = [];
    player.getOutOfJailCards = 0;
    if (this.activeTrade && (this.activeTrade.senderId === player.id || this.activeTrade.receiverId === player.id)) {
      this.activeTrade = null;
    }
    if (this.checkGameOverConditions()) {
      return;
    }
    if (this.getCurrentPlayer().id === player.id) {
      this.advanceToNextPlayer();
    } else {
      if (!this.pendingDebt && this.debtQueue.length === 0) {
        this.turnPhase = "ACTIONS_ALLOWED";
      }
    }
  }
  // ==========================================
  // 回合流转与胜负判定 (Turn Management & Win Conditions)
  // ==========================================
  /**
   * 结束当前玩家回合，流转至下一位玩家
   */
  endTurn() {
    const player = this.getCurrentPlayer();
    if (this.turnPhase !== "ACTIONS_ALLOWED") {
      throw new Error(`Cannot end turn during phase: ${this.turnPhase}`);
    }
    if (this.activeTrade) {
      this.emit("TRADE_CANCELLED", `\u56DE\u5408\u7ED3\u675F\uFF0C\u5F85\u5904\u7406\u7684\u4EA4\u6613\u63D0\u8BAE\u81EA\u52A8\u64A4\u9500\u3002`, { tradeId: this.activeTrade.id });
      this.activeTrade = null;
    }
    this.emit("TURN_END", `\u3010${player.name}\u3011\u7ED3\u675F\u4E86\u672C\u6B21\u884C\u52A8\u3002`, {
      playerId: player.id,
      cash: player.cash,
      position: player.position
    });
    if (this.mustRollAgain && !player.inJail && !player.isBankrupt) {
      this.turnPhase = "TURN_START";
      this.emit("TURN_START", `\u3010${player.name}\u3011\u6B64\u524D\u6295\u51FA\u53CC\u6570\uFF0C\u83B7\u5F97\u518D\u6B21\u63B7\u9AB0\u884C\u52A8\u7684\u673A\u4F1A\uFF01`, {
        playerId: player.id,
        isBonusRoll: true
      });
      return;
    }
    this.consecutiveDoubles = 0;
    this.mustRollAgain = false;
    if (this.checkGameOverConditions()) {
      return;
    }
    this.advanceToNextPlayer();
  }
  /**
   * 轮换至下一个有效玩家
   */
  advanceToNextPlayer() {
    let nextIndex = (this.currentPlayerIndex + 1) % this.players.length;
    let loopCount = 0;
    while (this.players[nextIndex].isBankrupt && loopCount < this.players.length) {
      nextIndex = (nextIndex + 1) % this.players.length;
      loopCount++;
    }
    if (nextIndex <= this.currentPlayerIndex) {
      this.currentRound += 1;
      this.recordAssetSnapshot();
      if (this.checkGameOverConditions()) {
        return;
      }
    }
    this.currentPlayerIndex = nextIndex;
    this.turnPhase = "TURN_START";
    this.consecutiveDoubles = 0;
    this.mustRollAgain = false;
    const nextPlayer = this.getCurrentPlayer();
    this.emit("TURN_START", `\u7B2C ${this.currentRound} \u8F6E\uFF0C\u8F6E\u5230\u73A9\u5BB6\u3010${nextPlayer.name}\u3011\u884C\u52A8\u3002`, {
      round: this.currentRound,
      playerId: nextPlayer.id,
      inJail: nextPlayer.inJail
    });
  }
  /**
   * 检查胜负条件判定
   */
  checkGameOverConditions() {
    const activePlayers = this.getActivePlayers();
    if (this.config.gameMode === "TEAM_2V2") {
      const activeTeams = [...new Set(activePlayers.map((p) => p.teamId))];
      let winningTeam;
      let reason = "";
      if (activeTeams.length <= 1) {
        winningTeam = activeTeams[0];
        reason = "\u5BF9\u65B9\u961F\u4F0D\u5DF2\u5168\u90E8\u7834\u4EA7";
      } else if (this.config.victoryCondition === "TARGET_CASH") {
        winningTeam = activeTeams.find((team) => this.calculateTeamAsset(team) >= (this.config.targetCashGoal ?? 5e7));
        reason = "\u961F\u4F0D\u603B\u8D44\u4EA7\u7387\u5148\u8FBE\u5230\u76EE\u6807";
      } else if (this.config.victoryCondition === "MAX_TURNS" && this.currentRound > (this.config.maxTurnLimit ?? 50)) {
        winningTeam = [...activeTeams].sort((a, b) => this.calculateTeamAsset(b) - this.calculateTeamAsset(a))[0];
        reason = "\u8FBE\u5230\u8F6E\u6570\u4E0A\u9650\uFF0C\u961F\u4F0D\u603B\u8D44\u4EA7\u6700\u9AD8";
      }
      if (winningTeam) {
        this.winnerTeamId = winningTeam;
        this.winner = activePlayers.filter((p) => p.teamId === winningTeam).sort((a, b) => this.calculateTotalAsset(b) - this.calculateTotalAsset(a))[0] ?? null;
        this.finishGame(`${winningTeam} \u961F\u83B7\u80DC\uFF1A${reason}\uFF01`);
        return true;
      }
      return false;
    }
    if (this.config.victoryCondition === "LAST_MAN_STANDING") {
      if (activePlayers.length <= 1) {
        this.winner = activePlayers[0] ?? null;
        this.finishGame(`\u4EC5\u5269\u6700\u540E\u4E00\u540D\u672A\u7834\u4EA7\u73A9\u5BB6\u3010${this.winner?.name}\u3011\uFF0C\u8D62\u5F97\u6700\u7EC8\u5927\u5BCC\u7FC1\u80DC\u5229\uFF01`);
        return true;
      }
    }
    if (this.config.victoryCondition === "TARGET_CASH") {
      const target = this.config.targetCashGoal ?? 5e7;
      const reachedPlayer = activePlayers.find((p) => this.calculateTotalAsset(p) >= target);
      if (reachedPlayer) {
        this.winner = reachedPlayer;
        this.finishGame(`\u73A9\u5BB6\u3010${reachedPlayer.name}\u3011\u603B\u8D44\u4EA7\u7387\u5148\u7A81\u7834 ${target}\uFF0C\u8D62\u5F97\u6E38\u620F\u80DC\u5229\uFF01`);
        return true;
      }
      if (activePlayers.length <= 1) {
        this.winner = activePlayers[0] ?? null;
        this.finishGame(`\u5176\u4F59\u73A9\u5BB6\u5747\u5DF2\u7834\u4EA7\uFF0C\u5E78\u5B58\u73A9\u5BB6\u3010${this.winner?.name}\u3011\u8D62\u5F97\u6700\u7EC8\u80DC\u5229\uFF01`);
        return true;
      }
    }
    if (this.config.victoryCondition === "MAX_TURNS") {
      const maxTurns = this.config.maxTurnLimit ?? 50;
      if (this.currentRound > maxTurns) {
        let highestAsset = -Infinity;
        let topPlayer = null;
        for (const p of activePlayers) {
          const asset = this.calculateTotalAsset(p);
          if (asset > highestAsset) {
            highestAsset = asset;
            topPlayer = p;
          }
        }
        this.winner = topPlayer;
        this.finishGame(`\u6E38\u620F\u8FBE\u5230 ${maxTurns} \u8F6E\u4E0A\u9650\uFF0C\u73A9\u5BB6\u3010${topPlayer?.name}\u3011\u4EE5\u603B\u8D44\u4EA7 ${highestAsset} \u767B\u9876\u5927\u5BCC\u7FC1\uFF01`);
        return true;
      }
      if (activePlayers.length <= 1) {
        this.winner = activePlayers[0] ?? null;
        this.finishGame(`\u5176\u4F59\u73A9\u5BB6\u5747\u5DF2\u7834\u4EA7\uFF0C\u5E78\u5B58\u73A9\u5BB6\u3010${this.winner?.name}\u3011\u8D62\u5F97\u6700\u7EC8\u80DC\u5229\uFF01`);
        return true;
      }
    }
    return false;
  }
  finishGame(reason) {
    this.turnPhase = "GAME_OVER";
    this.recordAssetSnapshot();
    this.emit("GAME_OVER", `\u{1F3C6} \u6E38\u620F\u7ED3\u675F\uFF01${reason}`, {
      winnerId: this.winner?.id,
      winnerName: this.winner?.name,
      winnerTeamId: this.winnerTeamId,
      totalRounds: this.currentRound
    });
  }
  // ==========================================
  // 查询与状态接口 (Getters & Status)
  // ==========================================
  getCurrentPlayer() {
    return this.players[this.currentPlayerIndex];
  }
  getPlayer(id) {
    return this.players.find((p) => p.id === id);
  }
  areTeammates(firstId, secondId) {
    if (this.config.gameMode !== "TEAM_2V2" || firstId === secondId)
      return false;
    const first = this.getPlayer(firstId);
    const second = this.getPlayer(secondId);
    return !!first?.teamId && first.teamId === second?.teamId && !first.isBankrupt && !second.isBankrupt;
  }
  calculateTeamAsset(teamId) {
    return this.players.filter((p) => p.teamId === teamId && !p.isBankrupt).reduce((sum, player) => sum + this.calculateTotalAsset(player), 0);
  }
  getAllPlayers() {
    return this.players;
  }
  getActivePlayers() {
    return this.players.filter((p) => !p.isBankrupt);
  }
  getTileRuntime(id) {
    return this.tiles[id];
  }
  getAllTileRuntimes() {
    return this.tiles;
  }
  getTurnPhase() {
    return this.turnPhase;
  }
  getCurrentRound() {
    return this.currentRound;
  }
  getFreeParkingPool() {
    return this.freeParkingPoolAmount;
  }
  getLastRoll() {
    return this.lastRollResult;
  }
  getWinner() {
    return this.winner;
  }
  isGameOver() {
    return this.turnPhase === "GAME_OVER";
  }
  getAuctionState() {
    return this.auctionState;
  }
  getDebtState() {
    return this.pendingDebt;
  }
  getDebtQueue() {
    return this.debtQueue;
  }
  getActiveTrade() {
    return this.activeTrade ? JSON.parse(JSON.stringify(this.activeTrade)) : null;
  }
  getAssetHistory() {
    return JSON.parse(JSON.stringify(this.assetHistory));
  }
  /**
   * 记录回合资产快照（用于阶段四终局结算资产折线图）
   */
  recordAssetSnapshot() {
    const assets = {};
    for (const p of this.players) {
      assets[p.id] = p.isBankrupt ? 0 : this.calculateTotalAsset(p);
    }
    const lastRecord = this.assetHistory[this.assetHistory.length - 1];
    if (lastRecord && lastRecord.round === this.currentRound) {
      lastRecord.assets = assets;
    } else {
      this.assetHistory.push({
        round: this.currentRound,
        assets
      });
    }
  }
  // ==========================================
  // 玩家间自由交易系统 (Trading System)
  // ==========================================
  /**
   * 检查两名玩家是否满足发起交易的基本资格
   */
  canTrade(senderId, receiverId) {
    if (!this.config.allowTrading) {
      return { success: false, message: "\u5F53\u524D\u6E38\u620F\u89C4\u5219\u672A\u5F00\u542F\u81EA\u7531\u4EA4\u6613" };
    }
    if (this.isGameOver()) {
      return { success: false, message: "\u6E38\u620F\u5DF2\u7ED3\u675F" };
    }
    if (senderId === receiverId) {
      return { success: false, message: "\u4E0D\u80FD\u4E0E\u81EA\u5DF1\u8FDB\u884C\u4EA4\u6613" };
    }
    const sender = this.getPlayer(senderId);
    const receiver = this.getPlayer(receiverId);
    if (!sender || sender.isBankrupt) {
      return { success: false, message: "\u53D1\u8D77\u65B9\u73A9\u5BB6\u4E0D\u5B58\u5728\u6216\u5DF2\u7834\u4EA7" };
    }
    if (!receiver || receiver.isBankrupt) {
      return { success: false, message: "\u76EE\u6807\u65B9\u73A9\u5BB6\u4E0D\u5B58\u5728\u6216\u5DF2\u7834\u4EA7" };
    }
    if (this.pendingDebt || this.debtQueue.length > 0) {
      return { success: false, message: "\u5F53\u524D\u5B58\u5728\u5F85\u6E05\u507F\u7684\u503A\u52A1\uFF0C\u65E0\u6CD5\u8FDB\u884C\u4EA4\u6613" };
    }
    if (this.turnPhase !== "ACTIONS_ALLOWED") {
      return {
        success: false,
        message: `\u5F53\u524D\u9636\u6BB5 (${this.turnPhase}) \u4E0D\u5141\u8BB8\u53D1\u8D77\u4EA4\u6613\uFF0C\u987B\u5728\u81EA\u8EAB\u56DE\u5408\u81EA\u7531\u7BA1\u7406\u9636\u6BB5 (ACTIONS_ALLOWED) \u8FDB\u884C`
      };
    }
    const currentP = this.getCurrentPlayer();
    if (currentP.id !== senderId) {
      return { success: false, message: "\u53EA\u6709\u5F53\u524D\u884C\u52A8\u56DE\u5408\u7684\u73A9\u5BB6\u53EF\u53D1\u8D77\u4EA4\u6613" };
    }
    if (this.activeTrade && this.activeTrade.status === "PENDING") {
      return { success: false, message: "\u5F53\u524D\u5DF2\u6709\u6B63\u5728\u8FDB\u884C\u7684\u4EA4\u6613\u63D0\u8BAE\uFF0C\u8BF7\u5148\u5904\u7406\u5B8C\u73B0\u6709\u63D0\u8BAE" };
    }
    return { success: true, message: "\u5141\u8BB8\u53D1\u8D77\u4EA4\u6613" };
  }
  /**
   * 检查特定地契是否符合交易资格
   * 规则：若属于城市地产颜色组，必须该颜色组内所有地块均无任何房屋或地标方可交易
   */
  canOfferPropertyForTrade(playerId, tileId) {
    const player = this.getPlayer(playerId);
    if (!player) {
      return { success: false, message: "\u73A9\u5BB6\u4E0D\u5B58\u5728" };
    }
    if (!player.properties.includes(tileId)) {
      return { success: false, message: `\u73A9\u5BB6\u3010${player.name}\u3011\u672A\u62E5\u6709\u8BE5\u5730\u4EA7 (ID: ${tileId})` };
    }
    const tileDef = getTile(tileId);
    if (tileDef.colorGroup) {
      const groupTiles = getColorGroupTiles(tileDef.colorGroup);
      for (const t of groupTiles) {
        const runtime = this.tiles[t.id];
        if (runtime && runtime.houses > 0) {
          return {
            success: false,
            message: `\u540C\u8272\u7EC4\u3010${tileDef.colorGroup}\u3011\u5185\u5DF2\u6709\u5EFA\u7B51\uFF08${t.name} \u6709 ${runtime.houses} \u680B\uFF09\uFF0C\u6839\u636E\u89C4\u5219\u5FC5\u987B\u5168\u90E8\u62C6\u9664\u53D8\u5356\u623F\u5C4B\u540E\u65B9\u53EF\u4EA4\u6613\u5730\u5951`
          };
        }
      }
    }
    return { success: true, message: "\u8BE5\u5730\u4EA7\u53EF\u4EA4\u6613" };
  }
  /**
   * 校验交易提议的完整合法性
   */
  validateTradeProposal(proposal) {
    const canTradeCheck = this.canTrade(proposal.senderId, proposal.receiverId);
    if (!canTradeCheck.success) {
      return canTradeCheck;
    }
    const sender = this.getPlayer(proposal.senderId);
    const receiver = this.getPlayer(proposal.receiverId);
    if (!Number.isInteger(proposal.offeredCash) || proposal.offeredCash < 0 || !Number.isInteger(proposal.requestedCash) || proposal.requestedCash < 0) {
      return { success: false, message: "\u4EA4\u6613\u73B0\u91D1\u5FC5\u987B\u4E3A\u975E\u8D1F\u6574\u6570" };
    }
    if (sender.cash < proposal.offeredCash) {
      return {
        success: false,
        message: `\u53D1\u8D77\u65B9\u3010${sender.name}\u3011\u73B0\u91D1\u4E0D\u8DB3\uFF08\u6301\u6709 $${sender.cash}\uFF0C\u63D0\u8BAE\u51FA\u8D44 $${proposal.offeredCash}\uFF09`
      };
    }
    if (receiver.cash < proposal.requestedCash) {
      return {
        success: false,
        message: `\u76EE\u6807\u65B9\u3010${receiver.name}\u3011\u73B0\u91D1\u4E0D\u8DB3\uFF08\u6301\u6709 $${receiver.cash}\uFF0C\u63D0\u8BAE\u7D22\u8981 $${proposal.requestedCash}\uFF09`
      };
    }
    const offeredSet = new Set(proposal.offeredPropertyIds);
    if (offeredSet.size !== proposal.offeredPropertyIds.length) {
      return { success: false, message: "\u51FA\u8BA9\u5730\u5951\u5217\u8868\u4E2D\u5B58\u5728\u91CD\u590D\u5730\u4EA7" };
    }
    const requestedSet = new Set(proposal.requestedPropertyIds);
    if (requestedSet.size !== proposal.requestedPropertyIds.length) {
      return { success: false, message: "\u7D22\u8981\u5730\u5951\u5217\u8868\u4E2D\u5B58\u5728\u91CD\u590D\u5730\u4EA7" };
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
    if (proposal.offeredPropertyIds.length === 0 && proposal.offeredCash === 0 && proposal.requestedPropertyIds.length === 0 && proposal.requestedCash === 0) {
      return { success: false, message: "\u4EA4\u6613\u63D0\u8BAE\u5185\u5BB9\u4E0D\u80FD\u5168\u4E3A\u7A7A" };
    }
    return { success: true, message: "\u4EA4\u6613\u63D0\u8BAE\u5408\u6CD5" };
  }
  /**
   * 发起交易提议
   */
  proposeTrade(data) {
    const sender = this.getCurrentPlayer();
    const validation = this.validateTradeProposal({
      senderId: sender.id,
      receiverId: data.receiverId,
      offeredPropertyIds: data.offeredPropertyIds,
      offeredCash: data.offeredCash,
      requestedPropertyIds: data.requestedPropertyIds,
      requestedCash: data.requestedCash
    });
    if (!validation.success) {
      return validation;
    }
    const receiver = this.getPlayer(data.receiverId);
    const proposal = {
      id: `trade_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      senderId: sender.id,
      receiverId: receiver.id,
      offeredPropertyIds: [...data.offeredPropertyIds],
      offeredCash: data.offeredCash,
      requestedPropertyIds: [...data.requestedPropertyIds],
      requestedCash: data.requestedCash,
      status: "PENDING",
      createdAt: Date.now(),
      proposedInRound: this.currentRound
    };
    this.activeTrade = proposal;
    this.emit("TRADE_PROPOSED", `\u3010${sender.name}\u3011\u5411\u3010${receiver.name}\u3011\u53D1\u8D77\u4E86\u4EA4\u6613\u63D0\u8BAE\u3002`, {
      tradeId: proposal.id,
      senderId: sender.id,
      receiverId: receiver.id,
      offeredPropertyIds: proposal.offeredPropertyIds,
      offeredCash: proposal.offeredCash,
      requestedPropertyIds: proposal.requestedPropertyIds,
      requestedCash: proposal.requestedCash
    });
    return { success: true, message: "\u4EA4\u6613\u63D0\u8BAE\u5DF2\u53D1\u51FA", data: { proposal } };
  }
  /**
   * 接受当前交易提议并执行资产交割
   * @param actorId 显式调用者玩家 ID（必须为提议的目标接收方，防止越权或第三方交割）
   */
  acceptTrade(actorId) {
    if (!this.activeTrade || this.activeTrade.status !== "PENDING") {
      return { success: false, message: "\u5F53\u524D\u65E0\u5F85\u5904\u7406\u7684\u6709\u6548\u4EA4\u6613\u63D0\u8BAE" };
    }
    const trade = this.activeTrade;
    if (!actorId || actorId !== trade.receiverId) {
      return {
        success: false,
        message: `\u8D8A\u6743\u62E6\u622A\uFF1A\u53EA\u6709\u4EA4\u6613\u76EE\u6807\u65B9\u3010${this.getPlayer(trade.receiverId)?.name || trade.receiverId}\u3011\u6709\u6743\u63A5\u53D7\u8BE5\u63D0\u8BAE`
      };
    }
    const sender = this.getPlayer(trade.senderId);
    const receiver = this.getPlayer(trade.receiverId);
    if (!sender || sender.isBankrupt || !receiver || receiver.isBankrupt) {
      this.activeTrade = null;
      return { success: false, message: "\u4EA4\u6613\u53CC\u65B9\u4E2D\u6709\u4EBA\u4E0D\u5B58\u5728\u6216\u5DF2\u7834\u4EA7\uFF0C\u4EA4\u6613\u5931\u6548" };
    }
    if (sender.cash < trade.offeredCash) {
      return { success: false, message: `\u53D1\u8D77\u65B9\u3010${sender.name}\u3011\u73B0\u91D1\u4E0D\u8DB3\uFF0C\u65E0\u6CD5\u4EA4\u5272` };
    }
    if (receiver.cash < trade.requestedCash) {
      return { success: false, message: `\u76EE\u6807\u65B9\u3010${receiver.name}\u3011\u73B0\u91D1\u4E0D\u8DB3\uFF0C\u65E0\u6CD5\u4EA4\u5272` };
    }
    for (const tileId of trade.offeredPropertyIds) {
      const check = this.canOfferPropertyForTrade(sender.id, tileId);
      if (!check.success)
        return check;
    }
    for (const tileId of trade.requestedPropertyIds) {
      const check = this.canOfferPropertyForTrade(receiver.id, tileId);
      if (!check.success)
        return check;
    }
    sender.cash -= trade.offeredCash;
    receiver.cash += trade.offeredCash;
    receiver.cash -= trade.requestedCash;
    sender.cash += trade.requestedCash;
    for (const tileId of trade.offeredPropertyIds) {
      sender.properties = sender.properties.filter((id) => id !== tileId);
      receiver.properties.push(tileId);
      this.tiles[tileId].ownerId = receiver.id;
    }
    for (const tileId of trade.requestedPropertyIds) {
      receiver.properties = receiver.properties.filter((id) => id !== tileId);
      sender.properties.push(tileId);
      this.tiles[tileId].ownerId = sender.id;
    }
    trade.status = "ACCEPTED";
    this.recordAssetSnapshot();
    this.emit("TRADE_ACCEPTED", `\u3010${receiver.name}\u3011\u63A5\u53D7\u4E86\u3010${sender.name}\u3011\u7684\u4EA4\u6613\u63D0\u8BAE\uFF0C\u4EA4\u6613\u8FBE\u6210\uFF01`, {
      tradeId: trade.id,
      senderId: sender.id,
      receiverId: receiver.id,
      offeredPropertyIds: trade.offeredPropertyIds,
      offeredCash: trade.offeredCash,
      requestedPropertyIds: trade.requestedPropertyIds,
      requestedCash: trade.requestedCash
    });
    this.activeTrade = null;
    this.checkGameOverConditions();
    return { success: true, message: "\u4EA4\u6613\u5DF2\u6210\u529F\u8FBE\u6210\u5E76\u5B8C\u6210\u8D44\u4EA7\u4EA4\u5272\uFF01" };
  }
  /**
   * 拒绝当前交易提议
   * @param actorId 显式调用者玩家 ID（必须为提议的目标接收方，防止越权）
   */
  rejectTrade(actorId) {
    if (!this.activeTrade || this.activeTrade.status !== "PENDING") {
      return { success: false, message: "\u5F53\u524D\u65E0\u5F85\u5904\u7406\u7684\u6709\u6548\u4EA4\u6613\u63D0\u8BAE" };
    }
    const trade = this.activeTrade;
    if (!actorId || actorId !== trade.receiverId) {
      return {
        success: false,
        message: `\u8D8A\u6743\u62E6\u622A\uFF1A\u53EA\u6709\u4EA4\u6613\u76EE\u6807\u65B9\u3010${this.getPlayer(trade.receiverId)?.name || trade.receiverId}\u3011\u6709\u6743\u62D2\u7EDD\u8BE5\u63D0\u8BAE`
      };
    }
    const sender = this.getPlayer(trade.senderId);
    const receiver = this.getPlayer(trade.receiverId);
    trade.status = "REJECTED";
    this.emit("TRADE_REJECTED", `\u3010${receiver?.name || trade.receiverId}\u3011\u62D2\u7EDD\u4E86\u3010${sender?.name || trade.senderId}\u3011\u7684\u4EA4\u6613\u63D0\u8BAE\u3002`, {
      tradeId: trade.id,
      senderId: trade.senderId,
      receiverId: trade.receiverId
    });
    this.activeTrade = null;
    return { success: true, message: "\u5DF2\u62D2\u7EDD\u4EA4\u6613\u63D0\u8BAE" };
  }
  /**
   * 目标方提出还价方案 (Counter-offer)
   * @param actorId 显式调用者玩家 ID（必须为提议的目标接收方，防止越权）
   * @param counterData 还价方案数据
   */
  counterTrade(actorId, counterData) {
    if (!this.activeTrade || this.activeTrade.status !== "PENDING") {
      return { success: false, message: "\u5F53\u524D\u65E0\u5F85\u5904\u7406\u7684\u4EA4\u6613\u63D0\u8BAE\u53EF\u4F9B\u8FD8\u4EF7" };
    }
    const originalTrade = this.activeTrade;
    if (!actorId || actorId !== originalTrade.receiverId) {
      return {
        success: false,
        message: `\u8D8A\u6743\u62E6\u622A\uFF1A\u53EA\u6709\u4EA4\u6613\u76EE\u6807\u65B9\u3010${this.getPlayer(originalTrade.receiverId)?.name || originalTrade.receiverId}\u3011\u6709\u6743\u53D1\u8D77\u8FD8\u4EF7`
      };
    }
    if (!counterData) {
      return { success: false, message: "\u8FD8\u4EF7\u63D0\u8BAE\u5185\u5BB9\u4E0D\u80FD\u4E3A\u7A7A" };
    }
    const counterSenderId = originalTrade.receiverId;
    const counterReceiverId = originalTrade.senderId;
    const counterSender = this.getPlayer(counterSenderId);
    const counterReceiver = this.getPlayer(counterReceiverId);
    if (!counterSender || counterSender.isBankrupt || !counterReceiver || counterReceiver.isBankrupt) {
      this.activeTrade = null;
      return { success: false, message: "\u4EA4\u6613\u65B9\u5DF2\u4E0D\u5B58\u5728\u6216\u7834\u4EA7" };
    }
    if (!Number.isInteger(counterData.offeredCash) || counterData.offeredCash < 0 || !Number.isInteger(counterData.requestedCash) || counterData.requestedCash < 0) {
      return { success: false, message: "\u8FD8\u4EF7\u73B0\u91D1\u5FC5\u987B\u4E3A\u975E\u8D1F\u6574\u6570" };
    }
    if (counterSender.cash < counterData.offeredCash) {
      return {
        success: false,
        message: `\u8FD8\u4EF7\u65B9\u3010${counterSender.name}\u3011\u73B0\u91D1\u4E0D\u8DB3\uFF08\u6301\u6709 $${counterSender.cash}\uFF0C\u63D0\u8BAE\u51FA\u8D44 $${counterData.offeredCash}\uFF09`
      };
    }
    if (counterReceiver.cash < counterData.requestedCash) {
      return {
        success: false,
        message: `\u5BF9\u65B9\u3010${counterReceiver.name}\u3011\u73B0\u91D1\u4E0D\u8DB3\uFF08\u6301\u6709 $${counterReceiver.cash}\uFF0C\u63D0\u8BAE\u7D22\u8981 $${counterData.requestedCash}\uFF09`
      };
    }
    for (const tileId of counterData.offeredPropertyIds) {
      const check = this.canOfferPropertyForTrade(counterSender.id, tileId);
      if (!check.success)
        return check;
    }
    for (const tileId of counterData.requestedPropertyIds) {
      const check = this.canOfferPropertyForTrade(counterReceiver.id, tileId);
      if (!check.success)
        return check;
    }
    if (counterData.offeredPropertyIds.length === 0 && counterData.offeredCash === 0 && counterData.requestedPropertyIds.length === 0 && counterData.requestedCash === 0) {
      return { success: false, message: "\u8FD8\u4EF7\u63D0\u8BAE\u5185\u5BB9\u4E0D\u80FD\u5168\u4E3A\u7A7A" };
    }
    originalTrade.status = "COUNTERED";
    const counterProposal = {
      id: `trade_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      senderId: counterSender.id,
      receiverId: counterReceiver.id,
      offeredPropertyIds: [...counterData.offeredPropertyIds],
      offeredCash: counterData.offeredCash,
      requestedPropertyIds: [...counterData.requestedPropertyIds],
      requestedCash: counterData.requestedCash,
      status: "PENDING",
      createdAt: Date.now(),
      proposedInRound: this.currentRound,
      counterProposalId: originalTrade.id
    };
    this.activeTrade = counterProposal;
    this.emit("TRADE_COUNTERED", `\u3010${counterSender.name}\u3011\u5BF9\u3010${counterReceiver.name}\u3011\u63D0\u51FA\u4E86\u8FD8\u4EF7\u65B9\u6848\u3002`, {
      previousTradeId: originalTrade.id,
      newTradeId: counterProposal.id,
      senderId: counterSender.id,
      receiverId: counterReceiver.id
    });
    this.emit("TRADE_PROPOSED", `\u3010${counterSender.name}\u3011\u53D1\u8D77\u4E86\u8FD8\u4EF7\u63D0\u8BAE\u3002`, {
      tradeId: counterProposal.id,
      senderId: counterSender.id,
      receiverId: counterReceiver.id,
      offeredPropertyIds: counterProposal.offeredPropertyIds,
      offeredCash: counterProposal.offeredCash,
      requestedPropertyIds: counterProposal.requestedPropertyIds,
      requestedCash: counterProposal.requestedCash
    });
    return { success: true, message: "\u8FD8\u4EF7\u63D0\u8BAE\u5DF2\u53D1\u51FA", data: { proposal: counterProposal } };
  }
  /**
   * 发起方主动撤回交易提议
   * @param actorId 显式调用者玩家 ID（必须为提议发起方 sender）
   */
  cancelTrade(actorId) {
    if (!this.activeTrade || this.activeTrade.status !== "PENDING") {
      return { success: false, message: "\u5F53\u524D\u65E0\u5F85\u64A4\u56DE\u7684\u4EA4\u6613\u63D0\u8BAE" };
    }
    const trade = this.activeTrade;
    if (!actorId || actorId !== trade.senderId) {
      return {
        success: false,
        message: `\u8D8A\u6743\u62E6\u622A\uFF1A\u53EA\u6709\u4EA4\u6613\u53D1\u8D77\u65B9\u3010${this.getPlayer(trade.senderId)?.name || trade.senderId}\u3011\u6709\u6743\u64A4\u56DE\u63D0\u8BAE`
      };
    }
    const sender = this.getPlayer(trade.senderId);
    trade.status = "CANCELLED";
    this.emit("TRADE_CANCELLED", `\u3010${sender?.name || trade.senderId}\u3011\u64A4\u56DE\u4E86\u4EA4\u6613\u63D0\u8BAE\u3002`, {
      tradeId: trade.id,
      senderId: trade.senderId
    });
    this.activeTrade = null;
    return { success: true, message: "\u4EA4\u6613\u63D0\u8BAE\u5DF2\u6210\u529F\u64A4\u56DE" };
  }
  /**
   * 估算玩家的总净资产：净资产 = 现金 + 所有地产的抵押价格 - 待付债务
   * 未抵押地产按抵押价格计入；已抵押地产现值已转为现金不再重复计入；不计加盖房屋原价；扣除待付债务。
   */
  calculateTotalAsset(player) {
    let asset = player.cash;
    if (this.pendingDebt && this.pendingDebt.debtorId === player.id) {
      asset -= this.pendingDebt.amount;
    }
    for (const debt of this.debtQueue) {
      if (debt.debtorId === player.id) {
        asset -= debt.amount;
      }
    }
    for (const tileId of player.properties) {
      const tileDef = getTile(tileId);
      const tileRuntime = this.tiles[tileId];
      if (tileRuntime && !tileRuntime.isMortgaged) {
        asset += calculateMortgageValue(tileDef, tileRuntime.houses);
      }
    }
    return asset;
  }
  /**
   * 获取用于前端渲染或网络同步的纯数据快照
   */
  getSnapshot() {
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
      winnerTeamId: this.winnerTeamId,
      isGameOver: this.isGameOver(),
      auction: this.auctionState ? JSON.parse(JSON.stringify(this.auctionState)) : null,
      pendingDebt: this.pendingDebt ? JSON.parse(JSON.stringify(this.pendingDebt)) : null,
      debtQueue: JSON.parse(JSON.stringify(this.debtQueue)),
      activeTrade: this.activeTrade ? JSON.parse(JSON.stringify(this.activeTrade)) : null,
      assetHistory: JSON.parse(JSON.stringify(this.assetHistory))
    };
  }
};

// packages/core/dist/ai/strategy.js
function allied(view, a, b) {
  return a.id === b.id || view.config.gameMode === "TEAM_2V2" && !!a.teamId && a.teamId === b.teamId;
}
function expectedRent(view, id) {
  const state = view.tiles[id], tile = getTile(id), owner = view.players.find((p) => p.id === state.ownerId);
  if (!owner || owner.isBankrupt || state.isMortgaged || !view.config.jailRentCollection && owner.inJail)
    return 0;
  if (tile.type === "PROPERTY") {
    const full = getColorGroupTiles(tile.colorGroup).every((t) => view.tiles[t.id].ownerId === owner.id && !view.tiles[t.id].isMortgaged);
    return (tile.rentTiers?.[state.houses] ?? 0) * (state.houses === 0 && full ? 2 : 1);
  }
  const count = view.tiles.filter((t) => t.ownerId === owner.id && getTile(t.id).type === tile.type).length;
  if (tile.type === "AIRPORT")
    return AIRPORT_RENTS[Math.max(0, count - 1)] ?? 0;
  if (tile.type === "UTILITY")
    return 7 * (count > 1 ? UTILITY_MULTIPLIERS.both : UTILITY_MULTIPLIERS.single);
  return 0;
}
function cashBuffer(view, player) {
  const rents = view.tiles.map((t) => {
    const owner = view.players.find((p) => p.id === t.ownerId);
    return owner && !allied(view, player, owner) ? expectedRent(view, t.id) : 0;
  }).filter((r) => r > 0);
  const average2 = rents.length ? rents.reduce((a, b) => a + b, 0) / rents.length : 0;
  let upcoming = 0;
  for (let sum = 2; sum <= 12; sum++) {
    const id = (player.position + sum) % 40, owner = view.players.find((p) => p.id === view.tiles[id].ownerId);
    if (owner && !allied(view, player, owner))
      upcoming += expectedRent(view, id) * (6 - Math.abs(7 - sum)) / 36;
  }
  return Math.ceil(Math.max(75e4, view.config.salaryAmount * 0.4, average2, upcoming * 1.5));
}
function propertyMultiplier(view, player, id, owned = new Set(player.properties)) {
  const tile = getTile(id);
  if (tile.colorGroup) {
    const others = getColorGroupTiles(tile.colorGroup).filter((t) => t.id !== id);
    if (others.every((t) => owned.has(t.id)))
      return 1.9;
    const enemies = view.players.filter((p) => !p.isBankrupt && !allied(view, player, p));
    if (enemies.some((p) => others.every((t) => view.tiles[t.id].ownerId === p.id)))
      return 1.5;
    const teamComplete = others.every((t) => {
      const owner = view.players.find((p) => p.id === view.tiles[t.id].ownerId);
      return owner && allied(view, player, owner);
    });
    if (teamComplete)
      return 1.4;
    return others.some((t) => owned.has(t.id)) ? 1.25 : 1;
  }
  if (tile.type === "AIRPORT")
    return Math.min(1.6, 1 + [...owned].filter((p) => getTile(p).type === "AIRPORT" && p !== id).length * 0.2);
  if (tile.type === "UTILITY")
    return [...owned].some((p) => p !== id && getTile(p).type === "UTILITY") ? 1.3 : 0.9;
  return 0;
}
function purchaseBudget(view, player, id) {
  return Math.max(0, Math.floor(Math.min(player.cash - cashBuffer(view, player), (getTile(id).price ?? 0) * propertyMultiplier(view, player, id))));
}
function liquidationPriority(view, player, id) {
  const tile = getTile(id);
  if (!tile.colorGroup)
    return player.properties.filter((p) => getTile(p).type === tile.type).length > 1 ? 3 : 1;
  const group = getColorGroupTiles(tile.colorGroup);
  if (group.every((t) => view.tiles[t.id].ownerId === player.id))
    return 3;
  const broken = group.some((t) => {
    const owner = view.players.find((p) => p.id === view.tiles[t.id].ownerId);
    return owner && !allied(view, player, owner);
  });
  return broken && group.filter((t) => view.tiles[t.id].ownerId === player.id).length === 1 ? 0 : 1;
}
function chooseLiquidation(view, player, options) {
  const score = (o) => {
    const tile = getTile(o.tileId), state = view.tiles[o.tileId];
    const rank = o.type === "SELL" ? 2 : liquidationPriority(view, player, o.tileId);
    const proceeds = o.type === "SELL" ? (tile.houseCost ?? 0) / 2 : calculateMortgageValue(tile, state.houses);
    const loss = o.type === "SELL" ? (tile.rentTiers?.[state.houses] ?? 0) - (tile.rentTiers?.[state.houses - 1] ?? 0) : expectedRent(view, o.tileId);
    return rank * 1e9 + Math.max(0, loss) / Math.max(1, proceeds) * 1e6 + o.tileId;
  };
  return [...options].sort((a, b) => score(a) - score(b))[0];
}

// packages/core/dist/ai/MonopolyAI.js
var MonopolyAI = class {
  // 记录最近一次主动提议交易的玩家与轮次标识，防止同一回合内无限重复提议
  static memory = /* @__PURE__ */ new WeakMap();
  static view(engine) {
    return { players: engine.getAllPlayers(), tiles: engine.getAllTileRuntimes(), config: engine.config };
  }
  static recall(engine) {
    let data = this.memory.get(engine);
    if (!data) {
      data = { round: engine.getCurrentRound(), proactive: /* @__PURE__ */ new Set(), counters: /* @__PURE__ */ new Map() };
      this.memory.set(engine, data);
    }
    if (data.round !== engine.getCurrentRound()) {
      data.round = engine.getCurrentRound();
      data.proactive.clear();
      data.counters.clear();
    }
    return data;
  }
  /**
   * 执行单步 AI 决策并返回是否执行了动作
   */
  static executeStep(engine, automatedPlayers) {
    if (engine.isGameOver())
      return false;
    const controls = (player) => automatedPlayers ? automatedPlayers.has(player.id) : player.isAI;
    const activeTrade = engine.getActiveTrade();
    if (activeTrade && activeTrade.status === "PENDING") {
      const receiver = engine.getPlayer(activeTrade.receiverId);
      if (receiver && controls(receiver)) {
        return this.handleAITradeResponse(engine, activeTrade);
      }
      return false;
    }
    const phase = engine.getTurnPhase();
    if (phase === "AUCTION") {
      const auction = engine.getAuctionState();
      if (!auction)
        return false;
      const currentBidder = engine.getPlayer(auction.currentBidderId);
      if (!currentBidder || !controls(currentBidder))
        return false;
      if (auction.highestBidderId && engine.areTeammates(currentBidder.id, auction.highestBidderId)) {
        return engine.passAuction().success;
      }
      const maxBidLimit = purchaseBudget(this.view(engine), currentBidder, auction.tileId);
      const nextBid = auction.highestBid + auction.minIncrement;
      if (nextBid <= maxBidLimit && nextBid <= currentBidder.cash) {
        return engine.bidAuction(nextBid).success;
      } else {
        return engine.passAuction().success;
      }
    }
    if (phase === "BANKRUPTCY_CLEARING") {
      const debt = engine.getDebtState();
      if (!debt)
        return false;
      const debtor = engine.getPlayer(debt.debtorId);
      if (!debtor || !controls(debtor))
        return false;
      if (debtor.cash >= debt.amount) {
        engine.resolveDebt();
        return true;
      }
      const options = [];
      for (const tileId of debtor.properties) {
        if (engine.canMortgageProperty(debtor.id, tileId).success)
          options.push({ type: "MORTGAGE", tileId });
        if (engine.canSellHouse(debtor.id, tileId).success)
          options.push({ type: "SELL", tileId });
      }
      const option2 = chooseLiquidation(this.view(engine), debtor, options);
      if (option2)
        return option2.type === "SELL" ? engine.sellHouse(option2.tileId).success : engine.mortgageProperty(option2.tileId).success;
      if (debtor.cash >= debt.amount) {
        engine.resolveDebt();
        return true;
      }
      engine.bankrupt();
      return true;
    }
    const currentPlayer = engine.getCurrentPlayer();
    if (!currentPlayer || !controls(currentPlayer))
      return false;
    switch (phase) {
      case "TURN_START": {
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
      case "AWAITING_BUY_DECISION": {
        const tile = getTile(currentPlayer.position);
        const price = tile.price || 0;
        if (price <= purchaseBudget(this.view(engine), currentPlayer, tile.id)) {
          engine.buyProperty();
        } else {
          engine.passProperty();
        }
        return true;
      }
      case "ACTIONS_ALLOWED": {
        const view = this.view(engine), buffer = cashBuffer(view, currentPlayer);
        const redeem = currentPlayer.properties.filter((id) => engine.getTileRuntime(id).isMortgaged && engine.canUnmortgageProperty(currentPlayer.id, id).success && currentPlayer.cash - calculateUnmortgageCost(getTile(id), engine.getTileRuntime(id)) >= buffer).sort((a, b) => propertyMultiplier(view, currentPlayer, b) - propertyMultiplier(view, currentPlayer, a) || a - b)[0];
        if (redeem !== void 0)
          return engine.unmortgageProperty(redeem).success;
        const supply = 32 - view.tiles.reduce((sum, t) => sum + (t.houses < 5 ? t.houses : 0), 0);
        if (view.config.gameMode !== "TEAM_2V2" || supply > 8) {
          const builds = currentPlayer.properties.filter((id) => engine.canBuildHouse(currentPlayer.id, id).success && currentPlayer.cash - (getTile(id).houseCost ?? 0) >= buffer + view.config.salaryAmount * 0.5);
          builds.sort((a, b) => {
            const gain = (id) => {
              const t = getTile(id), level = engine.getTileRuntime(id).houses;
              return ((t.rentTiers?.[level + 1] ?? 0) - expectedRent(view, id)) / Math.max(1, t.houseCost ?? 1);
            };
            return gain(b) - gain(a) || a - b;
          });
          if (builds.length)
            return engine.buildHouse(builds[0]).success;
        }
        const tradeKey = `${currentPlayer.id}_${engine.getCurrentRound()}`;
        const memory = this.recall(engine);
        if (!memory.proactive.has(tradeKey) && currentPlayer.cash > buffer + 1e6 && engine.config.allowTrading) {
          memory.proactive.add(tradeKey);
          const proposed = this.tryProactiveTrade(engine, currentPlayer);
          if (proposed) {
            return true;
          }
        }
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
  static handleAITradeResponse(engine, trade) {
    const aiPlayer = engine.getPlayer(trade.receiverId);
    const opponent = engine.getPlayer(trade.senderId);
    if (!aiPlayer || !opponent) {
      engine.rejectTrade(trade.receiverId);
      return true;
    }
    const view = this.view(engine);
    const afterTrade = new Set(aiPlayer.properties.filter((id) => !trade.requestedPropertyIds.includes(id)).concat(trade.offeredPropertyIds));
    let receivedVal = trade.offeredCash;
    for (const tileId of trade.offeredPropertyIds) {
      const tile = getTile(tileId);
      const base = tile.price ?? 1e6;
      let val = base * propertyMultiplier(view, aiPlayer, tileId, afterTrade);
      if (engine.getTileRuntime(tileId).isMortgaged)
        val = Math.max(0, val - calculateUnmortgageCost(tile, engine.getTileRuntime(tileId)));
      receivedVal += val;
    }
    let givenVal = trade.requestedCash;
    for (const tileId of trade.requestedPropertyIds) {
      const tile = getTile(tileId);
      const base = tile.price ?? 1e6;
      let val = base;
      if (tile.colorGroup) {
        const groupTiles = getColorGroupTiles(tile.colorGroup);
        const ownedInGroup = aiPlayer.properties.filter((id) => getTile(id).colorGroup === tile.colorGroup);
        if (ownedInGroup.length >= groupTiles.length) {
          val = base * 3.5;
        } else {
          const opponentAfter = new Set(opponent.properties.filter((id) => !trade.offeredPropertyIds.includes(id)).concat(trade.requestedPropertyIds));
          if (!allied(view, aiPlayer, opponent) && groupTiles.every((t) => opponentAfter.has(t.id))) {
            val = base * 2.2;
          } else {
            val = base * 1.1;
          }
        }
      } else if (tile.type === "AIRPORT") {
        val = base * 1.4;
      }
      if (engine.getTileRuntime(tileId).isMortgaged)
        val = Math.max(0, val - calculateUnmortgageCost(tile, engine.getTileRuntime(tileId)));
      givenVal += val;
    }
    const reserve = cashBuffer(view, aiPlayer);
    if (trade.requestedCash > trade.offeredCash && aiPlayer.cash + trade.offeredCash - trade.requestedCash < reserve) {
      return engine.rejectTrade(aiPlayer.id).success;
    }
    if (receivedVal >= givenVal * 1.05) {
      const result = engine.acceptTrade(aiPlayer.id);
      return result.success || engine.rejectTrade(aiPlayer.id).success;
    } else if (receivedVal >= givenVal * 0.6) {
      const diffCash = Math.round((givenVal * 1.1 - receivedVal) / 1e5) * 1e5;
      const counterCash = trade.offeredCash + diffCash;
      const memory = this.recall(engine), key = [aiPlayer.id, opponent.id].sort().join(":");
      const attempts = memory.counters.get(key) ?? 0;
      if (attempts < 2 && opponent.cash >= counterCash && counterCash > trade.offeredCash && aiPlayer.cash + counterCash - trade.requestedCash >= reserve) {
        const counterRes = engine.counterTrade(aiPlayer.id, {
          offeredPropertyIds: trade.requestedPropertyIds,
          offeredCash: trade.requestedCash,
          requestedPropertyIds: trade.offeredPropertyIds,
          requestedCash: counterCash
        });
        if (counterRes.success) {
          memory.counters.set(key, attempts + 1);
          return true;
        }
      }
      engine.rejectTrade(aiPlayer.id);
      return true;
    } else {
      engine.rejectTrade(aiPlayer.id);
      return true;
    }
  }
  /**
   * AI 尝试主动发起交易（渴望集齐最后一块缺失的色组地产）
   */
  static tryProactiveTrade(engine, ai) {
    const colorGroups = [
      "BROWN",
      "LIGHT_BLUE",
      "PINK",
      "ORANGE",
      "RED",
      "YELLOW",
      "GREEN",
      "DARK_BLUE"
    ];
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
                const basePrice = missingTile.price ?? 1e6;
                const reserve = cashBuffer(this.view(engine), ai);
                const mortgageDiscount = targetTileState.isMortgaged ? calculateUnmortgageCost(missingTile, targetTileState) : 0;
                const offerCash = Math.min(Math.max(0, Math.round(basePrice * 1.3) - mortgageDiscount), ai.cash - reserve);
                if (offerCash > 0) {
                  const res = engine.proposeTrade({
                    receiverId: opponent.id,
                    offeredPropertyIds: [],
                    offeredCash: offerCash,
                    requestedPropertyIds: [missingTile.id],
                    requestedCash: 0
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
};

// packages/client/test/balance-simulation.ts
var args = process.argv.slice(2);
var option = (key, fallback) => {
  const i = args.indexOf(key);
  return i < 0 ? fallback : args[i + 1];
};
var games = Number(option("--games", "10000"));
var output = option("--out", "tmp/balance-results.json");
if (!Number.isInteger(games) || games < 1) throw new Error("--games must be a positive integer");
var cohorts = [{ name: "4\u4EBA\u9ED8\u8BA4", n: 4, auction: false, trade: false, team: false }, { name: "4\u4EBA\u62CD\u5356\u4EA4\u6613", n: 4, auction: true, trade: true, team: false }, { name: "2\u4EBA\u9ED8\u8BA4", n: 2, auction: false, trade: false, team: false }, { name: "2v2\u62CD\u5356", n: 4, auction: true, trade: false, team: true }];
var stats = cohorts.map((c) => ({ ...c, games: 0, finished: 0, limited: 0, stalled: 0, firstBankruptcy: [], rounds: [], wins: [0, 0, 0, 0], bankruptcies: 0, cardBankruptcies: 0, decisions: 0, decisionMs: 0, decisionMaxMs: 0 }));
var start = performance.now();
for (let game = 0; game < games; game++) {
  const index = game % 4, s = stats[index];
  s.games++;
  let seed = 7534106 + Math.floor(game / 4) * 7919 + index * 104729 >>> 0;
  const rng = () => {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  };
  const engine = new MonopolyEngine(Array.from({ length: s.n }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}`, isAI: true })), { victoryCondition: "MAX_TURNS", maxTurnLimit: 120, mandatoryAuction: s.auction, allowTrading: s.trade, gameMode: s.team ? "TEAM_2V2" : "FREE_FOR_ALL" }, rng);
  let first = 0, chargeSource = "";
  const originalCharge = engine.chargePlayerMoney;
  engine.chargePlayerMoney = function(...values) {
    const old = chargeSource;
    chargeSource = values[3];
    try {
      return originalCharge.apply(this, values);
    } finally {
      chargeSource = old;
    }
  };
  engine.on((e) => {
    if (e.type === "BANKRUPT") {
      if (!first) first = engine.getCurrentRound();
      s.bankruptcies++;
      if (chargeSource === "CARD" || engine.getDebtState()?.source === "CARD") s.cardBankruptcies++;
    }
  });
  engine.start();
  let actions = 0;
  while (!engine.isGameOver() && actions++ < 4e4) {
    const before = performance.now();
    const acted = MonopolyAI.executeStep(engine);
    const elapsed = performance.now() - before;
    s.decisionMs += elapsed;
    s.decisionMaxMs = Math.max(s.decisionMaxMs, elapsed);
    s.decisions++;
    if (!acted) {
      s.stalled++;
      break;
    }
    if (actions % 200 === 0) engine.eventHistory.length = 0;
  }
  if (!engine.isGameOver()) {
    if (actions >= 4e4) s.stalled++;
  } else {
    s.finished++;
    s.rounds.push(Math.min(engine.getCurrentRound(), 120));
    const alive = engine.getActivePlayers();
    const natural = s.team ? new Set(alive.map((p) => p.teamId)).size <= 1 : alive.length <= 1;
    if (!natural) s.limited++;
    const winner = engine.getWinner();
    if (winner) s.wins[Number(winner.id.slice(1)) - 1]++;
  }
  if (first) s.firstBankruptcy.push(first);
  if ((game + 1) % 1e3 === 0) console.log(`${game + 1}/${games} games, ${((performance.now() - start) / 1e3).toFixed(1)}s`);
}
var average = (v) => v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
var deck = (cards) => ({ cards: cards.length, bankIn: cards.filter((c) => c.action === "COLLECT_MONEY").reduce((s, c) => s + (c.amount ?? 0), 0), bankOut: cards.filter((c) => c.action === "PAY_MONEY").reduce((s, c) => s + (c.amount ?? 0), 0), transfers: cards.filter((c) => c.action === "PAY_TO_PLAYERS" || c.action === "COLLECT_FROM_PLAYERS").map((c) => ({ id: c.id, perPlayer: c.amount })), repairs: cards.filter((c) => c.action === "PROPERTY_REPAIRS").map((c) => ({ id: c.id, house: c.houseAmount, hotel: c.hotelAmount })) });
var report = { label: option("--label", "candidate"), seed: "0x72f61a + paired index * 7919 + cohort * 104729", roundLimit: 120, totalGames: games, seconds: (performance.now() - start) / 1e3, cohorts: stats.map((s) => ({ ...s, firstBankruptcy: void 0, rounds: void 0, avgFirstBankruptcy: average(s.firstBankruptcy), gamesWithBankruptcy: s.firstBankruptcy.length, avgRounds: average(s.rounds), decisionMeanMs: s.decisionMs / s.decisions })), decks: { chance: deck(CHANCE_CARDS), chest: deck(COMMUNITY_CHEST_CARDS) } };
writeFileSync(output, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.cohorts.map((c) => ({ name: c.name, games: c.games, finished: c.finished, limited: c.limited, stalled: c.stalled, first: c.avgFirstBankruptcy, rounds: c.avgRounds, decisionMeanMs: c.decisionMeanMs })), null, 2));
if (stats.some((s) => s.stalled > 0 || s.finished !== s.games)) process.exitCode = 1;
