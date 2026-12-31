// 叠彩 · PASTEL STACK — 截图脚本（仅使用 Node.js 内置模块 + 本机 Edge / Chrome）
// 用法：node tools/screenshot.mjs
// 生成：square-game-page.png、assets/screenshots/day.png、assets/screenshots/night.png

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE_URL = pathToFileURL(path.join(ROOT, 'index.html')).href;
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

function findBrowser() {
  const list = [
    process.env.BROWSER_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return list.find((p) => existsSync(p));
}

async function main() {
  const exe = findBrowser();
  if (!exe) throw new Error('未找到 Edge / Chrome，可通过 BROWSER_PATH 指定');
  const userDataDir = mkdtempSync(path.join(tmpdir(), 'pastel-stack-shot-'));
  const child = spawn(exe, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--autoplay-policy=no-user-gesture-required',
    '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (c) => { stderr += c; });

  const portFile = path.join(userDataDir, 'DevToolsActivePort');
  let port = 0;
  for (let i = 0; i < 150; i++) {
    if (child.exitCode !== null) throw new Error('浏览器启动失败: ' + stderr);
    if (existsSync(portFile)) {
      const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
      if (lines[0] && lines[1]) { port = Number(lines[0]); break; }
    }
    await delay(100);
  }
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  let seq = 0;
  const pending = new Map();
  const errors = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value || a.description).join(' '));
    if (!msg.id || !pending.has(msg.id)) return;
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expr, timeout = 8000) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try { if (await evaluate(`!!(${expr})`)) return; } catch (e) { /* ignore */ }
      await delay(60);
    }
    throw new Error('等待超时: ' + expr);
  };
  const shot = async (relPath, width, height) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await delay(350);
    const r = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    const file = path.join(ROOT, relPath);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(r.data, 'base64'));
    console.log('已保存', relPath, `${width}x${height}`);
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: PAGE_URL });
  await waitFor('window.__STACK__ && window.__STACK__.ui');
  await evaluate('try { localStorage.clear(); } catch (e) {} true');
  await send('Page.reload', { ignoreCache: true });
  await waitFor('window.__STACK__ && window.__STACK__.ui');
  await evaluate('document.fonts.ready.then(() => true)');
  await delay(500);

  // 1) 主菜单（白昼）
  await shot('square-game-page.png', 1440, 900);

  // 2) 游戏画面（白昼）：构造一个色彩丰富、未触及危险区的对局局面
  await evaluate(`(() => {
    const R = window.__STACK__;
    R.startGame('medium');
    R.setGravity(false);
    const palette = { P: '#FFD0A8', Y: '#F6E27F', G: '#B8E6B0', A: '#9FE1E0', S: '#A9C8F5', L: '#C5B3F0', R: '#FFB3C1', O: '#F3B8E6' };
    const rows = [
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
      '..........',
      '..LL......',
      '.LLL...SS.',
      '.AL...SSSS',
      'AAL..G....',
      'AAGG.GG.YY',
      'AAG..GGA.Y',
      'PPGGAAGG.Y',
      'PPGGAAGGYY',
      'PPOOAAGG.R',
      'PPOORRG.RR',
      'PPOORR.GRR',
      'P.OORRGGRR',
      'PPOORGG.RR',
    ];
    const board = rows.map((row) => row.split('').map((ch) => (ch === '.' ? null : palette[ch])));
    R.setBoard(board, {
      current: { type: 'T', rot: 0, x: 5, y: 5, color: '#FFB3C1' },
      next: { type: 'L', rot: 1, x: 3, y: 2, color: '#C5B3F0' },
    });
    R.setScore(180);
    R.setStats({ lines: 9, clearEvents: 6, singles: 2, doubles: 2, triples: 1, tetrises: 1, maxCombo: 4 });
    R.setElapsed(134000);
    R.render();
  })()`);
  await delay(500);
  await shot('assets/screenshots/day.png', 1440, 900);

  // 3) 游戏画面（黑夜）
  await evaluate(`(() => { const R = window.__STACK__; R.ui.setTheme('night', { instant: true, silent: true }); R.render(); })()`);
  await delay(500);
  await shot('assets/screenshots/night.png', 1440, 900);

  // 4) 结束 + 分享海报（保存到 assets/screenshots/share-poster.png 供检查）
  await evaluate(`(() => { const R = window.__STACK__; R.forceGameOver(); })()`);
  await delay(350);
  await evaluate('window.__STACK__.openShare("run")');
  await waitFor('!window.__STACK__.ui.el.shareModal.hidden');
  await delay(500);
  const poster = await evaluate(`window.__STACK__.ui.el.sharePreview.toDataURL('image/png')`);
  writeFileSync(path.join(ROOT, 'assets/screenshots/share-poster.png'), Buffer.from(poster.split(',')[1], 'base64'));
  console.log('已保存 assets/screenshots/share-poster.png');
  await shot('assets/screenshots/share-modal.png', 1440, 900);

  // 5) 手机竖屏主菜单
  await evaluate(`(() => { const R = window.__STACK__; R.closeShare(); R.ui.setTheme('day', { instant: true, silent: true }); R.ui.exitToMenu(false); R.render(); })()`);
  await delay(350);
  await shot('assets/screenshots/mobile-menu.png', 390, 844);

  // 6) 手机竖屏游戏画面
  await evaluate(`(() => {
    const R = window.__STACK__; R.startGame('medium'); R.setGravity(false);
    R.setScore(120); R.setStats({ lines: 6, clearEvents: 4, singles: 2, doubles: 2, maxCombo: 2 }); R.setElapsed(96000);
    R.setBoard(['..LL......', '.LLL...SS.', 'AAGG.GG.YY', 'PPOOAAGG.R', 'PPOORGG.RR'], { current: { type: 'T', rot: 0, x: 4, y: 12, color: '#FFB3C1' }, next: { type: 'L', rot: 1, x: 3, y: 2, color: '#C5B3F0' } });
    R.render();
  })()`);
  await delay(450);
  await shot('assets/screenshots/mobile-game.png', 390, 844);

  // 7) 1920×1080 桌面游戏画面（棋盘 470×940，完整 +30%）
  await evaluate(`(() => {
    const R = window.__STACK__; R.ui.exitToMenu(false); R.startGame('medium'); R.setGravity(false);
    R.setScore(180); R.setStats({ lines: 9, clearEvents: 6, singles: 2, doubles: 2, triples: 1, tetrises: 1, maxCombo: 4 }); R.setElapsed(134000);
    const palette = { P: '#FFD0A8', Y: '#F6E27F', G: '#B8E6B0', A: '#9FE1E0', S: '#A9C8F5', L: '#C5B3F0', R: '#FFB3C1', O: '#F3B8E6' };
    const rows = ['..........','..........','..........','..........','..........','..........','..........','..LL......','.LLL...SS.','.AL...SSSS','AAL..G....','AAGG.GG.YY','AAG..GGA.Y','PPGGAAGG.Y','PPGGAAGGYY','PPOOAAGG.R','PPOORRG.RR','PPOORR.GRR','P.OORRGGRR','PPOORGG.RR'];
    R.setBoard(rows.map((row) => row.split('').map((ch) => (ch === '.' ? null : palette[ch]))), { current: { type: 'T', rot: 0, x: 5, y: 5, color: '#FFB3C1' }, next: { type: 'L', rot: 1, x: 3, y: 2, color: '#C5B3F0' } });
    R.render();
  })()`);
  await delay(450);
  await shot('assets/screenshots/day-1080p.png', 1920, 1080);

  if (errors.length) {
    console.error('页面异常:', errors);
    process.exitCode = 1;
  } else {
    console.log('无页面异常');
  }
  try { ws.close(); } catch (e) { /* ignore */ }
  try { child.kill(); } catch (e) { /* ignore */ }
  await delay(300);
  try { rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 }); } catch (e) { /* ignore */ }
}

main().catch((err) => { console.error(err); process.exit(1); });
