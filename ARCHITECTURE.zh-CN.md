# 叠彩 · PASTEL STACK — 架构设计文档

> 文档版本：1.0  
> 对应代码：`index.html`（375 行）、`styles.css`（2752 行，构建产物）、`game.js`（3775 行，构建产物）；开发源码位于 `src/`（6 个脚本模块合计 3,754 行，外加 2,751 行样式源码，共约 6,505 行）；`tests/game.test.mjs`（1,823 行）、`tools/build.mjs`（54 行）、`tools/screenshot.mjs`（206 行）  
> 语言：简体中文 | [English](./ARCHITECTURE.md)

---

## 1. 概述

### 1.1 项目目标

用纯 HTML、CSS 与原生 JavaScript 实现一个可直接双击 `index.html` 离线运行的**浅色系俄罗斯方块**，并同时满足以下体验与工程目标：

- **完整可玩的核心循环**：主菜单与三档难度 → 开始游戏 → 左右移动、旋转、按住加速下落 → 锁定、消行（1 / 2 / 3 / 4 行分别 +10 / +30 / +50 / +70）、四档不同提示音 → 顶部危险区判负与结算 → 再来一局 / 分享 / 历史 / 返回首页。
- **白昼与黑夜两套完整外观**：页面、菜单、HUD、棋盘 Canvas、弹层与分享海报同步切换；配乐在 104 BPM / 84 BPM 两套编曲之间切换情绪，偏好写入本地。
- **全程可听的程序化音频**：无任何音频文件，背景音乐贯穿菜单、游戏、暂停（压低）与结算；首次交互解锁；四档消行提示音具有独立旋律、音色与时长；提供静音与真实输出电平观测。
- **本地统计与分享闭环**：历史累计统计（不受记录上限影响）+ 最近 30 局记录；本局与历史均可生成 1080 × 1440 海报，保存 PNG、复制文案（含两级回退）与系统分享（含文件分享与回退）。
- **最终尺寸形态**：操作区（棋盘、左侧信息栏与布局最大宽度）在旧版基础上放大 30%；积木恢复原始满格大小并取消格内留白（`TILE_RATIO = 1`、`TILE_GAP = 0`），相邻积木无间隙；棋盘外框外宽 = 「下一个」预览卡片外宽 = 虚线预览区域外宽 = 棋盘 Canvas 宽度（`10 × --cell`），桌面「操作」键位卡与「下一个」卡片同宽对齐，手机端顶部得分条、底部触屏按键区域也与棋盘等宽对齐；**页面所有圆角边框统一为 5px**；每次消行绽放会快速消失的烟花效果。10 × 20 棋盘与全部规则保持不变。
- **零依赖、离线、可验证**：沿用同级 `shooting` 的“原生脚本 + `src/` 编号源码合并 + 字体内嵌 + Node 内置测试驱动本机浏览器”做法；页面仅请求同目录 `styles.css` 与 `game.js`；`window.__STACK__` 暴露调试接口；12 个测试组全部通过。

### 1.2 关键约束与设计取舍

| 约束 | 架构决策 |
| --- | --- |
| 双击 HTML 即可运行，不经过构建工具 | 运行产物为静态文件：`index.html` 仅引用同目录 `styles.css` 与 `game.js`；`game.js` 是经典脚本 + 单一 IIFE，不使用 ES Module。`tools/build.mjs` 只在开发期合并源码，玩游戏不需要 Node.js |
| 零第三方依赖、离线可用 | 不引入游戏引擎、音频文件或位图素材。棋盘与预览由原生 Canvas 2D 绘制，界面与装饰由 CSS 绘制，音乐与音效全部由 Web Audio API 实时合成；唯一外部素材是两套开源字体（得意黑完整字体 + Barlow Condensed 四字重），已 base64 内嵌到 `styles.css`，不存在 `file://` 字体跨域问题 |
| 仿照 `shooting` 的工程组织 | 编号源码 `00-config → 10-audio → 20-game → 30-share → 40-ui → 50-main`、`src/styles.css` 字体占位符、零依赖构建、Node 内置测试 + DevTools 协议驱动无头浏览器、截图目录与中英文文档 |
| 四种经典形状而非七种 | 固定为 `I / O / T / L`，旋转态数量 2 / 1 / 4 / 4，每种旋转态恒为 4 格；O 形不旋转；其他形状旋转时按 9 个墙踢偏移逐级尝试 |
| 难度主要改变节奏与拼图；初始行高统一为 2 行 | 三档难度各自配置起始间隔、最快间隔、软降间隔、每 10 行提速比例与形状权重；`startGarbageRows` 三档均设为 2、`garbageHoles` 均为 2，即无论难度开局都在底部两行各预置 8 格 + 2 孔（共 16 格）；复杂难度权重偏向 T / L，简单难度偏向 I / O |
| 方块颜色随机但必须浅色 | 8 种预设浅色（相对亮度 0.504–0.755）+ 1 种预置灰紫（0.654）；每块从 8 色中随机抽取并避开上一块颜色；测试以 WCAG 相对亮度校验全部大于 0.5 |
| 顶部危险区判负 | 棋盘顶部第 0–1 行为危险区，新方块出生在第 2–3 行。锁定后任意一格落入第 0–1 行，或新方块出生位置与已固定积木重叠即判负；兼顾“到达顶部即失败”的直觉与出生瞬间可玩性 |
| 消行音效必须区分多行 | `LINE_CLEAR_RECIPES` 为 1–4 行分别定义 2 / 3 / 5 / 7 个音符、独立时值、低音层与噪声层；每次调用写入 `sfxLog`，测试同时校验真实消行与直接调用 |
| `Esc` 随时终止退出且与弹层层级不冲突 | 进行中 / 暂停中 `Esc` 立即终止并回主菜单，不写历史；结算界面 `Esc` 回首页；分享 / 历史弹层打开时 `Esc` 先关闭最上层弹层；弹层打开后背景 `inert`，键盘状态处理在弹层分支提前返回 |
| 操作区放大 30%，积木恢复原始大小且无间隙；棋盘、预览卡片与预览区域三者等宽 | 棋盘格距上限 36 → 47 px，左侧信息栏 232 → 302 px，间距 32 → 42 px，布局最大宽度 1120 → 1480 px；积木从试调的 34.2% 小方块改为 `TILE_RATIO = 1` 的整格铺满，靠内描边与斜角区分格位而不留背景缝。棋盘边框改为 `.board-frame::after` 覆盖层贴齐画布内缘绘制（`padding: 0; border: 0`），不再占宽，因此棋盘外框外宽 = 棋盘 Canvas 宽度 = `10 × --cell`。「下一个」卡片同样改为 `padding: 19px 0 0; border: 0`，2 px 墨线描边改由不占布局宽度的 `box-shadow: 0 0 0 2px var(--ink), 6px 6px 0 var(--pop-1)` 外环绘制，卡片外宽 = `10 × --cell`；`.next-wrap` 宽 `100%` 铺满卡片（顶部虚线分隔、底部随卡片圆角裁切），外宽同为 `10 × --cell`，与棋盘外框、棋盘 Canvas 等宽。预览 Canvas 宽 `100%`、高 `4 × --cell`，并在中央 4 × 4 格内按棋盘单格像素绘制，预览方块与棋盘 1:1 等大。桌面右栏宽 `--board-outer = 10 × --cell`；手机端改为纵向三行居中堆叠（紧凑得分条 / 「下一个」卡 / 棋盘），`.col-left, .col-right { width: calc(var(--cell) * 10) }`，得分条、卡片、预览区与棋盘左右对齐；得分条内字号 / 间距随 `--cell` 用 `clamp()` 缩放。视口高度不足时以“可完整显示的最大值”收敛，移动端按屏幕自适应。桌面「操作」键位卡与「下一个」卡片等宽对齐，手机触屏操作区横跨棋盘宽度；页面所有圆角边框统一为 5px；消行时在被消除行上绽放快速消失的烟花 |
| 可测试、可复现 | 所有逻辑、音频记录、界面状态通过 `window.__STACK__` 暴露；测试用固定种子验证随机分布，用 `setBoard / setCurrent / lockNow / finishClear / forceGameOver / advance` 构造确定性场景，并用真实键盘事件验证主流程 |

### 1.3 需求追踪矩阵

