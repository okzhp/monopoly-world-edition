import { DiceRollResult } from '../types/index.js';
import { randomIndex } from '../random.js';

export class DiceRoller {
  private customQueue: [number, number][] = [];

  constructor(private readonly rng?: () => number) {}

  /**
   * 投掷两枚 6 面骰子
   * @param currentConsecutiveDoubles 当前玩家此前已连续掷出的双数次数
   */
  public roll(currentConsecutiveDoubles: number = 0): DiceRollResult {
    let die1: number;
    let die2: number;

    if (this.customQueue.length > 0) {
      const fixed = this.customQueue.shift()!;
      die1 = fixed[0];
      die2 = fixed[1];
    } else {
      die1 = randomIndex(6, this.rng) + 1;
      die2 = randomIndex(6, this.rng) + 1;
    }

    const isDoubles = die1 === die2;
    const consecutiveDoubles = isDoubles ? currentConsecutiveDoubles + 1 : 0;

    return {
      die1,
      die2,
      total: die1 + die2,
      isDoubles,
      consecutiveDoubles,
    };
  }

  /**
   * 注入预设的骰子点数（用于单元测试或特定剧本演示）
   */
  public enqueueRoll(die1: number, die2: number): void {
    if (!Number.isInteger(die1) || die1 < 1 || die1 > 6 || !Number.isInteger(die2) || die2 < 1 || die2 > 6) {
      throw new Error(`Invalid dice values: [${die1}, ${die2}]`);
    }
    this.customQueue.push([die1, die2]);
  }

  /**
   * 清空预设骰子队列
   */
  public clearQueue(): void {
    this.customQueue = [];
  }
}
