/* ==========================================================================
   叠彩 · PASTEL STACK — 合并后的游戏脚本（经典脚本，无模块、无第三方依赖）
   纯原生 JavaScript + Canvas 2D + Web Audio API 实时合成音频。
   本文件由 src/ 源码合并生成；修改源码后运行 node tools/build.mjs 重新生成。
   直接双击 index.html 即可离线运行，无需构建或联网。
   ========================================================================== */
(function () {
  'use strict';

  /* ───────────── 00-config.js ───────────── */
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

  /* ───────────── 10-audio.js ───────────── */
/* ==========================================================================
   叠彩 · PASTEL STACK — Web Audio 实时音频引擎
   - 背景音乐：白昼 / 黑夜两套编曲，16 步音序器提前调度，贯穿菜单、游戏、暂停与结算；
   - 四档消行提示音：单行 / 双行 / 三行 / 四行各自独立的旋律、低音与闪光层；
   - 其余音效：移动、旋转、落定、开始、结束、退出与界面点击；
   - 不加载任何音频文件，全部由振荡器、噪声与滤波器实时合成。
   ========================================================================== */

const MUSIC_SONGS = {
  day: {
    bpm: 104,
    // Fmaj7 – G6 – Em7 – Am7
    chords: [
      [53, 57, 60, 64],
      [55, 59, 62, 64],
      [52, 55, 59, 62],
      [57, 60, 64, 67],
    ],
    bass: [41, 43, 40, 45],
    arp: [
      [0, 1, 2, 3, 2, 1, 2, 3],
      [0, 2, 1, 3, 2, 3, 1, 2],
      [1, 2, 3, 2, 1, 0, 1, 2],
      [0, 1, 3, 2, 3, 1, 2, 3],
    ],
  },
  night: {
    bpm: 84,
    // Am9 – Fmaj7 – Cmaj7 – G6
    chords: [
      [57, 60, 64, 67, 71],
      [53, 57, 60, 64],
      [48, 52, 55, 59],
      [55, 59, 62, 64],
    ],
    bass: [45, 41, 36, 43],
    bells: [
      [0, 2, 4, 3, 2, 1],
      [1, 2, 4, 3, 2, 0],
      [0, 1, 3, 2, 4, 3],
      [1, 3, 2, 4, 3, 1],
    ],
  },
};

const MUSIC_SCENE_GAIN = {
  menu: 0.9,
  playing: 1.0,
  paused: 0.22,
  gameover: 0.72,
};

/** 四档消行提示音配方：音高序列、节奏、音色与低音层全部不同 */
const LINE_CLEAR_RECIPES = {
  1: {
    label: '单行 · 清脆双击',
    points: 10,
    notes: [1046.5, 1568.0],
    steps: [0, 0.055],
    dur: 0.24,
    type: 'triangle',
    vol: 0.15,
    bass: [523.25],
    bassDur: 0.22,
    bassVol: 0.07,
  },
  2: {
    label: '双行 · 上行三连音',
    points: 30,
    notes: [659.25, 987.77, 1318.51],
    steps: [0, 0.065, 0.13],
    dur: 0.28,
    type: 'triangle',
    vol: 0.14,
    bass: [329.63, 493.88],
    bassDur: 0.32,
    bassVol: 0.075,
  },
  3: {
    label: '三行 · 五音琶音',
    points: 50,
    notes: [587.33, 783.99, 987.77, 1318.51, 1567.98],
    steps: [0, 0.055, 0.11, 0.165, 0.22],
    dur: 0.34,
    type: 'sine',
    vol: 0.15,
    bass: [293.66, 392.0],
    bassDur: 0.4,
    bassVol: 0.08,
  },
  4: {
    label: '四行 · 四连凯歌',
    points: 70,
    notes: [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0],
    steps: [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.32],
    dur: 0.5,
    type: 'triangle',
    vol: 0.13,
    bass: [130.81, 196.0, 261.63],
    bassDur: 0.6,
    bassVol: 0.09,
  },
};

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.started = false;
    this.muted = false;
    this.mood = 'day';
    this.scene = 'menu';
    this.musicLevel = MUSIC_SCENE_GAIN.menu;
    this.musicSteps = 0;
    this.step = 0;
    this.bar = 0;
    this.nextNoteTime = 0;
    this.musicTimer = null;
    this.sfxLog = [];
    this.sfxSeq = 0;
    this.noiseBuffer = null;
  }

  get state() {
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  /** 首次用户交互时创建 / 恢复 AudioContext 并启动配乐调度器 */
  unlock() {
    const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
    if (!AC) return Promise.resolve(false);
    if (!this.ctx) {
      try {
        this._createContext(AC);
      } catch (e) {
        return Promise.resolve(false);
      }
    }
    let resumed;
    try {
      resumed = this.ctx.state === 'suspended' ? this.ctx.resume() : Promise.resolve();
    } catch (e) {
      resumed = Promise.resolve();
    }
    this.started = true;
    if (!this.musicTimer) {
      this.nextNoteTime = this.ctx.currentTime + 0.06;
      this.musicTimer = setInterval(() => this._scheduler(), 28);
    }
    return Promise.resolve(resumed)
      .then(() => {
        this._applyGains(false);
        this._scheduler();
        return true;
      })
      .catch(() => true);
  }

  _createContext(AC) {
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;

    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -18;
    this.comp.knee.value = 22;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.005;
    this.comp.release.value = 0.22;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.levelData = new Uint8Array(this.analyser.fftSize);

    this.master.connect(this.comp);
    this.comp.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);

    // 轻量回声：给主旋律、铃音与四连音效一点空间感
    this.delay = ctx.createDelay(1.0);
    this.delay.delayTime.value = 0.29;
    this.delayFilter = ctx.createBiquadFilter();
    this.delayFilter.type = 'lowpass';
    this.delayFilter.frequency.value = 2300;
    this.delayFeedback = ctx.createGain();
    this.delayFeedback.gain.value = 0.26;
    this.delayWet = ctx.createGain();
    this.delayWet.gain.value = 0.42;
    this.delay.connect(this.delayFilter);
    this.delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delay);
    this.delayFilter.connect(this.delayWet);
    this.delayWet.connect(this.musicBus);

    // 1 秒白噪声缓冲，所有噪声类音色共享
    const len = Math.max(1, Math.floor(ctx.sampleRate));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    this.ready = true;
    this._applyGains(true);
  }

  _applyGains(immediate) {
    if (!this.ctx || !this.master) return;
    this.musicLevel = MUSIC_SCENE_GAIN[this.scene] || MUSIC_SCENE_GAIN.menu;
    const now = this.ctx.currentTime;
    const set = (param, value) => {
      try {
        param.cancelScheduledValues(now);
        if (immediate) param.setValueAtTime(value, now);
        else param.setTargetAtTime(value, now, 0.06);
      } catch (e) {
        try { param.value = value; } catch (e2) { /* 忽略 */ }
      }
    };
    set(this.master.gain, this.muted ? 0 : 1);
    set(this.musicBus.gain, this.musicLevel * 0.86);
    set(this.sfxBus.gain, 0.95);
  }

  setMuted(muted) {
    this.muted = !!muted;
    this._applyGains(false);
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  setMood(mood) {
    this.mood = mood === 'night' ? 'night' : 'day';
  }

  setScene(scene) {
    if (!Object.prototype.hasOwnProperty.call(MUSIC_SCENE_GAIN, scene)) return;
    this.scene = scene;
    this._applyGains(false);
  }

  /** 主输出当前 RMS 电平（0–1），用于验证配乐确实在持续出声 */
  getLevel() {
    if (!this.ready || !this.analyser || !this.levelData) return 0;
    if (this.ctx.state !== 'running') return 0;
    try {
      this.analyser.getByteTimeDomainData(this.levelData);
      let sum = 0;
      for (let i = 0; i < this.levelData.length; i++) {
        const v = (this.levelData[i] - 128) / 128;
        sum += v * v;
      }
      return Math.sqrt(sum / this.levelData.length);
    } catch (e) {
      return 0;
    }
  }

  sfxEntries(name, sinceSeq = 0) {
    return this.sfxLog.filter((e) => e.name === name && e.seq > sinceSeq);
  }

  _log(entry) {
    const full = {
      seq: ++this.sfxSeq,
      at: Math.round(typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()),
      ...entry,
    };
    this.sfxLog.push(full);
    if (this.sfxLog.length > 400) this.sfxLog.splice(0, this.sfxLog.length - 400);
    return full;
  }

  /* ───────────────────────── 底层合成原语 ───────────────────────── */

  _tone(opt) {
    if (!this.ready || !this.ctx) return;
    const c = this.ctx;
    const o = opt || {};
    const t = Math.max(o.t == null ? c.currentTime : o.t, c.currentTime + 0.001);
    const dur = Math.max(0.025, o.dur == null ? 0.2 : o.dur);
    const freq = Math.max(20, o.freq || 440);
    const osc = c.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.slideTo), t + dur);
    if (o.detune) osc.detune.setValueAtTime(o.detune, t);

    const gain = c.createGain();
    const vol = Math.max(0.0002, o.vol == null ? 0.1 : o.vol);
    const attack = Math.min(Math.max(0.002, o.attack == null ? 0.006 : o.attack), dur * 0.6);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    let tail = osc;
    if (o.filter) {
      const flt = c.createBiquadFilter();
      flt.type = o.filter.type || 'lowpass';
      flt.frequency.setValueAtTime(o.filter.freq || 1200, t);
      flt.Q.value = o.filter.q == null ? 0.7 : o.filter.q;
      tail.connect(flt);
      tail = flt;
    }
    let out = tail;
    if (o.pan && typeof c.createStereoPanner === 'function') {
      const panner = c.createStereoPanner();
      panner.pan.setValueAtTime(o.pan, t);
      tail.connect(panner);
      out = panner;
    }
    out.connect(gain);
    gain.connect(o.dest || this.sfxBus);
    if (o.send && this.delay) {
      const send = c.createGain();
      send.gain.value = o.send;
      gain.connect(send);
      send.connect(this.delay);
    }
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  _noise(opt) {
    if (!this.ready || !this.ctx || !this.noiseBuffer) return;
    const c = this.ctx;
    const o = opt || {};
    const t = Math.max(o.t == null ? c.currentTime : o.t, c.currentTime + 0.001);
    const dur = Math.max(0.025, o.dur == null ? 0.12 : o.dur);
    const src = c.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = c.createBiquadFilter();
    flt.type = o.filterType || 'bandpass';
    const f0 = o.freq || 1500;
    flt.frequency.setValueAtTime(f0, t);
    if (o.freqEnd) flt.frequency.exponentialRampToValueAtTime(Math.max(40, o.freqEnd), t + dur);
    flt.Q.value = o.q == null ? 0.8 : o.q;

    const gain = c.createGain();
    const vol = Math.max(0.0002, o.vol == null ? 0.06 : o.vol);
    const attack = Math.min(Math.max(0.002, o.attack == null ? 0.004 : o.attack), dur * 0.5);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(flt);
    flt.connect(gain);
    gain.connect(o.dest || this.sfxBus);
    src.start(t, Math.random() * Math.max(0.01, 0.8 - Math.min(dur, 0.7)));
    src.stop(t + dur + 0.04);
  }

  /* ───────────────────────── 背景音乐编曲与调度 ───────────────────────── */

  _scheduler() {
    if (!this.ctx || !this.ready) return;
    const now = this.ctx.currentTime;
    if (this.ctx.state !== 'running') {
      this.nextNoteTime = now + 0.05;
      return;
    }
    if (this.nextNoteTime < now - 0.15) this.nextNoteTime = now + 0.04;
    let guard = 0;
    while (this.nextNoteTime < now + 0.14 && guard < 16) {
      const mood = this.mood;
      this._scheduleStep(this.step, this.bar, this.nextNoteTime, mood);
      const bpm = (MUSIC_SONGS[mood] || MUSIC_SONGS.day).bpm;
      this.nextNoteTime += 60 / bpm / 4;
      this.musicSteps++;
      this.step++;
      if (this.step >= 16) {
        this.step = 0;
        this.bar++;
      }
      guard++;
    }
  }

  _scheduleStep(step, bar, t, mood) {
    const song = MUSIC_SONGS[mood] || MUSIC_SONGS.day;
    const b = ((bar % 4) + 4) % 4;
    const chord = song.chords[b];
    const root = song.bass[b];
    const sd = 60 / song.bpm / 4;
    const at = (idx) => chord[((idx % chord.length) + chord.length) % chord.length];

    if (mood === 'night') {
      if (step === 0) {
        this._pad(chord.map((n) => n + 12), t, sd * 16, 760, 0.023);
        this._pad([root + 24, root + 31], t, sd * 16, 520, 0.014);
      }
      if (step === 0 || step === 8) this._kick(t, step === 0 ? 0.27 : 0.2);
      if (step === 4 || step === 12) this._rim(t, 0.05);
      if (step === 2 || step === 6 || step === 10 || step === 14) {
        this._hat(t, step === 14 ? 0.022 : 0.016, step === 14);
      }
      if (step === 0) this._bassMidi(root, t, sd * 6, 0.115);
      if (step === 6) this._bassMidi(root, t, sd * 2.4, 0.085);
      if (step === 8) this._bassMidi(root, t, sd * 5.5, 0.105);
      if (step === 14) this._bassMidi(root + 12, t, sd * 2, 0.06);
      const bellSteps = [0, 3, 6, 10, 12];
      const bi = bellSteps.indexOf(step);
      if (bi >= 0) {
        const n = at(song.bells[b][bi]) + 24;
        this._bell(n, t, sd * 7, 0.042);
        this._pluck(n - 12, t, sd * 3, 0.022, 'sine', 0.32);
      }
      return;
    }

    if (step === 0) this._pad(chord.map((n) => n + 12), t, sd * 16 * 0.98, 1100, 0.017);
    if (step === 0 || step === 8 || step === 10) this._kick(t, step === 0 ? 0.34 : 0.23);
    if (step === 4 || step === 12) this._rim(t, 0.07);
    if (step % 2 === 0) this._hat(t, step % 4 === 2 ? 0.025 : 0.012, step === 14);
    if (step === 0) this._bassMidi(root, t, sd * 4.6, 0.11);
    if (step === 6) this._bassMidi(root, t, sd * 2.6, 0.092);
    if (step === 8) this._bassMidi(root, t, sd * 3.2, 0.102);
    if (step === 11) this._bassMidi(root + 7, t, sd * 1.8, 0.078);
    if (step === 14) this._bassMidi(root, t, sd * 1.9, 0.088);
    if (step % 2 === 0) {
      const idx = song.arp[b][step / 2];
      this._pluck(at(idx) + 12, t, sd * 2.4, 0.052, 'triangle', 0.3);
    }
    if (step === 4) this._pluck(at(2) + 24, t + sd * 0.5, sd * 1.6, 0.021, 'sine', 0.34);
    if (step === 14) this._bell(at(3) + 24, t, sd * 4.5, 0.03);
  }

  _kick(t, vol) {
    this._tone({ type: 'sine', freq: 132, slideTo: 48, t, dur: 0.22, vol, attack: 0.004, dest: this.musicBus });
    this._noise({ t, dur: 0.022, vol: vol * 0.14, filterType: 'lowpass', freq: 1300, dest: this.musicBus });
  }

  _rim(t, vol) {
    this._noise({ t, dur: 0.09, vol, filterType: 'bandpass', freq: 1750, q: 0.9, dest: this.musicBus });
    this._tone({ type: 'triangle', freq: 210, slideTo: 160, t, dur: 0.05, vol: vol * 0.65, dest: this.musicBus });
  }

  _hat(t, vol, open) {
    this._noise({ t, dur: open ? 0.15 : 0.045, vol, filterType: 'highpass', freq: 7000, dest: this.musicBus });
  }

  _bassMidi(midi, t, dur, vol) {
    const freq = midiToHz(midi);
    this._tone({ type: 'triangle', freq, t, dur, vol, attack: 0.012, dest: this.musicBus });
    this._tone({ type: 'sine', freq: freq / 2, t, dur, vol: vol * 0.45, attack: 0.015, dest: this.musicBus });
  }

  _pad(midiNotes, t, dur, cutoff, vol) {
    midiNotes.forEach((m, i) => {
      this._tone({
        type: 'sawtooth',
        freq: midiToHz(m),
        t,
        dur,
        vol,
        attack: Math.min(0.55, dur * 0.35),
        detune: (i % 2 === 0 ? 1 : -1) * (4 + i),
        filter: { type: 'lowpass', freq: cutoff, q: 0.5 },
        dest: this.musicBus,
        send: 0.14,
      });
    });
  }

  _pluck(midi, t, dur, vol, type, send) {
    const freq = midiToHz(midi);
    this._tone({ type: type || 'triangle', freq, t, dur, vol, attack: 0.004, dest: this.musicBus, send: send || 0 });
    this._tone({ type: 'sine', freq: freq * 2, t, dur: dur * 0.6, vol: vol * 0.22, attack: 0.003, dest: this.musicBus, send: (send || 0) * 0.6 });
  }

  _bell(midi, t, dur, vol) {
    const freq = midiToHz(midi);
    this._tone({ type: 'sine', freq, t, dur, vol, attack: 0.004, dest: this.musicBus, send: 0.32 });
    this._tone({ type: 'sine', freq: freq * 2.01, t, dur: dur * 0.55, vol: vol * 0.26, attack: 0.003, dest: this.musicBus, send: 0.24 });
  }

  /* ───────────────────────── 游戏音效 ───────────────────────── */

  playClick() {
    this._log({ name: 'click', notes: [880] });
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.005;
    this._tone({ type: 'sine', freq: 880, t, dur: 0.045, vol: 0.055, attack: 0.003 });
  }

  playSelect() {
    this._log({ name: 'select', notes: [659.25, 880] });
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.005;
    this._tone({ type: 'triangle', freq: 659.25, t, dur: 0.07, vol: 0.06 });
    this._tone({ type: 'triangle', freq: 880, t: t + 0.05, dur: 0.09, vol: 0.055 });
  }

  playStart() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    this._log({ name: 'start', notes: notes.slice() });
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.015;
    notes.forEach((f, i) => {
      this._tone({ type: 'triangle', freq: f, t: t + i * 0.07, dur: 0.22, vol: 0.085, attack: 0.005, send: 0.2 });
      this._tone({ type: 'sine', freq: f * 2, t: t + i * 0.07, dur: 0.16, vol: 0.025, attack: 0.004, send: 0.18 });
    });
    this._tone({ type: 'sine', freq: 130.81, t, dur: 0.42, vol: 0.12, attack: 0.02 });
  }

  playMove() {
    this._log({ name: 'move', notes: [392.0] });
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.003;
    this._tone({ type: 'sine', freq: 392, slideTo: 428, t, dur: 0.04, vol: 0.034, attack: 0.003 });
  }

  playRotate() {
    const notes = [523.25, 659.25];
    this._log({ name: 'rotate', notes: notes.slice() });
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.004;
    this._tone({ type: 'triangle', freq: notes[0], t, dur: 0.055, vol: 0.065, attack: 0.003 });
    this._tone({ type: 'triangle', freq: notes[1], t: t + 0.035, dur: 0.075, vol: 0.06, attack: 0.003 });
  }

  playLock() {
    const notes = [130.81];
    this._log({ name: 'lock', notes: notes.slice() });
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.004;
    this._tone({ type: 'sine', freq: 155, slideTo: 76, t, dur: 0.11, vol: 0.12, attack: 0.003 });
    this._noise({ t, dur: 0.035, vol: 0.035, filterType: 'lowpass', freq: 900 });
  }

  /** 消行提示音：1–4 行各用独立配方，连续消除多行时旋律、层次与时长明显不同 */
  playLineClear(linesInput) {
    const lines = clamp(Math.round(Number(linesInput) || 1), 1, 4);
    const recipe = LINE_CLEAR_RECIPES[lines];
    this._log({
      name: 'lineClear',
      lines,
      points: recipe.points,
      notes: recipe.notes.slice(),
      label: recipe.label,
    });
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.015;
    const dest = this.sfxBus;

    recipe.notes.forEach((f, i) => {
      const at = t + recipe.steps[i];
      this._tone({ type: recipe.type, freq: f, t: at, dur: recipe.dur, vol: recipe.vol, attack: 0.004, dest, send: 0.26 });
      this._tone({ type: 'sine', freq: f * 2, t: at, dur: recipe.dur * 0.65, vol: recipe.vol * 0.26, attack: 0.004, dest, send: 0.2 });
    });

    recipe.bass.forEach((f, i) => {
      this._tone({ type: 'triangle', freq: f, t: t + i * 0.03, dur: recipe.bassDur, vol: recipe.bassVol, attack: 0.008, dest });
    });

    if (lines === 2) {
      this._noise({ t: t + 0.05, dur: 0.2, vol: 0.035, filterType: 'bandpass', freq: 1800, freqEnd: 4200, q: 1.2, dest });
    } else if (lines === 3) {
      this._noise({ t: t + 0.04, dur: 0.34, vol: 0.04, filterType: 'bandpass', freq: 2200, freqEnd: 5600, q: 1.1, dest });
      this._tone({ type: 'sine', freq: 1567.98, t: t + 0.27, dur: 0.5, vol: 0.055, attack: 0.005, dest, send: 0.32 });
      this._tone({ type: 'triangle', freq: 293.66, t: t, dur: 0.45, vol: 0.065, attack: 0.01, dest });
    } else if (lines === 4) {
      this._tone({ type: 'sine', freq: 110, slideTo: 55, t, dur: 0.5, vol: 0.2, attack: 0.005, dest });
      [261.63, 329.63, 392.0, 523.25].forEach((f) => {
        this._tone({ type: 'triangle', freq: f, t: t + 0.05, dur: 0.78, vol: 0.052, attack: 0.02, dest, send: 0.32 });
      });
      this._noise({ t, dur: 0.72, vol: 0.048, filterType: 'bandpass', freq: 900, freqEnd: 6200, q: 0.8, dest });
      this._tone({ type: 'triangle', freq: 2093.0, t: t + 0.46, dur: 0.62, vol: 0.095, attack: 0.004, dest, send: 0.36 });
      this._tone({ type: 'sine', freq: 1046.5, t: t + 0.46, dur: 0.62, vol: 0.06, attack: 0.004, dest, send: 0.3 });
    }
  }

  playGameOver() {
    const notes = [659.25, 523.25, 440.0, 349.23, 261.63];
    this._log({ name: 'gameOver', notes: notes.slice() });
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.02;
    notes.forEach((f, i) => {
      this._tone({
        type: 'triangle',
        freq: f,
        t: t + i * 0.15,
        dur: i === notes.length - 1 ? 0.62 : 0.3,
        vol: 0.12,
        attack: 0.008,
        send: 0.28,
      });
    });
    this._tone({ type: 'sine', freq: 140, slideTo: 42, t, dur: 0.9, vol: 0.22, attack: 0.006 });
    this._noise({ t, dur: 0.85, vol: 0.055, filterType: 'lowpass', freq: 1400, freqEnd: 140, q: 0.6 });
  }

  playExit() {
    const notes = [523.25, 392.0];
    this._log({ name: 'exit', notes: notes.slice() });
    if (!this.ready) return;
    const t = this.ctx.currentTime + 0.01;
    this._tone({ type: 'triangle', freq: notes[0], t, dur: 0.11, vol: 0.075 });
    this._tone({ type: 'triangle', freq: notes[1], t: t + 0.08, dur: 0.16, vol: 0.07 });
  }
}

  /* ───────────── 20-game.js ───────────── */