| 需求 | 主要实现位置 | 自动化验证（`tests/game.test.mjs`） |
| --- | --- | --- |
| 1. 白天 / 黑夜模式 | `src/00-config.js`（`CANVAS_THEMES`、`mixCanvasTheme`）、`src/styles.css`（主题变量）、`src/40-ui.js`（`setTheme`、`_tickThemeMix`）、`src/10-audio.js`（`setMood`） | 第 2 组：按钮与 `N` 键、`themeMix`、`data-theme`、CSS 变量、`meta theme-color`、背景色、音乐 `mood`、刷新持久化 |
| 2. 无额外依赖，浏览器直接运行 | `index.html`（仅同目录两个资源）、`tools/build.mjs`（字体内嵌）、`styles.css` | 第 1 组：资源条目零外部请求、脚本 / 样式引用清单、字重可加载 |
| 3. 简单 / 中等 / 复杂三档难度 | `DIFFICULTIES`、`getFallInterval`、`pickType`、`createGarbageBoard`、菜单卡片与摘要 | 第 3 组：三档参数单调性、初始行高统一 2 行（各 16 格、每行 2 孔且仅位于第 18–19 行）、权重与 6000 次抽样分布、实际开局格数与 HUD 节奏 |
| 追加：初始时的行高为 2 行 | `DIFFICULTIES[*].startGarbageRows = 2`、`garbageHoles = 2`、`createGarbageBoard`、难度卡片文案与「堆叠」刻度 | 第 3 组：三档难度纯函数棋盘均为 2 行 / 16 格 / 第 18–19 行；简单与复杂卡片说明包含「两行带孔积木」、堆叠刻度点亮 2 格；依次以简单 / 中等 / 复杂开局后实际棋盘格数均为 16 且第 0–17 行为空 |
| 4. `Esc` 随时终止或退出 | `UI._onKeyDown`（playing / paused / gameover / 弹层分支）、`UI.exitToMenu`、`Game.toMenu` | 第 7 组：进行中、暂停中、历史弹层内、暂停弹层「重新开始」；第 10 组：分享弹层逐层关闭 |
| 5. 到达顶部危险区失败 | `DANGER_ROWS = 2`、`SPAWN_Y = 2`、`Game._lockCurrent`、`Game._spawnNext`、`Game.isDanger`、Canvas 危险区绘制 | 第 6 组：锁定触顶 `overReason = 'top'`、出生被挡 `overReason = 'spawn'`、结算与历史写入 |
| 6. 消行计分 10 / 30 / 50 / 70 | `LINE_POINTS`、`scoreForLines`、`Game._applyClear`、HUD 计分表、海报 / 历史分档 | 第 5 组：四种满行局面分别验证精确得分、计数、动画与收束后的棋盘 |
| 7. 四档不同消行提示音 | `LINE_CLEAR_RECIPES`、`AudioEngine.playLineClear`、`Game._applyClear` 调用 | 第 5 组：四类 `lineClear` 记录音符数 2 / 3 / 5 / 7、点数、标签、音符序列两两不同；第 8 组：直接调用四档配方 |
| 8. 全程背景音乐 | `AudioEngine`（`unlock`、`_scheduler`、`_scheduleStep`、`setScene`、`setMood`、`setMuted`） | 第 8 组：真实输出电平、调度步数持续增长、暂停压低与仍出声、结算 / 菜单持续、静音时调度不中断 |
| 10. GitHub 链接指向 `https://github.com/flyfox-game/tetris.git` | 顶栏 `.github-link`、菜单底栏链接、`GITHUB_URL / SITE_URL`、分享文案与海报页脚 | 第 1 组：顶栏与底栏链接的 `href / target / rel / aria / title / 图标 / 尺寸`；第 10 组：分享文案包含该地址 |
| 11. 统计与分享历史记录 | `recordRun / normalizeHistory / saveRunToStorage`、历史弹层、`buildShareText`、`renderSharePoster`、`UI.openShare / copyShareText / savePoster / nativeShare` | 第 9 组：累计、排序、新纪录、展示、持久化、30 条上限、脏数据；第 10 组：本局 / 历史分享、PNG 导出、复制回退、系统分享与 Esc 层级 |
| 12. 中英文设计文档与说明文档 | `README.md`、`README.en.md`、`ARCHITECTURE.zh-CN.md`、`ARCHITECTURE.md`、`assets/screenshots/` | `tools/screenshot.mjs` 生成配图；文档逐条对照实现与测试 |
| 13. 不主动提交并推送代码（除非用户手工要求） | 开发期间未执行 Git 操作；收到用户明确指令后初始化仓库、提交当前代码并推送到 `https://github.com/flyfox-game/tetris.git` | 按用户指令执行 `git init / add / commit / push`，并核对远程分支 |
| 14. 四种形状 + 难度相关随机 + 浅色随机颜色 | `SHAPES`、`TYPE_ORDER`、`DIFFICULTIES[*].weights`、`pickType`、`pickPastelColor`、`createPiece` | 第 3 组：形状 / 旋转态 / 格数、权重合计、抽样分布、8 种浅色覆盖与亮度、`avoidColor` 下的颜色集合校验 |
| 15. 右侧下一个方块预览 | `Game.next`、`UI._renderNext`、`.next-card`、`.next-wrap`、`#nextName`、`100% × 4 × --cell` 的 `#nextCanvas` | 第 4 组：面板位于棋盘右侧、Canvas 非空并绘制出下一个积木颜色、文字提示形状与颜色；「下一个」卡片外宽 = 预览区域外宽 = 棋盘外框宽度 = 棋盘 Canvas 宽度；预览每格 CSS 尺寸与内部像素均等于棋盘单格，L 形紫色像素包围盒约为棋盘 3 格宽 × 2 格高；落定后原 `next` 登场并补生成 |
| 16. 左右键移动，空格 / Enter 旋转 | `Game.move`、`Game.rotate`、`rotatePiece`、`ROTATION_KICKS`、`UI._onKeyDown` | 第 3 组：旋转 / 墙踢纯函数；第 4 组：真实 `ArrowLeft / ArrowRight / Space / Enter` 按键与音效记录 |
| 17. 下键加速下落 | `getFallInterval(..., softDrop)`、`Game.setSoftDrop`、`_onKeyDown / _onKeyUp`、触屏 `down` 键 | 第 3 组：软降间隔；第 4 组：真实按住 `↓` 260 ms 至少下落 3 格且松开停止；第 11 组：触屏按住 / 松开 |
| 追加：操作区 +30%、积木原始大小且无间隙 | `.game-layout --cell` 公式、`.game-layout` 列宽 / 间距 / 最大宽度、`TILE_RATIO = 1`、`TILE_GAP = 0`、`getTileBox`、`drawPastelTile` | 第 11 组：`TILE_RATIO / TILE_GAP`、17 点像素级无间隙采样、1920 × 1080 下 470 × 940 棋盘与 302 px 侧栏、1440 × 900 自适应、390 × 844 手机完整流程 |
| 追加：顶部 / 右侧「下一个」预览的方块与棋盘等大 | `.game-layout --cell`、`#nextCanvas { width: 100%; height: calc(var(--cell) * 4) }`、`.next-wrap { width: 100% }`、`_renderNext()` 使用 `boardCanvas.width / COLS` 作为格距并在中央 4 × 4 格绘制 | 第 4 组与第 11 组：桌面 1440 × 900、1920 × 1080 与手机 390 × 844 下预览画布为宽画布（宽 100%、高 4 × --cell），每格 CSS 尺寸与内部像素均等于棋盘单格（39.4 / 47 / 24.5 px）；L 形实际绘制包围盒约等于棋盘 3 格 × 2 格；手机端预览卡片位于顶部且与棋盘、触屏键一起完整显示在首屏内 |
| 追加：棋盘宽度与顶部「下一个」预览区域一致（预览区 = 棋盘） | `.board-frame { padding: 0; border: 0; border-radius: 16px }` 与 `.board-frame::after { inset: 0; border: 2px solid var(--frame-edge); border-radius: inherit }` 覆盖层边框、`.game-layout --board-outer: calc(var(--cell) * 10)` 右列、`.next-wrap { width: 100% }` 等 | 第 4 组与第 11 组：桌面 1440 × 900 下棋盘外框 = 预览区域 = 棋盘 Canvas 394 px；1920 × 1080 下 470 px；手机 390 × 844 下 245 px 且左右对齐；1366 × 768（328 px）、1024 × 768（240 px）、980 × 800（219.2 px）、820 × 1180（360 px）、360 × 640（160 px）同样满足外框 = 预览区 = Canvas 且无横向溢出 |
| 追加：「下一个」预览卡片宽度与棋盘一致（卡片 = 预览区 = 棋盘） | `.game-layout --board-outer: calc(var(--cell) * 10)`、`.col-right .next-card { box-shadow: 0 0 0 2px var(--ink), 6px 6px 0 var(--pop-1) }`、`.next-card { padding: 19px 0 0; border: 0; border-radius: 26px; overflow: hidden }`、`.next-wrap { width: 100%; margin: 12px 0 0; padding: 6px 4px 8px; border: 0; border-top: 1.5px dashed var(--line-strong); border-radius: 0 }`、窄桌面 `.col-right .next-card { padding: 16px 0 0 }`、手机端 `.col-right { width: calc(var(--cell) * 10) }` 与 `.col-right .next-card { padding: 7px 0 0; box-shadow: 0 0 0 2px var(--ink), 3px 3px 0 var(--pop-1) }`、`.next-wrap { margin: 5px 0 0; padding: 2px 2px 4px }` | 第 4 组与第 11 组：桌面 1440 × 900 下「下一个」卡片 = 预览区域 = 棋盘外框 = 棋盘 Canvas 394 px（预览画布 386 × 157.6）；1920 × 1080 下同为 470 px（画布 462 × 188）；1366 × 768 下 328 px（画布 320 × 131.2）；1024 × 768 下 240 px（画布 232 × 96）；手机 390 × 844 下卡片 = 预览区域 = 棋盘 = 245 px 且与棋盘左右对齐（画布 241 × 98）；360 × 640 下 160 px；所有视口均校验卡片 = 预览区 = 棋盘且无横向溢出 |
| 追加：手机端顶部得分条宽度与棋盘一致（得分条 = 棋盘） | `.col-left, .col-right { width: calc(var(--cell) * 10); align-items: stretch }`；移动端 `.score-card` 的 `column-gap` / `padding`、`.hud-card__top` 字号与间距、`.diff-badge` 高度 / 内边距 / 字号、`.score-value` 的 `min-width` / 字号、`.score-mobile-stats` 与 `b` 的字号 / 间距 / 外边距全部改为基于 `--cell` 的 `clamp()`；≤ 640 px 的 `.score-card` 内边距与分数 `clamp(24px, calc(var(--cell) * 1.63), 40px)` 同样随格距缩放 | 第 11 组：390 × 844 下顶部得分条外宽 = 「下一个」卡片 = 棋盘外框 = 245 px，与棋盘左右对齐，得分条内文字与徽标全部落在卡片边框内；360 × 640（160 px）、980 × 800（219.2 px）、820 × 1180（360 px）循环同样校验得分条 = 棋盘宽度 = 「下一个」卡片宽度、与棋盘左右对齐且无文字溢出 |
| 追加：「下一个」区域与操作按钮区域宽度对齐 | `.col-right .keys-card { width: 100%; align-self: stretch }`（桌面「操作」键位卡与「下一个」卡片同宽同列对齐）；`.touch-controls { width: 100%; justify-content: space-between; gap: 0 }` + `.touch-btn` 宽 `clamp(32px, --cell × 2.04, 52px)`、高 `clamp(34px, --cell × 1.96, 48px)` + ≤ 640 px 宽上限 50 px、高上限 44 px | 第 11 组：1920 × 1080 / 1440 × 900 下键位卡外宽与左右边缘 = 「下一个」卡片（470 / 394 px）；1366 × 768、1024 × 768 循环同样校验；手机 390 × 844 触屏操作区宽 = 棋盘 = 245 px、首尾按钮外缘与棋盘左右对齐（按钮 50 × 44 px × 4）；360 × 640、980 × 800、820 × 1180 循环同样校验操作区 = 棋盘宽度且对齐 |
| 追加：页面所有圆角边框统一为 5px | `src/styles.css` 全部 63 处 `border-radius` 声明：60 处写为 `5px`（卡片、菜单面板、按钮、主题切换、徽标、键帽、`kbd`、棋盘外框 / 画布、预览卡片 / 画布、触屏键、弹层、统计格、历史行、分享文案框、提示条、背景装饰块等均含在内），`.diff-summary` 为 `0 5px 5px 0`，`.board-frame::after` 为 `inherit`，`.next-wrap` 为 `0`（底部由卡片 `overflow: hidden` 按 5px 裁切） | 第 1 组：遍历 `body *` 全部元素（含隐藏界面与弹层）的计算四角圆角，断言只允许 `0px` 或 `5px`（违例列表为空）；并抽样断言 `.menu-panel / .diff-card / .btn / .theme-switch / .github-link / .hud-card / .next-card / .key-list kbd / .touch-btn / .board-frame / #boardCanvas / #nextCanvas / .board-top-tag / .diff-badge / .overlay-card / .modal-panel / #shareText` 均为 `5px`，`.diff-summary` 左上为 `0px`；第 11 组手机游戏界面再次全量扫描 |
| 追加：消行烟花效果 | `FIREWORK_COLORS`、`Game.fireworks`、`_emitFireworks`、`_updateFx` 推进与过期过滤、`_renderBoard` 烟花绘制、`clearFx()` 清除 | 第 5 组：单 / 双 / 三 / 四行消行后分别生成 ≥ 2 / 4 / 6 / 12 发烟花且全部位于被消除的行上（覆盖每个被消除行），每发 12 颗以上火花、`delay + duration ≤ 0.9 s`；`advance(420)` 收束后再 `advance(600)` 断言 `fireworks.length === 0`（快速消失）；`assets/screenshots/fireworks-quad.png`（四行连消绽放瞬间）与临时 CDP 截图确认白天 / 黑夜 / 手机上的升空拖尾、放射火花与光环观感 |

---

## 2. 总体架构

### 2.1 分层视图

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                         浏览器运行时（file:// 或静态服务器）                   │
│                                                                              │
│  index.html（语义骨架：顶栏 / 主菜单 / 游戏 HUD / Canvas / 暂停 / 结算 /       │
│              历史弹层 / 分享弹层 / Toast）                                     │
│      │ DOM 事件（click / pointerdown / keydown / keyup / visibilitychange）   │
│      ▼                                                                       │
│  styles.css（主题变量 + 版式 + 响应式 + 动画 + 内嵌 5 个字体）                  │
│      ▲ class / hidden / inert / dataset / textContent                        │
│      │                                                                       │
│  src/40-ui.js — UI 控制器                                                    │
│      │ 调用游戏 / 音频动作                ▲ 回调（onGameOver / onScore）       │
│      ▼                                   │                                   │
│  src/20-game.js — Game（状态机 / 下落 / 旋转 / 锁定 / 消行 / 计分 / 判负 /     │
│                         粒子与浮字状态 / 历史落盘）                            │
│      │                     │                         │                       │
│      ▼                     ▼                         ▼                       │
│  src/00-config.js    src/10-audio.js          src/30-share.js               │
│  纯规则 / 常量 /      AudioEngine（配乐 /      分享文案 / 1080×1440 海报     │
│  历史模型 / 存储      回声 / 音效 / sfxLog）     Canvas 绘制                   │
│      │                                                                       │
│      ▼                                                                       │
│  Canvas 2D（棋盘 + 下一个预览）      DOM / CSS（菜单、HUD、弹层、海报预览）      │
│                                                                              │
│  src/50-main.js — 组装对象、requestAnimationFrame 主循环、window.__STACK__     │
└──────────────────────────────────────────────────────────────────────────────┘
```

与 `shooting` 的软件 3D 渲染不同，本项目画面层较薄：棋盘与预览是两块独立 Canvas；主菜单、HUD、弹层、Toast 与背景装饰都是 DOM + CSS。`40-ui.js` 因此同时承担“Canvas 渲染器”和“DOM 控制器”的职责，避免为小规模绘制再拆分层。

### 2.2 每帧运行时序

```text
requestAnimationFrame(now)
  │  dt = clamp((now - last) / 1000, 0, 0.1)
  ▼
UI.tick(dt)
  ├─ _tickThemeMix(dt)
  │    以 dt / 0.42 的速度把 themeMix 推向 0（day）或 1（night）
  ├─ Game.update(dt)
  │    time += dt（动画时钟，暂停 / 结算也推进）
  │    state !== 'playing' → 直接返回
  │    elapsedMs += dt × 1000
  │    _updateFx(dt)：粒子（重力 / 旋转 / 寿命）、得分浮字与消行烟花（快速淡出）
  │    clearing 存在 → clearing.t -= dt；≤ 0 时 _finishClear() 并返回
  │    autoGravity 为真且有 current / next：
  │      interval = getFallInterval(difficulty, stats.lines, softDrop) / 1000
  │      dropAcc += dt；while dropAcc ≥ interval（最多 18 步）：
  │        可下落 → current.y++；否则 _lockCurrent() 并跳出
  └─ 若分享弹层未打开：renderCanvases()
       ├─ _renderBoard(mixCanvasTheme(themeMix))：危险区 / 网格 / 幽灵 / 固定块 / 当前块 / 消行闪光 / 粒子 / 烟花 / 浮字
       └─ _renderNext(mixCanvasTheme(themeMix))：点阵底 + 下一个方块（满格无间隙积木）
     syncHud()：得分 / 难度 / 节奏 / 最高连消 / 行数 / 连消次数 / 用时 / 下一个名称 / 危险告警
```

- 游戏状态为 `paused` 或 `gameover` 时 `Game.update` 只推进 `time`，不计时、不下落；`themeMix` 仍会推进，因此暂停或结算界面切换昼夜同样平滑。
- 渲染每帧重绘（棋盘最多 200 格），实现简单且能让粒子、浮字、消行横扫与主题插值自然动画；DOM HUD 以 `textContent` / `classList` 同步，现代桌面浏览器开销可忽略。

### 2.3 模块职责与依赖

| 顺序 | 源文件 | 行数 | 同一 IIFE 作用域内对外暴露 | 职责与依赖 |
| --- | --- | --- | --- | --- |
| 00 | `src/00-config.js` | 716 | 常量、`SHAPES`、`PASTEL_COLORS`、`DIFFICULTIES`、`LINE_POINTS`、`CANVAS_THEMES`、纯函数、历史模型、存储函数 | 无 DOM / Canvas / Web Audio 依赖。全项目数值与公式的唯一事实来源；`colorLuminance / mixHex / hexA / formatDuration / formatDate / loadPrefs / savePrefs / loadHistory / saveHistory / recordRun / saveRunToStorage` 均在此定义 |
| 10 | `src/10-audio.js` | 614 | `MUSIC_SONGS`、`LINE_CLEAR_RECIPES`、`AudioEngine` | 仅依赖浏览器 Web Audio API。合成原语、音序器、回声网络、配乐编曲、全部音效与 `sfxLog` |
| 20 | `src/20-game.js` | 415 | `Game` | 依赖 `00-config` 的纯规则与 `10-audio` 接口。状态机、下落、输入动作、锁定 / 消行 / 判负、历史写入、特效状态 |
| 30 | `src/30-share.js` | 393 | `SHARE_CARD`、`SHARE_PALETTES`、`buildShareText`、`renderSharePoster`、`posterTile` 等 | 依赖 `00-config` 的难度、计分、时间格式与 `GITHUB_URL`。负责本局 / 历史分享文案与 1080 × 1440 海报布局 |
| 40 | `src/40-ui.js` | 1,379 | `TILE_RATIO`、`TILE_GAP`、`getTileBox`、`drawPastelTile`、`UI` | 依赖 DOM、Canvas 2D、`Game` / `AudioEngine` 接口与 `30-share`。输入、焦点、主题、Canvas 渲染、弹层、历史与分享交互 |
| 50 | `src/50-main.js` | 237 | 启动 IIFE、`window.__STACK__` | 组装对象、启动 RAF 主循环、注册调试 / 验收辅助函数 |
| 样式 | `src/styles.css` | 2,751 | — | 设计令牌、双主题变量、布局、组件、弹层、响应式、动效、字体声明与占位符 |

### 2.4 源码合并与交付产物

```text
src/00-config.js ─┐
src/10-audio.js  ─┤
src/20-game.js   ─┼── tools/build.mjs（仅 Node 内置 fs / path / url）──► game.js（约 125 KB，经典脚本 + IIFE）
src/30-share.js  ─┤
src/40-ui.js     ─┤   src/styles.css + assets/fonts/*.woff2 ─────────► styles.css（约 1.66 MB，字体 base64）
src/50-main.js   ─┘
```

- 构建脚本读取 `src/` 中匹配 `/^\d+-.*\.js$/` 的文件并按名称排序，各自去掉首尾空白后以 `/* ───── 文件名 ───── */` 注释分隔，外层包成 `(function () { 'use strict'; … })();` 并写入说明性 banner。
- `src/styles.css` 中的五个字体占位符（`__FONT_SMILEY__`、`__FONT_BARLOW_500__` … `__FONT_BARLOW_800__`）分别替换为对应 woff2 的 `data:font/woff2;base64,…`。
- 构建不引入哈希、压缩或 sourcemap；产物直接提交为可运行文件，测试打开 `file://…/index.html` 即验证最终产物而非源码片段。

