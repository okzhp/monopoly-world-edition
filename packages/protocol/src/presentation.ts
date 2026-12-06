import { CardDefinition, GameEvent, PlayerState, getTile } from '@monopoly/core';
import { roundDisplayMoney } from './money.js';

const money = (amount: unknown) => String(roundDisplayMoney(Number(amount ?? 0)));

export function playerLogLabel(player: PlayerState): string {
  const number = player.id.match(/\d+/)?.[0];
  const name = player.name.trim();
  if (name && !/^(?:玩家|电脑)\s*\d+\s*\((?:人类|AI)\)$/.test(name)) return name;
  return number ? 'P' + number : player.id;
}

/** Count readable text including displayed player names. */
export function getPopupDuration(text: string): number {
  const body = text.replace(/(?:\$|￥|¥)\s*[+-]?\d[\d,]*(?:\.\d+)?/g, '')
    .replace(/[\p{P}\p{S}\p{M}\p{Cf}\s]/gu, '');
  const length = Array.from(body).length;
  return length <= 10 ? 700 : length <= 15 ? 1200 : length <= 20 ? 1500 : 2000;
}

export function isVisibleLogEvent(event: GameEvent): boolean {
  return event.type !== 'LAND_ON_TILE' &&
    !((event.type === 'TURN_START' || event.type === 'TURN_END') && event.data?.isBonusRoll);
}

function eventPlayerLabel(id: unknown, players: readonly PlayerState[]): string {
  if (typeof id !== 'string') return '';
  const player = players.find(p => p.id === id);
  return player ? '【' + playerLogLabel(player) + '】' : /^p\d+$/i.test(id) ? '【' + id.toUpperCase() + '】' : '';
}

export function formatEventLogMessage(event: GameEvent, players: readonly PlayerState[] = []): string {
  const data = event.data ?? {};
  const label = (id: unknown) => eventPlayerLabel(id, players);
  const actor = label(data.playerId ?? event.playerId);
  const tile = typeof data.tileId === 'number' ? getTile(data.tileId).name : '';
  switch (event.type) {
    case 'GAME_START': return '游戏开始';
    case 'TURN_START': if (actor) return actor + '行动'; break;
    case 'TURN_END': if (actor) return actor + '回合结束'; break;
    case 'DICE_ROLLED': {
      const roll = data.roll as { die1: number; die2: number } | undefined;
      if (roll) return actor + '摇骰子[' + roll.die1 + ',' + roll.die2 + ']';
      break;
    }
    case 'PLAYER_MOVE': {
      if (typeof data.to === 'number') return actor + (Number(data.steps) < 0 ? '后退到' : '前进到') + getTile(data.to).name;
      break;
    }
    case 'PROPERTY_BOUGHT': return actor + (data.success ? '购买' : '无法购买') + tile;
    case 'PROPERTY_PASSED': return actor + '放弃购买' + tile;
    case 'HOUSE_BUILT':
      return actor + (data.teammateLanding ? '为队友' + label(data.ownerId) + '的' : '') + tile + '建筑+1';
    case 'HOUSE_SOLD': if (tile) return actor + '拆除' + tile + '建筑'; break;
    case 'RENT_PAID':
      if (data.rent === 0) return actor + '免租';
      if (typeof data.rent === 'number' && data.ownerId) return (label(data.payerId) || actor) + (data.paid === false ? '应付' : '支付') + money(data.rent) + '给' + label(data.ownerId);
      break;
    case 'PROPERTY_MORTGAGED': return actor + '抵押' + tile;
    case 'PROPERTY_UNMORTGAGED': return actor + '赎回' + tile;
    case 'TAX_PAID': return actor + '缴纳' + tile + ' ' + money(data.tax);
    case 'PASS_GO': return actor + '领取薪资' + money(data.salary);
    case 'FREE_PARKING_COLLECTED': return actor + '领取停车奖池' + money(data.bonus);
    case 'DEBT_PENDING': return actor + '欠款' + money(data.amount);
    case 'DEBT_RESOLVED': return actor + '偿还' + money(data.amount);
    case 'CARD_DRAWN': {
      const card = data.card as { deck: string; description: string; id: string } | undefined;
      if (card && /^(?:CHANCE|COMMUNITY_CHEST)_/.test(card.id)) {
        return actor + (card.deck === 'CHANCE' ? '机会' : '命运') + ' · ' + card.description;
      }
      break;
    }
    case 'SENT_TO_JAIL': return actor + '入狱';
    case 'OUT_OF_JAIL': return actor + '出狱';
    case 'AUCTION_CONCLUDED':
      return data.isSold ? label(data.winnerId) + '拍下' + tile + ' ' + money(data.finalPrice) : tile + '流拍';
  }

  const monetaryKeys = /^(amount|cash|currentCash|remainingCash|price|rent|tax|salary|bonus|cost|principal|refund|mortgageValue|liquidationValue|highestBid|bid|bailCost|offeredCash|requestedCash|finalRent|baseRent|totalAssets|totalAsset)$/;
  const values = new Set<number>();
  const collect = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      if (monetaryKeys.test(key) && typeof item === 'number') values.add(item);
      else if (typeof item === 'object') collect(item);
    }
  };
  collect(data);
  const normalizeAmounts = (text: string) => text.replace(/\d{1,3}(?:,\d{3})+/g, value => value.replace(/,/g, ''))
    .replace(/\$?-?\d+(?:\.\d+)?/g, (raw, offset: number, normalized: string) => {
      const value = Number(raw.replace('$', ''));
      const before = normalized.slice(0, offset);
      const after = normalized.slice(offset + raw.length);
      if (/^\s*(?:栋|轮|回合|点|座|级|%)/.test(after) || /(?:玩家|电脑|P)\s*$/.test(before)) return raw;
      return values.has(value) || Math.abs(value) >= 1000 || raw.startsWith('$') ? money(value) : raw;
    });
  return event.message.split(/(【[^】]*】)/g).map(part => {
    if (!part.startsWith('【')) return normalizeAmounts(part);
    const player = players.find(p => p.name === part.slice(1, -1));
    return player ? '【' + playerLogLabel(player) + '】' : part.replace(/^【(?:玩家|电脑)\s*(\d+)\s*\((?:人类|AI)\)】$/, '【P$1】');
  }).join('').trim();
}

