/* ==========================================================================
   叠彩 · PASTEL STACK — 常量、规则、难度、纯函数与本地数据模型
   本文件不依赖 DOM / Canvas / Web Audio，可在浏览器与 Node 测试中直接复用。
   ========================================================================== */

const APP_NAME = '叠彩 · PASTEL STACK';
const GITHUB_URL = 'https://github.com/flyfox-game/tetris.git';
const SITE_URL = GITHUB_URL;
const PREFS_KEY = 'pastel-stack-prefs-v1';
const HISTORY_KEY = 'pastel-stack-history-v1';

const COLS = 10;
const ROWS = 20;
const DANGER_ROWS = 2;            // 顶部危险区：第 0–1 行
const SPAWN_Y = DANGER_ROWS;      // 新方块从危险区下方两行出生，避免开局即失败
const CLEAR_MS = 260;             // 消行动画时长
const MAX_RECORDS = 30;           // 本地保留的最近对局条数（累计统计不受此上限影响）
const MAX_FX_PARTICLES = 320;
const TYPE_ORDER = ['I', 'O', 'T', 'L'];
const DIFFICULTY_ORDER = ['easy', 'medium', 'hard'];

/* ───────────────────────── 积木形状（四种经典俄罗斯方块） ───────────────────────── */

const SHAPES = {
  I: {
    name: '长条',
    latin: 'I',
    rotations: [
      [[1, 1, 1, 1]],
      [[1], [1], [1], [1]],
    ],
  },
  O: {
    name: '方块',
    latin: 'O',
    rotations: [
      [[1, 1], [1, 1]],
    ],
  },
  T: {
    name: 'T 形',
    latin: 'T',
    rotations: [
      [[1, 1, 1], [0, 1, 0]],
      [[0, 1], [1, 1], [0, 1]],
      [[0, 1, 0], [1, 1, 1]],
      [[1, 0], [1, 1], [1, 0]],
    ],
  },
  L: {
    name: 'L 形',
    latin: 'L',
    rotations: [
      [[1, 1, 1], [1, 0, 0]],
      [[1, 1], [0, 1], [0, 1]],
      [[0, 0, 1], [1, 1, 1]],
      [[1, 0], [1, 0], [1, 1]],
    ],
  },
};

const LINE_POINTS = [0, 10, 30, 50, 70];
const CLEAR_LABELS = ['', '单行', '双行', '三行', '四行'];
const CLEAR_COLORS = ['', '#B8E6B0', '#A9C8F5', '#C5B3F0', '#FFB48A'];
/* 消行烟花主色：饱和度高于积木浅色，在白天与黑夜的棋盘底上都清晰可见 */
const FIREWORK_COLORS = ['#FF6FA5', '#FFB03A', '#FFD93D', '#4FD6A3', '#49BDF5', '#A98BFF', '#FF8A65'];

/* ───────────────────────── 浅色系随机配色 ───────────────────────── */

const PASTEL_COLORS = [
  '#FFB3C1', // 玫瑰粉
  '#FFD0A8', // 蜜桃
  '#F6E27F', // 奶油黄
  '#B8E6B0', // 开心果
  '#9FE1E0', // 薄荷青
  '#A9C8F5', // 天空蓝
  '#C5B3F0', // 薰衣草
  '#F3B8E6', // 牡丹粉
];
const PASTEL_COLOR_NAMES = ['玫瑰粉', '蜜桃', '奶油黄', '开心果', '薄荷青', '天空蓝', '薰衣草', '牡丹粉'];
const GARBAGE_COLOR = '#D6D1E2';  // 开局预置积木：低饱和浅灰紫，和随机积木区分

/* ───────────────────────── 三档难度 ───────────────────────── */

