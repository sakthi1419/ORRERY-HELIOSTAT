import { GameEngine } from "./engine.js";
import { AudioDirector } from "./audio.js";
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
const menuProgress = document.getElementById("menu-progress");
const levelList = document.getElementById("level-list");
const storageStatus = document.getElementById("storage-status");
const audioStatus = document.getElementById("audio-status");
const gameSpeedSelect = document.getElementById("setting-game-speed");
const highContrastToggle = document.getElementById("setting-high-contrast");
const musicVolumeSlider = document.getElementById("setting-music-volume");
const sfxVolumeSlider = document.getElementById("setting-sfx-volume");
const btnPrev = document.getElementById("btn-prev");
const btnNext = document.getElementById("btn-next");
const btnPause = document.getElementById("btn-pause");
const btnReset = document.getElementById("btn-reset");
const btnMenu = document.getElementById("btn-menu");
const screens = {
  home: document.getElementById("screen-home"),
  levels: document.getElementById("screen-levels"),
  howto: document.getElementById("screen-howto"),
  settings: document.getElementById("screen-settings"),
  result: document.getElementById("screen-result"),
  game: document.getElementById("screen-game"),
};
const outcomeScreen = document.getElementById("screen-result");
const outcomeEyebrow = document.getElementById("outcome-eyebrow");
const outcomeTitle = document.getElementById("outcome-title");
const outcomeDescription = document.getElementById("outcome-description");
const outcomeSummary = document.getElementById("outcome-summary");
const btnResultRetry = document.getElementById("btn-result-retry");
const btnResultNext = document.getElementById("btn-result-next");

const STORAGE_KEY = "orrery-heliostat-save-v1";
const makeDefaultSave = () => ({
  version: 1,
  unlockedLevelIndex: 0,
  bestScores: {},
  settings: { gameSpeed: 1, highContrast: false, musicVolume: 0.35, sfxVolume: 0.65 },
});
let storageError = "";
let audioError = "";
let saveData;
let engine;
let previousChargedCount = 0;
let previousLevel = 0;
let previousHazardContact = false;
let previousCompleted = false;
let previousFailed = false;
let resultShown = false;

function showStorageError() {
  storageError = "Local save unavailable";
  storageStatus.textContent = "Could not read or write local progress in this browser.";
}

function readSaveData() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return makeDefaultSave();

    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || typeof parsed !== "object") {
      throw new Error("Unsupported save data");
    }

    const bestScores = {};
    if (parsed.bestScores && typeof parsed.bestScores === "object") {
      for (const [level, score] of Object.entries(parsed.bestScores)) {
        const levelNumber = Number(level);
        if (Number.isInteger(levelNumber) && levelNumber > 0
          && levelNumber <= LEVELS.length && Number.isFinite(score) && score >= 0) {
          bestScores[levelNumber] = score;
        }
      }
    }

    const settings = parsed.settings || {};
    return {
      version: 1,
      unlockedLevelIndex: Number.isInteger(parsed.unlockedLevelIndex)
        ? Math.max(0, Math.min(LEVELS.length - 1, parsed.unlockedLevelIndex))
        : 0,
      bestScores,
      settings: {
        gameSpeed: settings.gameSpeed === 0.75 ? 0.75 : 1,
        highContrast: settings.highContrast === true,
        musicVolume: Number.isFinite(settings.musicVolume)
          ? Math.max(0, Math.min(1, settings.musicVolume))
          : 0.35,
        sfxVolume: Number.isFinite(settings.sfxVolume)
          ? Math.max(0, Math.min(1, settings.sfxVolume))
          : 0.65,
      },
    };
  } catch (error) {
    showStorageError();
    return makeDefaultSave();
  }
}

function writeSaveData() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saveData));
    storageError = "";
    storageStatus.textContent = "Progress is stored locally in this browser.";
    return true;
  } catch (error) {
    showStorageError();
    return false;
  }
}

function showScreen(name) {
  for (const [screenName, screen] of Object.entries(screens)) {
    screen.hidden = screenName !== name;
  }
}

function renderLevelSelection() {
  if (!engine) return;
  levelList.replaceChildren();

  LEVELS.forEach((level, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "level-card";
    button.disabled = index > engine.unlockedLevelIndex;

    const title = document.createElement("span");
    title.className = "level-card-title";
    title.textContent = `Level ${index + 1} — ${level.name}`;

    const bestScore = saveData.bestScores[index + 1];
    const details = document.createElement("span");
    details.className = "level-card-meta";
    details.textContent = button.disabled
      ? "Locked — complete the previous level"
      : `Best score: ${bestScore === undefined ? "—" : bestScore}`;

    button.append(title, details);
    if (!button.disabled) {
      button.addEventListener("click", () => startGame(index));
    }
    levelList.append(button);
  });

  const best = Object.values(saveData.bestScores);
  const topScore = best.length ? Math.max(...best) : 0;
  menuProgress.textContent =
    `Unlocked ${engine.unlockedLevelIndex + 1} / ${LEVELS.length} · Best level score ${topScore}`;
}

