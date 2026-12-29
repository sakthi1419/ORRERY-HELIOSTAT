import {
  drawBackground,
  drawTerrace,
  drawSun,
  drawPillar,
  drawReceptor,
  drawMirror,
  drawBeam,
  traceBeam,
  PALETTE,
} from "./pixelArt.js";

const PLAY_BOUNDS = { x: 60, y: 84, w: 680, h: 372 };

function createLevel(config) {
  return {
    ...config,
    init(state) {
      state.bounds = PLAY_BOUNDS;
      state.sun = { ...config.sun };
      state.mirrors = config.mirrors.map((m) => ({ ...m }));
      state.receptors = config.receptors.map((r) => ({ ...r, lit: false }));
      state.pillars = (config.pillars || []).map((p) => ({ ...p }));
      state.beamSegments = [];
      state.completed = false;
    },
    update(_dt, state) {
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
      const { width, height, elapsed, bounds, sun, mirrors, receptors, pillars, beamSegments } = state;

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
        const hovered = engine && engine.pointer.hoveredMirrorIndex === i;
        drawMirror(ctx, m, hovered);
      });

      // 7. Central solar emitter
      drawSun(ctx, sun, elapsed);

      // 8. Top HUD header inside the sky band
      ctx.fillStyle = PALETTE.brassLight;
      ctx.font = "bold 18px monospace";
      ctx.textAlign = "left";
      ctx.fillText(`LEVEL ${config.id}: ${config.name.toUpperCase()}`, 60, 38);

      ctx.fillStyle = PALETTE.muted;
      ctx.font = "13px monospace";
      ctx.fillText("Click mirrors to rotate 45° and energize the receptor.", 60, 60);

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
