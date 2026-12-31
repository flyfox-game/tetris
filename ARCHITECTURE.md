# 叠彩 · PASTEL STACK — Architecture Design Document

> Document version: 1.0  
> Code covered: `index.html` (375 lines), `styles.css` (2,752 lines, build output), `game.js` (3,775 lines, build output); development sources live in `src/` (6 script modules totalling 3,754 lines plus 2,751 lines of stylesheet source — about 6,505 lines); `tests/game.test.mjs` (1,823 lines), `tools/build.mjs` (54 lines), `tools/screenshot.mjs` (206 lines)  
> Language: English | [简体中文](./ARCHITECTURE.zh-CN.md)

---

## 1. Overview

### 1.1 Project Goals

Build a **pastel falling-block puzzle game** in pure HTML, CSS and vanilla JavaScript that runs offline by double-clicking `index.html`, while meeting these experience and engineering goals:

- **A complete playable loop**: menu and three difficulties → start → move, rotate and soft drop → lock pieces, clear 1 / 2 / 3 / 4 rows for +10 / +30 / +50 / +70 with four distinct chimes → top danger-zone failure and results → play again / share / history / home.
- **Two complete worlds — day and night**: page, menu, HUD, board Canvas, dialogs and share posters switch together; music changes between 104 BPM and 84 BPM arrangements; the preference is persisted.
- **Fully procedural, always-on audio**: no audio files. Background music runs through the menu, gameplay, pause (ducked) and results, unlocks on the first interaction, and offers four independent clear chimes, a mute toggle and observable real output level.
- **Local statistics and sharing loop**: cumulative stats (not limited by the record cap) plus the latest 30 runs; run and history posters at 1080 × 1440, PNG export, copied share text with two fallbacks, and native sharing with file sharing and fallbacks.
- **Final sizing**: the play area (board, left info column and layout maximum width) is 30% larger than the original release; blocks are restored to their original full-cell size with **no gaps** (`TILE_RATIO = 1`, `TILE_GAP = 0`). The **board frame outer width = the "下一个" (Next) preview card outer width = the dashed preview area outer width = the board Canvas width** (`10 × --cell`), all three exactly equal and aligned; preview blocks stay 1:1 with board blocks. The desktop 操作 keys card is as wide as the Next card, the mobile score bar and touch-controls row match the board width, **every rounded border on the page is 5px**, and every line clear bursts into quickly vanishing fireworks. The 10 × 20 grid and all rules stay unchanged.
- **Zero dependencies, offline, verifiable**: follows the sibling `shooting` project — classic scripts, numbered `src/` modules concatenated into one file, embedded fonts, Node built-in tests driving a local browser. The page requests only same-folder `styles.css` and `game.js`; `window.__STACK__` exposes the debug interface; all 12 test groups pass.

### 1.2 Key Constraints and Design Trade-offs

| Constraint | Architectural decision |
| --- | --- |
| Must run by double-clicking the HTML, no build tool at runtime | Runtime artifacts are static: `index.html` references only same-folder `styles.css` and `game.js`; `game.js` is a classic script inside one IIFE with no ES Modules. `tools/build.mjs` only merges sources during development; playing never requires Node.js |
| Zero third-party dependencies, works offline | No game engine, audio files or bitmap art. Board and preview are native Canvas 2D; UI and decoration are CSS; music and SFX are synthesized with the Web Audio API. The only external assets are two open-source typefaces (full Smiley Sans + four Barlow Condensed weights), embedded as base64 in `styles.css` so `file://` font CORS never applies |
| Engineering style modelled on `shooting` | Numbered sources `00-config → 10-audio → 20-game → 30-share → 40-ui → 50-main`, font placeholders in `src/styles.css`, zero-dependency build, Node built-ins + DevTools protocol tests, screenshot folder and bilingual documents |
| Four common tetrominoes instead of seven | Fixed set `I / O / T / L` with 2 / 1 / 4 / 4 rotation states, always 4 cells each. O does not rotate; other pieces try nine wall-kick offsets in order when rotating |
| Difficulty changes pace and shape mix; initial stack height is fixed at 2 rows | Each difficulty sets starting / minimum / soft-drop intervals, speed-up per 10 lines and shape weights. `startGarbageRows` is 2 and `garbageHoles` is 2 for all three difficulties, so every game starts with 8 cells + 2 holes in each of the bottom two rows (16 cells total). Complex weights T/L higher, Easy weights I/O higher |
| Colours random but strictly pastel | Eight curated pastels (relative luminance 0.504–0.755) plus one garbage grey-lilac (0.654). Each piece picks randomly from the eight and avoids repeating the previous colour; tests assert WCAG relative luminance > 0.5 for every colour |
| Top danger-zone failure | Rows 0–1 are the danger zone; pieces spawn in rows 2–3. A run ends when any locked cell lands in rows 0–1 or the spawn cells of the next piece overlap settled blocks. This matches “reach the top = fail” while keeping spawn playable |
| Multi-row clears need different sounds | `LINE_CLEAR_RECIPES` gives 1–4 rows 2 / 3 / 5 / 7 notes with independent timing, bass and noise layers. Every call is written to `sfxLog`; tests check both real clears and direct calls |
| `Esc` exits at any time without fighting dialog layers | During play / pause `Esc` exits to the menu immediately and writes no history; on results it returns home; with dialogs open it closes the topmost layer first. Background becomes `inert`; the keydown handler returns early when a modal is open |
| Play area +30%, blocks full size with no gaps; board, Next preview card and preview area all equally wide | Cell cap 36 → 47 px, left info column 232 → 302 px, gap 32 → 42 px, layout max width 1120 → 1480 px. After an interim 34.2%-tile experiment, blocks use `TILE_RATIO = 1` full-cell drawing; inner outlines and bevels distinguish cells without exposing background between blocks. The board rim became an inset `.board-frame::after` overlay (`padding: 0; border: 0`) that adds no layout width, so board frame outer width = board Canvas width = `10 × --cell`. The Next card likewise uses `padding: 19px 0 0; border: 0; overflow: hidden` and draws its 2 px ink outline as a non-layout `box-shadow: 0 0 0 2px var(--ink), 6px 6px 0 var(--pop-1)` ring (mobile `3px 3px 0 var(--pop-1)`), so the card outer width = `10 × --cell`; `.next-wrap` is `100%` wide and fills the card content box (dashed top divider, bottom clipped by the card radius), so its outer width is also `10 × --cell` — equal to the board frame and board Canvas. The preview Canvas shares `--cell` with the board, is `100%` wide and `4 × --cell` tall, drawing pieces at the board's per-cell pixels in a centred 4 × 4-cell zone, so preview blocks are 1:1 the same size as board blocks. On desktop the right column is `--board-outer: calc(var(--cell) * 10)`; on phones the game stacks three rows (score bar / Next card / board) with `.col-left, .col-right { width: calc(var(--cell) * 10) }`, aligning the score bar, card, preview area and board left and right; the score bar's type and gaps scale with `--cell` via `clamp()`. The desktop 操作 keys card is as wide as the Next card and aligned with it; the mobile touch-controls row spans the board width with `--cell`-scaled buttons. Every `border-radius` on the page is unified to 5px. Line clears launch fireworks along the cleared rows that fade out quickly. On short viewports the board takes the largest size that fits; mobile adapts to the screen |
| Testable and reproducible | All logic, audio logs and UI state are observable via `window.__STACK__`. Tests use seeded RNG for distributions, deterministic `setBoard / setCurrent / lockNow / finishClear / forceGameOver / advance` scenarios, and real key events for main flows |

### 1.3 Requirements Traceability Matrix

