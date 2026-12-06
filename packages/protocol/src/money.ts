/** Round engine amounts to the nearest whole displayed dollar. */
export function roundDisplayMoney(amount: number): number {
  const rounded = Math.round(Math.abs(amount) / 10_000);
  return amount < 0 && rounded ? -rounded : rounded;
}
