import { test } from "node:test";
import assert from "node:assert/strict";
import { swapTileContents, weaveTexture } from "./weave";

test("texture orientation changes across columns and spacing across rows without numbered labels", () => {
  const first = weaveTexture(0, 5, 5);
  assert.ok(weaveTexture(1, 5, 5).angle > first.angle);
  assert.equal(weaveTexture(5, 5, 5).angle, first.angle);
  assert.ok(weaveTexture(5, 5, 5).spacing > first.spacing);
  assert.equal(weaveTexture(1, 5, 5).spacing, first.spacing);
});
test("undoing a swap restores both tile colours and identities", () => {
  const tiles = [
    { anchor: false, color: "mint", targetIndex: 1 },
    { anchor: false, color: "teal", targetIndex: 2 },
  ];
  const before = structuredClone(tiles);
  assert.equal(swapTileContents(tiles, 0, 1), true);
  assert.equal(tiles[0].color, "teal");
  assert.equal(swapTileContents(tiles, 0, 1), true);
  assert.deepEqual(tiles, before);
});
test("swaps and Undo cannot move fixed anchors", () => {
  const tiles = [
    { anchor: true, color: "mint", targetIndex: 0 },
    { anchor: false, color: "teal", targetIndex: 1 },
  ];
  const before = structuredClone(tiles);
  assert.equal(swapTileContents(tiles, 0, 1), false);
  assert.deepEqual(tiles, before);
});
