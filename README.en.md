# 叠彩 · PASTEL STACK

English | [简体中文](./README.md)

A **pastel falling-block puzzle game** built with pure HTML, CSS and vanilla JavaScript: on a 10 × 20 board, four classic tetrominoes — I (line), O (square), T and L — fall in randomly chosen light colours. Filling one row scores 10 points; clearing two, three or four rows at once scores 30, 50 and 70 points and triggers four different synthesized chime melodies. It ships with day / night themes, Easy / Medium / Complex difficulties, continuous background music, local history statistics and poster / text / native sharing.

- **Open locally and play**: double-click `index.html` in a browser (keep `styles.css` and `game.js` in the same folder).
- **Repository**: <https://github.com/flyfox-game/tetris.git> (the GitHub icon at the top right, the GitHub link in the menu footer, the share text and the poster footer all point here).
- **Zero dependencies, no build step at runtime, works offline**: no third-party libraries, no CDN, no npm packages, no audio or image files. Graphics are drawn with Canvas 2D and CSS; every sound is synthesized live with the Web Audio API. The game itself does not need Node.js.
- **Engineering approach**: follows the sibling `shooting` project — classic scripts (`<script src>`, no ES Modules, which avoids `file://` restrictions), numbered sources in `src/` concatenated by a zero-dependency script into `game.js`, fonts embedded as base64 in `styles.css`, and Node built-in end-to-end tests that drive a local Edge / Chrome over the DevTools protocol.
- **Final sizing update**: the play area (board and left info column) is 30% larger in width and height than the original release; blocks are restored to their original full-cell size with **no gaps between adjacent blocks** (`TILE_RATIO = 1`, `TILE_GAP = 0`). The **board frame outer width = the "下一个" (Next) preview card outer width = the dashed preview area outer width = the board Canvas width** (`10 × --cell`), all three exactly equal and aligned; the canvas is `4 × --cell` tall and draws pieces at the board's per-cell pixel size in the centre, so **preview blocks are exactly the same size as board blocks**. The 10 × 20 grid and all rules stay unchanged. See [Sizing: Blocks and Play Area](#sizing-blocks-and-play-area).
- Architecture and implementation details: [ARCHITECTURE.md](./ARCHITECTURE.md) ([简体中文](./ARCHITECTURE.zh-CN.md)).

![叠彩 · PASTEL STACK main menu](./square-game-page.png)

| Day mode | Night mode |
| --- | --- |
| ![Day mode gameplay](assets/screenshots/day.png) | ![Night mode gameplay](assets/screenshots/night.png) |

![1920×1080 gameplay (470×940 board, full 1.3× play area)](assets/screenshots/day-1080p.png)

## Table of Contents

