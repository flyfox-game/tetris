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