function startGame(levelIndex = engine.currentLevelIndex, restart = false) {
  if (levelIndex > engine.unlockedLevelIndex) return;
  resultShown = false;
  if (restart || levelIndex !== engine.currentLevelIndex || !engine.levelState.width) {
    engine.loadLevel(levelIndex);
  }
  showScreen("game");
  startAudio();
  playSound("playStart");
  engine.start();
}

function showResult(hud) {
  if (resultShown) return;
  resultShown = true;
  engine.stop();

  const won = hud.completed;
  const finalVictory = hud.finalVictory;
  outcomeScreen.dataset.outcome = won ? "win" : "loss";
  outcomeEyebrow.textContent = finalVictory
    ? "Final observatory complete"
    : won
    ? "Level clear"
    : "Attempt ended";
  outcomeTitle.textContent = finalVictory
    ? "The Grand Orrery Is Aligned"
    : won
    ? `${LEVELS[hud.level - 1].name} Complete`
    : "Observatory Lost";
  outcomeDescription.textContent = won
    ? finalVictory
      ? "Every collector is locked in sequence. The observatory is yours."
      : "All collector objectives are charged. The next level is unlocked."
    : hud.failReason || "The run ended before the objectives were secured.";
  outcomeSummary.textContent =
    `Level score ${hud.levelScore} · Total score ${hud.score} · Integrity ${Math.ceil(hud.integrity || 0)}%`;
  btnResultRetry.textContent = won ? "Replay level" : "Instant restart";
  btnResultNext.hidden = !won || finalVictory || hud.level >= LEVELS.length;
  showScreen("result");
}

function returnToMenu() {
  engine.stop();
  showScreen("home");
  renderLevelSelection();
}

function applySettings() {
  saveData.settings.gameSpeed = Number(gameSpeedSelect.value) === 0.75 ? 0.75 : 1;
  saveData.settings.highContrast = highContrastToggle.checked;
  saveData.settings.musicVolume = Number(musicVolumeSlider.value);
  saveData.settings.sfxVolume = Number(sfxVolumeSlider.value);
  engine.gameSpeed = saveData.settings.gameSpeed;
  audio.setMusicVolume(saveData.settings.musicVolume);
  audio.setSfxVolume(saveData.settings.sfxVolume);
  document.body.classList.toggle("high-contrast", saveData.settings.highContrast);
  writeSaveData();
}

function reportAudioError(error) {
  audioError = error instanceof Error ? error.message : "Audio is unavailable.";
  audioStatus.textContent = audioError;
}

function startAudio() {
  audio.startMusic()
    .then(() => {
      if (!audioError) audioStatus.textContent = "Ambient music is playing.";
    })
    .catch(reportAudioError);
}

function playSound(method) {
  if (audioError) return;
  try {
    audio[method]();
  } catch (error) {
    reportAudioError(error);
  }
}

saveData = readSaveData();
storageStatus.textContent = storageError
  ? "Could not read or write local progress in this browser."
  : "Progress is stored locally in this browser.";
gameSpeedSelect.value = String(saveData.settings.gameSpeed);
highContrastToggle.checked = saveData.settings.highContrast;
musicVolumeSlider.value = String(saveData.settings.musicVolume);
sfxVolumeSlider.value = String(saveData.settings.sfxVolume);
document.body.classList.toggle("high-contrast", saveData.settings.highContrast);
const audio = new AudioDirector({
  musicVolume: saveData.settings.musicVolume,
  sfxVolume: saveData.settings.sfxVolume,
});