/* ==========================================================================
   叠彩 · PASTEL STACK — 游戏核心：状态机、下落、旋转、锁定、消行、计分与顶部判负
   ========================================================================== */

class Game {
  constructor(audio) {
    this.audio = audio || null;
    this.hooks = { onGameOver: null, onScore: null, onLineClear: null };

    this.state = 'menu';          // menu | playing | paused | gameover
    this.difficulty = 'medium';
    this.board = createEmptyBoard();
    this.current = null;
    this.next = null;

    this.score = 0;
    this.stats = createRunStats();
    this.elapsedMs = 0;
    this.time = 0;                // 持续累加的动画时钟（暂停时也走）
    this.dropAcc = 0;
    this.softDrop = false;
    this.clearing = null;         // { rows, t, duration, lines, bucket, points }
    this.autoGravity = true;      // 仅测试接口可关闭
    this.particles = [];
    this.popups = [];
    this.fireworks = [];          // 消行烟花：{ x, y, color, accent, t, delay, duration, radius, sparks[] }
    this.lastSummary = null;
    this.overReason = null;
    this.rng = Math.random;
  }

  _sfx(name, ...args) {
    if (this.audio && typeof this.audio[name] === 'function') return this.audio[name](...args);
    return null;
  }

  _pick() {
    return pickType(this.difficulty, this.rng);
  }

  /* ───────────────────────── 流程控制 ───────────────────────── */

  start(difficultyId) {
    const d = getDifficulty(difficultyId);
    this.difficulty = d.id;
    this.board = createGarbageBoard(d.id, this.rng);
    this.score = 0;
    this.stats = createRunStats();
    this.elapsedMs = 0;
    this.dropAcc = 0;
    this.softDrop = false;
    this.clearing = null;
    this.autoGravity = true;
    this.particles = [];
    this.popups = [];
    this.fireworks = [];
    this.lastSummary = null;
    this.overReason = null;

    const first = createPiece(this._pick(), this.rng);
    this.current = first;
    this.next = createPiece(this._pick(), this.rng, first.color);
    this.state = 'playing';

    if (this.audio) this.audio.setScene('playing');
    this._sfx('playStart');
    return true;
  }

  /** 终止并返回主菜单；返回是否确实从一局游戏（进行中或暂停）中退出 */
  toMenu(options) {
    const o = options || {};
    const wasActive = this.state === 'playing' || this.state === 'paused';
    this.state = 'menu';
    this.current = null;
    this.next = null;
    this.clearing = null;
    this.softDrop = false;
    this.dropAcc = 0;
    this.particles = [];
    this.popups = [];
    this.fireworks = [];
    this.board = createEmptyBoard();
    this.elapsedMs = 0;
    this.score = 0;
    this.stats = createRunStats();
    this.lastSummary = null;
    this.overReason = null;
    if (this.audio) this.audio.setScene('menu');
    if (o.sound === 'exit') this._sfx('playExit');
    else if (o.sound === 'click') this._sfx('playClick');
    return wasActive;
  }

  setPaused(paused) {
    if (paused && this.state === 'playing') {
      this.state = 'paused';
      this.softDrop = false;
      if (this.audio) this.audio.setScene('paused');
      return true;
    }
    if (!paused && this.state === 'paused') {
      this.state = 'playing';
      this.dropAcc = 0;
      if (this.audio) this.audio.setScene('playing');
      return true;
    }
    return false;
  }

  setSoftDrop(on) {
    this.softDrop = !!on && this.state === 'playing';
    return this.softDrop;
  }

  /* ───────────────────────── 玩家操作 ───────────────────────── */

  move(dx) {
    if (this.state !== 'playing' || !this.current || this.clearing) return false;
    const candidate = { ...this.current, x: this.current.x + dx };
    if (collides(this.board, candidate)) return false;
    this.current.x = candidate.x;
    this._sfx('playMove');
    return true;
  }

  rotate(dir = 1) {
    if (this.state !== 'playing' || !this.current || this.clearing) return false;
    const rotated = rotatePiece(this.board, this.current, dir);
    if (!rotated) return false;
    this.current = rotated;
    this._sfx('playRotate');
    return true;
  }

  /* ───────────────────────── 每帧推进 ───────────────────────── */

  update(rawDt) {
    const dt = clamp(Number(rawDt) || 0, 0, 0.1);
    this.time += dt;
    if (this.state !== 'playing') return;

    this.elapsedMs += dt * 1000;
    this._updateFx(dt);

    if (this.clearing) {
      this.clearing.t -= dt;
      if (this.clearing.t <= 0) this._finishClear();
      return;
    }

    if (!this.autoGravity || !this.current || !this.next) return;

    const interval = getFallInterval(this.difficulty, this.stats.lines, this.softDrop) / 1000;
    this.dropAcc += dt;
    let guard = 0;
    while (this.dropAcc >= interval && guard < 18) {
      this.dropAcc -= interval;
      guard++;
      if (this.state !== 'playing' || this.clearing || !this.current) break;
      const below = { ...this.current, y: this.current.y + 1 };
      if (!collides(this.board, below)) {
        this.current.y = below.y;
      } else {
        this.dropAcc = 0;
        this._lockCurrent();
        break;
      }
    }
  }

