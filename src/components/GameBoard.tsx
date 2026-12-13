import { useEffect, useRef, useState } from "react";
import {
  type LevelDef,
  type RGB,
  anchorSet,
  colorDistance,
  rgbToCss,
  targetColor,
} from "../utils/colors";
import { playDragHum, playSwap, playTap, unlockAudio } from "../utils/audio";
import { haptics } from "../utils/haptics";
import { drawWeave, swapTileContents } from "../utils/weave";

type Tile = {
  /** Logical grid coords */
  col: number;
  row: number;
  /** Animated display position (in tile units, may differ during lerp) */
  dx: number;
  dy: number;
  /** Lerp source (when animating) */
  lerpFromX?: number;
  lerpFromY?: number;
  lerpToX?: number;
  lerpToY?: number;
  lerpStart?: number;
  lerpDur?: number;
  /** The color this tile currently shows. */
  color: RGB;
  /** The "home" target color the tile must return to. */
  targetIndex: number; // index into the target color list (the original col*rows+row)
  anchor: boolean;
};

export type GameBoardProps = {
  level: LevelDef;
  colorBlind: boolean;
  onProgress: (pct: number) => void;
  onMove: () => void;
  onComplete: () => void;
  hintToken: number; // increments to trigger a hint
  resetToken: number; // increments to reshuffle
  undoToken: number;
  onUndoAvailable: (available: boolean) => void;
  onUndo: () => void;
};

const ANIM_MS = 150;

