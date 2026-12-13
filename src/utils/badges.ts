import type { LevelDef } from "./colors";

/** Completion, not speed, moves or hints, earns a tapestry badge. */
export function completionBadge(level: Pick<LevelDef, "name" | "difficulty">) {
  const title = { beginner: "Budding Weaver", casual: "Colour Explorer", master: "Master Weaver" }[
    level.difficulty
  ];
  return {
    title,
    text: `🏅 ${title}\nI completed ${level.name} in ChromoWeave!\nNo rush, just a little discovery. Can you weave one too?`,
    url: "https://chromoweave.app/?utm_source=player_badge&utm_medium=share&utm_campaign=tapestry_complete",
  };
}
