import type { CardDefinition, CardDeckType } from '../types/index.js';

function moneyCards(
  deck: CardDeckType,
  group: string,
  title: string,
  action: 'PAY_MONEY' | 'COLLECT_MONEY' | 'PAY_TO_PLAYERS' | 'COLLECT_FROM_PLAYERS',
  amounts: readonly number[],
): CardDefinition[] {
  return amounts.map((amount, index) => ({
    id: `${deck}_${group}_${index + 1}`,
    deck,
    title,
    description: `${title} ${amount}`,
    action,
    amount: amount * 10_000,
  }));
}

function movementCards(
  deck: CardDeckType,
  direction: 'forward' | 'back',
  distances: readonly number[],
  targets: readonly { id: number; name: string }[],
): CardDefinition[] {
  const forward = direction === 'forward';
  const verb = forward ? '前进' : '后退';
  return [
    ...distances.map((steps): CardDefinition => ({
      id: `${deck}_${direction}_${steps}`, deck, title: verb,
      description: `${verb} ${steps} 格`,
      action: forward ? 'ADVANCE_SPACES' : 'GO_BACK_SPACES', steps,
    })),
    ...targets.map(({ id, name }): CardDefinition => ({
      id: `${deck}_${direction}_to_${id}`, deck, title: verb,
      description: `${verb}到${name}`,
      action: forward ? 'ADVANCE_TO' : 'GO_BACK_TO', targetTileId: id,
    })),
  ];
}

const go = { id: 0, name: '起点' };
const parking = { id: 20, name: '停车场' };

export const CHANCE_CARDS: readonly CardDefinition[] = [
  ...moneyCards('CHANCE', 'pay_players', '付给其他玩家每人', 'PAY_TO_PLAYERS', [20, 30, 50, 100]),
  ...moneyCards('CHANCE', 'collect_players', '向其他玩家每人收取', 'COLLECT_FROM_PLAYERS', [20, 30, 50, 100]),
  ...moneyCards('CHANCE', 'bonus', '获得奖金', 'COLLECT_MONEY', [100, 100, 100, 80, 50, 20]),
  ...moneyCards('CHANCE', 'fine', '超速罚款', 'PAY_MONEY', [100, 100, 150]),
  ...movementCards('CHANCE', 'back', [4, 8], [go]),
  ...movementCards('CHANCE', 'forward', [4, 8], [go]),
];

export const COMMUNITY_CHEST_CARDS: readonly CardDefinition[] = [
  ...moneyCards('COMMUNITY_CHEST', 'work', '工作努力，奖励', 'COLLECT_MONEY', [100, 80, 50]),
  ...moneyCards('COMMUNITY_CHEST', 'interest', '银行利息', 'COLLECT_MONEY', [100, 80, 50]),
  ...moneyCards('COMMUNITY_CHEST', 'lottery', '彩票中奖', 'COLLECT_MONEY', [100, 80, 50]),
  ...moneyCards('COMMUNITY_CHEST', 'loss', '股市投资亏损', 'PAY_MONEY', [20, 50, 80, 100, 150]),
  ...moneyCards('COMMUNITY_CHEST', 'fine', '超速罚款', 'PAY_MONEY', [150, 100, 80]),
  ...movementCards('COMMUNITY_CHEST', 'back', [2, 5, 10], [go, parking]),
  ...movementCards('COMMUNITY_CHEST', 'forward', [2, 5, 10], [go, parking]),
];
