import { randomInt } from 'node:crypto';

const groups = [
  { adjectives: ['开心', '清甜', '害羞', '酸甜', '早熟'], nouns: ['梨', '橘子', '梅子', '蜜桃', '柚子', '青杏'] },
  { adjectives: ['勇敢', '迷路', '困倦', '贪吃', '好奇'], nouns: ['狐', '水獭', '企鹅', '小熊', '兔子', '河马'] },
  { adjectives: ['酥脆', '松软', '刚烤', '香甜', '圆滚'], nouns: ['吐司', '蛋挞', '松饼', '曲奇', '布丁'] },
  { adjectives: ['晴朗', '温柔', '发光', '遥远', '安静'], nouns: ['云', '晨星', '月亮', '晚霞', '海风'] },
];
const nicknames = groups.flatMap(({ adjectives, nouns }) =>
  adjectives.flatMap(adjective => nouns.map(noun => `${adjective}的${noun}`)),
);

export function validNickname(input: unknown): string | undefined {
  if (typeof input !== 'string') return;
  const name = input.trim();
  if (name && [...name].length <= 12 && !/[\p{C}]/u.test(name)) return name;
}

export function roomNickname(input: unknown, members: readonly { nickname: string }[] = []): string {
  const saved = validNickname(input);
  if (saved) return saved;
  const available = nicknames.filter(name => !members.some(member => member.nickname === name));
  return available[randomInt(available.length)];
}
