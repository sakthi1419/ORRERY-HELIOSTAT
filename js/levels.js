import {
  drawBackground,
  drawTerrace,
  drawSun,
  drawPillar,
  drawReceptor,
  drawMirror,
  drawBeam,
  drawPlayer,
  traceBeam,
  PALETTE,
} from "./pixelArt.js";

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
      state.receptors = config.receptors.map((r) => ({ ...r, lit: false }));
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
      updatePlayer(dt, state, engine);
      state.beamSegments = traceBeam(
        state.sun,
        state.mirrors,
        state.receptors,
        state.pillars,
        state.bounds
      );
      state.completed =
        state.receptors.length > 0 && state.receptors.every((r) => r.lit);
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
        pillars,
        beamSegments,
        player,
        nearestMirrorIndex,
      } = state;

      // 1. Twilight sky, stars & mountains
      drawBackground(ctx, width, height, elapsed);

      // 2. Clear pixel-art stone & brass play terrace
      drawTerrace(ctx, bounds);

      // 3. Light beam
      drawBeam(ctx, beamSegments);

      // 4. Obstacle pillars
      for (const p of pillars) drawPillar(ctx, p);

      // 5. Target receptors
      for (const r of receptors) drawReceptor(ctx, r, elapsed);

      // 6. Interactive heliostat mirrors
      mirrors.forEach((m, i) => {
        const hovered =
          (engine && engine.pointer.hoveredMirrorIndex === i) || i === nearestMirrorIndex;
        drawMirror(ctx, m, hovered);
      });

      // 7. Central solar emitter
      drawSun(ctx, sun, elapsed);

      // 8. Controllable player avatar
      drawPlayer(ctx, player, elapsed, nearestMirrorIndex !== -1);

      // 9. Top HUD header inside the sky band
      ctx.fillStyle = PALETTE.brassLight;
      ctx.font = "bold 18px monospace";
      ctx.textAlign = "left";
      ctx.fillText(`LEVEL ${config.id}: ${config.name.toUpperCase()}`, 60, 38);

      ctx.fillStyle = PALETTE.muted;
      ctx.font = "12px monospace";
      ctx.fillText("WASD/Arrows move · E/Space or Click/Right-Click/Wheel mirror · R reset · P pause", 60, 60);

      // Completion badge
      if (state.completed) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.fillRect(width - 250, 22, 190, 38);
        ctx.strokeStyle = PALETTE.receptorOn;
        ctx.lineWidth = 2;
        ctx.strokeRect(width - 250, 22, 190, 38);
        ctx.fillStyle = PALETTE.receptorOn;
        ctx.font = "bold 14px monospace";
        ctx.textAlign = "center";
        ctx.fillText("RECEPTOR ALIGNED!", width - 155, 46);
      }
    },
  };
}

export const LEVELS = [
  createLevel({
    id: 1,
    name: "First Light",
    description: "Rotate the mirror to guide the solar beam into the receptor.",
    sun: { x: 180, y: 270, angle: 0 },
    mirrors: [{ x: 460, y: 270, angle: 0 }],
    receptors: [{ x: 460, y: 150 }],
    pillars: [],
  }),
  createLevel({
    id: 2,
    name: "Twin Orbits",
    description: "Bounce the beam around the central brass pillar.",
    sun: { x: 160, y: 340, angle: 0 },
    mirrors: [
      { x: 420, y: 340, angle: 90 },
      { x: 420, y: 170, angle: 0 },
    ],
    receptors: [{ x: 640, y: 170 }],
    pillars: [{ x: 300, y: 200, w: 48, h: 48 }],
  }),
  createLevel({
    id: 3,
    name: "Solstice Drift",
    description: "Route sunlight through three heliostat mirrors.",
    sun: { x: 150, y: 170, angle: 0 },
    mirrors: [
      { x: 340, y: 170, angle: 0 },
      { x: 340, y: 360, angle: 90 },
      { x: 610, y: 360, angle: 0 },
    ],
    receptors: [{ x: 610, y: 170 }],
    pillars: [
      { x: 455, y: 230, w: 52, h: 52 },
    ],
  }),
  createLevel({
    id: 4,
    name: "Eclipse Relay",
    description: "Navigate twin shadow blocks across the observatory.",
    sun: { x: 160, y: 270, angle: 0 },
    mirrors: [
      { x: 280, y: 270, angle: 0 },
      { x: 280, y: 140, angle: 90 },
      { x: 600, y: 140, angle: 0 },
      { x: 600, y: 370, angle: 90 },
    ],
    receptors: [{ x: 440, y: 370 }],
    pillars: [
      { x: 410, y: 230, w: 44, h: 72 },
      { x: 510, y: 230, w: 44, h: 72 },
    ],
  }),
  createLevel({
    id: 5,
    name: "Aphelion Array",
    description: "Align the full grand array around the central core.",
    sun: { x: 400, y: 270, angle: 0 },
    mirrors: [
      { x: 620, y: 270, angle: 0 },
      { x: 620, y: 140, angle: 90 },
      { x: 180, y: 140, angle: 0 },
      { x: 180, y: 390, angle: 90 },
    ],
    receptors: [{ x: 420, y: 390 }],
    pillars: [
      { x: 300, y: 240, w: 48, h: 48 },
      { x: 490, y: 240, w: 48, h: 48 },
    ],
  }),
];
