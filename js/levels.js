import {
  drawBackground,
  drawTerrace,
  drawSun,
  drawPillar,
  drawReceptor,
  drawMirror,
  drawBeam,
  drawPlayer,
  drawOrreryArm,
  drawGear,
  drawGearLink,
  drawCollectorTrack,
  traceBeam,
  PALETTE,
} from "./pixelArt.js";
import {
  updateOrreryArms,
  updateCollectors,
  updateChargedNodes,
  updateInterlockedGears,
} from "./mechanics.js";
import {
  resolvePlayerCollisions,
  sweptCircleRectCollision,
  updateGameplayStates,
} from "./physics.js";

const PLAY_BOUNDS = { x: 60, y: 84, w: 680, h: 372 };
const PLAYER_SPEED = 190;
const INTERACT_RADIUS = 56;

function updatePlayer(dt, state, engine) {
  const { player, bounds, pillars, mirrors } = state;
  const keys = engine ? engine.keys : new Set();

  let vx = 0;
  let vy = 0;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) vx -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) vx += 1;
  if (keys.has("KeyW") || keys.has("ArrowUp")) vy -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) vy += 1;

  const len = Math.hypot(vx, vy);
  player.moving = len > 0;
  if (len > 0) {
    vx = (vx / len) * PLAYER_SPEED;
    vy = (vy / len) * PLAYER_SPEED;
    if (vx !== 0) player.facingX = Math.sign(vx);
  }

  const nextX = player.x + vx * dt;
  const nextY = player.y + vy * dt;
  resolvePlayerCollisions(player, nextX, nextY, state);

  // Track nearest mirror for E / Space interaction
  let nearestIdx = -1;
  let nearestDist = INTERACT_RADIUS;
  mirrors.forEach((m, i) => {
    const d = Math.hypot(player.x - m.x, player.y - m.y);
    if (d <= nearestDist) {
      nearestDist = d;
      nearestIdx = i;
    }
  });
  state.nearestMirrorIndex = nearestIdx;
}

