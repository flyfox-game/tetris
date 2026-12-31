// 叠彩 · PASTEL STACK — 零依赖构建脚本（仅使用 Node.js 内置模块）
// 用法：node tools/build.mjs
// 产物：
//   game.js     —— 合并 src/ 下的原生脚本为单个经典脚本（file:// 直接可运行）
//   styles.css  —— 内嵌字体（base64），避免 file:// 下的字体跨域限制

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const fontDir = path.join(root, 'assets', 'fonts');

const jsFiles = readdirSync(srcDir)
  .filter((f) => /^\d+-.*\.js$/.test(f))
  .sort();

const parts = jsFiles.map((f) => {
  const code = readFileSync(path.join(srcDir, f), 'utf8').replace(/\r\n/g, '\n');
  return `  /* ───────────── ${f} ───────────── */\n${code.trim()}\n`;
});

const banner = `/* ==========================================================================
   叠彩 · PASTEL STACK — 合并后的游戏脚本（经典脚本，无模块、无第三方依赖）
   纯原生 JavaScript + Canvas 2D + Web Audio API 实时合成音频。
   本文件由 src/ 源码合并生成；修改源码后运行 node tools/build.mjs 重新生成。
   直接双击 index.html 即可离线运行，无需构建或联网。
   ========================================================================== */`;

const gameJs = `${banner}\n(function () {\n  'use strict';\n\n${parts.join('\n')}})();\n`;
writeFileSync(path.join(root, 'game.js'), gameJs, 'utf8');

// 内嵌字体
const fontTokens = {
  __FONT_SMILEY__: 'SmileySans-Oblique.ttf.woff2',
  __FONT_BARLOW_500__: 'BarlowCondensed-500.woff2',
  __FONT_BARLOW_600__: 'BarlowCondensed-600.woff2',
  __FONT_BARLOW_700__: 'BarlowCondensed-700.woff2',
  __FONT_BARLOW_800__: 'BarlowCondensed-800.woff2',
};
let css = readFileSync(path.join(srcDir, 'styles.css'), 'utf8').replace(/\r\n/g, '\n');
for (const [token, file] of Object.entries(fontTokens)) {
  const b64 = readFileSync(path.join(fontDir, file)).toString('base64');
  css = css.split(token).join(`data:font/woff2;base64,${b64}`);
}
const cssBanner = '/* 叠彩 · PASTEL STACK — 由 src/styles.css 生成，字体内嵌为 base64 */\n';
writeFileSync(path.join(root, 'styles.css'), cssBanner + css, 'utf8');

const kb = (s) => (Buffer.byteLength(s, 'utf8') / 1024).toFixed(1) + ' KB';
console.log('构建完成：');
console.log('  game.js        ', kb(gameJs));
console.log('  styles.css     ', kb(cssBanner + css));
console.log('  脚本顺序       ', jsFiles.join(' → '));
