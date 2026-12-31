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