  /* ───────────────────────── 锁定、判负与消行 ───────────────────────── */

  _lockCurrent() {
    if (this.state !== 'playing' || !this.current) return;
    const piece = this.current;
    const cells = getPieceCells(piece);

    for (const [x, y] of cells) {
      if (x >= 0 && x < COLS && y >= 0 && y < ROWS) this.board[y][x] = piece.color;
    }

    // 需求 5：方块（锁定时）到达顶部危险区即判负
    const reachedDanger = cells.some(([, y]) => y < DANGER_ROWS);
    if (reachedDanger) {
      this._gameOver('top');
      return;
    }

    const fullRows = findFullRows(this.board);
    this.current = null;
    this.dropAcc = 0;

    if (fullRows.length) {
      this._applyClear(fullRows);
      return;
    }

    this._sfx('playLock');
    this._spawnNext();
  }

  _applyClear(fullRows) {
    const count = fullRows.length;
    const bucket = Math.min(4, count);
    const points = LINE_POINTS[bucket];
    this.score += points;
    this.stats.lines += count;
    this.stats.clearEvents += 1;
    if (bucket === 1) this.stats.singles += 1;
    else if (bucket === 2) this.stats.doubles += 1;
    else if (bucket === 3) this.stats.triples += 1;
    else this.stats.tetrises += 1;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, bucket);

    const seconds = CLEAR_MS / 1000;
    this.clearing = {
      rows: fullRows.slice(),
      t: seconds,
      duration: seconds,
      lines: count,
      bucket,
      points,
    };

