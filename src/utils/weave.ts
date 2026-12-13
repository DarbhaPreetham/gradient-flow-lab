/** Two independent, smoothly varying texture cues, never destination labels. */
export function weaveTexture(index: number, cols: number, rows: number) {
  const u = (index % cols) / Math.max(1, cols - 1);
  const v = Math.floor(index / cols) / Math.max(1, rows - 1);
  return { angle: ((-55 + u * 110) * Math.PI) / 180, spacing: 0.12 + v * 0.16 };
}

export function drawWeave(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  index: number,
  cols: number,
  rows: number,
) {
  const { angle, spacing } = weaveTexture(index, cols, rows);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + size * 0.06, y + size * 0.06, size * 0.88, size * 0.88);
  ctx.clip();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate(angle);
  // A light halo keeps the dark threads distinguishable on every palette.
  for (const [color, width] of [
    ["rgba(255,255,255,0.95)", 0.055],
    ["rgba(12,12,20,0.9)", 0.025],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, size * width);
    ctx.beginPath();
    for (let offset = -1; offset <= 1; offset += spacing) {
      ctx.moveTo(-size, offset * size);
      ctx.lineTo(size, offset * size);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function swapTileContents<
  T extends { anchor: boolean; color: unknown; targetIndex: number },
>(tiles: T[], from: number, to: number): boolean {
  const a = tiles[from],
    b = tiles[to];
  if (!a || !b || a.anchor || b.anchor || from === to) return false;
  [a.color, b.color] = [b.color, a.color];
  [a.targetIndex, b.targetIndex] = [b.targetIndex, a.targetIndex];
  return true;
}
