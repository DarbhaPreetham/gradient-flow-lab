import { useMemo } from "react";
import { Check, ChevronRight, LockKeyhole } from "lucide-react";
import { JOURNEY_CHAPTERS, completionBadge, isChapterComplete } from "../utils/badges";
import { LEVELS, type Difficulty } from "../utils/colors";
import { generatePreview } from "./GameBoard";

export function LevelJourney({
  completed,
  unlocked,
  colorBlind,
  filter,
  onPick,
}: {
  completed: readonly string[];
  unlocked: readonly string[];
  colorBlind: boolean;
  filter?: Difficulty;
  onPick: (id: string) => void;
}) {
  const previews = useMemo(() => {
    const images: Record<string, string> = {};
    for (const level of LEVELS) images[level.id] = generatePreview(level, 160, colorBlind);
    return images;
  }, [colorBlind]);

  const chapters = filter
    ? JOURNEY_CHAPTERS.filter((chapter) => chapter.difficulty === filter)
    : JOURNEY_CHAPTERS;

  return (
    <div className="space-y-8">
      {chapters.map((chapter) => {
        const chapterNumber = JOURNEY_CHAPTERS.indexOf(chapter) + 1;
        const chapterDone = isChapterComplete(chapter, completed);
        const levels = LEVELS.filter((level) => chapter.levelIds.includes(level.id));
        return (
          <section key={chapter.difficulty} aria-labelledby={`chapter-${chapter.difficulty}`}>
            <div className="glass-panel rounded-2xl p-4">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Chapter {chapterNumber} · {levels.length} levels
              </p>
              <h3
                id={`chapter-${chapter.difficulty}`}
                className="font-display mt-1 text-xl font-bold"
              >
                {chapter.title}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{chapter.description}</p>
              <p className="mt-3 text-sm font-medium text-brand-violet">
                🏅{" "}
                {chapterDone
                  ? `${chapter.reward} badge earned`
                  : `Chapter reward: ${chapter.reward}`}
              </p>
            </div>

            <ol className="relative ml-5 mt-5 space-y-4 border-l border-brand-line pl-5">
              {levels.map((level) => {
                const levelNumber = LEVELS.indexOf(level) + 1;
                const locked = !unlocked.includes(level.id);
                const done = completed.includes(level.id);
                const badge = completionBadge(level);
                return (
                  <li key={level.id} className="relative">
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[3.28rem] top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border text-sm font-bold shadow-sm ${
                        done
                          ? "border-brand-cyan bg-brand-cyan text-background"
                          : locked
                            ? "border-brand-line bg-secondary text-muted-foreground"
                            : "border-brand-violet bg-brand-action text-brand-action-foreground"
                      }`}
                    >
                      {done ? (
                        <Check className="h-5 w-5" />
                      ) : locked ? (
                        <LockKeyhole className="h-4 w-4" />
                      ) : (
                        levelNumber
                      )}
                    </span>
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => onPick(level.id)}
                      aria-label={`Level ${levelNumber}: ${level.name}. ${
                        locked
                          ? `Locked. Complete level ${levelNumber - 1} to unlock.`
                          : done
                            ? `Completed. ${badge.title} badge earned. Play again.`
                            : `Unlocked. Reward: ${badge.title} badge.`
                      }`}
                      className={`glass-panel group flex min-h-24 w-full items-center gap-3 rounded-2xl p-3 text-left transition ${
                        locked ? "cursor-not-allowed opacity-60" : "hover:scale-[1.01]"
                      }`}
                    >
                      <img
                        src={previews[level.id]}
                        alt=""
                        width={160}
                        height={160}
                        loading="lazy"
                        className={`h-16 w-16 shrink-0 rounded-xl object-cover ${locked ? "grayscale" : ""}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                          Level {levelNumber} · {level.cols}×{level.rows}
                        </span>
                        <span className="font-display mt-0.5 block truncate text-base font-bold">
                          {level.name}
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                          {locked
                            ? "Finish the previous tapestry to unlock"
                            : done
                              ? `${badge.icon} ${badge.title} earned`
                              : `${badge.icon} Earn ${badge.title}`}
                        </span>
                      </span>
                      {!locked && (
                        <ChevronRight
                          aria-hidden="true"
                          className="h-5 w-5 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
