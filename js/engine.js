import { validateMirrorInteraction } from "./physics.js";

export class GameEngine {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Array} levels
   * @param {Object} [callbacks]
   */
  constructor(canvas, levels = [], callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.width = 800;
    this.height = 500;

    // Ensure logical canvas resolution is 800x500 and crisp pixel-art rendering
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx.imageSmoothingEnabled = false;

    this.levels = levels;
    this.currentLevelIndex = 0;
    const savedUnlockedIndex = Number.isInteger(callbacks.initialUnlockedLevelIndex)
      ? callbacks.initialUnlockedLevelIndex
      : 0;
    this.unlockedLevelIndex = Math.max(0, Math.min(
      Math.max(0, levels.length - 1),
      savedUnlockedIndex
    ));
    this.score = 0;
    this.gameSpeed = callbacks.gameSpeed === 0.75 ? 0.75 : 1;
    this.awardedLevels = new Set();
    this.levelState = {};
    this.pointer = { x: -1, y: -1, hoveredMirrorIndex: -1 };
    this.keys = new Set();

    this.running = false;
    this.paused = false;
    this.rafId = null;
    this.lastTime = 0;
    this.fps = 0;
    this._fpsTimer = 0;
    this._fpsFrames = 0;
    this._hudTimer = 0;

    this.onLevelChange = callbacks.onLevelChange || null;
    this.onFpsUpdate = callbacks.onFpsUpdate || null;
    this.onPauseChange = callbacks.onPauseChange || null;
    this.onScoreChange = callbacks.onScoreChange || null;
    this.onHudUpdate = callbacks.onHudUpdate || null;
    this.onMirrorRotate = callbacks.onMirrorRotate || null;

    this._loop = this._loop.bind(this);
    this._handleMove = this._handleMove.bind(this);
    this._handleClick = this._handleClick.bind(this);
    this._handleContextMenu = this._handleContextMenu.bind(this);
    this._handleWheel = this._handleWheel.bind(this);
    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleKeyUp = this._handleKeyUp.bind(this);

    this.canvas.addEventListener("mousemove", this._handleMove);
    this.canvas.addEventListener("click", this._handleClick);
    this.canvas.addEventListener("contextmenu", this._handleContextMenu);
    this.canvas.addEventListener("wheel", this._handleWheel, { passive: false });
    window.addEventListener("keydown", this._handleKeyDown);
    window.addEventListener("keyup", this._handleKeyUp);
  }

  _getCanvasPoint(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * this.width,
      y: ((e.clientY - rect.top) / rect.height) * this.height,
    };
  }

  _rotateMirror(index, deltaDeg, source = "mouse") {
    const check = validateMirrorInteraction(index, this.levelState, {
      paused: this.paused,
      source,
    });
    if (!check.valid) return false;

    const mirror = this.levelState.mirrors[index];
    mirror.angle = (mirror.angle + deltaDeg + 360) % 360;
    this.levelState.feedbackText = `Mirror ${index + 1}: ${mirror.angle}°`;
    this.levelState.feedbackTimer = 1.2;
    if (this.onMirrorRotate) this.onMirrorRotate(index, mirror);
    return true;
  }

  _handleMove(e) {
    const pt = this._getCanvasPoint(e);
    this.pointer.x = pt.x;
    this.pointer.y = pt.y;
    const mirrors = this.levelState.mirrors || [];
    this.pointer.hoveredMirrorIndex = mirrors.findIndex(
      (m) => Math.hypot(pt.x - m.x, pt.y - m.y) <= 24
    );
  }

  _handleClick(e) {
    if (this.paused) return;
    const pt = this._getCanvasPoint(e);
    const mirrors = this.levelState.mirrors || [];
    const idx = mirrors.findIndex((m) => Math.hypot(pt.x - m.x, pt.y - m.y) <= 24);
    if (idx !== -1) {
      this._rotateMirror(idx, e.shiftKey ? -45 : 45);
    }
  }

  _handleContextMenu(e) {
    e.preventDefault();
    if (this.paused) return;
    const pt = this._getCanvasPoint(e);
    const mirrors = this.levelState.mirrors || [];
    const idx = mirrors.findIndex((m) => Math.hypot(pt.x - m.x, pt.y - m.y) <= 24);
    if (idx !== -1) {
      this._rotateMirror(idx, -45);
    }
  }

  _handleWheel(e) {
    const mirrors = this.levelState.mirrors || [];
    const idx = this.pointer.hoveredMirrorIndex;
    if (idx !== -1 && mirrors[idx] && !this.paused) {
      e.preventDefault();
      this._rotateMirror(idx, e.deltaY > 0 ? 45 : -45);
    }
  }

  _handleKeyDown(e) {
    if (!this.running) return;
    const code = e.code;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
      e.preventDefault();
    }

    this.keys.add(code);

    if (code === "KeyP") {
      this.togglePause();
      return;
    }
    if (code === "KeyR") {
      this.resetLevel();
      return;
    }
    if (code === "BracketLeft" || code === "KeyB") {
      this.prevLevel();
      return;
    }
    if (code === "BracketRight" || code === "KeyN") {
      this.nextLevel();
      return;
    }
    if ((code === "KeyE" || code === "Space") && !this.paused) {
      const idx = this.levelState.nearestMirrorIndex;
      if (typeof idx === "number" && idx !== -1) {
        this._rotateMirror(idx, e.shiftKey ? -45 : 45, "keyboard");
      }
    }
  }

  _handleKeyUp(e) {
    this.keys.delete(e.code);
  }

  get currentLevel() {
    return this.levels[this.currentLevelIndex] || null;
  }

  addScore(points) {
    if (!points) return;
    this.score += points;
    if (this.onScoreChange) {
      this.onScoreChange(this.score);
    }
  }

  _notifyHudUpdate() {
    if (!this.onHudUpdate) return;

    const state = this.levelState;
    const receptors = state.receptors || [];
    const pillars = state.pillars || [];
    this.onHudUpdate({
      level: this.currentLevelIndex + 1,
      totalLevels: this.levels.length,
      score: this.score,
      levelScore: this.score - (state.scoreAtStart || 0),
      timeRemaining: typeof state.timeRemaining === "number" ? state.timeRemaining : null,
      chargedCount: typeof state.chargedCount === "number"
        ? state.chargedCount
        : receptors.filter((receptor) => receptor.charged).length,
      objectiveCount: receptors.length,
      chargeSequenceIndex: state.chargeSequenceIndex || 0,
      chargeSequenceTotal: state.chargeSequenceTotal || 0,
      integrity: typeof state.integrity === "number" ? state.integrity : null,
      showIntegrity: pillars.some((pillar) => pillar.isHazard)
        || (typeof state.integrity === "number" && state.integrity < 100),
      hazardActive: pillars.some((pillar) => pillar.isHazard),
      hazardFlash: state.hazardFlash || 0,
      paused: this.paused,
      completed: !!state.completed,
      finalVictory: !!state.finalVictory,
      failed: !!state.failed,
      failReason: state.failReason || "",
    });
  }

  unlockNextLevel() {
    if (this.currentLevelIndex + 1 < this.levels.length) {
      this.unlockedLevelIndex = Math.max(this.unlockedLevelIndex, this.currentLevelIndex + 1);
      if (this.onLevelChange) {
        this.onLevelChange(this.currentLevel, this.currentLevelIndex, this.levels.length, this.unlockedLevelIndex);
      }
      this._notifyHudUpdate();
    }
  }

  loadLevel(index, force = false) {
    if (!this.levels.length) return;
    const clamped = ((index % this.levels.length) + this.levels.length) % this.levels.length;
    if (!force && clamped > this.unlockedLevelIndex) return;

    this.currentLevelIndex = clamped;
    this.levelState = {
      width: this.width,
      height: this.height,
      elapsed: 0,
      completed: false,
      failed: false,
      failReason: "",
      scoreAtStart: this.score,
    };

    if (this.currentLevel && typeof this.currentLevel.init === "function") {
      this.currentLevel.init(this.levelState);
    }

    if (this.onLevelChange) {
      this.onLevelChange(this.currentLevel, this.currentLevelIndex, this.levels.length, this.unlockedLevelIndex);
    }
    this._notifyHudUpdate();
  }

  nextLevel() {
    this.loadLevel(this.currentLevelIndex + 1);
  }

  prevLevel() {
    this.loadLevel(this.currentLevelIndex - 1);
  }

  resetLevel() {
    this.loadLevel(this.currentLevelIndex);
  }

  start() {
    if (this.running) return;
    if (!this.currentLevel && this.levels.length) {
      this.loadLevel(0);
    } else if (!this.levelState.width) {
      this.loadLevel(this.currentLevelIndex);
    }

    this.running = true;
    this.paused = false;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this._loop);
  }

  stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  togglePause() {
    this.paused = !this.paused;
    if (!this.paused) {
      this.lastTime = performance.now();
    }
    if (this.onPauseChange) {
      this.onPauseChange(this.paused);
    }
    this._notifyHudUpdate();
  }

  _loop(now) {
    if (!this.running) return;

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    // Clamp delta time to avoid huge jumps when switching tabs
    const dt = Math.min(rawDt, 0.05);

    this._fpsTimer += rawDt;
    this._fpsFrames += 1;
    if (this._fpsTimer >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsTimer);
      this._fpsTimer = 0;
      this._fpsFrames = 0;
      if (this.onFpsUpdate) {
        this.onFpsUpdate(this.fps);
      }
    }

    if (!this.paused) {
      this.update(dt);
    }
    if (!this.running) return;
    this.render();

    this.rafId = requestAnimationFrame(this._loop);
  }

  update(dt) {
    const simulationDt = dt * this.gameSpeed;
    this.levelState.elapsed += simulationDt;
    const level = this.currentLevel;
    if (level && typeof level.update === "function") {
      level.update(simulationDt, this.levelState, this);
    }
    if (this.onHudUpdate) {
      this._hudTimer += dt;
      if (this._hudTimer >= 0.1) {
        this._hudTimer %= 0.1;
        this._notifyHudUpdate();
      }
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    const level = this.currentLevel;
    if (level && typeof level.render === "function") {
      level.render(ctx, this.levelState, this);
    }

    if (this.paused) {
      ctx.save();
      ctx.fillStyle = "rgba(7, 11, 23, 0.6)";
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.fillStyle = "#f4b942";
      ctx.font = "bold 28px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("PAUSED", this.width / 2, this.height / 2);
      ctx.restore();
    }
  }
}
