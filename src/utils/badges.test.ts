import { test } from "node:test";
import assert from "node:assert/strict";
import { completionBadge } from "./badges";

test("each difficulty awards a completion badge without requiring speed or moves", () => {
  for (const [difficulty, title] of [
    ["beginner", "Budding Weaver"],
    ["casual", "Colour Explorer"],
    ["master", "Master Weaver"],
  ] as const) {
    const badge = completionBadge({ name: "Mint Lagoon", difficulty });
    assert.equal(badge.title, title);
    assert.ok(badge.text.includes("I completed Mint Lagoon"));
    assert.equal(new URL(badge.url).searchParams.get("utm_source"), "player_badge");
  }
});
