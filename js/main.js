import { GameEngine } from "./engine.js";
import { LEVELS } from "./levels.js";

const canvas = document.getElementById("game-canvas");
const levelLabel = document.getElementById("level-label");
const scoreLabel = document.getElementById("score-label");
const levelName = document.getElementById("level-name");
const fpsCounter = document.getElementById("fps-counter");
const btnPrev = document.getElementById("btn-prev");
const btnNext = document.getElementById("btn-next");
const btnPause = document.getElementById("btn-pause");
const btnReset = document.getElementById("btn-reset");

const engine = new GameEngine(canvas, LEVELS, {
  onLevelChange(level, index, total, unlockedIndex) {
    levelLabel.textContent = `Level ${index + 1} / ${total}`;
    levelName.textContent = `${level.name} — ${level.description}`;
    btnPrev.disabled = index === 0;
    btnNext.disabled = index >= unlockedIndex || index + 1 >= total;
  },
  onScoreChange(score) {
    scoreLabel.textContent = `Score: ${score}`;
  },
  onFpsUpdate(fps) {
    fpsCounter.textContent = `FPS: ${fps}`;
  },
  onPauseChange(paused) {
    btnPause.textContent = paused ? "Resume" : "Pause";
  },
});

btnPrev.addEventListener("click", () => engine.prevLevel());
btnNext.addEventListener("click", () => engine.nextLevel());
btnPause.addEventListener("click", () => engine.togglePause());
btnReset.addEventListener("click", () => engine.resetLevel());

engine.start();
