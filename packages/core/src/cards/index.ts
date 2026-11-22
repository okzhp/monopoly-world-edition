import { CardDefinition, CardDeckType } from '../types/index.js';
import { CHANCE_CARDS, COMMUNITY_CHEST_CARDS } from './cardsData.js';
export { CHANCE_CARDS, COMMUNITY_CHEST_CARDS };
export interface CardDeckSave { chance: string[]; chest: string[]; remaining: { CHANCE: number; COMMUNITY_CHEST: number } }

/** Played cards return to the bottom. Only after a complete pass is the whole
 * available deck shuffled; held jail cards stay outside until actually returned. */
export class CardDeckManager {
  private chanceDrawPile: CardDefinition[] = [];
  private chestDrawPile: CardDefinition[] = [];
  private remaining = { CHANCE: 0, COMMUNITY_CHEST: 0 };
  constructor(private readonly rng: () => number = Math.random) { this.reset(); }
  public reset(): void {
    this.chanceDrawPile = this.shuffle([...CHANCE_CARDS]);
    this.chestDrawPile = this.shuffle([...COMMUNITY_CHEST_CARDS]);
    this.remaining.CHANCE = this.chanceDrawPile.length;
    this.remaining.COMMUNITY_CHEST = this.chestDrawPile.length;
  }
  private shuffle<T>(array: T[]): T[] {
    const list = [...array];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  public drawCard(deck: CardDeckType): CardDefinition {
    let pile = deck === 'CHANCE' ? this.chanceDrawPile : this.chestDrawPile;
    if (!pile.length) throw new Error('没有可抽取的卡牌');
    if (this.remaining[deck] === 0) {
      pile = this.shuffle(pile);
      if (deck === 'CHANCE') this.chanceDrawPile = pile;
      else this.chestDrawPile = pile;
      this.remaining[deck] = pile.length;
    }
    this.remaining[deck]--;
    return pile.shift()!;
  }
  public returnCard(card: CardDefinition): void {
    const pile = card.deck === 'CHANCE' ? this.chanceDrawPile : this.chestDrawPile;
    pile.push(card);
  }
  public getDeckStatus() {
    return {
      chanceRemaining: this.remaining.CHANCE,
      chanceDiscarded: this.chanceDrawPile.length - this.remaining.CHANCE,
      chestRemaining: this.remaining.COMMUNITY_CHEST,
      chestDiscarded: this.chestDrawPile.length - this.remaining.COMMUNITY_CHEST,
    };
  }
  public exportState(): CardDeckSave {
    return { chance: this.chanceDrawPile.map(c => c.id), chest: this.chestDrawPile.map(c => c.id), remaining: { ...this.remaining } };
  }
  public restoreState(state: CardDeckSave): void {
    const restore = (ids: string[], cards: readonly CardDefinition[], count: number) => {
      if (!Array.isArray(ids) || new Set(ids).size !== ids.length || !Number.isInteger(count) || count < 0 || count > ids.length) throw new Error('无效的牌堆存档');
      return ids.map(id => { const card = cards.find(c => c.id === id); if (!card) throw new Error('存档包含未知卡牌'); return card; });
    };
    const chance = restore(state.chance, CHANCE_CARDS, state.remaining.CHANCE);
    const chest = restore(state.chest, COMMUNITY_CHEST_CARDS, state.remaining.COMMUNITY_CHEST);
    this.chanceDrawPile = chance; this.chestDrawPile = chest; this.remaining = { ...state.remaining };
  }
}