    this._sfx('playLineClear', bucket);
    this._emitClearFx(fullRows, bucket, points);
    if (typeof this.hooks.onLineClear === 'function') {
      this.hooks.onLineClear({ lines: count, bucket, points, rows: fullRows.slice() });
    }
    if (typeof this.hooks.onScore === 'function') {
      this.hooks.onScore({ points, lines: count, bucket });
    }
  }

  _finishClear() {
    if (!this.clearing) return;
    const rows = this.clearing.rows;
    this.clearing = null;
    this.board = clearRowsFromBoard(this.board, rows);
    this._spawnNext();
  }

  _spawnNext() {
    if (this.state !== 'playing') return;
    if (!this.next) this.next = createPiece(this._pick(), this.rng);
    const incoming = this.next;
    this.next = createPiece(this._pick(), this.rng, incoming.color);
    this.current = incoming;
    this.dropAcc = 0;
    if (collides(this.board, incoming)) {
      this._gameOver('spawn');
    }
  }

  _gameOver(reason) {
    if (this.state === 'gameover') return;
    this.state = 'gameover';
    this.overReason = reason || 'top';
    this.clearing = null;
    this.fireworks = [];
    this.softDrop = false;
    this.dropAcc = 0;

    const run = {
      score: this.score,
      difficulty: this.difficulty,
      lines: this.stats.lines,
      clearEvents: this.stats.clearEvents,
      singles: this.stats.singles,
      doubles: this.stats.doubles,
      triples: this.stats.triples,
      tetrises: this.stats.tetrises,
      maxCombo: this.stats.maxCombo,
      durationMs: Math.round(this.elapsedMs),
    };
    let summary;
    try {
      summary = saveRunToStorage(run);
    } catch (e) {
      summary = recordRun(createEmptyHistory(), run);
      summary.storageError = true;
    }
    this.lastSummary = summary;

    if (this.audio) this.audio.setScene('gameover');
    this._sfx('playGameOver');
    if (typeof this.hooks.onGameOver === 'function') this.hooks.onGameOver(summary);
  }

  /* ───────────────────────── 消行粒子与得分浮字 ───────────────────────── */

  _emitClearFx(rows, bucket, points) {
    const colors = [];
    const rowSet = Array.from(new Set(rows));
    for (const r of rowSet) {
      for (let c = 0; c < COLS; c++) {
        if (this.board[r] && this.board[r][c]) colors.push(this.board[r][c]);
      }
    }
    const count = Math.min(96, rowSet.length * COLS);
    for (let i = 0; i < count; i++) {
      const r = rowSet[Math.floor(Math.random() * rowSet.length)];
      const c = Math.floor(Math.random() * COLS);
      this.particles.push({
        x: c + 0.5 + (Math.random() - 0.5) * 0.5,
        y: r + 0.5 + (Math.random() - 0.5) * 0.5,
        vx: (Math.random() - 0.5) * 8,
        vy: -1.2 - Math.random() * 4.8,
        gravity: 15,
        life: 0,
        maxLife: 0.5 + Math.random() * 0.4,
        color: colors[Math.floor(Math.random() * colors.length)] || PASTEL_COLORS[i % PASTEL_COLORS.length],
        size: 0.16 + Math.random() * 0.16,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 10,
      });
    }
    if (this.particles.length > MAX_FX_PARTICLES) {
      this.particles.splice(0, this.particles.length - MAX_FX_PARTICLES);
    }

    const topRow = Math.min(...rowSet);
    this.popups.push({
      text: '+' + points,
      sub: bucket === 1 ? '单行消除' : CLEAR_LABELS[bucket] + '连消',
      t: 0,
      duration: 1.08,
      y: clamp(topRow - 0.15, 1.6, ROWS - 3.2),
      color: CLEAR_COLORS[bucket],
      big: bucket === 4,
    });
    if (this.popups.length > 4) this.popups.splice(0, this.popups.length - 4);

    this._emitFireworks(rowSet, bucket, colors);
  }

  /* 消行烟花：每个被消除的行上错落升起 2–3 发烟花（四行连消每行 3 发），升空后绽放为放射火花，
     单发总时长（延迟 + 绽放）不超过约 0.85 s，绽放后快速淡出并被移除 */
  _emitFireworks(rowSet, bucket, colors) {
    const unique = Array.from(new Set(colors));
    const perRow = bucket >= 4 ? 3 : 2;
    let idx = 0;
    rowSet.forEach((r, rowIdx) => {
      for (let j = 0; j < perRow; j++) {
        const main = FIREWORK_COLORS[(idx * 3 + Math.floor(Math.random() * 2)) % FIREWORK_COLORS.length];
        const accent = unique.length ? unique[(idx + j) % unique.length] : PASTEL_COLORS[(idx + j) % PASTEL_COLORS.length];
        const sparkCount = 15 + Math.floor(Math.random() * 5);
        const rotation = Math.random() * Math.PI * 2;
        const sparks = [];
        for (let s = 0; s < sparkCount; s++) {
          sparks.push({
            a: rotation + (s / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.38,
            s: 0.62 + Math.random() * 0.52,
            size: 0.085 + Math.random() * 0.075,
            color: s % 4 === 0 ? accent : main,
            white: s % 5 === 0,
            trail: 0.6 + Math.random() * 0.5,
          });
        }
        this.fireworks.push({
          x: clamp((COLS * (j + 0.5)) / perRow + (Math.random() - 0.5) * 2.2, 0.8, COLS - 0.8),
          y: r + 0.5,
          color: main,
          accent,
          t: 0,
          delay: 0.02 + j * 0.055 + rowIdx * 0.04 + Math.random() * 0.03,
          duration: 0.46 + Math.random() * 0.14 + (bucket >= 3 ? 0.04 : 0),
          radius: 1.75 + Math.random() * 0.85 + (bucket - 1) * 0.14,
          sparks,
        });
        idx++;
      }
    });
    if (this.fireworks.length > 18) {
      this.fireworks.splice(0, this.fireworks.length - 18);
    }
  }

  _updateFx(dt) {
    for (const p of this.particles) {
      p.life += dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    this.particles = this.particles.filter((p) => p.life < p.maxLife);
    for (const pop of this.popups) pop.t += dt;
    this.popups = this.popups.filter((pop) => pop.t < pop.duration);
    for (const f of this.fireworks) f.t += dt;
    this.fireworks = this.fireworks.filter((f) => f.t < f.delay + f.duration);
  }

  /* ───────────────────────── 供界面读取的派生状态 ───────────────────────── */

  getIntervalMs() {
    return getFallInterval(this.difficulty, this.stats.lines, false);
  }

  getSoftIntervalMs() {
    return getFallInterval(this.difficulty, this.stats.lines, true);
  }

  isDanger() {
    if (this.state === 'menu') return false;
    const active = this.state === 'playing' || this.state === 'paused' ? this.current : null;
    return isDangerState(this.board, active);
  }

  getGhostY() {
    if (!this.current) return 0;
    return getGhostY(this.board, this.current);
  }
}

  /* ───────────── 30-share.js ───────────── */
/* ==========================================================================
   叠彩 · PASTEL STACK — 战绩分享：分享文案与 1080×1440 海报绘制
   海报完全在浏览器本地用 Canvas 2D 绘制，不上传任何数据。
   ========================================================================== */

const SHARE_CARD = { width: 1080, height: 1440 };
const SHARE_FONT_CN = '"Smiley Sans", "PingFang SC", "Microsoft YaHei", sans-serif';
const SHARE_FONT_NUM = '"Barlow Condensed", "Arial Narrow", sans-serif';
const SHARE_FONT_BODY = '"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';

const SHARE_PALETTES = {
  day: {
    bg: '#F1EFE7',
    ink: '#202A44',
    inkSoft: '#3F4C6A',
    muted: '#5A6480',
    panel: '#FBFAF5',
    panel2: '#ECE8F6',
    line: '#202A44',
    accent: '#F2837B',
    accentInk: '#202A44',
    butter: '#F6E27F',
    pastelInk: '#1D2540',
    dot: '#202A44',
    logo: ['#C5B3F0', '#FFB3C1', '#A9C8F5', '#B8E6B0'],
  },
  night: {
    bg: '#0E1428',
    ink: '#F5F0E7',
    inkSoft: '#D3D7E3',
    muted: '#A8B2CD',
    panel: '#18213E',
    panel2: '#222D52',
    line: '#F5F0E7',
    accent: '#FFB48A',
    accentInk: '#17203B',
    butter: '#F5E28F',
    pastelInk: '#1D2540',
    dot: '#F5F0E7',
    logo: ['#C5B3F0', '#FFB3C1', '#A9C8F5', '#B8E6B0'],
  },
};

function shareRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function posterFillRound(ctx, x, y, w, h, r, fill) {
  shareRoundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function posterText(ctx, text, x, y, font, color, align) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(String(text), x, y);
  ctx.textAlign = 'left';
}

function posterTile(ctx, x, y, size, color, pal, alpha) {
  const a = alpha == null ? 1 : alpha;
  const pad = size * 0.06;
  const w = size - pad * 2;
  const r = Math.max(3, size * 0.23);
  ctx.save();
  ctx.globalAlpha = a;
  posterFillRound(ctx, x + pad + size * 0.035, y + pad + size * 0.065, w, w, r, 'rgba(15,21,44,0.28)');
  posterFillRound(ctx, x + pad, y + pad, w, w, r, color);
  const g = ctx.createLinearGradient(x, y, x, y + size);
  g.addColorStop(0, 'rgba(255,255,255,0.42)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.04)');
  g.addColorStop(1, 'rgba(20,28,58,0.20)');
  posterFillRound(ctx, x + pad, y + pad, w, w, r, g);
  shareRoundRect(ctx, x + pad, y + pad, w, w, r);
  ctx.lineWidth = Math.max(1.2, size * 0.035);
  ctx.strokeStyle = hexA(pal.pastelInk, 0.34);
  ctx.stroke();
  posterFillRound(ctx, x + pad + w * 0.17, y + pad + w * 0.13, w * 0.32, w * 0.09, w * 0.045, 'rgba(255,255,255,0.66)');
  ctx.restore();
}

function closeClearLabel(bucket) {
  return bucket === 1 ? '单行消除' : CLEAR_LABELS[bucket] + '连消';
}

function runVerdict(record) {
  if (!record || !record.lines) return '先落稳第一块，再慢慢叠高。';
  if (record.tetrises > 0) return '四行齐落，节奏漂亮。';
  if (record.maxCombo >= 3) return '一次消去三行，手感正热。';
  if (record.lines >= 12) return '稳扎稳打，墙越叠越高。';
  return '每一行，都是下一步的台阶。';
}

/**
 * 生成可复制 / 可系统分享的文案。
 * payload:
 *   { mode:'run', theme, record, newBest, bestScore, games, generatedAt? }
 *   { mode:'history', theme, totals, records }
 */
function buildShareText(payload) {
  const p = payload || {};
  if (p.mode === 'history') {
    const totals = p.totals || createEmptyHistory().totals;
    const records = Array.isArray(p.records) ? p.records : [];
    const lines = [];
    lines.push('【叠彩 · PASTEL STACK】我的历史战绩');
    lines.push(
      '共完成 ' + totals.games + ' 局 · 累计得分 ' + formatNumber(totals.score) +
      ' · 历史最佳 ' + totals.bestScore + ' 分 · 累计消除 ' + totals.lines + ' 行'
    );
    lines.push(
      '单行 ' + totals.singles + ' 次 · 双行 ' + totals.doubles + ' 次 · 三行 ' + totals.triples +
      ' 次 · 四行 ' + totals.tetrises + ' 次 · 最高连消 ' + (totals.bestCombo || 0) + ' 行'
    );
    lines.push('累计用时 ' + formatDuration(totals.playMs));
    if (records[0]) {
      const r = records[0];
      const d = getDifficulty(r.difficulty);
      lines.push(
        '最近一局：' + d.name + ' 难度 · ' + r.score + ' 分 · 消除 ' + r.lines +
        ' 行 · ' + formatDate(r.date, true)
      );
    }
    lines.push('来试试你能叠多高：' + SITE_URL);
    return lines.join('\n');
  }

  const record = p.record || {};
  const d = getDifficulty(record.difficulty);
  const score = Math.max(0, Math.round(Number(record.score) || 0));
  const lines = [];
  lines.push('【叠彩 · PASTEL STACK】我在「' + d.name + '」难度拿下 ' + score + ' 分！');
  lines.push(
    '消除 ' + (record.lines || 0) + ' 行 · 单行 ' + (record.singles || 0) + ' 次 · 双行 ' +
    (record.doubles || 0) + ' 次 · 三行 ' + (record.triples || 0) + ' 次 · 四行 ' +
    (record.tetrises || 0) + ' 次'
  );
  let third = '最高连消 ' + (record.maxCombo || 0) + ' 行 · 用时 ' + formatDuration(record.durationMs);
  if (p.newBest) third += ' · 刷新该难度最佳！';
  else if (p.bestScore) third += ' · 历史最佳 ' + p.bestScore + ' 分';
  lines.push(third);
  lines.push('来试试你能叠多高：' + SITE_URL);
  return lines.join('\n');
}

function posterDrawLogo(ctx, pal) {
  const colors = pal.logo;
  const x = 72;
  const y = 64;
  const s = 24;
  const gap = 4;
  posterTile(ctx, x, y, s, colors[0], pal);
  posterTile(ctx, x + s + gap, y, s, colors[1], pal);
  posterTile(ctx, x, y + s + gap, s, colors[2], pal);
  posterTile(ctx, x + s + gap, y + s + gap, s, colors[3], pal);
  posterText(ctx, '叠彩', 148, 114, '400 60px ' + SHARE_FONT_CN, pal.ink);
  posterText(ctx, 'PASTEL STACK', 280, 108, '800 34px ' + SHARE_FONT_NUM, pal.inkSoft);
}

function posterDrawHeroDeco(ctx, pal) {
  const size = 82;
  const gap = 12;
  const x0 = 862;
  const y0 = 198;
  // 一个 2×4 的棋盘式小积木柱：留出空格，让右上角不显呆板
  const layout = [
    [0, 0, '#C5B3F0'], [1, 0, '#FFB3C1'],
    [0, 1, '#C5B3F0'],
    [0, 2, '#A9C8F5'], [1, 2, '#A9C8F5'],
    [1, 3, '#B8E6B0'],
  ];
  for (const [cx, cy, color] of layout) {
    posterTile(ctx, x0 + cx * (size + gap), y0 + cy * (size + gap), size, color, pal, 0.94);
  }
}

function renderSharePoster(ctx, payload) {
  const p = payload || {};
  const mode = p.mode === 'history' ? 'history' : 'run';
  const pal = SHARE_PALETTES[p.theme === 'night' ? 'night' : 'day'];
  const W = SHARE_CARD.width;
  const H = SHARE_CARD.height;
  const now = Number(p.generatedAt) || Date.now();
  const left = 72;
  const right = W - 72;

  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);

  // 点阵底纹
  ctx.fillStyle = hexA(pal.dot, 0.075);
  for (let y = 32; y < H; y += 44) {
    for (let x = 32; x < W; x += 44) {
      ctx.beginPath();
      ctx.arc(x, y, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 页眉：品牌 + 模式胶囊 + 日期
  posterDrawLogo(ctx, pal);
  const isHistory = mode === 'history';
  const pillW = 214;
  const pillX = right - pillW;
  posterFillRound(ctx, pillX, 70, pillW, 52, 26, pal.ink);
  posterText(ctx, isHistory ? '历史总览' : '本局战报', pillX + pillW / 2, 106, '700 25px ' + SHARE_FONT_BODY, pal.bg, 'center');
  posterText(ctx, formatDate(now, true), right, 156, '600 25px ' + SHARE_FONT_BODY, pal.muted, 'right');

  // 分隔线
  ctx.strokeStyle = hexA(pal.line, 0.15);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, 176);
  ctx.lineTo(right, 176);
  ctx.stroke();

  // 右上装饰积木柱
  posterDrawHeroDeco(ctx, pal);

  const totals = isHistory ? (p.totals || createEmptyHistory().totals) : null;
  const record = p.record || {};
  const heroLabel = isHistory ? '历史最佳' : '本局得分';
  const heroValue = isHistory ? Math.max(0, Math.round(Number(totals.bestScore) || 0)) : Math.max(0, Math.round(Number(record.score) || 0));
  const heroText = String(heroValue);
  const heroSize = heroText.length <= 4 ? 332 : heroText.length === 5 ? 272 : heroText.length === 6 ? 222 : 178;

  posterText(ctx, heroLabel, left + 4, 238, '700 30px ' + SHARE_FONT_BODY, pal.muted);
  posterText(ctx, heroText, left - 4 + 8, 542 + 8, '800 ' + heroSize + 'px ' + SHARE_FONT_NUM, pal.accent);
  posterText(ctx, heroText, left - 4, 542, '800 ' + heroSize + 'px ' + SHARE_FONT_NUM, pal.ink);

  // 副标题 + 标签
  let subline = '';
  if (isHistory) {
    subline = '共完成 ' + totals.games + ' 局 · 累计得分 ' + formatNumber(totals.score) + ' 分';
  } else {
    const d = getDifficulty(record.difficulty);
    subline = '「' + d.name + '」难度 · ' + formatDate(record.date, true);
  }
  posterText(ctx, subline, left + 2, 610, '600 30px ' + SHARE_FONT_BODY, pal.inkSoft);
  let badge = null;
  if (isHistory) {
    if (totals.games > 0) badge = { text: '已玩 ' + totals.games + ' 局', fill: pal.butter, ink: pal.pastelInk };
  } else if (p.newBest) {
    badge = { text: '新纪录', fill: pal.butter, ink: pal.pastelInk };
  }
  if (badge) {
    ctx.font = '600 30px ' + SHARE_FONT_BODY;
    const sublineW = ctx.measureText(subline).width;
    ctx.font = '700 25px ' + SHARE_FONT_BODY;
    const badgeW = Math.max(126, ctx.measureText(badge.text).width + 40);
    const badgeX = Math.min(left + 2 + sublineW + 18, 844 - badgeW);
    posterFillRound(ctx, badgeX, 574, badgeW, 44, 22, badge.fill);
    shareRoundRect(ctx, badgeX, 574, badgeW, 44, 22);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = hexA(pal.pastelInk, 0.6);
    ctx.stroke();
    posterText(ctx, badge.text, badgeX + badgeW / 2, 605, '700 25px ' + SHARE_FONT_BODY, badge.ink, 'center');
  }

  // 四格统计卡
  const statCards = isHistory
    ? [
      ['对局总数', totals.games + ' 局'],
      ['累计消除', totals.lines + ' 行'],
      ['最高连消', (totals.bestCombo || 0) + ' 行'],
      ['累计用时', formatDuration(totals.playMs)],
    ]
    : [
      ['消除行数', (record.lines || 0) + ' 行'],
      ['最高连消', (record.maxCombo || 0) + ' 行'],
      ['连消次数', (record.clearEvents || 0) + ' 次'],
      ['用时', formatDuration(record.durationMs)],
    ];
  const cardY = 652;
  const cardW = 222;
  const cardH = 128;
  const cardGap = 16;
  statCards.forEach(([label, value], i) => {
    const x = left + i * (cardW + cardGap);
    posterFillRound(ctx, x, cardY, cardW, cardH, 24, pal.panel);
    shareRoundRect(ctx, x, cardY, cardW, cardH, 24);
    ctx.strokeStyle = hexA(pal.line, 0.16);
    ctx.lineWidth = 2;
    ctx.stroke();
    posterFillRound(ctx, x + 22, cardY + 22, 14, 14, 4, PASTEL_COLORS[(i + 2) % PASTEL_COLORS.length]);
    posterText(ctx, label, x + 46, cardY + 36, '600 24px ' + SHARE_FONT_BODY, pal.muted);
    posterText(ctx, value, x + 22, cardY + 100, '700 50px ' + SHARE_FONT_NUM, pal.ink);
  });

  // 消行分布（同时展示计分规则）
  posterText(ctx, isHistory ? '消行分布' : '消行记录', left, 860, '400 38px ' + SHARE_FONT_CN, pal.ink);
  posterText(ctx, '单行 +10 · 双行 +30 · 三行 +50 · 四行 +70', right, 856, '500 24px ' + SHARE_FONT_BODY, pal.muted, 'right');
  const source = isHistory ? totals : record;
  const chipColors = ['#FFB3C1', '#FFD0A8', '#F6E27F', '#B8E6B0'];
  const chipCounts = [source.singles || 0, source.doubles || 0, source.triples || 0, source.tetrises || 0];
  const chipY = 886;
  const chipH = 142;
  for (let i = 0; i < 4; i++) {
    const x = left + i * (cardW + cardGap);
    const color = chipColors[i];
    posterFillRound(ctx, x, chipY, cardW, chipH, 24, color);
    shareRoundRect(ctx, x, chipY, cardW, chipH, 24);
    ctx.lineWidth = 3;
    ctx.strokeStyle = hexA(pal.pastelInk, 0.72);
    ctx.stroke();
    posterText(ctx, CLEAR_LABELS[i + 1], x + 22, chipY + 42, '700 27px ' + SHARE_FONT_BODY, pal.pastelInk);
    posterText(ctx, '+' + LINE_POINTS[i + 1], x + cardW - 22, chipY + 44, '800 34px ' + SHARE_FONT_NUM, pal.pastelInk, 'right');
    posterText(ctx, String(chipCounts[i]), x + 22, chipY + 116, '800 66px ' + SHARE_FONT_NUM, pal.pastelInk);
    ctx.font = '800 66px ' + SHARE_FONT_NUM;
    const numW = ctx.measureText(String(chipCounts[i])).width;
    posterText(ctx, '次', x + 22 + numW + 8, chipY + 112, '600 25px ' + SHARE_FONT_BODY, pal.pastelInk);
  }

  // 底部信息面板
  const panelY = 1056;
  const panelH = 214;
  posterFillRound(ctx, left, panelY, W - left * 2, panelH, 28, pal.panel);
  shareRoundRect(ctx, left, panelY, W - left * 2, panelH, 28);
  ctx.strokeStyle = hexA(pal.line, 0.16);
  ctx.lineWidth = 2;
  ctx.stroke();

  if (isHistory) {
    posterText(ctx, '最近对局', left + 30, panelY + 58, '400 36px ' + SHARE_FONT_CN, pal.ink);
    const recs = Array.isArray(p.records) ? p.records.slice(0, 3) : [];
    if (!recs.length) {
      posterText(ctx, '还没有对局记录，先来完成第一局吧。', left + 30, panelY + 132, '400 34px ' + SHARE_FONT_CN, pal.inkSoft);
    } else {
      const colX = [left + 30, left + 334, left + 638];
      recs.forEach((r, i) => {
        const x = colX[i];
        const d = getDifficulty(r.difficulty);
        if (i > 0) {
          ctx.strokeStyle = hexA(pal.line, 0.13);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x - 24, panelY + 92);
          ctx.lineTo(x - 24, panelY + 186);
          ctx.stroke();
        }
        posterFillRound(ctx, x, panelY + 86, 14, 14, 4, PASTEL_COLORS[(i + 1) * 2 % PASTEL_COLORS.length]);
        posterText(ctx, d.name + ' · ' + r.score + ' 分', x + 26, panelY + 104, '700 31px ' + SHARE_FONT_BODY, pal.ink);
        posterText(ctx, '消除 ' + r.lines + ' 行 · 最高连消 ' + (r.maxCombo || 0) + ' 行', x, panelY + 148, '500 24px ' + SHARE_FONT_BODY, pal.inkSoft);
        posterText(ctx, formatDate(r.date, true), x, panelY + 186, '500 23px ' + SHARE_FONT_BODY, pal.muted);
      });
    }
  } else {
    posterText(ctx, runVerdict(record), left + 32, panelY + 78, '400 44px ' + SHARE_FONT_CN, pal.ink);
    const d = getDifficulty(record.difficulty);
    posterText(ctx, '难度：' + d.name + '（' + d.latin + '） · 该难度历史最佳 ' + Math.max(0, Math.round(Number(p.bestScore) || 0)) + ' 分', left + 34, panelY + 136, '500 28px ' + SHARE_FONT_BODY, pal.inkSoft);
    const note = p.newBest
      ? '新纪录！你刷新了「' + d.name + '」难度的个人最佳。'
      : '这是你在本地完成的第 ' + Math.max(1, Math.round(Number(p.games) || 1)) + ' 局对局，继续往上叠吧。';
    posterText(ctx, note, left + 34, panelY + 182, '600 26px ' + SHARE_FONT_BODY, p.newBest ? pal.accent : pal.muted);
    // 右下 O 形积木装饰
    const ts = 52;
    const gx = W - left - 30 - ts * 2 - 8;
    const gy = panelY + 62;
    posterTile(ctx, gx, gy, ts, '#A9C8F5', pal);
    posterTile(ctx, gx + ts + 8, gy, ts, '#C5B3F0', pal);
    posterTile(ctx, gx, gy + ts + 8, ts, '#B8E6B0', pal);
    posterTile(ctx, gx + ts + 8, gy + ts + 8, ts, '#FFB3C1', pal);
  }

  // 页脚
  ctx.strokeStyle = hexA(pal.line, 0.15);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, 1322);
  ctx.lineTo(right, 1322);
  ctx.stroke();
  posterText(ctx, 'github.com/flyfox-game/tetris.git', left, 1370, '700 29px ' + SHARE_FONT_NUM, pal.inkSoft);
  posterText(ctx, '叠彩 PASTEL STACK · 浏览器离线即玩', right, 1368, '500 24px ' + SHARE_FONT_BODY, pal.muted, 'right');

  ctx.restore();
  return true;
}

  /* ───────────── 40-ui.js ───────────── */
/* ==========================================================================
   叠彩 · PASTEL STACK — 界面控制：DOM 同步、Canvas 棋盘渲染、输入、主题、
   历史记录弹层与战绩分享弹层
   ========================================================================== */

const UI_FONT_NUM = '"Barlow Condensed", "Arial Narrow", sans-serif';
const UI_FONT_CN = '"Smiley Sans", "PingFang SC", "Microsoft YaHei", sans-serif';

function boardRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/**
 * 积木绘制规则（最终版）：
 * - 恢复原始大小并取消格内留白：TILE_RATIO = 1、TILE_GAP = 0，积木占满整个格距；
 * - 相邻积木（包括上下左右）边缘严丝合缝，无背景间隙；格内仅保留极细的内描边与斜角高光/暗边用来区分格位；
 * - 棋盘与「下一个」预览共用同一绘制函数；操作区仍保持 1.3 倍放大。
 */