### 2.5 坐标、单位与时间约定

- **棋盘坐标**：`x ∈ [0, 9]` 自左向右，`y ∈ [0, 19]` 自上向下；`(0, 0)` 为左上角。`DANGER_ROWS = 2`、`SPAWN_Y = 2`。每个方块由 `{ type, rot, x, y, color }` 描述，`x / y` 是该旋转态归一化矩阵左上角在棋盘中的位置。
- **时间**：`Game.time` 为持续动画时钟；`Game.elapsedMs` 仅在 `state === 'playing'` 且未暂停时累加，包括 260 ms 消行动画；`dt` 在主循环与 `Game.update` 中各钳制一次（最后以 `Game.update` 的 `clamp(dt, 0, 0.1)` 为准）。历史中的 `durationMs` 取整毫秒。
- **像素**：Canvas 以设备像素工作：`canvas.width = round(clientWidth × min(devicePixelRatio, 2))`，绘制时用 `w / COLS`、`h / ROWS` 得到每格像素，因此 CSS 尺寸变化后自动清晰；无需 `ctx.scale`。
- **单位**：下落间隔、软降间隔、消行动画以毫秒计；时长显示 `mm:ss`（超过 99 分钟时分钟位自然变宽）；相对亮度采用 WCAG 2 公式；分数、行数、次数均为非负整数。

---

## 3. 配置与纯规则系统（`src/00-config.js`）

### 3.1 核心常量

| 分组 | 常量 | 值 | 含义 |
| --- | --- | --- | --- |
| 棋盘 | `COLS` / `ROWS` | 10 / 20 | 列数 / 行数 |
| 危险区 | `DANGER_ROWS` / `SPAWN_Y` | 2 / 2 | 顶部 2 行为危险区；新方块在第 2–3 行出生 |
| 动画 | `CLEAR_MS` | 260 | 消行闪光 / 收束时长（ms） |
| 记录 | `MAX_RECORDS` | 30 | 本地保留最近对局条数；累计 `totals` 不受限 |
| 特效 | `MAX_FX_PARTICLES` | 320 | 粒子池上限，超出时丢弃最旧粒子 |
| 形状 | `TYPE_ORDER` | `['I', 'O', 'T', 'L']` | 形状遍历 / 权重累加顺序 |
| 难度 | `DIFFICULTY_ORDER` | `['easy', 'medium', 'hard']` | 菜单与统计顺序 |
| 计分 | `LINE_POINTS` | `[0, 10, 30, 50, 70]` | 同时消除 1–4 行得分 |
| 标签 | `CLEAR_LABELS` / `CLEAR_COLORS` | `['', '单行', '双行', '三行', '四行']` / 透明 + 绿 / 蓝 / 紫 / 橙 | 浮字、结算、海报与历史色块 |
| 烟花 | `FIREWORK_COLORS` | `['#FF6FA5', '#FFB03A', '#FFD93D', '#4FD6A3', '#49BDF5', '#A98BFF', '#FF8A65']` | 消行烟花主色（高饱和，白天 / 黑夜棋盘均醒目）；辅色取自被消除积木的浅色 |
| 资源 | `GITHUB_URL` / `SITE_URL` | `https://github.com/flyfox-game/tetris.git` | 页面链接、分享文案、海报页脚 |
| 存储 | `PREFS_KEY` / `HISTORY_KEY` | `pastel-stack-prefs-v1` / `pastel-stack-history-v1` | `localStorage` 键名 |

绘制相关的两个常量位于 `src/40-ui.js` 并在调试接口中暴露：`TILE_RATIO = 1`、`TILE_GAP = 0`（满格、无间隙积木）。

### 3.2 三档难度配置 `DIFFICULTIES`

| 字段 | 简单 `easy` | 中等 `medium` | 复杂 `hard` | 含义 |
| --- | --- | --- | --- | --- |
| `name` / `latin` | 简单 / EASY | 中等 / MEDIUM | 复杂 / COMPLEX | 界面显示名 |
| `fallMs` | 900 | 620 | 400 | 0 行时每格下落毫秒数 |
| `minFallMs` | 320 | 190 | 100 | 提速下限 |
| `softDropMs` | 70 | 48 | 32 | 按住 ↓ 的基准间隔（实际还受 `normal × 0.3` 限制） |
| `rampPer10Lines` | 0.035 | 0.05 | 0.065 | 每累计消除 10 行后的速度衰减比例 |
| `startGarbageRows` | 2 | 2 | 2 | 开局预置积木行数（初始行高统一为 2 行） |
| `garbageHoles` | 2 | 2 | 2 | 每行随机孔数（每行 8 格积木 + 2 孔，共 16 格） |
| `weights`（I / O / T / L） | 0.30 / 0.30 / 0.20 / 0.20 | 0.25 / 0.25 / 0.25 / 0.25 | 0.20 / 0.15 / 0.30 / 0.35 | 形状抽取概率 |
| `bars` | 1 / 1 / 1 | 2 / 2 / 2 | 3 / 3 / 3 | 文档字段（菜单卡片三行刻度在 HTML 中静态渲染） |
| `desc` / `summary` | 见 `src/00-config.js` | 同左 | 同左 | 难度卡片与摘要文案 |

### 3.3 下落节奏公式

```js
function getFallInterval(difficultyId, lines, softDrop) {
  const d = getDifficulty(difficultyId);
  const steps = Math.floor(Math.max(0, Number(lines) || 0) / 10);
  const normal = Math.max(d.minFallMs, d.fallMs * Math.pow(1 - d.rampPer10Lines, steps));
  if (!softDrop) return Math.round(normal);
  return Math.max(20, Math.round(Math.min(d.softDropMs, normal * 0.3)));
}
```

- 正常节奏只取决于难度与累计消行数，不受分数影响（与 `shooting` 的分数驱动威胁不同，方块游戏用行数驱动提速更自然）。
- 软降间隔取 `softDropMs` 与当前正常间隔 30% 的较小值，并保证不低于 20 ms；以中等难度为例：0 行时 620 → 48 ms，最快 190 ms 时仍为 48 ms；简单难度 900 → 70 ms；复杂难度 400 → 32 ms，触底 100 ms 时为 30 ms。
- `Game.update` 以 `dropAcc` 累加并按当前间隔循环消耗；单帧最多执行 18 步（`dt ≤ 0.1 s`、最小 20 ms 时最多 5 步，18 为防御上限）。切到暂停时 `dropAcc` 不动，恢复时清零；新方块出生 / 锁定后 `dropAcc = 0`。

### 3.4 形状、旋转与墙踢

- `SHAPES[type].rotations` 直接存归一化矩阵；出生旋转态为 `rot = 0`，`x = floor((COLS - width) / 2)`，`y = SPAWN_Y = 2`：
  - `I`：横放 `4×1`，出生 `x = 3`；旋转态 1 为竖放 `1×4`。
  - `O`：`2×2`，出生 `x = 4`；仅 1 个旋转态。
  - `T`：`3×2`（`111 / 010`）及顺时针三个方向，出生 `x = 3`。
  - `L`：`3×2`（`111 / 100`）及顺时针三个方向，出生 `x = 3`。
- `applyRotation(piece, dir = 1)` 只计算旋转态编号，不改坐标；`rotatePiece(board, piece, dir)` 依次尝试 `ROTATION_KICKS`（`(0,0)`、左右 1 格、左右 2 格、上 1 格、上 1 格并左右 1 格、上 2 格），返回第一个不碰撞的方块或 `null`。
- `collides(board, piece)` 检查所有格：`x < 0 || x >= 10 || y < 0 || y >= 20` 或 `board[y][x]` 非空即碰撞。因此任何方块都不会进入负坐标；`y < DANGER_ROWS` 在出生时不会出现，但墙踢上移或堆叠变高后可以进入危险区，随后在锁定时判负。
- `getGhostY(board, piece)` 从当前 `y` 起逐格尝试 `y + 1`，直到碰撞；`getPieceCells(piece)` 供碰撞、渲染、判定与调试共用。
- 旋转采用“归一化矩阵 + 左上角位置不变 + 墙踢”的简化 SRS 思路（无踢墙表偏移表，但 9 个候选偏移覆盖贴墙、贴地与贴堆叠情形），T / L 的视觉旋转中心与常见手感一致，I 形贴左墙旋转会被踢到 `x = 1` 或右侧对应列。

### 3.5 随机生成与浅色

- **形状**：`pickType(difficultyId, rng)` 按 `TYPE_ORDER` 累加权重，取 `roll = clamp(rng(), 0, 0.999999999)` 落入的区间；权重和恒为 1，末尾兜底返回 `'L'`。测试中固定种子各抽 6000 次，简单 T+L 约 40%，复杂 T+L 约 65%。
- **颜色**：`pickPastelColor(rng, avoidColor)` 从 `PASTEL_COLORS` 8 色中排除 `avoidColor` 后均匀抽 1 色；`createPiece(type, rng, avoidColor)` 同时生成类型、旋转态、出生坐标与颜色。实际游戏在 `Game._spawnNext` 中把当前 `incoming.color` 作为下一块的 `avoidColor`，因此不会出现连续两块完全同色。
- **颜色集合**：`#FFB3C1` 0.574、`#FFD0A8` 0.692、`#F6E27F` 0.755、`#B8E6B0` 0.699、`#9FE1E0` 0.666、`#A9C8F5` 0.563、`#C5B3F0` 0.504、`#F3B8E6` 0.590；预置积木 `GARBAGE_COLOR = '#D6D1E2'` 0.654。`colorLuminance(hex)` 将 sRGB 线性化后按 0.2126 / 0.7152 / 0.0722 加权。
- **随机源**：`Game.rng` 默认 `Math.random`，测试与调试可通过 `setRng(fn)` 替换；`createGarbageBoard`、`pickType`、`createPiece` 均接受 `rng` 参数，保证纯函数可复现。

### 3.6 棋盘与开局预置

- `createEmptyBoard()` 返回 20 × 10 的 `null` 矩阵；格子值为 `null` 或积木颜色字符串（预置积木为 `GARBAGE_COLOR`）。
- `createGarbageBoard(difficultyId, rng)`：
  1. 取 `count = min(18, startGarbageRows)`；当前三档均为 2，因此始终占据 `r = 19` 与 `r = 18` 两行（初始行高 2 行），从底行向上放置；
  2. 每行用 Fisher–Yates（`shuffled(0..9, rng)`）取前 `holes = 2` 列作为孔；
  3. 其余 8 列填 `GARBAGE_COLOR`，三档开局均为 16 格预置积木、第 0–17 行为空。
  预置积木行不含满行，不会在开局产生免费消行；函数仍保留通用分支，若未来某难度把 `startGarbageRows` 设为 0 则直接返回空棋盘。
- 消行：`findFullRows(board)` 从左到右扫描 10 列；`clearRowsFromBoard(board, rows)` 返回新棋盘，删除指定行并把上方行整体下移、顶部补空行（不修改入参）。
- 状态辅助：`getTopRow(board, current)` 返回已固定积木与活动方块 `current.y` 的最小行号；`isDangerState` 在最高行 ≤ `DANGER_ROWS + 2 = 4` 时为真，用于边框脉冲与危险区标签放大告警（不同于失败判定）。

### 3.7 历史数据模型与容错

**纯函数链路**：

```text
recordRun(history, run, rng?)
  base      = normalizeHistory(history)
  difficulty= 合法难度 id（非法回退 medium）
  singles/doubles/triples/tetrises = 非负整数
  clearEvents = max(run.clearEvents, 四档次数之和)
  lines       = max(run.lines, singles + 2×doubles + 3×triples + 4×tetrises)
  maxCombo    = max(run.maxCombo, 出现过的最高档位)
  durationMs  = 非负整数
  date        = run.date || Date.now()
  prevBest    = base.totals.byDifficulty[difficulty].bestScore
  newBest     = score > 0 && score > prevBest
  record      = { id, score, difficulty, lines, clearEvents, singles, doubles, triples,
                  tetrises, maxCombo, durationMs, date, newBest }
  totals      += 本局各项；byDifficulty[difficulty] 的 games / lines / bestScore 同步更新
  records     = [record, ...base.records].slice(0, 30)
  → { history, record, newBest, prevBest }
```

- `saveRunToStorage(run, storage)` 读取 `HISTORY_KEY` → `recordRun` → 写回；`Game._gameOver` 在调用失败时退化为对空历史做内存 `recordRun`，不会阻塞结算。
- `normalizeRecord(raw)`：要求对象、合法 `difficulty`、`date > 0`；其余数值经 `toNonNegInt`（非有限数回退 0，负数 / 小数取整）；`maxCombo` 至少等于四档统计中出现的最高档。`id` 缺失时由 `date + score + lines` 组成。
- `normalizeTotals(raw)`：11 个 `totals` 数值字段与三个难度子对象逐项取非负整数；`byDifficulty` 缺失时补零。
- `normalizeHistory(raw)`：
  - 非对象 → 空历史；`records` 非数组 → `[]`；逐条 `normalizeRecord` 后按 `date` 降序，截断到 30 条；
  - `raw.totals` 存在：规范化后，把 `games === 0` 的难度子项 `bestScore / lines` 清零，避免脏数据残留；
  - `raw.totals` 不存在但存在记录：从记录推导完整 `totals`；
  - 最后逐条记录把对应难度 `bestScore` 与全局 `bestScore` 至少抬到记录分数，保证展示一致（“该难度最佳”仍作为新纪录的严格比较基准）。
- `loadHistory(storage)`：JSON 解析失败返回 `null` → 空历史；`saveHistory` 用 `try/catch` 吞掉配额 / 隐私模式异常。`storage` 参数便于纯函数测试，不传时退化为 `localStorage`。

---

## 4. 游戏核心（`src/20-game.js`）

### 4.1 状态机

```text
                    ┌──────────────────────────────┐
                    │            menu              │◄──────────── 终止退出（Esc / 品牌 / 退出按钮）
                    └──────────────┬───────────────┘
                       Enter / 开始游戏
                                ▼
        P / 按钮 / 切后台      ┌─────────┐   P / Enter / 按钮
        ┌─────────────────────►│ paused  ├─────────────────────┐
        │                      └────┬────┘                     │
        │        Esc / 终止退出      │ 重新开始 → start()        ▼
        │                           └──────────────────► menu  │
        ▼                                                   │
   ┌─────────┐  锁定触顶 / 出生被挡   ┌──────────┐             │
   │ playing ├─────────────────────►│ gameover │             │
   └────┬────┘                      └────┬─────┘             │
        │ 重新开始 / 开始游戏                │ Enter / 再来一局    │
        └──────────────────────────────────┴────────► playing  │
                                           Esc / 返回首页 ────► menu
```

