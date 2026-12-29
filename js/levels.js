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

  const nextX = Math.max(bounds.x + 18, Math.min(bounds.x + bounds.w - 18, player.x + vx * dt));
  const nextY = Math.max(bounds.y + 22, Math.min(bounds.y + bounds.h - 18, player.y + vy * dt));

  const collides = (px, py) =>
    pillars.some(
      (p) => px + 10 > p.x && px - 10 < p.x + p.w && py + 10 > p.y && py - 8 < p.y + p.h
    );

  if (!collides(nextX, player.y)) player.x = nextX;
  if (!collides(player.x, nextY)) player.y = nextY;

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
      state.completed = updateChargedNodes(state.receptors, dt);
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

      // 10. Top HUD header inside the sky band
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
    name: "First Light",
    description: "Align the mirror to charge the solar node.",
    sun: { x: 180, y: 270, angle: 0 },
    mirrors: [{ x: 460, y: 270, angle: 0 }],
    receptors: [{ x: 460, y: 150 }],
    arms: [],
    pillars: [],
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
