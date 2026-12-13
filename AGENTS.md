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
- Award shareable badges from completed level difficulty only, never speed, moves, or hints, so accessibility assistance carries no penalty.
- Keep texture-focus backgrounds and previews identical and omit live correctness indicators so colour matching is optional and exploration is not punished.