const DIFFICULTIES = {
  easy: {
    id: 'easy',
    name: '简单',
    latin: 'EASY',
    desc: '慢慢落下，开局有两行带孔积木；长条与方块更常出现。',
    summary: '每格约 0.90 秒 · 最快 0.32 秒 · 开局 2 行带孔积木 · 长条 / 方块权重更高',
    fallMs: 900,
    minFallMs: 320,
    softDropMs: 70,
    rampPer10Lines: 0.035,
    startGarbageRows: 2,
    garbageHoles: 2,
    weights: { I: 0.30, O: 0.30, T: 0.20, L: 0.20 },
    bars: { speed: 1, stack: 2, twist: 1 },
  },
  medium: {
    id: 'medium',
    name: '中等',
    latin: 'MEDIUM',
    desc: '节奏刚好，开局已有两行带孔积木；四种形状均衡登场。',
    summary: '每格约 0.62 秒 · 最快 0.19 秒 · 开局 2 行带孔积木 · 四种形状各占 25%',
    fallMs: 620,
    minFallMs: 190,
    softDropMs: 48,
    rampPer10Lines: 0.05,
    startGarbageRows: 2,
    garbageHoles: 2,
    weights: { I: 0.25, O: 0.25, T: 0.25, L: 0.25 },
    bars: { speed: 2, stack: 2, twist: 2 },
  },
  hard: {
    id: 'hard',
    name: '复杂',
    latin: 'COMPLEX',
    desc: '下落飞快，开局两行带孔积木压阵；T 形与 L 形更常来敲门。',
    summary: '每格约 0.40 秒 · 最快 0.10 秒 · 开局 2 行带孔积木 · T 形 / L 形权重更高',
    fallMs: 400,
    minFallMs: 100,
    softDropMs: 32,
    rampPer10Lines: 0.065,
    startGarbageRows: 2,
    garbageHoles: 2,
    weights: { I: 0.20, O: 0.15, T: 0.30, L: 0.35 },
    bars: { speed: 3, stack: 2, twist: 3 },
  },
};

/* ───────────────────────── 颜色工具与 Canvas 主题 ───────────────────────── */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function hexToRgb(hex) {
  const s = String(hex || '').replace('#', '').trim();
  const full = s.length === 3 ? s.split('').map((ch) => ch + ch).join('') : s;
  const n = parseInt(full, 16);
  if (!Number.isFinite(n) || full.length !== 6) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(rgb) {
  return '#' + rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}

function mixHex(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const k = clamp(Number(t) || 0, 0, 1);
  return rgbToHex([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k]);
}

/** 带透明度的十六进制颜色字符串：hexA('#112233', 0.5) → 'rgba(17,34,51,0.5)' */
function hexA(hex, alpha) {
  const c = hexToRgb(hex);
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + clamp(alpha, 0, 1) + ')';
}

/** WCAG 相对亮度：用于验证所有方块颜色都属浅色系 */
function colorLuminance(hex) {
  const c = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** Canvas 使用的主题颜色（同时供昼夜平滑过渡插值） */
const CANVAS_THEMES = {
  day: {
    canvasBg: '#DDD9EC',
    nextBg: '#ECE8F6',
    grid: '#2B3654',
    danger: '#DC5F59',
    ghost: '#2B3654',
    tileLine: '#202A44',
    shade: '#202A44',
    highlight: '#FFFFFF',
    flash: '#FFFFFF',
    text: '#202A44',
  },
  night: {
    canvasBg: '#101932',
    nextBg: '#141D39',
    grid: '#F5F0E7',
    danger: '#FF8F82',
    ghost: '#F5F0E7',
    tileLine: '#050916',
    shade: '#050916',
    highlight: '#FFFFFF',
    flash: '#FFFFFF',
    text: '#F5F0E7',
  },
};
const CANVAS_THEME_KEYS = Object.keys(CANVAS_THEMES.day);

function mixCanvasTheme(mix) {
  const t = clamp(Number(mix) || 0, 0, 1);
  const out = {};
  for (const key of CANVAS_THEME_KEYS) {
    out[key] = mixHex(CANVAS_THEMES.day[key], CANVAS_THEMES.night[key], t);
  }
  return out;
}

/* ───────────────────────── 难度与纯规则函数 ───────────────────────── */

function getDifficulty(id) {
  return DIFFICULTIES[id] || DIFFICULTIES.medium;
}

/**
 * 当前下落节奏（毫秒 / 格）。
 * - 难度决定初始间隔、最快间隔与每 10 行的提速幅度；
 * - softDrop 为真时取 softDropMs 与当前间隔 30% 的较小值，保证始终明显加速。
 */
function getFallInterval(difficultyId, lines, softDrop) {
  const d = getDifficulty(difficultyId);
  const cleared = Math.max(0, Number(lines) || 0);
  const steps = Math.floor(cleared / 10);
  const normal = Math.max(d.minFallMs, d.fallMs * Math.pow(1 - d.rampPer10Lines, steps));
  if (!softDrop) return Math.round(normal);
  return Math.max(20, Math.round(Math.min(d.softDropMs, normal * 0.3)));
}

/** 按难度权重随机抽取方块类型；rng 可注入以便测试 */
function pickType(difficultyId, rng = Math.random) {
  const d = getDifficulty(difficultyId);
  const roll = clamp(Number(rng()), 0, 0.999999999);
  let acc = 0;
  for (const type of TYPE_ORDER) {
    acc += d.weights[type] || 0;
    if (roll < acc) return type;
  }
  return 'L';
}

/** 从浅色系中随机取色；avoidColor 用于避免连续两块完全同色 */
function pickPastelColor(rng = Math.random, avoidColor = null) {
  const pool = PASTEL_COLORS.filter((c) => c !== avoidColor);
  const list = pool.length ? pool : PASTEL_COLORS;
  const idx = Math.floor(clamp(Number(rng()), 0, 0.999999999) * list.length);
  return list[idx];
}

function shapeWidth(matrix) {
  return matrix[0].length;
}

function shapeHeight(matrix) {
  return matrix.length;
}

function createPiece(type, rng = Math.random, avoidColor = null) {
  const kind = SHAPES[type] ? type : 'I';
  const matrix = SHAPES[kind].rotations[0];
  return {
    type: kind,
    rot: 0,
    x: Math.floor((COLS - shapeWidth(matrix)) / 2),
    y: SPAWN_Y,
    color: pickPastelColor(rng, avoidColor),
  };
}

function getShapeMatrix(type, rot) {
  const shape = SHAPES[type];
  if (!shape) return null;
  const list = shape.rotations;
  const r = ((Number(rot) || 0) % list.length + list.length) % list.length;
  return list[r];
}

/** 返回方块当前占据的格子坐标 [[x, y], ...] */
function getPieceCells(piece) {
  if (!piece) return [];
  const matrix = getShapeMatrix(piece.type, piece.rot);
  if (!matrix) return [];
  const cells = [];
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c]) cells.push([piece.x + c, piece.y + r]);
    }
  }
  return cells;
}

function createEmptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

/** 碰撞检测：越界（含顶部以上）或与已固定格子重叠均视为碰撞 */
function collides(board, piece) {
  if (!piece) return true;
  for (const [x, y] of getPieceCells(piece)) {
    if (x < 0 || x >= COLS || y >= ROWS || y < 0) return true;
    if (board[y][x]) return true;
  }
  return false;
}

const ROTATION_KICKS = [
  [0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0],
  [0, -1], [-1, -1], [1, -1], [0, -2],
];

/** 计算顺时针旋转后的候选方块（不检查碰撞）；O 形只有一个旋转态 */
function applyRotation(piece, dir = 1) {
  const count = SHAPES[piece.type].rotations.length;
  const rot = ((piece.rot + dir) % count + count) % count;
  return { type: piece.type, rot, x: piece.x, y: piece.y, color: piece.color };
}

/** 尝试旋转并依次尝试踢墙偏移；全部失败返回 null */
function rotatePiece(board, piece, dir = 1) {
  const rotated = applyRotation(piece, dir);
  for (const [dx, dy] of ROTATION_KICKS) {
    const candidate = { ...rotated, x: rotated.x + dx, y: rotated.y + dy };
    if (!collides(board, candidate)) return candidate;
  }
  return null;
}

/** 幽灵落点：当前方块笔直下落到底时的 y 坐标 */
function getGhostY(board, piece) {
  if (!piece) return 0;
  let y = piece.y;
  while (!collides(board, { ...piece, y: y + 1 })) {
    y++;
    if (y > ROWS + 4) break;
  }
  return y;
}

