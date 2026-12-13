import type { Difficulty, LevelDef } from "./colors";

export type JourneyChapter = {
  difficulty: Difficulty;
  title: string;
  description: string;
  reward: string;
  levelIds: readonly string[];
};

export const JOURNEY_CHAPTERS: readonly JourneyChapter[] = [
  {
    difficulty: "beginner",
    title: "First Threads",
    description: "Four gentle tapestries to begin your journey.",
    reward: "Dawn Weaver",
    levelIds: ["l1", "l2", "l3", "l4"],
  },
  {
    difficulty: "casual",
    title: "Colour Trails",
    description: "Bolder blends and new patterns to explore.",
    reward: "Spectrum Explorer",
    levelIds: ["l5", "l6", "l7", "l8"],
  },
  {
    difficulty: "master",
    title: "Luminous Heights",
    description: "Intricate tapestries for a calm challenge.",
    reward: "Grand Weaver",
    levelIds: ["l9", "l10", "l11", "l12"],
  },
];

const LEVEL_BADGES: Record<string, { title: string; icon: string }> = {
  l1: { title: "Sunrise Stitch", icon: "🌤️" },
  l2: { title: "Lagoon Loom", icon: "💧" },
  l3: { title: "Lavender Glow", icon: "🪻" },
  l4: { title: "Peach Petal", icon: "🌸" },
  l5: { title: "Forest Finder", icon: "🌿" },
  l6: { title: "Ocean Dreamer", icon: "🐚" },
  l7: { title: "Berry Bright", icon: "🍓" },
  l8: { title: "Golden Artisan", icon: "☀️" },
  l9: { title: "Aurora Artist", icon: "🌌" },
  l10: { title: "Neon Navigator", icon: "💜" },
  l11: { title: "Cosmic Creator", icon: "🪐" },
  l12: { title: "Master of Light", icon: "👑" },
};

const DIFFICULTY_BADGES = {
  beginner: { title: "Budding Weaver", icon: "🌱" },
  casual: { title: "Colour Explorer", icon: "🎨" },
  master: { title: "Master Weaver", icon: "🧵" },
} as const;

/** Completion, not speed, moves or hints, earns a tapestry badge. */
export function completionBadge(level: Pick<LevelDef, "id" | "name" | "difficulty">) {
  const badge = LEVEL_BADGES[level.id] ?? DIFFICULTY_BADGES[level.difficulty];
  return {
    ...badge,
    text: `🏅 ${badge.title}\nI completed ${level.name} in ChromoWeave!\nNo rush, just a little discovery. Can you weave one too?`,
    url: "https://chromoweave.app/?utm_source=player_badge&utm_medium=share&utm_campaign=tapestry_complete",
  };
}

export function chapterForLevel(level: Pick<LevelDef, "difficulty">): JourneyChapter {
  return (
    JOURNEY_CHAPTERS.find((chapter) => chapter.difficulty === level.difficulty) ??
    JOURNEY_CHAPTERS[0]!
  );
}

export function isChapterComplete(chapter: JourneyChapter, completed: readonly string[]): boolean {
  return chapter.levelIds.every((id) => completed.includes(id));
}

export function chapterRewardForLevel(level: Pick<LevelDef, "id" | "difficulty">) {
  const chapter = chapterForLevel(level);
  return chapter.levelIds.at(-1) === level.id ? chapter.reward : null;
}
