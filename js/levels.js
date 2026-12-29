/**
 * Shared placeholder renderer for each level so the 800x500 canvas
 * and reusable game loop can be verified immediately.
 */
function renderOrbitScene(ctx, state, level) {
  const { width, height, elapsed } = state;
  const cx = width / 2;
  const cy = height / 2;

  // Background
  ctx.fillStyle = "#070b17";
  ctx.fillRect(0, 0, width, height);

  // Subtle grid
  ctx.strokeStyle = "rgba(147, 161, 199, 0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += 50) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += 50) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Orbit rings
  for (let i = 1; i <= level.rings; i++) {
    const r = i * 48;
    ctx.strokeStyle = "rgba(244, 185, 66, 0.2)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    const angle = elapsed * (level.speed / i) + i * 1.3;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;

    ctx.fillStyle = level.accent;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Central sun
  ctx.fillStyle = "#f4b942";
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.fill();

  // Level info overlay
  ctx.fillStyle = "#e6ecff";
  ctx.font = "bold 20px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`Level ${level.id}: ${level.name}`, 24, 38);

  ctx.fillStyle = "#93a1c7";
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillText(level.description, 24, 62);
}

function createLevel(config) {
  return {
    ...config,
    init(state) {
      state.angle = 0;
    },
    update(dt, state) {
      state.angle += dt * config.speed;
    },
    render(ctx, state) {
      renderOrbitScene(ctx, state, config);
    },
  };
}

export const LEVELS = [
  createLevel({
    id: 1,
    name: "First Light",
    description: "Align the inner mirror with the solar axis.",
    rings: 1,
    speed: 0.9,
    accent: "#6ec1ff",
  }),
  createLevel({
    id: 2,
    name: "Twin Orbits",
    description: "Synchronize two concentric heliostat rings.",
    rings: 2,
    speed: 1.1,
    accent: "#7de2b8",
  }),
  createLevel({
    id: 3,
    name: "Solstice Drift",
    description: "Balance three orbital reflectors in phase.",
    rings: 3,
    speed: 1.3,
    accent: "#f7a8b8",
  }),
  createLevel({
    id: 4,
    name: "Eclipse Relay",
    description: "Maintain beam continuity across four rings.",
    rings: 4,
    speed: 1.5,
    accent: "#c49bff",
  }),
  createLevel({
    id: 5,
    name: "Aphelion Array",
    description: "Harmonic alignment of the full five-ring orrery.",
    rings: 4,
    speed: 1.9,
    accent: "#ffd166",
  }),
];
