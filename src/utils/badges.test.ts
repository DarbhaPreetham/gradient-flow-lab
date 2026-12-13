import { test } from "node:test";
import assert from "node:assert/strict";
import {
  JOURNEY_CHAPTERS,
  chapterRewardForLevel,
  completionBadge,
  isChapterComplete,
} from "./badges";
import { LEVELS } from "./colors";

test("every level awards a uniquely named completion badge without speed or move requirements", () => {
  const badges = LEVELS.map((level) => completionBadge(level));
  assert.equal(new Set(badges.map((badge) => badge.title)).size, LEVELS.length);
  for (const [index, level] of LEVELS.entries()) {
    const badge = badges[index]!;
    assert.ok(badge.text.includes(`I completed ${level.name}`));
    assert.ok(!badge.text.includes("—"));
    assert.equal(new URL(badge.url).searchParams.get("utm_source"), "player_badge");
  }
});

test("each of the three chapters awards its reward only when all four levels are complete", () => {
  for (const chapter of JOURNEY_CHAPTERS) {
    assert.equal(chapter.levelIds.length, 4);
    assert.equal(isChapterComplete(chapter, chapter.levelIds.slice(0, 3)), false);
    assert.equal(isChapterComplete(chapter, chapter.levelIds), true);
    const finalLevel = LEVELS.find((level) => level.id === chapter.levelIds.at(-1))!;
    assert.equal(chapterRewardForLevel(finalLevel), chapter.reward);
  }
});
