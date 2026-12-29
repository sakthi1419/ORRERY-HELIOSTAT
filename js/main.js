import { GameEngine } from "./engine.js";
import { LEVELS } from "./levels.js";

const canvas = document.getElementById("game-canvas");
const levelLabel = document.getElementById("level-label");
const scoreLabel = document.getElementById("score-label");
const timerLabel = document.getElementById("hud-timer");
const objectivesLabel = document.getElementById("hud-objectives");
const resourceLabel = document.getElementById("hud-resource");
const warningLabel = document.getElementById("hud-warning");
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
  onHudUpdate(hud) {
    levelLabel.textContent = `Level ${hud.level} / ${hud.totalLevels}`;
    scoreLabel.textContent = `Score: ${hud.score}`;
    timerLabel.textContent = hud.timeRemaining === null
      ? "No limit"
      : `${Math.ceil(hud.timeRemaining)}s`;

    const objectives = `${hud.chargedCount} / ${hud.objectiveCount} nodes`;
    objectivesLabel.textContent = hud.chargeSequenceTotal
      ? `${objectives} · route ${hud.chargeSequenceIndex} / ${hud.chargeSequenceTotal}`
      : objectives;

    resourceLabel.textContent = hud.showIntegrity
      ? `Integrity ${Math.ceil(hud.integrity)}%`
      : "--";

    let warning = "Systems nominal";
    let warningState = "good";
    if (hud.paused) {
      warning = "Paused";
      warningState = "warning";
    } else if (hud.failed) {
      warning = hud.failReason || "Level failed";
      warningState = "critical";
    } else if (hud.finalVictory) {
      warning = "Final victory";
      warningState = "good";
    } else if (hud.completed) {
      warning = "Level complete";
      warningState = "good";
    } else if (hud.hazardFlash > 0.05) {
      warning = "Hazard contact";
      warningState = "critical";
    } else if (hud.showIntegrity && hud.integrity < 30) {
      warning = "Low integrity";
      warningState = "critical";
    } else if (hud.timeRemaining !== null && hud.timeRemaining < 15) {
      warning = "Low time";
      warningState = "warning";
    } else if (hud.hazardActive) {
      warning = "Hazard active";
      warningState = "warning";
    }

    warningLabel.textContent = warning;
    warningLabel.dataset.state = warningState;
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
