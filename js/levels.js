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
  drawCollectorTrack,
  traceBeam,
  PALETTE,
} from "./pixelArt.js";
import {
  updateOrreryArms,
  updateCollectors,
  updateChargedNodes,
} from "./mechanics.js";
import {
  resolvePlayerCollisions,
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
      state.pillars = (config.pillars || []).map((p) => ({ ...p }));
      state.player = {
        x: config.playerStart ? config.playerStart.x : 110,
        y: config.playerStart ? config.playerStart.y : 270,
        facingX: 1,
        moving: false,
      };
      state.nearestMirrorIndex = -1;
      state.beamSegments = [];
      state.completed = false;
    },
    update(dt, state, engine) {
      updateOrreryArms(state.arms, dt, state);
      updateCollectors(state.receptors, dt);
      updatePlayer(dt, state, engine);
      state.beamSegments = traceBeam(
        state.sun,
        state.mirrors,
        state.receptors,
        state.pillars,
        state.bounds
      );
      state.completed = updateChargedNodes(
        state.receptors,
        dt,
        config.chargeRate || 0.55,
        config.decayRate || 0.14
      );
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

      // 4. Light beam
      drawBeam(ctx, beamSegments);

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

      // Charged node counter & completion badge
      const chargedCount = receptors.filter((r) => r.charged).length;
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(width - 250, 22, 190, 38);
      ctx.strokeStyle = state.completed ? PALETTE.receptorOn : PALETTE.brassMid;
      ctx.lineWidth = 2;
      ctx.strokeRect(width - 250, 22, 190, 38);
      ctx.fillStyle = state.completed ? PALETTE.receptorOn : PALETTE.brassLight;
      ctx.font = "bold 14px monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        state.completed ? "ARRAY CHARGED!" : `NODES: ${chargedCount} / ${receptors.length}`,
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

      // Guided step prompt at the bottom of the terrace
      let tip = "";
      if (state.completed) {
        tip = "Well done! Press N or click Next to continue to Level 2.";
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
    name: "Moving Collector",
    description: "Intercept the patrolling light collector to charge it.",
    sun: { x: 160, y: 340, angle: 0 },
    mirrors: [
      { x: 420, y: 340, angle: 90 },
      { x: 420, y: 170, angle: 0 },
    ],
    receptors: [
      {
        x: 620,
        y: 170,
        speed: 1.1,
        track: { from: { x: 540, y: 170 }, to: { x: 670, y: 170 } },
      },
    ],
    arms: [],
    pillars: [{ x: 290, y: 205, w: 48, h: 48 }],
  }),
  createLevel({
    id: 3,
    name: "Epicycle Arm",
    description: "Rotate the mirror riding on the rotating brass orrery arm.",
    sun: { x: 150, y: 270, angle: 0 },
    mirrors: [
      { x: 380, y: 270, angle: 45 },
      { x: 580, y: 270, angle: 90 },
    ],
    arms: [
      {
        pivotX: 380,
        pivotY: 270,
        radius: 64,
        orbitAngle: 0,
        orbitSpeed: 0.7,
        mirrorIndex: 0,
      },
    ],
    receptors: [{ x: 580, y: 150 }],
    pillars: [{ x: 470, y: 320, w: 48, h: 48 }],
  }),
  createLevel({
    id: 4,
    name: "Retrograde Pair",
    description: "Counter-rotating planetary arm sweeps the mirror through the beam.",
    sun: { x: 160, y: 270, angle: 0 },
    mirrors: [
      { x: 360, y: 270, angle: 45 },
      { x: 600, y: 160, angle: 0 },
    ],
    arms: [
      {
        pivotX: 380,
        pivotY: 270,
        radius: 56,
        orbitAngle: 0,
        orbitSpeed: 0.65,
        subArm: {
          radius: 34,
          orbitAngle: Math.PI / 2,
          orbitSpeed: 1.15,
          retrograde: true,
          mirrorIndex: 0,
        },
      },
    ],
    receptors: [
      { x: 600, y: 370 },
      { x: 380, y: 130, speed: 0.9, orbit: { x: 380, y: 270, radius: 130 } },
    ],
    pillars: [{ x: 485, y: 235, w: 44, h: 72 }],
  }),
  createLevel({
    id: 5,
    name: "Aphelion Array",
    description: "Charge both moving collectors with dual epicycle and retrograde arms.",
    sun: { x: 400, y: 270, angle: 0 },
    mirrors: [
      { x: 560, y: 270, angle: 45 },
      { x: 240, y: 270, angle: 135 },
    ],
    arms: [
      {
        pivotX: 540,
        pivotY: 270,
        radius: 52,
        orbitAngle: 0,
        orbitSpeed: 0.6,
        subArm: {
          radius: 30,
          orbitAngle: 0,
          orbitSpeed: 1.1,
          retrograde: true,
          mirrorIndex: 0,
        },
      },
      {
        pivotX: 240,
        pivotY: 270,
        radius: 50,
        orbitAngle: Math.PI,
        orbitSpeed: 0.75,
        retrograde: true,
        mirrorIndex: 1,
      },
    ],
    receptors: [
      {
        x: 620,
        y: 145,
        speed: 1.0,
        track: { from: { x: 520, y: 145 }, to: { x: 670, y: 145 } },
      },
      {
        x: 180,
        y: 395,
        speed: 1.0,
        track: { from: { x: 120, y: 395 }, to: { x: 300, y: 395 } },
      },
    ],
    pillars: [
      { x: 315, y: 145, w: 44, h: 44 },
      { x: 440, y: 360, w: 44, h: 44 },
    ],
  }),
];