| 状态 | `time` | `elapsedMs` | 下落 / 消行动画 | 音频场景 | 界面 |
| --- | --- | --- | --- | --- | --- |
| `menu` | 推进 | 0 | 无 | `menu`（0.90） | 主菜单；`screenGame` 隐藏 |
| `playing` | 推进 | 推进 | 运行 | `playing`（1.00） | 游戏布局；暂停按钮显示；历史按钮隐藏 |
| `paused` | 推进 | 冻结 | 冻结（`clearing.t` 不递减） | `paused`（0.22） | 暂停弹层；可叠加历史弹层 |
| `gameover` | 推进 | 冻结 | 冻结 | `gameover`（0.72） | 结算弹层；可叠加历史 / 分享弹层 |

弹层标志 `UI.overlay = { history, share }` 不在 `Game` 状态机内；`UI._syncOverlays()` 根据 `(game.state, overlay.history, overlay.share)` 统一计算各界面与弹层的 `hidden`、`inert` 和 `#app.dataset.overlay`。

### 4.2 流程入口

- **`start(difficultyId)`**：规范难度 → `board = createGarbageBoard(id, rng)` → 清零 `score / stats / elapsedMs / dropAcc / clearing / autoGravity / particles / popups / fireworks / lastSummary / overReason` → 生成 `current` 与 `next`（`next` 避开 `current.color`）→ `state = 'playing'` → `audio.setScene('playing')` → `audio.playStart()`。
- **`toMenu(options)`**：记录是否从 `playing / paused` 退出；重置为 `menu`、清空棋盘 / 方块 / 特效 / 统计并保留 `difficulty`；`audio.setScene('menu')`；根据 `options.sound` 播放 `playExit`（`'exit'`）或 `playClick`（`'click'`）。
- **`setPaused(paused)`**：仅在 `playing ↔ paused` 间切换；暂停时取消软降并 `setScene('paused')`；恢复时 `dropAcc = 0`、`setScene('playing')`。
- **`setSoftDrop(on)`**：仅在 `playing` 时生效；触屏松键、暂停、游戏结束、窗口失焦都会清零。
- **`UI.startGame(difficultyId)`**：关闭全部弹层与分享状态 → 写入偏好 → 失焦 → `game.start(id)` → `audio.setMood(theme)` → 同步弹层 / HUD / Canvas。
- **`UI.exitToMenu(aborted)`**：关闭弹层 → `game.toMenu({ sound: aborted ? 'exit' : 'click' })` → `audio.setScene('menu')` → 失焦 → 刷新界面与菜单统计；`aborted && wasActive` 时弹出 Toast「已终止并退出本局，本局成绩未计入历史」。

### 4.3 输入动作与 `Game.update`

- 玩家动作只有三个入口：`move(dx)`、`rotate(dir = 1)`、`setSoftDrop(on)`。它们都检查 `state === 'playing'`、存在 `current` 且不在 `clearing`；`move` / `rotate` 失败不播放音效，成功分别 `playMove` / `playRotate`。
- `update(rawDt)` 顺序：
  1. `dt = clamp(rawDt, 0, 0.1)`，`time += dt`；非 `playing` 返回。
  2. `elapsedMs += dt × 1000`；`_updateFx(dt)`（粒子、浮字与消行烟花即使在消行动画中也会继续运动）。
  3. 若 `clearing`：递减 `t`，归零时 `_finishClear()`（移除满行、`clearing = null`、`_spawnNext()`），然后返回——消行动画期间不下落、不接受移动 / 旋转。
  4. 若 `autoGravity && current && next`：按 `getFallInterval(difficulty, stats.lines, softDrop)` 消耗 `dropAcc`；每步若下方不碰撞则 `current.y++`，否则 `_lockCurrent()` 并结束本帧。
- `autoGravity` 只由调试接口 `setGravity(false)` 关闭；关闭后仍然计时（便于用时测试）、仍可移动 / 旋转 / 手动 `lockNow()`，但不会自动下落。

### 4.4 锁定、消行与判负

```text
_lockCurrent():
  piece = current; cells = getPieceCells(piece)
  把 cells 写入 board（越界防御性忽略）
  if cells 中任意一格 y < DANGER_ROWS:
      _gameOver('top'); return                      // 需求 5：触顶即失败
  fullRows = findFullRows(board); current = null; dropAcc = 0
  if fullRows.length > 0:
      _applyClear(fullRows); return
  playLock(); _spawnNext()

_applyClear(rows):
  bucket = min(4, rows.length); points = LINE_POINTS[bucket]
  score += points; lines += rows.length; clearEvents += 1
  对应档位计数 +1；maxCombo = max(maxCombo, bucket)
  clearing = { rows, t: 0.26, duration: 0.26, lines: rows.length, bucket, points }
  playLineClear(bucket); 生成粒子、消行烟花与 +points 浮字; hooks.onLineClear / onScore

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
  if state === 'gameover' return                    // 幂等保护
  state = 'gameover'; overReason = reason; clearing = null; softDrop = false; dropAcc = 0
  run = { score, difficulty, ...stats, durationMs: round(elapsedMs) }
  lastSummary = saveRunToStorage(run)               // 失败时退化为内存 recordRun
  audio.setScene('gameover'); playGameOver()
  hooks.onGameOver(lastSummary)                      // UI 填充并显示结算弹层
```

- **边界顺序说明**：锁定触顶判定先于消行判定。若某块在顶部危险区完成整行，仍直接判负（“方块到达顶部区域即失败”）。正常游戏中只有竖放 I（4 行）或特定堆叠才能到达第 0–1 行。
- **出生碰撞**：`_spawnNext` 先推进 `next` 队列再检查碰撞，因此 `gameover` 状态下 `next` 已经更新，`current` 指向刚出生的方块；渲染在 `gameover` 时只绘制 `board`（不绘制 `current`），避免叠加显示。
- **消行动画期间**：`current = null`，`clearing` 保留满行在 `board` 中；渲染先画棋盘再叠白色横扫条。`_finishClear` 之后棋盘收束并立刻生成新方块；`clearing` 长度为 0.26 秒，`Game.update` 在暂停或结算时不会推进它。

### 4.5 计分、统计与 HUD

- `LINE_POINTS = [0, 10, 30, 50, 70]`：`bucket = 1..4` 直接查表；移动、旋转、软降、锁定均不改变 `score`。
- 每局 `stats = createRunStats()`：`lines / clearEvents / singles / doubles / triples / tetrises / maxCombo`（`maxCombo` 即一次消除的最大行数，界面称“最高连消”）。
- `_applyClear` 先更新 `score` 与 `stats`，再进入 260 ms 动画；因此 HUD 分数与 `getState()` 在锁定瞬间即反映新值，而棋盘收束在动画后进行。
- `hooks.onScore` 被 UI 用于给分数卡添加一次性 `.is-bump` 动画；`_pulseScore()` 移除类、强制回流再添加以支持连续触发。

### 4.6 消行粒子、烟花与得分浮字

- `_emitClearFx(rows, bucket, points)`：
  - 粒子：从被消除行现有颜色中取样，生成 `min(96, 行数 × 10)` 个粒子；`x / y` 以格为单位，初速度横向 ±4、纵向 −1.2 至 −6 格/秒，重力 15 格/秒²，寿命 0.5–0.9 秒，随机旋转；超过 `MAX_FX_PARTICLES` 丢弃最旧项。
  - 浮字：`{ text: '+10|+30|+50|+70', sub: '单行消除' | '双行连消' | '三行连消' | '四行连消', t, duration: 1.08, y, color: CLEAR_COLORS[bucket], big: bucket === 4 }`；最多保留 4 条。
  - 烟花（`_emitFireworks(rowSet, bucket, colors)`）：每个被消除的行上错落生成 2 发（四行连消每行 3 发）`fireworks` 记录：`{ x, y: 行中心 r + 0.5, color: FIREWORK_COLORS 主色, accent: 被消除行中的一种浅色, t: 0, delay, duration, radius, sparks[] }`。`x` 在该行宽度内均分并抖动 ±1.1 列、夹在 0.8–9.2 列；`delay = 0.02 + j × 0.055 + 行序 × 0.04 + rand × 0.03`；`duration = 0.46 + rand × 0.14 + (三 / 四行 ? 0.04 : 0)`，即单发延迟 + 绽放总时长 ≤ 0.9 s；`radius = 1.75 + rand × 0.85 + (bucket − 1) × 0.14` 格；每发 15–19 颗火花，角度均匀分布加抖动，速度系数 0.62–1.14，每 4 颗一颗用辅色、每 5 颗一颗白色高光，各带拖尾系数。最多保留 18 发。
- `_updateFx(dt)` 在每帧 `playing` 开头调用，推进粒子、浮字与烟花（`f.t += dt`）并过滤过期项（烟花在 `t ≥ delay + duration` 时移除）；`finishClear()` 调试入口不会清空它们，便于观察；`_gameOver` 会清空烟花，`start() / toMenu()` 重置全部特效数组；`clearFx()` 调试接口同时清空粒子、浮字与烟花。测试用 `advance()` 推进 600 ms 后断言 `fireworks.length === 0`，验证烟花快速消失。

---

## 5. 音频引擎（`src/10-audio.js`）

### 5.1 信号链与合成原语

```text
                        ┌─► musicBus (gain = sceneLevel × 0.86) ─┐
osc / noise / filters ──┤                                        ├─► master (0 或 1) ─► compressor ─► analyser ─► destination
                        ├─► sfxBus (gain = 0.95) ───────────────┘
                        └─► sendGain ─► delay 0.29s ─► lowpass 2300 ─┬─► feedback 0.26 ─► delay
                                                                      └─► wet 0.42 ─► musicBus
```

- `_tone({ type, freq, t, dur, vol, attack, slideTo, detune, filter, pan, dest, send })`：振荡器 →（可选低通 / 带通）→（可选声像）→ 指数包络增益 → 总线；`slideTo` 使用 `exponentialRampToValueAtTime`；`send` 额外分出一路到共享回声延迟。包络：`0.0001 → vol`（在 `attack` 内指数上升）→ `0.0001`（在 `dur` 结束）；`attack` 被钳制在 `dur × 0.6` 以内，避免交叉。
- `_noise({ t, dur, vol, filterType, freq, freqEnd, q, dest })`：共享 1 秒白噪声缓冲 → 滤波器（可按 `freqEnd` 扫频）→ 指数包络。启动偏移随机，避免多路噪声完全同相。
- 压缩器阈值 −18 dB、膝点 22 dB、比率 4:1、启动 5 ms、释放 0.22 s；分析器 `fftSize = 512`，`getLevel()` 读取时域数据并返回 RMS。
- `unlock()`：首次调用创建 `AudioContext`（`latencyHint: 'interactive'`）、构建节点、启动 28 ms 调度定时器并 `resume()`；若上下文已存在则只恢复并继续调度。`sfx` 函数在未解锁时仍会先写 `sfxLog`，但不创建节点。

### 5.2 音序器与两套编曲

```text
_scheduler() 每 28 ms：
  ctx.state !== 'running' → nextNoteTime = now + 0.05，返回
  nextNoteTime < now - 0.15 → nextNoteTime = now + 0.04（避免恢复后补播旧音符）
  while nextNoteTime < now + 0.14 且 guard < 16:
      _scheduleStep(step, bar, nextNoteTime, mood)
      nextNoteTime += 60 / bpm / 4
      musicSteps++；step++；到 16 归零且 bar++
```

| 项目 | 白昼 `day` | 黑夜 `night` |
| --- | --- | --- |
| BPM | 104 | 84 |
| 4 小节和弦（MIDI） | Fmaj7 `[53,57,60,64]`、G6 `[55,59,62,64]`、Em7 `[52,55,59,62]`、Am7 `[57,60,64,67]` | Am9 `[57,60,64,67,71]`、Fmaj7 `[53,57,60,64]`、Cmaj7 `[48,52,55,59]`、G6 `[55,59,62,64]` |
| 低音根音（MIDI） | `[41, 43, 40, 45]` | `[45, 41, 36, 43]` |
| 底鼓 | 步 0 / 8 / 10，正弦 132→48 Hz，0.22 s，`vol` 0.34 / 0.23 | 步 0 / 8，`vol` 0.27 / 0.2 |
| 边击 `_rim` | 步 4 / 12：带通噪声 1750 Hz + 三角 210→160 Hz | 步 4 / 12，音量更低 |
| 踩镲 `_hat` | 偶数步闭镲，步 14 开镲；高通 7000 Hz | 步 2 / 6 / 10 / 14，步 14 开镲 |
| 低音 `_bassMidi` | 三角 + 低八度正弦：步 0（4.6 步长）、6（2.6）、8（3.2）、11 高五度（1.8）、14（1.9） | 步 0（6 步长）、6（2.4）、8（5.5）、14 高八度（2） |
| 铺底 `_pad` | 步 0 起整小节锯齿波低通 Pad，截止 1100 Hz，和弦高八度，`vol` 0.017 | 步 0 起整小节截止 760 Hz 的 5 音 Pad（高八度）+ 根音 / 五度持续音（截止 520 Hz） |
| 主奏 `_pluck` / `_bell` | 偶数步三角 Pluck 按 4 组 8 音模式弹和弦高八度音；步 4 高音正弦点缀；步 14 小铃 | 步 0 / 3 / 6 / 10 / 12 铃音琶音（正弦 + 泛音，长衰减，强回声）+ 低八度轻 Pluck |
| 音色辅助 | `_pluck` 每次叠加高八度轻正弦；`_bell` 叠加 2.01 倍泛音 | 同左 |

- 每小节边界按 `bar % 4` 取和弦，因此 `mood` 在任意时刻切换后，后续调度立即采用对应歌曲的 BPM、和弦与节奏型，无需等待循环结束。
- 所有 `_pad` / `_pluck` / `_bell` 带 `send`（0.14–0.36）进入回声，回声湿声回到 `musicBus`，因此暂停压低与静音同样作用于回声尾音。

### 5.3 场景音量与静音

| 场景 | `MUSIC_SCENE_GAIN` | `musicBus` 目标增益 | 触发 |
| --- | --- | --- | --- |
| `menu` | 0.90 | 0.774 | 启动、`toMenu`、退出到菜单 |
| `playing` | 1.00 | 0.860 | `start`、`setPaused(false)` |
| `paused` | 0.22 | 0.1892 | `setPaused(true)` |
| `gameover` | 0.72 | 0.6192 | `_gameOver` |

