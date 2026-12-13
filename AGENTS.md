<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

## Campaign analytics

- Campaign events use validated, write-only database RPCs with short-lived session capabilities; never expose campaign tables or associate events with account identifiers, so guest play stays private.
- Initialize browser attribution after hydration and track each puzzle attempt in GameScreen, so resets and next-level navigation follow the same event path.

## Puzzle accessibility

- Share texture rendering between board tiles and goal previews via src/utils/weave.ts so both convey the same non-numeric cues.
- Keep swap history inside GameBoard and use one validated swap helper for keyboard, pointer, and Undo so anchors remain fixed on every path.

## Typography

- Define display and interface fonts in src/styles.css and load the matching families in the root head, so all screens retain consistent typography.

## Logo assets

- Derive the home logo and app icons from the complete woven symbol, preserving all three tile rows and transparent margins so the artwork never appears cropped.

## Relaxed rewards

- Derive level badges from the completed level ID and chapter badges from all four chapter levels in src/utils/badges.ts; never use speed, moves, or hints.
- Render the sequential level map in src/components/LevelJourney.tsx and keep completion IDs as the only saved reward state.
- Keep texture-focus backgrounds and previews identical and omit live correctness rings so colour matching is optional.
- Show GameBoard.onProgress as an integer percentage from 0 to 100; retain the exact ratio internally for completion detection.

## Continuous integration

- Keep generated bundles and route trees out of lint; disable only formatting checks for generator-owned integration and MCP files, because generators overwrite their style.
- Run lint and the existing Bun tests in web CI before uploading artifacts; use Node.js 24-compatible GitHub actions to avoid deprecated runtimes.