export function GameBoard({
  level,
  colorBlind,
  onProgress,
  onMove,
  onComplete,
  hintToken,
  resetToken,
  undoToken,
  onUndoAvailable,
  onUndo,
}: GameBoardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const tilesRef = useRef<Tile[]>([]);
  const targetsRef = useRef<RGB[]>([]);
  const sizeRef = useRef({ cssSize: 0, dpr: 1, tile: 0, pad: 12 });
  const dragRef = useRef<{
    pointerId: number;
    tileIdx: number;
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    hoverIdx: number | null;
    hum: { stop: () => void } | null;
  } | null>(null);
  const hintRef = useRef<{ idx: number; start: number } | null>(null);
  const completedRef = useRef(false);
  const historyRef = useRef<[number, number][]>([]);
  const keyboardFocusRef = useRef(0);
  const keyboardSelectedRef = useRef<number | null>(null);
  const [announcement, setAnnouncement] = useState("");

  // Build / rebuild tiles when level or resetToken changes
  useEffect(() => {
    const targets: RGB[] = [];
    for (let r = 0; r < level.rows; r++) {
      for (let c = 0; c < level.cols; c++) {
        targets.push(targetColor(level, c, r));
      }
    }
    targetsRef.current = targets;

    const anchors = anchorSet(level);
    const tiles: Tile[] = [];
    for (let r = 0; r < level.rows; r++) {
      for (let c = 0; c < level.cols; c++) {
        const idx = r * level.cols + c;
        tiles.push({
          col: c,
          row: r,
          dx: c,
          dy: r,
          color: targets[idx],
          targetIndex: idx,
          anchor: anchors.has(`${c},${r}`),
        });
      }
    }
    // Shuffle colors of non-anchor tiles (Fisher-Yates) by swapping their `color` and `targetIndex`
    const movable = tiles.filter((t) => !t.anchor);
    for (let i = movable.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = movable[i];
      const b = movable[j];
      [a.color, b.color] = [b.color, a.color];
      [a.targetIndex, b.targetIndex] = [b.targetIndex, a.targetIndex];
    }
    // Ensure not already solved
    if (movable.every((t) => t.targetIndex === t.row * level.cols + t.col) && movable.length >= 2) {
      const [a, b] = movable;
      [a.color, b.color] = [b.color, a.color];
      [a.targetIndex, b.targetIndex] = [b.targetIndex, a.targetIndex];
    }
    tilesRef.current = tiles;
    historyRef.current = [];
    onUndoAvailable(false);
    completedRef.current = false;
    hintRef.current = null;
    keyboardFocusRef.current = 0;
    keyboardSelectedRef.current = null;
    setAnnouncement("Board shuffled. Use arrow keys to move, then Space to select and swap tiles.");
    reportProgress();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id, resetToken]);

  useEffect(() => {
    if (!undoToken || completedRef.current) return;
    const last = historyRef.current.pop();
    if (!last) return;
    dragRef.current?.hum?.stop();
    dragRef.current = null;
    keyboardSelectedRef.current = null;
    hintRef.current = null;
    if (swapTileContents(tilesRef.current, last[0], last[1])) {
      for (const index of last) {
        const tile = tilesRef.current[index];
        lerpFrom(tile, tile.col, tile.row - 0.06, tile.col, tile.row);
      }
      onUndo();
      reportProgress();
      playTap();
      setAnnouncement("Last swap undone. Try another arrangement.");
    }
    onUndoAvailable(historyRef.current.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [undoToken]);

  // Hint
  useEffect(() => {
    if (hintToken === 0) return;
    const tiles = tilesRef.current;
    const wrong = tiles.findIndex((t) => !t.anchor && t.targetIndex !== t.row * level.cols + t.col);
    if (wrong >= 0) {
      const t = tiles[wrong];
      // Show where t needs to go: it should be at coord matching targetIndex
      hintRef.current = { idx: wrong, start: performance.now() };
      haptics.light();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintToken]);

  // Resize / DPR
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ro = new ResizeObserver(() => {
      const rect = wrap.getBoundingClientRect();
      const cssSize = Math.min(rect.width, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(cssSize * dpr);
      canvas.height = Math.floor(cssSize * dpr);
      canvas.style.width = `${cssSize}px`;
      canvas.style.height = `${cssSize}px`;
      const pad = 12;
      const tile = (cssSize - pad * 2) / Math.max(level.cols, level.rows);
      sizeRef.current = { cssSize, dpr, tile, pad };
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [level.cols, level.rows]);

  // Render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const draw = () => {
      const { cssSize, dpr, tile, pad } = sizeRef.current;
      if (cssSize === 0) {
        raf = requestAnimationFrame(draw);
        return;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssSize, cssSize);

      const now = performance.now();
      const tiles = tilesRef.current;
      const drag = dragRef.current;

      // Update lerps
      for (const t of tiles) {
        if (
          t.lerpStart != null &&
          t.lerpDur &&
          t.lerpFromX != null &&
          t.lerpFromY != null &&
          t.lerpToX != null &&
          t.lerpToY != null
        ) {
          const k = Math.min(1, (now - t.lerpStart) / t.lerpDur);
          const e = easeOut(k);
          t.dx = t.lerpFromX + (t.lerpToX - t.lerpFromX) * e;
          t.dy = t.lerpFromY + (t.lerpToY - t.lerpFromY) * e;
          if (k >= 1) {
            t.dx = t.lerpToX;
            t.dy = t.lerpToY;
            t.lerpStart = undefined;
          }
        }
      }

      // Draw board glow background
      const grad = ctx.createRadialGradient(
        cssSize / 2,
        cssSize / 2,
        cssSize * 0.1,
        cssSize / 2,
        cssSize / 2,
        cssSize * 0.7,
      );
      grad.addColorStop(0, "rgba(255,255,255,0.04)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cssSize, cssSize);

      // Draw stationary tiles first (skip dragged tile, draw last on top)
      let dragTile: Tile | null = null;
      const hoverIdx: number | null = drag?.hoverIdx ?? null;

      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i];
        if (drag && i === drag.tileIdx) {
          dragTile = t;
          continue;
        }
        const x = pad + t.dx * tile;
        const y = pad + t.dy * tile;
        let scale = 1;
        if (hoverIdx === i) scale = 0.9;
        drawTile(ctx, x, y, tile, t, scale, level, colorBlind, false);
      }

      // Hint glow
      if (hintRef.current) {
        const hi = hintRef.current;
        const age = now - hi.start;
        if (age < 2200) {
          const t = tiles[hi.idx];
          // target position
          const targetCoord = indexToCoord(t.targetIndex, level.cols);
          const x = pad + targetCoord.c * tile;
          const y = pad + targetCoord.r * tile;
          const pulse = 0.5 + 0.5 * Math.sin(age / 120);
          ctx.save();
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 + 0.5 * pulse})`;
          ctx.lineWidth = 3;
          roundRect(ctx, x + 2, y + 2, tile - 4, tile - 4, 10);
          ctx.stroke();
          ctx.restore();
        } else {
          hintRef.current = null;
        }
      }

      // Keyboard focus and selected-tile indicators.
      if (document.activeElement === canvas) {
        const focusTile = tiles[keyboardFocusRef.current];
        if (focusTile) drawKeyboardRing(ctx, focusTile, tile, pad, "rgba(255,255,255,0.95)", 3);
      }
      const selectedIdx = keyboardSelectedRef.current;
      if (selectedIdx != null) {
        const selectedTile = tiles[selectedIdx];
        if (selectedTile)
          drawKeyboardRing(ctx, selectedTile, tile, pad, "rgba(250,204,21,0.95)", 4);
      }

      // Draw dragged tile on top, following finger
      if (dragTile && drag) {
        const x = drag.curX - tile / 2;
        const y = drag.curY - tile / 2;
        drawTile(ctx, x, y, tile, dragTile, 1.08, level, colorBlind, true);
      }

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [level, colorBlind]);

  function reportProgress() {
    const tiles = tilesRef.current;
    if (tiles.length === 0) return;
    let placed = 0;
    let movable = 0;
    for (const t of tiles) {
      if (t.anchor) continue;
      movable++;
      if (t.targetIndex === t.row * level.cols + t.col) placed++;
    }
    const pct = movable === 0 ? 1 : placed / movable;
    onProgress(pct);
    if (pct >= 1 && !completedRef.current) {
      completedRef.current = true;
      onComplete();
    }
  }

  function indexToCoord(idx: number, cols: number) {
    return { c: idx % cols, r: Math.floor(idx / cols) };
  }

  function tileAt(px: number, py: number): number {
    const { pad, tile } = sizeRef.current;
    const tiles = tilesRef.current;
    // Relaxed centroid proximity check with 12px padding
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      const cx = pad + t.dx * tile + tile / 2;
      const cy = pad + t.dy * tile + tile / 2;
      const dx = px - cx;
      const dy = py - cy;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    // Accept if within tile/2 + 12px slack
    if (best >= 0 && bestD <= sizeRef.current.tile / 2 + 12) return best;
    return -1;
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    unlockAudio();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const idx = tileAt(px, py);
    if (idx < 0) return;
    const t = tilesRef.current[idx];
    if (t.anchor) {
      playTap();
      haptics.light();
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    haptics.touch();
    playTap();
    const hum = playDragHum();
    dragRef.current = {
      pointerId: e.pointerId,
      tileIdx: idx,
      startX: px,
      startY: py,
      curX: px,
      curY: py,
      hoverIdx: null,
      hum,
    };
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    drag.curX = px;
    drag.curY = py;
    const idx = tileAt(px, py);
    drag.hoverIdx = idx >= 0 && idx !== drag.tileIdx ? idx : null;
  }

  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    drag.hum?.stop();
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const tiles = tilesRef.current;
    const a = tiles[drag.tileIdx];
    const dropIdx = drag.hoverIdx;
    const { pad, tile } = sizeRef.current;
    const fromVisualX = (drag.curX - pad - tile / 2) / tile;
    const fromVisualY = (drag.curY - pad - tile / 2) / tile;
    dragRef.current = null;
    if (dropIdx == null || dropIdx === drag.tileIdx) {
      lerpFrom(a, fromVisualX, fromVisualY, a.col, a.row);
      return;
    }
    const b = tiles[dropIdx];
    if (b.anchor) {
      lerpFrom(a, fromVisualX, fromVisualY, a.col, a.row);
      playTap();
      return;
    }
    if (!swapTileContents(tiles, drag.tileIdx, dropIdx)) return;
    historyRef.current.push([drag.tileIdx, dropIdx]);
    onUndoAvailable(true);
    lerpFrom(a, fromVisualX, fromVisualY, a.col, a.row);
    lerpFrom(b, b.col, b.row - 0.06, b.col, b.row);
    playSwap();
    haptics.swap();
    onMove();
    reportProgress();
  }

  function lerpFrom(t: Tile, fromX: number, fromY: number, toCol: number, toRow: number) {
    t.lerpFromX = isFinite(fromX) ? fromX : t.dx;
    t.lerpFromY = isFinite(fromY) ? fromY : t.dy;
    t.lerpToX = toCol;
    t.lerpToY = toRow;
    t.lerpStart = performance.now();
    t.lerpDur = ANIM_MS;
  }

  function onPointerCancel(_e: React.PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    drag.hum?.stop();
    const a = tilesRef.current[drag.tileIdx];
    const { pad, tile } = sizeRef.current;
    const fromVisualX = (drag.curX - pad - tile / 2) / tile;
    const fromVisualY = (drag.curY - pad - tile / 2) / tile;
    dragRef.current = null;
    lerpFrom(a, fromVisualX, fromVisualY, a.col, a.row);
  }

  function tilePositionLabel(idx: number) {
    const t = tilesRef.current[idx];
    if (!t) return "Unknown tile";
    const state = t.anchor
      ? "anchor, fixed"
      : t.targetIndex === idx
        ? "correctly placed"
        : "movable";
    return `Row ${t.row + 1}, column ${t.col + 1}, ${state}`;
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLCanvasElement>) {
    const tiles = tilesRef.current;
    if (tiles.length === 0) return;
    const current = keyboardFocusRef.current;
    const coord = indexToCoord(current, level.cols);
    let next = current;
    if (e.key === "ArrowLeft") next = coord.c > 0 ? current - 1 : current;
    else if (e.key === "ArrowRight") next = coord.c < level.cols - 1 ? current + 1 : current;
    else if (e.key === "ArrowUp") next = coord.r > 0 ? current - level.cols : current;
    else if (e.key === "ArrowDown")
      next = coord.r < level.rows - 1 ? current + level.cols : current;
    else if (e.key === "Escape") {
      keyboardSelectedRef.current = null;
      setAnnouncement("Selection cancelled.");
      e.preventDefault();
      return;
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      unlockAudio();
      const tile = tiles[current];
      if (tile.anchor) {
        playTap();
        setAnnouncement(`${tilePositionLabel(current)} cannot be moved.`);
        return;
      }
      const selected = keyboardSelectedRef.current;
      if (selected == null) {
        keyboardSelectedRef.current = current;
        playTap();
        setAnnouncement(
          `${tilePositionLabel(current)} selected. Move to another tile and press Space to swap.`,
        );
        return;
      }
      if (selected === current) {
        keyboardSelectedRef.current = null;
        setAnnouncement("Selection cancelled.");
        return;
      }
      const other = tiles[selected];
      if (!other || tile.anchor) return;
      if (!swapTileContents(tiles, selected, current)) return;
      historyRef.current.push([selected, current]);
      onUndoAvailable(true);
      keyboardSelectedRef.current = null;
      playSwap();
      haptics.swap();
      onMove();
      reportProgress();
      setAnnouncement(`Tiles swapped. ${tilePositionLabel(current)}.`);
      return;
    } else return;

    e.preventDefault();
    keyboardFocusRef.current = next;
    setAnnouncement(tilePositionLabel(next));
  }

  return (
    <div
      ref={wrapRef}
      className="relative aspect-square w-full max-w-[min(92vw,560px)] touch-none select-none"
      role="application"
      aria-label={`ChromoWeave board: ${level.name}`}
    >
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="grid"
        aria-label={`${level.name} puzzle, ${level.rows} rows by ${level.cols} columns. Use arrow keys to move, and Space or Enter to select and swap tiles.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onKeyDown={onKeyDown}
        className="block h-full w-full rounded-3xl"
        style={{ touchAction: "none" }}
      />
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
    </div>
  );
}

function drawKeyboardRing(
  ctx: CanvasRenderingContext2D,
  tileData: Tile,
  tileSize: number,
  pad: number,
  color: string,
  width: number,
) {
  const x = pad + tileData.col * tileSize;
  const y = pad + tileData.row * tileSize;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  roundRect(ctx, x + 4, y + 4, tileSize - 8, tileSize - 8, Math.max(6, tileSize * 0.12));
  ctx.stroke();
  ctx.restore();
}

function easeOut(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  tile: Tile,
  scale: number,
  level: LevelDef,
  colorBlind: boolean,
  floating: boolean,
) {
  const inset = size * (1 - scale) * 0.5 + 2;
  const px = x + inset;
  const py = y + inset;
  const ps = size - inset * 2;
  const radius = Math.max(6, ps * 0.14);

  ctx.save();
  if (floating) {
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
  } else {
    ctx.shadowColor = "rgba(0,0,0,0.25)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
  }
  roundRect(ctx, px, py, ps, ps, radius);
  ctx.fillStyle = rgbToCss(tile.color);
  ctx.fill();
  ctx.restore();

  // Subtle inner highlight
  ctx.save();
  roundRect(ctx, px, py, ps, ps, radius);
  ctx.clip();
  const g = ctx.createLinearGradient(px, py, px, py + ps);
  g.addColorStop(0, "rgba(255,255,255,0.18)");
  g.addColorStop(0.4, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(px, py, ps, ps);
  ctx.restore();

  if (colorBlind) drawWeave(ctx, px, py, ps, tile.targetIndex, level.cols, level.rows);

  if (tile.anchor) {
    // elegant center pin
    const cx = px + ps / 2;
    const cy = py + ps / 2;
    const lum = 0.299 * tile.color.r + 0.587 * tile.color.g + 0.114 * tile.color.b;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4, ps * 0.08), 0, Math.PI * 2);
    ctx.strokeStyle = lum > 140 ? "rgba(255,255,255,0.95)" : "rgba(15,15,22,0.95)";
    ctx.lineWidth = Math.max(2, ps * 0.04);
    ctx.fillStyle = lum > 140 ? "rgba(15,15,22,0.55)" : "rgba(255,255,255,0.7)";
    ctx.fill();
    ctx.stroke();
  }

  // Correctness check ring (subtle)
  const correctIdx = tile.row * level.cols + tile.col;
  if (!tile.anchor && tile.targetIndex === correctIdx) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = 1;
    roundRect(ctx, px + 1, py + 1, ps - 2, ps - 2, radius - 1);
    ctx.stroke();
    ctx.restore();
  }
}

/** Tiny gradient preview as a data URL — useful for the Level Gallery. */
export function generatePreview(level: LevelDef, sizePx = 128, textures = false): string {
  if (typeof document === "undefined") return "";
  const c = document.createElement("canvas");
  c.width = sizePx;
  c.height = sizePx;
  const ctx = c.getContext("2d");
  if (!ctx) return "";
  const cell = sizePx / Math.max(level.cols, level.rows);
  for (let r = 0; r < level.rows; r++) {
    for (let cIdx = 0; cIdx < level.cols; cIdx++) {
      ctx.fillStyle = rgbToCss(targetColor(level, cIdx, r));
      ctx.fillRect(cIdx * cell, r * cell, cell + 1, cell + 1);
      if (textures)
        drawWeave(ctx, cIdx * cell, r * cell, cell, r * level.cols + cIdx, level.cols, level.rows);
    }
  }
  return c.toDataURL("image/png");
}

export { colorDistance };