function createLevel(config) {
  return {
    ...config,
    init(state) {
      state.bounds = PLAY_BOUNDS;
      state.sun = { ...config.sun };
      state.mirrors = config.mirrors.map((m) => ({ ...m }));
      state.receptors = config.receptors.map((r) => ({
        ...r,
        lit: false,
        charge: 0,
        charged: false,
        track: r.track ? { from: { ...r.track.from }, to: { ...r.track.to } } : null,
        orbit: r.orbit ? { ...r.orbit } : null,
      }));
      state.arms = (config.arms || []).map((a) => ({
        ...a,
        subArm: a.subArm ? { ...a.subArm } : null,
      }));
      state.gears = (config.gears || []).map((gear) => ({ ...gear }));
      state.gearConnections = (config.gearConnections || []).map((link) => ({ ...link }));
      for (const gear of state.gears) {
        if (typeof gear.driverMirrorIndex === "number") {
          gear.inputAngle = state.mirrors[gear.driverMirrorIndex].angle;
        }
      }
      state.pillars = (config.pillars || []).map((p) => ({ ...p }));
      state.player = {
        x: config.playerStart ? config.playerStart.x : 110,
        y: config.playerStart ? config.playerStart.y : 270,
        radius: 12,
        facingX: 1,
        moving: false,
      };
      state.nearestMirrorIndex = -1;
      state.beamSegments = [];
      state.completed = false;
      state.failed = false;
      state.failReason = "";
      state.chargeSequenceIndex = 0;
      state.chargeSequenceTotal = (config.chargeSequence || []).length;
      state.timeRemaining = typeof config.timeLimit === "number" ? config.timeLimit : null;
      state.integrity = typeof config.integrity === "number" ? config.integrity : 100;
      state.hazardFlash = 0;
      state.objectives = {
        aligned: false,
        illuminated: false,
        charged: false,
      };
    },
    update(dt, state, engine) {
      if (state.failed) return;

      if (state.hazardFlash > 0) {
        state.hazardFlash = Math.max(0, state.hazardFlash - dt * 3);
      }

      const previousPlayer = { x: state.player.x, y: state.player.y };
      const previousHazards = state.pillars
        .filter((pillar) => pillar.isHazard)
        .map((hazard) => ({ hazard, x: hazard.x, y: hazard.y }));

      updateInterlockedGears(state.gears, state.gearConnections, state.mirrors);

      // Optional level-specific hazard updates (e.g., moving eclipse shutters)
      if (typeof config.updateHazards === "function") {
        config.updateHazards(dt, state);
      }

      updateOrreryArms(state.arms, dt, state);
      updateCollectors(state.receptors, dt);
      updatePlayer(dt, state, engine);

      for (const previous of previousHazards) {
        const hazard = previous.hazard;
        const touching = sweptCircleRectCollision(
          previousPlayer.x - previous.x,
          previousPlayer.y - previous.y,
          state.player.x - hazard.x,
          state.player.y - hazard.y,
          state.player.radius,
          { x: 0, y: 0, w: hazard.w, h: hazard.h }
        );
        if (touching && !state.completed) {
          state.hazardFlash = 1;
          state.integrity = Math.max(0, state.integrity - dt * (hazard.damagePerSecond || 38));
          if (state.integrity === 0) {
            state.failed = true;
            state.failReason = hazard.failReason || "SHUTTER CONTACT — INTEGRITY LOST";
          }
        }
      }

      state.beamSegments = traceBeam(
        state.sun,
        state.mirrors,
        state.receptors,
        state.pillars,
        state.bounds
      );
      if (typeof config.filterChargeTargets === "function") {
        config.filterChargeTargets(state);
      }

      const allCharged = updateChargedNodes(
        state.receptors,
        dt,
        config.chargeRate || 0.55,
        config.decayRate || 0.14
      );
      const objectivesComplete = typeof config.checkCompletion === "function"
        ? config.checkCompletion(state, allCharged, engine)
        : allCharged;
      const justCompleted = !state.completed && objectivesComplete;
      if (justCompleted) {
        state.completed = true;
        if (engine && !engine.awardedLevels.has(config.id)) {
          engine.awardedLevels.add(config.id);
          const timeBonus = state.timeRemaining ? Math.round(state.timeRemaining * 5) : 0;
          engine.addScore(500 + timeBonus);
          engine.unlockNextLevel();
        }
      }

      // Per-level timer & lose condition
      if (!state.completed && state.timeRemaining !== null) {
        state.timeRemaining = Math.max(0, state.timeRemaining - dt);
        if (state.timeRemaining === 0) {
          state.failed = true;
          state.failReason = "TIME EXPIRED";
        }
      }

      // Optional objective checks & bonus score rewards
      if (typeof config.checkObjectives === "function") {
        config.checkObjectives(state, engine);
      }

      updateGameplayStates(state, dt);
    },
    render(ctx, state, engine) {
      const {
        width,
        height,
        elapsed,
        bounds,
        sun,
        mirrors,
        receptors,
        arms,
        gears,
        gearConnections,
        pillars,
        beamSegments,
        player,
        nearestMirrorIndex,
      } = state;

      // 1. Twilight sky, stars & mountains
      drawBackground(ctx, width, height, elapsed);

      // 2. Clear pixel-art stone & brass play terrace
      drawTerrace(ctx, bounds);

      // 3. Moving collector tracks & epicycle orrery arms
      for (const r of receptors) drawCollectorTrack(ctx, r);
      for (const a of arms) drawOrreryArm(ctx, a);
      for (const link of gearConnections) {
        drawGearLink(ctx, gears[link.a], gears[link.b]);
      }
      for (const gear of gears) drawGear(ctx, gear);

      // 4. Light beam
      drawBeam(ctx, beamSegments, elapsed);

      // 5. Obstacle pillars
      for (const p of pillars) drawPillar(ctx, p);

      // 6. Target receptors / charged nodes
      for (const r of receptors) drawReceptor(ctx, r, elapsed);

      // 7. Interactive heliostat mirrors
      mirrors.forEach((m, i) => {
        const hovered =
          (engine && engine.pointer.hoveredMirrorIndex === i) || i === nearestMirrorIndex;
        drawMirror(ctx, m, hovered);
      });

      // 8. Central solar emitter
      drawSun(ctx, sun, elapsed);

      // 9. Controllable player avatar
      drawPlayer(ctx, player, elapsed, nearestMirrorIndex !== -1);

      // 10. Optional level-specific overlay (e.g., Level 1 guided tutorial)
      if (typeof config.renderOverlay === "function") {
        config.renderOverlay(ctx, state);
      }

      // 11. Top HUD header inside the sky band
      ctx.fillStyle = PALETTE.brassLight;
      ctx.font = "bold 18px monospace";
      ctx.textAlign = "left";
      ctx.fillText(`LEVEL ${config.id}: ${config.name.toUpperCase()}`, 60, 38);

      ctx.fillStyle = PALETTE.muted;
      ctx.font = "12px monospace";
      ctx.fillText("WASD/Arrows move · E/Space or Click/Right-Click/Wheel mirror · R reset · P pause", 60, 60);

      // Lose overlay if timer expired
      if (state.failed) {
        ctx.fillStyle = "rgba(11, 16, 32, 0.78)";
        ctx.fillRect(bounds.x, bounds.y, bounds.w, bounds.h);
        ctx.fillStyle = "#ff6b6b";
        ctx.font = "bold 28px monospace";
        ctx.textAlign = "center";
        ctx.fillText(state.failReason || "LEVEL FAILED", width / 2, bounds.y + bounds.h / 2 - 12);
        ctx.fillStyle = PALETTE.text;
        ctx.font = "14px monospace";
        ctx.fillText("Press R or click Reset to try again.", width / 2, bounds.y + bounds.h / 2 + 20);
      }

      // Charged node counter & completion badge
      const chargedCount = receptors.filter((r) => r.charged).length;
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(width - 250, 22, 190, 38);
      ctx.strokeStyle = state.failed
        ? "#ff6b6b"
        : state.completed
        ? PALETTE.receptorOn
        : PALETTE.brassMid;
      ctx.lineWidth = 2;
      ctx.strokeRect(width - 250, 22, 190, 38);
      ctx.fillStyle = state.failed
        ? "#ff6b6b"
        : state.completed
        ? PALETTE.receptorOn
        : PALETTE.brassLight;
      ctx.font = "bold 14px monospace";
      ctx.textAlign = "center";
      const timeText = state.timeRemaining !== null ? ` · ${Math.ceil(state.timeRemaining)}s` : "";
      ctx.fillText(
        state.failed
          ? "TIME UP"
          : state.completed
          ? "LEVEL COMPLETE!"
          : `NODES: ${chargedCount}/${receptors.length}${timeText}`,
        width - 155,
        46
      );
    },
  };
}

