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
