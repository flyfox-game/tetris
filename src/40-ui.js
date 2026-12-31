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
