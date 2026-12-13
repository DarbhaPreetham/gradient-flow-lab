import { useEffect, useMemo, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  JOURNEY_CHAPTERS,
  chapterRewardForLevel,
  completionBadge,
  isChapterComplete,
} from "../utils/badges";
import { LevelJourney } from "./LevelJourney";
import { LEVELS, type Difficulty, type LevelDef } from "../utils/colors";
import { GameBoard, generatePreview } from "./GameBoard";
import { loadSave, saveSave, type SaveData } from "../utils/storage";
import { setAudioEnabled, playVictory, unlockAudio } from "../utils/audio";
import { haptics, setHapticsEnabled } from "../utils/haptics";
import { useAuth } from "../hooks/useAuth";
import { AuthScreen } from "./AuthScreen";
import { fetchProgress, pushProgress, mergeProgress } from "../utils/cloudSync";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { CircleUserRound, Images, Moon, Play, Settings2, Sun, X } from "lucide-react";
import chromoWeaveLogo from "@/assets/chromoweave-logo-complete.png.asset.json";
import { initializeCampaignTracking, startCampaignAttempt } from "../utils/campaignTracking";

type Screen =
  | { kind: "home" }
  | { kind: "gallery"; filter?: Difficulty }
  | { kind: "game"; levelId: string }
  | { kind: "auth" };

export function ChromoWeaveApp() {
  // Use defaults on first render to keep SSR/CSR markup identical, then hydrate from localStorage.
  const [save, setSave] = useState<SaveData>(() => loadSave.defaults());
  const [hydrated, setHydrated] = useState(false);
  const [screen, setScreen] = useState<Screen>({ kind: "home" });
  const [showTutorial, setShowTutorial] = useState(false);
  const [cloudReadyUserId, setCloudReadyUserId] = useState<string | null>(null);
  const previousUserIdRef = useRef<string | null>(null);
  const auth = useAuth();

  useEffect(() => {
    setSave(loadSave());
    setHydrated(true);
    void initializeCampaignTracking();
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveSave(save);
    setAudioEnabled(save.settings.sound);
    setHapticsEnabled(save.settings.haptics);
  }, [save, hydrated]);

  // Cloud sync: pull on sign-in, push on every save change.
  useEffect(() => {
    if (!hydrated || !auth.user) return;
    let cancelled = false;
    const userId = auth.user.id;
    setCloudReadyUserId(null);
    void fetchProgress(userId).then(async (cloud) => {
      if (cancelled) return;
      let nextSave: SaveData | null = null;
      setSave((local) => {
        const belongsToAnotherAccount = Boolean(
          local.cloudOwnerId && local.cloudOwnerId !== userId,
        );
        const base = belongsToAnotherAccount
          ? { ...loadSave.defaults(), settings: local.settings, tutorialSeen: local.tutorialSeen }
          : local;
        const merged = cloud ? mergeProgress(base, cloud) : base;
        nextSave = { ...merged, cloudOwnerId: userId };
        return nextSave;
      });
      await Promise.resolve();
      if (cancelled || !nextSave) return;
      await pushProgress(userId, nextSave);
      if (!cancelled) setCloudReadyUserId(userId);
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, auth.user?.id]);

  useEffect(() => {
    if (!hydrated || auth.loading) return;
    const currentUserId = auth.user?.id ?? null;
    const previousUserId = previousUserIdRef.current;
    if (previousUserId && !currentUserId) {
      setCloudReadyUserId(null);
      setSave((local) => ({
        ...loadSave.defaults(),
        settings: local.settings,
        tutorialSeen: local.tutorialSeen,
      }));
    }
    previousUserIdRef.current = currentUserId;
  }, [auth.loading, auth.user?.id, hydrated]);

  useEffect(() => {
    if (!hydrated || !auth.user || cloudReadyUserId !== auth.user.id) return;
    void pushProgress(auth.user.id, save);
  }, [save.unlocked, save.completed, save.best, auth.user?.id, cloudReadyUserId, hydrated]);

  // Apply theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("light", save.settings.theme === "light");
    root.classList.toggle("dark", save.settings.theme === "dark");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", save.settings.theme === "light" ? "#F6F4FB" : "#0F0F16");
  }, [save.settings.theme]);

  const updateSettings = (patch: Partial<SaveData["settings"]>) =>
    setSave((s) => ({ ...s, settings: { ...s.settings, ...patch } }));

  const completeLevel = (id: string, moves: number) => {
    setSave((s) => {
      const completed = s.completed.includes(id) ? s.completed : [...s.completed, id];
      const best = { ...s.best, [id]: Math.min(s.best[id] ?? Infinity, moves) };
      const idx = LEVELS.findIndex((l) => l.id === id);
      const next = LEVELS[idx + 1];
      const unlocked =
        next && !s.unlocked.includes(next.id) ? [...s.unlocked, next.id] : s.unlocked;
      return { ...s, completed, best, unlocked };
    });
  };

  const startGame = (levelId: string) => {
    unlockAudio();
    if (!save.tutorialSeen) setShowTutorial(true);
    setScreen({ kind: "game", levelId });
  };

  const finishTutorial = () => {
    setShowTutorial(false);
    setSave((s) => ({ ...s, tutorialSeen: true }));
  };

  if (screen.kind === "auth") {
    return (
      <AuthScreen
        onClose={() => setScreen({ kind: "home" })}
        onSignedIn={() => setScreen({ kind: "home" })}
      />
    );
  }

  return (
    <main className="radial-bg min-h-dvh w-full overflow-hidden">
      {screen.kind === "home" && (
        <HomeScreen
          onPlay={() => {
            // resume latest unlocked, not-yet-completed level
            const next =
              LEVELS.find((l) => save.unlocked.includes(l.id) && !save.completed.includes(l.id)) ??
              LEVELS[0];
            startGame(next.id);
          }}
          onGallery={(filter) => setScreen({ kind: "gallery", filter })}
          onShowTutorial={() => setShowTutorial(true)}
          settings={save.settings}
          onSettings={updateSettings}
          completed={save.completed}
          auth={auth}
          onAuth={() => setScreen({ kind: "auth" })}
          onSignOut={async () => {
            await supabase.auth.signOut();
          }}
        />
      )}
      {screen.kind === "gallery" && (
        <GalleryScreen
          save={save}
          filter={screen.filter}
          onBack={() => setScreen({ kind: "home" })}
          onPick={(id) => startGame(id)}
        />
      )}
      {screen.kind === "game" &&
        (() => {
          const level = LEVELS.find((candidate) => candidate.id === screen.levelId);
          if (!level) return null;
          return (
            <GameScreen
              level={level}
              save={save}
              onBack={() => setScreen({ kind: "gallery" })}
              onComplete={completeLevel}
              onNext={(id) => {
                const idx = LEVELS.findIndex((l) => l.id === id);
                const next = LEVELS[idx + 1];
                if (next) setScreen({ kind: "game", levelId: next.id });
                else setScreen({ kind: "gallery" });
              }}
              onToggleSound={() => updateSettings({ sound: !save.settings.sound })}
              onShowTutorial={() => setShowTutorial(true)}
            />
          );
        })()}
      {showTutorial && <TutorialOverlay onDone={finishTutorial} />}
    </main>
  );
}