engine = new GameEngine(canvas, LEVELS, {
  initialUnlockedLevelIndex: saveData.unlockedLevelIndex,
  gameSpeed: saveData.settings.gameSpeed,
  onLevelChange(level, index, total, unlockedIndex) {
    levelLabel.textContent = `Level ${index + 1} / ${total}`;
    levelName.textContent = `${level.name} — ${level.description}`;
    btnPrev.disabled = index === 0;
    btnNext.disabled = index >= unlockedIndex || index + 1 >= total;
    previousLevel = index + 1;
    previousChargedCount = 0;
    previousHazardContact = false;
    previousCompleted = false;
    previousFailed = false;
    resultShown = false;

    if (unlockedIndex > saveData.unlockedLevelIndex) {
      saveData.unlockedLevelIndex = unlockedIndex;
      writeSaveData();
    }
    renderLevelSelection();
  },
  onScoreChange(score) {
    scoreLabel.textContent = `Score: ${score}`;
  },
  onMirrorRotate() {
    playSound("playMirror");
  },
  onHudUpdate(hud) {
    levelLabel.textContent = `Level ${hud.level} / ${hud.totalLevels}`;
    scoreLabel.textContent = `Score: ${hud.score}`;
    timerLabel.textContent = hud.timeRemaining === null
      ? "No limit"
      : `${Math.ceil(hud.timeRemaining)}s`;

    const objectiveText = `${hud.chargedCount} / ${hud.objectiveCount} nodes`;
    objectivesLabel.textContent = hud.chargeSequenceTotal
      ? `${objectiveText} · route ${hud.chargeSequenceIndex} / ${hud.chargeSequenceTotal}`
      : objectiveText;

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
    } else if (storageError || audioError) {
      warning = storageError || audioError;
      warningState = "warning";
    }

    warningLabel.textContent = warning;
    warningLabel.dataset.state = warningState;

    if (hud.level !== previousLevel) {
      previousLevel = hud.level;
      previousChargedCount = 0;
      previousHazardContact = false;
      previousCompleted = false;
      previousFailed = false;
    }
    if (hud.chargedCount > previousChargedCount) playSound("playCharge");
    const hazardContact = hud.hazardFlash > 0.05;
    if (hazardContact && !previousHazardContact) playSound("playHazard");
    if (hud.completed && !previousCompleted) playSound("playVictory");
    if (hud.failed && !previousFailed) playSound("playFailure");
    previousChargedCount = hud.chargedCount;
    previousHazardContact = hazardContact;
    previousCompleted = hud.completed;
    previousFailed = hud.failed;

    if (hud.completed) {
      const key = hud.level;
      if (hud.levelScore > (saveData.bestScores[key] || 0)) {
        saveData.bestScores[key] = hud.levelScore;
        writeSaveData();
        renderLevelSelection();
      }
    }
    if (hud.completed || hud.failed) showResult(hud);
  },
  onFpsUpdate(fps) {
    fpsCounter.textContent = `FPS: ${fps}`;
  },
  onPauseChange(paused) {
    btnPause.textContent = paused ? "Resume" : "Pause";
  },
});

document.getElementById("btn-play").addEventListener("click", () => startGame());
document.getElementById("btn-open-levels").addEventListener("click", () => {
  renderLevelSelection();
  showScreen("levels");
});
document.getElementById("btn-open-howto").addEventListener("click", () => showScreen("howto"));
document.getElementById("btn-open-settings").addEventListener("click", () => showScreen("settings"));
document.querySelectorAll(".btn-home").forEach((button) => {
  button.addEventListener("click", () => showScreen("home"));
});

btnPrev.addEventListener("click", () => engine.prevLevel());
btnNext.addEventListener("click", () => engine.nextLevel());
btnPause.addEventListener("click", () => engine.togglePause());
btnReset.addEventListener("click", () => engine.resetLevel());
btnMenu.addEventListener("click", returnToMenu);
btnResultRetry.addEventListener("click", () => startGame(engine.currentLevelIndex, true));
btnResultNext.addEventListener("click", () => startGame(engine.currentLevelIndex + 1, true));
document.getElementById("btn-result-menu").addEventListener("click", () => {
  showScreen("home");
  renderLevelSelection();
});
gameSpeedSelect.addEventListener("change", applySettings);
highContrastToggle.addEventListener("change", applySettings);
musicVolumeSlider.addEventListener("input", applySettings);
sfxVolumeSlider.addEventListener("input", applySettings);
const movementButtons = document.querySelectorAll("[data-move-key]");
movementButtons.forEach((button) => {
  const release = () => engine.keys.delete(button.dataset.moveKey);
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (!engine.running || engine.paused) return;
    engine.keys.add(button.dataset.moveKey);
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("lostpointercapture", release);
});
window.addEventListener("blur", () => engine.keys.clear());
document.getElementById("btn-clear-progress").addEventListener("click", () => {
  if (!window.confirm("Clear unlocked levels and all saved best scores?")) return;
  saveData = makeDefaultSave();
  engine.unlockedLevelIndex = 0;
  engine.awardedLevels.clear();
  engine.score = 0;
  engine.loadLevel(0, true);
  writeSaveData();
  renderLevelSelection();
  showScreen("settings");
});

renderLevelSelection();
showScreen("home");