function findFullRows(board) {
  const rows = [];
  for (let r = 0; r < board.length; r++) {
    let full = true;
    for (let c = 0; c < COLS; c++) {
      if (!board[r][c]) { full = false; break; }
    }
    if (full) rows.push(r);
  }
  return rows;
}

/** 返回消除指定行后的新棋盘（不修改入参），上方补齐空行 */
function clearRowsFromBoard(board, rows) {
  const drop = new Set(rows);
  const kept = [];
  for (let r = 0; r < board.length; r++) {
    if (!drop.has(r)) kept.push(board[r].slice());
  }
  while (kept.length < ROWS) kept.unshift(Array(COLS).fill(null));
  return kept.slice(-ROWS);
}

function createRunStats() {
  return {
    lines: 0,
    clearEvents: 0,
    singles: 0,
    doubles: 0,
    triples: 0,
    tetrises: 0,
    maxCombo: 0,
  };
}

function scoreForLines(n) {
  return LINE_POINTS[n] || 0;
}

function shuffled(arr, rng = Math.random) {
  const list = arr.slice();
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(clamp(Number(rng()), 0, 0.999999999) * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

/** 按难度生成开局棋盘：三档难度初始行高统一为 2 行；每行随机留出 2 个孔（共 8 格预置积木） */
function createGarbageBoard(difficultyId, rng = Math.random) {
  const d = getDifficulty(difficultyId);
  const board = createEmptyBoard();
  const count = Math.min(ROWS - 2, Math.max(0, d.startGarbageRows));
  if (count <= 0) return board;
  const holes = clamp(d.garbageHoles || 1, 1, COLS - 1);
  for (let i = 0; i < count; i++) {
    const r = ROWS - 1 - i;
    const holeCols = new Set(shuffled(Array.from({ length: COLS }, (_, c) => c), rng).slice(0, holes));
    for (let c = 0; c < COLS; c++) {
      if (!holeCols.has(c)) board[r][c] = GARBAGE_COLOR;
    }
  }
  return board;
}

/** 当前棋盘（含活动方块）最高被占用的行号，越小越接近顶部 */
function getTopRow(board, current) {
  let top = ROWS;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (board[r][c]) { top = Math.min(top, r); break; }
    }
    if (top < ROWS) break;
  }
  if (current) top = Math.min(top, current.y);
  return top;
}

function isDangerState(board, current) {
  return getTopRow(board, current) <= DANGER_ROWS + 2;
}

/* ───────────────────────── 时间与格式化 ───────────────────────── */

function formatDuration(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return (m < 100 ? pad2(m) : String(m)) + ':' + pad2(s);
}

function formatDate(ts, withTime = true) {
  const t = Number(ts);
  const d = new Date(Number.isFinite(t) && t > 0 ? t : Date.now());
  const date = d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate());
  if (!withTime) return date;
  return date + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

function formatNumber(n) {
  return Math.round(Number(n) || 0).toLocaleString('en-US');
}

/* ───────────────────────── 本地偏好与历史数据模型 ───────────────────────── */

function defaultPrefs() {
  return { difficulty: 'medium', theme: 'day', muted: false };
}

function normalizePrefs(raw) {
  const out = defaultPrefs();
  if (!raw || typeof raw !== 'object') return out;
  if (DIFFICULTY_ORDER.includes(raw.difficulty)) out.difficulty = raw.difficulty;
  if (raw.theme === 'night' || raw.theme === 'day') out.theme = raw.theme;
  out.muted = !!raw.muted;
  return out;
}

function getStorage(storage) {
  if (storage) return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (e) {
    return null;
  }
}

function readStorageJson(key, storage) {
  const s = getStorage(storage);
  if (!s) return null;
  try {
    const text = s.getItem(key);
    return text ? JSON.parse(text) : null;
  } catch (e) {
    return null;
  }
}

function writeStorageJson(key, value, storage) {
  const s = getStorage(storage);
  if (!s) return false;
  try {
    s.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    return false;
  }
}

function loadPrefs(storage) {
  return normalizePrefs(readStorageJson(PREFS_KEY, storage));
}

function savePrefs(prefs, storage) {
  return writeStorageJson(PREFS_KEY, normalizePrefs(prefs), storage);
}