| Requirement | Main implementation | Automated verification (`tests/game.test.mjs`) |
| --- | --- | --- |
| 1. Day / night modes | `src/00-config.js` (`CANVAS_THEMES`, `mixCanvasTheme`), `src/styles.css` theme variables, `src/40-ui.js` (`setTheme`, `_tickThemeMix`), `src/10-audio.js` (`setMood`) | Group 2: button and `N` key, `themeMix`, `data-theme`, CSS variables, `meta theme-color`, body background, music `mood`, persistence |
| 2. No extra dependencies, runs directly | `index.html` (same-folder assets only), `tools/build.mjs` (font embedding), `styles.css` | Group 1: zero external resource entries, script / stylesheet lists, font faces load |
| 3. Easy / Medium / Complex | `DIFFICULTIES`, `getFallInterval`, `pickType`, `createGarbageBoard`, menu cards and summary | Group 3: monotonic parameters, 2-row initial stack on every difficulty (16 cells, 2 holes per row, rows 18–19 only), weights and 6000-draw distributions, real starting cells and HUD pace |
| Added: initial stack height is 2 rows | `DIFFICULTIES[*].startGarbageRows = 2`, `garbageHoles = 2`, `createGarbageBoard`, card descriptions and "堆叠" pips | Group 3: every pure-function board has 2 rows / 16 cells in rows 18–19; Easy and Complex card text mentions the two-row holed stack and their stack pips light 2 of 3; starting Easy / Medium / Complex in turn gives 16 real cells with rows 0–17 empty |
| 4. `Esc` terminates / exits at any time | `UI._onKeyDown` (playing / paused / gameover / modal branches), `UI.exitToMenu`, `Game.toMenu` | Group 7: during play, during pause, inside History, Pause-dialog Restart; Group 10: layer-by-layer Share closing |
| 5. Failure at the top danger zone | `DANGER_ROWS = 2`, `SPAWN_Y = 2`, `Game._lockCurrent`, `Game._spawnNext`, `Game.isDanger`, Canvas zone rendering | Group 6: lock top-out `overReason = 'top'`, blocked spawn `overReason = 'spawn'`, results and history write |
| 6. Scoring 10 / 30 / 50 / 70 | `LINE_POINTS`, `scoreForLines`, `Game._applyClear`, HUD paytable, poster / history tiers | Group 5: four constructed full-row cases verifying exact points, counters, animation and collapsed boards |
| 7. Four different clear chimes | `LINE_CLEAR_RECIPES`, `AudioEngine.playLineClear`, call from `Game._applyClear` | Group 5: note counts 2 / 3 / 5 / 7, points, labels and note sequences pairwise distinct; Group 8: direct calls |
| 8. Background music throughout | `AudioEngine` (`unlock`, `_scheduler`, `_scheduleStep`, `setScene`, `setMood`, `setMuted`) | Group 8: real output level, growing scheduled steps, pause ducking while still audible, results / menu continuity, scheduler alive while muted |
| 10. GitHub link to `https://github.com/flyfox-game/tetris.git` | Top-bar `.github-link`, menu-footer link, `GITHUB_URL / SITE_URL`, share text and poster footer | Group 1: `href / target / rel / aria / title / icon / size` of both links; Group 10: share text contains the URL |
| 11. Statistics and sharing of history | `recordRun / normalizeHistory / saveRunToStorage`, History dialog, `buildShareText`, `renderSharePoster`, `UI.openShare / copyShareText / savePoster / nativeShare` | Group 9: totals, ordering, new records, dialog, persistence, 30-record cap, malformed data; Group 10: run / history sharing, PNG export, copy fallbacks, native share, Esc layering |
| 12. Bilingual design and README docs | `README.md`, `README.en.md`, `ARCHITECTURE.zh-CN.md`, `ARCHITECTURE.md`, `assets/screenshots/` | `tools/screenshot.mjs` generates the images; documents map every requirement to code and tests |
| 13. No automatic commit / push unless the user asks | No Git operations during development; after the user's explicit request, the repository was initialised, the current code committed and pushed to `https://github.com/flyfox-game/tetris.git` | `git init / add / commit / push` performed as instructed, remote branch verified |
| 14. Four shapes + difficulty-based random generation + random pastel colours | `SHAPES`, `TYPE_ORDER`, `DIFFICULTIES[*].weights`, `pickType`, `pickPastelColor`, `createPiece` | Group 3: shapes / rotations / cell counts, weight sums, seeded distributions, coverage of all eight colours, luminance, `avoidColor` handling |
| 15. Next piece preview on the right | `Game.next`, `UI._renderNext`, `.next-card`, `.next-wrap`, `#nextName`, `100% × 4 × --cell` `#nextCanvas` | Group 4: panel right of the board, non-blank Canvas showing the next piece colour, shape + colour caption; Next preview card outer width = preview area outer width = board frame outer width = board Canvas width; preview cell equals board cell in both CSS size and internal pixels, and the purple pixel bounding box of the L piece measures about 3 board cells wide × 2 high; old `next` spawns unchanged with a new preview generated |
| 16. Left / right move; Space / Enter rotate | `Game.move`, `Game.rotate`, `rotatePiece`, `ROTATION_KICKS`, `UI._onKeyDown` | Group 3: pure rotation / wall kicks; Group 4: real `ArrowLeft / ArrowRight / Space / Enter` key events and SFX logs |
| 17. Down arrow accelerates falling | `getFallInterval(..., softDrop)`, `Game.setSoftDrop`, key handlers, touch `down` button | Group 3: soft-drop interval; Group 4: real `↓` held 260 ms drops at least 3 cells and stops on release; Group 11: touch hold / release |
| Added: play area +30%, original block size with no gaps | `.game-layout --cell` formula, `.game-layout` columns / gaps / max width, `TILE_RATIO = 1`, `TILE_GAP = 0`, `getTileBox`, `drawPastelTile` | Group 11: `TILE_RATIO / TILE_GAP`, 17-point pixel-level gap check, 1920 × 1080 board 470 × 940 with 302 px side columns, 1440 × 900 adaptive size, complete 390 × 844 mobile flow |
| Added: Next-preview blocks match the board size | `.game-layout --cell`, `#nextCanvas { width: 100%; height: calc(var(--cell) * 4) }`, `.next-wrap { width: 100% }`, `_renderNext()` using `boardCanvas.width / COLS` as its cell pitch and drawing in a centred 4 × 4-cell zone | Groups 4 and 11: at 1440 × 900, 1920 × 1080 and 390 × 844 the preview Canvas is a wide canvas (100% wide, `4 × --cell` tall) whose CSS cell size and internal pixel pitch equal the board cell (39.4 / 47 / 24.5 px); the drawn L bounding box measures about 3 × 2 board cells; on mobile the preview card sits at the top and fits on the first screen with the board and touch buttons |
| Added: Board width equals the top "下一个" preview area | `.board-frame { padding: 0; border: 0; border-radius: 16px }` with `.board-frame::after { inset: 0; border: 2px solid var(--frame-edge); border-radius: inherit }` overlay rim, `.game-layout --board-outer: calc(var(--cell) * 10)` right column, `.next-wrap { width: 100% }` | Groups 4 and 11: at 1440 × 900 board frame = preview area = board Canvas = 394 px; at 1920 × 1080 470 px; on a 390 × 844 phone 245 px aligned on both sides; at 1366 × 768 (328 px), 1024 × 768 (240 px), 980 × 800 (219.2 px), 820 × 1180 (360 px) and 360 × 640 (160 px) the loop verifies frame = preview area = Canvas and no horizontal overflow |
| Added: "下一个" preview card width equals the board (card = preview area = board) | `.game-layout --board-outer: calc(var(--cell) * 10)`, `.col-right .next-card { box-shadow: 0 0 0 2px var(--ink), 6px 6px 0 var(--pop-1) }`, `.next-card { padding: 19px 0 0; border: 0; border-radius: 26px; overflow: hidden }`, `.next-wrap { width: 100%; margin: 12px 0 0; padding: 6px 4px 8px; border: 0; border-top: 1.5px dashed var(--line-strong); border-radius: 0 }`, narrow desktop `.col-right .next-card { padding: 16px 0 0 }`, mobile `.col-right { width: calc(var(--cell) * 10) }` with `.col-right .next-card { padding: 7px 0 0; box-shadow: 0 0 0 2px var(--ink), 3px 3px 0 var(--pop-1) }`, `.next-wrap { margin: 5px 0 0; padding: 2px 2px 4px }` | Groups 4 and 11: at 1440 × 900 Next card = preview area = board frame = board Canvas = 394 px (preview canvas 386 × 157.6); at 1920 × 1080 all 470 px (canvas 462 × 188); at 1366 × 768 328 px (canvas 320 × 131.2); at 1024 × 768 240 px (canvas 232 × 96); on a 390 × 844 phone card = preview area = board = 245 px aligned left and right with the board (canvas 241 × 98); at 360 × 640 160 px; every viewport verifies card = preview area = board and no horizontal overflow |
| Added: Mobile top score bar width equals the board (score bar = board) | `.col-left, .col-right { width: calc(var(--cell) * 10); align-items: stretch }`; on mobile the `.score-card` `column-gap` / `padding`, `.hud-card__top` font size and gap, `.diff-badge` height / padding / font size, `.score-value` `min-width` / font size and `.score-mobile-stats` / `b` font sizes, gaps and margins are all `clamp()` expressions based on `--cell`; the ≤ 640 px `.score-card` padding and score `clamp(24px, calc(var(--cell) * 1.63), 40px)` scale with the cell pitch too | Group 11: at 390 × 844 the score bar outer width = Next card = board frame = 245 px, aligned left and right with the board, and every text / badge element inside stays within the card border; at 360 × 640 (160 px), 980 × 800 (219.2 px) and 820 × 1180 (360 px) the loop also verifies score bar = board width = Next card width, alignment with the board and no text overflow |
| Added: Next area and operation-button area widths aligned | `.col-right .keys-card { width: 100%; align-self: stretch }` (desktop 操作 keys card same width and alignment as the Next card); `.touch-controls { width: 100%; justify-content: space-between; gap: 0 }` + `.touch-btn` width `clamp(32px, --cell × 2.04, 52px)`, height `clamp(34px, --cell × 1.96, 48px)`, ≤ 640 px caps 50 px wide / 44 px tall | Group 11: at 1920 × 1080 / 1440 × 900 keys card outer width and edges = Next card (470 / 394 px); 1366 × 768 and 1024 × 768 loop verifies the same; on the 390 × 844 phone touch-controls width = board = 245 px with first / last button outer edges aligned to the board (buttons 50 × 44 px × 4); 360 × 640, 980 × 800 and 820 × 1180 loop verify the same |
| Added: Every rounded border on the page is 5px | All 63 `border-radius` declarations in `src/styles.css`: 60 written as `5px` (cards, menu panel, buttons, theme switch, badges, keycaps, `kbd`, board frame / Canvas, preview card / Canvas, touch buttons, dialogs, stat tiles, history rows, share text box, toast, decorative background blocks), `.diff-summary` as `0 5px 5px 0`, `.board-frame::after` as `inherit`, `.next-wrap` as `0` (bottom clipped to 5px by the card's `overflow: hidden`) | Group 1: walks `body *` (including hidden screens and dialogs), asserting computed corner radii are only `0px` or `5px` (empty violation list), and samples 17 selectors (`.menu-panel / .diff-card / .btn / .theme-switch / .github-link / .hud-card / .next-card / .key-list kbd / .touch-btn / .board-frame / #boardCanvas / #nextCanvas / .board-top-tag / .diff-badge / .overlay-card / .modal-panel / #shareText`) all equal `5px`, with `.diff-summary` top-left `0px`; Group 11 re-scans the mobile game screen |
| Added: Line-clear fireworks | `FIREWORK_COLORS`, `Game.fireworks`, `_emitFireworks`, `_updateFx` advance / expiry, `_renderBoard` firework drawing, `clearFx()` cleanup | Group 5: single / double / triple / quad clears spawn ≥ 2 / 4 / 6 / 12 fireworks located only on the cleared rows (every cleared row covered), each with ≥ 12 sparks and `delay + duration ≤ 0.9 s`; after `advance(420)` settles the clear, a further `advance(600)` asserts `fireworks.length === 0` (fast fade-out). `assets/screenshots/fireworks-quad.png` (a quad clear mid-burst) and temporary CDP captures confirm the launch trail, radial sparks and ring on day, night and mobile |

---

## 2. Overall Architecture

### 2.1 Layered View

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     Browser runtime (file:// or static server)               │
│                                                                              │
│  index.html (semantic skeleton: top bar / menu / game HUD / Canvas / pause / │
│              result / history dialog / share dialog / toast)                  │
│      │ DOM events (click / pointerdown / keydown / keyup / visibilitychange) │
│      ▼                                                                       │
│  styles.css (theme variables + layout + responsive rules + motion + 5 fonts) │
│      ▲ class / hidden / inert / dataset / textContent                        │
│      │                                                                       │
│  src/40-ui.js — UI controller                                                │
│      │ calls game / audio actions          ▲ hooks (onGameOver / onScore)     │
│      ▼                                     │                                 │
│  src/20-game.js — Game (state machine / drop / rotate / lock / clear / score  │
│                         top-out / particles & popups / history persistence)   │
│      │                     │                         │                       │
│      ▼                     ▼                         ▼                       │
│  src/00-config.js    src/10-audio.js          src/30-share.js               │
│  pure rules / consts AudioEngine (music,       share text / 1080×1440       │
│  history model /     echo, SFX, sfxLog)        poster Canvas rendering      │
│  storage helpers                                                             │
│      │                                                                       │
│      ▼                                                                       │
│  Canvas 2D (board + next preview)     DOM / CSS (menu, HUD, dialogs, preview)│
│                                                                              │
│  src/50-main.js — object wiring, requestAnimationFrame loop, window.__STACK__│
└──────────────────────────────────────────────────────────────────────────────┘
```

Unlike `shooting`'s software 3D renderer, the drawing layer here is deliberately thin: the board and the next preview are two separate Canvases; menu, HUD, dialogs, toasts and background decoration are DOM + CSS. `40-ui.js` therefore serves as both Canvas renderer and DOM controller rather than splitting a renderer module for such a small drawing surface.

### 2.2 Per-Frame Runtime Sequence

```text
requestAnimationFrame(now)
  │  dt = clamp((now - last) / 1000, 0, 0.1)
  ▼
UI.tick(dt)
  ├─ _tickThemeMix(dt)
  │    move themeMix toward 0 (day) or 1 (night) at dt / 0.42 per frame
  ├─ Game.update(dt)
  │    time += dt (animation clock; also advances while paused / gameover)
  │    state !== 'playing' → return
  │    elapsedMs += dt × 1000
  │    _updateFx(dt): particles (gravity / rotation / life), score popups and line-clear fireworks (fast fade)
  │    clearing present → clearing.t -= dt; at ≤ 0 call _finishClear() and return
  │    autoGravity with current & next:
  │      interval = getFallInterval(difficulty, stats.lines, softDrop) / 1000
  │      dropAcc += dt; while dropAcc ≥ interval (at most 18 steps):
  │        can fall → current.y++; else _lockCurrent() and stop
  └─ unless Share dialog is open: renderCanvases()
       ├─ _renderBoard(mixCanvasTheme(themeMix)): zone / grid / ghost / settled / active / clear flash / particles / fireworks / popups
       └─ _renderNext(mixCanvasTheme(themeMix)): dotted background + next piece (full-cell seamless tiles)
     syncHud(): score / difficulty / pace / best combo / lines / clear events / time / next caption / danger warning
```

- While `paused` or `gameover`, `Game.update` only advances `time`: no timing, no falling. `themeMix` still advances, so switching day / night on the pause or results screen blends smoothly.
- Rendering redraws every frame (at most 200 board cells). This keeps particles, popups, clear sweeps and theme interpolation naturally animated; DOM HUD updates use `textContent` / `classList`, which is negligible on modern desktop browsers.

### 2.3 Module Responsibilities and Dependencies

| Order | Source file | Lines | Exposed inside the shared IIFE | Responsibility and dependencies |
| --- | --- | --- | --- | --- |
| 00 | `src/00-config.js` | 716 | constants, `SHAPES`, `PASTEL_COLORS`, `DIFFICULTIES`, `LINE_POINTS`, `CANVAS_THEMES`, pure functions, history model, storage helpers | No DOM / Canvas / Web Audio dependency. Single source of truth for values and formulas; also defines `colorLuminance / mixHex / hexA / formatDuration / formatDate / loadPrefs / savePrefs / loadHistory / saveHistory / recordRun / saveRunToStorage` |
| 10 | `src/10-audio.js` | 614 | `MUSIC_SONGS`, `LINE_CLEAR_RECIPES`, `AudioEngine` | Browser Web Audio API only. Synthesis primitives, sequencer, echo network, arrangements, all SFX and `sfxLog` |
| 20 | `src/20-game.js` | 415 | `Game` | Depends on `00-config` rules and the `10-audio` interface. State machine, falling, player actions, lock / clear / top-out, history write, FX state |
| 30 | `src/30-share.js` | 393 | `SHARE_CARD`, `SHARE_PALETTES`, `buildShareText`, `renderSharePoster`, `posterTile`, helpers | Depends on difficulty, scoring, time and URL helpers from `00-config`. Run / history share text and 1080 × 1440 poster layout |
| 40 | `src/40-ui.js` | 1,379 | `TILE_RATIO`, `TILE_GAP`, `getTileBox`, `drawPastelTile`, `UI` | Depends on DOM, Canvas 2D, `Game` / `AudioEngine` interfaces and `30-share`. Input, focus, theme, Canvas rendering, dialogs, history and sharing interactions |
| 50 | `src/50-main.js` | 237 | bootstrap IIFE, `window.__STACK__` | Wires objects, starts the RAF loop and registers debug / test helpers |
| Styles | `src/styles.css` | 2,751 | — | Design tokens, dual themes, layout, components, dialogs, responsive rules, motion, font faces and placeholders |

### 2.4 Source Concatenation and Deliverables

```text
src/00-config.js ─┐
src/10-audio.js  ─┤
src/20-game.js   ─┼── tools/build.mjs (Node built-ins fs / path / url only) ──► game.js (~125 KB, classic script + IIFE)
src/30-share.js  ─┤
src/40-ui.js     ─┤   src/styles.css + assets/fonts/*.woff2 ──────────────────► styles.css (~1.66 MB, fonts as base64)
src/50-main.js   ─┘
```

- The build script lists files in `src/` matching `/^\d+-.*\.js$/` in sorted order, trims each, joins them with `/* ───── filename ───── */` separators and wraps everything in `(function () { 'use strict'; … })();` with an explanatory banner.
- Five font placeholders in `src/styles.css` (`__FONT_SMILEY__`, `__FONT_BARLOW_500__` … `__FONT_BARLOW_800__`) are replaced by `data:font/woff2;base64,…` from the matching woff2 files.
- There is no hashing, minifying or source map output. The built artifacts are the deliverable; tests open `file://…/index.html` and therefore verify the final artifacts, not fragments of source.

### 2.5 Coordinates, Units and Time

- **Board coordinates**: `x ∈ [0, 9]` left to right, `y ∈ [0, 19]` top to bottom; `(0, 0)` is the top-left cell. `DANGER_ROWS = 2`, `SPAWN_Y = 2`. A piece is `{ type, rot, x, y, color }`, where `x / y` is the top-left of its normalised rotation matrix on the board.
- **Time**: `Game.time` is a free-running animation clock; `Game.elapsedMs` accumulates only while `state === 'playing'` (including the 260 ms clear animation). `dt` is clamped in the main loop and again inside `Game.update` (`clamp(dt, 0, 0.1)`, the effective limit). History `durationMs` is rounded milliseconds.
- **Pixels**: Canvases work in device pixels: `canvas.width = round(clientWidth × min(devicePixelRatio, 2))`; drawing derives cell width / height from `w / COLS` and `h / ROWS`, so resizing stays crisp without `ctx.scale`.
- **Units**: fall / soft-drop intervals and clear animation timing are milliseconds; durations display as `mm:ss` (minutes widen naturally above 99); luminance uses the WCAG 2 formula; scores, lines and counts are non-negative integers.

---

## 3. Configuration and Pure Rules (`src/00-config.js`)

### 3.1 Core Constants

| Group | Constant | Value | Meaning |
| --- | --- | --- | --- |
| Board | `COLS` / `ROWS` | 10 / 20 | Columns / rows |
| Danger zone | `DANGER_ROWS` / `SPAWN_Y` | 2 / 2 | Top two rows are the danger zone; pieces spawn in rows 2–3 |
| Animation | `CLEAR_MS` | 260 | Clear flash / collapse duration (ms) |
| Records | `MAX_RECORDS` | 30 | Recent runs kept locally; cumulative `totals` are not capped |
| FX | `MAX_FX_PARTICLES` | 320 | Particle pool limit; oldest dropped on overflow |
| Shapes | `TYPE_ORDER` | `['I', 'O', 'T', 'L']` | Shape iteration / weight order |
| Difficulties | `DIFFICULTY_ORDER` | `['easy', 'medium', 'hard']` | Menu and statistics order |
| Scoring | `LINE_POINTS` | `[0, 10, 30, 50, 70]` | Points for 1–4 rows cleared at once |
| Labels | `CLEAR_LABELS` / `CLEAR_COLORS` | `['', '单行', '双行', '三行', '四行']` / transparent + green / blue / purple / orange | Popups, results, posters and history chips |
| Fireworks | `FIREWORK_COLORS` | `['#FF6FA5', '#FFB03A', '#FFD93D', '#4FD6A3', '#49BDF5', '#A98BFF', '#FF8A65']` | Main colours of line-clear fireworks (high saturation, vivid on both day and night boards); the accent comes from the cleared tiles' pastel colours |
| Links | `GITHUB_URL` / `SITE_URL` | `https://github.com/flyfox-game/tetris.git` | Page links, share text, poster footer |
| Storage | `PREFS_KEY` / `HISTORY_KEY` | `pastel-stack-prefs-v1` / `pastel-stack-history-v1` | `localStorage` keys |

Two drawing constants live in `src/40-ui.js` and are exposed on the debug interface: `TILE_RATIO = 1`, `TILE_GAP = 0` (full-cell, gapless tiles).

### 3.2 Difficulty Configuration `DIFFICULTIES`

| Field | Easy `easy` | Medium `medium` | Complex `hard` | Meaning |
| --- | --- | --- | --- | --- |
| `name` / `latin` | 简单 / EASY | 中等 / MEDIUM | 复杂 / COMPLEX | Display name |
| `fallMs` | 900 | 620 | 400 | Milliseconds per cell at 0 lines |
| `minFallMs` | 320 | 190 | 100 | Speed-up floor |
| `softDropMs` | 70 | 48 | 32 | Base `↓` interval (also bounded by `normal × 0.3`) |
| `rampPer10Lines` | 0.035 | 0.05 | 0.065 | Decay factor per 10 cleared lines |
| `startGarbageRows` | 2 | 2 | 2 | Starting garbage rows (initial stack height fixed at 2 rows) |
| `garbageHoles` | 2 | 2 | 2 | Random holes per garbage row (8 cells + 2 holes per row, 16 cells total) |
| `weights` (I / O / T / L) | 0.30 / 0.30 / 0.20 / 0.20 | 0.25 / 0.25 / 0.25 / 0.25 | 0.20 / 0.15 / 0.30 / 0.35 | Shape probability |
| `bars` | 1 / 1 / 1 | 2 / 2 / 2 | 3 / 3 / 3 | Documentation field (menu card pips are static HTML) |
| `desc` / `summary` | see `src/00-config.js` | same | same | Card and summary copy |

### 3.3 Falling Pace Formula

```js
function getFallInterval(difficultyId, lines, softDrop) {
  const d = getDifficulty(difficultyId);
  const steps = Math.floor(Math.max(0, Number(lines) || 0) / 10);
  const normal = Math.max(d.minFallMs, d.fallMs * Math.pow(1 - d.rampPer10Lines, steps));
  if (!softDrop) return Math.round(normal);
  return Math.max(20, Math.round(Math.min(d.softDropMs, normal * 0.3)));
}
```

- Normal pace depends only on difficulty and total cleared lines, not on score. In a falling-block game, line-driven speed-up is more natural than `shooting`'s score-driven threat.
- Soft drop is the smaller of `softDropMs` and 30% of the current normal interval, floored at 20 ms. On Medium: 620 → 48 ms at 0 lines and still 48 ms at the 190 ms floor. Easy: 900 → 70 ms. Complex: 400 → 32 ms, and 30 ms once the normal interval reaches its 100 ms floor.
- `Game.update` accumulates `dropAcc` and consumes it in steps of the current interval, at most 18 steps per frame (with `dt ≤ 0.1 s` and a 20 ms floor at most 5 steps happen; 18 is a defensive guard). Pausing leaves `dropAcc` untouched, resuming zeroes it, and spawning / locking resets `dropAcc = 0`.

### 3.4 Shapes, Rotation and Wall Kicks

- `SHAPES[type].rotations` stores normalised matrices. The spawn state is `rot = 0`, `x = floor((COLS - width) / 2)`, `y = SPAWN_Y = 2`:
  - `I`: horizontal `4×1`, spawn `x = 3`; rotation 1 is vertical `1×4`.
  - `O`: `2×2`, spawn `x = 4`; one rotation state only.
  - `T`: `3×2` (`111 / 010`) plus three clockwise orientations, spawn `x = 3`.
  - `L`: `3×2` (`111 / 100`) plus three clockwise orientations, spawn `x = 3`.
- `applyRotation(piece, dir = 1)` computes only the rotation index without moving the piece; `rotatePiece(board, piece, dir)` tries `ROTATION_KICKS` in order — `(0,0)`, ±1 x, ±2 x, up 1, up 1 with ±1 x, up 2 — and returns the first non-colliding piece or `null`.
- `collides(board, piece)` checks every cell: `x < 0 || x >= 10 || y < 0 || y >= 20` or non-empty `board[y][x]`. No piece can occupy negative coordinates; `y < DANGER_ROWS` cannot happen on spawn, but wall kicks upward or a tall stack can place cells there before the lock-time failure check.
- `getGhostY(board, piece)` steps `y + 1` until collision; `getPieceCells(piece)` is shared by collision, rendering, failure logic and debugging.
- Rotation is a simplified SRS idea — normalised matrices, fixed top-left plus nine candidate kicks — rather than a full kick table. The nine offsets cover walls, floors and nearby stacks; T / L rotate around the intuitive centre, and a wall-adjacent I is kicked to `x = 1` or the matching column on the right.

### 3.5 Random Generation and Pastel Colours

- **Shape**: `pickType(difficultyId, rng)` walks `TYPE_ORDER` accumulating weights and returns the bucket containing `roll = clamp(rng(), 0, 0.999999999)`; weights always sum to 1, with `'L'` as the fallback. Seeded tests draw 6000 samples per difficulty: Easy T+L ≈ 40%, Complex T+L ≈ 65%.
- **Colour**: `pickPastelColor(rng, avoidColor)` removes `avoidColor` from `PASTEL_COLORS` and picks uniformly among the remaining colours; `createPiece(type, rng, avoidColor)` builds type, rotation, spawn position and colour together. In real play `Game._spawnNext` passes the incoming piece's colour as the next piece's `avoidColor`, so two consecutive pieces never share a colour.
- **Palette**: `#FFB3C1` 0.574, `#FFD0A8` 0.692, `#F6E27F` 0.755, `#B8E6B0` 0.699, `#9FE1E0` 0.666, `#A9C8F5` 0.563, `#C5B3F0` 0.504, `#F3B8E6` 0.590; garbage `GARBAGE_COLOR = '#D6D1E2'` 0.654. `colorLuminance(hex)` linearises sRGB and applies 0.2126 / 0.7152 / 0.0722 weights.
- **Random source**: `Game.rng` defaults to `Math.random` and can be replaced by tests via `setRng(fn)`; `createGarbageBoard`, `pickType` and `createPiece` all accept `rng`, keeping everything reproducible as pure functions.

### 3.6 Board and Starting Garbage

- `createEmptyBoard()` returns a 20 × 10 matrix of `null`; a cell holds `null` or a colour string (starting garbage uses `GARBAGE_COLOR`).
- `createGarbageBoard(difficultyId, rng)`:
  1. `count = min(18, startGarbageRows)`; all three difficulties currently use 2, so rows `r = 19` and `r = 18` are always filled (initial stack height 2 rows), from the bottom up;
  2. each row picks the first `holes = 2` columns from a Fisher–Yates shuffled `0..9` (`shuffled(0..9, rng)`);
  3. the remaining 8 columns receive `GARBAGE_COLOR`, giving 16 garbage cells at start for every difficulty with rows 0–17 empty.
  No garbage row is full, so there are no free clears at start. The generic zero-row branch remains: if a future difficulty sets `startGarbageRows` to 0, an empty board is returned directly.
- Clearing: `findFullRows(board)` scans all 10 columns; `clearRowsFromBoard(board, rows)` returns a new board with those rows removed, rows above shifted down and empty rows inserted at the top (never mutating its input).
- Helpers: `getTopRow(board, current)` is the smallest row index occupied by settled blocks or `current.y`; `isDangerState` is true when that top row ≤ `DANGER_ROWS + 2 = 4`, driving the frame pulse and danger-tag warning. This warning is separate from the actual failure rule.

### 3.7 History Data Model and Robustness

**Pure pipeline**:

```text
recordRun(history, run, rng?)
  base       = normalizeHistory(history)
  difficulty = valid difficulty id (fallback medium)
  singles/doubles/triples/tetrises = non-negative integers
  clearEvents = max(run.clearEvents, sum of the four tier counts)
  lines       = max(run.lines, singles + 2×doubles + 3×triples + 4×tetrises)
  maxCombo    = max(run.maxCombo, highest tier present)
  durationMs  = non-negative integer
  date        = run.date || Date.now()
  prevBest    = base.totals.byDifficulty[difficulty].bestScore
  newBest     = score > 0 && score > prevBest
  record      = { id, score, difficulty, lines, clearEvents, singles, doubles, triples,
                  tetrises, maxCombo, durationMs, date, newBest }
  totals      += this run; byDifficulty[difficulty] games / lines / bestScore updated
  records     = [record, ...base.records].slice(0, 30)
  → { history, record, newBest, prevBest }
```

- `saveRunToStorage(run, storage)` reads `HISTORY_KEY`, calls `recordRun` and writes back. If that throws, `Game._gameOver` falls back to an in-memory `recordRun` on empty history so results still open.
- `normalizeRecord(raw)` requires an object, a valid `difficulty` and `date > 0`; other numbers pass through `toNonNegInt` (non-finite → 0, negatives / fractions rounded / clamped), and `maxCombo` is at least the highest tier count present. A missing `id` is built from `date + score + lines`.
- `normalizeTotals(raw)` sanitises the 11 numeric `totals` fields and the three difficulty sub-objects as non-negative integers, filling missing sub-objects with zeros.
- `normalizeHistory(raw)`:
  - non-object → empty history; non-array `records` → `[]`; valid records are sorted newest-first and cut to 30;
  - if `raw.totals` exists, it is normalised and any difficulty with `games === 0` has `bestScore / lines` cleared to drop stale dirty values;
  - if `raw.totals` is missing but records exist, totals are derived from those records;
  - finally, each record raises its difficulty's `bestScore` and the global `bestScore` to at least the record score, keeping display and validation consistent (the per-difficulty best remains the strict baseline for New Record).
- `loadHistory(storage)` returns empty history when JSON parsing fails or the key is absent; `saveHistory` swallows quota / private-mode errors. The optional `storage` argument makes pure-function tests possible; without it, functions fall back to `localStorage`.

---

## 4. Game Core (`src/20-game.js`)

### 4.1 State Machine

```text
                    ┌──────────────────────────────┐
                    │            menu              │◄──────────── terminate & exit (Esc / brand / exit button)
                    └──────────────┬───────────────┘
                       Enter / Start Game
                                ▼
        P / button / tab hidden   ┌─────────┐   P / Enter / button
        ┌────────────────────────►│ paused  ├─────────────────────┐
        │                         └────┬────┘                     │
        │      Esc / terminate & exit   │ Restart → start()       ▼
        │                               └──────────────────► menu  │
        ▼                                                          │
   ┌─────────┐  lock top-out / blocked spawn  ┌──────────┐          │
   │ playing ├───────────────────────────────►│ gameover │          │
   └────┬────┘                                └────┬─────┘          │
        │ Restart / Start Game                     │ Enter / Play Again
        └──────────────────────────────────────────┴──────► playing │
                                           Esc / Home ────────────► menu
```

| State | `time` | `elapsedMs` | Falling / clear animation | Audio scene | UI |
| --- | --- | --- | --- | --- | --- |
| `menu` | advances | 0 | none | `menu` (0.90) | Main menu; `screenGame` hidden |
| `playing` | advances | advances | running | `playing` (1.00) | Game layout; Pause button visible; History button hidden |
| `paused` | advances | frozen | frozen (`clearing.t` stops) | `paused` (0.22) | Pause dialog; History may stack on top |
| `gameover` | advances | frozen | frozen | `gameover` (0.72) | Results dialog; History / Share may stack on top |

Dialog flags `UI.overlay = { history, share }` live outside `Game`. `UI._syncOverlays()` derives `hidden`, `inert` and `#app.dataset.overlay` from `(game.state, overlay.history, overlay.share)` in one place.

### 4.2 Flow Entry Points

- **`start(difficultyId)`**: normalise difficulty → `board = createGarbageBoard(id, rng)` → clear `score / stats / elapsedMs / dropAcc / clearing / autoGravity / particles / popups / fireworks / lastSummary / overReason` → generate `current` and `next` (`next` avoids `current.color`) → `state = 'playing'` → `audio.setScene('playing')` → `audio.playStart()`.
- **`toMenu(options)`**: records whether the run was active (`playing / paused`); resets to `menu`, clears board / pieces / FX / stats while keeping `difficulty`; `audio.setScene('menu')`; plays `playExit` (`'exit'`) or `playClick` (`'click'`).
- **`setPaused(paused)`**: only toggles `playing ↔ paused`; pausing cancels soft drop and sets scene `paused`; resuming zeroes `dropAcc` and sets scene `playing`.
- **`setSoftDrop(on)`**: effective only while `playing`; cleared on touch release, pause, game over and window blur.
- **`UI.startGame(difficultyId)`**: closes all dialogs and share state → persists the preference → blurs focus → `game.start(id)` → `audio.setMood(theme)` → syncs overlays, HUD and Canvases.
- **`UI.exitToMenu(aborted)`**: closes dialogs → `game.toMenu({ sound: aborted ? 'exit' : 'click' })` → `audio.setScene('menu')` → blurs → refreshes UI and menu stats; when `aborted && wasActive`, shows the toast "已终止并退出本局，本局成绩未计入历史".

### 4.3 Player Actions and `Game.update`

- Players act through three entry points: `move(dx)`, `rotate(dir = 1)` and `setSoftDrop(on)`. All require `state === 'playing'`, a `current` piece and no active `clearing`. Failed moves / rotations play no sound; successful ones call `playMove` / `playRotate`.
- `update(rawDt)` order:
  1. `dt = clamp(rawDt, 0, 0.1)`, `time += dt`; return unless `playing`.
  2. `elapsedMs += dt × 1000`; `_updateFx(dt)` (particles, popups and fireworks keep moving even during clear animation).
  3. If `clearing`: decrement `t`; at zero call `_finishClear()` (remove rows, clear `clearing`, `_spawnNext()`) and return — no falling and no move / rotate during the 260 ms clear animation.
  4. If `autoGravity && current && next`: consume `dropAcc` in steps of `getFallInterval(difficulty, stats.lines, softDrop)`; each step moves `current.y++` if the cell below is free, otherwise calls `_lockCurrent()` and ends the frame.
- `autoGravity` is only turned off by the debug helper `setGravity(false)`. With it off, time still accumulates (useful for duration tests) and move / rotate / manual `lockNow()` still work, but pieces do not fall by themselves.

### 4.4 Locking, Clearing and Failure

```text
_lockCurrent():
  piece = current; cells = getPieceCells(piece)
  write cells into board (out-of-bounds defensively ignored)
  if any cell has y < DANGER_ROWS:
      _gameOver('top'); return                      // Requirement 5: fail at the top
  fullRows = findFullRows(board); current = null; dropAcc = 0
  if fullRows.length > 0:
      _applyClear(fullRows); return
  playLock(); _spawnNext()

_applyClear(rows):
  bucket = min(4, rows.length); points = LINE_POINTS[bucket]
  score += points; lines += rows.length; clearEvents += 1
  increment the matching tier counter; maxCombo = max(maxCombo, bucket)
  clearing = { rows, t: 0.26, duration: 0.26, lines: rows.length, bucket, points }
  playLineClear(bucket); spawn particles, line-clear fireworks and +points popup; hooks.onLineClear / onScore

_finishClear():
  rows = clearing.rows; clearing = null
  board = clearRowsFromBoard(board, rows)
  _spawnNext()

_spawnNext():
  incoming = next
  next = createPiece(pickType(difficulty, rng), rng, incoming.color)
  current = incoming; dropAcc = 0
  if collides(board, incoming): _gameOver('spawn')

_gameOver(reason):
  if state === 'gameover' return                    // idempotent guard
  state = 'gameover'; overReason = reason; clearing = null; softDrop = false; dropAcc = 0
  run = { score, difficulty, ...stats, durationMs: round(elapsedMs) }
  lastSummary = saveRunToStorage(run)               // falls back to in-memory recordRun on failure
  audio.setScene('gameover'); playGameOver()
  hooks.onGameOver(lastSummary)                      // UI fills and shows the results dialog
```

- **Order note**: the top-out check runs before the line-clear check. A piece that completes rows while occupying rows 0–1 still fails immediately (“reach the top area = fail”). Only a vertical I (4 rows) or particular stacks can reach rows 0–1 in normal play.
- **Blocked spawn**: `_spawnNext` advances the queue before checking collision, so in `gameover` the `next` field is already updated while `current` points at the blocked piece. Rendering in `gameover` draws only `board` (not `current`), avoiding an overlapping drawing.
- **During clear animation**: `current = null`, and `clearing` keeps the full rows in `board`; rendering draws the board first and then overlays white sweep bars. `_finishClear` collapses the board and spawns a new piece immediately. The timer lasts 0.26 s and does not advance while paused or on results.

### 4.5 Scoring, Statistics and HUD

- `LINE_POINTS = [0, 10, 30, 50, 70]`: `bucket = 1..4` indexes the table directly. Moving, rotating, soft dropping and locking never change `score`.
- Per-run `stats = createRunStats()`: `lines / clearEvents / singles / doubles / triples / tetrises / maxCombo` (`maxCombo` is the largest number of rows cleared at once, labelled “最高连消” in the UI).
- `_applyClear` updates `score` and `stats` before starting the 260 ms animation, so the HUD score and `getState()` reflect the new value at lock time while the board collapses later.
- `hooks.onScore` lets the UI add a one-shot `.is-bump` animation to the score card; `_pulseScore()` removes the class, forces reflow and re-adds it so consecutive triggers replay.

### 4.6 Clear Particles, Fireworks and Score Popups

- `_emitClearFx(rows, bucket, points)`:
  - Particles: sampled from colours present in the cleared rows; `min(96, rows × 10)` particles, `x / y` in cell units, initial velocity ±4 horizontally and −1.2 to −6 cells/s vertically, gravity 15 cells/s², life 0.5–0.9 s, random rotation. Beyond `MAX_FX_PARTICLES`, the oldest are dropped.
  - Popup: `{ text: '+10|+30|+50|+70', sub: '单行消除' | '双行连消' | '三行连消' | '四行连消', t, duration: 1.08, y, color: CLEAR_COLORS[bucket], big: bucket === 4 }`; at most four are kept.
  - Fireworks (`_emitFireworks(rowSet, bucket, colors)`): two bursts per cleared row (three per row for a quad) recorded in `fireworks` as `{ x, y: row centre r + 0.5, color: main FIREWORK_COLORS, accent: one of the cleared rows' pastel colours, t: 0, delay, duration, radius, sparks[] }`. `x` is spread across the row width with ±1.1-column jitter and clamped to 0.8–9.2 columns; `delay = 0.02 + j × 0.055 + rowIndex × 0.04 + rand × 0.03`; `duration = 0.46 + rand × 0.14 + (triple / quad ? 0.04 : 0)` so delay + burst ≤ 0.9 s; `radius = 1.75 + rand × 0.85 + (bucket − 1) × 0.14` cells; each burst has 15–19 sparks with evenly spread angles plus jitter, speed factor 0.62–1.14, every 4th spark in the accent colour and every 5th white, each with its own trail factor. At most 18 bursts are kept.
- `_updateFx(dt)` runs at the start of every playing frame, advancing particles, popups and fireworks (`f.t += dt`) and filtering expired entries (a firework is removed once `t ≥ delay + duration`). The debug `finishClear()` does not clear them, so effects remain observable while inspecting; `_gameOver` clears fireworks, `start() / toMenu()` reset every FX array, and the `clearFx()` debug helper clears particles, popups and fireworks. Tests advance 600 ms after the clear animation and assert `fireworks.length === 0`, verifying the quick fade-out.

---

## 5. Audio Engine (`src/10-audio.js`)

### 5.1 Signal Chain and Synthesis Primitives

```text
                        ┌─► musicBus (gain = sceneLevel × 0.86) ─┐
osc / noise / filters ──┤                                        ├─► master (0 or 1) ─► compressor ─► analyser ─► destination
                        ├─► sfxBus (gain = 0.95) ───────────────┘
                        └─► sendGain ─► delay 0.29s ─► lowpass 2300 ─┬─► feedback 0.26 ─► delay
                                                                      └─► wet 0.42 ─► musicBus
```

- `_tone({ type, freq, t, dur, vol, attack, slideTo, detune, filter, pan, dest, send })`: oscillator → optional low-pass / band-pass → optional panner → exponential envelope gain → bus; `slideTo` uses `exponentialRampToValueAtTime`; `send` adds a branch into the shared echo delay. Envelope: `0.0001 → vol` over `attack`, then `0.0001` at `dur`; `attack` is clamped to at most `dur × 0.6` to avoid crossing.
- `_noise({ t, dur, vol, filterType, freq, freqEnd, q, dest })`: shared 1-second white-noise buffer → filter (optionally swept to `freqEnd`) → exponential envelope. The start offset is random so simultaneous noise voices do not stay perfectly in phase.
- Compressor: threshold −18 dB, knee 22 dB, ratio 4:1, attack 5 ms, release 0.22 s. Analyser: `fftSize = 512`; `getLevel()` reads time-domain data and returns RMS.
- `unlock()`: on first call creates `AudioContext` (`latencyHint: 'interactive'`), builds the graph, starts the 28 ms scheduler timer and calls `resume()`. If the context already exists it only resumes and keeps scheduling. SFX functions log to `sfxLog` before unlocking but create no nodes until ready.

### 5.2 Sequencer and Two Arrangements

```text
_scheduler() every 28 ms:
  ctx.state !== 'running' → nextNoteTime = now + 0.05; return
  nextNoteTime < now - 0.15 → nextNoteTime = now + 0.04   (avoid replaying stale notes after resume)
  while nextNoteTime < now + 0.14 and guard < 16:
      _scheduleStep(step, bar, nextNoteTime, mood)
      nextNoteTime += 60 / bpm / 4
      musicSteps++; step++; wrap to 0 at 16 and bar++
```

| Aspect | Day `day` | Night `night` |
| --- | --- | --- |
| BPM | 104 | 84 |
| Four-bar chords (MIDI) | Fmaj7 `[53,57,60,64]`, G6 `[55,59,62,64]`, Em7 `[52,55,59,62]`, Am7 `[57,60,64,67]` | Am9 `[57,60,64,67,71]`, Fmaj7 `[53,57,60,64]`, Cmaj7 `[48,52,55,59]`, G6 `[55,59,62,64]` |
| Bass roots (MIDI) | `[41, 43, 40, 45]` | `[45, 41, 36, 43]` |
| Kick | Steps 0 / 8 / 10, sine 132→48 Hz, 0.22 s, `vol` 0.34 / 0.23 | Steps 0 / 8, `vol` 0.27 / 0.2 |
| Rim `_rim` | Steps 4 / 12: band-passed noise 1750 Hz + triangle 210→160 Hz | Steps 4 / 12, quieter |
| Hats `_hat` | Closed on even steps, open on 14; high-pass 7000 Hz | Steps 2 / 6 / 10 / 14, open on 14 |
| Bass `_bassMidi` | Triangle + octave-below sine: steps 0 (4.6 steps long), 6 (2.6), 8 (3.2), 11 fifth (1.8), 14 (1.9) | Steps 0 (6), 6 (2.4), 8 (5.5), 14 octave up (2) |
| Pad `_pad` | Whole-bar saw low-pass pad from step 0, cutoff 1100 Hz, chord +12, `vol` 0.017 | Whole-bar 5-note pad from step 0, cutoff 760 Hz (+12) plus root / fifth drone (cutoff 520 Hz) |
| Lead `_pluck` / `_bell` | Triangle plucks on even steps using four 8-note patterns over chord tones +12; high sine sparkle on step 4; small bell on 14 | Sine bell arpeggio on steps 0 / 3 / 6 / 10 / 12 (long decay, strong echo) + soft lower-octave pluck |
| Timbre helpers | `_pluck` layers a quiet octave sine; `_bell` layers a 2.01× overtone | Same |

- Chords are selected by `bar % 4` at each bar boundary. When `mood` changes, subsequent scheduling immediately uses the new song's BPM, harmonies and patterns without waiting for the loop to end.
- Every `_pad` / `_pluck` / `_bell` uses `send` (0.14–0.36) into the echo, and the wet path returns to `musicBus`, so pause ducking and mute also affect echoes.

### 5.3 Scene Levels and Mute

| Scene | `MUSIC_SCENE_GAIN` | `musicBus` target gain | Trigger |
| --- | --- | --- | --- |
| `menu` | 0.90 | 0.774 | Boot, `toMenu`, exit to menu |
| `playing` | 1.00 | 0.860 | `start`, `setPaused(false)` |
| `paused` | 0.22 | 0.1892 | `setPaused(true)` |
| `gameover` | 0.72 | 0.6192 | `_gameOver` |

- `_applyGains(immediate)`: `master.gain = muted ? 0 : 1`; `musicBus.gain = sceneLevel × 0.86`; `sfxBus.gain = 0.95`. Non-immediate mode uses `setTargetAtTime(value, now, 0.06)`.
- `setMuted / toggleMute` change only `muted` and master gain. The scheduler and SFX nodes keep running, so unmuting resumes the current musical position instantly.
- `setMood(mood)` only records `'day' | 'night'`; the next `_scheduler` tick picks up the new song. `setScene(scene)` accepts only the four valid keys.

### 5.4 The Four Clear Chimes

`LINE_CLEAR_RECIPES[1..4]` is read by `playLineClear(lines)`, which logs first and then synthesises. Each note also layers an octave-up sine overtone with `send: 0.26`, plus bass and tier-specific layers:

| Rows | `label` | `notes` (Hz) | `steps` (s) | Lead duration / type / volume | Bass (Hz, 0.03 s apart) | Extra layer |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 单行 · 清脆双击 (Single · bright double chime) | 1046.5, 1568.0 | 0, 0.055 | 0.24 s / triangle / 0.15 | 523.25 (0.22 s, 0.07) | none |
| 2 | 双行 · 上行三连音 (Double · rising triplet) | 659.25, 987.77, 1318.51 | 0, 0.065, 0.13 | 0.28 s / triangle / 0.14 | 329.63, 493.88 (0.32 s, 0.075) | 0.2 s band-passed noise 1800→4200 Hz at +0.05 s (0.035) |
| 3 | 三行 · 五音琶音 (Triple · five-note arpeggio) | 587.33, 783.99, 987.77, 1318.51, 1567.98 | 0, 0.055, 0.11, 0.165, 0.22 | 0.34 s / sine / 0.15 | 293.66, 392.0 (0.40 s, 0.08) | band-passed noise 2200→5600 Hz (0.04); G6 sine from +0.27 s for 0.5 s (0.055, send 0.32); D4 triangle 0.45 s (0.065) |
| 4 | 四行 · 四连凯歌 (Quad · seven-note fanfare) | 523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0 | 0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.32 | 0.50 s / triangle / 0.13 | 130.81, 196.0, 261.63 (0.60 s, 0.09) | 110→55 Hz impact (0.5 s, 0.2); C-major triangle swell from +0.05 s for 0.78 s (0.052 each); band-passed noise 900→6200 Hz (0.72 s, 0.048); from +0.46 s C7 triangle at 2093 Hz for 0.62 s + C6 sine (send 0.36 / 0.30) |

- Tests verify note counts 2 / 3 / 5 / 7, points 10 / 30 / 50 / 70, and that all four `label` and `notes` entries are pairwise distinct.
- `sfxLog` is a ring log capped at 400 entries (oldest dropped), each with a monotonically increasing `seq`, `at` (`performance.now()` ms) and event fields. `audio.sfxEntries(name, sinceSeq)` filters it; `seq` lets tests compare only cues emitted after a mark.

### 5.5 Other Sound Effects

| Method | Log `name` / `notes` | Layers |
| --- | --- | --- |
| `playStart` | `start` / `[523.25, 659.25, 783.99, 1046.5]` | Four triangle notes + overtones, 70 ms apart, 0.22 s each; C3 sine bed 0.42 s |
| `playMove` | `move` / `[392.0]` | 392→428 Hz sine, 0.04 s, volume 0.034 |
| `playRotate` | `rotate` / `[523.25, 659.25]` | C5 0.055 s + E5 0.075 s, 35 ms apart |
| `playLock` | `lock` / `[130.81]` | 155→76 Hz sine 0.11 s + low-pass 900 Hz noise 0.035 s |
| `playGameOver` | `gameOver` / `[659.25, 523.25, 440.0, 349.23, 261.63]` | Five descending triangle notes (0.15 s apart, last 0.62 s) + 140→42 Hz sine 0.9 s + low-pass noise 1400→140 Hz 0.85 s |
| `playExit` | `exit` / `[523.25, 392.0]` | C5 0.11 s + G4 0.16 s, 80 ms apart |
| `playClick` / `playSelect` | `click` `[880]` / `select` `[659.25, 880]` | Single short sine / two triangle notes |
| Mute / unmute | — | No log entry; master gain and button state only |

---

## 6. UI, Rendering and Input (`src/40-ui.js`, `src/50-main.js`)

### 6.1 DOM Structure and Dialog State

```text
#app[data-state][data-overlay]
├── .bg-decor                    background glows and block silhouettes (pointer-events: none)
├── header#topbar                brand (home) / day-night / sound / history / pause / GitHub
├── main#mainStage
│   ├── section#screenMenu       hero + mosaic + difficulty panel + footer hints
│   └── section#screenGame       left HUD / board Canvas + touch keys / next preview + key list
├── #pauseOverlay                fixed pause dialog
├── #resultOverlay               fixed results dialog
├── #historyModal                fixed History dialog (contains .modal-backdrop[data-close="history"])
├── #shareModal                  fixed Share dialog (contains .modal-backdrop[data-close="share"])
└── #toast                       global toast (z-index 140, above dialogs)
```

`_syncOverlays()` derivation:

```text
state       = game.state
historyOpen = overlay.history
shareOpen   = overlay.share
screenMenu.hidden = state !== 'menu'
screenGame.hidden = state === 'menu'
pauseOverlay.hidden  = !(state === 'paused'   && !historyOpen && !shareOpen)
resultOverlay.hidden = !(state === 'gameover' && !historyOpen && !shareOpen)
historyModal.hidden  = !(historyOpen && !shareOpen)
shareModal.hidden    = !shareOpen
modalOpen = historyOpen || shareOpen
topbar / mainStage / pauseOverlay / resultOverlay: inert = modalOpen
historyModal: inert = shareOpen; shareModal: inert = false
#app.dataset.state   = state
#app.dataset.overlay = share | history | pause | result | none
historyBtn.hidden = state === 'playing'
pauseBtn.hidden   = !(state === 'playing' || state === 'paused')
```

- History can stack over Pause or Results: Pause / Results step aside and become `inert`; closing History brings them back while the game state is unchanged.
- Opening Share from History keeps `overlay.history = true` and sets `overlay.share = true`; `shareReturn` remembers `'history'` or `'result'`. Closing Share shows History again (focusing its close button) when `overlay.history` is still true, otherwise returns to Results.
- Opening History / Share moves focus to `#historyCloseBtn` / `#shareCloseBtn`. Closing calls `_blurActive()` so `Enter`, `Space`, `P` and other shortcuts behave as body-focused globals again.

### 6.2 Keyboard and Touch Mapping

| Context | Key / action | Behaviour |
| --- | --- | --- |
| Anywhere (not a typing target) | `N` | Toggle day / night (click cue; if Share is open, update payload, redraw poster and regenerate Blob) |
| Anywhere (not a typing target) | `M` | Toggle mute and persist; plays a click when unmuting |
| Share dialog open | `Esc` / `L` | `closeShare()`; all other keys fall through to focused buttons / textarea and the browser |
| History dialog open | `Esc` / `L` | `closeHistory()`; other keys fall through |
| `playing` | `Esc` | `exitToMenu(true)`: terminate immediately, return to menu, write no history |
| `playing` | `KeyP` | `pauseGame()` (ignores repeats) |
| `playing` | `ArrowLeft` / `KeyA`, `ArrowRight` / `KeyD` | `game.move(-1 / +1)` (OS key repeat allowed) |
| `playing` | `ArrowDown` / `KeyS` | `game.setSoftDrop(true)`; `keyup` sets `false` |
| `playing` | `Space` / `Enter` | `game.rotate(1)` (ignores repeats, calls `preventDefault` to stop button activation / scrolling) |
| `paused` | `Esc` | `exitToMenu(true)` |
| `paused` | `KeyP` | Always `resumeGame()` (even when a button has focus); `Enter` / `Space` defer to native activation when focus is interactive, otherwise `resumeGame()` |
| `gameover` | `Esc` | `exitToMenu(false)` |
| `gameover` | `Enter` | With non-interactive focus, `startGame(game.difficulty)` (same difficulty) |
| `menu` | `←` `↑` `A` / `→` `↓` `D` | Cycle difficulty and play the select cue |
| `menu` | `Digit1 / 2 / 3` (incl. numpad) | Choose Easy / Medium / Complex |
| `menu` | `KeyL` | `openHistory()` |
| `menu` | `Enter` / `Space` | With non-interactive focus, `startGame(selectedDifficulty)` |
| Touch `.touch-btn[data-touch]` | `left / right / rotate` `pointerdown` | `move(-1) / move(1) / rotate(1)` |
| Touch | `down` `pointerdown` | `touchDrop = true`, `game.setSoftDrop(true)`, `setPointerCapture`; `pointerup / pointercancel / lostpointercapture` ends soft drop |

- A global capture-phase, passive `pointerdown` listener and every `keydown` call `audio.unlock()`. `window blur` cancels soft drop; `document.visibilitychange` auto-pauses `playing` when hidden.
- `_isInteractive(el)` covers `button, a[href], input, textarea, select, [tabindex]`; `_isTypingTarget` matches `INPUT / TEXTAREA / contentEditable`, in which case `N` / `M` are not intercepted.
- Every click handler blurs after acting (`_blurActive()`), so after a mouse click `Enter` reaches game shortcuts rather than re-triggering the button.

### 6.3 Focus, `inert` and Esc Layering

- Dialogs are `role="dialog" aria-modal="true"` with `aria-labelledby` pointing at their titles. `topbar / mainStage / pauseOverlay / resultOverlay / historyModal` are marked `inert` as needed, blocking pointer and focus access without a custom focus trap.
- `Esc` layering is enforced by early returns in `_onKeyDown`: Share → History → game state (`playing / paused` exit, `gameover` returns home, `menu` no-op).
- Inside Share, `N` still toggles theme (redrawing the preview and regenerating the Blob). Starting a game, going home or exiting clears `overlay.share / history`, `sharePayload` and `shareText`.

### 6.4 Theme Synchronisation

- Flash prevention: an inline `<head>` script reads `pastel-stack-prefs-v1` before styles load and sets `html[data-theme="night"]` immediately when needed.
- `UI.init()` reads preferences, sets `theme / themeMix` (0 or 1 immediately, no animation), calls `audio.setMuted / setMood`, syncs button `aria-pressed` and `meta theme-color`.
- `setTheme(theme, { instant, silent })` updates `dataset.theme`, preferences, buttons and `audio.setMood`; plays a click unless silent; when Share is open it updates `sharePayload.theme` → `_drawShare()` → `_preparePosterBlob()`. `instant` sets `themeMix` directly.
- `_tickThemeMix(dt)` moves `themeMix` toward 0 / 1 by `dt / 0.42` per frame; Canvas uses `mixCanvasTheme(themeMix)`, which linearly interpolates all 10 colour keys in RGB between `CANVAS_THEMES.day` and `.night`. DOM colours rely on CSS variables plus per-element `transition` on `background-color / color / border-color / box-shadow` (0.2–0.35 s).

### 6.5 Canvas Board Rendering

**Size sync**: `_syncCanvas(canvas)` reads `clientWidth / clientHeight` and skips when either is below 2 px (element hidden). It computes `Math.round(css × min(devicePixelRatio, 2))` and writes `canvas.width / height` only when changed (which also clears the canvas), returning `{ ctx, w, h, dpr }`.

**Palette**: `CANVAS_THEMES.day / night` each define `canvasBg / nextBg / grid / danger / ghost / tileLine / shade / highlight / flash / text`; `hexA(hex, alpha)` builds translucent colours.

**Gapless full-cell tiles (final version)**:

```js
const TILE_RATIO = 1;
const TILE_GAP = 0;
function getTileBox(cw, ch) {
  const tile = Math.max(1, Math.min(cw, ch) * TILE_RATIO - TILE_GAP);
  return { size: Math.min(cw, ch), tile, x: (cw - tile) / 2, y: (ch - tile) / 2 };
}
```

`drawPastelTile(ctx, px, py, cw, ch, color, pal, opts)` draws entirely inside the cell:

1. `fillRect(x, y, w, w)` with `color` fills the whole cell, so adjacent blocks meet pixel to pixel and no board background shows through.
2. Linear gradient: white 36% at the top → 3% mid → shade 18% at the bottom.
3. Bevel: `edge = max(1, round(w × 0.055))`; top and left get white 40% inner highlights, bottom and right get `shade` 20%.
4. Thin inner outline: `line = max(1, min(2, w × 0.04))`, `strokeRect(x + line/2, y + line/2, w - line, w - line)` in `tileLine` 28% — it separates cells without creating gaps.
5. Short top-left gloss (width 24%, height 5.5%, rounded capsule, white 34%).
6. If `opts.garbage`, two dots of radius `0.065w` at `x + 0.34w / 0.66w, y + 0.64w` in `tileLine` 20%.
7. `ctx.globalAlpha *= alpha` (the paused current piece uses 72%).

**`_renderBoard(pal)` order**:

1. Clear and fill with `canvasBg`; draw 9 vertical and 19 horizontal grid lines in `grid` at 8%.
2. **Top danger zone**: clip to `y ∈ [0, 2 × ch]`, fill `danger` (normal 11% / warning 22%) and 45° hatch lines (normal 17% / warning 34%); draw the dashed boundary at `2 × ch` (normal 64% / warning 98%). `danger = game.isDanger()` (top occupied or active row ≤ 4).
3. **Ghost**: when `showActive` (`playing | paused`, `current` exists, no `clearing`) and `gy !== current.y`, draw a rounded dashed outline per landing cell inset by `0.075 cell` (fill 10% / 14%, dash `0.2 / 0.15 cell`, line width `max(1.5, 0.055 cell)`, alpha 86% while soft-dropping, otherwise 62%).
4. **Settled blocks**: every non-empty `board` cell calls `drawPastelTile(..., { garbage: color === GARBAGE_COLOR })`.
5. **Current piece**: when `showActive`, every `getPieceCells(current)` cell calls `drawPastelTile` (`alpha = 0.72` while paused). Nothing active is drawn in `gameover`.
6. **Clear flash**: when `clearing`, progress `k = 1 - t / duration`; each clearing row gets a full-row `flash` overlay (`0.16 + 0.56k`), a centred rounded bar growing from `0.18w` to `1.0w` at 30% row height in 80% white, and a thin bright line.
7. **Particles**: rotated rounded squares in cell coordinates, side `max(2, size × cw × 0.85 × (1 - 0.4 × lifeK))`, alpha `1 - lifeK²`.
8. **Line-clear fireworks** (drawn per burst in `game.fireworks`, `lt = t − delay`, `p = lt / duration`, `launch = 0.22`):
   - Launch phase `p < launch`: a bright head plus linear-gradient trail rises along a curve from about 0.95 cells below the row centre up to `(x, row centre)` (main colour 95% → 45% → 0, width `max(2, cw × 0.13)`, round caps); the head is a small `pal.flash` white dot.
   - Burst phase: `e = (p − launch) / (1 − launch)`, easing `ease = 1 − (1 − e)³`, fade `fade = (1 − e)^1.6`, burst radius `R = radius × cw × ease`:
     - Shock ring: for `e < 0.7`, a main-colour circle of radius `0.92R`, alpha `(1 − e / 0.7) × 0.55`;
     - Centre flash: for `e < 0.45`, a radial gradient of radius `0.8R + 0.25cw` (white 92% → main colour 50% → transparent);
     - Radial sparks: each travels `R × s + 0.14cw` along angle `a` with droop `0.55ch × e²`; a round-capped streak from `(px − dx × tail, py − dy × tail)` to `(px, py)` plus a round head, `tail = cw × trail × (0.35 + 0.65 × ease) × 0.42`, colour `pal.flash` (white highlight) or main / accent, overall alpha `fade`.
   - Every burst is wrapped in `ctx.save() / restore()` and drawn after particles but below score popups (so the popup pill stays readable on top of the fireworks).
9. **Score popups**: at `w / 2`, a dark-navy `rgba(32,42,68,0.95)` rounded pill (85% tier-colour outline), `+points` in Barlow Condensed 800 (`cw × 1.38`, or `1.62` for a quad; pop-in 0.78 → 1.0) above a Smiley Sans label (`cw × 0.38`); rises `1.15 ch` over 1.08 s and fades during the last 30%.

**`_renderNext(pal)`**: fills `nextBg` and a dotted background. CSS sizes `#nextCanvas` as `width: 100%; height: calc(var(--cell) * 4)` — a wide canvas whose width follows `.next-wrap` and equals the board Canvas width (`10 × --cell`), sharing `.game-layout`'s `--cell` with the board. Rendering takes its cell pitch directly from the board's per-cell pixels: `size = boardCanvas.width >= COLS ? boardCanvas.width / COLS : min(w, h) / 4`; a centred 4 × 4-cell zone of the wide canvas is used as the base (`grid = size * 4`, `baseX = (w - grid) / 2`, `baseY = (h - grid) / 2`), then the rotation matrix is placed with `ox = baseX + (grid - cols * size) / 2` and `oy = baseY + (grid - rows * size) / 2`, each cell drawn through the same `drawPastelTile()`. Preview pieces are therefore full-cell and seamless, their type / rotation / colour are exactly what will spawn, and every preview block has pixel-for-pixel the same edge length as board blocks (47 px at 1920 × 1080 on a 462 × 188 canvas, 39.4 px at 1440 × 900 on 386 × 157.6, 24.5 px at 390 × 844 on 241 × 98); the extra width on either side only shows the dot background, and `.next-wrap` outer width = Next card outer width = board frame = board Canvas = `10 × --cell`, so the preview area is as wide as the board. `syncHud` sets `#nextName` to "shape name · colour name" (e.g. `L 形 · 薰衣草`; `浅色` when the colour is outside the eight-colour table).

### 6.6 HUD Sync

`UI.syncHud()` runs every frame while `state !== 'menu'` (difficulty and next caption are only written when changed):

| Element | Source | Format |
| --- | --- | --- |
| `#hudScore` | `game.score` | integer string |
| `#hudDifficulty` | `DIFFICULTIES[game.difficulty].name` | 简单 / 中等 / 复杂 |
| `#hudSpeed` | `game.getIntervalMs()` | `620 ms` (normal pace, not soft drop) |
| `#hudCombo` | `stats.maxCombo` | `—` or `4 行` |
| `#hudLines` / `#hudLinesMini` | `stats.lines` | integer |
| `#hudEvents` | `stats.clearEvents` | integer |
| `#hudTime` / `#hudTimeMini` | `game.elapsedMs` | `mm:ss` |
| `#nextName` | `game.next.type / color` | `长条 · 玫瑰粉` etc. |
| `#boardFrame.is-danger` / `#dangerBadge.is-danger` | `game.isDanger() && state === 'playing'` | Toggle class for pulse and tag growth |

The results dialog is populated once in `_onGameOver(summary)` → `_showResult(summary)`. The History dialog is rebuilt from `localStorage` on every `openHistory()` and `closeHistory()`, so external changes or tests writing storage are always reflected. The menu overview refreshes at boot, after a run and after closing dialogs through `_renderMenu()`.

### 6.7 Sizing System and Responsive Rules

**Play area +30% (retained); board, "下一个" preview card and preview area are all equally wide**:

| CSS item | Value | Notes |
| --- | --- | --- |
| `.game-layout --cell` (desktop ≥ 981 px, shared by board and preview) | `clamp(24px, min((100dvh - 112px) / 20, (100dvh - 196px) × 1.3 / 20, (100vw - 790px) / 10), 47px)` | Cap 36 → 47 px; first term keeps a 900 px-tall viewport fully visible; second allows the full ×1.3; third prevents narrow desktop crowding |
| `.game-layout --board-outer` | `calc(var(--cell) * 10)` | Desktop right grid column width = Next card outer width = preview area outer width = board frame width = board Canvas width |
| `.game-layout` | `max-width: 1480px; grid-template-columns: minmax(0, 302px) auto minmax(0, var(--board-outer)); gap: clamp(18px, 2.8vw, 42px)` | Old values 1120 / 232 / 32; middle column = board frame (`10 × --cell`), right column = Next card width = the same `10 × --cell` |
| Page-wide radii | `border-radius: 5px` (60 declarations unified to 5px; `.diff-summary` is `0 5px 5px 0` keeping its square left accent bar, `.board-frame::after` is `inherit`, `.next-wrap` stays `0` and is clipped by the card's `overflow: hidden`) | Every rounded border on the page is 5px — cards, buttons, badges, keycaps, canvases, dialogs, toasts and decorative blocks alike, replacing the former 13–28 px radii and pills |
| `.board-frame` | `position: relative; padding: 0; border: 0; border-radius: 5px; background: transparent; box-shadow: 9px 9px 0 var(--pop-1)` | No layout-consuming padding / border any more, so outer width = Canvas width = `10 × --cell`; the hard shadow adds no layout width |
| `.board-frame::after` | `position: absolute; inset: 0; z-index: 1; border: 2px solid var(--frame-edge); border-radius: inherit; pointer-events: none` | Rim overlay drawn flush inside the Canvas edge (ink blue `#202A44` by day / cream `#F5F0E7` at night), covering only the outermost 2 px and adding no layout width; the `--frame-bg` variable was removed |
| `#boardCanvas` | `width: calc(var(--cell) * 10); height: calc(var(--cell) * 20)` | 1:2 aspect, square CSS grid; exactly as wide as the board frame, Next card and preview area |
| `.next-card` | `width: 100%; padding: 19px 0 0; border: 0; border-radius: 5px; overflow: hidden` | Outer width = right column `--board-outer` = `10 × --cell` = board frame; the layout-consuming border and horizontal padding are gone, and the 2 px ink outline is drawn as a non-layout `.col-right .next-card { box-shadow: 0 0 0 2px var(--ink), 6px 6px 0 var(--pop-1) }` ring; `overflow: hidden` clips the preview well to the card's 5 px bottom corners |
| `.next-wrap` | `width: 100%; margin: 12px 0 0; padding: 6px 4px 8px; border: 0; border-top: 1.5px dashed var(--line-strong); border-radius: 0; background: var(--surface-2); overflow: hidden` | Fills the card content width: outer width = card = board frame = board Canvas = `10 × --cell`; a 1.5 px dashed top divider separates the header, the bottom follows the card radius, and 4–8 px of the well colour surround the canvas; mobile `margin: 5px 0 0; padding: 2px 2px 4px` (`margin-top: 4px` at ≤ 640 px) |
| `#nextCanvas` | `width: 100%; height: calc(var(--cell) * 4)` | Wide canvas: width = preview-area content width (`10 × --cell − 8 px` desktop / `− 4 px` mobile), height = 4 cells; pieces are still drawn at the board's per-cell pixels in the centred 4 × 4-cell zone |
| `.col-right .keys-card` | `width: 100%; align-self: stretch` | The desktop 操作 keys card matches the width and alignment of the Next card above it and the board (470 px at 1920 × 1080, 394 px at 1440 × 900, 328 px at 1366 × 768, 240 px at 1024 × 768; previously fixed at 302 px centred) |
| `.touch-controls` | `width: 100%; justify-content: space-between; gap: 0; margin-top: 2px` | The bottom touch-controls row spans the board width (= score bar = Next card = `10 × --cell`), with the first and last button outer edges aligned to the board; also applies on wide touch devices |
| `.touch-btn` | `width: clamp(32px, --cell × 2.04, 52px); height: clamp(34px, --cell × 1.96, 48px); font-size: clamp(13px, --cell × 0.78, 19px)`; at ≤ 640 px width cap 50 px and height `clamp(34px, --cell × 1.796, 44px)`; `.touch-btn--drop` font size `clamp(12px, --cell × 0.66, 16px)` | Buttons scale with the cell pitch: 50 × 44 px at 390 × 844 (4 buttons = 200 px, remaining space shared into 15 px gaps), 32.6 × 34 px at 360 × 640; they never exceed the board width |
| `@media (min-width: 981px) and (max-width: 1420px)` | columns `minmax(0, 260px) auto minmax(0, var(--board-outer))`, gap 22 px; `.col-right .next-card { padding: 16px 0 0 }`; score 64–84 px | Prevents horizontal overflow at 1366 × 768 while keeping zero horizontal padding so the card and preview area still equal the board (`10 × --cell`) |
| `.col` | gap 16 px | Old 13 |
| `.hud-card` | radius 5 px, padding 19 / 22 px, hard shadow `6px 6px` | Matches 302 px columns |
| HUD type | header 14 px, score cap 94 px, stats 25 px, paytable 14 / 22 px, keys 13.5 px | About +12–15% |
| `.board-top-tag` | height 29 px, font 12 px, `top: -16px`, radius 5 px | Scales with the board; its lower edge overlaps row 0 (the danger zone, always empty during play) |

**Measured final layout** (`tools/screenshot.mjs` and test groups 4 and 11):

| Viewport | Cell | Board Canvas | Tile side | Left column | Board frame / Next card / preview area / board Canvas / preview Canvas |
| --- | --- | --- | --- | --- | --- |
| 1920 × 1080 | 47.0 px | 470 × 940 px (old 360 × 720, ×1.305) | 47.0 px, seamless full cell (old 32.0 px) | 302 px (old 232) | 470 / 470 / 470 / 470 / 462 × 188 px, 47.0 px per cell |
| 1440 × 900 | 39.4 px | ≈ 394 × 788 px (old 352 × 704, +12%) | ≈ 39.4 px, seamless full cell (old 31.3 px) | 302 px | 394 / 394 / 394 / 394 / 386 × 157.6 px, 39.4 px per cell |
| 1366 × 768 | 32.8 px | 328 × 656 px | Seamless full cell | 260 px (media query) | 328 / 328 / 328 / 328 / 320 × 131.2 px, 32.8 px per cell |
| 1024 × 768 | 24.0 px | 240 × 480 px | Seamless full cell | 260 px (right keys card 240 px) | 240 / 240 / 240 / 240 / 232 × 96 px, 24.0 px per cell |
| 390 × 844 (mobile) | 24.5 px | 245 × 490 px | 24.5 px, seamless full cell (old 24.9 px) | Compact top score bar 245 px; bottom touch buttons 50 × 44 px × 4 spanning 245 px — both as wide as and aligned with the board | 245 / 245 / 245 / 245 / 241 × 98 px, 24.5 px per cell |
| 360 × 640 (small phone) | 16.0 px | 160 × 320 px | 16.0 px, seamless full cell | Compact top score bar 160 px; bottom touch buttons 32.6 × 34 px × 4 spanning 160 px — both as wide as and aligned with the board | 160 / 160 / 160 / 160 / 156 × 64 px, 16.0 px per cell |

**Breakpoints**:

- `≤ 980 px`: menu becomes a single column (mosaic hidden, smaller title); the game becomes three centred stacked rows `"left" / "right" / "stage"`: first a compact score bar (score on the left; header, difficulty, lines and time on the right), second the Next-preview card, third the board and four touch buttons. `.col-left, .col-right { width: calc(var(--cell) * 10); align-items: stretch }` makes the top score bar, Next card, preview area, board frame and board Canvas all `10 × --cell` wide and aligned left and right; the score bar's content scales with `--cell` via `clamp()`: `.score-card` `column-gap: clamp(6px, --cell × 0.49, 12px)` and `padding: clamp(5px, --cell × 0.29, 7px) clamp(7px, --cell × 0.49, 12px) clamp(5px, --cell × 0.33, 8px)`; `.hud-card__top` font size `clamp(9.5px, --cell × 0.47, 11.5px)`; `.diff-badge` height `clamp(18px, --cell × 0.9, 22px)`, font size `clamp(9.5px, --cell × 0.45, 11px)`; `.score-value` `min-width: clamp(28px, --cell × 2.2, 56px)` (so a 0 score does not collapse) and font size `clamp(26px, --cell × 1.71, 42px)`; `.score-mobile-stats` font size `clamp(8.5px, --cell × 0.44, 11px)`, `gap: clamp(2px, --cell × 0.22, 8px)`, `white-space: nowrap`, with `b` at `clamp(11px, --cell × 0.6, 15px)`. `.col-right .next-card { padding: 7px 0 0; border-radius: 5px; box-shadow: 0 0 0 2px var(--ink), 3px 3px 0 var(--pop-1) }` and `.next-wrap { width: 100%; margin: 5px 0 0; padding: 2px 2px 4px; border: 0; border-top: 1.5px dashed var(--line-strong); border-radius: 0 }` keep the preview area outer width at `10 × --cell`, aligned left and right with the board frame and board Canvas (the board sits directly below the preview area); the card header `.hud-card__top { padding: 0 12px }`. The bottom `.touch-controls { display: flex; width: 100%; justify-content: space-between; gap: 0 }` span the board width, with `.touch-btn` width `clamp(32px, --cell × 2.04, 52px)`, height `clamp(34px, --cell × 1.96, 48px)` and font size `clamp(13px, --cell × 0.78, 19px)` so the first and last buttons align with the board edges. `.stats-card / .paytable-card / .keys-card` are hidden; `.game-layout --cell = clamp(16px, min((100dvh - 274px) / 24, (100vw - 40px) / 10), 36px)` (solves height for 20 board cells + 4 preview cells = 24 cells, leaving room for the score bar, Next card and touch buttons). `.screen-game { padding: 2px 8px 10px; overflow-y: auto }`. The share dialog uses a 320 px preview column plus a flexible side.
- `≤ 640 px`: theme / sound / history top-bar buttons keep icons only (labels remain in `aria-label` and `title`); `.game-layout --cell = clamp(15px, min((100dvh - 256px) / 24, (100vw - 40px) / 10), 34px)` (24.5 px at 390 × 844, with no vertical scrollbar in the game area); `.score-card` padding tightens to `clamp(5px, --cell × 0.245, 6px) clamp(7px, --cell × 0.45, 11px) clamp(5px, --cell × 0.29, 7px)` and the score to `clamp(24px, --cell × 1.63, 40px)` (390 × 844 → 6 / 11 / 7 px, ≈ 40 px; 360 × 640 → 5 / 7 / 5 px, ≈ 26 px); `.col-right .next-card` padding `6px 0 0`, `.next-name` drops to 11.5 px to stay on one line, `.next-wrap { margin-top: 4px }`; `.touch-btn` width cap tightens to 50 px and height to `clamp(34px, --cell × 1.796, 44px)` (50 × 44 px at 390 × 844, 32.6 × 34 px at 360 × 640); difficulty cards hide the right-hand pip bars and buttons go full width; result stats use 3 columns, clear chips 2, history stats 2; Share switches to one column with full-width buttons.
- `≤ 380 px`: slightly smaller brand text, top-bar buttons and theme-option padding.
- `(hover: none) and (pointer: coarse) and (min-width: 981px)`: landscape tablets keep three columns and show touch buttons; `--cell` adds a `(100dvh - 184px) / 20` constraint.
- `prefers-reduced-motion: reduce`: all animations and transitions collapse to 0.001 ms and the mosaic stops floating.

### 6.8 Main Loop and Debug Interface

`50-main.js`'s bootstrap creates `audio / game / ui`, calls `ui.init()`, defines `api`, assigns `window.__STACK__` and starts the RAF loop:

```js
let last = performance.now();
function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.1) dt = 0.1;
  ui.tick(dt);
  requestAnimationFrame(frame);
}
```

Debug / acceptance helpers (all in `50-main.js`):

| Method | Behaviour |
| --- | --- |
| `getState()` | Returns state, difficulty, score, `stats`, `elapsedMs`, `overReason`, board snapshot, `current / next / clearing / softDrop / autoGravity`, `theme / themeMix / selectedDifficulty`, `overlay.{history,share,pause,result}`, `shareMode / sharePayload / shareText`, `audio.{started,state,muted,mood,scene,musicSteps,musicLevel,level}`, freshly loaded `history` and `lastSummary` |
| `startGame(diff)` / `exitGame()` / `pause()` / `resume()` | Call the matching UI flow |
| `openHistory / closeHistory / openShare(mode) / closeShare` | Dialog controls (debug can also bypass UI buttons) |
| `setTheme(theme)` / `toggleTheme()` / `toggleMute()` | Instant theme switch (no transition) / toggle / mute |
| `setGravity(on)` | Disable / enable automatic falling (zeroes `dropAcc` when disabling) |
| `setRng(fn)` | Replace `game.rng` |
| `setBoard(rows, extra?)` | Parses the board: in string rows `.`, space, `0`, `_` are empty, `X / x / #` are garbage, other characters take pastel colours by `(r + c) % 8`; in 2D arrays `true / 1 / X / #` place garbage and other strings are used as colours. Fewer than 20 rows align to the bottom; exactly 20 align from the top. `extra` may also set `current / next / clearing` |
| `setCurrent(piece)` / `setNext(piece)` | Normalise and set the active / next piece; `setCurrent` clears `clearing` |
| `setScore(v)` / `setElapsed(ms)` / `setStats(partial)` | Override score / elapsed / stats and refresh HUD and Canvases |
| `lockNow()` | Calls the real `_lockCurrent()` while `playing` with no `clearing` |
| `finishClear()` | Runs `_finishClear()` immediately, skipping the rest of the animation timer |
| `forceGameOver()` | Calls the real `_gameOver('debug')` from any non-menu, non-gameover state (including history write, SFX and results UI) |
| `clearFx()` / `render()` / `clearStorage()` | Clear particles, popups and fireworks / sync HUD and redraw / clear `localStorage` |
| `advance(ms)` | Synchronously calls `ui.tick(dt)` in steps of at most 1/60 s for the given duration (capped at 2000 steps per call) |

`logic` exposes all pure constants and helpers (including `TILE_RATIO = 1`, `TILE_GAP = 0`, `recordRun`, `normalizeHistory`, `loadPrefs` …); `share` exposes `SHARE_CARD`, `SHARE_PALETTES`, `SITE_URL`, `GITHUB_URL`, `buildShareText` and `renderSharePoster`.

---

## 7. Sharing Module (`src/30-share.js` and UI Share Flow)

### 7.1 Share Payloads and Text

| Mode | Payload fields | Text structure (`buildShareText`) |
| --- | --- | --- |
| Run `run` | `{ mode:'run', theme, record, newBest, bestScore, games, generatedAt }` | `【叠彩 · PASTEL STACK】我在「中等」难度拿下 260 分！` / `消除 12 行 · 单行 1 次 · 双行 2 次 · 三行 1 次 · 四行 1 次` / `最高连消 4 行 · 用时 01:01 · 刷新该难度最佳！` (or `· 历史最佳 X 分`) / `来试试你能叠多高：https://github.com/flyfox-game/tetris.git` |
| History `history` | `{ mode:'history', theme, totals, records (top 3), recordCount, generatedAt }` | `【叠彩 · PASTEL STACK】我的历史战绩` / `共完成 N 局 · 累计得分 X · 历史最佳 Y 分 · 累计消除 Z 行` / `单行 a 次 · 双行 b 次 · 三行 c 次 · 四行 d 次 · 最高连消 k 行` / `累计用时 mm:ss` / when records exist, `最近一局：中等 难度 · 260 分 · 消除 12 行 · YYYY.MM.DD HH:mm` / repository link |

- `UI.openShare(mode)`: `run` reads `game.lastSummary`, sets `overlay.history = false` and `shareReturn = 'result'`. `history` first calls `_renderHistory()` for fresh data, sets `overlay.history = true`, `shareReturn = 'history'`, and passes the top three records. It then sets `overlay.share = true`, clears `posterBlob` and `shareBusy`, calls `_drawShare()` → `_syncOverlays()`, focuses the close button and calls `_preparePosterBlob()`.
- `_drawShare()` calls `renderSharePoster(ctx, sharePayload)` and `buildShareText(sharePayload)`, fills `#shareText`, `#shareModeTag` (本局战绩 / 历史总览) and `#shareTitle` (分享战绩 / 分享历史记录), and sets `#nativeShareBtn.hidden` from `typeof navigator.share === 'function'`.
- `_preparePosterBlob()` increments `posterToken` so an older asynchronous `toBlob` callback from another theme cannot overwrite the new Blob; callbacks write `posterBlob` and resolve `posterBlobPromise` only when the token still matches. `closeShare()` and reopening also bump or clear the token / promise.

### 7.2 Poster Rendering (1080 × 1440)

`SHARE_PALETTES.day / night` are independent of CSS and use calmer body colours (`inkSoft`, `muted`) so small poster text stays readable. Font stacks: `Smiley Sans`, `Barlow Condensed`, system Chinese sans. `posterText()` sets `font / fillStyle / textAlign / textBaseline` explicitly every call to avoid state leakage.

| Region | Coordinates / size | Content |
| --- | --- | --- |
| Background | 0, 0, 1080 × 1440 | `bg` fill + 44 px dot grid (`dot` 7.5%) |
| Header logo | x = 72, y = 64; 2 × 2 tiles of 24 px, gap 4 | Lavender / rose / sky / pistachio rounded tiles via `posterTile` |
| Brand text | `叠彩` x = 148 baseline y = 114 (Smiley 60 px); `PASTEL STACK` x = 280 baseline y = 108 (Barlow 800 / 34 px) | Brand |
| Mode pill | right-aligned 1008, width 214, y = 70, height 52, radius 26, fill `ink` | `本局战报` / `历史总览` centered in `bg` |
| Date | right-aligned 1008, baseline y = 156 | `YYYY.MM.DD HH:mm` |
| Divider | y = 176, x 72 → 1008, width 2, `ink` 15% | — |
| Hero deco column | from x = 862, 82 px tiles with 12 px gap; 2 × 4 layout using 6 cells | Lavender / rose / sky / pistachio at 94% opacity; clear of 6+ digit scores (score area ends around x = 700) |
| Hero label | x = 76, baseline y = 238, body 700 / 30 px, `muted` | `本局得分` / `历史最佳` |
| Giant number | x = 68 (shadow +8 / +8), baseline y = 542; size by digits: ≤ 4 → 332, 5 → 272, 6 → 222, ≥ 7 → 178; `accent` offset shadow + `ink` main | Barlow Condensed 800 |
| Subline | x = 74, baseline y = 610, body 600 / 30 px, `inkSoft` | Run: 「difficulty」 + date / time; History: `共完成 N 局 · 累计得分 X 分` |
| Badge pill | y = 574, height 44, radius 22, `butter` fill + `pastelInk` 60% outline; x = subline width + 18, clamped left of the deco column (≤ 844 − width) | Run with a new record → `新纪录`; History with games → `已玩 N 局` |
| Four stat cards | y = 652, height 128, width 222, gap 16, radius 24, `panel` fill + `line` 16% outline | Run: lines / best combo / clear events / time; History: games / total lines / best combo / total time; 14 px dot + 24 px label + 50 px Barlow 700 value |
| Clear heading | left baseline y = 860 (Smiley 38 px); rule text right-aligned baseline y = 856 (body 500 / 24 px) | `消行记录` / `消行分布`; `单行 +10 · 双行 +30 · 三行 +50 · 四行 +70` |
| Four colour chips | y = 886, height 142, width 222, gap 16, radius 24, `pastelInk` 72% outline | Rose / peach / butter / pistachio; tier label top-left, `+10 … +70` top-right, 66 px Barlow 800 count + `次` bottom-left |
| Lower info panel | x = 72, y = 1056, width 936, height 214, radius 28, `panel` + 16% outline | Run: `runVerdict(record)` (quad / triple / 12+ lines / first lines; Smiley 44 px); `难度：X（LATIN） · 该难度历史最佳 N 分`; new-record or game-number note; 2 × 2 sky / lavender / pistachio / rose tiles bottom-right. History: `最近对局` heading + up to three columns (dot, `difficulty · score`, `消除 N 行 · 最高连消 K 行`, date) separated by 13% vertical rules; an empty-state prompt when there are no records |
| Footer | rule y = 1322; left text baseline 1370 (Barlow 700 / 29 px, `inkSoft`); right text baseline 1368 (body 500 / 24 px, `muted`, right-aligned) | `github.com/flyfox-game/tetris.git`; `叠彩 PASTEL STACK · 浏览器离线即玩` |

- Drawing is wrapped in `ctx.save() / restore()` and returns `true`; callers ensure the canvas is 1080 × 1440. Empty history, 5+ digit scores and 0 scores are exercised through the same function in tests, confirming no exception and valid pixels.
- Helpers: `posterDrawLogo / posterDrawHeroDeco / posterTile / posterFillRound / shareRoundRect`; `posterFillRound` draws rounded paths manually and does not rely on `ctx.roundRect`.

### 7.3 Export, Copy and Native Share Flow

- **Save PNG** (`UI.savePoster()`): uses `posterBlob`, awaiting `posterBlobPromise` if needed; when absent it toasts "海报生成失败，请重试" and returns `false`. Filename stamp is `formatDate(Date.now(), false)` without dots: run `pastel-stack-${score}-${stamp}.png`, history `pastel-stack-history-${stamp}.png`. Creates a `blob:` URL, a temporary `<a download>`, appends it, clicks, removes it, revokes after 1.5 s, and toasts "海报已保存为 …". On error it toasts a long-press / right-click hint.
- **Copy text** (`UI.copyShareText()`):
  1. `navigator.clipboard.writeText(text)` succeeds → toast "分享文案已复制", return `true`;
  2. failure or unavailable → a fixed off-screen read-only `textarea`, `select()` + `setSelectionRange(0, len)`, `document.execCommand('copy')`; the temporary node is always removed in `finally`;
  3. still failing → focus and select `#shareText` in the dialog, toast "已选中文案，请按 Ctrl+C 复制", return `false`.
- **Native share** (`UI.nativeShare()`): sets `shareBusy` to prevent re-entry and waits for the poster Blob. If `File`, `navigator.canShare({ files: [file] })` and `navigator.share` are available, it shares `{ title, text, files: [pastel-stack.png] }`. An `AbortError` from file sharing ends silently; other errors fall back to text-only sharing; a non-abort text failure calls `copyShareText()`; `finally` always clears `shareBusy`. Success toasts "已调起系统分享".
- **Theme redraw**: with Share open, `N` still calls `setTheme`, updates `sharePayload.theme`, redraws the preview and regenerates the Blob; the share text is unchanged (it has no theme field).
- **Closing**: `closeShare()` bumps `posterToken`, clears Blob / promise / payload / text, releases `shareBusy`, blurs focus and calls `_syncOverlays()`. If History is still open it focuses the History close button; otherwise it refreshes menu stats. Results, History, starting a new run and going home all stay consistent.
- **Toast**: `showToast(message)` sets `#toast` text and `.is-show`, hiding after 2.4 s; z-index 140 sits above dialogs (80) and results (40).

---

## 8. Storage and Privacy

| Key | Written when | Read when | Content |
| --- | --- | --- | --- |
| `pastel-stack-prefs-v1` | Difficulty select, theme switch, mute toggle, game start | Inline head script (theme only), `UI.init()` | `{ difficulty, theme, muted }`, validated by `normalizePrefs` |
| `pastel-stack-history-v1` | Every `_gameOver` → `saveRunToStorage` | `UI.init()`, `_renderMenu()`, `_renderHistory()`, `Game._gameOver` | `{ version: 1, totals, records }`, validated / repaired by `normalizeHistory` |

- All reads and writes are wrapped in `try/catch`. When `localStorage` throws (private mode / sandbox), `getStorage(storage)` returns `null`, read / write become no-ops and the game continues with in-memory state.
- There are no network requests, analytics or third-party scripts. Posters and share text are generated locally; clipboard and native share are only invoked when the user clicks those buttons.
- History never leaves the browser unless the user chooses to save a PNG, copy text or open the system share sheet.

---

## 9. Automated Tests and Screenshot Tool

### 9.1 Test Harness (`tests/game.test.mjs`)

- Uses only `node:test`, `node:assert/strict`, `node:child_process`, `node:fs`, global `fetch` and `WebSocket`; zero npm dependencies.
- `launchBrowser()` checks `BROWSER_PATH` → Windows Edge → Chrome → common Linux / macOS paths, launches with `--headless=new --disable-gpu --autoplay-policy=no-user-gesture-required --remote-debugging-port=0 --user-data-dir=<temp>`, reads `DevToolsActivePort`, connects to the page target's WebSocket and records `Runtime.exceptionThrown` events in `pageErrors`.
- Helpers: `send`, `evaluate`, `setViewport(width, height, mobile)`, `waitFor`, `waitApp`, `loadFonts` (explicit `document.fonts.load` for the five faces, then `document.fonts.ready`), `navigate`, `reload`, `clearStorageAndReload`, `press` (Enter carries `\r` text so focused buttons activate natively), `hold` (key down, wait, key up), `click` (DOM `.click()`), `state` (calls `window.__STACK__.getState()`).
- `t.after` closes the WebSocket, kills the browser child and removes the temporary profile. Default viewport is 1440 × 900; after fonts load the harness waits 150 ms for layout to settle.
- All 12 subtest groups share one browser page and each starts with `navigate + clearStorageAndReload` as needed for isolation. Group 11 temporarily switches to 1920 × 1080 and 390 × 844, then restores 1440 × 900. The last group asserts `pageErrors` is empty.
- Result: **13 tests passing** (parent + 12 subtests) in about 30 seconds. Coverage is itemised in section 1.3 and in the README's Automated Tests section.

### 9.2 Boundaries Worth Noting

- **Determinism**: shape / colour distributions use an in-page seeded RNG. Clears and failures use `setBoard / setCurrent / setNext / lockNow / finishClear / advance`. The soft-drop test holds the real key for about 260 ms and asserts at least 3 cells (far below the theoretical 48 ms value) for timing headroom.
- **Real audio checks**: beyond `sfxLog` and scene fields, the tests average eight analyser RMS samples (45 ms apart) for playing and paused states, and read `musicBus.gain.value` to verify ducking. A headless browser cannot be listened to, so these are the closest practical checks.
- **Sharing and clipboard**: PNG saving temporarily replaces `HTMLAnchorElement.prototype.click` to capture the filename and `blob:` URL, then `fetch` validates PNG type / size, and an `Image` decodes the Blob to 1080 × 1440. Copying redefines `navigator.clipboard` and `document.execCommand` for the primary and two fallback paths. Native sharing redefines `navigator.share / canShare` to verify the attached file and lock release. Every replacement is restored inside the test or discarded on page reload.
- **Pixel-level sizing checks**: `TILE_RATIO === 1`, `TILE_GAP === 0`; 17 points across a 2 × 4 area of same-colour adjacent blocks (interior, both sides of horizontal / vertical boundaries, corners) must not match the board background and must satisfy the rose channel relationship; measured layouts at 1920 × 1080, 1440 × 900, 1366 × 768, 1024 × 768, 980 × 800, 820 × 1180, 390 × 844 and 360 × 640 assert sizes and no horizontal overflow.
- **Board, Next card and preview-area width checks**: groups 4 and 11 measure `#boardFrame` outer width, `.next-card` outer width, `.next-wrap` outer width and `#boardCanvas` width, asserting board frame outer width = Next card outer width = preview area outer width = board Canvas width (`10 × --cell`); group 4 also checks the preview area's centre matches the card's centre. On phones / 360 × 640 they assert the Next card aligns left and right with the board, is horizontally centred on the board axis, its outer edges coincide with the preview area's outer edges, and the preview area's left and right edges align with the board Canvas; 390 × 844 also asserts `.screen-game` has no vertical scroll (`scrollHeight <= clientHeight + 1`) and the touch buttons lie fully inside the viewport. For 1366 × 768, 1024 × 768, 980 × 800, 820 × 1180 and 360 × 640 a loop verifies frame = card = preview area = Canvas, narrow-screen centring / alignment and no horizontal overflow.
- **Top score bar width checks**: on the 390 × 844 phone the test measures the `.score-card` outer width and edges against the board frame, asserting score bar outer width = Next card = board frame (all 245 px) and left / right alignment with the board; it also walks the bounding boxes of `.hud-card__top`, its children, `.score-value`, `.score-mobile-stats` and its children, asserting every one stays inside the card border (including the bottom edge). The 980 × 800, 820 × 1180 and 360 × 640 loop likewise verifies score bar = board = Next card width, left / right alignment with the board and no text overflow. Measured at 360 × 640 the score bar and board are both 160 px, and even a 4-digit score + 3-digit line count + 99:59 time combination still fits.
- **Alignment and radius checks**: group 11 measures `.keys-card` at 1920 × 1080, 1440 × 900 and in the 1366 × 768 / 1024 × 768 loop, asserting its outer width and left / right edges equal `.next-card`; at 390 × 844, 360 × 640, 980 × 800 and 820 × 1180 it asserts `.touch-controls` width = board width = Next card width, left / right edges aligned with the board, first / last `.touch-btn` outer edges aligned to the board, and buttons never exceeding the board width. Group 1 and group 11 (mobile game screen) each walk `body *`, asserting computed corner radii are only `0px` or `5px`, and sample 17 selectors equal to `5px` with `.diff-summary` top-left `0px`.
- **Line-clear fireworks checks**: group 5 runs four constructed single / double / triple / quad clear cases; after `lockNow()` it reads `game.fireworks` and asserts the burst count is ≥ rows × 2 (three per row for a quad = 12), every `y = row + 0.5` lies on a cleared row, every cleared row is covered, each burst has ≥ 12 sparks and `delay + duration ≤ 0.9 s`; after `advance(420)` settles the clear and the board is checked, a further `advance(600)` asserts `fireworks.length === 0`, confirming the fast fade-out.
- **Bounded waits**: `waitFor` defaults to 8 s; audio state waits up to 5 s; save / copy / native share poll inside the page (≤ 2–4 s) before reading results instead of fixed sleeps, reducing flakiness.

### 9.3 Screenshot Tool (`tools/screenshot.mjs`)

- Shares the same zero-dependency CDP launch approach as the tests but does not import the test file; default viewport 1440 × 900.
- Produces, in order: `square-game-page.png` (menu), `assets/screenshots/day.png` (a colourful mid-game board built with `setBoard`), `night.png` (same position in night mode), `share-poster.png` (exported from the preview canvas via `toDataURL`), `share-modal.png`, `mobile-menu.png` (390 × 844), `mobile-game.png` (390 × 844) and `day-1080p.png` (1920 × 1080, board 470 × 940).
- Uses `window.__STACK__` to set deterministic states (`setGravity(false)`, `setBoard`, `setScore`, `setStats`, `setElapsed`, instantaneous theme switch, `forceGameOver`) without altering product logic; exits non-zero if any page error is collected.
- Screenshots are documentation assets and visual references; they are not part of `node --test` and both tools run independently.

---

## 10. Fonts, Licenses and Design Boundaries

### 10.1 Fonts and Licenses

- Smiley Sans / 得意黑 (Atelier Anchor, SIL OFL 1.1): `assets/fonts/SmileySans-Oblique.ttf.woff2` is the full font (~1.1 MB), embedded as base64 at build time. Titles, poster verdicts and Chinese labels use it. Keeping the full font instead of a subset prevents missing glyphs as test-constructed strings, poster verdicts and future copy change; the cost is a `styles.css` around 1.66 MB, loaded once locally.
- Barlow Condensed (Jeremy Tribby, SIL OFL 1.1): weights 500 / 600 / 700 / 800 (~21 KB each) are embedded for numerals, Latin headings, keycaps and poster numbers; Chinese body text falls back to the system sans stack.
- `assets/fonts/LICENSE.txt` keeps the license and source notice. All other code, visuals, music, SFX and poster text are produced by this project's own sources.

### 10.2 Known Boundaries and Deliberate Simplifications

- **The grid stays 10 × 20**: the sizing change affects visual proportions and layout only; rows / columns were not expanded to 13 × 26. `ROWS / COLS` remain rule constants. Changing grid size later must update `DANGER_ROWS`, spawn positions, test fixtures and documentation together.
- **Viewport constraint**: at 1440 × 900 a 1.3× board cannot fit, so the board uses the height-limited maximum (about 394 × 788), the left column is 302 px, and the right Next card, its preview area, the board frame and the board Canvas are all 394 px. At 1920 × 1080 and above the full 1.3× size is reached (board 470 × 940; Next card / preview area / board frame all 470 px). On narrow screens (≤ 980 px) the score bar, Next card and board stack vertically: the score bar, Next card, preview area, board frame and board Canvas are all `10 × --cell` and aligned left and right (all 245 px at 390 × 844 and all 160 px at 360 × 640), so the board plus touch buttons fit without scrolling; the bottom touch-controls row spans the board width with buttons scaled by `--cell`; the score bar's type scales with `--cell`, with only a ~3 px extreme-case overflow on 320 px-wide phones when a 4-digit score, 3-digit line count and the longest time all appear at once. Desktop 操作 keys card equals the Next card width; every rounded border on the page is 5px; line clears burst into quickly vanishing fireworks. At very short heights (e.g. an 844 × 390 landscape phone) the game area scrolls vertically and the touch buttons sit below the board; the 390 × 844 and 360 × 640 portrait viewports need no vertical scrolling.
- **Audio autoplay**: browser policy means no sound before the first interaction; `audio.started === false`. Tests pass `--autoplay-policy=no-user-gesture-required` so `unlock()` reaches `running` immediately.
- **Rotation feel**: normalised rotation with nine kick offsets instead of a complete SRS table. It covers walls, floors and spawn-area cases; an I piece in extreme stacked notches may kick slightly less permissively than modern SRS.
- **Esc-aborted runs are not recorded**: a deliberate trade-off between requirements 4 and 11. Only failed (top-out / blocked spawn) runs are settled and saved, avoiding leaderboard gaming or half-finished records; the toast states this explicitly.
- **No server**: there is no online leaderboard or cloud sync. Sharing happens through local poster PNGs, text and the native share sheet, with links pointing to the GitHub repository. An online board would need a backend; this project stays backend-free, account-free and dependency-free.
- **Version control and remote**: no Git repository existed during development. After the user's explicit request, `git init` was run in the project folder, the current code was committed and pushed to `https://github.com/flyfox-game/tetris.git` (remote `origin`, branch `main`). Any later commit or push still requires an explicit user request (requirement 13).