- `_applyGains(immediate)`：`master.gain = muted ? 0 : 1`；`musicBus.gain = sceneLevel × 0.86`；`sfxBus.gain = 0.95`。非立即模式用 `setTargetAtTime(value, now, 0.06)`。
- `setMuted / toggleMute` 只改变 `muted` 与主增益；调度器、音效节点照常运行，因此取消静音后立即恢复当前音乐位置。
- `setMood(mood)` 仅记录 `'day' | 'night'`；下一次 `_scheduler` 调度即读取新歌曲。`setScene(scene)` 仅接受四个合法值。

### 5.4 四档消行提示音

`LINE_CLEAR_RECIPES[1..4]` 由 `playLineClear(lines)` 读取；先 `_log` 再合成。每个音符同时叠加高八度正弦泛音与 `send: 0.26` 回声，再叠加低音与档位专属层：

| 行数 | `label` | `notes`（Hz） | `steps`（秒） | 主音时值 / 音色 / 音量 | 低音（Hz，0.03 s 递进） | 专属附加层 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 单行 · 清脆双击 | 1046.5, 1568.0 | 0, 0.055 | 0.24 s / triangle / 0.15 | 523.25（0.22 s，0.07） | 无 |
| 2 | 双行 · 上行三连音 | 659.25, 987.77, 1318.51 | 0, 0.065, 0.13 | 0.28 s / triangle / 0.14 | 329.63, 493.88（0.32 s，0.075） | 0.05 s 起 0.2 s 带通噪声 1800→4200 Hz（0.035） |
| 3 | 三行 · 五音琶音 | 587.33, 783.99, 987.77, 1318.51, 1567.98 | 0, 0.055, 0.11, 0.165, 0.22 | 0.34 s / sine / 0.15 | 293.66, 392.0（0.40 s，0.08） | 带通噪声 2200→5600 Hz（0.04）；0.27 s 起 G6 正弦 0.5 s（0.055，回声 0.32）；D4 三角 0.45 s（0.065） |
| 4 | 四行 · 四连凯歌 | 523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0 | 0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.32 | 0.50 s / triangle / 0.13 | 130.81, 196.0, 261.63（0.60 s，0.09） | 110→55 Hz 冲击（0.5 s，0.2）；C 大三和弦三角铺底（0.05 s 起 0.78 s，每音 0.052）；带通噪声 900→6200 Hz（0.72 s，0.048）；0.46 s 起 C7 三角 2093 Hz 0.62 s + C6 正弦（回声 0.36 / 0.30） |

- 测试验证的音符数为 2 / 3 / 5 / 7，点数 10 / 30 / 50 / 70，`label` 与 `notes` 序列四份两两不同。
- `sfxLog` 为上限 400 条的环形日志（超过时丢弃最旧记录），每条含 `seq`（单调递增）、`at`（`performance.now()` 毫秒）与事件字段；`audio.sfxEntries(name, sinceSeq)` 可筛选。`seq` 用于测试对比“锁定前后新增了哪些提示音”。

### 5.5 其他音效

| 方法 | 日志 `name` / `notes` | 合成层 |
| --- | --- | --- |
| `playStart` | `start` / `[523.25, 659.25, 783.99, 1046.5]` | 四音三角 + 泛音，每音间隔 70 ms，0.22 s；C3 正弦托底 0.42 s |
| `playMove` | `move` / `[392.0]` | 392→428 Hz 正弦，0.04 s，音量 0.034 |
| `playRotate` | `rotate` / `[523.25, 659.25]` | C5 0.055 s + E5 0.075 s，相隔 35 ms |
| `playLock` | `lock` / `[130.81]` | 155→76 Hz 正弦 0.11 s + 低通 900 Hz 噪声 0.035 s |
| `playGameOver` | `gameOver` / `[659.25, 523.25, 440.0, 349.23, 261.63]` | 五音三角下行（每音 0.15 s，末音 0.62 s）+ 140→42 Hz 正弦 0.9 s + 低通噪声 1400→140 Hz 0.85 s |
| `playExit` | `exit` / `[523.25, 392.0]` | C5 0.11 s + G4 0.16 s，相隔 80 ms |
| `playClick` / `playSelect` | `click` `[880]` / `select` `[659.25, 880]` | 单短正弦 / 两声三角 |
| 静音 / 恢复 | — | 不改日志；仅主增益与按钮状态 |

---

## 6. 界面、渲染与输入（`src/40-ui.js`、`src/50-main.js`）

### 6.1 DOM 结构与弹层状态

```text
#app[data-state][data-overlay]
├── .bg-decor                    背景光斑与积木剪影（pointer-events: none）
├── header#topbar                品牌（返回菜单）/ 昼夜 / 声音 / 历史 / 暂停 / GitHub
├── main#mainStage
│   ├── section#screenMenu       主菜单：hero + 拼贴积木 + 难度面板 + 底部提示
│   └── section#screenGame       游戏：左 HUD / 棋盘 Canvas + 触屏键 / 右侧下一个 + 键位
├── #pauseOverlay                fixed 暂停弹层
├── #resultOverlay               fixed 结算弹层
├── #historyModal                fixed 历史记录弹层（含 .modal-backdrop[data-close="history"]）
├── #shareModal                  fixed 分享弹层（含 .modal-backdrop[data-close="share"]）
└── #toast                       全局提示条（z-index 140，高于弹层）
```

`_syncOverlays()` 的派生规则：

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
topbar / mainStage / pauseOverlay / resultOverlay：inert = modalOpen
historyModal：inert = shareOpen；shareModal：inert = false
#app.dataset.state   = state
#app.dataset.overlay = share | history | pause | result | none
historyBtn.hidden = state === 'playing'
pauseBtn.hidden   = !(state === 'playing' || state === 'paused')
```

- 历史弹层可以在暂停或结算状态下叠加：此时暂停 / 结算弹层让位并设为 `inert`；关闭历史后它们重新出现，游戏状态不变。
- 从历史弹层打开分享时 `overlay.history` 保持 `true`，`overlay.share` 置 `true`；`shareReturn` 记录来源（`'history'` 或 `'result'`）。关闭分享后若 `overlay.history` 仍为真则重新显示历史弹层并聚焦其关闭按钮；否则回到结算弹层。
- 历史 / 分享弹层打开时分别将焦点移到 `#historyCloseBtn` / `#shareCloseBtn`；关闭时调用 `_blurActive()`，使 `Enter` / `Space` / `P` 等全局快捷键继续按 body 焦点语义工作。

### 6.2 键盘与触屏映射

| 上下文 | 按键 / 动作 | 行为 |
| --- | --- | --- |
| 任意（非输入框） | `N` | 切换昼夜（播放点击音，若分享打开同步重绘海报并重新生成 Blob） |
| 任意（非输入框） | `M` | 切换静音并写偏好；恢复时播放点击音 |
| 分享弹层打开 | `Esc` / `L` | `closeShare()`；其余键不拦截（交给聚焦按钮 / 文本框与浏览器原生行为） |
| 历史弹层打开 | `Esc` / `L` | `closeHistory()`；其余键不拦截 |
| `playing` | `Esc` | `exitToMenu(true)`：立即终止并回主菜单，不写历史 |
| `playing` | `KeyP` | `pauseGame()`（忽略重复） |
| `playing` | `ArrowLeft` / `KeyA`、`ArrowRight` / `KeyD` | `game.move(-1 / +1)`（允许系统按键重复） |
| `playing` | `ArrowDown` / `KeyS` | `game.setSoftDrop(true)`；`keyup` 时 `false` |
| `playing` | `Space` / `Enter` | `game.rotate(1)`（忽略重复，`preventDefault` 防止触发按钮 / 滚动） |
| `paused` | `Esc` | `exitToMenu(true)` |
| `paused` | `KeyP` | 始终 `resumeGame()`（即使焦点在按钮上）；`Enter` / `Space` 在焦点为可交互元素时交给原生按钮激活，否则 `resumeGame()` |
| `gameover` | `Esc` | `exitToMenu(false)` |
| `gameover` | `Enter` | 焦点非交互元素时 `startGame(game.difficulty)`（沿用本局难度） |
| `menu` | `←` `↑` `A` / `→` `↓` `D` | 循环切换难度并播放选择音 |
| `menu` | `Digit1 / 2 / 3`（含小键盘） | 选择简单 / 中等 / 复杂 |
| `menu` | `KeyL` | `openHistory()` |
| `menu` | `Enter` / `Space` | 焦点非交互元素时 `startGame(selectedDifficulty)` |
| 触屏（`.touch-btn[data-touch]`） | `left / right / rotate` 的 `pointerdown` | 分别调用 `move(-1) / move(1) / rotate(1)` |
| 触屏 | `down` 的 `pointerdown` | `touchDrop = true`，`game.setSoftDrop(true)`，`setPointerCapture`；`pointerup / pointercancel / lostpointercapture` 结束软降 |

- 全局 `window pointerdown`（捕获阶段、passive）与每次 `keydown` 都调用 `audio.unlock()`；`window blur` 取消软降；`document.visibilitychange` 在隐藏时自动暂停 `playing`。
- 可交互元素判定 `_isInteractive(el)` 覆盖 `button, a[href], input, textarea, select, [tabindex]`；文本输入目标 `_isTypingTarget` 为 `INPUT / TEXTAREA / contentEditable`，此时 `N` / `M` 不拦截。
- 所有按钮点击处理器在动作后失焦（`_blurActive()`），使用鼠标点击后 `Enter` 直接作用于游戏快捷键而非重新触发按钮。

### 6.3 焦点、`inert` 与 Esc 层级

- 弹层本身 `role="dialog" aria-modal="true"` 并由 `aria-labelledby` 指向标题；背景 `topbar / mainStage / pauseOverlay / resultOverlay / historyModal` 通过 `inert` 属性屏蔽指针与焦点，不需要手写完整焦点陷阱。
- `Esc` 的层级顺序由 `_onKeyDown` 的提前返回保证：`share` → `history` → 游戏状态（`playing / paused` 退出，`gameover` 回首页，`menu` 无操作）。
- 分享弹层中按 `N` 切换主题仍生效（只重绘预览与重新生成 Blob）；`Share` 打开期间打开新局、回首页或退出都会先清空 `overlay.share / history` 与 `sharePayload`。

### 6.4 主题同步

- 首屏防闪烁：`index.html` 的 `<head>` 内联脚本在样式加载前读取 `pastel-stack-prefs-v1`，若 `theme === 'night'` 则立即设置 `html[data-theme="night"]`。
- `UI.init()` 读取偏好并设置 `this.theme / themeMix`（直接 0 或 1，不做动画）、`audio.setMuted / setMood`、同步按钮 `aria-pressed` 与 `meta theme-color`。
- `setTheme(theme, { instant, silent })`：更新 `dataset.theme`、偏好、按钮、`audio.setMood`，非静默时播放点击音；若分享弹层打开则更新 `sharePayload.theme` → `_drawShare()` → `_preparePosterBlob()`；`instant` 时直接设 `themeMix`。
- `_tickThemeMix(dt)` 每帧按 `dt / 0.42` 将 `themeMix` 移向 0 / 1；Canvas 调色板通过 `mixCanvasTheme(themeMix)` 对 10 个颜色键做线性 RGB 插值（`CANVAS_THEMES.day ↔ night`）。DOM 则依靠 CSS 变量切换与各元素 `transition: background-color / color / border-color / box-shadow`（0.2–0.35 s）。

### 6.5 Canvas 棋盘渲染

**尺寸同步**：`_syncCanvas(canvas)` 读取 `clientWidth / clientHeight`，若小于 2 px 则跳过（元素隐藏）；按 `min(devicePixelRatio, 2)` 取整设置 `canvas.width / height`，仅当尺寸变化时写回属性（自动清空画布）；返回 `{ ctx, w, h, dpr }`。

**配色**：`CANVAS_THEMES.day / night` 各含 `canvasBg / nextBg / grid / danger / ghost / tileLine / shade / highlight / flash / text`；`hexA(hex, alpha)` 用于生成透明色。

**满格无间隙积木（最终版）**：

```js
const TILE_RATIO = 1;
const TILE_GAP = 0;
function getTileBox(cw, ch) {
  const tile = Math.max(1, Math.min(cw, ch) * TILE_RATIO - TILE_GAP);
  return { size: Math.min(cw, ch), tile, x: (cw - tile) / 2, y: (ch - tile) / 2 };
}
```

`drawPastelTile(ctx, px, py, cw, ch, color, pal, opts)` 的绘制顺序（全部限制在格子内）：

1. `fillRect(x, y, w, w)` 用 `color` 铺满整格——相邻积木在边界像素直接相接，无背景缝；
2. 线性渐变（顶部白 36% → 中段 3% → 底部深色 18%）；
3. 斜角：顶部 / 左侧各 `edge = max(1, round(w × 0.055))` 的白色 40% 内高光，底部 / 右侧同宽深色 20% 内暗边；
4. 细内描边：`line = max(1, min(2, w × 0.04))`，`strokeRect(x + line/2, y + line/2, w - line, w - line)`，深色 28%——仅用于分辨格位，不制造间隙；
5. 左上柔和短高光（宽 24%、高 5.5%、圆角胶囊，白色 34%）；
6. 若 `opts.garbage`，在 `x + 0.34w / 0.66w, y + 0.64w` 画两个半径 `0.065w` 的深色 20% 圆点；
7. `ctx.globalAlpha *= alpha` 用于暂停时当前块 72% 透明度。

**`_renderBoard(pal)` 顺序**：