function toNonNegInt(v, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.round(n));
}

function createEmptyHistory() {
  const byDifficulty = {};
  for (const id of DIFFICULTY_ORDER) {
    byDifficulty[id] = { games: 0, bestScore: 0, lines: 0 };
  }
  return {
    version: 1,
    totals: {
      games: 0,
      score: 0,
      lines: 0,
      clearEvents: 0,
      singles: 0,
      doubles: 0,
      triples: 0,
      tetrises: 0,
      bestCombo: 0,
      bestScore: 0,
      playMs: 0,
      byDifficulty,
    },
    records: [],
  };
}

function normalizeRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!DIFFICULTY_ORDER.includes(raw.difficulty)) return null;
  const date = toNonNegInt(raw.date, 0);
  if (!date) return null;
  const score = toNonNegInt(raw.score, 0);
  const singles = toNonNegInt(raw.singles, 0);
  const doubles = toNonNegInt(raw.doubles, 0);
  const triples = toNonNegInt(raw.triples, 0);
  const tetrises = toNonNegInt(raw.tetrises, 0);
  const clearEvents = Math.max(toNonNegInt(raw.clearEvents, 0), singles + doubles + triples + tetrises);
  const lines = Math.max(toNonNegInt(raw.lines, 0), singles + 2 * doubles + 3 * triples + 4 * tetrises);
  let maxCombo = toNonNegInt(raw.maxCombo, 0);
  if (tetrises > 0) maxCombo = Math.max(maxCombo, 4);
  else if (triples > 0) maxCombo = Math.max(maxCombo, 3);
  else if (doubles > 0) maxCombo = Math.max(maxCombo, 2);
  else if (singles > 0) maxCombo = Math.max(maxCombo, 1);
  const durationMs = toNonNegInt(raw.durationMs, 0);
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 64) : 'r' + date + '-' + score + '-' + lines,
    score,
    difficulty: raw.difficulty,
    lines,
    clearEvents,
    singles,
    doubles,
    triples,
    tetrises,
    maxCombo,
    durationMs,
    date,
    newBest: !!raw.newBest,
  };
}

function normalizeTotals(raw) {
  const t = raw && typeof raw === 'object' ? raw : {};
  const totals = createEmptyHistory().totals;
  for (const key of ['games', 'score', 'lines', 'clearEvents', 'singles', 'doubles', 'triples', 'tetrises', 'bestCombo', 'bestScore', 'playMs']) {
    totals[key] = toNonNegInt(t[key], 0);
  }
  const by = t.byDifficulty && typeof t.byDifficulty === 'object' ? t.byDifficulty : {};
  for (const id of DIFFICULTY_ORDER) {
    const item = by[id] && typeof by[id] === 'object' ? by[id] : {};
    totals.byDifficulty[id] = {
      games: toNonNegInt(item.games, 0),
      bestScore: toNonNegInt(item.bestScore, 0),
      lines: toNonNegInt(item.lines, 0),
    };
  }
  return totals;
}

function normalizeHistory(raw) {
  const out = createEmptyHistory();
  if (!raw || typeof raw !== 'object') return out;
  const records = (Array.isArray(raw.records) ? raw.records : [])
    .map(normalizeRecord)
    .filter(Boolean)
    .sort((a, b) => b.date - a.date)
    .slice(0, MAX_RECORDS);
  out.records = records;

  if (raw.totals && typeof raw.totals === 'object') {
    out.totals = normalizeTotals(raw.totals);
    // 没有任何对局的难度不应残留“最佳成绩 / 消行数”
    for (const id of DIFFICULTY_ORDER) {
      const d = out.totals.byDifficulty[id];
      if (d.games === 0) {
        d.bestScore = 0;
        d.lines = 0;
      }
    }
  } else if (records.length) {
    // 只有记录没有汇总时，从记录推导汇总，保证脏数据也能正常展示
    const t = out.totals;
    for (const r of records) {
      t.games++;
      t.score += r.score;
      t.lines += r.lines;
      t.clearEvents += r.clearEvents;
      t.singles += r.singles;
      t.doubles += r.doubles;
      t.triples += r.triples;
      t.tetrises += r.tetrises;
      t.bestCombo = Math.max(t.bestCombo, r.maxCombo);
      t.bestScore = Math.max(t.bestScore, r.score);
      t.playMs += r.durationMs;
      const d = t.byDifficulty[r.difficulty];
      d.games++;
      d.bestScore = Math.max(d.bestScore, r.score);
      d.lines += r.lines;
    }
  }
  for (const r of records) {
    const d = out.totals.byDifficulty[r.difficulty];
    d.bestScore = Math.max(d.bestScore, r.score);
    out.totals.bestScore = Math.max(out.totals.bestScore, r.score);
  }
  return out;
}

