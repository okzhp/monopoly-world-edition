import { CardDefinition, CardDeckType } from '../types/index.js';
import { CHANCE_CARDS, COMMUNITY_CHEST_CARDS } from './cardsData.js';

export { CHANCE_CARDS, COMMUNITY_CHEST_CARDS };

/**
 * 卡牌牌堆管理器
 * 支持机会卡与命运行李箱牌堆的洗牌、抽取、放回底部与出狱许可证持有流转
 */
export class CardDeckManager {
  private chanceDrawPile: CardDefinition[] = [];
  private chanceDiscardPile: CardDefinition[] = [];

  private chestDrawPile: CardDefinition[] = [];
  private chestDiscardPile: CardDefinition[] = [];

  constructor(private readonly rng: () => number = Math.random) {
    this.reset();
  }

  /**
   * 重置并初始化两个牌堆
   */
  public reset(): void {
    this.chanceDrawPile = this.shuffle([...CHANCE_CARDS]);
    this.chanceDiscardPile = [];

    this.chestDrawPile = this.shuffle([...COMMUNITY_CHEST_CARDS]);
    this.chestDiscardPile = [];
  }

  /**
   * Fisher-Yates 数组洗牌
   */
  private shuffle<T>(array: T[]): T[] {
    const list = [...array];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /**
   * 抽取一张指定类型的卡牌
   */
  public drawCard(deck: CardDeckType): CardDefinition {
    const isChance = deck === 'CHANCE';
    let drawPile = isChance ? this.chanceDrawPile : this.chestDrawPile;
    const discardPile = isChance ? this.chanceDiscardPile : this.chestDiscardPile;

    if (drawPile.length === 0) {
      if (discardPile.length === 0) {
        // 若弃牌堆也空（理论上极罕见），重新加载初始卡池
        const initialCards = isChance ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS;
        drawPile = this.shuffle([...initialCards]);
      } else {
        // 将弃牌堆洗回抽牌堆
        drawPile = this.shuffle([...discardPile]);
        discardPile.length = 0;
      }

      if (isChance) {
        this.chanceDrawPile = drawPile;
      } else {
        this.chestDrawPile = drawPile;
      }
    }

    const card = drawPile.shift()!;
    return card;
  }

  /**
   * 将卡片归还到弃牌堆（出狱许可证使用后，或普通卡结算后）
   */
  public returnCard(card: CardDefinition): void {
    if (card.deck === 'CHANCE') {
      this.chanceDiscardPile.push(card);
    } else {
      this.chestDiscardPile.push(card);
    }
  }

  /**
   * 获取当前两牌堆剩余张数
   */
  public getDeckStatus(): {
    chanceRemaining: number;
    chanceDiscarded: number;
    chestRemaining: number;
    chestDiscarded: number;
  } {
    return {
      chanceRemaining: this.chanceDrawPile.length,
      chanceDiscarded: this.chanceDiscardPile.length,
      chestRemaining: this.chestDrawPile.length,
      chestDiscarded: this.chestDiscardPile.length,
    };
  }
}