1. 清屏并填充 `canvasBg`；以 `grid` 8% 画 9 条竖线与 19 条横线。
2. **顶部危险区**：裁剪到 `y ∈ [0, 2 × ch]`，填充 `danger`（普通 11% / 告警 22%），叠加 45° 斜纹（普通 17% / 告警 34%）；在 `2 × ch` 处画虚线分隔线（普通 64% / 告警 98%）。`danger = game.isDanger()`（最高占用或活动行 ≤ 4）。
3. **幽灵落点**：若 `showActive`（`playing | paused` 且有 `current` 且无 `clearing`）且落点 `gy !== current.y`，对落点每个格子画内缩 `0.075 cell` 的圆角虚线框（填充 10% / 14%，虚线 `0.2 / 0.15 cell`，线宽 `max(1.5, 0.055 cell)`，透明度：按住软降 86%，否则 62%）。
4. **已固定积木**：遍历 `board` 非空格调用 `drawPastelTile(..., { garbage: color === GARBAGE_COLOR })`。
5. **当前方块**：若 `showActive`，遍历 `getPieceCells(current)` 调用 `drawPastelTile`（暂停时 `alpha = 0.72`）。`gameover` 时不绘制当前块。
6. **消行闪光**：若 `clearing`，进度 `k = 1 - t / duration`；每个待消行叠白色横扫：全行填充 `flash`（`0.16 + 0.56k`），中部圆角横条（宽度 `0.18w → 1.0w`，高度 30% 行高，白色 80%），以及细亮线。
7. **粒子**：以格坐标绘制旋转小圆角方块，边长 `max(2, size × cw × 0.85 × (1 - 0.4 × lifeK))`，透明度 `1 - lifeK²`。
8. **消行烟花**（逐发绘制 `game.fireworks`，`lt = t − delay`，`p = lt / duration`，`launch = 0.22`）：
   - 升空阶段 `p < launch`：从行中心下方约 0.95 格处沿曲线升到 `(x, 行中心)` 的亮头 + 线性渐变拖尾（主色 95% → 45% → 0，线宽 `max(2, cw × 0.13)`，圆头），亮头为 `pal.flash` 白色小圆。
   - 绽放阶段 `e = (p − launch) / (1 − launch)`，缓动 `ease = 1 − (1 − e)³`、淡出 `fade = (1 − e)^1.6`，爆裂半径 `R = radius × cw × ease`：
     - 冲击光环：`e < 0.7` 时画半径 `0.92R` 的主色圆环，透明度 `(1 − e / 0.7) × 0.55`；
     - 中心闪光：`e < 0.45` 时画半径 `0.8R + 0.25cw` 的径向渐变（白 92% → 主色 50% → 透明）；
     - 放射火花：每颗沿角度 `a` 飞行 `R × s + 0.14cw` 并带下坠 `0.55ch × e²`，从 `(px − dx × tail, py − dy × tail)` 到 `(px, py)` 画圆头短线 + 圆形亮头，`tail = cw × trail × (0.35 + 0.65 × ease) × 0.42`，颜色为 `pal.flash`（白色高光）或主色 / 辅色，整体透明度 `fade`。
   - 所有绘制包在 `ctx.save() / restore()` 中，位于粒子之后、得分浮字之下（浮字胶囊覆盖在烟花上方保持可读）。
9. **得分浮字**：在 `w / 2` 处绘制深蓝 `rgba(32,42,68,0.95)` 圆角胶囊（描边为档位色 85%），上排 `+分数` 用 Barlow Condensed 800（`cw × 1.38` 或四行 `1.62`，入场弹性 0.78→1.0），下排标签用得意黑（`cw × 0.38`），1.08 s 内上浮 `1.15 ch` 并在后 30% 淡出。

**`_renderNext(pal)`**：填充 `nextBg` 与点阵底纹。CSS 将 `#nextCanvas` 设为 `width: 100%; height: calc(var(--cell) * 4)`（宽画布，宽度随 `.next-wrap` 等于棋盘 Canvas 宽度 `10 × --cell`），与棋盘共享 `.game-layout` 上的 `--cell`。渲染时格距直接取棋盘每格的像素尺寸：`size = boardCanvas.width >= COLS ? boardCanvas.width / COLS : min(w, h) / 4`；再以宽画布中央的 `4 × 4` 格区域为基准（`grid = size * 4`、`baseX = (w - grid) / 2`、`baseY = (h - grid) / 2`），把旋转态矩阵按 `ox = baseX + (grid - cols * size) / 2`、`oy = baseY + (grid - rows * size) / 2` 居中，逐格调用同一个 `drawPastelTile()`。因此预览中的积木满格无缝、颜色 / 形状 / 朝向与实际登场完全相同，每块像素边长与棋盘上的积木严格一致（1920 × 1080 下 47 px 画布 462 × 188，1440 × 900 下 39.4 px 画布 386 × 157.6，390 × 844 下 24.5 px 画布 241 × 98），同时画布两侧剩余的宽度只显示点阵底纹；`.next-wrap` 外宽 = 「下一个」卡片外宽 = 棋盘外框 = 棋盘 Canvas = `10 × --cell`，预览区域与棋盘等宽。`syncHud` 同步 `#nextName` 为「形状中文名 · 颜色名」（如 `L 形 · 薰衣草`，颜色不在 8 色表时显示 `浅色`）。

### 6.6 HUD 同步

`UI.syncHud()` 每帧在 `state !== 'menu'` 时执行（文本写入前对难度与预览名做差异判断）：

| 元素 | 数据来源 | 格式 |
| --- | --- | --- |
| `#hudScore` | `game.score` | 整数字符串 |
| `#hudDifficulty` | `DIFFICULTIES[game.difficulty].name` | 简单 / 中等 / 复杂 |
| `#hudSpeed` | `game.getIntervalMs()` | `620 ms`（正常节奏，不含软降） |
| `#hudCombo` | `stats.maxCombo` | `—` 或 `4 行` |
| `#hudLines` / `#hudLinesMini` | `stats.lines` | 整数 |
| `#hudEvents` | `stats.clearEvents` | 整数 |
| `#hudTime` / `#hudTimeMini` | `game.elapsedMs` | `mm:ss` |
| `#nextName` | `game.next.type / color` | `长条 · 玫瑰粉` 等 |
| `#boardFrame.is-danger` / `#dangerBadge.is-danger` | `game.isDanger() && state === 'playing'` | Toggle 类，触发脉冲与标签放大 |

结算弹层在 `_onGameOver(summary)` → `_showResult(summary)` 中一次性填充；历史弹层在每次 `openHistory()` 与 `closeHistory()` 时调用 `_renderHistory()` 从 `localStorage` 重新读取并重绘，保证外部变化或测试直接写存储后仍一致；菜单概览在启动、结束与关闭弹层时由 `_renderMenu()` 刷新。

### 6.7 尺寸系统与响应式

**操作区放大 30%（保持）；棋盘、「下一个」预览卡片、预览区域三者等宽**：

| CSS 项 | 值 | 说明 |
| --- | --- | --- |
| `.game-layout --cell`（桌面 ≥ 981 px，棋盘与预览共享） | `clamp(24px, min((100dvh - 112px) / 20, (100dvh - 196px) × 1.3 / 20, (100vw - 790px) / 10), 47px)` | 旧上限 36 → 47 px；前一项保证 900 px 高视口完整可见；第二项允许完整 ×1.3；第三项防止窄桌面挤压 |
| `.game-layout --board-outer` | `calc(var(--cell) * 10)` | 桌面右侧网格列宽 = 「下一个」卡片外宽 = 预览区域外宽 = 棋盘外框宽度 = 棋盘 Canvas 宽度 |
| `.game-layout` | `max-width: 1480px; grid-template-columns: minmax(0, 302px) auto minmax(0, var(--board-outer)); gap: clamp(18px, 2.8vw, 42px)` | 旧 1120 / 232 / 32；中间列 = 棋盘外框（`10 × --cell`），右栏 = 预览卡片宽度 = 同值 `10 × --cell` |
| 全页圆角 | `border-radius: 5px`（共 60 处声明统一为 5px；`.diff-summary` 为 `0 5px 5px 0` 保留左侧强调竖条直角，`.board-frame::after` 为 `inherit`，`.next-wrap` 保持 `0` 由卡片 `overflow: hidden` 裁切） | 页面上所有圆角边框统一为 5px（卡片、按钮、徽标、键帽、画布、弹层、提示条、背景装饰块等），不再是此前的 13–28 px 大圆角与胶囊形 |
| `.board-frame` | `position: relative; padding: 0; border: 0; border-radius: 5px; background: transparent; box-shadow: 9px 9px 0 var(--pop-1)` | 不再用占宽的 padding / border 包边，外宽 = 画布宽度 = `10 × --cell`；硬投影不占布局宽度 |
| `.board-frame::after` | `position: absolute; inset: 0; z-index: 1; border: 2px solid var(--frame-edge); border-radius: inherit; pointer-events: none` | 边框覆盖层贴齐画布内缘绘制（白天墨蓝 `#202A44` / 黑夜奶油 `#F5F0E7`），只覆盖最外 2 px，不改变布局尺寸；`--frame-bg` 变量随之移除 |
| `#boardCanvas` | `width: calc(var(--cell) * 10); height: calc(var(--cell) * 20)` | 1:2 宽高比，1 CSS px 网格；与棋盘外框、预览卡片、预览区域外宽完全相等 |
| `.next-card` | `width: 100%; padding: 19px 0 0; border: 0; border-radius: 5px; overflow: hidden` | 外宽 = 右侧栏 `--board-outer` = `10 × --cell` = 棋盘外框；去掉占宽的 border 与水平内边距，2 px 墨线描边改由 `.col-right .next-card { box-shadow: 0 0 0 2px var(--ink), 6px 6px 0 var(--pop-1) }` 外环绘制（不占布局宽度）；`overflow: hidden` 让底部预览区随卡片 5 px 圆角裁切 |
| `.next-wrap` | `width: 100%; margin: 12px 0 0; padding: 6px 4px 8px; border: 0; border-top: 1.5px dashed var(--line-strong); border-radius: 0; background: var(--surface-2); overflow: hidden` | 铺满卡片内容宽度：外宽 = 卡片 = 棋盘外框 = 棋盘 Canvas = `10 × --cell`；顶部 1.5 px 虚线分隔卡头，底部随卡片圆角裁切，画布四周保留 4–8 px 底色留白；手机端 `margin: 5px 0 0; padding: 2px 2px 4px`（≤ 640 px 时 `margin-top: 4px`） |
| `#nextCanvas` | `width: 100%; height: calc(var(--cell) * 4)` | 宽画布：宽 = 预览区内容宽度（`10 × --cell − 8 px` 桌面 / `− 4 px` 手机），高 = 4 格；积木仍以棋盘单格像素绘制在中央 4 × 4 格内 |
| `.col-right .keys-card` | `width: 100%; align-self: stretch` | 「操作」键位卡宽度与上方「下一个」卡片、棋盘一致并左右对齐（1920 × 1080 下 470 px、1440 × 900 下 394 px、1366 × 768 下 328 px、1024 × 768 下 240 px；此前固定 302 px 居中） |
| `.touch-controls` | `width: 100%; justify-content: space-between; gap: 0; margin-top: 2px` | 底部触屏操作按钮区域横向铺满棋盘宽度（= 得分条 = 「下一个」卡片 = `10 × --cell`），首尾按钮外缘与棋盘左右对齐；宽屏触控设备同样生效 |
| `.touch-btn` | `width: clamp(32px, --cell × 2.04, 52px); height: clamp(34px, --cell × 1.96, 48px); font-size: clamp(13px, --cell × 0.78, 19px)`；≤ 640 px 时宽上限 50 px、高 `clamp(34px, --cell × 1.796, 44px)`；`.touch-btn--drop` 字号 `clamp(12px, --cell × 0.66, 16px)` | 按键尺寸随格距缩放：390 × 844 下 50 × 44 px（4 键恰好占 200 px，间距均分 15 px），360 × 640 下 32.6 × 34 px，始终不超过棋盘宽度 |
| `@media (min-width: 981px) and (max-width: 1420px)` | 列 `minmax(0, 260px) auto minmax(0, var(--board-outer))`，间距 22 px；`.col-right .next-card { padding: 16px 0 0 }`；分数 64–84 px | 避免 1366 × 768 横向溢出，同时保持零水平内边距使卡片与预览区域仍等于棋盘（`10 × --cell`） |
| `.col` | 间距 16 px | 旧 13 |
| `.hud-card` | 圆角 5 px，内边距 19 / 22 px，硬投影 `6px 6px` | 配合 302 px 栏宽 |
| HUD 字号 | 卡头标题 14 px，分数上限 94 px，指标 25 px，计分表 14 / 加权 22 px，键位 13.5 px | 约 +12–15% |
| `.board-top-tag` | 高 29 px、字号 12 px、`top: -16px`、圆角 5 px | 随棋盘放大；标签底缘压在第 0 行（危险区，对局中恒为空）上方 |

**最终实测**（`tools/screenshot.mjs` 与测试第 4、11 组）：

| 视口 | 格距 | 棋盘 Canvas | 积木边长 | 左侧栏 | 棋盘外框 / 「下一个」卡片 / 预览区域 / 棋盘 Canvas / 预览画布 |
| --- | --- | --- | --- | --- | --- |
| 1920 × 1080 | 47.0 px | 470 × 940 px（旧 360 × 720，×1.305） | 47.0 px，满格无缝（旧 32.0 px） | 302 px（旧 232） | 470 / 470 / 470 / 470 / 462 × 188 px，每格 47.0 px |
| 1440 × 900 | 39.4 px | 约 394 × 788 px（旧 352 × 704，+12%） | 约 39.4 px，满格无缝（旧 31.3 px） | 302 px | 394 / 394 / 394 / 394 / 386 × 157.6 px，每格 39.4 px |
| 1366 × 768 | 32.8 px | 328 × 656 px | 满格无缝 | 260 px（媒体查询收敛） | 328 / 328 / 328 / 328 / 320 × 131.2 px，每格 32.8 px |
| 1024 × 768 | 24.0 px | 240 × 480 px | 满格无缝 | 260 px（右侧键位卡 240 px） | 240 / 240 / 240 / 240 / 232 × 96 px，每格 24.0 px |
| 390 × 844（手机） | 24.5 px | 245 × 490 px | 24.5 px，满格无缝（旧 24.9 px） | 顶部得分条 245 px、底部触屏键 50 × 44 px × 4 横跨 245 px，均与棋盘同宽对齐 | 245 / 245 / 245 / 245 / 241 × 98 px，每格 24.5 px |
| 360 × 640（小屏手机） | 16.0 px | 160 × 320 px | 16.0 px，满格无缝 | 顶部得分条 160 px、底部触屏键 32.6 × 34 px × 4 横跨 160 px，均与棋盘同宽对齐 | 160 / 160 / 160 / 160 / 156 × 64 px，每格 16.0 px |

**断点**：

