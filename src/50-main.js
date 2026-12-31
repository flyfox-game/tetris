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