function HomeScreen({
  onPlay,
  onGallery,
  onShowTutorial,
  settings,
  onSettings,
  completed,
  auth,
  onAuth,
  onSignOut,
}: {
  onPlay: () => void;
  onGallery: (d?: Difficulty) => void;
  onShowTutorial: () => void;
  settings: SaveData["settings"];
  onSettings: (p: Partial<SaveData["settings"]>) => void;
  completed: readonly string[];
  auth: ReturnType<typeof useAuth>;
  onAuth: () => void;
  onSignOut: () => void | Promise<void>;
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const completedCount = completed.length;
  const chapterBadgeCount = JOURNEY_CHAPTERS.filter((chapter) =>
    isChapterComplete(chapter, completed),
  ).length;
  const nextLevel = Math.min(completedCount + 1, LEVELS.length);

  return (
    <div className="weave-screen relative mx-auto flex min-h-dvh max-w-lg flex-col px-5 py-5 sm:px-8 sm:py-7">
      <div className="relative z-20 flex items-center justify-end gap-2">
        <AccountChip auth={auth} onAuth={onAuth} onSignOut={onSignOut} />
        <ThemeToggle
          theme={settings.theme}
          onToggle={() => onSettings({ theme: settings.theme === "dark" ? "light" : "dark" })}
        />
      </div>
      <header className="relative z-10 mt-2 flex flex-col items-center text-center sm:mt-4">
        <div className="logo-aura relative flex h-28 w-28 items-center justify-center sm:h-32 sm:w-32">
          <img
            src={chromoWeaveLogo.url}
            alt="ChromoWeave woven tile logo"
            fetchPriority="high"
            width={768}
            height={768}
            className="h-full w-full object-contain"
          />
        </div>
        <h1 className="font-display mt-1 text-4xl font-extrabold leading-none sm:text-5xl">
          Chromo<span className="text-brand-violet">Weave</span>
        </h1>
        <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-muted-foreground">
          The spectrum puzzle
        </p>
      </header>

      <div className="relative z-10 my-auto flex w-full flex-col items-center gap-3 py-7">
        <Button
          type="button"
          onClick={onPlay}
          variant="prism"
          size="hero"
          className="font-display w-full"
        >
          <Play aria-hidden="true" fill="currentColor" />
          Play now
        </Button>
        <div className="grid w-full grid-cols-3 gap-3">
          {(["beginner", "casual", "master"] as const).map((d) => (
            <Button
              key={d}
              type="button"
              variant="weave"
              onClick={() => onGallery(d)}
              className="font-display min-h-11 px-2 text-[11px] font-semibold uppercase tracking-[0.08em]"
            >
              {d}
            </Button>
          ))}
        </div>
        <div className="grid w-full grid-cols-2 gap-3">
          <Button type="button" variant="weave" size="touch" onClick={() => setSettingsOpen(true)}>
            <Settings2 aria-hidden="true" /> Settings
          </Button>
          <Button type="button" variant="weave" size="touch" onClick={() => onGallery()}>
            <Images aria-hidden="true" /> Journey
          </Button>
        </div>
        <Button
          type="button"
          variant="link"
          onClick={onShowTutorial}
          className="text-muted-foreground"
        >
          How to play
        </Button>
      </div>

      <footer className="relative z-10 grid grid-cols-3 border-t border-brand-line pt-4 text-center">
        <BrandStat label="Woven" value={`${completedCount}/${LEVELS.length}`} tone="cyan" />
        <BrandStat label="Next" value={`Level ${nextLevel}`} tone="violet" />
        <BrandStat label="Badges" value={`${completedCount}/${LEVELS.length}`} tone="pink" />
      </footer>
      <p className="relative z-10 mt-2 text-center text-[10px] text-muted-foreground">
        {chapterBadgeCount}/3 chapter badges earned
      </p>

      <DialogPrimitive.Root open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-overlay backdrop-blur-sm" />
          <DialogPrimitive.Content className="brand-sheet fixed bottom-0 left-1/2 z-50 w-full max-w-lg -translate-x-1/2 rounded-t-lg p-6 focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-lg">
            <div className="mb-3 flex items-center justify-between">
              <DialogPrimitive.Title className="font-display text-xl font-bold">
                Settings
              </DialogPrimitive.Title>
              <DialogPrimitive.Close asChild>
                <Button type="button" variant="ghost" size="icon" aria-label="Close settings">
                  <X />
                </Button>
              </DialogPrimitive.Close>
            </div>
            <Toggle
              label="Light mode"
              checked={settings.theme === "light"}
              onChange={(v) => onSettings({ theme: v ? "light" : "dark" })}
            />
            <Toggle
              label="Sound FX"
              checked={settings.sound}
              onChange={(v) => onSettings({ sound: v })}
            />
            <Toggle
              label="Haptics"
              checked={settings.haptics}
              onChange={(v) => onSettings({ haptics: v })}
            />
            <Toggle
              label="Colour + Texture"
              checked={settings.colorBlind}
              onChange={(v) => onSettings({ colorBlind: v })}
            />
            <p className="mt-2 text-sm text-muted-foreground">
              Follow the tilt and spacing of woven threads as well as colour. No destination
              numbers.
            </p>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}

function BrandStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "cyan" | "violet" | "pink";
}) {
  const toneClass = {
    cyan: "text-brand-cyan",
    violet: "text-brand-violet",
    pink: "text-brand-pink",
  }[tone];
  return (
    <div className="min-w-0 px-1">
      <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </p>
      <p className={`mt-1 truncate text-xs font-bold ${toneClass}`}>{value}</p>
    </div>
  );
}