- [Quick Start](#quick-start)
- [Controls](#controls)
- [Requirements Traceability](#requirements-traceability)
- [Gameplay Rules](#gameplay-rules)
- [Three Difficulties and Random Generation](#three-difficulties-and-random-generation)
- [Day / Night Modes and Visual Design](#day--night-modes-and-visual-design)
- [Sizing: Blocks and Play Area](#sizing-blocks-and-play-area)
- [Audio Design](#audio-design)
- [History Statistics and Sharing](#history-statistics-and-sharing)
- [File Structure and Architecture](#file-structure-and-architecture)
- [Automated Tests](#automated-tests)
- [Local Data and How to Clear It](#local-data-and-how-to-clear-it)
- [Fonts and Licenses](#fonts-and-licenses)

## Quick Start

1. Double-click **`index.html`** (or drag it into a browser window) to play locally (keep `styles.css` and `game.js` in the same folder). Desktop Edge / Chrome is recommended; verified at 1440 × 900 and 1920 × 1080 desktop viewports and 390 × 844 portrait mobile.
2. On the main menu, choose a difficulty with `←` `→`, keys `1` `2` `3` or the mouse, then press `Enter` or click **开始游戏** ("Start Game").
3. During play, move with `←` `→`, rotate with `Space` or `Enter`, hold `↓` to speed up falling, and press `Esc` at any time to terminate and exit the run.

- Playing requires **no** Node.js, npm, third-party packages or network, and no build command. `index.html` only references `styles.css` and `game.js` in the same folder; fonts are embedded in `styles.css` as base64, so `file://` works without font CORS issues.
- Because of browser autoplay policies, the page needs one click or key press before sound starts (clicking a difficulty card, switching theme, pressing any key or clicking Start all work). Afterwards the background music keeps playing across the menu, gameplay, pause (ducked) and the results screen until muted or the page is closed.
- Any static file server also works (for example `python -m http.server 8000` or `npx serve .`).
- Node is only needed for development: `node tools/build.mjs` re-bundles the sources (built-in modules only) and `node tools/screenshot.mjs` regenerates the screenshots under `assets/screenshots/`.

## Controls

| Key / Action | Effect |
| --- | --- |
| `←` / `→` (or `A` / `D`) | Move one cell left / right during play; hold or use key repeat to keep moving. On the main menu, switch difficulty |
| `Space` or `Enter` | Rotate the current piece clockwise during play (O never changes; wall kicks apply near walls and edges). `Enter` starts the game from the menu, resumes when paused, and replays on the results screen (if a button has focus, the focused button is activated instead) |
| `↓` (or `S`, hold) | Soft drop. On Medium a piece normally falls one cell per 620 ms; holding `↓` drops about one cell per 48 ms and releases back to the normal speed immediately |
| `P` | Pause / resume (game time freezes and background music is ducked to 22% while paused) |
| `Esc` | **Terminate or exit at any time**: during play or pause it immediately ends the run and returns to the main menu; the aborted run is not recorded. On the results screen it returns to the menu. When dialogs are open, `Esc` closes the topmost layer first (Share → History → Pause / Result) |
| `N` or the top-right Day / Night switch | Toggle day / night mode (page, board, menu and music mood change together and the preference is remembered) |
| `M` or the top-right sound button | Mute / unmute all sound. The button carries an `M` key badge; when muted its icon is slashed and red, and the menu footer labels it `M 静音` |
| `L` or top-right History / menu "历史与分享" | Open local history from the menu, pause screen or results screen (disabled while playing); close with `L`, `Esc` or the close button |
| Main menu `←` `→` / `1` `2` `3` | Switch difficulty (Easy / Medium / Complex); clicking the difficulty cards works too |
| Touch devices (viewport width ≤ 980 px) | Four buttons under the board — ◀ ▼ ↻ ▶ — move left / right, hold ▼ to soft drop and ↻ to rotate |
| Top-right GitHub icon / menu footer GitHub link | Open <https://github.com/flyfox-game/tetris.git> in a new tab |
| Results "分享战绩" | Open the run-share dialog: preview a 1080 × 1440 poster, save it as PNG, copy the share text, or invoke native sharing where supported |
| History "分享历史记录" | Build a history poster from cumulative stats and recent runs; closing Share returns to History |

The pause dialog offers Resume, Restart and Terminate & Exit; the results dialog offers Play Again, Share Result, History and Home. While a modal dialog is open, the background top bar and main stage are marked `inert`; clicking the backdrop, the close button or pressing `Esc` returns to the previous layer.

## Requirements Traceability

> Row numbers follow the original requirement list (the user's list skipped number 9; the gap is kept for traceability).

| # | Requirement | Implementation |
| --- | --- | --- |
| 1 | Day and night modes | Top-right segmented switch or `N`; CSS theme variables, Canvas board palette (interpolated over about 0.42 s), menu / dialogs / poster and music mood switch together; the preference is persisted in `localStorage` |
| 2 | No extra dependencies, run directly in the browser | Only `index.html` + `styles.css` + `game.js`; double-click `index.html` to play; no libraries, CDN or external requests; fonts embedded as base64; `node --test` asserts zero external resource requests |
| 3 | Easy / Medium / Complex with different falling and puzzle pressure | Each difficulty sets its starting fall interval (900 / 620 / 400 ms), minimum interval (320 / 190 / 100 ms), soft-drop interval, speed-up every 10 lines and shape weights (Easy favours I/O, Complex favours T/L). All three start with the same 2-row holed garbage stack (8 cells + 2 holes per row, 16 cells total) |
| 4 | `Esc` can terminate or exit at any time | During play / pause `Esc` immediately exits to the main menu, plays the exit cue and does not record the run; on the results screen `Esc` returns home; with dialogs open `Esc` unwinds layer by layer (Share → History → Pause / Result) |
| 5 | Game over when blocks reach the top area | Rows 0–1 form a hatched danger zone. If any cell of a locked piece lands in the danger zone, or the spawn position is blocked by settled blocks, the run ends immediately and the results dialog opens; as the stack gets close to the top, the board frame and danger tag pulse |
| 6 | 1 row = 10, 2 rows in a row = 30, 3 = 50, 4 = 70 | One lock that completes 1 / 2 / 3 / 4 rows scores exactly 10 / 30 / 50 / 70 points (not summed per row); the left "消行得分" card, results and history all break down the four tiers |
| 7 | Clear chimes, with different sounds for multi-row clears | Four independent Web Audio recipes: single bright double chime, double rising triplet, triple five-note arpeggio, four-line seven-note fanfare. Note sequences, note counts, bass layers and timing all differ, and every call is logged to `audio.sfxLog` for tests |
| 8 | Background music throughout | Two 16-step arrangements: Day (104 BPM, Fmaj7–G6–Em7–Am7) and Night (84 BPM, Am9–Fmaj7–Cmaj7–G6). Once unlocked by the first interaction, music continues through menu, gameplay, pause (ducked to 22%) and results; mute only zeroes the master gain without stopping the scheduler |
| 10 | GitHub link on the page points to `https://github.com/flyfox-game/tetris.git` | Top-bar GitHub icon and menu-footer GitHub link use that exact URL (`target="_blank"`, `rel="noopener noreferrer"`); share text and poster footer use it too |
| 11 | Statistics and sharing of history records | Cumulative local stats (games, best score, total score, total lines, clear events, best combo, total play time, average score, per-tier clear counts, best per difficulty) plus the latest 30 runs. The History dialog shows stats and newest-first records. Run and history posters are 1080 × 1440 and can be saved as PNG, copied as text and passed to native sharing |
| 12 | Bilingual design and README documents following `shooting` | This file, [README.md](./README.md), [ARCHITECTURE.md](./ARCHITECTURE.md) and [ARCHITECTURE.zh-CN.md](./ARCHITECTURE.zh-CN.md), together with the same `src/` numbered modules, `tools/build.mjs`, zero-dependency CDP end-to-end tests and screenshot folders |
| 13 | Do not commit or push automatically unless the user explicitly asks | No Git operations were made during development; after the user's explicit request, the current code was committed and pushed to <https://github.com/flyfox-game/tetris.git> (local repository initialised, commit created and `main` pushed) |
| 14 | Four common tetromino shapes, random generation tied to difficulty, random light colours | Fixed shapes I, O, T and L (2 / 1 / 4 / 4 rotation states); type is drawn by per-difficulty weights; each piece picks a random colour from eight pastels (`#FFB3C1` … `#F3B8E6`, relative luminance 0.504–0.755) while avoiding repeating the previous colour; starting garbage uses pale grey-lilac `#D6D1E2` |
| 15 | Show the next piece on the right side | On desktop the "下一个" panel is the first card to the right of the board; on narrow screens it sits at the top. Its own Canvas draws `game.next` (shape and colour match what will actually spawn) and labels it, e.g. "L 形 · 薰衣草". The Next preview card outer width = the dashed preview area width = the board frame width = the board Canvas width; the canvas is 100% wide and `4 × --cell` tall, drawing pieces at the board's per-cell pixel size in a centred 4 × 4-cell zone, so preview blocks are pixel-for-pixel the same size as board blocks. When the current piece locks, `next` spawns exactly as previewed and a new next piece is generated immediately |
| 16 | Left / right arrows steer; Space or Enter rotates | `←` / `→` move one cell with boundary checks; both `Space` and `Enter` rotate clockwise with wall kicks. `Enter` is reused on the menu, pause and results screens for start / resume / replay |
| 17 | Down arrow speeds up falling | Holding `↓` uses `min(softDropMs, current interval × 30%)` (Medium 620 → 48 ms per cell) and releases instantly; the ghost outline brightens while soft-dropping |
| Added | Play area 30% larger; blocks restored to original size with no gaps | The board, side panels, gaps and layout maximum width are designed at 1.3× (the Next preview inside the side panel became a 4 × 4-cell canvas at the board's cell pitch). After an interim trial with small 34.2% tiles, blocks were restored to full-cell size (`TILE_RATIO = 1`, `TILE_GAP = 0`): adjacent blocks touch edge to edge with zero background showing through, while a thin inner outline and bevels keep each cell readable. See [Sizing: Blocks and Play Area](#sizing-blocks-and-play-area) |
| Added | Next-preview blocks match the board; board, Next preview card and preview area are all equally wide | `.game-layout` defines a shared `--cell` and `--board-outer: calc(var(--cell) * 10)`. The board rim is drawn as an inset `.board-frame::after` overlay flush with the Canvas edge instead of layout-consuming padding/border, so **board frame outer width = board Canvas width = `10 × --cell`**. The Next card now uses `padding: 19px 0 0; border: 0; overflow: hidden`, drawing its 2 px ink outline as a non-layout `box-shadow: 0 0 0 2px var(--ink), 6px 6px 0 var(--pop-1)` ring (mobile `3px 3px 0 var(--pop-1)`), so the **card outer width = `10 × --cell`**. `.next-wrap` is `100%` wide and fills the card content box (dashed top divider and bottom corners clipped by the card radius, no side borders or side padding), so its **outer width is also `10 × --cell`**, equal to the board frame and board Canvas. On desktop the right column is `--board-outer`; on phones the game stacks three rows (score bar / Next card / board) with `.col-right { width: calc(var(--cell) * 10) }`, aligning card, preview area, board frame and board Canvas left and right. The `.col-left` score bar now shares the same `calc(var(--cell) * 10)` width, so the score bar, Next card, preview area, board frame and board Canvas all align left and right; the score bar's type, padding and gaps scale with `--cell` via `clamp()` so text never overflows the card. The canvas is 100% wide and `4 × --cell` tall; `_renderNext()` draws at the board's per-cell pixel size (`boardCanvas.width / 10`) in a centred 4 × 4-cell zone. At 1920 × 1080: board frame / Next card / preview area / board Canvas all 470, preview canvas 462 × 188, blocks 47 px. At 1440 × 900: 394, canvas 386 × 157.6, 39.4 px. At 390 × 844: 245, canvas 241 × 98, 24.5 px. Tests check board-frame, card, preview-area and canvas width equality, alignment, CSS and internal cell pitches, and the actual purple bounding box of the L preview |
| Added | Initial stack height is 2 rows | Every difficulty starts with holed garbage in the bottom two rows only (2 rows × 8 cells + 2 holes per row = 16 `#D6D1E2` cells). Card descriptions, summaries and the "堆叠" (stack) pips on Easy / Medium / Complex all show 2 rows; difficulty still differs through falling pace and shape weights, and the tests assert that initial garbage exists only in rows 18–19 |
| Added | Mobile top score bar matches the board width | Mobile layout `.col-left, .col-right { width: calc(var(--cell) * 10) }`: the score bar, Next card, preview area and board are all `10 × --cell` and aligned left and right; inside the bar the score (`clamp(24px, --cell × 1.63, 40px)`), badge, lines / time text, gaps and padding all scale with `--cell` via `clamp()`, so even 360 × 640 keeps text inside the card |
| Added | Next area and operation-button area widths aligned | Desktop 操作 keys card `.col-right .keys-card { width: 100%; align-self: stretch }` matches the Next card and board width and alignment (1920 × 1080: 470 px, 1440 × 900: 394 px, 1366 × 768: 328 px, 1024 × 768: 240 px); mobile `.touch-controls { width: 100%; justify-content: space-between }` spans the board width with buttons `clamp(32px, --cell × 2.04, 52px)` × `clamp(34px, --cell × 1.96, 48px)` (≤ 640 px caps 50 × 44 px), first / last button outer edges aligned with the board (390 × 844: four 50 × 44 px buttons spanning 245 px) |
| Added | Every rounded border on the page is 5px | All 63 `border-radius` declarations in `src/styles.css` become `5px` (cards, panels, buttons, theme switch, badges, keycaps, board frame / Canvas, preview card / Canvas, touch buttons, dialogs, stat tiles, history rows, share text box, toast, decorative blocks and more); only `.diff-summary` is `0 5px 5px 0`, `.board-frame::after` inherits, and `.next-wrap` stays `0` (clipped by the card radius). Tests walk every element and assert radii are only `0px` or `5px` |
| Added | Line-clear fireworks | Every clear bursts fireworks along each cleared row: 2 per row (3 per row for a quad), each rising with a trail then exploding into 15–19 radial sparks plus a shock ring and centre flash; delay + burst ≤ 0.9 s and everything fades out within about 1 s. Main colours come from high-saturation `FIREWORK_COLORS`, accents from the cleared tiles' pastel colours; vivid on day, night and mobile boards |
| Added | Responsive layout and touch controls | ≤ 980 px switches to a compact HUD strip + board + touch buttons; ≤ 640 px collapses the top bar to icons and stacks dialogs in one column; wide touch devices also show touch buttons; `prefers-reduced-motion` supported |

## Gameplay Rules

- **Board**: 10 columns × 20 rows. Rows 0–1 are the top danger zone, marked with coral hatching and a dashed boundary line. New pieces spawn in rows 2–3 (`SPAWN_Y = DANGER_ROWS = 2`), so a run never starts in a failed state.
- **Seven basic actions**: move left / right (`←` / `→`), rotate clockwise (`Space` / `Enter`), hold to soft drop (`↓`), pause (`P`), exit (`Esc`), toggle theme (`N`) and mute (`M`). Moves and rotations are rejected when blocked by walls, settled blocks or the board edge; failed rotations try the nine wall-kick offsets `(0,0), (-1,0), (1,0), (-2,0), (2,0), (0,-1), (-1,-1), (1,-1), (0,-2)` in order.
- **Ghost piece**: a dashed outline at the landing position shows where the current piece will settle; the outline brightens while `↓` is held.
- **Locking and line clears**: when a piece cannot fall further it locks into the board. If any locked cell lies in rows 0–1, or the next piece's spawn cells overlap existing blocks, the run ends immediately. Otherwise, full rows trigger a 260 ms clear animation (flashing rows, flying particles, fireworks bursting along the cleared rows and fading quickly, and a floating `+points` label); when it finishes the full rows are removed, rows above shift down and the next piece spawns. Without full rows, a soft lock cue plays and the next piece spawns directly.
- **Scoring**: points are awarded only for rows completed simultaneously by one lock. Moving, rotating, soft dropping and merely locking a piece score nothing.

  | Rows completed at once | Points | Clear label | Sound label | Notes |
  | --- | --- | --- | --- | --- |
  | 1 | **+10** | 单行消除 | 单行 · 清脆双击 (Single · bright double chime) | 2 |
  | 2 | **+30** | 双行连消 | 双行 · 上行三连音 (Double · rising triplet) | 3 |
  | 3 | **+50** | 三行连消 | 三行 · 五音琶音 (Triple · five-note arpeggio) | 5 |
  | 4 | **+70** | 四行连消 | 四行 · 四连凯歌 (Quad · seven-note fanfare) | 7 |

- **Difficulty pace**: every 10 cleared lines speeds up the normal fall interval by the difficulty's ramp factor until its minimum interval is reached. Soft drop always stays clearly faster than the current normal interval.
- **Failure and results**: on failure the game records the final score, difficulty, lines, clear events, single / double / triple / quad counts, best combo, duration and timestamp, saves them to local history, plays the game-over cue and opens the results dialog. If the score beats the previous best for that difficulty and is greater than 0, the run is marked "新纪录" (New Record).
- **Pause**: `P`, the top-bar pause button or the pause dialog. While paused, `elapsedMs`, the clear animation, particles and drop timing freeze, and music is ducked; they resume on continue. Switching tabs to the background pauses automatically and cancels soft drop.
- **Exit at any time**: pressing `Esc` during play or pause (or clicking the top-bar brand / "终止并退出") immediately ends the run and returns to the menu **without writing history**, showing the toast "已终止并退出本局，本局成绩未计入历史". `Esc` on the results screen only returns home and never records the run twice. A finished 0-point run still counts toward games and appears in the records list, but is never a new record.

## Three Difficulties and Random Generation

### Difficulty parameters

| Difficulty (UI name / internal id) | Starting interval | Minimum interval | `↓` held interval | Speed-up per 10 lines | Starting garbage | Holes per row | Shape weights I / O / T / L |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **简单** Easy `easy` | 900 ms/cell | 320 ms/cell | 70 ms/cell | 3.5% | 2 rows (16 cells) | 2 | 30% / 30% / 20% / 20% |
| **中等** Medium `medium` (default) | 620 ms/cell | 190 ms/cell | 48 ms/cell | 5.0% | 2 rows (16 cells) | 2 | 25% / 25% / 25% / 25% |
| **复杂** Complex `hard` | 400 ms/cell | 100 ms/cell | 32 ms/cell (30 ms at floor) | 6.5% | 2 rows (16 cells) | 2 | 20% / 15% / 30% / 35% |

```text
normal = max(minFallMs, fallMs × (1 - rampPer10Lines) ^ floor(clearedLines / 10))
soft   = max(20, round(min(softDropMs, normal × 0.3)))
```

- **Initial stack height is fixed at 2 rows**: whichever difficulty is chosen, a new game starts with holed garbage in rows 18–19 only (2 rows × 8 cells + 2 holes = 16 cells), while new pieces spawn in rows 2–3. The three difficulty cards, their two-lit "堆叠" (stack) pips and the summary text all reflect this.
- The three difficulties step up across **falling pace and shape distribution**: Complex falls fastest and raises the share of harder-to-place T and L pieces to 65%; Easy is slowest, with I and O together making up 60%. The starting stack height no longer varies by difficulty.
- Each garbage row uses Fisher–Yates to leave 2 random holes and always uses `#D6D1E2` pale grey-lilac (never random piece colours), so no row starts full; rows 0–17 are empty at the start of every game.
- `pickType(difficultyId, rng)` draws a type from cumulative difficulty weights. Every generated piece calls `pickPastelColor(rng, avoidColor)` to pick a random colour from the pastel set while avoiding the previous colour.
- Tests draw 6000 samples per difficulty with a fixed seed: Easy T+L share is about 40%, Complex about 65%, and all four shapes appear in every difficulty.

### The four pieces and random pastel colours

| Piece | Name | Rotation states | Cells per state | Shape notes |
| --- | --- | --- | --- | --- |
| `I` | 长条 (Line) | 2 | 4 | Horizontal 4 or vertical 4; spawns horizontal |
| `O` | 方块 (Square) | 1 | 4 | 2 × 2; rotation leaves it unchanged |
| `T` | T 形 (T) | 4 | 4 | 3 + 1 and 2 × 3 in four orientations |
| `L` | L 形 (L) | 4 | 4 | 3 + 1 corner and 2 × 3 in four orientations |

| Colour | Hex | Relative luminance (WCAG) | Usage |
| --- | --- | --- | --- |
| Rose | `#FFB3C1` | 0.574 | Random piece colour |
| Peach | `#FFD0A8` | 0.692 | Random piece colour |
| Butter | `#F6E27F` | 0.755 | Random piece colour |
| Pistachio | `#B8E6B0` | 0.699 | Random piece colour |
| Aqua | `#9FE1E0` | 0.666 | Random piece colour |
| Sky | `#A9C8F5` | 0.563 | Random piece colour |
| Lavender | `#C5B3F0` | 0.504 | Random piece colour |
| Peony | `#F3B8E6` | 0.590 | Random piece colour |
| Garbage grey-lilac | `#D6D1E2` | 0.654 | Starting holed garbage only |

Every piece colour has relative luminance above 0.5, asserted by tests through `colorLuminance`.

### Next-piece preview

The "下一个" card on the right on desktop (first card of the right column) and at the top on narrow screens draws `game.next` on its own Canvas. Type, rotation and colour are already fixed when the piece is generated, so the preview always matches the piece that actually spawns.

- **Board, Next preview card and preview area are all equally wide**: `.board-frame` no longer uses layout-consuming `padding + border`; it has `padding: 0; border: 0`, the same corner radius as the Canvas, and its rim is drawn by `.board-frame::after { inset: 0; border: 2px solid var(--frame-edge); border-radius: inherit; pointer-events: none }` flush with the Canvas edge without changing layout size, so **board frame outer width = board Canvas width = `10 × --cell`**. The Next card `.next-card` likewise drops its layout-consuming border and horizontal padding: `border: 0; padding: 19px 0 0; overflow: hidden`, with its 2 px ink outline drawn as a non-layout `box-shadow` ring (`.col-right .next-card { box-shadow: 0 0 0 2px var(--ink), 6px 6px 0 var(--pop-1) }`; mobile `3px 3px 0 var(--pop-1)`), so the **card outer width = `10 × --cell`**. `.next-wrap` is `100%` wide and fills the card content box (a 1.5 px dashed top divider separates the header, the bottom follows the card's rounded corners, no side borders or side padding), so its **outer width is also `10 × --cell`**. On desktop the right column is `--board-outer` = `10 × --cell`; on phones `.col-left, .col-right` are both `calc(var(--cell) * 10)`, so the top score bar, card, preview area, board frame and board Canvas align left and right (the board sits directly below the preview area). The score bar's score size (`clamp(24px, --cell × 1.63, 40px)`), header and badge type, lines / time type, gaps and padding all scale with `--cell` via `clamp()`, so the compact bar tightens automatically on narrow boards without overflowing. All hard shadows and the outline ring add no layout width.
- **Preview blocks match the board**: the canvas fills the preview-area content width (`100%` wide) and is `4 × --cell` tall; `_renderNext()` draws at the board's single-cell pixel size (`boardCanvas.width / 10`) inside a centred 4 × 4-cell zone, so every preview block is **exactly the same size as blocks on the board** (also full-cell and seamless) while the surrounding area shows only the dot background. Examples: 1920 × 1080 — board frame / Next card / preview area / board Canvas all 470, canvas 462 × 188, blocks 47 px; 1440 × 900 — 394, canvas 386 × 157.6, 39.4 px; 390 × 844 — 245, canvas 241 × 98, 24.5 px.

When the current piece locks (or its clear animation finishes), the old `next` becomes the new `current` and a new `next` is generated immediately from the difficulty weights and a random pastel colour. The caption above the preview shows the shape and colour, e.g. "长条 · 玫瑰粉" or "L 形 · 薰衣草".

## Day / Night Modes and Visual Design

The visual direction is **"candy-wrapper playbill × pastel block studio"**: by day, an oat-paper background, ink-blue outlines, a coral primary button and saturated hard pastel shadows; by night, a deep indigo background with cream ink lines, an apricot primary button and soft night glows instead of bright blobs. The large oblique Chinese title "叠彩" pairs with Barlow Condensed `PASTEL STACK` as the main poster, while a hard-shadowed "pace selection ticket" panel sits on the right.

| Element | Day `day` | Night `night` |
| --- | --- | --- |
| Page background `--bg` | `#F1EFE7` oat paper + ink-blue dots | `#0E1428` deep indigo + cream dots |
| Panels / secondary panels | `#FBFAF5` / `#ECE8F6` | `#18213E` / `#222D52` |
| Main / secondary text | `#202A44` / `#3F4C6A` | `#F5F0E7` / `#D9DAE3` |
| Primary button `--accent` | Coral `#F2837B` with ink outline and hard shadow | Apricot `#FFB48A` with cream outline |
| Board frame | Ink-blue 2 px outline `#202A44` drawn flush inside the Canvas edge + pale-lilac hard shadow | Thin cream 2 px outline `#F5F0E7` + dark indigo hard shadow |
| Canvas board / preview background | `#DDD9EC` / `#ECE8F6` | `#101932` / `#141D39` |
| Danger zone | Coral-red hatching `#DC5F59` | Bright coral hatching `#FF8F82` |
| Background decoration | Giant pale lilac / sky / peach block silhouettes + low-saturation glows | Same shapes at about 28% opacity with deep-indigo night glows |

- **Theme sync**: switching toggles `html[data-theme]` which drives CSS variables and transitions; `ui.themeMix` interpolates from 0 (day) to 1 (night) over about 0.42 s, and `mixCanvasTheme()` mixes board background, grid, danger zone, ghost outline, borders and highlights at the same time. Music changes arrangement through `audio.setMood()` on subsequent notes. An inline script reads `pastel-stack-prefs-v1` before styles load to prevent a flash on reload.
- **Typography**: Chinese display type is Smiley Sans (full font embedded); numbers, English titles and keycaps use Barlow Condensed (weights 500 / 600 / 700 / 800 embedded); body and Chinese UI text use the system sans-serif stack (PingFang SC / HarmonyOS Sans SC / Microsoft YaHei / Noto Sans SC).
- **Block rendering**: each cell of a piece is a full-cell pastel block with an inner bevel (light top/left, darker bottom/right), a soft vertical gradient, a 1–2 px inner outline and a short top-left gloss; garbage rows add two small dots. Active pieces, settled blocks, the next preview and the ghost outline are all driven by the same drawing function.
- **Motion**: hero mosaic pieces float gently; the score pops when points change; the board frame pulses in danger; line clears show a 260 ms white sweep, small square particles, **line-clear fireworks** (2 bursts per cleared row, 3 per row for a quad: bright launch trail → 15–19 radial sparks + shock ring + centre flash → quick fade, total ≤ 0.9 s per burst) and a `+10 / +30 / +50 / +70` pill popup; dialogs fade and rise slightly. All animations and transitions are disabled under `prefers-reduced-motion: reduce`.
- **Radii and outlines**: every rounded border on the page is **5px** (cards, panels, buttons, badges, keycaps, board and preview canvases, dialogs, touch buttons, toast, decorative blocks), giving a crisp flat-card look; hard shadows and outline rings add no layout width.
- **Accessibility**: every interactive control has a visible `:focus-visible` ring and a text label or `aria-label`; dialogs use `role="dialog"` + `aria-modal` and the background becomes `inert` while open; theme, sound, score and status announce through `aria-pressed` / `role="status"`. Text / background contrast was checked for small text in both themes.

## Sizing: Blocks and Play Area

The sizing request went through two iterations. The final version keeps the **10 × 20 grid and all rules unchanged** and settles on: **play area 30% larger in width and height (retained), blocks restored to their original full-cell size with no cell gaps**. An interim build once drew blocks at 34.2% of the cell pitch (`TILE_RATIO = 0.342`); per the latest request it now uses `TILE_RATIO = 1` and `TILE_GAP = 0` everywhere, including the board and the next preview.

| Item | Original release | Final version | Change |
| --- | --- | --- | --- |
| Tile side / cell pitch `TILE_RATIO` | 89% (`1 - 0.055 × 2`, 5.5% gap on each side) | **100%** (`TILE_RATIO = 1`, `TILE_GAP = 0`, no gap) | Original full size restored; adjacent tiles touch directly |
| Cell pitch cap | 36 px | **47 px** | ×1.306 |
| Board Canvas (measured at 1920 × 1080) | 360 × 720 px | **470 × 940 px** | ×1.305 on both axes |
| Tile side / cell pitch (1920 × 1080) | ≈ 32.0 px / 36 px cell, ≈ 4 px gaps | **47.0 px / 47 px cell, 0 gap** | Scales with the 1.3× play area, with no gaps |
| Board Canvas (measured at 1440 × 900) | 352 × 704 px | **≈ 394 × 788 px** | +12% (maximum that fits the viewport height) |
| Tile side / cell pitch (1440 × 900) | ≈ 31.3 px / 35.2 px cell | **≈ 39.4 px / 39.4 px cell, 0 gap** | Larger than the original tiles and seamless |
| Tile side / cell pitch (390 × 844 phone) | ≈ 24.9 px / 27.9 px cell | **≈ 24.5 px / 24.5 px cell, 0 gap** | Full-cell drawing, no gaps; mobile now stacks three centred rows (score bar / Next card / board) and solves the pitch for the 20 + 4 cells |
| Board frame outer width | = board Canvas + 20 px (8 padding + 2 border per side) | **= board Canvas = `10 × --cell`** (rim drawn by an inset `::after` overlay flush with the Canvas edge) | Board width equals the top / right preview card and dashed preview area |
| "下一个" preview card outer width | = board Canvas + 20 px (desktop) / + 16 px (phone) (padding + border) | **= board frame = preview area outer width = `10 × --cell`** (outline drawn as a non-layout `box-shadow` ring, zero horizontal padding, preview area fills the card) | Preview card width equals the board |
| Left info column width | 232 px | **302 px** | ×1.302 |
| Column gap | 32 px | **42 px** | ×1.313 |
| Next-piece preview | 112 px-tall full-width canvas with shape-dependent tile size | **Board frame outer width = Next preview card outer width = preview area outer width = board Canvas width = `10 × --cell`; canvas 100% wide × `4 × --cell` tall** (1920 × 1080: 470 / 470 / 470 / 470 / canvas 462 × 188 px; 1440 × 900: 394 / 394 / 394 / 394 / canvas 386 × 157.6 px; 390 × 844: 245 / 245 / 245 / 245 / canvas 241 × 98 px) | Board, preview card and preview area all equally wide; preview blocks equal board blocks 1:1 |
| Game layout maximum width | 1120 px | **1480 px** | ×1.32 |

- **Cell pitch formula**: on desktop `.game-layout` defines `--cell = clamp(24px, min((100dvh - 112px) / 20, (100dvh - 196px) × 1.3 / 20, (100vw - 790px) / 10), 47px)` and `--board-outer: calc(var(--cell) * 10)`, shared by the board (`10 × --cell` wide and tall, frame included) and the Next preview (card, preview area and board equally wide; canvas `4 × --cell` tall); the three columns are `302px / auto / (10 × --cell)` (the right column equals the board = the Next card width). The first term keeps the board fully visible at 900 px viewport height; the second allows the full 1.3× (47 px/cell) on larger screens such as 1920 × 1080.
- **Viewport constraint**: at 1440 × 900 the old board was 704 px tall, while a 1.3× board (915 px) cannot fit in the viewport at all. The layout therefore takes the largest value that fits completely (about 394 × 788 px, 39.4 px/cell — still larger than before), widens the left info column to 302 px, and the right Next card, its preview area, the board frame and the board Canvas are all 394 px. At 1920 × 1080 both board dimensions are exactly 1.30× the original, with Next card / preview area / board all 470 px.
- **Gap-free drawing**: `drawPastelTile()` fills the whole cell with `fillRect`, so adjacent blocks meet pixel to pixel vertically and horizontally. Gradients, inner highlights / shades, the 1–2 px inner outline and the short gloss are all drawn inside the cell — nothing spills out and no board background shows through. Different colours meet cleanly at the boundary; same-coloured neighbours merge into a continuous block. Garbage cells keep two small dots to distinguish them.
- **Ghost and preview**: the ghost piece is now an inset dashed full-cell outline matching the full-size blocks. The next preview uses the same `drawPastelTile()`, with its cell pitch taken from the board's single-cell pixels (`boardCanvas.width / 10`). Its canvas is 100% of the preview-area content width and `4 × --cell` tall, and pieces are drawn in a centred 4 × 4-cell zone, so I / O / T / L preview pieces are seamless **and the same size as board blocks** (e.g. 47 px per block at 1920 × 1080); at the same time the board frame outer width = the Next preview card outer width = the dashed preview area outer width = the board Canvas width (all 470 px at 1920 × 1080). Clear particles are scaled to about 0.85 × cell pitch.
- **Narrow desktop**: between 981 and 1420 px wide, the left column shrinks to 260 px with a 22 px gap while the right column stays `--board-outer` (`10 × --cell`); `.col-right .next-card` keeps zero horizontal padding (`padding: 16px 0 0`), so the card and preview area always equal the board at `10 × --cell`, preventing overflow at viewports like 1366 × 768.
- **Phones / narrow screens (≤ 980 px)**: the game becomes three centred rows — a compact score bar (score at left; label / difficulty and lines / time at right), a Next-preview card, then the board and touch buttons. `.col-left, .col-right { width: calc(var(--cell) * 10); align-items: stretch }`: the top score bar, Next card, preview area, board frame and board Canvas are all `10 × --cell` wide and aligned left and right; the card's `.next-wrap` is `100%` wide and fills the card (`.col-right .next-card { padding: 7px 0 0 }`, outline drawn as a `box-shadow` ring); the board itself is `10 × --cell` wide, directly below the preview area. Inside the score bar, the score (`clamp(24px, --cell × 1.63, 40px)`), header and badge type, lines / time type, column gap and padding all scale with `--cell` via `clamp()` (e.g. score ≈ 40 px with 6 / 11 / 7 px padding at 390 × 844; ≈ 26 px with 5 / 7 / 5 px padding at 360 × 640), so even small screens never push text out of the card. The cell formula accounts for the 20 board cells plus 4 preview cells: `≤ 980 px` uses `clamp(16px, min((100dvh - 274px) / 24, (100vw - 40px) / 10), 36px)`, `≤ 640 px` uses `clamp(15px, min((100dvh - 256px) / 24, (100vw - 40px) / 10), 34px)`. At 390 × 844 this gives 24.5 px cells, board frame / score bar / Next card / preview area / board Canvas all 245 px and a 241 × 98 px preview canvas; at 360 × 640 all five are 160 px; the game area needs no vertical scrolling and the board plus touch buttons fit on the first screen. Wide touch devices keep the three-column layout and show touch buttons.
- **Everything moves together**: the danger-zone tag, board corners and outline, HUD font sizes and padding scale with the play area. The menu hero mosaic and share posters are external artwork and do not follow the board scale.

Screenshots: `assets/screenshots/day.png` and `night.png` are 1440 × 900, `day-1080p.png` is 1920 × 1080, `mobile-menu.png` / `mobile-game.png` are 390 × 844 portrait mobile, and `fireworks-quad.png` captures a quad clear mid-fireworks.

## Audio Design

Every sound is synthesized in the browser with the Web Audio API — **no audio files and no third-party audio libraries**.

### Background music

- **Signal chain**: `AudioEngine` owns `master → DynamicsCompressor → Analyser → destination`; `musicBus` and `sfxBus` feed the master chain, and a shared echo network (`delay 0.29 s → lowpass 2300 Hz → feedback 0.26 → wet 0.42`) adds space to the lead, bells and quad-clear cue. The compressor uses threshold −18 dB and ratio 4:1 to avoid clipping during rapid cues.
- **Sequencer**: 16 steps per bar, 4-bar loop. A 28 ms timer schedules 0.14 s ahead onto the AudioContext timeline to avoid `setInterval` jitter; when the context is suspended the time base resets so stale notes are never dumped on resume.
- **Two arrangements**:

  | Aspect | Day (104 BPM) | Night (84 BPM) |
  | --- | --- | --- |
  | Harmony | `Fmaj7 – G6 – Em7 – Am7` | `Am9 – Fmaj7 – Cmaj7 – G6` |
  | Bass | Syncopated triangle + sine an octave below on steps 0 / 6 / 8 / 11 / 14 | Longer notes on 0 / 6 / 8 / 14 with darker filtering |
  | Drums | Soft kicks on 0 / 8 / 10, rim on 4 / 12, hats on even steps, open hat on 14 | Light kick on 0 / 8, rim on 4 / 12, off-beat hats, open hat on 14 |
  | Lead | Eighth-note triangle plucks (chord tones +12) + octave sparkle + bell on 14 | Sparse sine bell arpeggio on 0 / 3 / 6 / 10 / 12 + soft lower-octave plucks |
  | Pad | Sawtooth low-pass pad (cutoff 1100 Hz) | Darker pad (cutoff 760 Hz) + root/fifth drone |

- **Scene levels**: `menu 0.90`, `playing 1.00`, `paused 0.22`, `gameover 0.72`, smoothed with `setTargetAtTime(…, 0.06)`; mute sets `master.gain` to 0 without stopping the scheduler. Music keeps running across the menu, gameplay, pause (ducked) and results screen, and keeps playing after returning to the menu.
- **Unlock**: the first `pointerdown` or `keydown` calls `audio.unlock()` to create / resume the AudioContext and start the scheduler; programmatic entry points such as `startGame`, theme switching and the sound button unlock explicitly too.
- **Observability**: `audio.musicSteps` counts scheduled steps and `audio.getLevel()` returns analyser RMS, so tests verify real audible output, continuous playback in every scene and ducking while paused.

### Clear chimes (four independent recipes)

| Rows | Label | Note sequence (Hz, in order) | Timbre and layers | Timing / length | Points |
| --- | --- | --- | --- | --- | --- |
| 1 | 单行 · 清脆双击 (Single · bright double chime) | C6 1046.5, G6 1568.0 (2 notes) | Triangle lead + octave sine overtone + C5 523.25 triangle bass | Notes 55 ms apart; lead 0.24 s | +10 |
| 2 | 双行 · 上行三连音 (Double · rising triplet) | E5 659.25, B5 987.77, E6 1318.51 (3 notes) | Triangle lead + overtones + two-note bass (329.63 / 493.88) + rising band-passed noise shimmer | Notes 65 ms apart; lead 0.28 s | +30 |
| 3 | 三行 · 五音琶音 (Triple · five-note arpeggio) | D5 587.33, G5 783.99, B5 987.77, E6 1318.51, G6 1567.98 (5 notes) | Sine lead + overtones + bass 293.66 / 392.0 + shimmer noise + closing G6 bell (0.5 s) | Notes 55 ms apart; lead 0.34 s | +50 |
| 4 | 四行 · 四连凯歌 (Quad · seven-note fanfare) | C5 523.25, E5 659.25, G5 783.99, C6 1046.5, E6 1318.51, G6 1567.98, C7 2093.0 (7 notes) | Fast triangle run + overtones + bass 130.81 / 196 / 261.63 + 110→55 Hz low impact + C-major triangle swell + 900→6200 Hz noise sweep + final C7 bell | Notes 50–70 ms apart; lead 0.5 s; tail to about 1.1 s | +70 |

The four recipes differ in note count (2 / 3 / 5 / 7), pitch sets, bass layers, noise layers and durations. Each call appends `{ name:'lineClear', lines, points, notes, label }` to `audio.sfxLog`; tests compare both the cues triggered by real clears and the four recipes invoked directly.

### Other sound effects

| Event | Design (all synthesized live) |
| --- | --- |
| Start game `playStart` | Four rising notes (C5–E5–G5–C6) triangle + overtones over a C3 sine bed |
| Move `playMove` | 392→428 Hz sine tick, 40 ms, quiet |
| Rotate `playRotate` | C5 → E5 triangle double tick |
| Lock `playLock` | 155→76 Hz sine thud + 900 Hz low-pass noise click |
| Game over `playGameOver` | Descending E5–C5–A4–F4–C4 figure + 140→42 Hz sub drop + low-pass noise sweep |
| Abort / exit `playExit` | Soft C5 → G4 two-note descent |
| UI `playClick` / `playSelect` | 880 Hz short sine; E5 → A5 triangle pair |
| Mute / unmute | Master gain switches to 0 / 1 while scheduling continues; icon, `aria-pressed`, label and tooltip update together |

## History Statistics and Sharing

### Local history data

Every finished run (top-out or blocked spawn) calls `saveRunToStorage()`, which reads, merges and writes back to `localStorage`. **Runs aborted with `Esc` are never written.**

- **Cumulative stats**: `totals` cover every completed run and are not limited by the recent-record cap: `games`, `score`, `lines`, `clearEvents`, `singles`, `doubles`, `triples`, `tetrises`, `bestCombo`, `bestScore`, `playMs`, plus `byDifficulty.{easy,medium,hard}` with `games / bestScore / lines`.
- **New record**: `newBest = score > previous best for that difficulty && score > 0`; ties are not records, and a 0-point finished run counts as a game but never sets a best. The flag is stored on each record for the History list.
- **Recent records**: `records` are newest first and capped at 30. Each holds `id / score / difficulty / lines / clearEvents / singles / doubles / triples / tetrises / maxCombo / durationMs / date / newBest`. Equal timestamps keep stable order.
- **Robustness**: `normalizeHistory()` drops non-objects, invalid difficulties and records without a valid date, clamps negative or string numbers to 0, derives totals from records when totals are missing, clears leftover `bestScore / lines` for a difficulty whose `games === 0`, and degrades to empty history when JSON is corrupt or `localStorage` is unavailable. Gameplay never breaks.

```json
{
  "version": 1,
  "totals": {
    "games": 4, "score": 610, "lines": 24, "clearEvents": 15,
    "singles": 9, "doubles": 4, "triples": 1, "tetrises": 1,
    "bestCombo": 4, "bestScore": 260, "playMs": 129000,
    "byDifficulty": {
      "easy": { "games": 2, "bestScore": 100, "lines": 7 },
      "medium": { "games": 2, "bestScore": 260, "lines": 17 },
      "hard": { "games": 0, "bestScore": 0, "lines": 0 }
    }
  },
  "records": [
    {
      "id": "r1798…", "score": 150, "difficulty": "medium", "lines": 5,
      "clearEvents": 4, "singles": 3, "doubles": 1, "triples": 0, "tetrises": 0,
      "maxCombo": 2, "durationMs": 20000, "date": 1798…, "newBest": false
    }
  ]
}
```

### UI

- **Main menu**: each difficulty card shows its best score live (`—` when none); the footer summary shows all-time best / games played / total lines; the "历史与分享" button or `L` opens the History dialog.
- **History dialog**: eight cumulative stat tiles (games, all-time best, total score, total lines, clear events, best combo, total time, average score), four pastel clear-count chips, and a newest-first run list (rank, score, difficulty pill, New Record tag, date, single / double / triple / quad counts, best combo, duration). An empty state invites the first run. Data survives reloads.
- **Results dialog**: large final score, New Record tag, difficulty, lines, clear events, best combo, time, four clear chips, best-for-difficulty note and a short verdict; buttons for Play Again, Share Result, History and Home.

### Share dialog and poster

- **Entry points**: "分享战绩" on the results dialog opens run sharing (`mode = 'run'`); "分享历史记录" on the History dialog opens history sharing (`mode = 'history'`).
- **Poster**: `<canvas id="sharePreview" width="1080" height="1440">` draws a 3:4 portrait poster live, coloured by the active theme. Switching theme with `N` redraws it and regenerates the PNG Blob:
  - Header: four-tile logo, `叠彩 PASTEL STACK`, "本局战报 / 历史总览" mode pill, generated date and time;
  - Hero: oversized Barlow Condensed score / all-time best (font size adapts from 178 to 332 px by digit count) with an apricot offset shadow and a 2 × 4 decorative tile column;
  - Subline: difficulty and achievement time (run) or games and total score (history), plus a New Record / games-played badge;
  - Four stat cards: lines, best combo, clear events, time (history: games, total lines, best combo, total time);
  - Four pastel "消行记录 / 消行分布" chips showing single / double / triple / quad counts and the `+10 / +30 / +50 / +70` rules;
  - Lower info panel: a run verdict, difficulty, best for that difficulty, New Record / game-number note and an O-tetromino (history: the latest three runs with difficulty, score, lines, combo and date; an empty-history prompt when there are none);
  - Footer: `github.com/flyfox-game/tetris.git` and "叠彩 PASTEL STACK · 浏览器离线即玩".
- **Export and copy**:
  - "保存海报 PNG" waits for `canvas.toBlob(..., 'image/png')`, downloads `pastel-stack-<score>-<YYYYMMDD>.png` (history mode: `pastel-stack-history-<YYYYMMDD>.png`) and toasts the filename. The Blob URL is revoked after 1.5 s.
  - "复制文案" prefers `navigator.clipboard.writeText()`; if denied or unavailable it falls back to a temporary `textarea` + `document.execCommand('copy')` (always removed in `finally`); if that also fails it selects the text in the dialog and asks for manual Ctrl+C. Success toasts "分享文案已复制".
  - "系统分享" is shown only when `typeof navigator.share === 'function'`. It attaches `pastel-stack.png` (`image/png`) when file sharing is supported, stays silent if the user cancels, retries text-only sharing if file sharing fails, and finally falls back to copying the text. `shareBusy` prevents re-entry.
- **Layering and keyboard isolation**: while Share is open, the background top bar and main stage are `inert`; a History dialog underneath becomes `inert` and hidden. `Esc` closes only Share and returns to Results or History; `N` / `M` still toggle theme / mute inside Share; starting a run, going home or exiting closes all dialogs.
- **Privacy**: posters and statistics are generated entirely on this device; nothing is uploaded. The link in share text is always the project repository.

## File Structure and Architecture

```text
square/
├── index.html                     # Game page; double-click to play (semantic skeleton + dialogs)
├── styles.css                     # Build output: complete stylesheet with embedded fonts (~1.66 MB)
├── game.js                        # Build output: concatenated classic script (~125 KB)
├── README.md                      # Chinese README
├── README.en.md                   # English README (this file)
├── ARCHITECTURE.zh-CN.md          # Architecture Design Document (Chinese)
├── ARCHITECTURE.md                # Architecture Design Document (English)
├── square-game-page.png           # Main menu screenshot (1440 × 900)
├── assets/
│   ├── fonts/                     # Full Smiley Sans woff2, four Barlow Condensed weights, license notice
│   └── screenshots/               # day / night / day-1080p / mobile-menu / mobile-game / share-modal / share-poster
├── src/                           # Development sources (numeric order = concatenation order)
│   ├── 00-config.js               # Constants, shapes, difficulties, pastels, pure rules, history model, storage
│   ├── 10-audio.js                # Web Audio engine: music, echo, all SFX and sfxLog
│   ├── 20-game.js                 # Game state machine: drop, rotate, lock, clear, top-out, particles, popups
│   ├── 30-share.js                # Share text and 1080×1440 poster Canvas renderer
│   ├── 40-ui.js                   # DOM/HUD/Canvas board rendering, keyboard and touch input, theme, dialogs
│   ├── 50-main.js                 # Bootstrap, requestAnimationFrame loop, window.__STACK__
│   └── styles.css                 # Stylesheet source (with font placeholders)
├── tools/
│   ├── build.mjs                  # Zero-dependency build: src → game.js / styles.css
│   └── screenshot.mjs             # Zero-dependency screenshot tool for README images
└── tests/
    └── game.test.mjs              # Zero-dependency E2E acceptance (Node built-ins + Edge/Chrome CDP)
```

**Data flow**: `50-main.js` creates `AudioEngine → Game → UI` and calls `ui.init()`, then a `requestAnimationFrame` loop calls `ui.tick(dt)` each frame with `dt ≤ 0.1 s`: advance theme interpolation → `game.update(dt)` for rules and effects → redraw board and preview canvases → sync HUD.

**State machine**: `menu → playing ⇄ paused`, `playing → gameover` (top-out or blocked spawn), `playing | paused → menu` (`Esc` / terminate & exit, not recorded), `gameover → playing` (Enter / Play Again) or `menu` (Esc / Home). Dialog state `overlay.{history, share}` is independent of game state: History can open over the menu, pause or results; Share can stack over Results or History.

**Source concatenation**: `node tools/build.mjs` uses only Node built-ins. It wraps sources `00-…` through `50-…` in a single IIFE to produce `game.js`, and replaces five font placeholders in `src/styles.css` with `data:font/woff2;base64,…` to produce `styles.css`. The script is never needed at runtime.

**Debug interface**: `window.__STACK__` exposes `game / audio / ui / share / logic` plus `getState()`, `startGame(diff)`, `exitGame()`, `pause()`, `resume()`, `openHistory() / closeHistory()`, `openShare(mode) / closeShare()`, `setTheme(theme) / toggleTheme() / toggleMute()`, `setGravity(on)`, `setRng(fn)`, `setBoard(rows, extra)`, `setCurrent(piece)`, `setNext(piece)`, `setScore(v)`, `setElapsed(ms)`, `setStats(partial)`, `lockNow()`, `finishClear()`, `forceGameOver()`, `clearFx()`, `advance(ms)`, `render()` and `clearStorage()`. `logic` exposes all pure rules and history helpers (including `TILE_RATIO = 1` / `TILE_GAP = 0`); `share` exposes `buildShareText` and `renderSharePoster`.

For the layered view, data structures, formulas, audio and timing details, see [ARCHITECTURE.md](./ARCHITECTURE.md).

## Automated Tests

The game itself needs no Node.js. Only running tests, rebuilding or generating screenshots needs **Node.js 22+** (built-in `node:test`, `fetch`, `WebSocket`) and a locally installed Edge or Chrome (`BROWSER_PATH` overrides the browser path). No Playwright or npm packages are required.

```bash
node --test tests/game.test.mjs
```

Tests launch a headless browser over the DevTools protocol and open `file://…/index.html` directly. There are 12 test groups (parent test + 12 subtests = 13 tests, all passing in about 30 s):

1. **Offline load and menu**: only same-folder `styles.css` / `game.js` are referenced, zero external resource requests, Smiley Sans and all Barlow Condensed weights load, difficulty cards read 简单 / 中等 / 复杂 with Medium selected by default, and the top-bar / footer GitHub links have the correct URL, `target`, `rel`, icon and clickable size; walks `body *` (hidden screens and dialogs included) asserting computed corner radii are only `0px` or `5px`, and samples the menu panel, difficulty cards, buttons, theme switch, GitHub link, HUD card, Next card, keycaps, touch button, board frame / Canvas, preview Canvas, danger tag, difficulty badge, result / share dialogs and share text box all equal `5px` (the difficulty summary keeps `0px` on its left edge to meet the accent bar).
2. **Day / night**: button and `N` key switching, smooth `themeMix` interpolation, `data-theme` / CSS variables / `meta theme-color` / body background changes, music mood sync, preference persisted and restored after reload.
3. **Difficulties and random generation**: pure functions check intervals, soft drop, speed-up, a 2-row initial stack on every difficulty (16 cells each, 2 holes per row, only in rows 18–19), weight sums, 6000-sample shape and colour distribution with a fixed seed, the four shapes and rotation counts, pastel luminance, rotation / wall kick / ghost landing. Card descriptions and the "堆叠" pips (2 lit on Easy and Complex), clicks, arrow keys and number keys are checked, and starting Easy / Medium / Complex with `Enter` verifies real starting cell counts (16 / 16 / 16) and HUD pace.
4. **Controls and next preview**: real key events drive `←` `→` movement and boundaries, `Space` / `Enter` clockwise rotation and SFX logs, and holding `↓` for 260 ms drops at least 3 extra cells and stops on release. The "下一个" panel sits right of the board, its Canvas actually draws a purple L piece and the caption names shape and colour. Tests verify the Next preview card outer width, the dashed preview area outer width, the board frame width and the board Canvas width are all equal (394 px at 1440 × 900), the wide canvas cell pitch (height / 4) equals the board cell in both CSS and internal pixels, and the purple pixel bounding box of the L measures about 3 board cells wide by 2 cells high. After locking, the old `next` spawns unchanged and a new preview is generated.
5. **Line scoring and sounds**: constructed single / double / triple / quad positions verify exact +10 / +30 / +50 / +70, tier counters and best combo, the 260 ms clear animation (rows remain, current is null), and board results after `advance()` (single clears all, double clears all, triple leaves one cell at the bottom, quad clears all). Four `lineClear` logs have 2 / 3 / 5 / 7 notes, distinct points, labels and pitch sequences; **line-clear fireworks**: single / double / triple / quad clears spawn ≥ 2 / 4 / 6 / 12 bursts (3 per row for a quad), all located on the cleared rows and covering every cleared row, each with ≥ 12 radial sparks and `delay + duration ≤ 0.9 s`, and 600 ms after the clear settles `fireworks.length === 0` (quick fade-out); repeated clears accumulate and sync the HUD.
6. **Top danger zone failure**: locking in the danger zone triggers `overReason = 'top'`; result copy, difficulty, score, stats, time, New Record tag, history write and persistence are verified. Duplicate triggers do not double-record; `Enter` restarts the same difficulty; a blocked spawn in rows 2–3 triggers `overReason = 'spawn'`; a 0-point run is recorded without a New Record tag; `Esc` on results returns home without another record.
7. **Esc / pause / layering**: `Esc` mid-run returns to the menu immediately, records nothing, shows the toast and logs the exit cue. `P` freezes time and pieces and ducks music. Opening History while paused hides the Pause dialog, `Esc` closes History only and stays paused; `P` / `Enter` / buttons resume; `Esc` while paused also aborts; Restart in the Pause dialog works.
8. **Audio**: nothing starts before the first interaction. After clicking Start, AudioContext reaches `running`, `musicSteps` keeps growing and average RMS exceeds the threshold. Pausing drops the music bus gain to about 0.19 while the scheduler continues and average output clearly falls yet stays above 0. Results and the menu keep playing, Night syncs `mood`, the four `playLineClear` logs differ, and `M` / the sound button toggle mute (master gain near 0 / above 0.9 after unmute, button state, label, preference and persistence after reload). The scheduler keeps running while muted.
9. **History statistics**: empty History dialog, focus and `inert`; after 4 controlled runs: cumulative totals, per-difficulty bests, newest-first order, New Record flags, menu overview and card bests, eight stat tiles / four clear chips / record text in the dialog; opening History from Results and unwinding layer by layer; persistence after reload; `L` toggling; the pure model keeps only 30 records out of 35 runs while totals stay complete; null / non-object / dirty totals / negative scores / invalid difficulty / missing date / records-only fallbacks.
10. **Run and history sharing**: dialog structure, focus, `inert`, 1080 × 1440 preview and decoded PNG size, Blob type and size, share text, switching between run and history. Pressing `N` with Share open redraws the poster and regenerates the Blob without changing the text. Saving PNG checks the download filename, Blob content and toast. Copy covers the Clipboard API path and both fallbacks (`execCommand` success with no leftover node; full failure selects the text and prompts). Backdrop and `Esc` close layer by layer. History sharing verifies the recent-two-run summary plus empty-history / huge-score / day-night fallback posters. Simulated `navigator.share` / `canShare` verify a PNG file attachment, text, toast and release of the re-entry lock.
11. **Sizing and responsive layout**: no horizontal overflow on the desktop menu; `TILE_RATIO === 1` and `TILE_GAP === 0`; pixel sampling of a 2 × 4 area of adjacent same-colour blocks (17 points at boundaries, corners and vertical/horizontal joins) confirms full block colour with no board background showing through. At 1920 × 1080 the board Canvas is 470 × 940 (1.3× the old 360 × 720), the left column 302 px (1.3× 232), the board frame / Next card / preview area / board Canvas are all 470 px, and the 462 × 188 preview canvas has 47 px cells matching the board. At 1440 × 900 the board is larger than the old 352 × 704, fully visible, the left column is 302 px, the board frame / Next card / preview area / board Canvas are all 394 px, and preview cells match the board's 39.4 px. At 390 × 844 the menu and game do not overflow horizontally, the four touch buttons are visible and actually move left / rotate / move right / hold-to-drop / release, the top score bar / board frame / Next card / preview area / board Canvas are all 245 px and align with the board on both sides, the score bar's text and badge stay inside the card, preview cells (CSS and internal pixels) equal the board's 24.5 px, the game area needs no vertical scrolling, the board and touch buttons fit on the first screen, the compact score bar hides stats and key cards, and the results dialog and single-column Share dialog fit the screen. Further viewports 1366 × 768, 1024 × 768, 980 × 800, 820 × 1180 and 360 × 640 each verify board frame = Next card = preview area = board Canvas, and at ≤ 980 px that the top score bar equals the board width, aligns with the board on both sides and keeps its text inside the card, with no horizontal overflow anywhere; the desktop 操作 keys card outer width and edges equal the Next card (470 px at 1920 × 1080, 394 px at 1440 × 900, 328 px at 1366 × 768, 240 px at 1024 × 768); the mobile touch-controls width = board = Next card with first / last button outer edges aligned to the board (245 px at 390 × 844, 160 px at 360 × 640, 219.2 px at 980 × 800, 360 px at 820 × 1180); the mobile game screen is re-scanned so every element's radii stay `0px` or `5px`.
12. **No runtime exceptions**: `Runtime.exceptionThrown` stays empty throughout.

```bash
node tools/build.mjs        # Concatenate src → game.js / styles.css
node tools/screenshot.mjs   # Regenerate all screenshots (1440×900, 1920×1080, 390×844)
```

## Local Data and How to Clear It

The game stores only non-sensitive data in browser `localStorage` (gracefully falling back to memory when `file://` or private mode blocks it):

| Key | Content |
| --- | --- |
| `pastel-stack-prefs-v1` | Preferences: `{"difficulty":"medium","theme":"day","muted":false}` |
| `pastel-stack-history-v1` | History stats and the latest 30 runs; schema above in [Local history data](#local-history-data) |

To clear: run `localStorage.clear()` in the browser DevTools console and refresh, or clear site data for the page in browser settings; `window.__STACK__.clearStorage()` followed by a refresh also works.

## Fonts and Licenses

- Chinese display typeface: [Smiley Sans / 得意黑](https://github.com/atelier-anchor/smiley-sans) (Atelier Anchor), SIL Open Font License 1.1. `assets/fonts/SmileySans-Oblique.ttf.woff2` is the full font, embedded as base64 into `styles.css` at build time, so any Chinese text in the UI and posters renders without fallback.
- Numerals and Latin typeface: [Barlow Condensed](https://github.com/jpt/barlow) (Jeremy Tribby), SIL Open Font License 1.1; weights 500 / 600 / 700 / 800 are embedded in `styles.css`.
- Font license notice: `assets/fonts/LICENSE.txt`. All other code, artwork, music, sound effects and posters are generated live by this project's own sources, with no third-party runtime dependencies and no commit or push performed during delivery.
