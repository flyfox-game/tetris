// 叠彩 · PASTEL STACK — 零依赖端到端测试
// 仅使用 Node.js 内置模块（node:test / node:assert / 全局 fetch 与 WebSocket），
// 通过 DevTools 协议驱动本机 Edge / Chrome 直接打开 file:// 页面运行游戏。
// 运行：node --test tests/game.test.mjs   （需要 Node.js 22+ 以及 Edge 或 Chrome）

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PAGE_URL = pathToFileURL(path.join(ROOT, 'index.html')).href;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const KEYS = {
  Enter: ['Enter', 'Enter', 13],
  Escape: ['Escape', 'Escape', 27],
  Space: ['Space', ' ', 32],
  ArrowLeft: ['ArrowLeft', 'ArrowLeft', 37],
  ArrowUp: ['ArrowUp', 'ArrowUp', 38],
  ArrowRight: ['ArrowRight', 'ArrowRight', 39],
  ArrowDown: ['ArrowDown', 'ArrowDown', 40],
  KeyN: ['KeyN', 'n', 78],
  KeyM: ['KeyM', 'm', 77],
  KeyP: ['KeyP', 'p', 80],
  KeyL: ['KeyL', 'l', 76],
  Digit1: ['Digit1', '1', 49],
  Digit2: ['Digit2', '2', 50],
  Digit3: ['Digit3', '3', 51],
};

function findBrowser() {
  const candidates = [
    process.env.BROWSER_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}

async function launchBrowser() {
  const exe = findBrowser();
  if (!exe) throw new Error('未找到 Edge / Chrome，可通过环境变量 BROWSER_PATH 指定浏览器路径');

  const userDataDir = mkdtempSync(path.join(tmpdir(), 'pastel-stack-test-'));
  const child = spawn(exe, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--autoplay-policy=no-user-gesture-required',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (chunk) => { stderr += chunk; });

  const portFile = path.join(userDataDir, 'DevToolsActivePort');
  let port = 0;
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw new Error('浏览器启动失败: ' + stderr);
    if (existsSync(portFile)) {
      const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
      if (lines[0] && lines[1]) {
        port = Number(lines[0]);
        break;
      }
    }
    await delay(100);
  }
  if (!port) throw new Error('等待浏览器调试端口超时: ' + stderr);

  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find((t) => t.type === 'page');
  if (!target) throw new Error('未找到可调试的页面目标');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let nextId = 0;
  const pending = new Map();
  const pageErrors = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      pageErrors.push(d.exception?.description || d.text || 'unknown exception');
    }
    if (!msg.id || !pending.has(msg.id)) return;
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  });

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    }
    return r.result.value;
  };

  await send('Page.enable');
  await send('Runtime.enable');

  const loadFonts = () => evaluate(`Promise.all([
    document.fonts.load('400 24px "Smiley Sans"'),
    document.fonts.load('500 16px "Barlow Condensed"'),
    document.fonts.load('600 16px "Barlow Condensed"'),
    document.fonts.load('700 16px "Barlow Condensed"'),
    document.fonts.load('800 16px "Barlow Condensed"')
  ]).then(() => document.fonts.ready).then(() => true).catch(() => false)`);

  const setViewport = async (width, height, mobile = false) => {
    await send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: mobile ? 2 : 1, mobile,
    });
    await delay(120);
  };
  await setViewport(1440, 900, false);

  const waitFor = async (expression, timeout = 8000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try {
        if (await evaluate(`!!(${expression})`)) return;
      } catch (e) { /* 页面跳转中 */ }
      await delay(50);
    }
    throw new Error('等待条件超时: ' + expression);
  };

  const waitApp = () => waitFor('window.__STACK__ && window.__STACK__.ui && window.__STACK__.game && window.__STACK__.audio');

  const navigate = async (url = PAGE_URL) => {
    await send('Page.navigate', { url });
    await waitApp();
    await loadFonts();
    await delay(150);
  };

  const reload = async () => {
    await send('Page.reload', { ignoreCache: true });
    await waitApp();
    await loadFonts();
    await delay(150);
  };

  const clearStorageAndReload = async () => {
    await evaluate('try { localStorage.clear(); } catch (e) {} true');
    await reload();
  };

  const keyEvent = (type, name) => {
    const [code, key, vk] = KEYS[name];
    return send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  };
  const press = async (name, wait = 80) => {
    if (KEYS[name][0] === 'Enter') {
      // 真实 Enter 按键带回车字符，浏览器才会对聚焦按钮执行原生点击激活
      await send('Input.dispatchKeyEvent', {
        type: 'keyDown', code: 'Enter', key: 'Enter', text: '\r', unmodifiedText: '\r',
        windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13,
      });
    } else {
      await keyEvent('rawKeyDown', name);
    }
    await keyEvent('keyUp', name);
    await delay(wait);
  };
  const hold = async (name, ms) => {
    await keyEvent('rawKeyDown', name);
    await delay(ms);
    await keyEvent('keyUp', name);
    await delay(90);
  };
  const click = async (selector) => {
    const ok = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
    if (!ok) throw new Error('未找到可点击元素: ' + selector);
    await delay(80);
  };
  const state = () => evaluate('window.__STACK__.getState()');

  const close = async () => {
    try { ws.close(); } catch (e) { /* 忽略 */ }
    try {
      if (child.exitCode === null) {
        child.kill();
        await Promise.race([new Promise((resolve) => child.once('exit', resolve)), delay(2000)]);
      }
    } catch (e) { /* 忽略 */ }
    try { rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (e) { /* 忽略 */ }
  };

  return { send, evaluate, navigate, reload, clearStorageAndReload, waitFor, press, hold, click, state, setViewport, pageErrors, close };
}

/* 在页面内构造“带孔底部棋盘”的小工具字符串 */
const ROW_4_EMPTY = '..........';
const ROW_LEFT_1_HOLE = '.XXXXXXXXX';
const ROW_RIGHT_6_HOLE = '....XXXXXX';

