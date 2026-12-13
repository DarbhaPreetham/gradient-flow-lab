/** Convert correctly placed movable tiles into the percentage shown to the player. */
export function wovenPercentage(placed: number, movable: number): number {
  if (movable <= 0) return 100;
  return Math.max(0, Math.min(100, Math.round((placed / movable) * 100)));
}