- `≤ 980 px`：主菜单单列（隐藏拼贴积木、缩小标题）；游戏改为纵向三行居中堆叠 `"left" / "right" / "stage"`：第一行紧凑得分条（左侧得分，右侧卡头与移动端行数 / 用时），第二行「下一个」预览卡，第三行棋盘与四个触屏键。`.col-left, .col-right { width: calc(var(--cell) * 10); align-items: stretch }` 使顶部得分条、「下一个」卡片、预览区与棋盘外框、棋盘 Canvas 全部同为 `10 × --cell` 并左右对齐；得分条内容按 `--cell` 用 `clamp()` 缩放：`.score-card` 的 `column-gap: clamp(6px, --cell × 0.49, 12px)`、`padding: clamp(5px, --cell × 0.29, 7px) clamp(7px, --cell × 0.49, 12px) clamp(5px, --cell × 0.33, 8px)`；`.hud-card__top` 字号 `clamp(9.5px, --cell × 0.47, 11.5px)`；`.diff-badge` 高 `clamp(18px, --cell × 0.9, 22px)`、字号 `clamp(9.5px, --cell × 0.45, 11px)`；`.score-value` 的 `min-width: clamp(28px, --cell × 2.2, 56px)`（0 分时不塌陷）、字号 `clamp(26px, --cell × 1.71, 42px)`；`.score-mobile-stats` 字号 `clamp(8.5px, --cell × 0.44, 11px)`、`gap: clamp(2px, --cell × 0.22, 8px)`、`white-space: nowrap`，其中 `b` 字号 `clamp(11px, --cell × 0.6, 15px)`。`.col-right .next-card { padding: 7px 0 0; border-radius: 5px; box-shadow: 0 0 0 2px var(--ink), 3px 3px 0 var(--pop-1) }`，`.next-wrap { width: 100%; margin: 5px 0 0; padding: 2px 2px 4px; border: 0; border-top: 1.5px dashed var(--line-strong); border-radius: 0 }`，外宽同为 `10 × --cell`，与棋盘外框、棋盘 Canvas 左右对齐（棋盘直接位于预览区正下方）；卡头 `.hud-card__top { padding: 0 12px }`。底部 `.touch-controls { display: flex; width: 100%; justify-content: space-between; gap: 0 }` 让触屏键区域横跨棋盘宽度，`.touch-btn` 宽 `clamp(32px, --cell × 2.04, 52px)`、高 `clamp(34px, --cell × 1.96, 48px)`、字号 `clamp(13px, --cell × 0.78, 19px)`，首尾按钮外缘与棋盘左右对齐。`.stats-card / .paytable-card / .keys-card` 隐藏；`.game-layout --cell = clamp(16px, min((100dvh - 274px) / 24, (100vw - 40px) / 10), 36px)`（高度同时求解棋盘 20 格与预览 4 格，共 24 格，并预留得分条、预览卡片、触屏键）。`.screen-game { padding: 2px 8px 10px; overflow-y: auto }`。分享弹层在上半区改为 320 px + 自适应的两列。
- `≤ 640 px`：顶栏昼夜 / 声音 / 历史按钮只保留图标（`aria-label` 与 `title` 保留）；`.game-layout --cell = clamp(15px, min((100dvh - 256px) / 24, (100vw - 40px) / 10), 34px)`（390 × 844 下为 24.5 px，游戏区无纵向滚动条）；`.score-card` 内边距收紧为 `clamp(5px, --cell × 0.245, 6px) clamp(7px, --cell × 0.45, 11px) clamp(5px, --cell × 0.29, 7px)`、分数 `clamp(24px, --cell × 1.63, 40px)`（390 × 844 → 6 / 11 / 7 px、约 40 px；360 × 640 → 5 / 7 / 5 px、约 26 px）；`.col-right .next-card` 内边距 6px 0 0、`.next-name` 缩至 11.5 px 保持单行、`.next-wrap { margin-top: 4px }`；`.touch-btn` 宽上限收紧为 50 px、高 `clamp(34px, --cell × 1.796, 44px)`（390 × 844 下 50 × 44 px，360 × 640 下 32.6 × 34 px）；难度卡隐藏右侧刻度条，按钮整行排列；结果统计 3 列、消行胶囊 2 列、历史统计 2 列；分享弹层单列、按钮整行。
- `≤ 380 px`：进一步缩小品牌字号、顶栏按钮与昼夜按钮内边距。
- `(hover: none) and (pointer: coarse) and (min-width: 981px)`：横屏平板保留三栏，同时显示触屏键，`--cell` 再叠加 `(100dvh - 184px) / 20` 约束。
- `prefers-reduced-motion: reduce`：所有动画与过渡压到 0.001 ms，拼贴积木停止漂浮。

### 6.8 主循环与调试接口

`50-main.js` 的引导函数创建 `audio / game / ui`，调用 `ui.init()`，定义 `api`，挂在 `window.__STACK__`，再启动 RAF 循环：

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

调试 / 验收辅助（全部在 `50-main.js`）：

| 方法 | 说明 |
| --- | --- |
| `getState()` | 返回状态、难度、得分、`stats`、`elapsedMs`、`overReason`、棋盘快照、`current / next / clearing / softDrop / autoGravity`、`theme / themeMix / selectedDifficulty`、`overlay.{history,share,pause,result}`、`shareMode / sharePayload / shareText`、`audio.{started,state,muted,mood,scene,musicSteps,musicLevel,level}`、重新读取的 `history` 与 `lastSummary` |
| `startGame(diff)` / `exitGame()` / `pause()` / `resume()` | 调用 UI 对应流程 |
| `openHistory / closeHistory / openShare(mode) / closeShare` | 弹层控制（调试也可绕过界面直接触发） |
| `setTheme(theme)` / `toggleTheme()` / `toggleMute()` | 立即切换主题（不做过渡）/ 切换 / 静音 |
| `setGravity(on)` | 关闭 / 开启自动下落（关闭时清零 `dropAcc`） |
| `setRng(fn)` | 替换 `game.rng` |
| `setBoard(rows, extra?)` | 解析棋盘：字符串行中 `.`、空格、`0`、`_` 为空，`X / x / #` 为预置积木，其余字符按 `(r + c) % 8` 取浅色；二维数组元素为 `true / 1 / X / #` 时放预置积木，其余字符串作为颜色。少于 20 行时自底行对齐，正好 20 行时自上而下对齐；`extra` 可同时设置 `current / next / clearing` |
| `setCurrent(piece)` / `setNext(piece)` | 规范化并设置当前 / 下一个方块；`setCurrent` 会清空 `clearing` |
| `setScore(v)` / `setElapsed(ms)` / `setStats(partial)` | 覆盖得分 / 用时 / 统计并刷新 HUD 与 Canvas |
| `lockNow()` | 在 `playing` 且无 `clearing` 时调用真实 `_lockCurrent()` |
| `finishClear()` | 立即执行 `_finishClear()`（跳过剩余动画时间） |
| `forceGameOver()` | 在非 `menu / gameover` 状态调用真实 `_gameOver('debug')`（走历史写入、音效与结算 UI） |
| `clearFx()` / `render()` / `clearStorage()` | 清空粒子、浮字与烟花 / 立即同步 HUD 并重绘 / 清空 `localStorage` |
| `advance(ms)` | 以最多 1/60 s 步长同步调用 `ui.tick(dt)` 推进指定毫秒数（单次调用上限 2000 步） |

`logic` 子对象暴露全部纯常量与函数（含 `TILE_RATIO = 1`、`TILE_GAP = 0`、`recordRun`、`normalizeHistory`、`loadPrefs` 等）；`share` 子对象暴露 `SHARE_CARD`、`SHARE_PALETTES`、`SITE_URL`、`GITHUB_URL`、`buildShareText`、`renderSharePoster`。

---

## 7. 分享模块（`src/30-share.js` 与 `UI` 分享流程）

### 7.1 分享载荷与文案

| 模式 | 载荷字段 | 文案结构（`buildShareText`） |
| --- | --- | --- |
| 本局 `run` | `{ mode:'run', theme, record, newBest, bestScore, games, generatedAt }` | `【叠彩 · PASTEL STACK】我在「中等」难度拿下 260 分！` / `消除 12 行 · 单行 1 次 · 双行 2 次 · 三行 1 次 · 四行 1 次` / `最高连消 4 行 · 用时 01:01 · 刷新该难度最佳！`（否则附加 `· 历史最佳 X 分`）/ `来试试你能叠多高：https://github.com/flyfox-game/tetris.git` |
| 历史 `history` | `{ mode:'history', theme, totals, records(前 3 条), recordCount, generatedAt }` | `【叠彩 · PASTEL STACK】我的历史战绩` / `共完成 N 局 · 累计得分 X · 历史最佳 Y 分 · 累计消除 Z 行` / `单行 a 次 · 双行 b 次 · 三行 c 次 · 四行 d 次 · 最高连消 k 行` / `累计用时 mm:ss` / 存在记录时 `最近一局：中等 难度 · 260 分 · 消除 12 行 · YYYY.MM.DD HH:mm` / 仓库链接 |

- `UI.openShare(mode)`：`run` 读取 `game.lastSummary`，`overlay.history = false`，`shareReturn = 'result'`；`history` 先 `_renderHistory()` 取最新数据，`overlay.history = true`，`shareReturn = 'history'`，`records = history.records.slice(0, 3)`。随后置 `overlay.share = true`、`posterBlob = null`、`shareBusy = false`，`_drawShare()` → `_syncOverlays()` → 聚焦关闭按钮 → `_preparePosterBlob()`。
- `_drawShare()` 调用 `renderSharePoster(ctx, sharePayload)`、`buildShareText(sharePayload)`，写入 `#shareText`、`#shareModeTag`（本局战绩 / 历史总览）、`#shareTitle`（分享战绩 / 分享历史记录），并按 `typeof navigator.share === 'function'` 设置 `#nativeShareBtn.hidden`。
- `_preparePosterBlob()`：递增 `posterToken`，防止旧主题的异步 `toBlob` 回调覆盖新结果；回调仅在令牌一致时写入 `posterBlob` 并 resolve `posterBlobPromise`。`closeShare()` 与再次打开都会递增令牌 / 清空 Promise。

### 7.2 海报绘制（1080 × 1440）

调色板 `SHARE_PALETTES.day / night` 独立于 CSS，使用更沉稳的正文色（`inkSoft`、`muted`）保证海报小字可读。字体栈：`Smiley Sans`、`Barlow Condensed`、系统中文无衬线；`posterText()` 每次显式设置 `font / fillStyle / textAlign / textBaseline`，避免状态泄漏。

| 区域 | 坐标 / 尺寸 | 内容 |
| --- | --- | --- |
| 背景 | 0, 0, 1080 × 1440 | `bg` 纯色 + 44 px 间距点阵（`dot` 7.5%） |
| 页眉 Logo | x = 72, y = 64，2 × 2 积木各 24 px，间距 4 | 薰衣草 / 玫瑰 / 天空蓝 / 开心果四色圆角积木（`posterTile`） |
| 品牌字 | `叠彩` x = 148 基线 y = 114（得意黑 60 px）；`PASTEL STACK` x = 280 基线 y = 108（Barlow 800 / 34 px） | 品牌标识 |
| 模式胶囊 | 右对齐 1008，宽 214，y = 70，高 52，圆角 26，填充 `ink` | `本局战报` / `历史总览`（居中，颜色 `bg`） |
| 日期 | 右对齐 1008，基线 y = 156 | `YYYY.MM.DD HH:mm` |
| 分隔线 | y = 176，x 72 → 1008，线宽 2，`ink` 15% | — |
| 主视觉装饰柱 | x = 862 起，82 px 积木，间距 12；2 列 4 行布局占用 6 格 | 薰衣草 / 玫瑰 / 天空蓝 / 开心果，94% 不透明度，不遮挡 6 位以上大分数（分数区域最右约 700 px） |
| 主标题标签 | x = 76，基线 y = 238，正文 700 / 30 px，`muted` | `本局得分` / `历史最佳` |
| 超大数字 | x = 68（阴影 +8 / +8），基线 y = 542；字号按位数：≤ 4 位 332、5 位 272、6 位 222、≥ 7 位 178；`accent` 错位阴影 + `ink` 主字 | Barlow Condensed 800 |
| 副标题 | x = 74，基线 y = 610，正文 600 / 30 px，`inkSoft` | 本局：「难度」与日期时间；历史：`共完成 N 局 · 累计得分 X 分` |
| 标签胶囊 | y = 574，高 44，圆角 22，`butter` 填充 + `pastelInk` 60% 描边；x 为副标题宽度 + 18，并夹在装饰柱左侧（≤ 844 − 宽度） | 本局新纪录 → `新纪录`；历史有对局 → `已玩 N 局` |
| 四格统计卡 | y = 652，高 128，宽 222，间距 16，圆角 24，`panel` 填充 + `line` 16% 描边 | 本局：消除行数 / 最高连消 / 连消次数 / 用时；历史：对局总数 / 累计消除 / 最高连消 / 累计用时；左上 14 px 色块 + 24 px 标签 + 50 px Barlow 700 数值 |
| 消行标题 | 左侧基线 y = 860（得意黑 38 px）；右侧规则文字基线 y = 856（正文 500 / 24 px，右对齐） | `消行记录` / `消行分布`；`单行 +10 · 双行 +30 · 三行 +50 · 四行 +70` |
| 四块色卡 | y = 886，高 142，宽 222，间距 16，圆角 24，描边 `pastelInk` 72% | 玫瑰 / 蜜桃 / 奶油黄 / 开心果；左上 `单行…四行`，右上 `+10…+70`，左下 66 px Barlow 800 次数 + `次` |
| 底部信息面板 | x = 72, y = 1056, 宽 936, 高 214, 圆角 28, `panel` + 16% 描边 | 本局：`runVerdict(record)` 评语（四行齐落 / 三行手感 / 12 行稳扎稳打 / 首行台阶，得意黑 44 px）；`难度：X（LATIN） · 该难度历史最佳 N 分`；新纪录说明或第 N 局说明；右下 2 × 2 天空蓝 / 薰衣草 / 开心果 / 玫瑰积木。历史：`最近对局` 标题 + 最多 3 列（色块、`难度 · 分数`、`消除 N 行 · 最高连消 K 行`、日期），列间 13% 竖线；无记录时显示引导文案 |
| 页脚 | 分隔线 y = 1322；左文字基线 1370（Barlow 700 / 29 px，`inkSoft`）；右文字基线 1368（正文 500 / 24 px，`muted`，右对齐） | `github.com/flyfox-game/tetris.git`；`叠彩 PASTEL STACK · 浏览器离线即玩` |

- 所有绘制包在 `ctx.save() / restore()` 中，返回 `true`；调用方负责确保 Canvas 为 1080 × 1440。空历史、5 位以上分数、分数 0 等兜底场景均由测试调用同一函数验证不抛异常且像素有效。
- `posterDrawLogo / posterDrawHeroDeco / posterTile / posterFillRound / shareRoundRect` 为辅助函数；`posterFillRound` 自绘圆角路径，不依赖 `ctx.roundRect`。

### 7.3 导出、复制与系统分享流程