export const LEVELS = [
  createLevel({
    id: 1,
    name: "Tutorial Room",
    description: "Learn basic heliostat alignment and charge one moving collector.",
    sun: { x: 180, y: 280, angle: 0 },
    mirrors: [{ x: 460, y: 280, angle: 0 }],
    receptors: [
      {
        x: 460,
        y: 155,
        speed: 0.45,
        track: { from: { x: 420, y: 155 }, to: { x: 500, y: 155 } },
      },
    ],
    arms: [],
    pillars: [],
    chargeRate: 0.85,
    decayRate: 0.05,
    timeLimit: 90,
    checkObjectives(state, engine) {
      const m = state.mirrors[0];
      const r = state.receptors[0];
      if (!m || !r) return;
      if (!state.objectives.aligned && (m.angle === 135 || m.angle === 315)) {
        state.objectives.aligned = true;
        if (engine) engine.addScore(100);
      }
      if (!state.objectives.illuminated && r.lit) {
        state.objectives.illuminated = true;
        if (engine) engine.addScore(150);
      }
      if (!state.objectives.charged && r.charged) {
        state.objectives.charged = true;
      }
    },
    renderOverlay(ctx, state) {
      const m = state.mirrors[0];
      const r = state.receptors[0];
      if (!m || !r) return;

      // Subtle dashed aim guide from mirror up to the collector track
      if (!r.charged) {
        ctx.save();
        ctx.strokeStyle = "rgba(184, 242, 255, 0.35)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(m.x, m.y - 18);
        ctx.lineTo(m.x, r.y + 18);
        ctx.stroke();
        ctx.restore();
      }

      // Objective checklist panel inside top-left corner of the terrace
      const obj = state.objectives;
      const items = [
        [obj.aligned, "Align mirror to 135° (+100)"],
        [obj.illuminated, "Hit moving collector (+150)"],
        [obj.charged, "Charge to 100% (+500 + time)"],
      ];
      ctx.fillStyle = "rgba(11, 16, 32, 0.8)";
      ctx.fillRect(72, 96, 232, 68);
      ctx.strokeStyle = PALETTE.brassDark;
      ctx.lineWidth = 1;
      ctx.strokeRect(72, 96, 232, 68);
      ctx.font = "11px monospace";
      ctx.textAlign = "left";
      items.forEach(([done, label], i) => {
        ctx.fillStyle = done ? PALETTE.receptorOn : PALETTE.muted;
        ctx.fillText(`${done ? "[x]" : "[ ]"} ${label}`, 82, 114 + i * 18);
      });

      // Guided step prompt at the bottom of the terrace
      let tip = "";
      if (state.completed) {
        tip = "Level 1 Complete — Level 2 Unlocked! Press N or click Next.";
      } else if (r.lit) {
        tip = "Step 3/3: Beam locked! Hold steady while the collector charges.";
      } else if (m.angle === 135 || m.angle === 315) {
        tip = "Step 2/3: Great angle! Wait for the collector to pass through the beam.";
      } else {
        tip = `Step 1/3: Rotate the mirror (now ${m.angle}°) to 135° using Click or E/Space.`;
      }

      ctx.fillStyle = "rgba(11, 16, 32, 0.88)";
      ctx.fillRect(90, 412, 620, 32);
      ctx.strokeStyle = state.completed ? PALETTE.receptorOn : PALETTE.brassMid;
      ctx.lineWidth = 2;
      ctx.strokeRect(90, 412, 620, 32);

      ctx.fillStyle = state.completed ? PALETTE.receptorOn : PALETTE.brassLight;
      ctx.font = "bold 12px monospace";
      ctx.textAlign = "center";
      ctx.fillText(tip, 400, 432);
    },
  }),
  createLevel({
    id: 2,
    name: "Split Lane Orrery",
    description: "Charge both moving collectors along the split brass rails.",
    sun: { x: 150, y: 270, angle: 0 },
    mirrors: [
      { x: 260, y: 270, angle: 45 },
      { x: 260, y: 155, angle: 90 },
      { x: 260, y: 385, angle: 90 },
    ],
    receptors: [
      {
        x: 560,
        y: 155,
        speed: 0.75,
        track: { from: { x: 440, y: 155 }, to: { x: 660, y: 155 } },
      },
      {
        x: 560,
        y: 385,
        speed: 0.85,
        track: { from: { x: 440, y: 385 }, to: { x: 660, y: 385 } },
      },
    ],
    arms: [],
    pillars: [
      { x: 420, y: 246, w: 56, h: 48 },
      { x: 520, y: 246, w: 56, h: 48 },
      // Moving eclipse shutter (index 2)
      { x: 356, y: 120, w: 32, h: 72, isHazard: true, speed: 1.05, phase: 0 },
    ],
    chargeRate: 0.65,
    decayRate: 0.1,
    timeLimit: 75,
    updateHazards(dt, state) {
      const shutter = state.pillars[2];
      if (!shutter) return;
      shutter.phase = (shutter.phase || 0) + dt * shutter.speed;
      // Smoothly patrol vertically across the upper and lower beam lanes
      const wave = 0.5 - 0.5 * Math.cos(shutter.phase);
      shutter.y = 112 + wave * 240;
    },
    checkObjectives(state, engine) {
      const [upper, lower] = state.receptors;
      if (!upper || !lower) return;
      if (!state.objectives.upperCharged && upper.charged) {
        state.objectives.upperCharged = true;
        if (engine) engine.addScore(200);
      }
      if (!state.objectives.lowerCharged && lower.charged) {
        state.objectives.lowerCharged = true;
        if (engine) engine.addScore(200);
      }
    },
    renderOverlay(ctx, state) {
      const [upper, lower] = state.receptors;
      if (!upper || !lower) return;

      // Highlight the moving eclipse shutter hazard with warning border
      const shutter = state.pillars[2];
      if (shutter) {
        ctx.save();
        ctx.strokeStyle = state.hazardFlash > 0.1 ? "#ff6b6b" : "rgba(255, 138, 76, 0.8)";
        ctx.lineWidth = 2;
        ctx.strokeRect(shutter.x - 1, shutter.y - 1, shutter.w + 2, shutter.h + 2);
        ctx.restore();
      }

      // Brief red edge flash when touching the hazard
      if (state.hazardFlash > 0.05) {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 107, 107, ${state.hazardFlash * 0.65})`;
        ctx.lineWidth = 8;
        ctx.strokeRect(64, 88, 672, 364);
        ctx.restore();
      }

      // Integrity bar in top-right of the terrace
      if (!state.completed && state.integrity < 100) {
        ctx.fillStyle = "rgba(11, 16, 32, 0.85)";
        ctx.fillRect(584, 96, 144, 24);
        ctx.fillStyle = state.integrity < 35 ? "#ff6b6b" : "#f6cf65";
        ctx.fillRect(588, 102, Math.round(136 * (state.integrity / 100)), 12);
        ctx.strokeStyle = PALETTE.brassDark;
        ctx.strokeRect(584, 96, 144, 24);
      }

      // Objective checklist panel inside bottom-left corner of the terrace
      const items = [
        [!!upper.charged, "Charge Upper Rail (+200)"],
        [!!lower.charged, "Charge Lower Rail (+200)"],
        [!!state.completed, "Unlock Level 3 (+500 + time)"],
      ];
      ctx.fillStyle = "rgba(11, 16, 32, 0.82)";
      ctx.fillRect(72, 372, 214, 68);
      ctx.strokeStyle = PALETTE.brassDark;
      ctx.lineWidth = 1;
      ctx.strokeRect(72, 372, 214, 68);
      ctx.font = "11px monospace";
      ctx.textAlign = "left";
      items.forEach(([done, label], i) => {
        ctx.fillStyle = done ? PALETTE.receptorOn : PALETTE.muted;
        ctx.fillText(`${done ? "[x]" : "[ ]"} ${label}`, 82, 390 + i * 18);
      });

      // Guidance banner
      let tip = "Split Lane Rule: Charged nodes lock in! Charge one rail, then redirect the beam.";
      if (state.completed) {
        tip = "Level 2 Complete — Level 3 Unlocked! Press N or click Next.";
      } else if (upper.charged && !lower.charged) {
        tip = "Upper rail locked! Rotate the center mirror to direct the beam downward.";
      } else if (lower.charged && !upper.charged) {
        tip = "Lower rail locked! Rotate the center mirror to direct the beam upward.";
      }

      ctx.fillStyle = "rgba(11, 16, 32, 0.88)";
      ctx.fillRect(300, 412, 428, 32);
      ctx.strokeStyle = state.completed ? PALETTE.receptorOn : PALETTE.brassMid;
      ctx.lineWidth = 2;
      ctx.strokeRect(300, 412, 428, 32);
      ctx.fillStyle = state.completed ? PALETTE.receptorOn : PALETTE.brassLight;
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.fillText(tip, 514, 432);
    },
  }),
  createLevel({
    id: 3,
    name: "Retrograde Observatory",
    description: "Time adjustments around planetary arms that periodically reverse direction.",
    sun: { x: 150, y: 270, angle: 0 },
    mirrors: [
      { x: 380, y: 270, angle: 45 },
      { x: 580, y: 270, angle: 90 },
    ],
    arms: [
      {
        pivotX: 380,
        pivotY: 270,
        radius: 66,
        orbitAngle: 0,
        orbitSpeed: 0.72,
        retrograde: false,
        mirrorIndex: 0,
      },
    ],
    receptors: [
      { x: 610, y: 155 },
      {
        x: 585,
        y: 385,
        speed: 0.75,
        track: { from: { x: 480, y: 385 }, to: { x: 660, y: 385 } },
      },
    ],
    pillars: [{ x: 468, y: 246, w: 48, h: 48 }],
    chargeRate: 0.62,
    decayRate: 0.11,
    timeLimit: 75,
    updateHazards(dt, state) {
      const arm = state.arms[0];
      if (!arm) return;
      state.reverseTimer = (state.reverseTimer ?? 5.5) - dt;
      if (state.reverseTimer <= 0) {
        arm.retrograde = !arm.retrograde;
        state.reverseTimer = 5.5;
        state.feedbackText = arm.retrograde ? "RETROGRADE ↺" : "PROGRADE ↻";
        state.feedbackTimer = 1.4;
      }
    },
    checkObjectives(state, engine) {
      const [upper, lower] = state.receptors;
      if (!upper || !lower) return;
      if (!state.objectives.upperCharged && upper.charged) {
        state.objectives.upperCharged = true;
        if (engine) engine.addScore(250);
      }
      if (!state.objectives.lowerCharged && lower.charged) {
        state.objectives.lowerCharged = true;
        if (engine) engine.addScore(250);
      }
    },
    renderOverlay(ctx, state) {
      const arm = state.arms[0];
      const [upper, lower] = state.receptors;
      if (!arm || !upper || !lower) return;

      // Retrograde phase indicator badge inside top-left of terrace
      const isRetro = !!arm.retrograde;
      const countdown = Math.ceil(state.reverseTimer ?? 5.5);
      ctx.fillStyle = "rgba(11, 16, 32, 0.85)";
      ctx.fillRect(72, 96, 224, 30);
      ctx.strokeStyle = isRetro ? "#b79cff" : PALETTE.brassMid;
      ctx.lineWidth = 2;
      ctx.strokeRect(72, 96, 224, 30);
      ctx.fillStyle = isRetro ? "#e2d6ff" : PALETTE.brassLight;
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "left";
      ctx.fillText(
        `${isRetro ? "RETROGRADE ↺" : "PROGRADE ↻"}  ·  flip in ${countdown}s`,
        82,
        115
      );

      // Objective checklist panel inside bottom-left corner
      const items = [
        [!!upper.charged, "Upper Collector (+250)"],
        [!!lower.charged, "Lower Collector (+250)"],
        [!!state.completed, "Unlock Level 4 (+500 + time)"],
      ];
      ctx.fillStyle = "rgba(11, 16, 32, 0.82)";
      ctx.fillRect(72, 372, 224, 68);
      ctx.strokeStyle = PALETTE.brassDark;
      ctx.lineWidth = 1;
      ctx.strokeRect(72, 372, 224, 68);
      ctx.font = "11px monospace";
      items.forEach(([done, label], i) => {
        ctx.fillStyle = done ? PALETTE.receptorOn : PALETTE.muted;
        ctx.fillText(`${done ? "[x]" : "[ ]"} ${label}`, 82, 390 + i * 18);
      });
    },
  }),
  createLevel({
    id: 4,
    name: "Celestial Gear Chamber",
    description: "Drive the coupled gears to route light across three moving charge rails.",
    sun: { x: 130, y: 270, angle: 0 },
    mirrors: [
      { x: 620, y: 350, angle: 45 },
      { x: 270, y: 270, angle: 135 },
      { x: 270, y: 145, angle: 135 },
    ],
    gears: [
      { x: 620, y: 350, radius: 25, teeth: 40, angle: 45, driverMirrorIndex: 0 },
      { x: 475, y: 255, radius: 30, teeth: 80, angle: 135 },
      { x: 270, y: 145, radius: 34, teeth: 80, angle: 135, mirrorIndex: 2 },
    ],
    gearConnections: [
      { a: 0, b: 1 },
      { a: 1, b: 2 },
    ],
    receptors: [
      {
        x: 420,
        y: 145,
        speed: 0.16,
        track: { from: { x: 420, y: 145 }, to: { x: 660, y: 145 } },
      },
      {
        x: 340,
        y: 215,
        speed: 0.11,
        track: { from: { x: 340, y: 215 }, to: { x: 545, y: 420 } },
      },
      {
        x: 270,
        y: 330,
        speed: 0.28,
        track: { from: { x: 270, y: 330 }, to: { x: 270, y: 430 } },
      },
    ],
    playerStart: { x: 620, y: 300 },
    pillars: [
      { x: 450, y: 195, w: 42, h: 44 },
      { x: 390, y: 360, w: 42, h: 44 },
      {
        x: 330,
        y: 306,
        w: 40,
        h: 28,
        isHazard: true,
        speed: 0.72,
        damagePerSecond: 42,
      },
    ],
    integrity: 70,
    chargeRate: 0.72,
    decayRate: 0.22,
    timeLimit: 90,
    updateHazards(dt, state) {
      const shutter = state.pillars.find((pillar) => pillar.isHazard);
      if (!shutter) return;
      shutter.phase = (shutter.phase || 0) + dt * shutter.speed;
      const wave = 0.5 - 0.5 * Math.cos(shutter.phase);
      shutter.x = 330 + wave * 290;
    },
    checkObjectives(state, engine) {
      const labels = ["upperRail", "diagonalRail", "lowerRail"];
      state.receptors.forEach((node, i) => {
        const objective = labels[i];
        if (node.charged && !state.objectives[objective]) {
          state.objectives[objective] = true;
          if (engine) engine.addScore(200);
        }
      });
    },
    renderOverlay(ctx, state) {
      const outputGear = state.gears[2];
      if (!outputGear) return;
      const angle = ((outputGear.angle % 360) + 360) % 360;
      let route = "BETWEEN RAILS";
      if (Math.abs(angle - 135) < 8) route = "UPPER RAIL";
      else if (Math.abs(angle - 157.5) < 8) route = "DIAGONAL RAIL";
      else if (Math.abs(angle - 180) < 8) route = "LOWER RAIL";

      ctx.fillStyle = "rgba(11, 16, 32, 0.86)";
      ctx.fillRect(72, 96, 188, 78);
      ctx.strokeStyle = PALETTE.brassMid;
      ctx.lineWidth = 2;
      ctx.strokeRect(72, 96, 188, 78);
      ctx.fillStyle = PALETTE.brassLight;
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "left";
      ctx.fillText("CELESTIAL GEAR TRAIN", 82, 114);
      ctx.fillStyle = PALETTE.text;
      ctx.font = "10px monospace";
      ctx.fillText("Rotate the drive mirror +45°", 82, 134);
      ctx.fillText(`OUTPUT ${Math.round(angle)}° · ${route}`, 82, 154);

      const objectives = [
        ["upperRail", "Upper rail node"],
        ["diagonalRail", "Oblique rail node"],
        ["lowerRail", "Lower rail node"],
      ];
      ctx.fillStyle = "rgba(11, 16, 32, 0.86)";
      ctx.fillRect(72, 364, 188, 72);
      ctx.strokeStyle = PALETTE.brassDark;
      ctx.strokeRect(72, 364, 188, 72);
      ctx.font = "10px monospace";
      objectives.forEach(([key, label], i) => {
        ctx.fillStyle = state.objectives[key] ? PALETTE.receptorOn : PALETTE.muted;
        ctx.fillText(`${state.objectives[key] ? "[x]" : "[ ]"} ${label}`, 82, 382 + i * 18);
      });

      ctx.fillStyle = "rgba(11, 16, 32, 0.9)";
      ctx.fillRect(282, 412, 446, 32);
      ctx.strokeStyle = state.completed ? PALETTE.receptorOn : PALETTE.brassMid;
      ctx.strokeRect(282, 412, 446, 32);
      ctx.fillStyle = state.completed ? PALETTE.receptorOn : PALETTE.brassLight;
      ctx.textAlign = "center";
      ctx.font = "bold 10px monospace";
      ctx.fillText(
        "Click the drive mirror +45° per rail; time the shutter and avoid contact.",
        505,
        432
      );

      const shutter = state.pillars.find((pillar) => pillar.isHazard);
      if (shutter) {
        ctx.save();
        ctx.strokeStyle = state.hazardFlash > 0.1
          ? "#ff6b6b"
          : "rgba(255, 138, 76, 0.9)";
        ctx.lineWidth = 2;
        ctx.strokeRect(shutter.x - 2, shutter.y - 2, shutter.w + 4, shutter.h + 4);
        ctx.restore();
      }

      ctx.fillStyle = "rgba(11, 16, 32, 0.88)";
      ctx.fillRect(548, 72, 180, 26);
      ctx.fillStyle = state.integrity < 30 ? "#ff6b6b" : "#f6cf65";
      ctx.fillRect(552, 78, Math.round(132 * (state.integrity / 100)), 10);
      ctx.strokeStyle = PALETTE.brassDark;
      ctx.strokeRect(548, 72, 180, 26);
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = "left";
      ctx.font = "bold 9px monospace";
      ctx.fillText(`INTEGRITY ${Math.ceil(state.integrity)}%`, 554, 95);

      if (state.hazardFlash > 0.05) {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 107, 107, ${state.hazardFlash * 0.65})`;
        ctx.lineWidth = 8;
        ctx.strokeRect(64, 88, 672, 364);
        ctx.restore();
      }
    },
  }),
  createLevel({
    id: 5,
    name: "Grand Orrery",
    description: "Master a linked gear train, retrograde mirror arms, four moving collectors, and twin shutters.",
    sun: { x: 105, y: 270, angle: 0 },
    mirrors: [
      { x: 624, y: 336, angle: 45 },
      { x: 270, y: 270, angle: 135 },
      { x: 262, y: 145, angle: 135 },
    ],
    arms: [
      {
        pivotX: 270,
        pivotY: 270,
        radius: 8,
        orbitAngle: 0,
        orbitSpeed: 0.33,
        mirrorIndex: 1,
      },
      {
        pivotX: 270,
        pivotY: 145,
        radius: 8,
        orbitAngle: Math.PI,
        orbitSpeed: 0.33,
        retrograde: true,
        mirrorIndex: 2,
      },
      {
        pivotX: 610,
        pivotY: 320,
        radius: 14,
        orbitAngle: 0,
        orbitSpeed: 0.36,
        subArm: {
          radius: 16,
          orbitAngle: Math.PI / 2,
          orbitSpeed: 0.82,
          retrograde: true,
          mirrorIndex: 0,
        },
      },
    ],
    gears: [
      { x: 624, y: 336, radius: 24, teeth: 40, angle: 45, driverMirrorIndex: 0 },
      { x: 470, y: 250, radius: 29, teeth: 80, angle: 135 },
      { x: 270, y: 145, radius: 32, teeth: 80, angle: 135, mirrorIndex: 2 },
    ],
    gearConnections: [
      { a: 0, b: 1 },
      { a: 1, b: 2 },
    ],
    receptors: [
      {
        x: 420,
        y: 145,
        speed: 0.22,
        track: { from: { x: 420, y: 145 }, to: { x: 660, y: 145 } },
      },
      {
        x: 340,
        y: 215,
        speed: 0.18,
        track: { from: { x: 340, y: 215 }, to: { x: 535, y: 410 } },
      },
      {
        x: 260,
        y: 200,
        speed: 0.42,
        orbit: { x: 190, y: 270, radius: 70 },
      },
      {
        x: 270,
        y: 330,
        speed: 0.32,
        track: { from: { x: 270, y: 330 }, to: { x: 270, y: 430 } },
      },
    ],
    playerStart: { x: 620, y: 300 },
    pillars: [
      { x: 450, y: 195, w: 42, h: 44 },
      { x: 390, y: 360, w: 42, h: 44 },
      {
        x: 190,
        y: 200,
        w: 30,
        h: 20,
        isHazard: true,
        lane: "upper",
        speed: 0.48,
        damagePerSecond: 38,
      },
      {
        x: 330,
        y: 306,
        w: 40,
        h: 28,
        isHazard: true,
        lane: "diagonal",
        speed: 0.72,
        damagePerSecond: 48,
      },
    ],
    integrity: 55,
    chargeRate: 0.72,
    decayRate: 0.3,
    timeLimit: 125,
    chargeSequence: ["upperRail", "diagonalRail", "lowerRail", "orbitingNode"],
    updateHazards(dt, state) {
      for (const shutter of state.pillars.filter((pillar) => pillar.isHazard)) {
        shutter.phase = (shutter.phase || 0) + dt * shutter.speed;
        const wave = 0.5 - 0.5 * Math.cos(shutter.phase);
        if (shutter.lane === "upper") {
          shutter.x = 190 + wave * 250;
        } else {
          shutter.x = 330 + wave * 290;
        }
      }
    },
    filterChargeTargets(state) {
      const chargeOrder = config.chargeSequence;
      const nodeOrder = ["upperRail", "diagonalRail", "orbitingNode", "lowerRail"];
      const activeTarget = chargeOrder[state.chargeSequenceIndex];
      state.receptors.forEach((node, i) => {
        if (nodeOrder[i] !== activeTarget) node.lit = false;
      });
    },
    checkObjectives(state, engine) {
      const chargeOrder = config.chargeSequence;
      const nodeOrder = ["upperRail", "diagonalRail", "orbitingNode", "lowerRail"];
      const target = chargeOrder[state.chargeSequenceIndex];
      const targetIndex = nodeOrder.indexOf(target);
      if (targetIndex === -1 || !state.receptors[targetIndex].charged) return;

      state.objectives[target] = true;
      state.chargeSequenceIndex++;
      if (engine) engine.addScore(250 + (state.chargeSequenceIndex - 1) * 100);
    },
    checkCompletion(state, allCharged, engine) {
      const victory = allCharged && state.chargeSequenceIndex === config.chargeSequence.length;
      if (!victory) return false;
      if (!state.finalBonusAwarded) {
        state.finalBonusAwarded = true;
        state.finalVictory = true;
        if (engine) engine.addScore(state.integrity >= 35 ? 1000 : 400);
      }
      return true;
    },
    renderOverlay(ctx, state) {
      const outputGear = state.gears[2];
      if (!outputGear) return;
      const angle = ((outputGear.angle % 360) + 360) % 360;
      const routes = [
        [135, "UPPER RAIL"],
        [157.5, "DIAGONAL RAIL"],
        [180, "LOWER RAIL"],
        [202.5, "ORBITAL NODE"],
      ];
      const route = routes.find(([target]) => Math.abs(angle - target) < 8);

      ctx.fillStyle = "rgba(11, 16, 32, 0.88)";
      ctx.fillRect(72, 96, 210, 82);
      ctx.strokeStyle = PALETTE.brassMid;
      ctx.lineWidth = 2;
      ctx.strokeRect(72, 96, 210, 82);
      ctx.fillStyle = PALETTE.brassLight;
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "left";
      ctx.fillText("FINAL: GRAND ORRERY", 82, 114);
      ctx.fillStyle = PALETTE.text;
      ctx.font = "10px monospace";
      ctx.fillText("Drive mirror: +45° per route", 82, 134);
      ctx.fillText(`OUTPUT ${Math.round(angle)}° · ${route ? route[1] : "BETWEEN RAILS"}`, 82, 154);
      ctx.fillText(`CHARGE ORDER ${Math.min(state.chargeSequenceIndex + 1, 4)}/4`, 82, 170);

      const objectives = [
        ["upperRail", "Upper rail"],
        ["diagonalRail", "Diagonal rail"],
        ["orbitingNode", "Orbiting node"],
        ["lowerRail", "Lower rail"],
      ];
      ctx.fillStyle = "rgba(11, 16, 32, 0.88)";
      ctx.fillRect(72, 348, 210, 88);
      ctx.strokeStyle = PALETTE.brassDark;
      ctx.strokeRect(72, 348, 210, 88);
      ctx.font = "10px monospace";
      objectives.forEach(([key, label], i) => {
        ctx.fillStyle = state.objectives[key] ? PALETTE.receptorOn : PALETTE.muted;
        ctx.fillText(`${state.objectives[key] ? "[x]" : "[ ]"} ${label}`, 82, 367 + i * 17);
      });

      ctx.fillStyle = "rgba(11, 16, 32, 0.9)";
      ctx.fillRect(300, 412, 428, 32);
      ctx.strokeStyle = state.completed ? PALETTE.receptorOn : PALETTE.brassMid;
      ctx.strokeRect(300, 412, 428, 32);
      ctx.fillStyle = state.completed ? PALETTE.receptorOn : PALETTE.brassLight;
      ctx.textAlign = "center";
      ctx.font = "bold 10px monospace";
      ctx.fillText(
        state.finalVictory
          ? "GRAND ORRERY MASTERED — ALL FOUR NODES LOCKED"
          : "Charge upper → diagonal → lower → orbit; shutters interrupt beams.",
        514,
        432
      );

      for (const shutter of state.pillars.filter((pillar) => pillar.isHazard)) {
        ctx.save();
        ctx.strokeStyle = state.hazardFlash > 0.1
          ? "#ff6b6b"
          : "rgba(255, 138, 76, 0.9)";
        ctx.lineWidth = 2;
        ctx.strokeRect(shutter.x - 2, shutter.y - 2, shutter.w + 4, shutter.h + 4);
        ctx.restore();
      }

      ctx.fillStyle = "rgba(11, 16, 32, 0.88)";
      ctx.fillRect(548, 72, 180, 26);
      ctx.fillStyle = state.integrity < 25 ? "#ff6b6b" : "#f6cf65";
      ctx.fillRect(552, 78, Math.round(132 * (state.integrity / 100)), 10);
      ctx.strokeStyle = PALETTE.brassDark;
      ctx.strokeRect(548, 72, 180, 26);
      ctx.fillStyle = PALETTE.text;
      ctx.textAlign = "left";
      ctx.font = "bold 9px monospace";
      ctx.fillText(`INTEGRITY ${Math.ceil(state.integrity)}%`, 554, 95);

      if (state.hazardFlash > 0.05) {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 107, 107, ${state.hazardFlash * 0.65})`;
        ctx.lineWidth = 8;
        ctx.strokeRect(64, 88, 672, 364);
        ctx.restore();
      }
    },
  }),
];
