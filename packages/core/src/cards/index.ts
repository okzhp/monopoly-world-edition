import { CardDefinition, CardDeckType } from '../types/index.js';
import { randomIndex } from '../random.js';
import { CHANCE_CARDS, COMMUNITY_CHEST_CARDS } from './cardsData.js';
export { CHANCE_CARDS, COMMUNITY_CHEST_CARDS };
export interface CardDeckSave { version?: 2 | 3; chance: string[]; chest: string[]; remaining: { CHANCE: number; COMMUNITY_CHEST: number } }
const NEW_CHANCE_IDS = new Set(['CHANCE_pay_players_4', 'CHANCE_collect_players_4']);

/** Played cards return to the bottom. Only after a complete pass is the whole
 * available deck shuffled; held jail cards stay outside until actually returned. */
export class CardDeckManager {
  private chanceDrawPile: CardDefinition[] = [];
  private chestDrawPile: CardDefinition[] = [];
  private remaining = { CHANCE: 0, COMMUNITY_CHEST: 0 };
  constructor(private readonly rng?: () => number) { this.reset(); }
  public reset(): void {
    this.chanceDrawPile = this.shuffle([...CHANCE_CARDS]);
    this.chestDrawPile = this.shuffle([...COMMUNITY_CHEST_CARDS]);
    this.remaining.CHANCE = this.chanceDrawPile.length;
    this.remaining.COMMUNITY_CHEST = this.chestDrawPile.length;
  }
  private shuffle<T>(array: T[]): T[] {
    const list = [...array];
    for (let i = list.length - 1; i > 0; i--) {
      const j = randomIndex(i + 1, this.rng);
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
    if (!pile.some(existing => existing.id === card.id)) pile.push(card);
  }
  public returnJailCard(card: CardDefinition): void {
    // Existing games can still spend saved jail cards. The new decks contain none.
    if ((card.deck === 'CHANCE' ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS).some(c => c.id === card.id)) {
      this.returnCard(card);
    }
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
    return { version: 3, chance: this.chanceDrawPile.map(c => c.id), chest: this.chestDrawPile.map(c => c.id), remaining: { ...this.remaining } };
  }
  public restoreState(state: CardDeckSave): void {
    if (state.version === undefined) return; // The constructor already shuffled the replacement decks.
    const restore = (ids: string[], cards: readonly CardDefinition[], count: number) => {
      if (!Array.isArray(ids) || ids.length !== cards.length || new Set(ids).size !== ids.length || !Number.isInteger(count) || count < 0 || count > ids.length) throw new Error('无效的牌堆存档');
      return ids.map(id => { const card = cards.find(c => c.id === id); if (!card) throw new Error('存档包含未知卡牌'); return card; });
    };
    const addedCards = state.version === 2 ? CHANCE_CARDS.filter(card => NEW_CHANCE_IDS.has(card.id)) : [];
    const savedChanceCards = state.version === 2 ? CHANCE_CARDS.filter(card => !NEW_CHANCE_IDS.has(card.id)) : CHANCE_CARDS;
    const chance = restore(state.chance, savedChanceCards, state.remaining.CHANCE);
    const chest = restore(state.chest, COMMUNITY_CHEST_CARDS, state.remaining.COMMUNITY_CHEST);
    // Keep the current pass intact. The new cards enter play on the next shuffle.
    this.chanceDrawPile = [...chance, ...addedCards]; this.chestDrawPile = chest; this.remaining = { ...state.remaining };
  }
}