- **保存 PNG**（`UI.savePoster()`）：取 `posterBlob`，若尚未就绪则 `await posterBlobPromise`；为空提示「海报生成失败，请重试」并返回 `false`。文件名取 `formatDate(Date.now(), false)` 去除点号：本局 `pastel-stack-${score}-${stamp}.png`，历史 `pastel-stack-history-${stamp}.png`。创建 `blob:` URL → 临时 `<a download>` → 插入 body → `click()` → 移除 → 1.5 s 后 `revokeObjectURL` → Toast「海报已保存为 …」。异常时 Toast 提示长按 / 右键保存。
- **复制文案**（`UI.copyShareText()`）：
  1. `navigator.clipboard.writeText(text)` 成功 → Toast「分享文案已复制」，返回 `true`；
  2. 失败或不存在 → 创建固定定位在屏幕外的只读 `textarea`，`select()` + `setSelectionRange(0, len)`，`document.execCommand('copy')`；无论成功或抛错都在 `finally` 中移除临时节点；
  3. 仍失败 → 聚焦并全选弹层内 `#shareText`，Toast「已选中文案，请按 Ctrl+C 复制」，返回 `false`。
- **系统分享**（`UI.nativeShare()`）：`shareBusy` 置真防止重入；等待海报 Blob；若存在 `File`、`navigator.canShare({ files: [file] })` 且 `navigator.share` 可用，则分享 `{ title, text, files: [pastel-stack.png] }`。文件分享抛 `AbortError` 直接静默结束；其他错误退回纯文字分享；纯文字再遇非 `AbortError` 失败则调用 `copyShareText()`；无论结果如何 `finally` 释放 `shareBusy`。成功 Toast「已调起系统分享」。
- **主题切换重绘**：`N` 键在分享弹层内仍触发 `setTheme`，更新 `sharePayload.theme` 后重绘预览、重新生成 Blob，分享文案不变（不含主题字段）。
- **关闭行为**：`closeShare()` 递增 `posterToken`、清空 Blob / Promise / 载荷 / 文案，解除 `shareBusy`，失焦后 `_syncOverlays()`；若历史仍打开则聚焦历史关闭按钮，否则刷新菜单统计。结算 / 历史 / 开始新局 / 回首页均保持状态一致。
- **Toast**：`showToast(message)` 设置 `#toast` 文本与 `.is-show` 类，2.4 s 后自动隐藏；层级 140 高于弹层（80）与结算（40）。

---

## 8. 存储与隐私

| 键 | 写入时机 | 读取时机 | 内容 |
| --- | --- | --- | --- |
| `pastel-stack-prefs-v1` | 选择难度、切换主题、切换静音、开始游戏 | 内联首屏脚本（仅主题）、`UI.init()` | `{ difficulty, theme, muted }`，经 `normalizePrefs` 校验 |
| `pastel-stack-history-v1` | 每次 `_gameOver` → `saveRunToStorage` | `UI.init()`、`_renderMenu()`、`_renderHistory()`、`Game._gameOver` | `{ version: 1, totals, records }`，经 `normalizeHistory` 校验 / 修复 |

- 所有读写包在 `try/catch` 中；`getStorage(storage)` 在 `localStorage` 抛错（隐私模式 / 沙箱）时返回 `null`，读写退化为无操作，游戏继续以内存状态运行。
- 没有网络请求、埋点或第三方脚本；分享海报与文案在本地生成；剪贴板与系统分享仅在用户点击对应按钮时调用。
- 尺寸与隐私相关的历史记录不会离开浏览器，除非用户主动保存 PNG、复制文案或调起系统分享。

---

## 9. 自动化测试与截图工具

### 9.1 测试基础设施（`tests/game.test.mjs`）

- 仅使用 `node:test`、`node:assert/strict`、`node:child_process`、`node:fs`、全局 `fetch` 与 `WebSocket`；零 npm 依赖。
- `launchBrowser()`：按 `BROWSER_PATH` → Windows Edge → Chrome → Linux / macOS 常见路径查找浏览器；以 `--headless=new --disable-gpu --autoplay-policy=no-user-gesture-required --remote-debugging-port=0 --user-data-dir=<临时目录>` 启动；读取 `DevToolsActivePort` 取得端口；连接页面目标的 WebSocket；记录 `Runtime.exceptionThrown` 到 `pageErrors`。
- 辅助函数：`send`、`evaluate`、`setViewport(width, height, mobile)`、`waitFor`、`waitApp`、`loadFonts`（显式 `document.fonts.load` 五个字体面后 `await document.fonts.ready`）、`navigate`、`reload`、`clearStorageAndReload`、`press`（Enter 带 `\r` 文本以触发聚焦按钮原生点击）、`hold`（按住再松开）、`click`（DOM `.click()`）、`state`（调用 `window.__STACK__.getState()`）。
- 启动后 `t.after` 关闭 WebSocket、结束子进程并清理临时用户目录。测试默认 1440 × 900；字体加载完成后再等待 150 ms，避免首帧抖动。
- 12 个子测试组共享同一浏览器页面，各组开头按需 `navigate + clearStorageAndReload` 隔离存储；第 11 组会临时切换到 1920 × 1080 与 390 × 844 再恢复 1440 × 900；最后一组断言 `pageErrors` 为空。
- 结果：**13 项全部通过**（父测试 + 12 子测试），耗时约 30 秒。覆盖明细见第 1.3 节矩阵与 README「自动化测试」一节。

### 9.2 自动化测试关注的边界

- **确定性**：随机形状 / 颜色分布用页面内可复现的种子 RNG；消行与判负通过 `setBoard / setCurrent / setNext / lockNow / finishClear / advance` 构造；软降测试用真实按键保持约 260 ms 并断言至少 3 格（远低于 48 ms 理论值，留出调度余量）。
- **音频真实性**：不仅检查 `sfxLog` 与场景字段，还采样 8 次分析器 RMS（间隔 45 ms）比较播放 / 暂停的平均电平，并读取 `musicBus.gain.value` 校验压低；无头浏览器无法直接听声，这些是可行的最接近验证。
- **分享与剪贴板**：保存 PNG 通过临时替换 `HTMLAnchorElement.prototype.click` 捕获下载文件名与 `blob:` URL，再 `fetch` 验证 PNG 类型与大小，并把 Blob 放进 `Image` 解码出 1080 × 1440；复制通过重定义 `navigator.clipboard` 与 `document.execCommand` 测试主路径与两级回退；系统分享通过重定义 `navigator.share / canShare` 验证文件附件与状态锁。所有替换在测试内恢复或随页面重载失效。
- **像素级尺寸验收**：`TILE_RATIO === 1`、`TILE_GAP === 0`；在 2 × 4 相邻同色积木区域上采样 17 个点（内部、水平 / 垂直边界两侧、四角附近），断言每个点都不是棋盘底色且满足玫瑰粉的通道关系；并实测 1920 × 1080 / 1440 × 900 / 1366 × 768 / 1024 × 768 / 980 × 800 / 820 × 1180 / 390 × 844 / 360 × 640 的布局尺寸及无横向溢出。
- **棋盘、预览卡片与预览区域等宽验收**：第 4 组与第 11 组分别测量 `#boardFrame` 外宽、`.next-card` 外宽、`.next-wrap` 外宽与 `#boardCanvas` 宽度，断言棋盘外框外宽 = 「下一个」卡片外宽 = 预览区域外宽 = 棋盘 Canvas 宽度（`10 × --cell`）；第 4 组还断言预览区域中心与卡片中心一致；手机端与 360 × 640 小屏断言「下一个」卡片与棋盘左右对齐、水平居中对齐、卡片外缘与预览区域外缘对齐、预览区域左右边缘与棋盘 Canvas 对齐；390 × 844 另断言 `.screen-game` 无纵向滚动（`scrollHeight <= clientHeight + 1`）且触屏键完整位于视口内。1366 × 768、1024 × 768、980 × 800、820 × 1180、360 × 640 逐一在循环中校验外框 = 卡片 = 预览区 = Canvas、窄屏居中对齐与无横向溢出。
- **顶部得分条等宽验收**：手机 390 × 844 下测量 `.score-card` 外宽、左右边缘与棋盘外框比较，断言得分条外宽 = 「下一个」卡片 = 棋盘外框（同为 245 px）且与棋盘左右对齐；并遍历得分条内 `.hud-card__top`、其子元素、`.score-value`、`.score-mobile-stats` 及其子元素的边界框，断言全部落在卡片边框内（含底部）不溢出。980 × 800、820 × 1180、360 × 640 的循环同样校验得分条 = 棋盘 = 「下一个」卡片宽度、得分条与棋盘左右对齐且文字不溢出。实测 360 × 640 下得分条与棋盘均为 160 px，4 位分数 + 3 位消行数 + 99:59 用时组合仍不溢出。
- **操作区对齐与圆角验收**：第 11 组在 1920 × 1080、1440 × 900 及 1366 × 768、1024 × 768 循环中测量 `.keys-card`，断言其外宽与左右边缘等于 `.next-card`（「操作」键位卡与「下一个」卡片对齐）；在 390 × 844、360 × 640、980 × 800、820 × 1180 断言 `.touch-controls` 宽度 = 棋盘宽度、「下一个」卡片宽度，左右边缘与棋盘对齐，首尾 `.touch-btn` 外缘与棋盘对齐且按键不超出棋盘宽度。第 1 组与第 11 组（手机游戏界面）分别遍历 `body *` 全部元素，断言计算四角圆角只允许 `0px` 或 `5px`，并抽样校验 17 个关键选择器为 `5px`、`.diff-summary` 左上为 `0px`。
- **消行烟花验收**：第 5 组对单行 / 双行 / 三行 / 四行 4 个构造局面，在 `lockNow()` 后读取 `game.fireworks`：断言数量 ≥ 行数 × 2（四行每行 3 发共 12 发）、所有 `y = 行号 + 0.5` 落在被消除行上且覆盖每个被消除行、每发火花数 ≥ 12、`delay + duration ≤ 0.9 s`；`advance(420)` 收束并校验棋盘后，再 `advance(600)` 断言 `fireworks.length === 0`，确认烟花快速消失。
- **强制等待上限**：`waitFor` 默认 8 s；音频状态最多等 5 s；保存 / 复制 / 系统分享使用页面内轮询（≤ 2–4 s）再读取结果，避免固定睡眠造成偶发失败。

### 9.3 截图工具（`tools/screenshot.mjs`）

- 与测试共用相同的零依赖 CDP 启动方式，不引用测试文件；默认视口 1440 × 900。
- 依次生成：`square-game-page.png`（主菜单）、`assets/screenshots/day.png`（用 `setBoard` 构造的彩色中盘局面）、`night.png`（同一局面切到黑夜）、`share-poster.png`（从预览 Canvas `toDataURL` 导出）、`share-modal.png`、`mobile-menu.png`（390 × 844）、`mobile-game.png`（390 × 844）、`day-1080p.png`（1920 × 1080，棋盘 470 × 940）。
- 通过 `window.__STACK__` 设置确定的状态（`setGravity(false)`、`setBoard`、`setScore`、`setStats`、`setElapsed`、`theme instant`、`forceGameOver`），不修改任何产品逻辑；结束时若收集到页面异常则以非零状态退出。
- 截图只作文档配图与视觉回归参考，不参与 `node --test`；两者可独立运行。

---

## 10. 字体、许可与设计边界

### 10.1 字体与许可

- 得意黑 Smiley Sans（Atelier Anchor，SIL OFL 1.1）：`assets/fonts/SmileySans-Oblique.ttf.woff2` 为完整字体（约 1.1 MB），构建时 base64 内嵌；界面标题、海报评语与中文字段使用。选择完整字体而非子集是为了让测试中随机构造的文案、海报评语与后续界面改字都不会缺字；代价是 `styles.css` 体积约 1.66 MB，但仅本地加载一次。
- Barlow Condensed（Jeremy Tribby，SIL OFL 1.1）：500 / 600 / 700 / 800 四个字重（每个约 21 KB）内嵌，用于数字、英文标题、键帽与海报数值；正文中文回退到系统无衬线栈。
- `assets/fonts/LICENSE.txt` 保留许可与来源说明。其余代码、视觉、音乐、音效与海报文本均为本项目源码生成。

### 10.2 已知边界与有意的简化

- **棋盘维持 10 × 20**：尺寸调整只改变视觉比例与布局，没有把行列数改成 13 × 26；`ROWS / COLS` 仍是规则层常量。如需更改网格规模，应同步调整 `DANGER_ROWS`、出生位置、测试构图与文档。
- **视口约束**：1440 × 900 下棋盘无法按 1.3 倍完整显示，采用高度受限的最大值（约 394 × 788），左侧栏 302 px，右侧「下一个」预览卡片、卡片内预览区域、棋盘外框与棋盘 Canvas 同为 394 px；1920 × 1080 及以上达到完整 1.3 倍（棋盘 470 × 940，预览卡片 / 预览区 / 棋盘外框均为 470 px）。窄屏（≤ 980 px）把得分条、「下一个」卡与棋盘纵向堆叠：得分条、「下一个」卡片、预览区、棋盘外框与棋盘 Canvas 同为 `10 × --cell` 并左右对齐，390 × 844 下均为 245 px，360 × 640 下均为 160 px，游戏区无需滚动即可完整显示棋盘与触屏键（得分条字号随 `--cell` 缩放，320 px 宽等极窄机型仅 4 位分数 + 3 位行数 + 最长用时同时出现时会有约 3 px 的极端文字溢出）。极小高度（如横屏手机 844 × 390）时游戏区域允许纵向滚动，触屏键位于棋盘下方；390 × 844 与 360 × 640 竖屏均无需纵向滚动。
- **音频自动播放**：遵循浏览器策略，首次交互前不出声；`audio.started === false`。测试环境通过 `--autoplay-policy=no-user-gesture-required` 使 `unlock()` 立即进入 `running`。
- **旋转手感**：采用归一化旋转 + 9 个踢墙偏移，而非完整 SRS 踢墙表；覆盖贴墙、贴地与出生附近的常见情况，I 形在极端堆叠缺口中的踢墙可能比现代 SRS 略保守。
- **Esc 主动退出不记历史**：这是需求 4 与需求 11 之间的有意取舍——只有“游戏失败”才结算并写入记录，避免通过中途退出刷记录或产生大量半局数据；界面通过 Toast 明确告知。
- **无服务端**：没有在线排行榜或云同步；分享通过本地海报 PNG、文案与系统分享完成，链接指向 GitHub 仓库。如需在线榜单需另行引入后端，本项目保持零后端、零账号、零依赖。
- **版本管理与远程仓库**：开发阶段未初始化 Git；收到用户明确要求后，已在项目目录执行 `git init`、提交当前全部代码并推送到 `https://github.com/flyfox-game/tetris.git`（远程 `origin`，`main` 分支）。此后的后续提交或推送仍需用户明确要求（需求 13）。