/**
 * 把一局结束的成绩并入历史（纯函数，不修改入参）。
 * run: { score, difficulty, lines, singles, doubles, triples, tetrises, maxCombo, durationMs, date? }
 * 返回：{ history, record, newBest, prevBest }
 * newBest 表示刷新了「该难度」的历史最佳（0 分不算新纪录）。
 */
function recordRun(history, run, rng = Math.random) {
  const base = normalizeHistory(history);
  const src = run && typeof run === 'object' ? run : {};
  const difficulty = DIFFICULTY_ORDER.includes(src.difficulty) ? src.difficulty : 'medium';
  const score = toNonNegInt(src.score, 0);
  const singles = toNonNegInt(src.singles, 0);
  const doubles = toNonNegInt(src.doubles, 0);
  const triples = toNonNegInt(src.triples, 0);
  const tetrises = toNonNegInt(src.tetrises, 0);
  const clearEvents = Math.max(toNonNegInt(src.clearEvents, 0), singles + doubles + triples + tetrises);
  const lines = Math.max(toNonNegInt(src.lines, 0), singles + 2 * doubles + 3 * triples + 4 * tetrises);
  let maxCombo = toNonNegInt(src.maxCombo, 0);
  if (tetrises > 0) maxCombo = Math.max(maxCombo, 4);
  else if (triples > 0) maxCombo = Math.max(maxCombo, 3);
  else if (doubles > 0) maxCombo = Math.max(maxCombo, 2);
  else if (singles > 0) maxCombo = Math.max(maxCombo, 1);
  const durationMs = toNonNegInt(src.durationMs, 0);
  const date = toNonNegInt(src.date, 0) || Date.now();
  const prevBest = base.totals.byDifficulty[difficulty].bestScore;
  const newBest = score > 0 && score > prevBest;
  const record = {
    id: typeof src.id === 'string' && src.id ? src.id.slice(0, 64) : 'r' + date + '-' + base.totals.games + '-' + Math.floor(clamp(Number(rng()), 0, 0.999999) * 1e6),
    score,
    difficulty,
    lines,
    clearEvents,
    singles,
    doubles,
    triples,
    tetrises,
    maxCombo,
    durationMs,
    date,
    newBest,
  };

  const totals = normalizeTotals(base.totals);
  totals.games += 1;
  totals.score += score;
  totals.lines += lines;
  totals.clearEvents += clearEvents;
  totals.singles += singles;
  totals.doubles += doubles;
  totals.triples += triples;
  totals.tetrises += tetrises;
  totals.bestCombo = Math.max(totals.bestCombo, maxCombo);
  totals.bestScore = Math.max(totals.bestScore, score);
  totals.playMs += durationMs;
  const d = totals.byDifficulty[difficulty];
  d.games += 1;
  d.bestScore = Math.max(d.bestScore, score);
  d.lines += lines;

  const next = {
    version: 1,
    totals,
    records: [record, ...base.records].slice(0, MAX_RECORDS),
  };
  return { history: next, record, newBest, prevBest };
}

function loadHistory(storage) {
  return normalizeHistory(readStorageJson(HISTORY_KEY, storage));
}

function saveHistory(history, storage) {
  return writeStorageJson(HISTORY_KEY, normalizeHistory(history), storage);
}

/** 读取 → 合并本局 → 写回 localStorage；返回 recordRun 的结果 */
function saveRunToStorage(run, storage) {
  const result = recordRun(loadHistory(storage), run);
  saveHistory(result.history, storage);
  return result;
}