const TILE_RATIO = 1;
const TILE_GAP = 0;

function getTileBox(cw, ch) {
  const size = Math.min(cw, ch);
  const tile = Math.max(1, Math.min(cw, ch) * TILE_RATIO - TILE_GAP);
  return {
    size,
    tile,
    x: (cw - tile) / 2,
    y: (ch - tile) / 2,
  };
}

/** 绘制一枚无间隙浅色积木（棋盘、预览共用）：整格铺满，不产生任何背景留白 */
function drawPastelTile(ctx, px, py, cw, ch, color, pal, opts) {
  const o = opts || {};
  const box = getTileBox(cw, ch);
  const x = px + box.x;
  const y = py + box.y;
  const w = box.tile;
  const alpha = o.alpha == null ? 1 : o.alpha;

  ctx.save();
  ctx.globalAlpha *= alpha;

  // 整格铺底：与相邻积木在边界处直接相接
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, w);

  // 顶部柔光 → 底部暗部的柔和渐变（全部限制在格子内部）
  const grad = ctx.createLinearGradient(x, y, x, y + w);
  grad.addColorStop(0, 'rgba(255,255,255,0.36)');
  grad.addColorStop(0.46, 'rgba(255,255,255,0.03)');
  grad.addColorStop(1, hexA(pal.shade, 0.18));
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, w);

  // 格内斜角：上 / 左内高光，下 / 右内暗边，形成积木厚度但不外溢、不留缝
  const edge = Math.max(1, Math.round(w * 0.055));
  ctx.fillStyle = hexA(pal.highlight, 0.4);
  ctx.fillRect(x, y, w, edge);
  ctx.fillRect(x, y, edge, w);
  ctx.fillStyle = hexA(pal.shade, 0.2);
  ctx.fillRect(x, y + w - edge, w, edge);
  ctx.fillRect(x + w - edge, y, edge, w);

  // 细内描边：只在格内画线，用来分辨每一格，不制造背景间隙
  const line = Math.max(1, Math.min(2, w * 0.04));
  ctx.strokeStyle = hexA(pal.tileLine, 0.28);
  ctx.lineWidth = line;
  ctx.strokeRect(x + line / 2, y + line / 2, w - line, w - line);

  // 左上柔和短高光
  const glossW = Math.max(2, w * 0.24);
  const glossH = Math.max(1.5, w * 0.055);
  ctx.fillStyle = hexA(pal.highlight, 0.34);
  boardRoundRect(ctx, x + w * 0.11, y + w * 0.11, glossW, glossH, glossH / 2);
  ctx.fill();

  if (o.garbage) {
    ctx.fillStyle = hexA(pal.tileLine, 0.2);
    ctx.beginPath();
    ctx.arc(x + w * 0.34, y + w * 0.64, w * 0.065, 0, Math.PI * 2);
    ctx.arc(x + w * 0.66, y + w * 0.64, w * 0.065, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

class UI {
  constructor(game, audio) {
    this.game = game;
    this.audio = audio;

    this.theme = 'day';
    this.themeMix = 0;
    this.selectedDifficulty = 'medium';
    this.prefs = defaultPrefs();
    this.history = createEmptyHistory();
    this.overlay = { history: false, share: false };
    this.shareReturn = null;
    this.sharePayload = null;
    this.shareText = '';
    this.posterBlob = null;
    this.posterBlobPromise = null;
    this.posterToken = 0;
    this.shareBusy = false;
    this.toastTimer = null;
    this.touchDrop = false;
    this._booted = false;

    this._bindEls();
  }

  _bindEls() {
    const ids = [
      'app', 'topbar', 'mainStage', 'screenMenu', 'screenGame',
      'themeDay', 'themeNight', 'soundBtn', 'soundLabel', 'historyBtn', 'pauseBtn', 'pauseLabel',
      'brandBtn', 'diffGrid', 'diffSummary', 'startBtn', 'menuHistoryBtn',
      'menuBest', 'menuGames', 'menuLines',
      'boardCanvas', 'nextCanvas', 'boardFrame', 'dangerBadge', 'nextName',
      'hudScore', 'hudDifficulty', 'hudSpeed', 'hudCombo', 'hudLines', 'hudEvents', 'hudTime',
      'hudLinesMini', 'hudTimeMini',
      'pauseOverlay', 'resumeBtn', 'restartBtn', 'pauseExitBtn',
      'resultOverlay', 'resultKicker', 'resultTitle', 'resultReason', 'resultScore', 'resultBestTag',
      'resultDiff', 'resultLines', 'resultEvents', 'resultCombo', 'resultTime',
      'resultSingles', 'resultDoubles', 'resultTriples', 'resultTetrises', 'resultNote',
      'againBtn', 'shareRunBtn', 'resultHistoryBtn', 'resultHomeBtn',
      'historyModal', 'historyCloseBtn', 'historyDoneBtn', 'historyList', 'historyEmpty',
      'historyCount', 'historyShareBtn',
      'shareModal', 'sharePreview', 'shareText', 'shareModeTag', 'shareTitle',
      'shareCloseBtn', 'savePosterBtn', 'copyShareBtn', 'nativeShareBtn', 'toast',
    ];
    this.el = {};
    for (const id of ids) this.el[id] = document.getElementById(id);
    this.diffCards = Array.from(document.querySelectorAll('.diff-card'));
    this.bestEls = {};
    document.querySelectorAll('[data-best]').forEach((el) => { this.bestEls[el.dataset.best] = el; });
    this.statEls = {};
    document.querySelectorAll('[data-stat]').forEach((el) => { this.statEls[el.dataset.stat] = el; });
    this.clearEls = {};
    document.querySelectorAll('[data-clear]').forEach((el) => { this.clearEls[el.dataset.clear] = el; });
    this.touchBtns = Array.from(document.querySelectorAll('[data-touch]'));
    this.themeOpts = Array.from(document.querySelectorAll('[data-theme-choice]'));
    this.closeBackdrops = Array.from(document.querySelectorAll('[data-close]'));
    this.metaTheme = document.querySelector('meta[name="theme-color"]');
  }

  /* ───────────────────────── 启动与持久化 ───────────────────────── */

  init() {
    this.prefs = loadPrefs();
    this.history = loadHistory();
    this.theme = this.prefs.theme === 'night' ? 'night' : 'day';
    this.themeMix = this.theme === 'night' ? 1 : 0;
    this.selectedDifficulty = DIFFICULTIES[this.prefs.difficulty] ? this.prefs.difficulty : 'medium';

    this.audio.setMuted(!!this.prefs.muted);
    this.audio.setMood(this.theme);
    document.documentElement.dataset.theme = this.theme;
    this._syncThemeUI();
    this._updateSoundUI();
    this._applyDifficultyUI();
    this._renderMenu();
    this._bindEvents();
    this._wireGameHooks();

    this._booted = true;
    this._syncOverlays();
    this.syncHud();
    this.renderCanvases();
  }

  _wireGameHooks() {
    this.game.hooks.onGameOver = (summary) => this._onGameOver(summary);
    this.game.hooks.onScore = () => this._pulseScore();
    this.game.hooks.onLineClear = null;
  }

  _persistPrefs() {
    savePrefs(this.prefs);
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => this._onKeyDown(e));
    window.addEventListener('keyup', (e) => this._onKeyUp(e));
    window.addEventListener('pointerdown', () => { this.audio.unlock(); }, { capture: true, passive: true });
    window.addEventListener('blur', () => { this.touchDrop = false; this.game.setSoftDrop(false); });
    window.addEventListener('resize', () => this.renderCanvases());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.touchDrop = false;
        this.game.setSoftDrop(false);
        if (this.game.state === 'playing') this.pauseGame();
      }
    });

    // 顶栏
    this.el.brandBtn.addEventListener('click', () => {
      if (this.overlay.history || this.overlay.share) return;
      this.audio.unlock();
      if (this.game.state === 'menu') return;
      if (this.game.state === 'gameover') this.exitToMenu(false);
      else this.exitToMenu(true);
    });
    this.themeOpts.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.setTheme(btn.dataset.themeChoice);
        this._blurActive();
      });
    });
    this.el.soundBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.toggleMute();
      this._blurActive();
    });
    this.el.historyBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.openHistory();
    });
    this.el.pauseBtn.addEventListener('click', () => {
      this.audio.unlock();
      if (this.game.state === 'playing') this.pauseGame();
      else if (this.game.state === 'paused') this.resumeGame();
    });

    // 主菜单
    this.diffCards.forEach((card) => {
      card.addEventListener('click', () => {
        this.audio.unlock();
        this.selectDifficulty(card.dataset.difficulty);
        this._blurActive();
      });
    });
    this.el.startBtn.addEventListener('click', () => {
      this.startGame(this.selectedDifficulty);
    });
    this.el.menuHistoryBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.openHistory();
    });

    // 暂停弹层
    this.el.resumeBtn.addEventListener('click', () => this.resumeGame());
    this.el.restartBtn.addEventListener('click', () => {
      this.startGame(this.game.difficulty);
    });
    this.el.pauseExitBtn.addEventListener('click', () => this.exitToMenu(true));

    // 结算弹层
    this.el.againBtn.addEventListener('click', () => {
      this.startGame(this.game.difficulty);
    });
    this.el.shareRunBtn.addEventListener('click', () => this.openShare('run'));
    this.el.resultHistoryBtn.addEventListener('click', () => this.openHistory());
    this.el.resultHomeBtn.addEventListener('click', () => this.exitToMenu(false));

    // 历史记录弹层
    this.el.historyCloseBtn.addEventListener('click', () => this.closeHistory());
    this.el.historyDoneBtn.addEventListener('click', () => this.closeHistory());
    this.el.historyShareBtn.addEventListener('click', () => this.openShare('history'));

    // 分享弹层
    this.el.shareCloseBtn.addEventListener('click', () => this.closeShare());
    this.el.savePosterBtn.addEventListener('click', () => { this.savePoster(); });
    this.el.copyShareBtn.addEventListener('click', () => { this.copyShareText(); });
    this.el.nativeShareBtn.addEventListener('click', () => { this.nativeShare(); });
    this.closeBackdrops.forEach((backdrop) => {
      backdrop.addEventListener('click', () => {
        if (backdrop.dataset.close === 'share') this.closeShare();
        else if (backdrop.dataset.close === 'history') this.closeHistory();
      });
    });

    // 触屏操作
    this.touchBtns.forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.audio.unlock();
        const action = btn.dataset.touch;
        if (action === 'left') this.game.move(-1);
        else if (action === 'right') this.game.move(1);
        else if (action === 'rotate') this.game.rotate(1);
        else if (action === 'down') {
          this.touchDrop = true;
          this.game.setSoftDrop(true);
          try { btn.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
        }
      });
      const endDrop = () => {
        if (btn.dataset.touch === 'down' && this.touchDrop) {
          this.touchDrop = false;
          this.game.setSoftDrop(false);
        }
      };
      btn.addEventListener('pointerup', endDrop);
      btn.addEventListener('pointercancel', endDrop);
      btn.addEventListener('lostpointercapture', endDrop);
    });
  }

  /* ───────────────────────── 键盘输入 ───────────────────────── */

  _isInteractive(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    if (typeof el.matches !== 'function') return false;
    return el.matches('button, a[href], input, textarea, select, [tabindex]:not([tabindex="-1"])');
  }

  _isTypingTarget(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  }

  _blurActive() {
    try {
      const el = document.activeElement;
      if (el && el !== document.body && typeof el.blur === 'function') el.blur();
    } catch (e) { /* 忽略 */ }
  }

  _onKeyDown(e) {
    const code = e.code || e.key;
    const target = e.target || document.activeElement;
    if (!e.repeat) this.audio.unlock();

    // 全局声音 / 昼夜快捷键（输入框聚焦时除外）
    if (!this._isTypingTarget(target)) {
      if (code === 'KeyN') {
        e.preventDefault();
        this.setTheme(this.theme === 'day' ? 'night' : 'day');
        return;
      }
      if (code === 'KeyM') {
        e.preventDefault();
        this.toggleMute();
        return;
      }
    }

    // 弹层打开时只处理关闭快捷键，其余按键交给原生按钮 / 文本框
    if (this.overlay.share) {
      if (code === 'Escape' || code === 'KeyL') {
        e.preventDefault();
        this.closeShare();
      }
      return;
    }
    if (this.overlay.history) {
      if (code === 'Escape' || code === 'KeyL') {
        e.preventDefault();
        this.closeHistory();
      }
      return;
    }

    const state = this.game.state;
    const focused = document.activeElement && this._isInteractive(document.activeElement);

    if (state === 'playing') {
      switch (code) {
        case 'Escape':
          e.preventDefault();
          this.exitToMenu(true);
          return;
        case 'KeyP':
          e.preventDefault();
          if (!e.repeat) this.pauseGame();
          return;
        case 'ArrowLeft':
        case 'KeyA':
          e.preventDefault();
          this.game.move(-1);
          return;
        case 'ArrowRight':
        case 'KeyD':
          e.preventDefault();
          this.game.move(1);
          return;
        case 'ArrowDown':
        case 'KeyS':
          e.preventDefault();
          this.game.setSoftDrop(true);
          return;
        case 'Space':
        case 'Enter':
          e.preventDefault();
          if (!e.repeat) this.game.rotate(1);
          return;
        default:
          return;
      }
    }

    if (state === 'paused') {
      if (code === 'Escape') {
        e.preventDefault();
        this.exitToMenu(true);
        return;
      }
      if (code === 'KeyP') {
        e.preventDefault();
        if (!e.repeat) this.resumeGame();
        return;
      }
      if (code === 'Enter' || code === 'Space') {
        if (focused) return; // 焦点在按钮上时交给按钮原生激活
        e.preventDefault();
        if (!e.repeat) this.resumeGame();
      }
      return;
    }

    if (state === 'gameover') {
      if (code === 'Escape') {
        e.preventDefault();
        this.exitToMenu(false);
        return;
      }
      if (code === 'Enter') {
        if (focused) return;
        e.preventDefault();
        if (!e.repeat) this.startGame(this.game.difficulty);
      }
      return;
    }

    if (state === 'menu') {
      if (code === 'ArrowLeft' || code === 'ArrowUp' || code === 'KeyA') {
        e.preventDefault();
        this._cycleDifficulty(-1);
      } else if (code === 'ArrowRight' || code === 'ArrowDown' || code === 'KeyD') {
        e.preventDefault();
        this._cycleDifficulty(1);
      } else if (code === 'Digit1' || code === 'Numpad1') {
        e.preventDefault();
        this.selectDifficulty('easy');
      } else if (code === 'Digit2' || code === 'Numpad2') {
        e.preventDefault();
        this.selectDifficulty('medium');
      } else if (code === 'Digit3' || code === 'Numpad3') {
        e.preventDefault();
        this.selectDifficulty('hard');
      } else if (code === 'KeyL') {
        e.preventDefault();
        this.openHistory();
      } else if (code === 'Enter' || code === 'Space') {
        if (focused) return;
        e.preventDefault();
        if (!e.repeat) this.startGame(this.selectedDifficulty);
      }
    }
  }

  _onKeyUp(e) {
    const code = e.code || e.key;
    if (code === 'ArrowDown' || code === 'KeyS') {
      this.game.setSoftDrop(false);
    }
  }

  /* ───────────────────────── 主题与声音 ───────────────────────── */

  _syncThemeUI() {
    const night = this.theme === 'night';
    this.themeOpts.forEach((btn) => {
      const active = btn.dataset.themeChoice === this.theme;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    if (this.metaTheme) this.metaTheme.setAttribute('content', night ? '#0E1428' : '#F1EFE7');
  }

  setTheme(theme, options) {
    const next = theme === 'night' ? 'night' : 'day';
    const o = options || {};
    const changed = this.theme !== next;
    this.theme = next;
    document.documentElement.dataset.theme = next;
    this.prefs.theme = next;
    this._persistPrefs();
    this._syncThemeUI();
    this.audio.setMood(next);
    if (changed && !o.silent) this.audio.playClick();

    if (this.overlay.share && this.sharePayload) {
      this.sharePayload.theme = next;
      this._drawShare();
      this._preparePosterBlob();
    }
    if (o.instant) {
      this.themeMix = next === 'night' ? 1 : 0;
    }
  }

  toggleTheme() {
    this.setTheme(this.theme === 'night' ? 'day' : 'night');
  }

  _tickThemeMix(dt) {
    const target = this.theme === 'night' ? 1 : 0;
    const speed = dt / 0.42;
    if (this.themeMix < target) this.themeMix = Math.min(target, this.themeMix + speed);
    else if (this.themeMix > target) this.themeMix = Math.max(target, this.themeMix - speed);
  }

  _updateSoundUI() {
    const on = !this.audio.muted;
    this.el.soundBtn.classList.toggle('is-muted', !on);
    this.el.soundBtn.setAttribute('aria-pressed', String(on));
    this.el.soundLabel.textContent = on ? '音效 开' : '音效 关';
    this.el.soundBtn.title = on ? '静音 / 恢复全部声音 (M)' : '恢复全部声音 (M)';
  }

  toggleMute() {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.prefs.muted = muted;
    this._persistPrefs();
    this._updateSoundUI();
    if (!muted) this.audio.playClick();
    this._blurActive();
    return muted;
  }

  /* ───────────────────────── 难度与主菜单 ───────────────────────── */

  _applyDifficultyUI() {
    const id = DIFFICULTIES[this.selectedDifficulty] ? this.selectedDifficulty : 'medium';
    this.diffCards.forEach((card) => {
      const active = card.dataset.difficulty === id;
      card.classList.toggle('is-active', active);
      card.setAttribute('aria-checked', String(active));
    });
    this.el.diffSummary.textContent = getDifficulty(id).summary;
  }

  selectDifficulty(id, silent) {
    if (!DIFFICULTIES[id]) return;
    this.selectedDifficulty = id;
    this.prefs.difficulty = id;
    this._persistPrefs();
    this._applyDifficultyUI();
    if (!silent) this.audio.playSelect();
  }

  _cycleDifficulty(dir) {
    const idx = DIFFICULTY_ORDER.indexOf(this.selectedDifficulty);
    const next = DIFFICULTY_ORDER[(idx + dir + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length];
    this.selectDifficulty(next, true);
    this.audio.playSelect();
  }

  _renderMenu() {
    this.history = loadHistory();
    const t = this.history.totals;
    for (const id of DIFFICULTY_ORDER) {
      const el = this.bestEls[id];
      if (!el) continue;
      const item = t.byDifficulty[id];
      el.textContent = item.games > 0 ? formatNumber(item.bestScore) : '—';
    }
    this.el.menuBest.textContent = t.games > 0 ? formatNumber(t.bestScore) : '—';
    this.el.menuGames.textContent = formatNumber(t.games);
    this.el.menuLines.textContent = formatNumber(t.lines);
  }

  /* ───────────────────────── 游戏流程 ───────────────────────── */

  startGame(difficultyId) {
    const id = DIFFICULTIES[difficultyId] ? difficultyId : this.selectedDifficulty;
    this.audio.unlock();
    this._blurActive();
    this.selectedDifficulty = id;
    this.prefs.difficulty = id;
    this._persistPrefs();
    this.overlay.history = false;
    this.overlay.share = false;
    this.sharePayload = null;
    this.shareText = '';
    this.posterBlob = null;
    this.posterBlobPromise = null;
    this.shareBusy = false;
    this.touchDrop = false;
    this._applyDifficultyUI();
    this.game.start(id);
    this.audio.setMood(this.theme);
    this._syncOverlays();
    this.syncHud();
    this.renderCanvases();
  }

  pauseGame() {
    if (this.game.state !== 'playing' || this.overlay.history || this.overlay.share) return;
    this.touchDrop = false;
    this.game.setSoftDrop(false);
    if (this.game.setPaused(true)) {
      this.audio.playClick();
      this._blurActive();
      this._syncOverlays();
    }
  }

  resumeGame() {
    if (this.game.state !== 'paused' || this.overlay.history || this.overlay.share) return;
    if (this.game.setPaused(false)) {
      this.audio.playClick();
      this._blurActive();
      this._syncOverlays();
    }
  }

  /** 退出到主菜单；aborted=true 表示从进行中 / 暂停状态主动终止，本局不计入历史 */
  exitToMenu(aborted) {
    if (this.game.state === 'menu') return;
    this.overlay.history = false;
    this.overlay.share = false;
    this.shareReturn = null;
    this.sharePayload = null;
    this.shareText = '';
    this.posterBlob = null;
    this.posterBlobPromise = null;
    this.shareBusy = false;
    this.touchDrop = false;
    this.game.setSoftDrop(false);
    const wasActive = this.game.toMenu({ sound: aborted ? 'exit' : 'click' });
    this.audio.setScene('menu');
    this._blurActive();
    this._syncOverlays();
    this._renderMenu();
    if (aborted && wasActive) this.showToast('已终止并退出本局，本局成绩未计入历史');
  }

  _onGameOver(summary) {
    this.overlay.history = false;
    this.overlay.share = false;
    this.touchDrop = false;
    this.history = summary.history || loadHistory();
    this._showResult(summary);
    this._renderMenu();
    this._syncOverlays();
  }

  _showResult(summary) {
    const r = summary.record;
    const d = getDifficulty(r.difficulty);
    this.el.resultKicker.textContent = summary.newBest ? '刷新该难度最佳' : '堆到顶部啦';
    this.el.resultTitle.textContent = '本局结束';
    this.el.resultReason.textContent = this.game.overReason === 'spawn'
      ? '新方块出生时被堆叠挡住，触碰到了顶部危险区，游戏失败。'
      : '积木触碰到了顶部危险区，游戏失败。';
    this.el.resultScore.textContent = String(r.score);
    this.el.resultBestTag.hidden = !summary.newBest;
    this.el.resultDiff.textContent = d.name;
    this.el.resultLines.textContent = String(r.lines);
    this.el.resultEvents.textContent = String(r.clearEvents);
    this.el.resultCombo.textContent = r.maxCombo ? r.maxCombo + ' 行' : '—';
    this.el.resultTime.textContent = formatDuration(r.durationMs);
    this.el.resultSingles.textContent = String(r.singles);
    this.el.resultDoubles.textContent = String(r.doubles);
    this.el.resultTriples.textContent = String(r.triples);
    this.el.resultTetrises.textContent = String(r.tetrises);
    const best = summary.history.totals.byDifficulty[r.difficulty].bestScore;
    if (summary.newBest) {
      this.el.resultNote.textContent = '刷新「' + d.name + '」难度个人最佳！此前最佳 ' + summary.prevBest + ' 分，现已写入本地历史。';
    } else {
      this.el.resultNote.textContent = '「' + d.name + '」难度历史最佳 ' + best + ' 分 · 本地累计完成 ' + summary.history.totals.games + ' 局。';
    }
  }

  _pulseScore() {
    const card = this.el.hudScore ? this.el.hudScore.closest('.score-card') : null;
    if (!card) return;
    card.classList.remove('is-bump');
    void card.offsetWidth;
    card.classList.add('is-bump');
  }

  _syncOverlays() {
    const state = this.game.state;
    const historyOpen = this.overlay.history;
    const shareOpen = this.overlay.share;

    this.el.screenMenu.hidden = state !== 'menu';
    this.el.screenGame.hidden = state === 'menu';

    const pauseVisible = state === 'paused' && !historyOpen && !shareOpen;
    const resultVisible = state === 'gameover' && !historyOpen && !shareOpen;
    this.el.pauseOverlay.hidden = !pauseVisible;
    this.el.resultOverlay.hidden = !resultVisible;
    this.el.historyModal.hidden = !(historyOpen && !shareOpen);
    this.el.shareModal.hidden = !shareOpen;

    const modalOpen = historyOpen || shareOpen;
    this.el.topbar.inert = modalOpen;
    this.el.mainStage.inert = modalOpen;
    this.el.pauseOverlay.inert = modalOpen;
    this.el.resultOverlay.inert = modalOpen;
    this.el.historyModal.inert = shareOpen;
    this.el.shareModal.inert = false;

    this.el.app.dataset.state = state;
    this.el.app.dataset.overlay = shareOpen ? 'share' : historyOpen ? 'history' : pauseVisible ? 'pause' : resultVisible ? 'result' : 'none';

    this.el.historyBtn.hidden = state === 'playing';
    this.el.pauseBtn.hidden = !(state === 'playing' || state === 'paused');
    this.el.pauseLabel.textContent = state === 'paused' ? '继续' : '暂停';
    this.el.pauseBtn.setAttribute('aria-label', state === 'paused' ? '继续游戏' : '暂停游戏');
  }

  /* ───────────────────────── 历史记录 ───────────────────────── */

  _renderHistory() {
    this.history = loadHistory();
    const t = this.history.totals;
    const set = (key, value) => {
      const el = this.statEls[key];
      if (el) el.textContent = value;
    };
    set('games', formatNumber(t.games));
    set('bestScore', formatNumber(t.bestScore));
    set('score', formatNumber(t.score));
    set('lines', formatNumber(t.lines));
    set('clearEvents', formatNumber(t.clearEvents));
    set('bestCombo', formatNumber(t.bestCombo));
    set('playMs', formatDuration(t.playMs));
    set('avgScore', t.games > 0 ? formatNumber(Math.round(t.score / t.games)) : '0');
    for (const key of ['singles', 'doubles', 'triples', 'tetrises']) {
      const el = this.clearEls[key];
      if (el) el.textContent = formatNumber(t[key]);
    }

    const records = this.history.records;
    this.el.historyEmpty.hidden = records.length > 0;
    this.el.historyList.hidden = records.length === 0;
    this.el.historyCount.textContent = records.length
      ? '按时间倒序 · 展示最近 ' + records.length + ' 局（最多保留 30 局）'
      : '按时间倒序 · 最多保留最近 30 局';

    this.el.historyList.innerHTML = records.map((r, i) => {
      const d = getDifficulty(r.difficulty);
      const bestTag = r.newBest ? '<span class="new-best-tag">新纪录</span>' : '';
      return (
        '<div class="history-row' + (r.newBest ? ' is-best' : '') + '">' +
          '<span class="history-rank">' + pad2(i + 1) + '</span>' +
          '<div class="history-main">' +
            '<div class="history-line1">' +
              '<b class="history-score">' + escapeHtml(String(r.score)) + '</b>' +
              '<span class="history-unit">分</span>' +
              '<span class="diff-pill diff-pill--' + escapeHtml(r.difficulty) + '">' + escapeHtml(d.name) + '</span>' +
              bestTag +
              '<span class="history-date">' + escapeHtml(formatDate(r.date, true)) + '</span>' +
            '</div>' +
            '<div class="history-line2">消除 ' + escapeHtml(String(r.lines)) + ' 行 · 单行 ' + escapeHtml(String(r.singles)) +
              ' / 双行 ' + escapeHtml(String(r.doubles)) + ' / 三行 ' + escapeHtml(String(r.triples)) + ' / 四行 ' + escapeHtml(String(r.tetrises)) +
              ' · 最高连消 ' + escapeHtml(String(r.maxCombo || 0)) + ' 行 · 用时 ' + escapeHtml(formatDuration(r.durationMs)) +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  openHistory() {
    if (this.game.state === 'playing') return;
    if (this.overlay.share) return;
    this.audio.unlock();
    this.overlay.history = true;
    this._renderHistory();
    this.audio.playClick();
    this._blurActive();
    this._syncOverlays();
    try { this.el.historyCloseBtn.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
  }

  closeHistory() {
    if (!this.overlay.history || this.overlay.share) return;
    this.overlay.history = false;
    this.audio.playClick();
    this._blurActive();
    this._syncOverlays();
    this._renderMenu();
  }

  /* ───────────────────────── 分享弹层与海报 ───────────────────────── */

  openShare(mode) {
    if (mode === 'run') {
      const summary = this.game.lastSummary;
      if (!summary) return;
      this.overlay.history = false;
      this.sharePayload = {
        mode: 'run',
        theme: this.theme,
        record: summary.record,
        newBest: summary.newBest,
        bestScore: summary.history.totals.bestScore,
        games: summary.history.totals.games,
        generatedAt: Date.now(),
      };
      this.shareReturn = 'result';
    } else {
      this._renderHistory();
      const h = this.history;
      this.sharePayload = {
        mode: 'history',
        theme: this.theme,
        totals: h.totals,
        records: h.records.slice(0, 3),
        recordCount: h.records.length,
        generatedAt: Date.now(),
      };
      this.shareReturn = 'history';
      this.overlay.history = true;
    }
    this.overlay.share = true;
    this.posterBlob = null;
    this.posterBlobPromise = null;
    this.shareBusy = false;
    this.audio.unlock();
    this.audio.playClick();
    this._blurActive();
    this._drawShare();
    this._syncOverlays();
    try { this.el.shareCloseBtn.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
    this._preparePosterBlob();
  }

  _drawShare() {
    if (!this.sharePayload) return;
    const canvas = this.el.sharePreview;
    const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (ctx) renderSharePoster(ctx, this.sharePayload);
    this.shareText = buildShareText(this.sharePayload);
    this.el.shareText.value = this.shareText;
    const isHistory = this.sharePayload.mode === 'history';
    this.el.shareModeTag.textContent = isHistory ? '历史总览' : '本局战绩';
    this.el.shareTitle.textContent = isHistory ? '分享历史记录' : '分享战绩';
    this.el.nativeShareBtn.hidden = typeof navigator.share !== 'function';
  }

  _preparePosterBlob() {
    this.posterBlob = null;
    this.posterBlobPromise = null;
    const token = ++this.posterToken;
    const canvas = this.el.sharePreview;
    if (!canvas || typeof canvas.toBlob !== 'function') return;
    this.posterBlobPromise = new Promise((resolve) => {
      try {
        canvas.toBlob((blob) => {
          if (token !== this.posterToken) { resolve(null); return; }
          this.posterBlob = blob || null;
          resolve(blob || null);
        }, 'image/png');
      } catch (e) {
        resolve(null);
      }
    });
  }

  closeShare() {
    if (!this.overlay.share) return;
    this.overlay.share = false;
    this.audio.playClick();
    this.posterToken++;
    this.posterBlob = null;
    this.posterBlobPromise = null;
    this.shareBusy = false;
    this.sharePayload = null;
    this.shareText = '';
    this._blurActive();
    this._syncOverlays();
    if (this.overlay.history) {
      try { this.el.historyCloseBtn.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
    } else {
      this._renderMenu();
    }
  }

  async copyShareText() {
    const text = this.shareText || this.el.shareText.value || '';
    if (!text) return false;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (e) {
      copied = false;
    }
    if (!copied) {
      let ta = null;
      try {
        ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        copied = !!document.execCommand('copy');
      } catch (e) {
        copied = false;
      } finally {
        if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
      }
    }
    if (copied) {
      this.showToast('分享文案已复制');
      return true;
    }
    try {
      this.el.shareText.focus({ preventScroll: true });
      this.el.shareText.select();
      this.el.shareText.setSelectionRange(0, text.length);
    } catch (e) { /* 忽略 */ }
    this.showToast('已选中文案，请按 Ctrl+C 复制');
    return false;
  }

  async savePoster() {
    if (!this.overlay.share || !this.sharePayload) return false;
    let blob = this.posterBlob;
    if (!blob && this.posterBlobPromise) {
      try { blob = await this.posterBlobPromise; } catch (e) { blob = null; }
    }
    if (!blob) {
      this.showToast('海报生成失败，请重试');
      return false;
    }
    const stamp = formatDate(Date.now(), false).replace(/\./g, '');
    const name = this.sharePayload.mode === 'history'
      ? 'pastel-stack-history-' + stamp + '.png'
      : 'pastel-stack-' + this.sharePayload.record.score + '-' + stamp + '.png';
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* 忽略 */ } }, 1500);
      this.showToast('海报已保存为 ' + name);
      return true;
    } catch (e) {
      this.showToast('保存失败，请长按或右键预览图保存');
      return false;
    }
  }

  async nativeShare() {
    if (!this.overlay.share || this.shareBusy) return false;
    if (typeof navigator.share !== 'function') return false;
    const text = this.shareText;
    if (!text) return false;
    this.shareBusy = true;
    const title = this.sharePayload && this.sharePayload.mode === 'history' ? '叠彩 · PASTEL STACK 历史战绩' : '叠彩 · PASTEL STACK 战绩';
    try {
      let blob = this.posterBlob;
      if (!blob && this.posterBlobPromise) {
        try { blob = await this.posterBlobPromise; } catch (e) { blob = null; }
      }
      if (blob && typeof File === 'function' && typeof navigator.canShare === 'function') {
        try {
          const file = new File([blob], 'pastel-stack.png', { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ title, text, files: [file] });
            this.showToast('已调起系统分享');
            return true;
          }
        } catch (err) {
          if (err && err.name === 'AbortError') return false;
          // 文件分享失败时退回纯文字
        }
      }
      try {
        await navigator.share({ title, text });
        this.showToast('已调起系统分享');
        return true;
      } catch (err2) {
        if (err2 && err2.name === 'AbortError') return false;
        return await this.copyShareText();
      }
    } finally {
      this.shareBusy = false;
    }
  }

  showToast(message) {
    const el = this.el.toast;
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { el.classList.remove('is-show'); }, 2400);
  }

  /* ───────────────────────── HUD 同步 ───────────────────────── */

  syncHud() {
    const g = this.game;
    if (g.state === 'menu' || !this._booted) return;
    this.el.hudScore.textContent = String(g.score);
    const d = getDifficulty(g.difficulty);
    if (this.el.hudDifficulty.textContent !== d.name) this.el.hudDifficulty.textContent = d.name;
    this.el.hudSpeed.textContent = g.getIntervalMs() + ' ms';
    this.el.hudCombo.textContent = g.stats.maxCombo ? g.stats.maxCombo + ' 行' : '—';
    this.el.hudLines.textContent = String(g.stats.lines);
    this.el.hudEvents.textContent = String(g.stats.clearEvents);
    const timeStr = formatDuration(g.elapsedMs);
    this.el.hudTime.textContent = timeStr;
    this.el.hudTimeMini.textContent = timeStr;
    this.el.hudLinesMini.textContent = String(g.stats.lines);
    let nextLabel = '—';
    if (g.next) {
      const colorIdx = PASTEL_COLORS.indexOf(g.next.color);
      nextLabel = SHAPES[g.next.type].name + ' · ' + (colorIdx >= 0 ? PASTEL_COLOR_NAMES[colorIdx] : '浅色');
    }
    if (this.el.nextName.textContent !== nextLabel) this.el.nextName.textContent = nextLabel;
    const danger = g.isDanger() && g.state === 'playing';
    this.el.boardFrame.classList.toggle('is-danger', danger);
    this.el.dangerBadge.classList.toggle('is-danger', danger);
  }

  /* ───────────────────────── Canvas 渲染 ───────────────────────── */

  _syncCanvas(canvas) {
    if (!canvas) return null;
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (cssW < 2 || cssH < 2) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    return { ctx, w, h, dpr, cssW, cssH };
  }

  _renderBoard(pal) {
    const c = this._syncCanvas(this.el.boardCanvas);
    if (!c) return;
    const ctx = c.ctx;
    const w = c.w;
    const h = c.h;
    const cw = w / COLS;
    const ch = h / ROWS;
    const g = this.game;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = pal.canvasBg;
    ctx.fillRect(0, 0, w, h);

    // 淡网格
    ctx.strokeStyle = hexA(pal.grid, 0.08);
    ctx.lineWidth = Math.max(1, cw * 0.028);
    ctx.beginPath();
    for (let i = 1; i < COLS; i++) {
      ctx.moveTo(i * cw, 0);
      ctx.lineTo(i * cw, h);
    }
    for (let j = 1; j < ROWS; j++) {
      ctx.moveTo(0, j * ch);
      ctx.lineTo(w, j * ch);
    }
    ctx.stroke();

    // 顶部危险区（第 0–1 行）：斜纹 + 底部分隔虚线
    const zoneH = ch * DANGER_ROWS;
    const danger = g.isDanger();
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, zoneH);
    ctx.clip();
    ctx.fillStyle = hexA(pal.danger, danger ? 0.22 : 0.11);
    ctx.fillRect(0, 0, w, zoneH);
    ctx.strokeStyle = hexA(pal.danger, danger ? 0.34 : 0.17);
    ctx.lineWidth = Math.max(2, cw * 0.12);
    const hatchStep = cw * 0.78;
    for (let x = -zoneH; x < w + zoneH; x += hatchStep) {
      ctx.beginPath();
      ctx.moveTo(x, zoneH);
      ctx.lineTo(x + zoneH, 0);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.setLineDash([cw * 0.32, cw * 0.22]);
    ctx.strokeStyle = hexA(pal.danger, danger ? 0.98 : 0.64);
    ctx.lineWidth = Math.max(1.5, cw * 0.07);
    ctx.beginPath();
    ctx.moveTo(0, zoneH);
    ctx.lineTo(w, zoneH);
    ctx.stroke();
    ctx.restore();

    // 幽灵落点
    const showActive = (g.state === 'playing' || g.state === 'paused') && g.current && !g.clearing;
    if (showActive) {
      const gy = getGhostY(g.board, g.current);
      if (gy !== g.current.y) {
        for (const [x, y] of getPieceCells({ ...g.current, y: gy })) {
          if (y < 0 || y >= ROWS) continue;
          const inset = cw * 0.075;
          const side = cw - inset * 2;
          boardRoundRect(ctx, x * cw + inset, y * ch + inset, side, side, Math.max(3, cw * 0.08));
          ctx.fillStyle = hexA(pal.ghost, g.softDrop ? 0.16 : 0.1);
          ctx.fill();
          ctx.save();
          ctx.setLineDash([cw * 0.2, cw * 0.15]);
          ctx.lineWidth = Math.max(1.5, cw * 0.055);
          ctx.strokeStyle = hexA(pal.ghost, g.softDrop ? 0.86 : 0.62);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 已固定的积木
    for (let r = 0; r < ROWS; r++) {
      const row = g.board[r];
      if (!row) continue;
      for (let c = 0; c < COLS; c++) {
        const color = row[c];
        if (!color) continue;
        drawPastelTile(ctx, c * cw, r * ch, cw, ch, color, pal, { garbage: color === GARBAGE_COLOR });
      }
    }

    // 当前方块
    if (showActive) {
      const alpha = g.state === 'paused' ? 0.72 : 1;
      for (const [x, y] of getPieceCells(g.current)) {
        if (y < 0 || y >= ROWS) continue;
        drawPastelTile(ctx, x * cw, y * ch, cw, ch, g.current.color, pal, { alpha });
      }
    }

    // 消行闪光
    if (g.clearing) {
      const k = 1 - clamp(g.clearing.t / g.clearing.duration, 0, 1);
      for (const r of g.clearing.rows) {
        const py = r * ch;
        ctx.fillStyle = hexA(pal.flash, 0.16 + 0.56 * k);
        ctx.fillRect(0, py, w, ch);
        const barW = w * (0.18 + 0.82 * k);
        boardRoundRect(ctx, (w - barW) / 2, py + ch * 0.35, barW, ch * 0.3, ch * 0.15);
        ctx.fillStyle = hexA(pal.flash, 0.8 * (1 - k * 0.45));
        ctx.fill();
        ctx.fillStyle = hexA(pal.flash, 0.75 * (1 - k));
        ctx.fillRect(0, py, w, Math.max(1, ch * 0.05));
      }
    }

    // 消行粒子
    for (const p of g.particles) {
      const lifeK = clamp(p.life / p.maxLife, 0, 1);
      const s = Math.max(2, p.size * cw * 0.85 * (1 - lifeK * 0.4));
      ctx.save();
      ctx.globalAlpha = 1 - lifeK * lifeK;
      ctx.translate(p.x * cw, p.y * ch);
      ctx.rotate(p.rot);
      boardRoundRect(ctx, -s / 2, -s / 2, s, s, s * 0.28);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.lineWidth = Math.max(1, s * 0.08);
      ctx.strokeStyle = hexA(pal.tileLine, 0.3);
      ctx.stroke();
      ctx.restore();
    }

    // 消行烟花：升空拖尾 → 放射火花 + 冲击光环 + 中心闪光 → 快速淡出
    for (const f of g.fireworks) {
      const lt = f.t - f.delay;
      if (lt < 0) continue;
      const p = clamp(lt / f.duration, 0, 1);
      const cx = clamp(f.x, 0.5, COLS - 0.5) * cw;
      const cy = clamp(f.y, 0.5, ROWS - 0.5) * ch;
      const launch = 0.22;
      ctx.save();
      ctx.lineCap = 'round';
      if (p < launch) {
        // 升空：亮头 + 渐隐拖尾
        const lp = p / launch;
        const ease = 1 - Math.pow(1 - lp, 2);
        const startY = Math.min(h - ch * 0.25, cy + ch * 0.95);
        const headY = startY + (cy - startY) * ease;
        const tail = ch * (0.45 + 0.35 * lp);
        const grad = ctx.createLinearGradient(cx, headY, cx, headY + tail);
        grad.addColorStop(0, hexA(f.color, 0.95));
        grad.addColorStop(0.55, hexA(f.color, 0.45));
        grad.addColorStop(1, hexA(f.color, 0));
        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(2, cw * 0.13);
        ctx.beginPath();
        ctx.moveTo(cx, headY);
        ctx.lineTo(cx, headY + tail);
        ctx.stroke();
        ctx.fillStyle = hexA(pal.flash, 0.95);
        ctx.beginPath();
        ctx.arc(cx, headY, Math.max(1.6, cw * 0.1), 0, Math.PI * 2);
        ctx.fill();
      } else {
        const e = clamp((p - launch) / (1 - launch), 0, 1);
        const ease = 1 - Math.pow(1 - e, 3);
        const fade = Math.pow(1 - e, 1.6);
        const R = f.radius * cw * ease;
        // 冲击光环
        if (e < 0.7) {
          ctx.globalAlpha = (1 - e / 0.7) * 0.55;
          ctx.strokeStyle = f.color;
          ctx.lineWidth = Math.max(1.5, cw * 0.075 * (1 - e * 0.5));
          ctx.beginPath();
          ctx.arc(cx, cy, R * 0.92, 0, Math.PI * 2);
          ctx.stroke();
        }
        // 中心闪光
        if (e < 0.45) {
          const fl = 1 - e / 0.45;
          const glowR = R * 0.8 + cw * 0.25;
          const fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
          fg.addColorStop(0, hexA(pal.flash, 0.92 * fl));
          fg.addColorStop(0.45, hexA(f.color, 0.5 * fl));
          fg.addColorStop(1, hexA(f.color, 0));
          ctx.globalAlpha = 1;
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
          ctx.fill();
        }
        // 放射火花（亮头 + 短拖尾，带轻微下坠）
        for (const sp of f.sparks) {
          const dist = R * sp.s + cw * 0.14;
          const dx = Math.cos(sp.a);
          const dy = Math.sin(sp.a);
          const px = cx + dx * dist;
          const py = cy + dy * dist + ch * 0.55 * e * e;
          const tail = cw * sp.trail * (0.35 + 0.65 * ease) * 0.42;
          const col = sp.white ? pal.flash : sp.color;
          ctx.globalAlpha = clamp(fade * (sp.white ? 1 : 0.96), 0, 1);
          ctx.strokeStyle = col;
          ctx.lineWidth = Math.max(1.4, cw * sp.size);
          ctx.beginPath();
          ctx.moveTo(px - dx * tail, py - dy * tail);
          ctx.lineTo(px, py);
          ctx.stroke();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.3, cw * sp.size * 0.62), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 得分浮字
    for (const pop of g.popups) {
      const k = clamp(pop.t / pop.duration, 0, 1);
      const popIn = 1 - Math.pow(1 - Math.min(1, k * 4), 2);
      const alpha = k < 0.7 ? 1 : clamp(1 - (k - 0.7) / 0.3, 0, 1);
      const size = Math.round(cw * (pop.big ? 1.62 : 1.38) * (0.78 + 0.22 * popIn));
      const subSize = Math.round(cw * 0.38);
      const rise = k * ch * 1.15;
      const baseTop = Math.max(1.6, pop.y) * ch;
      const cy = Math.max(ch * 1.6, baseTop - rise + ch * 0.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '800 ' + size + 'px ' + UI_FONT_NUM;
      const tw = ctx.measureText(pop.text).width;
      ctx.font = '400 ' + subSize + 'px ' + UI_FONT_CN;
      const sw = ctx.measureText(pop.sub).width;
      const pillW = Math.max(tw, sw) + cw * 1.0;
      const blockH = size * 0.74 + subSize + Math.max(2, cw * 0.08);
      const top = cy - blockH / 2;
      const pillTop = top - cw * 0.22;
      const pillH = blockH + cw * 0.44;
      boardRoundRect(ctx, w / 2 - pillW / 2, pillTop, pillW, pillH, cw * 0.34);
      ctx.fillStyle = 'rgba(32,42,68,0.95)';
      ctx.fill();
      ctx.lineWidth = Math.max(2, cw * 0.07);
      ctx.strokeStyle = hexA(pop.color, 0.85);
      ctx.stroke();
      ctx.font = '800 ' + size + 'px ' + UI_FONT_NUM;
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, w / 2, top + size * 0.74);
      ctx.font = '400 ' + subSize + 'px ' + UI_FONT_CN;
      ctx.fillStyle = '#F5F0E7';
      ctx.fillText(pop.sub, w / 2, top + size * 0.74 + subSize + Math.max(2, cw * 0.08));
      ctx.restore();
    }
  }

  _renderNext(pal) {
    const c = this._syncCanvas(this.el.nextCanvas);
    if (!c) return;
    const ctx = c.ctx;
    const w = c.w;
    const h = c.h;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = pal.nextBg;
    ctx.fillRect(0, 0, w, h);

    // 点阵底纹
    const dotGap = Math.max(10, Math.round(w / 12));
    ctx.fillStyle = hexA(pal.grid, 0.1);
    for (let y = dotGap * 0.6; y < h; y += dotGap) {
      for (let x = dotGap * 0.6; x < w; x += dotGap) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1, dotGap * 0.055), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const piece = this.game.next;
    if (!piece) return;
    const matrix = getShapeMatrix(piece.type, piece.rot);
    if (!matrix) return;
    const rows = matrix.length;
    const cols = matrix[0].length;
    // 预览区域外宽与棋盘一致（10 × --cell），画布高度 4 × --cell；
    // 格距直接取棋盘每格的像素尺寸，并在宽画布中央的 4 × 4 格内摆放积木，因此预览方块与棋盘方块 1:1 等大
    const boardCanvas = this.el.boardCanvas;
    const size = boardCanvas && boardCanvas.width >= COLS ? boardCanvas.width / COLS : Math.min(w, h) / 4;
    const grid = size * 4;
    const baseX = (w - grid) / 2;
    const baseY = (h - grid) / 2;
    const ox = baseX + (grid - cols * size) / 2;
    const oy = baseY + (grid - rows * size) / 2;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        if (!matrix[r][col]) continue;
        drawPastelTile(ctx, ox + col * size, oy + r * size, size, size, piece.color, pal, {});
      }
    }
  }

  renderCanvases() {
    const pal = mixCanvasTheme(this.themeMix);
    this._renderBoard(pal);
    this._renderNext(pal);
  }

  /* ───────────────────────── 每帧驱动（由 main 调用） ───────────────────────── */

  tick(dt) {
    this._tickThemeMix(dt);
    this.game.update(dt);
    if (!this.overlay.share) this.renderCanvases();
    this.syncHud();
  }
}

  /* ───────────── 50-main.js ───────────── */
/* ==========================================================================
   叠彩 · PASTEL STACK — 启动引导、主循环与调试接口 window.__STACK__
   ========================================================================== */

(function bootstrap() {
  const audio = new AudioEngine();
  const game = new Game(audio);
  const ui = new UI(game, audio);
  ui.init();

  /* ───────────────────────── 调试 / 验收辅助函数 ───────────────────────── */

  function debugPiece(def) {
    if (!def) return null;
    const type = SHAPES[def.type] ? def.type : 'T';
    const count = SHAPES[type].rotations.length;
    const rot = ((Math.round(Number(def.rot) || 0) % count) + count) % count;
    const base = createPiece(type, () => 0.2);
    return {
      type,
      rot,
      x: Number.isInteger(def.x) ? def.x : base.x,
      y: Number.isInteger(def.y) ? def.y : base.y,
      color: typeof def.color === 'string' && def.color ? def.color : PASTEL_COLORS[5],
    };
  }

  function parseDebugBoard(rows) {
    const board = createEmptyBoard();
    if (!Array.isArray(rows)) return board;
    // 少于 20 行时按底部对齐（方便只写底部若干行），满 20 行时按顶部对齐
    rows.forEach((row, i) => {
      const r = ROWS - rows.length + i;
      if (r < 0 || r >= ROWS) return;
      if (typeof row === 'string') {
        for (let c = 0; c < COLS && c < row.length; c++) {
          const ch = row[c];
          if (!ch || ch === '.' || ch === ' ' || ch === '0' || ch === '_') continue;
          board[r][c] = (ch === 'X' || ch === 'x' || ch === '#') ? GARBAGE_COLOR : PASTEL_COLORS[(c + r) % PASTEL_COLORS.length];
        }
      } else if (Array.isArray(row)) {
        for (let c = 0; c < COLS; c++) {
          const v = row[c];
          if (!v) continue;
          if (v === true || v === 1 || v === 'X' || v === 'x' || v === '#') board[r][c] = GARBAGE_COLOR;
          else board[r][c] = String(v);
        }
      }
    });
    return board;
  }

  function afterDebugChange() {
    ui.syncHud();
    ui.renderCanvases();
  }

  const api = {
    game,
    audio,
    ui,
    share: {
      SHARE_CARD,
      SHARE_PALETTES,
      SITE_URL,
      GITHUB_URL,
      buildShareText,
      renderSharePoster,
    },
    logic: {
      COLS, ROWS, DANGER_ROWS, SPAWN_Y, CLEAR_MS, MAX_RECORDS,
      SHAPES, TYPE_ORDER, DIFFICULTY_ORDER, DIFFICULTIES, LINE_POINTS, CLEAR_LABELS, CLEAR_COLORS,
      PASTEL_COLORS, PASTEL_COLOR_NAMES, GARBAGE_COLOR, CANVAS_THEMES, GITHUB_URL, SITE_URL,
      PREFS_KEY, HISTORY_KEY,
      getDifficulty, getFallInterval, pickType, pickPastelColor, createPiece, getShapeMatrix,
      getPieceCells, createEmptyBoard, collides, applyRotation, rotatePiece, getGhostY,
      findFullRows, clearRowsFromBoard, createRunStats, scoreForLines, createGarbageBoard,
      getTopRow, isDangerState, colorLuminance, hexToRgb, mixHex, hexA, mixCanvasTheme,
      TILE_RATIO, TILE_GAP,
      formatDuration, formatDate, formatNumber,
      defaultPrefs, normalizePrefs, loadPrefs, savePrefs,
      createEmptyHistory, normalizeRecord, normalizeHistory, recordRun, loadHistory, saveHistory, saveRunToStorage,
    },

    getState() {
      const g = game;
      const s = ui.el.shareModal.hidden ? null : ui.sharePayload;
      return {
        state: g.state,
        difficulty: g.difficulty,
        score: g.score,
        lines: g.stats.lines,
        stats: { ...g.stats },
        elapsedMs: Math.round(g.elapsedMs),
        overReason: g.overReason,
        board: g.board.map((row) => row.slice()),
        current: g.current ? { ...g.current } : null,
        next: g.next ? { ...g.next } : null,
        clearing: g.clearing ? {
          rows: g.clearing.rows.slice(),
          lines: g.clearing.lines,
          bucket: g.clearing.bucket,
          points: g.clearing.points,
          t: g.clearing.t,
        } : null,
        softDrop: g.softDrop,
        autoGravity: g.autoGravity,
        theme: ui.theme,
        themeMix: ui.themeMix,
        selectedDifficulty: ui.selectedDifficulty,
        overlay: {
          history: ui.overlay.history,
          share: ui.overlay.share,
          pause: !ui.el.pauseOverlay.hidden,
          result: !ui.el.resultOverlay.hidden,
        },
        shareMode: s ? s.mode : null,
        sharePayload: s ? JSON.parse(JSON.stringify(s)) : null,
        shareText: ui.shareText,
        audio: {
          started: audio.started,
          state: audio.state,
          muted: audio.muted,
          mood: audio.mood,
          scene: audio.scene,
          musicSteps: audio.musicSteps,
          musicLevel: audio.musicLevel,
          level: Number(audio.getLevel().toFixed(4)),
        },
        history: loadHistory(),
        lastSummary: g.lastSummary ? {
          record: { ...g.lastSummary.record },
          newBest: g.lastSummary.newBest,
          prevBest: g.lastSummary.prevBest,
        } : null,
      };
    },

    startGame(diff) { ui.startGame(diff || ui.selectedDifficulty); },
    exitGame() { if (game.state === 'playing' || game.state === 'paused') ui.exitToMenu(true); },
    pause() { ui.pauseGame(); },
    resume() { ui.resumeGame(); },
    openHistory() { ui.openHistory(); },
    closeHistory() { ui.closeHistory(); },
    openShare(mode) { ui.openShare(mode || (ui.overlay.history ? 'history' : 'run')); },
    closeShare() { ui.closeShare(); },
    setTheme(theme) { ui.setTheme(theme, { instant: true, silent: true }); return ui.theme; },
    toggleTheme() { ui.toggleTheme(); return ui.theme; },
    toggleMute() { return ui.toggleMute(); },

    setGravity(on) { game.autoGravity = !!on; game.dropAcc = 0; },
    setRng(fn) { if (typeof fn === 'function') game.rng = fn; },
    setBoard(rows, extra) {
      game.board = parseDebugBoard(rows);
      if (extra) {
        if (Object.prototype.hasOwnProperty.call(extra, 'current')) game.current = debugPiece(extra.current);
        if (Object.prototype.hasOwnProperty.call(extra, 'next')) game.next = debugPiece(extra.next);
        if (Object.prototype.hasOwnProperty.call(extra, 'clearing')) game.clearing = extra.clearing || null;
      }
      afterDebugChange();
      return game.board.map((row) => row.slice());
    },
    setCurrent(piece) {
      game.current = debugPiece(piece);
      if (piece) game.clearing = null;
      afterDebugChange();
      return game.current ? { ...game.current } : null;
    },
    setNext(piece) {
      game.next = debugPiece(piece);
      afterDebugChange();
      return game.next ? { ...game.next } : null;
    },
    setScore(v) { game.score = Math.max(0, Math.round(Number(v) || 0)); afterDebugChange(); return game.score; },
    setElapsed(ms) { game.elapsedMs = Math.max(0, Number(ms) || 0); afterDebugChange(); return game.elapsedMs; },
    setStats(partial) {
      const base = createRunStats();
      const src = partial && typeof partial === 'object' ? partial : {};
      for (const key of Object.keys(base)) {
        if (src[key] != null && Number.isFinite(Number(src[key]))) base[key] = Math.max(0, Math.round(Number(src[key])));
      }
      game.stats = base;
      afterDebugChange();
      return { ...base };
    },
    lockNow() {
      if (game.state !== 'playing' || !game.current || game.clearing) return false;
      game._lockCurrent();
      afterDebugChange();
      return true;
    },
    finishClear() {
      if (!game.clearing) return false;
      game._finishClear();
      afterDebugChange();
      return true;
    },
    forceGameOver() {
      if (game.state === 'menu' || game.state === 'gameover') return false;
      game._gameOver('debug');
      afterDebugChange();
      return true;
    },
    clearFx() { game.particles = []; game.popups = []; game.fireworks = []; afterDebugChange(); },
    advance(ms) {
      let left = Math.max(0, Number(ms) || 0) / 1000;
      let guard = 0;
      while (left > 0.00001 && guard < 2000) {
        const dt = Math.min(1 / 60, left);
        ui.tick(dt);
        left -= dt;
        guard++;
      }
      afterDebugChange();
    },
    render() { afterDebugChange(); },
    clearStorage() {
      try { localStorage.clear(); } catch (e) { /* 忽略 */ }
      return true;
    },
  };

  window.__STACK__ = api;

  /* ───────────────────────── requestAnimationFrame 主循环 ───────────────────────── */

  let last = performance.now();
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;
    ui.tick(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
})();