test('叠彩 · PASTEL STACK 端到端验收', async (t) => {
  const b = await launchBrowser();
  t.after(async () => { await b.close(); });

  await t.test('1. 离线加载、零外部依赖、内嵌字体、主菜单与 GitHub 链接', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const info = await b.evaluate(`(() => {
      const R = window.__STACK__;
      const res = performance.getEntriesByType('resource').map((r) => r.name);
      const scripts = Array.from(document.scripts).map((s) => s.getAttribute('src')).filter(Boolean);
      const links = Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map((l) => l.getAttribute('href'));
      const gh = document.querySelector('.topbar a.github-link');
      const ghRect = gh ? gh.getBoundingClientRect() : null;
      const cards = Array.from(document.querySelectorAll('.diff-card')).map((c) => ({
        id: c.dataset.difficulty,
        name: c.querySelector('.diff-card__name').textContent,
        active: c.classList.contains('is-active'),
      }));
      return {
        state: R.game.state,
        menuVisible: !document.getElementById('screenMenu').hidden,
        gameHidden: document.getElementById('screenGame').hidden,
        fonts: {
          smiley: document.fonts.check('400 24px "Smiley Sans"'),
          barlow600: document.fonts.check('600 16px "Barlow Condensed"'),
          barlow800: document.fonts.check('800 16px "Barlow Condensed"'),
        },
        externalRes: res.filter((u) => !u.startsWith('file:') && !u.startsWith('data:')),
        scripts, links, cards,
        startVisible: document.getElementById('startBtn').getBoundingClientRect().width > 100,
        github: gh ? {
          href: gh.getAttribute('href'),
          target: gh.getAttribute('target'),
          rel: gh.getAttribute('rel'),
          aria: gh.getAttribute('aria-label'),
          title: gh.getAttribute('title'),
          hasIcon: !!gh.querySelector('svg path'),
          width: Math.round(ghRect.width),
          height: Math.round(ghRect.height),
          inTopbar: !!gh.closest('.topbar'),
          visible: getComputedStyle(gh).display !== 'none',
        } : null,
      };
    })()`);
    assert.equal(info.state, 'menu');
    assert.equal(info.menuVisible, true);
    assert.equal(info.gameHidden, true);
    assert.equal(info.fonts.smiley, true, '得意黑应已加载');
    assert.equal(info.fonts.barlow600, true, 'Barlow Condensed 600 应已加载');
    assert.equal(info.fonts.barlow800, true, 'Barlow Condensed 800 应已加载');
    assert.deepEqual(info.externalRes, [], '不得请求任何外部资源');
    assert.deepEqual(info.scripts, ['game.js']);
    assert.deepEqual(info.links, ['styles.css']);
    assert.deepEqual(info.cards.map((c) => c.id), ['easy', 'medium', 'hard']);
    assert.deepEqual(info.cards.map((c) => c.name), ['简单', '中等', '复杂']);
    assert.equal(info.cards.find((c) => c.active).id, 'medium', '默认选中中等难度');
    assert.equal(info.startVisible, true);
    assert.ok(info.github, '顶栏应包含 GitHub 链接');
    assert.equal(info.github.href, 'https://github.com/flyfox-game/tetris.git');
    assert.equal(info.github.target, '_blank');
    assert.ok(info.github.rel.includes('noopener') && info.github.rel.includes('noreferrer'));
    assert.equal(info.github.inTopbar, true);
    assert.equal(info.github.visible, true);
    assert.equal(info.github.hasIcon, true);
    assert.ok(info.github.width >= 36 && info.github.height >= 36, 'GitHub 图标点击区域应便于点击');
    assert.ok(info.github.aria.includes('https://github.com/flyfox-game/tetris.git'));
    assert.equal(info.github.title, 'https://github.com/flyfox-game/tetris.git');
    // 菜单底部的 GitHub 文字链接也指向同一地址
    const footLinks = await b.evaluate(`Array.from(document.querySelectorAll('.menu-foot a')).map((a) => ({ href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') }))`);
    assert.equal(footLinks.length, 1);
    assert.equal(footLinks[0].href, 'https://github.com/flyfox-game/tetris.git');
    assert.equal(footLinks[0].target, '_blank');
    // 页面上的圆角边框统一为 5px：所有元素（含隐藏界面与弹层）的计算圆角只能是 0px 或 5px
    const radiusViolations = await b.evaluate(`(() => {
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        const r = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius];
        if (r.some((v) => v !== '0px' && v !== '5px')) out.push((el.id || el.tagName) + '.' + (typeof el.className === 'string' ? el.className.split(' ')[0] : '') + ':' + r.join('/'));
      }
      return out;
    })()`);
    assert.deepEqual(radiusViolations, [], '页面所有元素的圆角应为 0px 或 5px：' + JSON.stringify(radiusViolations));
    const radiusSamples = await b.evaluate(`['.menu-panel','.diff-card','.diff-summary','.btn','.theme-switch','.github-link','.hud-card','.next-card','.key-list kbd','.touch-btn','.board-frame','#boardCanvas','#nextCanvas','.board-top-tag','.diff-badge','.overlay-card','.modal-panel','#shareText'].map((sel) => [sel, getComputedStyle(document.querySelector(sel)).borderTopLeftRadius, getComputedStyle(document.querySelector(sel)).borderBottomRightRadius])`);
    for (const [sel, tl, br] of radiusSamples) {
      if (sel === '.diff-summary') continue;
      assert.equal(tl, '5px', sel + ' 的圆角应为 5px');
      assert.equal(br, '5px', sel + ' 的圆角应为 5px');
    }
    assert.equal(radiusSamples.find((s) => s[0] === '.diff-summary')[1], '0px', '难度摘要左侧应保持直角与强调竖条衔接');
  });

  await t.test('2. 白天 / 黑夜模式：按钮与 N 键切换、平滑过渡、音乐情绪与偏好持久化', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const dayBg = await b.evaluate('getComputedStyle(document.body).backgroundColor');
    assert.equal(await b.evaluate('document.documentElement.dataset.theme'), 'day');
    assert.equal((await b.state()).themeMix, 0);

    await b.click('#themeNight');
    await b.waitFor('window.__STACK__.ui.themeMix > 0.97', 5000);
    let s = await b.state();
    assert.equal(s.theme, 'night');
    assert.ok(s.themeMix > 0.96, 'Canvas 配色应平滑过渡到黑夜');
    assert.equal(await b.evaluate('document.documentElement.dataset.theme'), 'night');
    assert.equal(await b.evaluate('document.getElementById("themeNight").classList.contains("is-active")'), true);
    assert.equal(await b.evaluate('document.getElementById("themeDay").getAttribute("aria-pressed")'), 'false');
    assert.equal(s.audio.started, true, '点击主题按钮应解锁音频');
    await b.waitFor('window.__STACK__.audio.state === "running"', 4000);
    assert.equal(s.audio.mood, 'night');
    const nightBg = await b.evaluate('getComputedStyle(document.body).backgroundColor');
    assert.notEqual(dayBg, nightBg, '昼夜背景色应不同');
    const cssVars = await b.evaluate(`(() => { const cs = getComputedStyle(document.documentElement); return { theme: document.documentElement.dataset.theme, bg: cs.getPropertyValue('--bg').trim(), meta: document.querySelector('meta[name="theme-color"]').content, prefs: JSON.parse(localStorage.getItem('pastel-stack-prefs-v1') || '{}') }; })()`);
    assert.equal(cssVars.theme, 'night');
    assert.equal(cssVars.bg.toUpperCase(), '#0E1428');
    assert.equal(cssVars.prefs.theme, 'night');
    assert.equal(cssVars.meta.toUpperCase(), '#0E1428');

    // 键盘 N 切回白昼
    await b.press('KeyN');
    await b.waitFor('window.__STACK__.ui.themeMix < 0.03', 5000);
    s = await b.state();
    assert.equal(s.theme, 'day');
    assert.equal(s.audio.mood, 'day');
    assert.equal(await b.evaluate('document.documentElement.dataset.theme'), 'day');
    assert.equal(await b.evaluate('document.getElementById("themeDay").getAttribute("aria-pressed")'), 'true');

    // 切到黑夜后刷新，应恢复黑夜且无闪烁
    await b.press('KeyN');
    await b.reload();
    s = await b.state();
    assert.equal(s.theme, 'night');
    assert.equal(await b.evaluate('document.documentElement.dataset.theme'), 'night');
    assert.equal(s.themeMix, 1);
    assert.equal(await b.evaluate('document.getElementById("themeNight").classList.contains("is-active")'), true);

    // 恢复白昼，避免影响后续用例
    await b.click('#themeDay');
    await b.waitFor('window.__STACK__.ui.themeMix < 0.03', 5000);
  });

  await t.test('3. 三档难度：下落节奏、统一 2 行开局堆叠、形状权重、浅色配色与菜单选择', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const logic = await b.evaluate(`(() => {
      const L = window.__STACK__.logic;
      function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
      const diff = {};
      for (const id of L.DIFFICULTY_ORDER) {
        const d = L.DIFFICULTIES[id];
        const wsum = L.TYPE_ORDER.reduce((s, k) => s + d.weights[k], 0);
        const rng = seeded(11 + id.length);
        const counts = { I: 0, O: 0, T: 0, L: 0 };
        for (let i = 0; i < 6000; i++) counts[L.pickType(id, rng)]++;
        diff[id] = {
          name: d.name, fallMs: d.fallMs, minFallMs: d.minFallMs, softDropMs: d.softDropMs,
          garbageRows: d.startGarbageRows, holes: d.garbageHoles, wsum, weights: d.weights, counts,
          interval0: L.getFallInterval(id, 0, false),
          interval50: L.getFallInterval(id, 50, false),
          interval999: L.getFallInterval(id, 999, false),
          soft0: L.getFallInterval(id, 0, true),
          soft999: L.getFallInterval(id, 999, true),
        };
      }
      const shapeInfo = L.TYPE_ORDER.map((k) => ({ type: k, rotations: L.SHAPES[k].rotations.length, cells: L.SHAPES[k].rotations.map((m) => m.flat().reduce((a, b) => a + b, 0)) }));
      const colors = L.PASTEL_COLORS.concat([L.GARBAGE_COLOR]);
      const lum = colors.map((c) => ({ c, l: Number(L.colorLuminance(c).toFixed(3)) }));
      const gens = {};
      for (const id of L.DIFFICULTY_ORDER) {
        const board = L.createGarbageBoard(id, seeded(42));
        let filled = 0; const rows = [];
        for (let r = 0; r < L.ROWS; r++) {
          const n = board[r].filter(Boolean).length;
          if (n > 0) { filled += n; rows.push({ r, n, colors: Array.from(new Set(board[r].filter(Boolean))) }); }
        }
        gens[id] = { filled, rows, bottomRowHoles: board[L.ROWS - 1].filter((v) => !v).length };
      }
      const rng = seeded(7);
      const pieces = [];
      for (let i = 0; i < 300; i++) { const p = L.createPiece(L.pickType('medium', rng), rng); pieces.push(p); }
      const allPastel = pieces.every((p) => L.PASTEL_COLORS.includes(p.color));
      const distinctColors = new Set(pieces.map((p) => p.color)).size;
      const distinctTypes = new Set(pieces.map((p) => p.type)).size;
      // 旋转与踢墙
      const empty = L.createEmptyBoard();
      const t0 = { type: 'T', rot: 0, x: 3, y: 2, color: '#FFB3C1' };
      const t1 = L.rotatePiece(empty, t0, 1);
      const t2 = L.rotatePiece(empty, t1, 1);
      const o0 = { type: 'O', rot: 0, x: 4, y: 2, color: '#A9C8F5' };
      const oRot = L.rotatePiece(empty, o0, 1);
      const iWall = { type: 'I', rot: 0, x: 0, y: 2, color: '#B8E6B0' };
      const iKick = L.rotatePiece(empty, iWall, 1);
      const ghostBoard = L.createEmptyBoard();
      ghostBoard[L.ROWS - 1][3] = '#B8E6B0';
      const ghost = L.getGhostY(ghostBoard, { type: 'I', rot: 0, x: 0, y: 2, color: '#B8E6B0' });
      return { diff, shapeInfo, lum, gens, allPastel, distinctColors, distinctTypes, tRot: [t0.rot, t1.rot, t2.rot], tCells: L.getPieceCells(t1), oRot, iKick, ghost, dangerRows: L.DANGER_ROWS, spawnY: L.SPAWN_Y, linePoints: L.LINE_POINTS };
    })()`);

    const { easy, medium, hard } = logic.diff;
    assert.ok(easy.interval0 > medium.interval0 && medium.interval0 > hard.interval0, '简单 > 中等 > 复杂 的下落间隔');
    assert.ok(easy.minFallMs > medium.minFallMs && medium.minFallMs > hard.minFallMs, '最快下落间隔递增');
    assert.ok(easy.soft0 < easy.interval0 && medium.soft0 < medium.interval0 && hard.soft0 < hard.interval0, '按住下键应明显加速');
    assert.ok(easy.interval0 > 0.3 && medium.minFallMs > 0 && hard.minFallMs > 0);
    // 初始行高统一为 2 行：三档难度开局都只有底部 2 行、每行 8 格预置积木 + 2 个孔
    assert.equal(easy.garbageRows, 2);
    assert.equal(medium.garbageRows, 2);
    assert.equal(hard.garbageRows, 2);
    assert.equal(easy.holes, 2);
    assert.equal(medium.holes, 2);
    assert.equal(hard.holes, 2);
    assert.equal(logic.gens.easy.filled, 16);
    assert.equal(logic.gens.medium.filled, 16);
    assert.equal(logic.gens.hard.filled, 16);
    for (const id of ['easy', 'medium', 'hard']) {
      assert.equal(logic.gens[id].rows.length, 2, id + ' 开局应恰好预置 2 行');
      assert.deepEqual(logic.gens[id].rows.map((r) => r.r), [18, 19], id + ' 预置积木应位于最底部两行');
      assert.equal(logic.gens[id].bottomRowHoles, 2, id + ' 底行应恰好保留 2 个孔');
    }
    for (const id of ['easy', 'medium', 'hard']) {
      assert.ok(Math.abs(logic.diff[id].wsum - 1) < 1e-9, id + ' 权重合计为 1');
      assert.ok(logic.diff[id].interval50 < logic.diff[id].interval0, id + ' 每 10 行应逐步提速');
      assert.ok(logic.diff[id].interval999 >= logic.diff[id].minFallMs, id + ' 不低于最快间隔');
      assert.equal(logic.diff[id].interval999, logic.diff[id].minFallMs);
      assert.ok(logic.diff[id].soft999 <= logic.diff[id].soft0 + 10);
    }
    for (const row of logic.gens.easy.rows.concat(logic.gens.medium.rows, logic.gens.hard.rows)) {
      assert.equal(row.n, 8, '每行开局积木应留出 2 个孔');
      assert.deepEqual(row.colors, ['#D6D1E2']);
    }
    // 不同难度形状权重：简单偏 I/O，复杂偏 T/L
    const eTL = easy.counts.T + easy.counts.L;
    const hTL = hard.counts.T + hard.counts.L;
    assert.ok(eTL / 6000 < 0.46, '简单难度 T+L 占比应接近 0.40');
    assert.ok(hTL / 6000 > 0.60, '复杂难度 T+L 占比应接近 0.65');
    assert.ok(hard.counts.T > easy.counts.T && hard.counts.L > easy.counts.L, '复杂难度 T / L 出现更多');
    assert.ok(easy.counts.O > hard.counts.O, '简单难度方块 O 出现更多');
    for (const id of ['easy', 'medium', 'hard']) {
      for (const k of ['I', 'O', 'T', 'L']) assert.ok(logic.diff[id].counts[k] > 300, id + ' 难度 ' + k + ' 应随机出现');
    }
    // 形状只有四种经典积木，每种旋转态都是 4 格
    assert.deepEqual(logic.shapeInfo.map((s) => s.type), ['I', 'O', 'T', 'L']);
    assert.deepEqual(logic.shapeInfo.map((s) => s.rotations), [2, 1, 4, 4]);
    assert.ok(logic.shapeInfo.every((s) => s.cells.every((n) => n === 4)));
    // 浅色系
    const minLum = Math.min(...logic.lum.map((x) => x.l));
    assert.ok(minLum > 0.5, '所有积木色应为浅色（相对亮度 > 0.5），实测最小 ' + minLum);
    assert.equal(logic.lum.length, 9);
    assert.equal(logic.allPastel, true);
    assert.equal(logic.distinctColors, 8, '随机颜色应覆盖 8 种浅色');
    assert.equal(logic.distinctTypes, 4, '随机形状应覆盖 4 种积木');
    // 旋转与墙踢
    assert.deepEqual(logic.tRot, [0, 1, 2]);
    assert.deepEqual(logic.tCells, [[4, 2], [3, 3], [4, 3], [4, 4]]);
    assert.equal(logic.oRot.rot, 0, 'O 形旋转后不变');
    assert.ok(logic.iKick && logic.iKick.x >= 0, 'I 形贴左墙旋转应通过踢墙成功');
    assert.equal(logic.ghost, 18, '幽灵落点应停在障碍格正上方');
    assert.equal(logic.dangerRows, 2);
    assert.equal(logic.spawnY, 2);
    assert.deepEqual(logic.linePoints, [0, 10, 30, 50, 70]);

    // 菜单交互：点击 / 方向键 / 数字键
    await b.click('.diff-card[data-difficulty="easy"]');
    let uiDiff = await b.evaluate(`({ sel: window.__STACK__.ui.selectedDifficulty, summary: document.getElementById('diffSummary').textContent, checked: document.querySelector('.diff-card[data-difficulty="easy"]').getAttribute('aria-checked'), active: document.querySelector('.diff-card[data-difficulty="easy"]').classList.contains('is-active'), prefs: JSON.parse(localStorage.getItem('pastel-stack-prefs-v1')).difficulty })`);
    assert.equal(uiDiff.sel, 'easy');
    assert.equal(uiDiff.checked, 'true');
    assert.equal(uiDiff.active, true);
    assert.equal(uiDiff.prefs, 'easy');
    assert.ok(uiDiff.summary.includes('0.90') && uiDiff.summary.includes('2 行带孔积木'));
    const easyCard = await b.evaluate(`({ desc: document.querySelector('.diff-card[data-difficulty="easy"] .diff-card__desc').textContent, stackPipsOn: document.querySelectorAll('.diff-card[data-difficulty="easy"] .bar-row:nth-child(2) .pips .on').length, hardDesc: document.querySelector('.diff-card[data-difficulty="hard"] .diff-card__desc').textContent, hardStackPipsOn: document.querySelectorAll('.diff-card[data-difficulty="hard"] .bar-row:nth-child(2) .pips .on').length })`);
    assert.ok(easyCard.desc.includes('两行带孔积木'), '简单难度卡片应说明开局两行带孔积木');
    assert.equal(easyCard.stackPipsOn, 2, '简单难度「堆叠」刻度应为 2 格');
    assert.ok(easyCard.hardDesc.includes('两行带孔积木'), '复杂难度卡片应说明开局两行带孔积木');
    assert.equal(easyCard.hardStackPipsOn, 2, '复杂难度「堆叠」刻度应为 2 格');
    await b.press('ArrowRight');
    assert.equal(await b.evaluate('window.__STACK__.ui.selectedDifficulty'), 'medium');
    await b.press('ArrowLeft');
    assert.equal(await b.evaluate('window.__STACK__.ui.selectedDifficulty'), 'easy');
    await b.press('Digit3');
    assert.equal(await b.evaluate('window.__STACK__.ui.selectedDifficulty'), 'hard');
    assert.equal(await b.evaluate('document.querySelector(".diff-card[data-difficulty=\\"hard\\"]").getAttribute("aria-checked")'), 'true');

    // 按 Enter 开始「复杂」：初始行高 2 行（16 格带孔积木），节奏应为 400ms
    await b.press('Enter', 140);
    let s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.difficulty, 'hard');
    let filled = await b.evaluate(`window.__STACK__.game.board.flat().filter(Boolean).length`);
    assert.equal(filled, 16, '复杂难度开局应有 2 行、每行 8 格预置积木');
    assert.equal(s.board.slice(0, 2).flat().filter(Boolean).length, 0, '开局时顶部危险区应为空');
    assert.equal(s.board.slice(0, 18).flat().filter(Boolean).length, 0, '初始阶段预置积木只允许出现在最底部两行');
    assert.equal(s.board.slice(18).flat().filter(Boolean).length, 16, '最底部两行应各有 8 格预置积木');
    assert.equal(s.score, 0);
    assert.ok(s.current && s.next, '开局应同时生成当前方块与下一个方块');
    assert.equal(await b.evaluate('window.__STACK__.game.getIntervalMs()'), 400);
    assert.equal(await b.evaluate('document.getElementById("hudDifficulty").textContent'), '复杂');

    // 另外两档的开局初始行高同样为 2 行（各 16 格），节奏与形状权重保持难度差异
    for (const [id, expected, interval] of [['easy', 16, 900], ['medium', 16, 620]]) {
      await b.evaluate(`(() => { const R = window.__STACK__; R.ui.startGame(${JSON.stringify(id)}); R.setGravity(false); })()`);
      await delay(60);
      const cur = await b.state();
      assert.equal(cur.difficulty, id);
      assert.equal(await b.evaluate('window.__STACK__.game.board.flat().filter(Boolean).length'), expected, id + ' 开局预置格数');
      assert.equal(cur.board.slice(0, 18).flat().filter(Boolean).length, 0, id + ' 初始预置积木应只在底部两行');
      assert.equal(cur.board.slice(18).flat().filter(Boolean).length, expected);
      assert.equal(await b.evaluate('window.__STACK__.game.getIntervalMs()'), interval);
    }
    await b.evaluate('window.__STACK__.ui.exitToMenu(true)');
    await delay(60);
  });

  await t.test('4. 操作：左右键移动、空格 / Enter 旋转、下键加速、右侧下一个方块预览', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.click('.diff-card[data-difficulty="medium"]');
    await b.click('#startBtn');
    let s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.difficulty, 'medium');
    await b.evaluate('window.__STACK__.setGravity(false)');

    // 固定成 T 形，逐项验证真实键盘事件
    await b.evaluate(`window.__STACK__.setCurrent({ type: 'T', rot: 0, x: 3, y: 2, color: '#FFB3C1' })`);
    await b.press('ArrowLeft');
    assert.equal(await b.evaluate('window.__STACK__.game.current.x'), 2, '← 左移一格');
    await b.press('ArrowRight');
    await b.press('ArrowRight');
    assert.equal(await b.evaluate('window.__STACK__.game.current.x'), 4, '→ 右移一格');
    await b.evaluate(`window.__STACK__.setCurrent({ type: 'T', rot: 0, x: 0, y: 2, color: '#FFB3C1' })`);
    await b.press('ArrowLeft');
    await b.press('ArrowLeft');
    assert.equal(await b.evaluate('window.__STACK__.game.current.x'), 0, '左边界不可越界');
    await b.evaluate(`window.__STACK__.setCurrent({ type: 'T', rot: 0, x: 7, y: 2, color: '#FFB3C1' })`);
    await b.press('ArrowRight');
    assert.equal(await b.evaluate('window.__STACK__.game.current.x'), 7, '右边界不可越界');

    // 空格与 Enter 都旋转方块方向
    await b.evaluate(`window.__STACK__.setCurrent({ type: 'T', rot: 0, x: 3, y: 2, color: '#FFB3C1' })`);
    const seq0 = await b.evaluate('window.__STACK__.audio.sfxSeq');
    await b.press('Space');
    assert.equal(await b.evaluate('window.__STACK__.game.current.rot'), 1, '空格旋转一次');
    await b.press('Enter');
    assert.equal(await b.evaluate('window.__STACK__.game.current.rot'), 2, 'Enter 再次旋转');
    const rotSfx = await b.evaluate(`window.__STACK__.audio.sfxLog.filter((e) => e.name === 'rotate' && e.seq > ${seq0}).length`);
    assert.equal(rotSfx, 2, '两次旋转都应触发旋转音效');
    assert.ok(await b.evaluate(`window.__STACK__.audio.sfxLog.some((e) => e.name === 'move' && e.seq > ${seq0})`) === false, '旋转不应触发移动音效');
    assert.equal(await b.evaluate('window.__STACK__.game.score'), 0, '移动与旋转不加分');

    // 按住 ↓ 加速下落：中等难度通常 620ms/格，按住约 260ms 应明显多落数格
    await b.evaluate(`(() => { const R = window.__STACK__; R.setCurrent({ type: 'T', rot: 0, x: 3, y: 2, color: '#FFB3C1' }); R.setGravity(true); })()`);
    const normalInterval = await b.evaluate('window.__STACK__.game.getIntervalMs()');
    assert.equal(normalInterval, 620);
    await b.hold('ArrowDown', 260);
    const afterDrop = await b.state();
    const dropped = afterDrop.current ? afterDrop.current.y - 2 : 0;
    assert.ok(dropped >= 3, '按住 260ms 下键应至少加速下落 3 格，实际 ' + dropped + ' 格（通常 620ms 才落 1 格）');
    assert.equal(afterDrop.softDrop, false, '松开下键后应停止加速');
    assert.ok(await b.evaluate(`window.__STACK__.audio.sfxLog.filter((e) => e.name === 'move').length >= 3`));

    // 右侧“下一个”面板：位置在棋盘右侧，画布有真实绘制，文案显示形状与颜色
    await b.evaluate(`(() => { const R = window.__STACK__; R.setGravity(false); R.setBoard(Array.from({ length: 20 }, () => Array(10).fill(null))); R.setCurrent({ type: 'T', rot: 0, x: 3, y: 18, color: '#FFB3C1' }); R.setNext({ type: 'L', rot: 0, x: 3, y: 2, color: '#C5B3F0' }); })()`);
    const layout = await b.evaluate(`(() => {
      const R = window.__STACK__; R.render();
      const bf = document.getElementById('boardFrame').getBoundingClientRect();
      const nc = document.querySelector('.next-card').getBoundingClientRect();
      const nw = document.querySelector('.next-wrap').getBoundingClientRect();
      const cv = document.getElementById('nextCanvas');
      const bc = document.getElementById('boardCanvas');
      const ctx = cv.getContext('2d');
      const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const colors = new Set();
      for (let i = 0; i < data.length; i += 4 * 37) colors.add(data[i] + ',' + data[i + 1] + ',' + data[i + 2]);
      let minX = cv.width, maxX = -1, minY = cv.height, maxY = -1, purpleCount = 0;
      for (let y = 0; y < cv.height; y++) {
        for (let x = 0; x < cv.width; x++) {
          const i = (y * cv.width + x) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (Math.abs(r - 197) < 24 && Math.abs(g - 179) < 24 && Math.abs(b - 240) < 24) {
            purpleCount++;
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
        }
      }
      return {
        ncLeft: nc.left, ncRight: nc.right, bfRight: bf.right, colors: colors.size, purple: purpleCount > 50,
        name: document.getElementById('nextName').textContent, cw: cv.width, ch: cv.height,
        css: { w: cv.clientWidth, h: cv.clientHeight }, boardPxW: bc.width, boardCssW: bc.clientWidth,
        bfW: bf.width, bfH: bf.height, ncW: nc.width, wrapW: nw.width, wrapLeft: nw.left, wrapRight: nw.right,
        canvasLeft: cv.getBoundingClientRect().left, canvasRight: cv.getBoundingClientRect().right,
        purpleBox: purpleCount > 0 ? { w: maxX - minX + 1, h: maxY - minY + 1 } : null,
      };
    })()`);
    assert.ok(layout.ncLeft > layout.bfRight, '“下一个”面板应位于棋盘右侧');
    assert.ok(layout.colors >= 3, '下一个方块预览画布应已绘制内容');
    assert.equal(layout.purple, true, '预览画布应绘制出下一个 L 形积木的薰衣草色');
    assert.ok(layout.name.includes('L 形') && layout.name.includes('薰衣草'), '预览文案应提示形状与颜色');
    assert.ok(layout.cw > 0 && layout.ch > 0 && layout.css.w > 0 && layout.css.h > 0);
    // 需求：棋盘、「下一个」预览卡片与预览区域等宽——棋盘外框外宽 = 预览卡片外宽 = 虚线预览区域外宽 = 棋盘 Canvas 宽度
    assert.ok(Math.abs(layout.bfW - layout.wrapW) <= 1, '棋盘外框宽度应等于虚线预览区域宽度：' + layout.bfW + ' vs ' + layout.wrapW);
    assert.ok(Math.abs(layout.bfW - layout.boardCssW) <= 1, '棋盘外框宽度应等于棋盘 Canvas 宽度：' + layout.bfW + ' vs ' + layout.boardCssW);
    assert.ok(Math.abs(layout.wrapW - layout.boardCssW) <= 1, '虚线预览区域宽度应等于棋盘 Canvas 宽度：' + layout.wrapW + ' vs ' + layout.boardCssW);
    assert.ok(Math.abs(layout.ncW - layout.wrapW) <= 1, '「下一个」预览卡片宽度应等于预览区域宽度：' + layout.ncW + ' vs ' + layout.wrapW);
    assert.ok(Math.abs(layout.ncW - layout.bfW) <= 1, '「下一个」预览卡片宽度应等于棋盘宽度：' + layout.ncW + ' vs ' + layout.bfW);
    // 需求：预览方块大小与棋盘一致——预览画布高度 = 4 格，每格 CSS / 内部像素均与棋盘单格相等，积木在宽预览区中居中
    assert.ok(layout.css.w > layout.css.h, '宽预览区域中的画布应为横向宽矩形，积木居中摆放');
    assert.ok(Math.abs(layout.css.h / 4 - layout.boardCssW / 10) <= 0.6, '预览每格 CSS 尺寸应等于棋盘每格尺寸：预览 ' + (layout.css.h / 4) + ' vs 棋盘 ' + (layout.boardCssW / 10));
    assert.ok(Math.abs(layout.ch / 4 - layout.boardPxW / 10) <= 0.6, '预览每格内部像素应等于棋盘每格像素：预览 ' + (layout.ch / 4) + ' vs 棋盘 ' + (layout.boardPxW / 10));
    assert.ok(Math.abs((layout.wrapLeft + layout.wrapRight) / 2 - layout.ncLeft - layout.ncW / 2) <= 1, '预览区域应在棋盘等宽的卡片内水平居中');
    // 预览中下一个 L 形（rot 0，占 3 列 × 2 行）的紫色实际绘制宽度 / 高度应约为 3 格 / 2 格，并在宽预览区域中居中
    const boardPxCell = layout.boardPxW / 10;
    const expectBoxW = boardPxCell * 3;
    const expectBoxH = boardPxCell * 2;
    assert.ok(Math.abs(layout.purpleBox.w - expectBoxW) <= 8, '预览 L 形绘制宽度应约为棋盘 3 格宽：' + layout.purpleBox.w + ' vs ' + expectBoxW);
    assert.ok(Math.abs(layout.purpleBox.h - expectBoxH) <= 8, '预览 L 形绘制高度应约为棋盘 2 格高：' + layout.purpleBox.h + ' vs ' + expectBoxH);

    // 当前方块落定后，原“下一个”成为新的当前方块，并生成再下一个
    await b.evaluate('window.__STACK__.lockNow()');
    await delay(60);
    s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.current.type, 'L');
    assert.equal(s.current.color, '#C5B3F0', '原下一个方块应原样登场');
    assert.ok(s.next && s.next.type && s.next.color, '应立刻补充新的下一个方块');
    assert.equal(await b.evaluate('window.__STACK__.game.score'), 0, '只落定未消行不得分');
    const refreshedNext = await b.evaluate(`(() => { const R = window.__STACK__; R.render(); const s = R.getState(); return { label: document.getElementById('nextName').textContent, type: s.next.type, color: s.next.color }; })()`);
    const shapeNames = { I: '长条', O: '方块', T: 'T 形', L: 'L 形' };
    assert.ok(refreshedNext.label.startsWith(shapeNames[refreshedNext.type]), '刷新后的预览文案应对应新的下一个方块形状：' + refreshedNext.label + ' / ' + refreshedNext.type);
    assert.ok(refreshedNext.label.includes(' · '), '预览文案应同时包含形状与颜色');
    await b.evaluate('window.__STACK__.ui.exitToMenu(true)');
    await delay(60);
  });

  await t.test('5. 消行计分 1→10 / 2→30 / 3→50 / 4→70，四档提示音各不相同，消行动画与棋盘收束', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    const cases = [
      {
        lines: 1, points: 10, top: [ROW_RIGHT_6_HOLE], piece: { type: 'I', rot: 0, x: 0, y: 19, color: '#A9C8F5' },
        checkBoard: (board) => assert.equal(board.flat().filter(Boolean).length, 0, '单行消除后棋盘应为空'),
      },
      {
        lines: 2, points: 30, top: ['..XXXXXXXX', '..XXXXXXXX'], piece: { type: 'O', rot: 0, x: 0, y: 18, color: '#FFB3C1' },
        checkBoard: (board) => assert.equal(board.flat().filter(Boolean).length, 0, '双行消除后棋盘应为空'),
      },
      {
        lines: 3, points: 50, top: [ROW_4_EMPTY, ROW_LEFT_1_HOLE, ROW_LEFT_1_HOLE, ROW_LEFT_1_HOLE], piece: { type: 'I', rot: 1, x: 0, y: 16, color: '#B8E6B0' },
        checkBoard: (board) => {
          assert.equal(board.flat().filter(Boolean).length, 1, '三行消除后应只剩最上面那格');
          assert.equal(board[19][0], '#B8E6B0', '剩余一格应落到底部');
          assert.equal(board[18][0], null);
        },
      },
      {
        lines: 4, points: 70, top: [ROW_LEFT_1_HOLE, ROW_LEFT_1_HOLE, ROW_LEFT_1_HOLE, ROW_LEFT_1_HOLE], piece: { type: 'I', rot: 1, x: 0, y: 16, color: '#C5B3F0' },
        checkBoard: (board) => assert.equal(board.flat().filter(Boolean).length, 0, '四行消除后棋盘应为空'),
      },
    ];
    const sfxEntries = [];

    for (const c of cases) {
      await b.evaluate(`(() => {
        const R = window.__STACK__;
        R.startGame('medium'); R.setGravity(false);
        R.setBoard(${JSON.stringify(c.top)}, {
          current: ${JSON.stringify(c.piece)},
          next: { type: 'O', rot: 0, x: 4, y: 2, color: '#A9C8F5' },
        });
      })()`);
      const seqBefore = await b.evaluate('window.__STACK__.audio.sfxSeq');
      await b.evaluate('window.__STACK__.lockNow()');
      const mid = await b.state();
      assert.equal(mid.score, c.points, '同时消 ' + c.lines + ' 行应恰好得 ' + c.points + ' 分（不是逐行累加）');
      assert.equal(mid.stats.lines, c.lines);
      assert.equal(mid.stats.clearEvents, 1);
      assert.equal(mid.stats.maxCombo, c.lines);
      const key = ['singles', 'doubles', 'triples', 'tetrises'][c.lines - 1];
      assert.equal(mid.stats[key], 1, key + ' 计数应为 1');
      assert.equal(mid.clearing.lines, c.lines, '锁定时应进入消行动画，等待行收束');
      assert.equal(mid.clearing.rows.length, c.lines);
      assert.equal(mid.current, null, '消行动画期间不应立刻生成新方块');
      assert.equal(mid.board[19].every(Boolean), true, '动画期间满行仍保留在棋盘上');
      // 消行烟花：每行至少 2 发（四行连消每行 3 发），分布在被消除的行上，单发延迟 + 时长不超过 0.9 s
      const fw = await b.evaluate(`(() => { const g = window.__STACK__.game; return g.fireworks.map((f) => ({ y: f.y, delay: f.delay, duration: f.duration, sparks: f.sparks.length, color: f.color })); })()`);
      const expectedMin = c.lines * 2;
      assert.ok(fw.length >= expectedMin, '消 ' + c.lines + ' 行应出现至少 ' + expectedMin + ' 发烟花，实际 ' + fw.length);
      const clearedRows = new Set(mid.clearing.rows.map((r) => r + 0.5));
      for (const f of fw) {
        assert.ok(Math.abs(f.y - Math.round(f.y - 0.5) - 0.5) < 1e-6 && clearedRows.has(f.y), '烟花应出现在被消除的行上：y=' + f.y + ' rows=' + JSON.stringify(mid.clearing.rows));
        assert.ok(f.sparks >= 12, '每发烟花应包含 12 个以上的放射火花，实际 ' + f.sparks);
        assert.ok(f.delay >= 0 && f.delay + f.duration <= 0.9, '烟花应在 1 秒内快速消失：delay=' + f.delay + ' duration=' + f.duration);
      }
      assert.ok(Array.from(clearedRows).every((y) => fw.some((f) => Math.abs(f.y - y) < 1e-6)), '每个被消除的行上都应绽放烟花');
      // 提示音
      const entries = await b.evaluate(`window.__STACK__.audio.sfxLog.filter((e) => e.seq > ${seqBefore})`);
      const lc = entries.filter((e) => e.name === 'lineClear');
      assert.equal(lc.length, 1, '每次消行只触发一条 lineClear 音效记录');
      assert.equal(lc[0].lines, c.lines);
      assert.equal(lc[0].points, c.points);
      assert.equal(lc[0].notes.length, [2, 3, 5, 7][c.lines - 1]);
      assert.equal(entries.some((e) => e.name === 'lock'), false, '消行时不再叠加落定音');
      sfxEntries.push(lc[0]);

      // 收束动画：不按任何键等待自动结束（用调试推进代替长时间等待）
      await b.evaluate('window.__STACK__.advance(420)');
      const done = await b.state();
      assert.equal(done.clearing, null, '消行动画应自动结束');
      assert.equal(done.current.type, 'O', '动画结束后原下一个方块应登场');
      assert.equal(done.current.color, '#A9C8F5');
      assert.equal(done.score, c.points);
      c.checkBoard(done.board);
      // 烟花快速消失：再过 0.6 s 全部清空
      await b.evaluate('window.__STACK__.advance(600)');
      const fwGone = await b.evaluate('window.__STACK__.game.fireworks.length');
      assert.equal(fwGone, 0, '烟花绽放后应快速消失（1 秒内清空），剩余 ' + fwGone);
    }

    // 四档音效的配方互不相同：音高序列、点数与标签都不同
    const noteKeys = sfxEntries.map((e) => JSON.stringify(e.notes));
    assert.equal(new Set(noteKeys).size, 4, '四种消行行数的音符序列必须两两不同');
    assert.deepEqual(sfxEntries.map((e) => e.points), [10, 30, 50, 70]);
    assert.equal(new Set(sfxEntries.map((e) => e.label)).size, 4, '四档音效应有不同标签');
    const uniquePitches = sfxEntries.map((e) => new Set(e.notes));
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        assert.notDeepEqual(Array.from(uniquePitches[i]), Array.from(uniquePitches[j]));
      }
    }

    // 多次消除累加，且新纪录/统计实时反映在 HUD
    await b.evaluate(`(() => {
      const R = window.__STACK__; R.startGame('easy'); R.setGravity(false);
      R.setBoard(${JSON.stringify(cases[0].top)}, { current: ${JSON.stringify(cases[0].piece)} });
      R.lockNow(); R.finishClear();
      R.setBoard(${JSON.stringify(cases[3].top)}, { current: ${JSON.stringify(cases[3].piece)} });
      R.lockNow(); R.finishClear();
      R.render();
    })()`);
    const multi = await b.state();
    assert.equal(multi.score, 80, '单行 10 + 四行 70 = 80');
    assert.equal(multi.stats.lines, 5);
    assert.equal(multi.stats.clearEvents, 2);
    assert.equal(multi.stats.maxCombo, 4);
    assert.equal(await b.evaluate('document.getElementById("hudScore").textContent'), '80');
    assert.equal(await b.evaluate('document.getElementById("hudLines").textContent'), '5');
    assert.equal(await b.evaluate('document.getElementById("hudCombo").textContent'), '4 行');
    assert.equal(await b.evaluate('document.getElementById("hudEvents").textContent'), '2');
    await b.evaluate('window.__STACK__.ui.exitToMenu(true)');
    await delay(60);
  });

  await t.test('6. 顶部危险区：方块触顶 / 出生被挡即失败，结算写入历史，Enter 重开', async () => {
    await b.navigate();
    await b.clearStorageAndReload();

    // A. 锁定在顶部危险区（第 0–1 行）→ 失败
    await b.evaluate(`(() => {
      const R = window.__STACK__; R.startGame('medium'); R.setGravity(false);
      R.setScore(120);
      R.setStats({ lines: 4, clearEvents: 2, singles: 2, maxCombo: 1 });
      R.setElapsed(65000);
      R.setBoard([], { current: { type: 'T', rot: 0, x: 3, y: 1, color: '#FFB3C1' } });
      R.lockNow();
    })()`);
    let s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.equal(s.overReason, 'top');
    assert.equal(s.overlay.result, true);
    assert.equal(s.overlay.pause, false);
    assert.equal(await b.evaluate('document.getElementById("resultOverlay").hidden'), false);
    assert.equal(await b.evaluate('document.getElementById("resultScore").textContent'), '120');
    assert.equal(await b.evaluate('document.getElementById("resultDiff").textContent'), '中等');
    assert.equal(await b.evaluate('document.getElementById("resultLines").textContent'), '4');
    assert.equal(await b.evaluate('document.getElementById("resultEvents").textContent'), '2');
    assert.equal(await b.evaluate('document.getElementById("resultCombo").textContent'), '1 行');
    assert.equal(await b.evaluate('document.getElementById("resultTime").textContent'), '01:05');
    assert.equal(await b.evaluate('document.getElementById("resultBestTag").hidden'), false, '首次有分即刷新该难度最佳');
    assert.ok((await b.evaluate('document.getElementById("resultReason").textContent')).includes('顶部危险区'));
    assert.deepEqual(s.history.totals.games, 1);
    assert.equal(s.history.records.length, 1);
    assert.equal(s.history.records[0].score, 120);
    assert.equal(s.history.records[0].difficulty, 'medium');
    assert.equal(s.history.records[0].lines, 4);
    assert.equal(s.history.records[0].singles, 2);
    assert.equal(s.history.records[0].newBest, true);
    assert.ok(Math.abs(s.history.records[0].durationMs - 65000) < 3000);
    assert.equal(s.history.totals.byDifficulty.medium.bestScore, 120);
    assert.equal(s.lastSummary.newBest, true);
    const savedRecord = await b.evaluate(`JSON.parse(localStorage.getItem('pastel-stack-history-v1')).records.length`);
    assert.equal(savedRecord, 1, '历史应持久化到 localStorage');

    // 重复触发不会重复写入
    assert.equal(await b.evaluate('window.__STACK__.forceGameOver()'), false);
    assert.equal((await b.state()).history.totals.games, 1);

    // Enter 再战一局（沿用本局难度）
    await b.press('Enter', 140);
    s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.difficulty, 'medium');
    assert.equal(s.score, 0);
    assert.equal(s.overlay.result, false);
    await b.evaluate('window.__STACK__.exitGame()');
    await delay(60);

    // B. 新方块出生时被顶部堆叠挡住（第 2–3 行被占）→ 失败
    await b.evaluate(`(() => {
      const R = window.__STACK__; R.startGame('easy'); R.setGravity(false);
      const rows = Array.from({ length: 20 }, () => '..........');
      rows[2] = '....XX....';
      rows[3] = '....XX....';
      R.setBoard(rows, {
        current: { type: 'I', rot: 0, x: 3, y: 19, color: '#B8E6B0' },
        next: { type: 'O', rot: 0, x: 4, y: 2, color: '#A9C8F5' },
      });
      R.lockNow();
    })()`);
    s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.equal(s.overReason, 'spawn');
    assert.ok((await b.evaluate('document.getElementById("resultReason").textContent')).includes('出生'));
    assert.equal(s.history.totals.games, 2, '第二局结束应再记录一条');
    assert.equal(s.history.records[0].difficulty, 'easy');
    assert.equal(s.history.records[0].score, 0);
    assert.equal(s.history.records[0].newBest, false, '0 分不算新纪录');
    assert.equal(await b.evaluate('document.getElementById("resultBestTag").hidden'), true);

    // 结束时按 Esc 回到主菜单，不会再次写入历史
    await b.press('Escape', 100);
    s = await b.state();
    assert.equal(s.state, 'menu');
    assert.equal(s.overlay.result, false);
    assert.equal(s.history.totals.games, 2);
    await b.clearStorageAndReload();
  });

  await t.test('7. Esc 随时终止退出、P 暂停 / 继续、弹层中的 Esc 层级', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.click('.diff-card[data-difficulty="medium"]');
    await b.click('#startBtn');
    await b.evaluate(`(() => { const R = window.__STACK__; R.setGravity(false); R.setScore(50); R.setStats({ lines: 2, clearEvents: 1, doubles: 1, maxCombo: 2 }); })()`);
    let s = await b.state();
    assert.equal(s.state, 'playing');

    // 进行中按 Esc：立即退出到主菜单，本局不计入历史
    const seqBefore = await b.evaluate('window.__STACK__.audio.sfxSeq');
    await b.press('Escape', 120);
    s = await b.state();
    assert.equal(s.state, 'menu');
    assert.equal(s.overlay.result, false);
    assert.equal(s.overlay.pause, false);
    assert.equal(s.overlay.history, false);
    assert.equal(await b.evaluate('document.getElementById("screenMenu").hidden'), false);
    assert.equal(await b.evaluate('document.getElementById("screenGame").hidden'), true);
    assert.equal(s.history.totals.games, 0, 'Esc 终止的未完成对局不计入历史');
    assert.equal(s.history.records.length, 0);
    assert.equal(s.audio.scene, 'menu');
    assert.equal(await b.evaluate(`window.__STACK__.audio.sfxLog.filter((e) => e.name === 'exit' && e.seq > ${seqBefore}).length`), 1);
    assert.ok((await b.evaluate('document.getElementById("toast").textContent')).includes('未计入历史'));
    assert.equal(await b.evaluate('document.getElementById("toast").classList.contains("is-show")'), true);

    // P 暂停：时间冻结、音乐压低、暂停弹层出现
    await b.click('#startBtn');
    assert.equal((await b.state()).state, 'playing');
    await b.press('KeyP', 100);
    s = await b.state();
    assert.equal(s.state, 'paused');
    assert.equal(s.overlay.pause, true);
    assert.equal(await b.evaluate('document.getElementById("pauseOverlay").hidden'), false);
    assert.equal(await b.evaluate('document.getElementById("app").dataset.overlay'), 'pause');
    assert.equal(s.audio.scene, 'paused');
    assert.ok(s.audio.musicLevel < 0.3, '暂停时背景音乐应压低');
    const pausedElapsed = s.elapsedMs;
    await delay(280);
    const still = await b.state();
    assert.equal(still.elapsedMs, pausedElapsed, '暂停期间游戏时间与方块下落应完全冻结');
    assert.deepEqual(still.current, s.current);

    // 暂停时打开历史记录：暂停弹层让位，Esc 只关闭历史，游戏仍保持暂停
    await b.click('#historyBtn');
    s = await b.state();
    assert.equal(s.state, 'paused');
    assert.equal(s.overlay.history, true);
    assert.equal(s.overlay.pause, false);
    assert.equal(await b.evaluate('document.getElementById("historyModal").hidden'), false);
    assert.equal(await b.evaluate('document.getElementById("pauseOverlay").hidden'), true);
    assert.equal(await b.evaluate('document.getElementById("topbar").inert'), true);
    await b.press('Escape', 100);
    s = await b.state();
    assert.equal(s.state, 'paused', 'Esc 关闭历史弹层后仍保持暂停');
    assert.equal(s.overlay.history, false);
    assert.equal(s.overlay.pause, true);
    assert.equal(await b.evaluate('document.getElementById("topbar").inert'), false);

    // P 继续，时间恢复推进
    await b.press('KeyP', 100);
    s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.overlay.pause, false);
    assert.equal(s.audio.scene, 'playing');
    await delay(180);
    const resumed = await b.state();
    assert.ok(resumed.elapsedMs > pausedElapsed, '继续后计时恢复');

    // 顶栏暂停按钮与 Enter 继续
    await b.click('#pauseBtn');
    assert.equal((await b.state()).state, 'paused');
    await b.press('Enter', 100);
    s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.overlay.pause, false);

    // 暂停中按 Esc：同样立即终止并退出
    await b.press('KeyP', 100);
    assert.equal((await b.state()).state, 'paused');
    await b.press('Escape', 100);
    s = await b.state();
    assert.equal(s.state, 'menu');
    assert.equal(s.overlay.pause, false);
    assert.equal(s.history.totals.games, 0, '暂停中退出也不计入历史');

    // 暂停弹层里的「重新开始」按钮直接开新局
    await b.click('#startBtn');
    await b.click('#pauseBtn');
    await b.click('#restartBtn');
    s = await b.state();
    assert.equal(s.state, 'playing');
    assert.equal(s.score, 0);
    assert.equal(s.overlay.pause, false);
    await b.press('Escape', 100);
    assert.equal((await b.state()).state, 'menu');
  });

  await t.test('8. 音频：背景音乐贯穿全流程、真实输出电平、四档消音与 M 静音', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    let s = await b.state();
    assert.equal(s.audio.started, false, '首次交互前不应启动音频');
    assert.equal(s.audio.scene, 'menu');

    // 对一段时间的输出电平取平均，避免单个节拍强弱造成误判
    const sampleLevel = async (times = 8, gap = 45) => {
      let sum = 0;
      for (let i = 0; i < times; i++) {
        sum += (await b.state()).audio.level;
        await delay(gap);
      }
      return sum / times;
    };

    // 第一次点击开始游戏：解锁音频并启动菜单 / 游戏配乐
    await b.click('#startBtn');
    await b.waitFor('window.__STACK__.audio.state === "running"', 5000);
    await delay(450);
    s = await b.state();
    assert.equal(s.audio.started, true);
    assert.equal(s.audio.state, 'running');
    assert.equal(s.audio.scene, 'playing');
    assert.equal(s.audio.mood, 'day');
    const stepsPlaying1 = s.audio.musicSteps;
    assert.ok(stepsPlaying1 > 0, '游戏进行时配乐调度器应持续推进');
    const levelPlaying = await sampleLevel(8, 45);
    assert.ok(levelPlaying > 0.0005, '背景音乐应产生真实音频输出电平，实测 ' + levelPlaying);
    await delay(200);
    s = await b.state();
    assert.ok(s.audio.musicSteps > stepsPlaying1, '配乐调度器应按节拍持续前进');

    // 暂停：调度器不停止，只压低音乐电平
    await b.evaluate('window.__STACK__.setGravity(false)');
    await b.press('KeyP', 120);
    await delay(280);
    const pausedState = await b.state();
    assert.equal(pausedState.audio.scene, 'paused');
    assert.ok(Math.abs(pausedState.audio.musicLevel - 0.22) < 1e-6);
    const pausedBusGain = await b.evaluate('window.__STACK__.audio.musicBus.gain.value');
    assert.ok(pausedBusGain < 0.25, '暂停时音乐总线增益应压低到约 0.19，实测 ' + pausedBusGain);
    const stepsPaused1 = pausedState.audio.musicSteps;
    const levelPaused = await sampleLevel(8, 45);
    const pausedState2 = await b.state();
    assert.ok(pausedState2.audio.musicSteps > stepsPaused1, '暂停时配乐调度器仍在继续');
    assert.ok(levelPaused > 0, '暂停时背景音乐仍以低音量持续输出，实测 ' + levelPaused);
    assert.ok(levelPaused < levelPlaying * 0.6, '暂停时平均输出电平应明显降低（' + levelPaused + ' vs ' + levelPlaying + '）');

    // 结束：配乐继续、音量介于暂停与游戏之间；回菜单后继续
    await b.evaluate('window.__STACK__.forceGameOver()');
    await delay(300);
    s = await b.state();
    assert.equal(s.audio.scene, 'gameover');
    assert.ok(Math.abs(s.audio.musicLevel - 0.72) < 1e-6);
    const stepsOver1 = s.audio.musicSteps;
    await delay(400);
    s = await b.state();
    assert.ok(s.audio.musicSteps > stepsOver1, '结算界面背景音乐继续播放');
    await b.press('Escape', 100);
    const menu1 = await b.state();
    assert.equal(menu1.audio.scene, 'menu');
    assert.ok(Math.abs(menu1.audio.musicLevel - 0.9) < 1e-6);
    await delay(400);
    const menu2 = await b.state();
    assert.ok(menu2.audio.musicSteps > menu1.audio.musicSteps, '返回主菜单后背景音乐仍持续播放');

    // 昼夜切换 → 配乐情绪同步（白昼 / 黑夜不同编曲）
    await b.press('KeyN', 100);
    await b.waitFor('window.__STACK__.audio.mood === "night"', 2000);
    const stepsNight = (await b.state()).audio.musicSteps;
    await delay(360);
    const nightState = await b.state();
    assert.equal(nightState.audio.mood, 'night');
    assert.ok(nightState.audio.musicSteps > stepsNight, '切换为黑夜编曲后音乐继续');
    await b.press('KeyN', 100);

    // 消行提示音已产生的记录：至少 4 档音色在真实游戏中可由 playLineClear 触发
    const toneInfo = await b.evaluate(`(() => {
      const a = window.__STACK__.audio;
      const before = a.sfxSeq;
      for (let n = 1; n <= 4; n++) a.playLineClear(n);
      const entries = a.sfxLog.filter((e) => e.seq > before && e.name === 'lineClear');
      return entries.map((e) => ({ lines: e.lines, points: e.points, notes: e.notes, label: e.label, at: e.at }));
    })()`);
    assert.equal(toneInfo.length, 4);
    assert.deepEqual(toneInfo.map((e) => e.lines), [1, 2, 3, 4]);
    assert.deepEqual(toneInfo.map((e) => e.points), [10, 30, 50, 70]);
    assert.equal(new Set(toneInfo.map((e) => e.label)).size, 4);
    assert.equal(new Set(toneInfo.map((e) => JSON.stringify(e.notes))).size, 4);
    assert.ok(toneInfo[3].notes.length > toneInfo[2].notes.length && toneInfo[2].notes.length > toneInfo[1].notes.length);

    // M 键静音 / 恢复：按钮状态、偏好持久化、主增益变化
    await b.press('KeyM', 220);
    s = await b.state();
    assert.equal(s.audio.muted, true);
    assert.equal(await b.evaluate('document.getElementById("soundBtn").classList.contains("is-muted")'), true);
    assert.equal(await b.evaluate('document.getElementById("soundBtn").getAttribute("aria-pressed")'), 'false');
    assert.equal(await b.evaluate('document.getElementById("soundLabel").textContent'), '音效 关');
    assert.ok((await b.evaluate('window.__STACK__.audio.master.gain.value')) < 0.05, '静音后主增益应接近 0');
    assert.equal(await b.evaluate('JSON.parse(localStorage.getItem("pastel-stack-prefs-v1")).muted'), true);
    assert.ok((await b.state()).audio.musicSteps > menu2.audio.musicSteps, '静音时调度器仍继续运行');

    await b.press('KeyM', 220);
    s = await b.state();
    assert.equal(s.audio.muted, false);
    assert.equal(await b.evaluate('document.getElementById("soundLabel").textContent'), '音效 开');
    assert.ok((await b.evaluate('window.__STACK__.audio.master.gain.value')) > 0.9, '取消静音后主增益恢复');
    assert.equal(await b.evaluate('JSON.parse(localStorage.getItem("pastel-stack-prefs-v1")).muted'), false);

    // 点击声音按钮同样可切换
    await b.click('#soundBtn');
    await delay(120);
    assert.equal((await b.state()).audio.muted, true);
    await b.click('#soundBtn');
    await delay(160);
    assert.equal((await b.state()).audio.muted, false);

    // 刷新后静音偏好保留
    await b.press('KeyM', 150);
    await b.reload();
    s = await b.state();
    assert.equal(s.audio.muted, true);
    assert.equal(await b.evaluate('document.getElementById("soundLabel").textContent'), '音效 关');
    await b.clearStorageAndReload();
  });

  await t.test('9. 历史统计：累计、按时间倒序、新纪录、菜单概览、弹层展示、刷新持久化与脏数据容错', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    let s = await b.state();
    assert.equal(s.history.totals.games, 0);
    assert.equal(await b.evaluate('document.getElementById("menuBest").textContent'), '—');
    assert.equal(await b.evaluate('document.getElementById("menuGames").textContent'), '0');
    assert.equal(await b.evaluate('document.getElementById("menuLines").textContent'), '0');

    // 空历史弹层
    await b.click('#menuHistoryBtn');
    s = await b.state();
    assert.equal(s.overlay.history, true);
    assert.equal(await b.evaluate('document.getElementById("historyModal").hidden'), false);
    assert.equal(await b.evaluate('document.getElementById("historyEmpty").hidden'), false);
    assert.equal(await b.evaluate('document.getElementById("historyList").hidden'), true);
    assert.equal(await b.evaluate('document.activeElement.id'), 'historyCloseBtn');
    assert.equal(await b.evaluate('document.getElementById("mainStage").inert'), true);
    assert.equal(await b.evaluate('document.getElementById("topbar").inert'), true);
    await b.press('Escape', 100);
    s = await b.state();
    assert.equal(s.overlay.history, false);
    assert.equal(await b.evaluate('document.getElementById("mainStage").inert'), false);

    // 四局受控成绩
    const runs = [
      { diff: 'easy', score: 100, stats: { lines: 4, clearEvents: 3, singles: 2, doubles: 1, maxCombo: 2 }, elapsed: 30000 },
      { diff: 'medium', score: 260, stats: { lines: 12, clearEvents: 5, singles: 1, doubles: 2, triples: 1, tetrises: 1, maxCombo: 4 }, elapsed: 61000 },
      { diff: 'easy', score: 100, stats: { lines: 3, clearEvents: 3, singles: 3, maxCombo: 1 }, elapsed: 18000 },
      { diff: 'medium', score: 150, stats: { lines: 5, clearEvents: 4, singles: 3, doubles: 1, maxCombo: 2 }, elapsed: 20000 },
    ];
    for (const run of runs) {
      await delay(25);
      await b.evaluate(`(() => {
        const R = window.__STACK__;
        R.startGame(${JSON.stringify(run.diff)}); R.setGravity(false);
        R.setScore(${run.score}); R.setStats(${JSON.stringify(run.stats)}); R.setElapsed(${run.elapsed});
        R.setBoard([], { current: { type: 'T', rot: 0, x: 3, y: 1, color: '#FFB3C1' } });
        R.lockNow();
      })()`);
      await delay(35);
    }
    s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.equal(s.lastSummary.newBest, false, '同难度 150 分未超过 260 分最佳');
    assert.equal(s.history.totals.games, 4);
    assert.equal(s.history.records.length, 4);
    assert.deepEqual(s.history.records.map((r) => r.score), [150, 100, 260, 100], '记录按时间倒序（最新在前）');
    assert.deepEqual(s.history.records.map((r) => r.difficulty), ['medium', 'easy', 'medium', 'easy']);
    assert.deepEqual(s.history.records.map((r) => r.newBest), [false, false, true, true]);
    assert.equal(s.history.totals.score, 610);
    assert.equal(s.history.totals.lines, 4 + 12 + 3 + 5);
    assert.equal(s.history.totals.clearEvents, 3 + 5 + 3 + 4);
    assert.equal(s.history.totals.singles, 2 + 1 + 3 + 3);
    assert.equal(s.history.totals.doubles, 1 + 2 + 0 + 1);
    assert.equal(s.history.totals.triples, 1);
    assert.equal(s.history.totals.tetrises, 1);
    assert.equal(s.history.totals.bestCombo, 4);
    assert.equal(s.history.totals.bestScore, 260);
    assert.equal(s.history.totals.byDifficulty.easy.games, 2);
    assert.equal(s.history.totals.byDifficulty.easy.bestScore, 100);
    assert.equal(s.history.totals.byDifficulty.easy.lines, 7);
    assert.equal(s.history.totals.byDifficulty.medium.games, 2);
    assert.equal(s.history.totals.byDifficulty.medium.bestScore, 260);
    assert.equal(s.history.totals.byDifficulty.medium.lines, 17);
    assert.equal(s.history.totals.byDifficulty.hard.games, 0);
    assert.ok(s.history.totals.playMs >= 30000 + 61000 + 18000 + 20000);
    const stored = await b.evaluate(`JSON.parse(document.getElementById('menuGames').textContent)`);
    assert.equal(stored, 4);
    assert.equal(await b.evaluate('document.getElementById("menuBest").textContent'), '260');
    assert.equal(await b.evaluate('document.getElementById("menuLines").textContent'), '24');
    assert.equal(await b.evaluate('document.querySelector("[data-best=\\"easy\\"]").textContent'), '100');
    assert.equal(await b.evaluate('document.querySelector("[data-best=\\"medium\\"]").textContent'), '260');
    assert.equal(await b.evaluate('document.querySelector("[data-best=\\"hard\\"]").textContent'), '—');

    // 从结算界面打开历史
    await b.click('#resultHistoryBtn');
    s = await b.state();
    assert.equal(s.overlay.history, true);
    assert.equal(s.overlay.result, false);
    const dom = await b.evaluate(`(() => {
      const stats = {}; document.querySelectorAll('[data-stat]').forEach((el) => { stats[el.dataset.stat] = el.textContent; });
      const clears = {}; document.querySelectorAll('[data-clear]').forEach((el) => { clears[el.dataset.clear] = el.textContent; });
      const rows = Array.from(document.querySelectorAll('.history-row')).map((row) => ({
        text: row.textContent.replace(/\\s+/g, ' ').trim(),
        best: row.classList.contains('is-best'),
        score: row.querySelector('.history-score').textContent,
        diff: row.querySelector('.diff-pill').textContent,
      }));
      return { stats, clears, rows, emptyHidden: document.getElementById('historyEmpty').hidden, listHidden: document.getElementById('historyList').hidden, count: document.getElementById('historyCount').textContent };
    })()`);
    assert.deepEqual(dom.stats, {
      games: '4', bestScore: '260', score: '610', lines: '24', clearEvents: '15', bestCombo: '4', playMs: '02:09', avgScore: '153',
    });
    assert.deepEqual(dom.clears, { singles: '9', doubles: '4', triples: '1', tetrises: '1' });
    assert.equal(dom.rows.length, 4);
    assert.equal(dom.emptyHidden, true);
    assert.equal(dom.listHidden, false);
    assert.deepEqual(dom.rows.map((r) => r.score), ['150', '100', '260', '100']);
    assert.deepEqual(dom.rows.map((r) => r.diff), ['中等', '简单', '中等', '简单']);
    assert.deepEqual(dom.rows.map((r) => r.best), [false, false, true, true]);
    assert.ok(dom.rows[2].text.includes('单行 1 / 双行 2 / 三行 1 / 四行 1'));
    assert.ok(dom.rows[2].text.includes('最高连消 4 行'));
    assert.ok(dom.rows[2].text.includes('01:01'), '61000ms 用时显示为 01:01');
    assert.ok(dom.count.includes('4'));

    // 关闭历史 → 返回结算；回首页
    await b.press('Escape', 100);
    s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.equal(s.overlay.history, false);
    assert.equal(s.overlay.result, true);
    await b.press('Escape', 100);
    s = await b.state();
    assert.equal(s.state, 'menu');

    // 刷新后全部保留
    await b.reload();
    s = await b.state();
    assert.equal(s.history.totals.games, 4);
    assert.equal(s.history.totals.bestScore, 260);
    assert.equal(await b.evaluate('document.getElementById("menuBest").textContent'), '260');
    assert.equal(await b.evaluate('document.querySelector("[data-best=\\"medium\\"]").textContent'), '260');
    await b.press('KeyL', 100);
    assert.equal(await b.evaluate('document.querySelectorAll(".history-row").length'), 4);
    await b.press('KeyL', 100);
    assert.equal((await b.state()).overlay.history, false, 'L 键可再次关闭历史');

    // 纯函数：最多保留 30 条、累计统计仍完整；脏数据容错
    const robustness = await b.evaluate(`(() => {
      const L = window.__STACK__.logic;
      let h = L.createEmptyHistory();
      for (let i = 0; i < 35; i++) {
        h = L.recordRun(h, { score: 10 + i, difficulty: i % 3 === 0 ? 'easy' : (i % 3 === 1 ? 'medium' : 'hard'), singles: 1, lines: 1, clearEvents: 1, maxCombo: 1, durationMs: 1000, date: 1700000000000 + i * 1000 }).history;
      }
      const valid = { games: h.totals.games, records: h.records.length, newest: h.records[0].score, oldest: h.records[h.records.length - 1].score, totalScore: h.totals.score };
      let malformed = {};
      try { malformed.badJson = JSON.parse('{oops'); } catch (e) { malformed.badJson = null; }
      malformed.nullNorm = L.normalizeHistory(null);
      malformed.arrNorm = L.normalizeHistory([1, 2, 3]);
      const dirty = L.normalizeHistory({
        totals: { games: -5, score: 'abc', lines: 12.7, bestScore: -1, byDifficulty: { easy: { games: 'x', bestScore: 999, lines: 2 } } },
        records: [
          { difficulty: 'medium', score: 40, date: 1700000000000, lines: 2 },
          { difficulty: 'nope', score: 50, date: 1700000000001 },
          null,
          { difficulty: 'easy', score: -9, date: 1700000000002 },
          { difficulty: 'hard', score: 10, date: 0 },
        ],
      });
      const derived = L.normalizeHistory({ records: [{ difficulty: 'easy', score: 70, date: 1700000000005, singles: 2, lines: 2 }] });
      return { valid, nullGames: malformed.nullNorm.totals.games, arrGames: malformed.arrNorm.totals.games, dirty, derived: derived.totals };
    })()`);
    assert.deepEqual(robustness.valid, { games: 35, records: 30, newest: 44, oldest: 15, totalScore: (10 + 44) * 35 / 2 });
    assert.equal(robustness.nullGames, 0);
    assert.equal(robustness.arrGames, 0);
    assert.equal(robustness.dirty.totals.byDifficulty.easy.games, 0, '异常局数会被归零');
    assert.equal(robustness.dirty.totals.byDifficulty.easy.bestScore, 0, '没有对局的难度不残留异常最佳值');
    assert.equal(robustness.dirty.totals.byDifficulty.medium.bestScore, 40, '有效记录会校正对应难度的最佳成绩');
    assert.equal(robustness.dirty.totals.bestScore, 40);
    assert.equal(robustness.dirty.records.length, 2, '合法记录保留，非法难度 / 空记录 / 无日期记录被剔除');
    assert.equal(robustness.dirty.records[0].score, 0, '负分记录会被归零并保留');
    assert.equal(robustness.dirty.records[0].difficulty, 'easy');
    assert.equal(robustness.dirty.records[1].score, 40);
    assert.equal(robustness.dirty.totals.games, 0);
    assert.equal(robustness.derived.games, 1);
    assert.equal(robustness.derived.bestScore, 70);
    assert.equal(robustness.derived.score, 70);
    assert.equal(robustness.derived.byDifficulty.easy.bestScore, 70);
  });

  await t.test('10. 分享本局与历史：海报 1080×1440、PNG 保存、复制文案、系统分享与 Esc 层级', async () => {
    await b.navigate();
    await b.clearStorageAndReload();

    // 第一局：简单 130 分
    await delay(20);
    await b.evaluate(`(() => {
      const R = window.__STACK__; R.startGame('easy'); R.setGravity(false);
      R.setScore(130); R.setStats({ lines: 4, clearEvents: 2, singles: 1, doubles: 1, maxCombo: 2 }); R.setElapsed(45000);
      R.setBoard([], { current: { type: 'T', rot: 0, x: 3, y: 1, color: '#FFB3C1' } }); R.lockNow();
    })()`);
    await delay(40);
    // 第二局：中等 260 分（带四连消）
    await b.evaluate(`(() => {
      const R = window.__STACK__; R.startGame('medium'); R.setGravity(false);
      R.setScore(260); R.setStats({ lines: 12, clearEvents: 5, singles: 1, doubles: 2, triples: 1, tetrises: 1, maxCombo: 4 }); R.setElapsed(61000);
      R.setBoard([], { current: { type: 'T', rot: 0, x: 3, y: 1, color: '#FFB3C1' } }); R.lockNow();
    })()`);
    await delay(80);
    let s = await b.state();
    assert.equal(s.state, 'gameover');
    assert.equal(s.lastSummary.newBest, true);
    assert.equal(await b.evaluate('document.getElementById("resultBestTag").hidden'), false);

    // 打开本局分享
    await b.click('#shareRunBtn');
    s = await b.state();
    assert.equal(s.overlay.share, true);
    assert.equal(s.overlay.history, false);
    assert.equal(s.overlay.result, false);
    assert.equal(s.shareMode, 'run');
    assert.equal(await b.evaluate('document.getElementById("shareModal").hidden'), false);
    assert.equal(await b.evaluate('document.getElementById("resultOverlay").hidden'), true);
    assert.equal(await b.evaluate('document.getElementById("topbar").inert'), true);
    assert.equal(await b.evaluate('document.getElementById("mainStage").inert'), true);
    assert.equal(await b.evaluate('document.activeElement.id'), 'shareCloseBtn');
    assert.equal(await b.evaluate('document.getElementById("shareTitle").textContent'), '分享战绩');
    assert.equal(await b.evaluate('document.getElementById("shareModeTag").textContent'), '本局战绩');
    const shareInfo = await b.evaluate(`(async () => {
      const R = window.__STACK__;
      const cv = document.getElementById('sharePreview');
      const ctx = cv.getContext('2d');
      const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const colors = new Set();
      for (let i = 0; i < data.length; i += 4 * 211) colors.add(data[i] + ',' + data[i + 1] + ',' + data[i + 2]);
      const blob = await R.ui.posterBlobPromise;
      const dims = await new Promise((resolve) => { const img = new Image(); const url = URL.createObjectURL(blob); img.onload = () => { resolve({ w: img.naturalWidth, h: img.naturalHeight }); URL.revokeObjectURL(url); }; img.onerror = () => resolve({ w: 0, h: 0 }); img.src = url; });
      const text = document.getElementById('shareText').value;
      const nativeVisible = !document.getElementById('nativeShareBtn').hidden;
      const nativeAvailable = typeof navigator.share === 'function';
      return { w: cv.width, h: cv.height, colors: colors.size, blobType: blob && blob.type, blobSize: blob ? blob.size : 0, dims, text, nativeVisible, nativeAvailable, payload: R.ui.sharePayload };
    })()`);
    assert.equal(shareInfo.w, 1080);
    assert.equal(shareInfo.h, 1440);
    assert.ok(shareInfo.colors > 8, '海报应绘制出丰富的内容');
    assert.equal(shareInfo.blobType, 'image/png');
    assert.ok(shareInfo.blobSize > 20000, 'PNG 海报 Blob 应有实际内容');
    assert.deepEqual(shareInfo.dims, { w: 1080, h: 1440 }, '导出的 PNG 图像尺寸应为 1080×1440');
    assert.equal(shareInfo.nativeVisible, shareInfo.nativeAvailable, '系统分享按钮仅在 navigator.share 可用时显示');
    assert.ok(shareInfo.text.includes('叠彩 · PASTEL STACK'));
    assert.ok(shareInfo.text.includes('「中等」难度拿下 260 分'));
    assert.ok(shareInfo.text.includes('消除 12 行'));
    assert.ok(shareInfo.text.includes('四行 1 次'));
    assert.ok(shareInfo.text.includes('最高连消 4 行'));
    assert.ok(shareInfo.text.includes('用时 01:01'));
    assert.ok(shareInfo.text.includes('刷新该难度最佳'));
    assert.ok(shareInfo.text.includes('https://github.com/flyfox-game/tetris.git'));
    assert.equal(shareInfo.payload.mode, 'run');
    assert.equal(shareInfo.payload.theme, 'day');

    // 主题切换：N 键在分享弹层内仍可切换，海报同步换色并重新生成 Blob
    const pxBefore = await b.evaluate(`document.getElementById('sharePreview').toDataURL('image/png').length`);
    const hashDay = await b.evaluate(`(() => { const d = document.getElementById('sharePreview').getContext('2d').getImageData(0, 0, 1080, 1440).data; let h = 0; for (let i = 0; i < d.length; i += 4001) h = (h * 31 + d[i]) >>> 0; return h; })()`);
    const seqBeforeTheme = await b.evaluate('window.__STACK__.audio.sfxSeq');
    await b.press('KeyN', 100);
    await b.waitFor('window.__STACK__.ui.themeMix > 0.97', 5000);
    await delay(300);
    const afterTheme = await b.evaluate(`(async () => {
      const R = window.__STACK__; const cv = document.getElementById('sharePreview'); const d = cv.getContext('2d').getImageData(0, 0, 1080, 1440).data; let h = 0; for (let i = 0; i < d.length; i += 4001) h = (h * 31 + d[i]) >>> 0;
      const blob = await R.ui.posterBlobPromise;
      return { hash: h, theme: R.ui.theme, payloadTheme: R.ui.sharePayload.theme, blobSize: blob ? blob.size : 0, text: document.getElementById('shareText').value, overlay: R.getState().overlay };
    })()`);
    assert.equal(afterTheme.theme, 'night');
    assert.equal(afterTheme.payloadTheme, 'night');
    assert.notEqual(afterTheme.hash, hashDay, '切换昼夜后海报配色应重新绘制');
    assert.ok(afterTheme.blobSize > 20000, '海报 Blob 应随主题重新生成');
    assert.equal(afterTheme.text, shareInfo.text, '主题切换不应改变分享文案');
    assert.equal(afterTheme.overlay.share, true);
    assert.ok(pxBefore > 0);
    assert.ok(await b.evaluate(`window.__STACK__.audio.sfxLog.some((e) => e.name === 'click' && e.seq > ${seqBeforeTheme})`), '主题切换按钮音仍可用');
    await b.press('KeyN', 100);
    await b.waitFor('window.__STACK__.ui.themeMix < 0.03', 5000);
    await delay(260);

    // 保存 PNG：捕获下载锚点，验证文件名、Blob 内容与提示
    const saveResult = await b.evaluate(`(async () => {
      const R = window.__STACK__;
      const origClick = HTMLAnchorElement.prototype.click;
      window.__downloads = [];
      HTMLAnchorElement.prototype.click = function () { window.__downloads.push({ download: this.download, href: this.href }); };
      document.getElementById('savePosterBtn').click();
      const end = Date.now() + 4000;
      while (Date.now() < end && window.__downloads.length === 0) await new Promise((r) => setTimeout(r, 30));
      HTMLAnchorElement.prototype.click = origClick;
      const d = window.__downloads[0] || null;
      let fetched = null;
      if (d) { try { const res = await fetch(d.href); const blob = await res.blob(); fetched = { type: blob.type, size: blob.size }; } catch (e) { fetched = { error: String(e) }; } }
      return { download: d && d.download, hrefPrefix: d && d.href.slice(0, 5), fetched, toast: document.getElementById('toast').textContent };
    })()`);
    assert.ok(/^pastel-stack-260-\d{8}\.png$/.test(saveResult.download), '海报文件名应为 pastel-stack-<得分>-<日期>.png，实际 ' + saveResult.download);
    assert.equal(saveResult.hrefPrefix, 'blob:');
    assert.equal(saveResult.fetched.type, 'image/png');
    assert.ok(saveResult.fetched.size > 20000);
    assert.ok(saveResult.toast.includes('海报已保存'));

    // 复制文案（主路径 Clipboard API）
    const copyResult = await b.evaluate(`(async () => {
      let copied = null;
      const desc = Object.getOwnPropertyDescriptor(Navigator.prototype, 'clipboard');
      try {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { copied = t; } } });
      } catch (e) { window.__clipErr = String(e); }
      document.getElementById('copyShareBtn').click();
      const end = Date.now() + 2000;
      while (Date.now() < end && copied === null) await new Promise((r) => setTimeout(r, 20));
      await new Promise((r) => setTimeout(r, 80));
      return { copied, expected: document.getElementById('shareText').value, toast: document.getElementById('toast').textContent, err: window.__clipErr || null };
    })()`);
    assert.equal(copyResult.copied, copyResult.expected, '复制按钮应把分享文案写入剪贴板');
    assert.ok(copyResult.toast.includes('已复制'));

    // 复制兜底：Clipboard 被拒 → execCommand('copy') → 成功；仍失败 → 选中文案并提示
    const fallback = await b.evaluate(`(async () => {
      const R = window.__STACK__;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } });
      const origExec = document.execCommand;
      let execArg = null;
      document.execCommand = (cmd) => { execArg = cmd; return true; };
      const ok1 = await R.ui.copyShareText();
      const toast1 = document.getElementById('toast').textContent;
      const strayAfter1 = Array.from(document.querySelectorAll('body > textarea')).length;
      document.execCommand = () => false;
      const ok2 = await R.ui.copyShareText();
      const toast2 = document.getElementById('toast').textContent;
      const sel = [document.getElementById('shareText').selectionStart, document.getElementById('shareText').selectionEnd];
      document.execCommand = origExec;
      return { ok1, execArg, toast1, strayAfter1, ok2, toast2, sel };
    })()`);
    assert.equal(fallback.ok1, true);
    assert.equal(fallback.execArg, 'copy');
    assert.ok(fallback.toast1.includes('已复制'));
    assert.equal(fallback.strayAfter1, 0, '兜底复制不应残留临时 textarea');
    assert.equal(fallback.ok2, false);
    assert.ok(fallback.toast2.includes('已选中文案'));
    assert.deepEqual(fallback.sel, [0, copyResult.expected.length], '全部失败时应选中文本框内容方便手动复制');

    // Esc 只关闭分享弹层，回到结算界面；再按 Esc 回主菜单
    await b.press('Escape', 100);
    s = await b.state();
    assert.equal(s.overlay.share, false);
    assert.equal(s.overlay.result, true);
    assert.equal(s.state, 'gameover');
    assert.equal(await b.evaluate('document.getElementById("topbar").inert'), false);
    await b.click('#shareRunBtn');
    await b.click('#shareModal .modal-backdrop');
    assert.equal((await b.state()).overlay.share, false, '点击遮罩应关闭分享弹层');
    await b.press('Escape', 100);
    s = await b.state();
    assert.equal(s.state, 'menu');

    // 历史分享：从历史弹层进入，关闭分享回到历史弹层
    await b.click('#menuHistoryBtn');
    s = await b.state();
    assert.equal(s.overlay.history, true);
    await b.click('#historyShareBtn');
    s = await b.state();
    assert.equal(s.overlay.share, true);
    assert.equal(s.overlay.history, true, '历史弹层在分享打开期间保持开启状态');
    assert.equal(await b.evaluate('document.getElementById("shareModal").hidden'), false);
    assert.equal(await b.evaluate('document.getElementById("historyModal").hidden'), true);
    assert.equal(await b.evaluate('document.getElementById("historyModal").inert'), true);
    assert.equal(s.shareMode, 'history');
    assert.equal(await b.evaluate('document.getElementById("shareTitle").textContent'), '分享历史记录');
    assert.equal(await b.evaluate('document.getElementById("shareModeTag").textContent'), '历史总览');
    const histShare = await b.evaluate(`(async () => {
      const R = window.__STACK__;
      const text = document.getElementById('shareText').value;
      const blob = await R.ui.posterBlobPromise;
      const bad = [];
      for (const mode of ['history', 'run']) {
        for (const theme of ['day', 'night']) {
          const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1440; const ctx = cv.getContext('2d');
          const payload = mode === 'history'
            ? { mode: 'history', theme, totals: R.logic.createEmptyHistory().totals, records: [], generatedAt: Date.now() }
            : { mode: 'run', theme, record: { score: 1234567, difficulty: 'hard', lines: 9, singles: 9, maxCombo: 1, clearEvents: 9, durationMs: 99999999, date: Date.now() }, newBest: false, bestScore: 7654321, games: 88, generatedAt: Date.now() };
          try { R.share.renderSharePoster(ctx, payload); const d = ctx.getImageData(540, 720, 1, 1).data; if (d[3] !== 255) bad.push(mode + theme + ':alpha'); } catch (e) { bad.push(mode + theme + ':' + e.message); }
        }
      }
      return { text, mode: R.ui.sharePayload.mode, blobType: blob && blob.type, blobSize: blob ? blob.size : 0, bad, payload: R.ui.sharePayload };
    })()`);
    assert.equal(histShare.mode, 'history');
    assert.ok(histShare.text.includes('我的历史战绩'));
    assert.ok(histShare.text.includes('共完成 2 局 · 累计得分 390 · 历史最佳 260 分 · 累计消除 16 行'));
    assert.ok(histShare.text.includes('单行 2 次 · 双行 3 次 · 三行 1 次 · 四行 1 次 · 最高连消 4 行'));
    assert.ok(histShare.text.includes('累计用时 01:46'));
    assert.ok(histShare.text.includes('最近一局：中等 难度 · 260 分 · 消除 12 行'));
    assert.ok(histShare.text.includes('https://github.com/flyfox-game/tetris.git'));
    assert.equal(histShare.blobType, 'image/png');
    assert.ok(histShare.blobSize > 15000);
    assert.deepEqual(histShare.bad, [], '空历史、大分数与昼夜主题的海报兜底场景都应正常绘制');
    assert.equal(histShare.payload.records.length, 2);
    assert.equal(histShare.payload.records[0].score, 260);

    await b.press('Escape', 100);
    s = await b.state();
    assert.equal(s.overlay.share, false);
    assert.equal(s.overlay.history, true, '关闭历史分享后应回到历史弹层');
    assert.equal(await b.evaluate('document.getElementById("historyModal").hidden'), false);
    assert.equal(await b.evaluate('document.activeElement.id'), 'historyCloseBtn');
    await b.press('Escape', 100);
    s = await b.state();
    assert.equal(s.overlay.history, false);
    assert.equal(s.state, 'menu');

    // 系统分享（模拟支持 navigator.share 的设备）：携带海报文件与文案
    const native = await b.evaluate(`(async () => {
      const R = window.__STACK__;
      const calls = [];
      const origShare = navigator.share;
      const origCanShare = navigator.canShare;
      try {
        Object.defineProperty(navigator, 'share', { configurable: true, value: async (data) => { calls.push({ title: data.title, text: data.text, files: data.files ? data.files.map((f) => ({ name: f.name, type: f.type, size: f.size })) : [] }); } });
        Object.defineProperty(navigator, 'canShare', { configurable: true, value: (data) => !!(data && data.files && data.files.length) });
      } catch (e) { return { stubError: String(e) }; }
      // 先生成一局有效结算，再打开本局分享
      R.startGame('easy'); R.setGravity(false); R.setScore(77);
      R.setBoard([], { current: { type: 'T', rot: 0, x: 3, y: 1, color: '#FFB3C1' } }); R.lockNow();
      R.ui.openShare('run');
      const visible = !document.getElementById('nativeShareBtn').hidden;
      const p = R.ui.posterBlobPromise; await p;
      document.getElementById('nativeShareBtn').click();
      const end = Date.now() + 3000;
      while (Date.now() < end && calls.length === 0 && R.ui.shareBusy) await new Promise((r) => setTimeout(r, 30));
      await new Promise((r) => setTimeout(r, 60));
      const busy = R.ui.shareBusy;
      R.ui.closeShare();
      return { visible, calls, busy, toast: document.getElementById('toast').textContent };
    })()`);
    assert.equal(native.visible, true, 'navigator.share 可用时应显示系统分享按钮');
    assert.equal(native.calls.length, 1, '应调用一次 navigator.share');
    assert.equal(native.calls[0].files.length, 1, '系统分享应附带海报 PNG 文件');
    assert.equal(native.calls[0].files[0].type, 'image/png');
    assert.ok(native.calls[0].files[0].size > 20000);
    assert.ok(native.calls[0].text.includes('叠彩'));
    assert.equal(native.busy, false, '分享结束后应解除防重入锁');
    assert.ok(native.toast.includes('系统分享'));
    await b.press('Escape', 100);
    assert.equal((await b.state()).state, 'menu');
    await b.clearStorageAndReload();
  });

  await t.test('11. 尺寸与响应式：操作区放大 30%、积木恢复原始大小且无间隙、桌面与手机布局', async () => {
    await b.navigate();
    await b.clearStorageAndReload();
    await b.setViewport(1440, 900, false);
    await b.clearStorageAndReload();

    // 桌面：主菜单与游戏界面不出现横向溢出
    let desk = await b.evaluate(`({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, panel: document.querySelector('.menu-panel').getBoundingClientRect().toJSON(), top: document.querySelector('.hero-title').getBoundingClientRect().toJSON() })`);
    assert.ok(desk.sw <= desk.iw + 1, '桌面主菜单不应横向溢出');
    assert.ok(desk.panel.right <= desk.iw && desk.panel.top >= 0 && desk.panel.bottom <= 900, '桌面难度面板应完整落在视口内');

    // 积木最终形态：恢复原始满格大小、相邻积木无间隙；操作区仍为旧版 ×1.3
    const tileLogic = await b.evaluate(`({ ratio: window.__STACK__.logic.TILE_RATIO, gap: window.__STACK__.logic.TILE_GAP, oldBoardW: 36 * 10, oldBoardH: 36 * 20, oldNextCanvasH: 112, oldCardW: 232 })`);
    assert.equal(tileLogic.ratio, 1, '积木应占满整个格距（恢复原始大小）');
    assert.equal(tileLogic.gap, 0, '积木之间不应留间隙');
    // 像素级验证：相邻同色积木的边界、四角与内部均被积木颜色连续覆盖，不露出棋盘底色
    const gapCheck = await b.evaluate(`(() => {
      const R = window.__STACK__; R.startGame('medium'); R.setGravity(false);
      const rows = Array.from({ length: 20 }, () => Array(10).fill(null));
      for (let r = 18; r <= 19; r++) for (let c = 0; c < 4; c++) rows[r][c] = '#FFB3C1';
      R.setBoard(rows); R.setCurrent(null); R.render();
      const cv = document.getElementById('boardCanvas');
      const ctx = cv.getContext('2d');
      const cw = cv.width / 10, ch = cv.height / 20;
      const bg = Array.from(ctx.getImageData(Math.floor(5.5 * cw), Math.floor(19.5 * ch), 1, 1).data);
      const pts = [
        [0.5, 19.5], [0.985, 19.5], [1.015, 19.5], [1.5, 19.5], [1.985, 19.5], [2.015, 19.5], [2.5, 19.5], [3.5, 19.5], [3.985, 19.5],
        [0.5, 18.985], [0.5, 19.015], [1.5, 18.97], [1.5, 19.03], [2.985, 18.5], [3.015, 19.5], [0.015, 19.5], [3.5, 18.5],
      ];
      const bgMatches = [];
      const samples = [];
      for (const [fx, fy] of pts) {
        const d = Array.from(ctx.getImageData(Math.floor(fx * cw), Math.floor(fy * ch), 1, 1).data);
        const nearBg = Math.abs(d[0] - bg[0]) < 10 && Math.abs(d[1] - bg[1]) < 10 && Math.abs(d[2] - bg[2]) < 10;
        if (nearBg) bgMatches.push([fx, fy]);
        samples.push({ fx, fy, rgb: d.slice(0, 3), rose: d[0] > 120 && d[0] - d[2] >= 3 && d[0] >= d[1] });
      }
      return { bg: bg.slice(0, 3), bgMatches, samples, cw, ch };
    })()`);
    assert.ok(gapCheck.bg[2] > gapCheck.bg[0], '棋盘底色应作为对照（淡紫色，蓝通道高于红通道）');
    assert.deepEqual(gapCheck.bgMatches, [], '相邻积木的边界与四角不得露出棋盘底色（无间隙）');
    for (const s of gapCheck.samples) assert.equal(s.rose, true, '采样点 ' + s.fx + ',' + s.fy + ' 应为连续覆盖的玫瑰粉积木：' + JSON.stringify(s.rgb));
    // 1920×1080 下可达完整 ×1.3：操作区棋盘 360×720 → 470×940，侧栏 232 → 302；预览为 4 × 4 格、单格 = 棋盘 47px
    await b.setViewport(1920, 1080, false);
    await b.evaluate(`(() => { const R = window.__STACK__; R.startGame('medium'); R.setGravity(false); R.setCurrent({ type: 'T', rot: 0, x: 4, y: 8, color: '#FFB3C1' }); R.render(); })()`);
    await delay(140);
    const big = await b.evaluate(`(() => {
      const cv = document.getElementById('boardCanvas'); const cr = cv.getBoundingClientRect();
      const fr = document.getElementById('boardFrame').getBoundingClientRect();
      const nc = document.querySelector('.next-card').getBoundingClientRect();
      const ncvEl = document.getElementById('nextCanvas');
      const ncv = ncvEl.getBoundingClientRect();
      const wrap = document.querySelector('.next-wrap').getBoundingClientRect();
      const kc = document.querySelector('.keys-card').getBoundingClientRect();
      const lay = document.querySelector('.game-layout').getBoundingClientRect();
      return { cw: cr.width, ch: cr.height, frTop: fr.top, frBottom: fr.bottom, frLeft: fr.left, frRight: fr.right, frW: fr.width, leftW: document.querySelector('.col-left').getBoundingClientRect().width, nw: nc.width, ncL: nc.left, ncR: nc.right, kcW: kc.width, kcL: kc.left, kcR: kc.right, wrapW: wrap.width, ncvW: ncv.width, ncvH: ncv.height, ncvPxW: ncvEl.width, ncvPxH: ncvEl.height, layoutW: lay.width, layoutH: lay.height, vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth };
    })()`);
    assert.ok(Math.abs(big.cw / tileLogic.oldBoardW - 1.3) < 0.02, '1920×1080 下棋盘宽度应为旧版 ×1.3，实测 ' + big.cw + ' vs ' + tileLogic.oldBoardW);
    assert.ok(Math.abs(big.ch / tileLogic.oldBoardH - 1.3) < 0.02, '1920×1080 下棋盘高度应为旧版 ×1.3，实测 ' + big.ch + ' vs ' + tileLogic.oldBoardH);
    assert.ok(Math.abs(big.leftW / tileLogic.oldCardW - 1.3) < 0.03, '左侧信息栏宽度应为旧版 ×1.3，实测 ' + big.leftW);
    assert.ok(Math.abs(big.frW - big.cw) <= 1, '1920×1080 下棋盘外框宽度应等于棋盘 Canvas 宽度：' + big.frW + ' vs ' + big.cw);
    assert.ok(Math.abs(big.wrapW - big.frW) <= 1, '1920×1080 下棋盘宽度应等于顶部预览区域宽度：' + big.wrapW + ' vs ' + big.frW);
    assert.ok(Math.abs(big.wrapW - big.cw) <= 1, '1920×1080 下预览区域宽度应等于棋盘 Canvas 宽度：' + big.wrapW + ' vs ' + big.cw);
    assert.ok(Math.abs(big.nw - big.wrapW) <= 1 && Math.abs(big.nw - big.frW) <= 1, '1920×1080 下「下一个」预览卡片宽度应等于预览区域与棋盘宽度：' + big.nw + ' vs ' + big.wrapW + ' / ' + big.frW);
    assert.ok(Math.abs(big.kcW - big.nw) <= 1 && Math.abs(big.kcL - big.ncL) <= 1 && Math.abs(big.kcR - big.ncR) <= 1, '1920×1080 下「操作」键位卡片宽度应与「下一个」卡片对齐：' + big.kcW + ' vs ' + big.nw);
    assert.ok(Math.abs(big.ncvH / 4 - big.cw / 10) <= 0.6, '1920×1080 下预览方块应与棋盘方块等大：预览 ' + (big.ncvH / 4) + ' vs 棋盘 ' + (big.cw / 10));
    assert.ok(Math.abs(big.ncvPxH - 188) <= 2 && big.ncvPxW > big.ncvPxH, '1920×1080 下预览画布高度应为 4 × 47 = 188px，宽度铺满棋盘等宽预览区，实测 ' + big.ncvPxW + '×' + big.ncvPxH);
    assert.ok(big.frTop >= 60 && big.frBottom <= big.vh - 8, '1920×1080 下放大的棋盘应完整处于视口内');
    assert.ok(big.frLeft >= 0 && big.frRight <= big.vw && big.sw <= big.vw + 1, '放大后的操作区不得横向溢出');
    await b.evaluate('window.__STACK__.exitGame()');
    await b.setViewport(1440, 900, false);
    await b.reload();
    await b.evaluate(`(() => { const R = window.__STACK__; R.startGame('medium'); R.setGravity(false); R.render(); })()`);
    await delay(120);
    const mid = await b.evaluate(`(() => { const fr = document.getElementById('boardFrame').getBoundingClientRect(); const cv = document.getElementById('boardCanvas').getBoundingClientRect(); const nc = document.querySelector('.next-card').getBoundingClientRect(); const ncv = document.getElementById('nextCanvas').getBoundingClientRect(); const wrap = document.querySelector('.next-wrap').getBoundingClientRect(); const kc = document.querySelector('.keys-card').getBoundingClientRect(); return { cw: cv.width, ch: cv.height, frBottom: fr.bottom, frRight: fr.right, frW: fr.width, leftW: document.querySelector('.col-left').getBoundingClientRect().width, nw: nc.width, ncL: nc.left, ncR: nc.right, kcW: kc.width, kcL: kc.left, kcR: kc.right, wrapW: wrap.width, ncvW: ncv.width, ncvH: ncv.height, vh: innerHeight, vw: innerWidth }; })()`);
    assert.ok(mid.cw > 352 && mid.ch > 704, '1440×900 下棋盘也应比旧版（352×704）更大，实测 ' + mid.cw + '×' + mid.ch);
    assert.ok(mid.frBottom <= mid.vh && mid.frRight <= mid.vw, '1440×900 下放大的棋盘仍应完整可见');
    assert.ok(mid.leftW > 300, '1440×900 下左侧栏卡片宽度应达到 302px');
    assert.ok(Math.abs(mid.frW - mid.cw) <= 1, '1440×900 下棋盘外框宽度应等于棋盘 Canvas 宽度：' + mid.frW + ' vs ' + mid.cw);
    assert.ok(Math.abs(mid.wrapW - mid.frW) <= 1, '1440×900 下棋盘宽度应等于顶部预览区域宽度：' + mid.wrapW + ' vs ' + mid.frW);
    assert.ok(Math.abs(mid.wrapW - mid.cw) <= 1, '1440×900 下预览区域宽度应等于棋盘 Canvas 宽度：' + mid.wrapW + ' vs ' + mid.cw);
    assert.ok(Math.abs(mid.nw - mid.wrapW) <= 1 && Math.abs(mid.nw - mid.frW) <= 1, '1440×900 下「下一个」预览卡片宽度应等于预览区域与棋盘宽度：' + mid.nw + ' vs ' + mid.wrapW + ' / ' + mid.frW);
    assert.ok(Math.abs(mid.kcW - mid.nw) <= 1 && Math.abs(mid.kcL - mid.ncL) <= 1 && Math.abs(mid.kcR - mid.ncR) <= 1, '1440×900 下「操作」键位卡片宽度应与「下一个」卡片对齐：' + mid.kcW + ' vs ' + mid.nw);
    assert.ok(Math.abs(mid.ncvH / 4 - mid.cw / 10) <= 0.6 && mid.ncvW > mid.ncvH, '1440×900 下预览方块应与棋盘方块等大且画布为宽矩形：' + (mid.ncvH / 4) + ' vs ' + (mid.cw / 10));
    await b.evaluate('window.__STACK__.exitGame()');
    await delay(80);

    // 手机竖屏 390×844
    await b.setViewport(390, 844, true);
    await b.reload();
    const mobile = await b.evaluate(`(() => {
      const R = window.__STACK__;
      const top = document.querySelector('.top-actions').getBoundingClientRect();
      const title = document.querySelector('.hero-title').getBoundingClientRect();
      const panel = document.querySelector('.menu-panel').getBoundingClientRect();
      const menu = document.getElementById('screenMenu');
      const brand = document.querySelector('.brand').getBoundingClientRect();
      return {
        sw: document.documentElement.scrollWidth, iw: window.innerWidth,
        brandW: brand.width, topL: top.left, topR: top.right, titleL: title.left, titleR: title.right, panelL: panel.left, panelR: panel.right,
        canScroll: menu.scrollHeight >= menu.clientHeight, scrollH: menu.scrollHeight, clientH: menu.clientHeight,
        themeSpanHidden: getComputedStyle(document.querySelector('#themeDay span')).display === 'none',
        soundSpanHidden: getComputedStyle(document.querySelector('#soundLabel')).display === 'none',
        touchHiddenMenu: getComputedStyle(document.querySelector('.touch-controls')).display === 'none' ? false : true,
      };
    })()`);
    assert.ok(mobile.sw <= mobile.iw + 1, '手机主菜单不应横向溢出，scrollWidth=' + mobile.sw);
    assert.ok(mobile.brandW > 40 && mobile.topR <= 390 && mobile.topL >= 0, '顶栏控件应完整显示在 390px 宽度内');
    assert.ok(mobile.titleL >= 0 && mobile.titleR <= 390, '标题不应超出屏幕');
    assert.ok(mobile.panelL >= 0 && mobile.panelR <= 390, '难度面板不应超出屏幕');
    assert.equal(mobile.themeSpanHidden, true, '窄屏下昼夜按钮收起文字只保留图标');
    assert.equal(mobile.soundSpanHidden, true, '窄屏下声音按钮收起文字');
    assert.ok(mobile.scrollH >= mobile.clientH);

    // 手机上开始游戏
    await b.click('#startBtn');
    await delay(200);
    await b.evaluate('window.__STACK__.setGravity(false)');
    let s = await b.state();
    assert.equal(s.state, 'playing');
    const mobileGame = await b.evaluate(`(() => {
      const bf = document.getElementById('boardFrame').getBoundingClientRect();
      const cv = document.getElementById('boardCanvas');
      const tc = document.querySelector('.touch-controls');
      const tcs = getComputedStyle(tc);
      const score = document.getElementById('hudScore').getBoundingClientRect();
      const next = document.querySelector('.next-card').getBoundingClientRect();
      const wrap = document.querySelector('.next-wrap').getBoundingClientRect();
      const cvRect = cv.getBoundingClientRect();
      const ncv = document.getElementById('nextCanvas');
      const ncvRect = ncv.getBoundingClientRect();
      const tcRect = tc.getBoundingClientRect();
      const touchBtns = [...tc.querySelectorAll('.touch-btn')].map((el) => el.getBoundingClientRect());
      const radiusViolations = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        const r = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius];
        if (r.some((v) => v !== '0px' && v !== '5px')) radiusViolations.push((el.id || el.tagName) + '.' + (typeof el.className === 'string' ? el.className.split(' ')[0] : '') + ':' + r.join('/'));
      }
      const sg = document.getElementById('screenGame');
      const mini = document.querySelector('.score-mobile-stats');
      const scoreCardEl = document.querySelector('.score-card');
      const scoreCard = scoreCardEl.getBoundingClientRect();
      const scBorder = parseFloat(getComputedStyle(scoreCardEl).borderLeftWidth);
      const scoreKids = [...scoreCardEl.querySelectorAll('.hud-card__top, .hud-card__top > *, .score-value, .score-mobile-stats, .score-mobile-stats > *')];
      const scoreOverflow = scoreKids.filter((k) => { const s = k.getBoundingClientRect(); return s.right > scoreCard.right - scBorder + 0.6 || s.left < scoreCard.left + scBorder - 0.6 || s.bottom > scoreCard.bottom - scBorder + 0.6; }).length;
      return {
        sw: document.documentElement.scrollWidth, iw: window.innerWidth,
        scoreCard: { l: scoreCard.left, r: scoreCard.right, w: scoreCard.width }, scoreOverflow,
        bf: { l: bf.left, r: bf.right, t: bf.top, b: bf.bottom, w: bf.width, h: bf.height },
        canvasW: cv.width, canvasH: cv.height, cssW: cv.clientWidth, cssH: cv.clientHeight,
        cvRect: { l: cvRect.left, r: cvRect.right, w: cvRect.width },
        wrap: { l: wrap.left, r: wrap.right, w: wrap.width },
        sgScroll: [sg.scrollHeight, sg.clientHeight],
        touchDisplay: tcs.display, touchCount: tc.querySelectorAll('.touch-btn').length,
        touchTop: tcRect.top, touchBottom: tcRect.bottom,
        touch: { l: tcRect.left, r: tcRect.right, w: tcRect.width },
        touchBtns: touchBtns.map((r) => ({ l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height })),
        radiusViolations,
        scoreVisible: score.width > 20, nextVisible: next.width > 40, miniDisplay: getComputedStyle(mini).display,
        next: { l: next.left, r: next.right, w: next.width, t: next.top, b: next.bottom },
        nextCellCssH: ncvRect.height / 4, nextCssW: ncvRect.width, nextCssH: ncvRect.height,
        nextPxW: ncv.width, nextPxH: ncv.height,
        statsHidden: getComputedStyle(document.querySelector('.stats-card')).display === 'none',
        keysHidden: getComputedStyle(document.querySelector('.keys-card')).display === 'none',
        boardBg: cv.getContext('2d').getImageData(Math.floor(cv.width / 2), Math.floor(cv.height / 2), 1, 1).data[3],
      };
    })()`);
    assert.ok(mobileGame.sw <= mobileGame.iw + 1, '手机游戏界面不应横向溢出，scrollWidth=' + mobileGame.sw);
    assert.ok(mobileGame.bf.l >= 0 && mobileGame.bf.r <= 390, '棋盘应完整落在 390px 宽度内');
    assert.ok(mobileGame.bf.w >= 180 && mobileGame.bf.h >= 300, '手机棋盘应有可玩尺寸');
    assert.ok(mobileGame.canvasW > 100 && mobileGame.canvasH > 200 && mobileGame.cssW > 0, '棋盘画布应正常渲染');
    assert.equal(mobileGame.touchDisplay, 'flex', '手机布局应显示触屏方向键');
    assert.equal(mobileGame.touchCount, 4);
    assert.equal(mobileGame.scoreVisible, true);
    assert.equal(mobileGame.nextVisible, true);
    assert.ok(mobileGame.next.l >= 0 && mobileGame.next.r <= 390, '手机顶部「下一个」卡片应完整显示在屏幕内');
    // 顶部「下一个」预览卡片宽度与棋盘一致：卡片外宽 = 预览区域外宽 = 棋盘外框外宽 = 棋盘 Canvas 宽度，且三者与棋盘左右对齐
    assert.ok(Math.abs(mobileGame.bf.w - mobileGame.wrap.w) <= 1, '手机棋盘宽度应等于顶部预览区域宽度：' + mobileGame.bf.w + ' vs ' + mobileGame.wrap.w);
    assert.ok(Math.abs(mobileGame.bf.w - mobileGame.cssW) <= 1, '手机棋盘外框宽度应等于棋盘 Canvas 宽度：' + mobileGame.bf.w + ' vs ' + mobileGame.cssW);
    assert.ok(Math.abs(mobileGame.next.w - mobileGame.wrap.w) <= 1 && Math.abs(mobileGame.next.w - mobileGame.bf.w) <= 1, '手机「下一个」预览卡片宽度应等于预览区域与棋盘宽度：' + mobileGame.next.w + ' vs ' + mobileGame.wrap.w + ' / ' + mobileGame.bf.w);
    assert.ok(Math.abs(mobileGame.next.l - mobileGame.bf.l) <= 1 && Math.abs(mobileGame.next.r - mobileGame.bf.r) <= 1, '手机「下一个」预览卡片应与棋盘左右对齐');
    assert.ok(Math.abs((mobileGame.next.l + mobileGame.next.r) / 2 - (mobileGame.bf.l + mobileGame.bf.r) / 2) <= 1, '手机「下一个」预览卡片应与棋盘水平居中对齐');
    assert.ok(Math.abs(mobileGame.wrap.l - mobileGame.next.l) <= 1 && Math.abs(mobileGame.wrap.r - mobileGame.next.r) <= 1, '手机预览区域外缘应与「下一个」卡片对齐');
    assert.ok(Math.abs(mobileGame.wrap.w - mobileGame.cssW) <= 1, '手机预览区域宽度应等于棋盘 Canvas 宽度：' + mobileGame.wrap.w + ' vs ' + mobileGame.cssW);
    assert.ok(Math.abs(mobileGame.wrap.l - mobileGame.cvRect.l) <= 1 && Math.abs(mobileGame.wrap.r - mobileGame.cvRect.r) <= 1, '手机虚线预览区域应与棋盘 Canvas 左右对齐');
    // 顶部得分条宽度与棋盘一致：得分条外宽 = 棋盘外框 = 「下一个」卡片，左右对齐，内部文字不溢出
    assert.ok(Math.abs(mobileGame.scoreCard.w - mobileGame.bf.w) <= 1 && Math.abs(mobileGame.scoreCard.w - mobileGame.next.w) <= 1, '手机顶部得分条宽度应等于棋盘宽度：' + mobileGame.scoreCard.w + ' vs ' + mobileGame.bf.w);
    assert.ok(Math.abs(mobileGame.scoreCard.l - mobileGame.bf.l) <= 1 && Math.abs(mobileGame.scoreCard.r - mobileGame.bf.r) <= 1, '手机顶部得分条应与棋盘左右对齐');
    assert.equal(mobileGame.scoreOverflow, 0, '手机顶部得分条内的文字与徽标不得溢出卡片');
    // 底部触屏操作按钮区域宽度与「下一个」卡片、棋盘一致：操作区横跨棋盘宽度，首尾按钮左右边缘与棋盘对齐，按钮均落在棋盘宽度内
    assert.ok(Math.abs(mobileGame.touch.w - mobileGame.bf.w) <= 1 && Math.abs(mobileGame.touch.w - mobileGame.next.w) <= 1, '手机操作按钮区域宽度应等于「下一个」卡片与棋盘宽度：' + mobileGame.touch.w + ' vs ' + mobileGame.bf.w);
    assert.ok(Math.abs(mobileGame.touch.l - mobileGame.bf.l) <= 1 && Math.abs(mobileGame.touch.r - mobileGame.bf.r) <= 1, '手机操作按钮区域应与棋盘左右对齐');
    assert.ok(Math.abs(mobileGame.touchBtns[0].l - mobileGame.bf.l) <= 1 && Math.abs(mobileGame.touchBtns[3].r - mobileGame.bf.r) <= 1, '首个与最后一个触屏按钮外缘应与棋盘对齐');
    assert.equal(mobileGame.radiusViolations.length, 0, '手机游戏界面所有元素圆角应为 0px 或 5px：' + JSON.stringify(mobileGame.radiusViolations));
    // 手机竖屏同样要求：预览方块与棋盘方块等大（画布高 4 格，单格 CSS / 内部像素均对齐，宽预览区中居中）
    assert.ok(mobileGame.nextCssW > mobileGame.nextCssH, '手机预览画布应为宽矩形，积木居中摆放');
    assert.ok(Math.abs(mobileGame.nextCellCssH - mobileGame.cssW / 10) <= 0.6, '手机预览方块应与棋盘方块等大：预览 ' + mobileGame.nextCellCssH + ' vs 棋盘 ' + (mobileGame.cssW / 10));
    assert.ok(Math.abs(mobileGame.nextPxH / 4 - mobileGame.canvasW / 10) <= 0.6, '手机预览内部像素格距应与棋盘一致');
    assert.ok(mobileGame.sgScroll[0] <= mobileGame.sgScroll[1] + 1, '390×844 竖屏下游戏区域不应出现纵向滚动：' + mobileGame.sgScroll);
    assert.ok(mobileGame.touchTop >= mobileGame.bf.b - 1 && mobileGame.touchBottom <= 844 + 1, '390×844 竖屏下棋盘与触屏键应完整显示在首屏内');
    assert.equal(mobileGame.miniDisplay, 'flex', '手机紧凑得分卡应显示行数与用时');
    assert.equal(mobileGame.statsHidden, true);
    assert.equal(mobileGame.keysHidden, true);
    assert.equal(mobileGame.boardBg, 255, '棋盘画布应已绘制');

    // 触屏按键：左移、旋转、右移、按住下落
    await b.evaluate(`window.__STACK__.setCurrent({ type: 'T', rot: 0, x: 3, y: 2, color: '#FFB3C1' })`);
    const touchFx = async (sel, type = 'pointerdown', extra = {}) => b.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); const e = new PointerEvent(${JSON.stringify(type)}, Object.assign({ bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true }, ${JSON.stringify(extra)})); el.dispatchEvent(e); return true; })()`);
    await touchFx('.touch-btn[data-touch="left"]');
    assert.equal(await b.evaluate('window.__STACK__.game.current.x'), 2, '触屏左移');
    await touchFx('.touch-btn[data-touch="rotate"]');
    assert.equal(await b.evaluate('window.__STACK__.game.current.rot'), 1, '触屏旋转');
    await touchFx('.touch-btn[data-touch="right"]');
    assert.equal(await b.evaluate('window.__STACK__.game.current.x'), 3, '触屏右移');
    await b.evaluate('window.__STACK__.setGravity(true)');
    await touchFx('.touch-btn[data-touch="down"]', 'pointerdown');
    await delay(220);
    assert.equal(await b.evaluate('window.__STACK__.game.softDrop'), true, '触屏按住下键应进入加速下落');
    const dropY = await b.evaluate('window.__STACK__.game.current ? window.__STACK__.game.current.y : 99');
    assert.ok(dropY >= 5, '触屏按住下键应加速下落，y=' + dropY);
    await touchFx('.touch-btn[data-touch="down"]', 'pointerup');
    await delay(40);
    assert.equal(await b.evaluate('window.__STACK__.game.softDrop'), false, '触屏松开下键应停止加速');
    await b.evaluate('window.__STACK__.setGravity(false)');

    // 手机上的结束弹层与分享弹层不溢出
    await b.evaluate('window.__STACK__.forceGameOver()');
    await delay(120);
    const mobileResult = await b.evaluate(`(() => { const r = document.querySelector('#resultOverlay .overlay-card').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, w: r.width, sw: document.documentElement.scrollWidth, iw: window.innerWidth }; })()`);
    assert.ok(mobileResult.l >= 0 && mobileResult.r <= 390, '手机结算卡片不应超出屏幕');
    assert.ok(mobileResult.sw <= mobileResult.iw + 1);
    await b.click('#shareRunBtn');
    await delay(160);
    const mobileShare = await b.evaluate(`(() => {
      const p = document.querySelector('#shareModal .modal-panel').getBoundingClientRect();
      const cv = document.getElementById('sharePreview').getBoundingClientRect();
      const t = document.getElementById('shareText').getBoundingClientRect();
      const layout = getComputedStyle(document.querySelector('.share-layout')).gridTemplateColumns.split(' ').length;
      return { l: p.left, r: p.right, t: p.top, b: p.bottom, w: p.width, cvW: cv.width, cvH: cv.height, textW: t.width, layout, iw: window.innerWidth, sw: document.documentElement.scrollWidth };
    })()`);
    assert.ok(mobileShare.l >= 0 && mobileShare.r <= 390, '手机分享弹层不应超出屏幕');
    assert.ok(mobileShare.cvW > 100 && mobileShare.cvH > 140, '手机分享预览应可见');
    assert.ok(mobileShare.textW > 100, '手机分享文案框应可见');
    assert.equal(mobileShare.layout, 1, '手机分享弹层应切换为单列布局');
    assert.ok(mobileShare.sw <= mobileShare.iw + 1);
    await b.press('Escape', 100);
    await b.press('Escape', 100);

    // 其他视口：棋盘外框 = 「下一个」预览卡片 = 预览区域 = 棋盘 Canvas 等宽；≤ 980 px 时顶部得分条也与棋盘等宽且不溢出
    for (const [w, h, mob] of [[1366, 768, false], [1024, 768, false], [980, 800, false], [820, 1180, true], [360, 640, true]]) {
      await b.setViewport(w, h, mob);
      await b.reload();
      await b.evaluate(`(() => { const R = window.__STACK__; R.startGame('medium'); R.setGravity(false); R.render(); return true; })()`);
      await delay(120);
      const geo = await b.evaluate(`(() => {
        const bf = document.getElementById('boardFrame').getBoundingClientRect();
        const cv = document.getElementById('boardCanvas').getBoundingClientRect();
        const nc = document.querySelector('.next-card').getBoundingClientRect();
        const nw = document.querySelector('.next-wrap').getBoundingClientRect();
        const scEl = document.querySelector('.score-card');
        const sc = scEl.getBoundingClientRect();
        const scBorder = parseFloat(getComputedStyle(scEl).borderLeftWidth);
        const scKids = [...scEl.querySelectorAll('.hud-card__top, .hud-card__top > *, .score-value, .score-mobile-stats, .score-mobile-stats > *')];
        const scOverflow = scKids.filter((k) => { const r = k.getBoundingClientRect(); return r.right > sc.right - scBorder + 0.6 || r.left < sc.left + scBorder - 0.6 || r.bottom > sc.bottom - scBorder + 0.6; }).length;
        const kcEl = document.querySelector('.keys-card');
        const kc = kcEl.getBoundingClientRect();
        const kcVisible = getComputedStyle(kcEl).display !== 'none';
        const tcEl = document.querySelector('.touch-controls');
        const tc = tcEl.getBoundingClientRect();
        const tcs = [...tcEl.querySelectorAll('.touch-btn')].map((el) => el.getBoundingClientRect());
        return { frW: bf.width, frL: bf.left, frR: bf.right, cvW: cv.width, cvL: cv.left, cvR: cv.right, wrapW: nw.width, wrapL: nw.left, wrapR: nw.right, cardW: nc.width, cardL: nc.left, cardR: nc.right, cardC: nc.left + nc.width / 2, frC: bf.left + bf.width / 2, scoreW: sc.width, scoreL: sc.left, scoreR: sc.right, scOverflow, kcW: kc.width, kcL: kc.left, kcR: kc.right, kcVisible, tcW: tc.width, tcL: tc.left, tcR: tc.right, t0L: tcs[0].left, t3R: tcs[3].right, sw: document.documentElement.scrollWidth, iw: innerWidth };
      })()`);
      assert.ok(Math.abs(geo.wrapW - geo.frW) <= 1, w + '×' + h + ' 下棋盘宽度应等于预览区域宽度：' + geo.frW + ' vs ' + geo.wrapW);
      assert.ok(Math.abs(geo.frW - geo.cvW) <= 1, w + '×' + h + ' 下棋盘外框宽度应等于棋盘 Canvas 宽度：' + geo.frW + ' vs ' + geo.cvW);
      assert.ok(Math.abs(geo.cardW - geo.wrapW) <= 1 && Math.abs(geo.cardW - geo.frW) <= 1, w + '×' + h + ' 下「下一个」预览卡片宽度应等于预览区域与棋盘宽度：' + geo.cardW + ' vs ' + geo.wrapW + ' / ' + geo.frW);
      if (w > 980) {
        assert.equal(geo.kcVisible, true, w + '×' + h + ' 下「操作」键位卡应显示');
        assert.ok(Math.abs(geo.kcW - geo.cardW) <= 1 && Math.abs(geo.kcL - geo.cardL) <= 1 && Math.abs(geo.kcR - geo.cardR) <= 1, w + '×' + h + ' 下「操作」键位卡宽度应与「下一个」卡片对齐：' + geo.kcW + ' vs ' + geo.cardW);
      }
      if (w <= 980) {
        assert.ok(Math.abs(geo.cardC - geo.frC) <= 1, w + '×' + h + ' 下「下一个」卡片应与棋盘水平居中对齐');
        assert.ok(Math.abs(geo.wrapW - geo.cvW) <= 1, w + '×' + h + ' 手机 / 窄屏预览区域宽度应等于棋盘 Canvas 宽度');
        assert.ok(Math.abs(geo.wrapL - geo.cvL) <= 1 && Math.abs(geo.wrapR - geo.cvR) <= 1, w + '×' + h + ' 预览区域应与棋盘 Canvas 左右对齐');
        assert.ok(Math.abs(geo.scoreW - geo.frW) <= 1 && Math.abs(geo.scoreW - geo.cardW) <= 1, w + '×' + h + ' 顶部得分条宽度应等于棋盘宽度：' + geo.scoreW + ' vs ' + geo.frW);
        assert.ok(Math.abs(geo.scoreL - geo.frL) <= 1 && Math.abs(geo.scoreR - geo.frR) <= 1, w + '×' + h + ' 顶部得分条应与棋盘左右对齐');
        assert.equal(geo.scOverflow, 0, w + '×' + h + ' 顶部得分条内文字不得溢出卡片');
        assert.ok(Math.abs(geo.tcW - geo.frW) <= 1 && Math.abs(geo.tcW - geo.cardW) <= 1, w + '×' + h + ' 操作按钮区域宽度应等于棋盘宽度：' + geo.tcW + ' vs ' + geo.frW);
        assert.ok(Math.abs(geo.tcL - geo.frL) <= 1 && Math.abs(geo.tcR - geo.frR) <= 1, w + '×' + h + ' 操作按钮区域应与棋盘左右对齐');
        assert.ok(Math.abs(geo.t0L - geo.frL) <= 1 && Math.abs(geo.t3R - geo.frR) <= 1, w + '×' + h + ' 首尾触屏按钮外缘应与棋盘对齐');
      }
      assert.ok(geo.sw <= geo.iw + 1, w + '×' + h + ' 不应横向溢出：' + geo.sw + ' vs ' + geo.iw);
    }

    // 恢复桌面视口
    await b.setViewport(1440, 900, false);
    await b.reload();
  });

  await t.test('12. 全程无未捕获运行时异常', async () => {
    assert.deepEqual(b.pageErrors, [], '页面运行期间不应出现未捕获异常');
  });
});