function ThemeToggle({ theme, onToggle }: { theme: "light" | "dark"; onToggle: () => void }) {
  return (
    <Button
      type="button"
      onClick={onToggle}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      variant="weave"
      size="icon"
      className="h-11 w-11 rounded-lg"
    >
      {theme === "dark" ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
    </Button>
  );
}

function AccountChip({
  auth,
  onAuth,
  onSignOut,
}: {
  auth: ReturnType<typeof useAuth>;
  onAuth: () => void;
  onSignOut: () => void | Promise<void>;
}) {
  if (auth.loading) return null;
  if (!auth.user) {
    return (
      <Button
        type="button"
        onClick={onAuth}
        variant="weave"
        className="font-display h-11 rounded-lg px-3 text-sm font-semibold"
        aria-label="Sign in"
      >
        <CircleUserRound aria-hidden="true" />
        <span>Sign in</span>
      </Button>
    );
  }
  const name = auth.profile?.display_name || auth.user.email?.split("@")[0] || "Weaver";
  const initial = name.charAt(0).toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          aria-haspopup="menu"
          variant="weave"
          className="font-display h-11 rounded-lg px-2 pr-3 text-sm"
        >
          {auth.profile?.avatar_url ? (
            <img
              src={auth.profile.avatar_url}
              alt=""
              className="h-8 w-8 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-400 to-cyan-300 text-sm font-bold text-slate-900">
              {initial}
            </span>
          )}
          <span className="hidden max-w-[8rem] truncate sm:inline">{name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="glass-panel w-48 rounded-2xl p-2 text-sm">
        <div className="px-3 py-2 text-[11px]" style={{ color: "var(--cw-muted)" }}>
          Signed in as
          <div className="mt-0.5 truncate font-semibold" style={{ color: "var(--cw-fg)" }}>
            {auth.user.email}
          </div>
        </div>
        <DropdownMenuItem
          onSelect={() => void onSignOut()}
          className="font-display min-h-11 w-full rounded-xl px-3 py-2 text-left text-sm"
        >
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between py-2 text-sm">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => {
          onChange(!checked);
          haptics.light();
        }}
        className={`relative h-7 w-12 rounded-full transition ${checked ? "bg-gradient-to-r from-fuchsia-400 to-cyan-300" : ""}`}
        style={!checked ? { background: "var(--cw-glass-border)" } : undefined}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : ""}`}
        />
      </button>
    </label>
  );
}

function GalleryScreen({
  save,
  filter,
  onBack,
  onPick,
}: {
  save: SaveData;
  filter?: Difficulty;
  onBack: () => void;
  onPick: (id: string) => void;
}) {
  const chapterBadgeCount = JOURNEY_CHAPTERS.filter((chapter) =>
    isChapterComplete(chapter, save.completed),
  ).length;

  return (
    <div className="mx-auto min-h-dvh max-w-md px-5 py-8">
      <header className="mb-5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <button
          onClick={onBack}
          className="glass-panel min-h-11 justify-self-start rounded-xl px-4 py-2 text-sm font-medium"
          aria-label="Back to home"
        >
          ← Home
        </button>
        <h2 className="font-display whitespace-nowrap text-lg font-bold">
          {filter ? `${capitalize(filter)} journey` : "Your journey"}
        </h2>
        <div />
      </header>
      <div className="mb-7 text-center">
        <p className="text-sm text-muted-foreground">
          Complete tapestries, collect badges, and discover the next chapter.
        </p>
        <p className="mt-2 text-xs font-semibold text-brand-cyan">
          {save.completed.length}/{LEVELS.length} level badges · {chapterBadgeCount}/3 chapter
          badges
        </p>
      </div>
      <LevelJourney
        completed={save.completed}
        unlocked={save.unlocked}
        colorBlind={save.settings.colorBlind}
        filter={filter}
        onPick={onPick}
      />
    </div>
  );
}

function capitalize(s: string) {
  return s[0].toUpperCase() + s.slice(1);
}

function GameScreen({
  level,
  save,
  onBack,
  onComplete,
  onNext,
  onToggleSound,
  onShowTutorial,
}: {
  level: LevelDef;
  save: SaveData;
  onBack: () => void;
  onComplete: (id: string, moves: number) => void;
  onNext: (id: string) => void;
  onToggleSound: () => void;
  onShowTutorial: () => void;
}) {
  const [textureOnly, setTextureOnly] = useState(false);
  const [progress, setProgress] = useState(0);
  const [moves, setMoves] = useState(0);
  const [hintToken, setHintToken] = useState(0);
  const [resetToken, setResetToken] = useState(0);
  const [victory, setVictory] = useState(false);
  const [goalExpanded, setGoalExpanded] = useState(false);
  const [undoToken, setUndoToken] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const campaignAttemptRef = useRef<ReturnType<typeof startCampaignAttempt> | null>(null);
  const trackedBoardRef = useRef<string | null>(null);
  const goalPreview = useMemo(
    () => generatePreview(level, 440, save.settings.colorBlind || textureOnly, textureOnly),
    [level, save.settings.colorBlind, textureOnly],
  );

  useEffect(() => {
    setMoves(0);
    setCanUndo(false);
    setVictory(false);
    const boardKey = `${level.id}:${resetToken}`;
    if (trackedBoardRef.current !== boardKey) {
      trackedBoardRef.current = boardKey;
      campaignAttemptRef.current = startCampaignAttempt(level.id);
    }
  }, [level.id, resetToken]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 py-6">
      <header className="mb-4 flex items-center justify-between gap-2">
        <button
          onClick={onBack}
          className="glass-panel min-h-11 rounded-xl px-4 py-2 text-sm font-medium"
          aria-label="Back to level journey"
        >
          ← Journey
        </button>
        <div className="text-center">
          <p className="font-display text-[10px] uppercase tracking-[0.3em] text-white/60">
            {level.difficulty}
          </p>
          <h2 className="font-display text-base font-bold">{level.name}</h2>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setResetToken((t) => t + 1)}
            className="glass-panel min-h-11 min-w-11 rounded-xl px-3 py-2 text-sm"
            aria-label="Reset level"
            title="Reset"
          >
            ↺
          </button>
          <button
            onClick={onToggleSound}
            className="glass-panel min-h-11 min-w-11 rounded-xl px-3 py-2 text-sm"
            aria-label={save.settings.sound ? "Mute sound" : "Unmute sound"}
          >
            {save.settings.sound ? "🔊" : "🔇"}
          </button>
          <button
            onClick={onShowTutorial}
            className="glass-panel min-h-11 min-w-11 rounded-xl px-3 py-2 text-sm"
            aria-label="How to play"
            title="How to play"
          >
            ?
          </button>
        </div>
      </header>

      <p className="mb-3 text-center text-sm text-muted-foreground">
        {save.settings.colorBlind || textureOnly
          ? "Follow the threads: tilt changes across, spacing changes down."
          : "Swap, explore, and follow the colour flow. Take your time."}
      </p>
      <Button
        variant="ghost"
        className="mb-2 min-h-11 self-center"
        aria-pressed={textureOnly}
        onClick={() => setTextureOnly((v) => !v)}
      >
        {textureOnly
          ? "Texture focus on. Show colours"
          : "Try texture focus without colour matching"}
      </Button>
      {textureOnly && (
        <p className="mb-2 text-center text-sm text-muted-foreground">
          Match the tilt and spacing of the threads to the goal. Colours are not needed.
        </p>
      )}
      <div className="relative flex flex-1 items-center justify-center pt-28">
        <button
          type="button"
          onClick={() => setGoalExpanded((v) => !v)}
          aria-label={goalExpanded ? "Shrink goal preview" : "Enlarge goal preview"}
          className="glass-panel absolute left-0 top-0 z-10 flex items-center gap-2 rounded-xl px-2 py-1.5 transition"
          title="Goal tapestry: arrange tiles to match"
        >
          <img
            src={goalPreview}
            alt={
              save.settings.colorBlind || textureOnly
                ? "Goal colour and woven texture preview"
                : "Goal gradient preview"
            }
            className={`rounded-md transition-all ${goalExpanded ? "h-56 w-56" : "h-12 w-12"}`}
            style={{ imageRendering: "pixelated" as const }}
          />
          <span
            className="font-display text-[9px] font-semibold uppercase tracking-[0.18em] leading-none"
            style={{ color: "var(--cw-muted)" }}
          >
            Goal
          </span>
        </button>
        <GameBoard
          level={level}
          colorBlind={save.settings.colorBlind || textureOnly}
          textureOnly={textureOnly}
          onProgress={setProgress}
          onMove={() => setMoves((m) => m + 1)}
          onComplete={() => {
            campaignAttemptRef.current?.complete();
            playVictory();
            haptics.victory();
            setVictory(true);
            onComplete(level.id, moves + 1);
          }}
          hintToken={hintToken}
          resetToken={resetToken}
          undoToken={undoToken}
          onUndoAvailable={setCanUndo}
          onUndo={() => setMoves((m) => Math.max(0, m - 1))}
        />
      </div>

      <footer className="mt-4">
        <div className="glass-panel rounded-2xl p-4">
          <div className="mb-2 flex items-center justify-between text-xs font-medium">
            <span className="text-muted-foreground">Tapestry progress</span>
            <span className="text-brand-cyan">{progress}% woven</span>
          </div>
          <div
            role="progressbar"
            aria-label="Tapestry progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-valuetext={`${progress}% woven`}
            className="h-2.5 overflow-hidden rounded-full bg-secondary"
          >
            <div
              className="h-full rounded-full bg-linear-to-r from-brand-violet to-brand-cyan transition-[width] duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-1">
            <span className="text-xs text-muted-foreground">No timer</span>
            <Button
              variant="ghost"
              className="min-h-11"
              disabled={!canUndo || victory}
              onClick={() => setUndoToken((t) => t + 1)}
              aria-label="Undo last swap"
            >
              ↶ Undo
            </Button>
            <button
              onClick={() => setHintToken((t) => t + 1)}
              className="min-h-11 rounded-md bg-secondary px-3 py-2 text-sm text-secondary-foreground hover:bg-accent"
              aria-label="Show hint"
            >
              ✨ Hint
            </button>
          </div>
          <p className="text-center text-xs text-muted-foreground">
            Explore freely. Undo is here whenever you need it.
          </p>
        </div>
      </footer>

      {victory && (
        <VictoryModal
          level={level}
          moves={moves}
          textures={save.settings.colorBlind || textureOnly}
          textureOnly={textureOnly}
          onNext={() => onNext(level.id)}
          onGallery={onBack}
        />
      )}
    </div>
  );
}

function VictoryModal({
  level,
  moves,
  textures,
  textureOnly,
  onNext,
  onGallery,
}: {
  level: LevelDef;
  moves: number;
  textures: boolean;
  textureOnly: boolean;
  onNext: () => void;
  onGallery: () => void;
}) {
  const preview = useMemo(
    () => generatePreview(level, 440, textures, textureOnly),
    [level, textures, textureOnly],
  );
  const badge = completionBadge(level);
  const chapterReward = chapterRewardForLevel(level);
  const isFinalLevel = LEVELS.at(-1)?.id === level.id;
  const [shareStatus, setShareStatus] = useState("");
  const [manualShare, setManualShare] = useState(false);
  const shareBadge = async () => {
    setShareStatus("");
    setManualShare(false);
    try {
      if (navigator.share) {
        await navigator.share({
          title: `ChromoWeave · ${badge.title}`,
          text: badge.text,
          url: badge.url,
        });
        setShareStatus("Badge shared!");
      } else {
        await navigator.clipboard.writeText(`${badge.text}\n${badge.url}`);
        setShareStatus("Badge copied! Paste it into a message to a friend.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setManualShare(true);
      setShareStatus("Sharing is unavailable here. Copy the message below instead.");
    }
  };
  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(open) => {
        if (!open) onGallery();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="glass-panel fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-3rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl p-6 text-center focus:outline-none"
        >
          <div className="relative mx-auto mb-5 h-56 w-56">
            <div
              className="absolute inset-0 rounded-2xl"
              style={{
                backgroundImage: `url(${preview})`,
                backgroundSize: "cover",
                boxShadow:
                  "0 0 60px 10px rgba(244,114,182,0.45), 0 0 120px 20px rgba(56,189,248,0.35)",
                animation: "chromoweave-pulse 3s ease-in-out infinite",
              }}
            />
          </div>
          <p className="font-display text-xs uppercase tracking-[0.3em] text-white/60">
            {level.name}
          </p>
          <DialogPrimitive.Title className="font-display title-shimmer mt-2 text-3xl font-extrabold">
            Stunning tapestry complete!
          </DialogPrimitive.Title>
          <p className="mt-2 text-sm text-muted-foreground">
            A little colour, a little discovery. Beautifully woven.
          </p>
          <div className="mt-4 rounded-2xl border border-border bg-secondary p-3 text-secondary-foreground">
            <p className="text-sm">{badge.icon} Level badge earned</p>
            <p className="font-display text-lg font-semibold">{badge.title}</p>
            <p className="text-xs">{level.name} · Earned at your own pace</p>
          </div>
          {chapterReward && (
            <div className="mt-3 rounded-2xl border border-brand-violet bg-brand-surface p-3">
              <p className="text-sm">🏆 Chapter complete</p>
              <p className="font-display text-lg font-semibold text-brand-violet">
                {chapterReward}
              </p>
              <p className="text-xs text-muted-foreground">A special badge for your collection.</p>
            </div>
          )}
          <Button
            variant="secondary"
            className="mt-3 min-h-11 w-full"
            onClick={() => void shareBadge()}
          >
            Share my badge
          </Button>
          <p role="status" className="mt-2 text-sm text-muted-foreground">
            {shareStatus}
          </p>
          {manualShare && (
            <textarea
              aria-label="Badge message to copy"
              readOnly
              value={`${badge.text}\n${badge.url}`}
              className="mt-2 min-h-32 w-full rounded-xl bg-secondary p-3 text-sm text-secondary-foreground"
              onFocus={(e) => e.currentTarget.select()}
            />
          )}
          <details className="mt-3 text-sm text-muted-foreground">
            <summary className="cursor-pointer">View my moves</summary>
            <p className="mt-2">Woven in {moves} moves.</p>
          </details>
          <div className="mt-6 flex flex-col gap-3">
            <button
              onClick={onNext}
              className="glow-button font-display rounded-2xl px-6 py-4 text-lg font-bold"
            >
              {isFinalLevel ? "View my journey →" : "Next Tapestry →"}
            </button>
            <button
              onClick={onGallery}
              className="glass-panel font-display rounded-2xl px-6 py-3 text-sm font-medium"
            >
              Back to journey
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

type TutorialStep = {
  title: string;
  body: string;
  icon: string;
  visual: "grid" | "drag" | "anchor" | "progress" | "hint" | "victory";
};

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    icon: "🎨",
    title: "Welcome to ChromoWeave",
    body: "You are a weaver of light. Each level is a tapestry whose colors have been gently shuffled. Put every color back into its perfect place, calmly and at your own pace.",
    visual: "grid",
  },
  {
    icon: "👆",
    title: "Drag a tile",
    body: "Press and hold any tile, then drag it onto another tile. When you let go, the two tiles swap colors. There is no timer. Take a breath, look at the gradient, and follow the flow of light.",
    visual: "drag",
  },
  {
    icon: "📌",
    title: "Anchor tiles guide you",
    body: "Tiles marked with a small dot are anchors. They are already in the right place and cannot move. Use them as a compass. Every other tile flows smoothly between the anchors.",
    visual: "anchor",
  },
  {
    icon: "🌈",
    title: "Follow the gradient",
    body: "Colours fade smoothly between anchors. Prefer another way to see the pattern? Enable Colour + Texture in Settings: thread tilt changes across the board, and spacing changes down. Match the enlarged goal tapestry at your own pace.",
    visual: "grid",
  },
  {
    icon: "📈",
    title: "Watch your tapestry grow",
    body: "The percentage shows how many movable tiles are in place. There is no timer or penalty for exploring. Try Texture focus to match threads without comparing colour shades. Undo restores your last swap.",
    visual: "progress",
  },
  {
    icon: "✨",
    title: "Stuck? Ask for a hint",
    body: "Tap ✨ Hint anytime for guidance. Hints are free and have no penalty. Undo takes back a swap. Tap ↺ to reshuffle, 🔊 to mute, and ? to revisit this guide.",
    visual: "hint",
  },
  {
    icon: "🏆",
    title: "Complete the tapestry",
    body: "When every tile is home, the tapestry comes alive and the next one unlocks. Each level has its own badge. Finish all four levels in a chapter for a special reward. Ready to weave?",
    visual: "victory",
  },
];

function TutorialOverlay({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const s = TUTORIAL_STEPS[step];
  const isLast = step === TUTORIAL_STEPS.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDone();
      if (e.key === "ArrowRight") setStep((i) => Math.min(i + 1, TUTORIAL_STEPS.length - 1));
      if (e.key === "ArrowLeft") setStep((i) => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(open) => {
        if (!open) onDone();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className="fixed inset-0 z-50 backdrop-blur-md"
          style={{ background: "var(--cw-overlay)" }}
        />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="glass-panel fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-2.5rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl p-6 focus:outline-none"
        >
          <div className="mb-4 flex items-center justify-between">
            <span
              className="font-display text-[10px] uppercase tracking-[0.3em]"
              style={{ color: "var(--cw-muted-soft)" }}
            >
              Step {step + 1} of {TUTORIAL_STEPS.length}
            </span>
            <button
              onClick={onDone}
              className="font-display text-xs uppercase tracking-wider opacity-70 hover:opacity-100"
              aria-label="Skip tutorial"
            >
              Skip
            </button>
          </div>

          <TutorialVisual kind={s.visual} />

          <div className="mt-5 text-center">
            <div className="text-4xl" aria-hidden>
              {s.icon}
            </div>
            <DialogPrimitive.Title className="font-display mt-2 text-2xl font-extrabold">
              {s.title}
            </DialogPrimitive.Title>
            <p className="mt-3 text-sm leading-relaxed" style={{ color: "var(--cw-muted)" }}>
              {s.body}
            </p>
          </div>

          <div className="mt-5 flex items-center justify-center gap-1.5" aria-hidden>
            {TUTORIAL_STEPS.map((_, i) => (
              <span
                key={i}
                className="h-1.5 rounded-full transition-all"
                style={{
                  width: i === step ? 24 : 8,
                  background: i === step ? "var(--cw-fg)" : "var(--cw-glass-border)",
                }}
              />
            ))}
          </div>

          <div className="mt-5 flex gap-3">
            <button
              disabled={step === 0}
              onClick={() => setStep((i) => Math.max(i - 1, 0))}
              className="glass-panel font-display min-h-12 flex-1 rounded-2xl px-4 py-3 text-sm font-medium disabled:opacity-40"
            >
              ← Back
            </button>
            <button
              onClick={() => (isLast ? onDone() : setStep((i) => i + 1))}
              className="glow-button font-display min-h-12 flex-[1.4] rounded-2xl px-4 py-3 text-base font-bold"
            >
              {isLast ? "Start weaving ✨" : "Next →"}
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function TutorialVisual({ kind }: { kind: TutorialStep["visual"] }) {
  // Tiny illustrative 4x4 swatch derived from a warm gradient
  const cells = useMemo(() => {
    const palette = [
      "#FFD89B",
      "#FFB778",
      "#FF8E64",
      "#FF6F61",
      "#F5C39A",
      "#F0A07A",
      "#E07A6A",
      "#C04848",
      "#D9A38F",
      "#C57F84",
      "#A66D8E",
      "#84529A",
      "#A88FB8",
      "#8A7BC2",
      "#6C7CD0",
      "#4D6BD8",
    ];
    return palette;
  }, []);

  const highlight = kind === "drag" ? 5 : kind === "anchor" ? -1 : kind === "hint" ? 10 : -2;
  const anchors = new Set(kind === "anchor" ? [0, 3, 12, 15] : []);
  const dragTarget = kind === "drag" ? 10 : -1;

  if (kind === "progress") {
    return (
      <div className="rounded-2xl p-4" style={{ background: "var(--cw-glass-border)" }}>
        <div className="mb-2 flex justify-between text-xs" style={{ color: "var(--cw-muted)" }}>
          <span>Tapestry progress</span>
          <span>68% woven</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
          <div className="h-full w-[68%] rounded-full bg-linear-to-r from-brand-violet to-brand-cyan" />
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          No timer. Undo and hints are always available.
        </p>
      </div>
    );
  }

  if (kind === "victory") {
    return (
      <div
        className="grid grid-cols-4 gap-1.5 rounded-2xl p-3"
        style={{ background: "var(--cw-glass-border)" }}
      >
        {cells.map((c, i) => (
          <div
            key={i}
            className="aspect-square rounded-md"
            style={{
              background: c,
              boxShadow: "0 0 12px rgba(255,255,255,0.25)",
              animation: `chromoweave-pulse ${2 + (i % 4) * 0.2}s ease-in-out infinite`,
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      className="relative grid grid-cols-4 gap-1.5 rounded-2xl p-3"
      style={{ background: "var(--cw-glass-border)" }}
    >
      {cells.map((c, i) => {
        const isHighlight = i === highlight;
        const isAnchor = anchors.has(i);
        const isTarget = i === dragTarget;
        return (
          <div
            key={i}
            className="relative aspect-square rounded-md"
            style={{
              background: c,
              outline: isHighlight
                ? "3px solid rgba(255,255,255,0.95)"
                : isTarget
                  ? "2px dashed rgba(255,255,255,0.85)"
                  : "none",
              outlineOffset: 1,
              transform:
                isHighlight && kind === "drag" ? "translate(8px, 10px) scale(1.08)" : "none",
              transition: "transform 400ms ease",
              animation:
                isHighlight && kind === "hint"
                  ? "chromoweave-pulse 1.2s ease-in-out infinite"
                  : undefined,
              zIndex: isHighlight ? 2 : 1,
            }}
          >
            {isAnchor && (
              <span className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
            )}
          </div>
        );
      })}
    </div>
  );
}