export function formatPopupEvent(event: GameEvent, players: readonly PlayerState[]): string {
  const data = event.data ?? {};
  const actor = eventPlayerLabel(data.playerId ?? event.playerId, players);
  switch (event.type) {
    case 'PLAYER_MOVE': {
      if (!actor || typeof data.to !== 'number' || data.steps === 0) return '';
      const movement = formatEventLogMessage(event, players);
      return Number(data.salary) > 0 ? movement + '，经过起点领取薪资' + money(data.salary) : movement;
    }
    case 'PROPERTY_BOUGHT':
      return actor && data.success === true && typeof data.tileId === 'number' ? formatEventLogMessage(event, players) : '';
    case 'PROPERTY_PASSED':
      return actor && typeof data.tileId === 'number' ? formatEventLogMessage(event, players) : '';
    case 'HOUSE_BUILT':
      return actor && typeof data.tileId === 'number' ? actor + getTile(data.tileId).name + '建筑+1' : '';
    case 'CARD_DRAWN': {
      const card = data.card as CardDefinition | undefined;
      if (!actor || !card) return '';
      const deck = card.deck === 'CHANCE' ? '机会' : '命运';
      let description = card.description;
      if (card.action === 'PAY_TO_PLAYERS') description = '付给每人' + money(card.amount);
      if (card.action === 'COLLECT_FROM_PLAYERS') description = '从每人处获得' + money(card.amount);
      return actor + '获得' + deck + '，' + description;
    }
    case 'RENT_PAID':
    case 'DEBT_RESOLVED': {
      const transfer = getRentTransfer(event);
      if (!transfer || typeof data.tileId !== 'number') return '';
      const payer = eventPlayerLabel(transfer.payerId, players);
      const recipient = eventPlayerLabel(transfer.recipientId, players);
      return payer && recipient ? payer + '在' + getTile(data.tileId).name + '交租' + money(data.rent ?? data.amount) + '给' + recipient : '';
    }
    default: return '';
  }
}

export interface RentTransfer {
  payerId: string;
  recipientId: string;
}

export function getRentTransfer(event: GameEvent): RentTransfer | undefined {
  const data = event.data ?? {};
  if (event.type === 'RENT_PAID' && data.paid === true && Number(data.rent) > 0 &&
    typeof data.payerId === 'string' && typeof data.ownerId === 'string') {
    return { payerId: data.payerId, recipientId: data.ownerId };
  }
  if (event.type === 'DEBT_RESOLVED' && Number(data.amount) > 0 &&
    typeof data.debtorId === 'string' && typeof data.rentRecipientId === 'string') {
    return { payerId: data.debtorId, recipientId: data.rentRecipientId };
  }
}

export const DICE_ROLL_DURATION_MS = 700;
export const RENT_TRANSFER_DURATION_MS = 550;

export function describeEventNotice(event: GameEvent, players: readonly PlayerState[]) {
  const notice = formatPopupEvent(event, players);
  const rentTransfer = getRentTransfer(event);
  const durationMs = Math.max(notice ? getPopupDuration(notice) : 0, rentTransfer ? RENT_TRANSFER_DURATION_MS : 0);
  return { notice, rentTransfer, durationMs };
}

export function eventNoticeDuration(event: GameEvent, players: readonly PlayerState[]): number {
  return describeEventNotice(event, players).durationMs;
}

export function presentationDuration(event: GameEvent, players: readonly PlayerState[]): number {
  if (event.type === 'DICE_ROLLED') return DICE_ROLL_DURATION_MS;
  if (event.type === 'SENT_TO_JAIL' && event.data?.position === 10) return 150;
  const notice = eventNoticeDuration(event, players);
  if (event.type !== 'PLAYER_MOVE') return notice;
  const travel = Math.abs(Number(event.data?.steps ?? 0)) * 150;
  return event.data?.fromDice === true ? Math.max(travel, notice) : travel + notice;
}
