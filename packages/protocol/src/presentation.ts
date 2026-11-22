import { GameEvent, PlayerState, getTile } from '@monopoly/core';
function formatCurrency(amount: number): string { const value = amount / 10000; return String.fromCharCode(36) + (Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)))); }
function getPlayerShortBadge(player: {id:string;name:string}): string { return (player.id.match(/\d+/) || player.name.match(/\d+/))?.[0] ?? '1'; }
/** Count the readable body, excluding player labels, money, spaces and punctuation. */
export function getPopupDuration(text: string, players: readonly PlayerState[] = []): number {
  let body = text;
  for (const player of [...players].sort((a, b) => b.name.length - a.name.length)) {
    if (player.name) body = body.split(player.name).join('');
  }
  body = body.replace(/P\d+(?:[（(](?:人类|AI)[）)])?/gi, '')
    .replace(/(?:\$|￥|¥)\s*[+-]?\d[\d,]*(?:\.\d+)?/g, '')
    .replace(/[\p{P}\p{S}\p{M}\p{Cf}\s]/gu, '');
  const length = Array.from(body).length;
  return length <= 10 ? 700 : length <= 15 ? 1200 : length <= 20 ? 1500 : 2000;
}

/** Engine log messages contain integer currency, including values below 10000.
 * Structured monetary fields distinguish money from dice, rounds and houses. */
export function formatEventLogMessage(event: GameEvent, players: readonly PlayerState[] = []): string {
  const values = new Set<number>();
  const monetaryKeys = /^(amount|cash|currentCash|remainingCash|price|rent|tax|salary|bonus|cost|principal|refund|mortgageValue|liquidationValue|highestBid|bid|bailCost|offeredCash|requestedCash|finalRent|baseRent|totalAssets|totalAsset)$/;
  const collect = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      if (monetaryKeys.test(key) && typeof item === 'number') values.add(item);
      else if (typeof item === 'object') collect(item);
    }
  };
  collect(event.data);
  let message = event.message;
  for (const player of players) {
    message = message.split(`【${player.name}】`).join(`P${getPlayerShortBadge(player)}（${player.isAI ? 'AI' : '人类'}）`);
  }
  message = message.replace(/【(?:玩家|电脑)\s*(\d+)\s*\((人类|AI)\)】/g, 'P$1（$2）')
    .replace(/玩家(?=P\d+（)/g, '');
  const normalized = message.replace(/\d{1,3}(?:,\d{3})+/g, value => value.replace(/,/g, ''));
  return normalized.replace(/\$?-?\d+(?:\.\d+)?/g, (raw, offset: number) => {
    const amount = Number(raw.replace('$', ''));
    const preceding = normalized.slice(Math.max(0, offset - 16), offset);
    const following = normalized.slice(offset + raw.length);
    if (/^\s*(?:栋|轮|回合|点|座|级|%)/.test(following)) return raw;
    if (/(?:玩家|电脑|P)\s*$/.test(preceding) || /房屋[：:]\s*$/.test(preceding)) return raw;
    if (amount === 0 && !raw.startsWith('$') && !/(?:现金|资金|债务|金额|余额|价格|租金|获利)[：:]?\s*$/.test(preceding)) return raw;
    return values.has(amount) || Math.abs(amount) >= 1000 || raw.startsWith('$') ? formatCurrency(amount) : raw;
  });
}

/** Short transient notices; the history panel retains the complete engine log. */
export function formatPopupEvent(event: GameEvent, players: readonly PlayerState[]): string {
  const data = event.data ?? {};
  const badge = (id: unknown) => {
    const player = players.find(p => p.id === id);
    return player ? `P${getPlayerShortBadge(player)}` : '';
  };
  const actor = badge(data.playerId ?? event.playerId);
  const tile = typeof data.tileId === 'number' ? getTile(data.tileId).name : '';
  const money = (value: unknown) => formatCurrency(Number(value ?? 0));
  switch (event.type) {
    case 'DICE_ROLLED': {
      const roll = data.roll as { die1: number; die2: number; total: number; isDoubles: boolean };
      return `${actor} ${roll.isDoubles ? '掷出双数' : '掷出'} ${roll.die1} + ${roll.die2} = ${roll.total}`;
    }
    case 'HOUSE_BUILT': {
      const subject = data.teammateLanding ? `${actor} 为队友 ${badge(data.ownerId)} 的` : `${actor} 的`;
      return `${subject} ${tile} 建筑+1${data.isHotel ? '（地标大厦）' : ''}`;
    }
    case 'PROPERTY_BOUGHT': return data.success ? `${actor} 买下${tile} ${money(data.price)}` : `${actor} 现金不足，无法购买${tile}`;
    case 'PROPERTY_PASSED': return `${actor}放弃购买${tile}`;
    case 'RENT_PAID': return Number(data.rent) === 0 ? '本次免租' : `${badge(data.payerId)} 支付${tile}租金 ${money(data.rent)}`;
    case 'PROPERTY_MORTGAGED': return `${actor} 抵押${tile}，获得 ${money(data.mortgageValue)}`;
    case 'PROPERTY_UNMORTGAGED': return `${actor} 赎回${tile}，支付 ${money(data.cost)}`;
    case 'HOUSE_SOLD': return `${actor} 拆卖${tile}一栋建筑，获得 ${money(data.refund)}`;
    case 'TAX_PAID': return `${actor} 缴纳${tile} ${money(data.tax)}`;
    case 'PASS_GO': return `${actor} 领取薪资 ${money(data.salary)}`;
  }
  let text = event.message;
  for (const player of players) text = text.split(`【${player.name}】`).join(`P${getPlayerShortBadge(player)}`);
  return formatEventLogMessage({ ...event, message: text })
    .replace(/[🏦🏗️🏠]/gu, '').replace(/【|】/g, '')
    .replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '')
    .replace(/成功|定期|顺时针|此前|依法|地产/g, '')
    .replace(/抽取了/g, '抽到').replace(/！|。/g, '').trim();
}

const presentationNotices = new Set(['CARD_DRAWN','RENT_PAID','TAX_PAID','HOUSE_BUILT','HOUSE_SOLD','PROPERTY_BOUGHT','PROPERTY_PASSED','PROPERTY_MORTGAGED','PROPERTY_UNMORTGAGED','FREE_PARKING_COLLECTED','PASS_GO','OUT_OF_JAIL','AUCTION_CONCLUDED','TRADE_ACCEPTED','TRADE_REJECTED','BANKRUPT']);
export function presentationDuration(event: GameEvent, players: readonly PlayerState[]): number {
 if(event.type==='PLAYER_MOVE')return Math.abs(Number(event.data?.steps??0))*150;
 if(event.type==='DICE_ROLLED')return 700+((event.data?.roll as {isDoubles?:boolean})?.isDoubles?getPopupDuration(formatPopupEvent(event,players),players):0);
 if(event.type==='SENT_TO_JAIL'&&event.data?.position===10)return getPopupDuration(formatPopupEvent(event,players),players)+150;
 return presentationNotices.has(event.type)?getPopupDuration(formatPopupEvent(event,players),players):0;
}
