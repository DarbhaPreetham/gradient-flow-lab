import { test } from "node:test";
import assert from "node:assert/strict";
import { wovenPercentage } from "./progress";

test("puzzle progress shows a bounded numeric percentage", () => {
  assert.equal(wovenPercentage(0, 12), 0);
  assert.equal(wovenPercentage(6, 12), 50);
  assert.equal(wovenPercentage(12, 12), 100);
  assert.equal(wovenPercentage(1, 3), 33);
  assert.equal(wovenPercentage(0, 0), 100);
});
