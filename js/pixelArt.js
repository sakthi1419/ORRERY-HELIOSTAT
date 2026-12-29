// Crisp 2D pixel-art rendering utilities for Orrey Heliostat (800x500 logical canvas)

const PIXEL = 2; // Base pixel scale for retro crispness

export const PALETTE = {
  skyTop: "#090e1f",
  skyMid: "#131c36",
  skyLow: "#1e294a",
  horizon: "#2b355c",
  star: "#fff3c4",
  starDim: "#9bb1e0",
  mountain: "#10172b",
  stoneDark: "#1c2233",
  stoneMid: "#293247",
  stoneLight: "#3b4761",
  tileEdge: "#151a28",
  brassDark: "#7a521b",
  brassMid: "#c98f2e",
  brassLight: "#f6cf65",
  glassDark: "#24668a",
  glassMid: "#53b8d9",
  glassLight: "#b8f2ff",
  sunCore: "#fff7c2",
  sunMid: "#f6c945",
  sunOuter: "#d97a1f",
  beamCore: "#fff7c2",
  beamGlow: "rgba(246, 201, 69, 0.35)",
  receptorOff: "#3a455e",
  receptorOn: "#6cf0a6",
  receptorGlow: "rgba(108, 240, 166, 0.35)",
  text: "#eef3ff",
  muted: "#9aa8cc",
};

// Fixed decorative starfield
const STARS = Array.from({ length: 58 }, (_, i) => ({
  x: Math.floor(((i * 137.5) % 790) / PIXEL) * PIXEL + 4,
  y: Math.floor(((i * 73.3) % 130) / PIXEL) * PIXEL + 6,
  size: i % 5 === 0 ? 4 : 2,
  phase: i * 0.7,
}));

export function snap(v) {
  return Math.round(v / PIXEL) * PIXEL;
}

export function drawPixelRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(snap(x), snap(y), snap(w), snap(h));
}

export function drawBackground(ctx, width, height, elapsed) {
  // Banded twilight sky
  const bandH = height / 4;
  drawPixelRect(ctx, 0, 0, width, bandH, PALETTE.skyTop);
  drawPixelRect(ctx, 0, bandH, width, bandH, PALETTE.skyMid);
  drawPixelRect(ctx, 0, bandH * 2, width, bandH, PALETTE.skyLow);
  drawPixelRect(ctx, 0, bandH * 3, width, bandH + 4, PALETTE.horizon);

  // Twinkling pixel stars
  for (const s of STARS) {
    const twinkle = Math.sin(elapsed * 2.2 + s.phase);
    const color = twinkle > 0.25 ? PALETTE.star : PALETTE.starDim;
    drawPixelRect(ctx, s.x, s.y, s.size, s.size, color);
  }

  // Distant observatory mountain ridge
  ctx.fillStyle = PALETTE.mountain;
  for (let x = 0; x < width; x += 20) {
    const ridgeH = 26 + Math.floor((Math.sin(x * 0.015) + Math.cos(x * 0.032)) * 14);
    ctx.fillRect(x, 128 - ridgeH, 20, ridgeH + 60);
  }
}

export function drawTerrace(ctx, bounds) {
  const { x, y, w, h } = bounds;

  // Drop shadow beneath platform
  drawPixelRect(ctx, x + 6, y + 8, w, h, "#0b0f1c");

  // Outer brass frame
  drawPixelRect(ctx, x - 6, y - 6, w + 12, h + 12, PALETTE.brassDark);
  drawPixelRect(ctx, x - 4, y - 4, w + 8, h + 8, PALETTE.brassMid);
  drawPixelRect(ctx, x - 2, y - 2, w + 4, h + 4, PALETTE.brassLight);

  // Stone terrace base
  drawPixelRect(ctx, x, y, w, h, PALETTE.stoneDark);

  // Checkerboard pixel stone tiles
  const tile = 32;
  for (let ty = 0; ty < h; ty += tile) {
    for (let tx = 0; tx < w; tx += tile) {
      const even = ((tx / tile) + (ty / tile)) % 2 === 0;
      const cw = Math.min(tile, w - tx);
      const ch = Math.min(tile, h - ty);
      drawPixelRect(ctx, x + tx, y + ty, cw, ch, even ? PALETTE.stoneMid : PALETTE.stoneDark);
      // Subtle top-left bevel
      drawPixelRect(ctx, x + tx, y + ty, cw, 2, PALETTE.stoneLight);
      drawPixelRect(ctx, x + tx, y + ty, 2, ch, PALETTE.tileEdge);
    }
  }

  // Inscribed brass orrery ring inside the play area
  const cx = x + w / 2;
  const cy = y + h / 2;
  drawPixelCircleOutline(ctx, cx, cy, 128, PALETTE.brassDark, 4);
  drawPixelCircleOutline(ctx, cx, cy, 126, PALETTE.brassMid, 2);

  // Corner brass pylons
  const corners = [
    [x - 8, y - 8],
    [x + w - 8, y - 8],
    [x - 8, y + h - 8],
    [x + w - 8, y + h - 8],
  ];
  for (const [px, py] of corners) {
    drawPixelRect(ctx, px, py, 16, 16, PALETTE.brassDark);
    drawPixelRect(ctx, px + 2, py + 2, 12, 12, PALETTE.brassMid);
    drawPixelRect(ctx, px + 4, py + 4, 8, 8, PALETTE.brassLight);
    drawPixelRect(ctx, px + 6, py + 6, 4, 4, PALETTE.sunCore);
  }
}

export function drawPixelCircleOutline(ctx, cx, cy, radius, color, size = 2) {
  ctx.fillStyle = color;
  const steps = Math.floor(radius * 2.2);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const px = snap(cx + Math.cos(a) * radius);
    const py = snap(cy + Math.sin(a) * radius);
    ctx.fillRect(px, py, size, size);
  }
}

export function drawSun(ctx, sun, elapsed) {
  const pulse = Math.sin(elapsed * 4) * 2;
  const { x, y } = sun;

  // Outer pixel halo
  drawPixelRect(ctx, x - 20 - pulse, y - 20 - pulse, 40 + pulse * 2, 40 + pulse * 2, "rgba(246, 201, 69, 0.16)");
  // Pedestal base
  drawPixelRect(ctx, x - 16, y - 16, 32, 32, PALETTE.brassDark);
  drawPixelRect(ctx, x - 14, y - 14, 28, 28, PALETTE.sunOuter);
  drawPixelRect(ctx, x - 10, y - 10, 20, 20, PALETTE.sunMid);
  drawPixelRect(ctx, x - 6, y - 6, 12, 12, PALETTE.sunCore);
}

export function drawPillar(ctx, pillar) {
  const { x, y, w, h } = pillar;
  // Shadow
  drawPixelRect(ctx, x + 4, y + 6, w, h, "rgba(0,0,0,0.45)");
  // Pillar body
  drawPixelRect(ctx, x, y, w, h, PALETTE.brassDark);
  drawPixelRect(ctx, x + 2, y + 2, w - 4, h - 4, PALETTE.stoneLight);
  drawPixelRect(ctx, x + 6, y + 6, w - 12, h - 12, PALETTE.stoneDark);
  // Top cap rivet
  drawPixelRect(ctx, x + w / 2 - 4, y + h / 2 - 4, 8, 8, PALETTE.brassMid);
}

export function drawReceptor(ctx, r, elapsed) {
  const { x, y, lit } = r;
  if (lit) {
    const pulse = Math.sin(elapsed * 6) * 2;
    drawPixelRect(ctx, x - 20 - pulse, y - 20 - pulse, 40 + pulse * 2, 40 + pulse * 2, PALETTE.receptorGlow);
  }
  // Outer brass socket
  drawPixelRect(ctx, x - 14, y - 14, 28, 28, PALETTE.brassDark);
  drawPixelRect(ctx, x - 12, y - 12, 24, 24, PALETTE.brassMid);
  // Inner crystal
  drawPixelRect(ctx, x - 8, y - 8, 16, 16, lit ? PALETTE.receptorOn : PALETTE.receptorOff);
  if (lit) {
    drawPixelRect(ctx, x - 4, y - 4, 8, 8, "#ffffff");
  } else {
    drawPixelRect(ctx, x - 4, y - 4, 4, 4, "#5c6c91");
  }
}

export function drawMirror(ctx, m, hovered) {
  const { x, y, angle } = m;
  ctx.save();
  ctx.translate(snap(x), snap(y));

  // Hover highlight ring
  if (hovered) {
    drawPixelRect(ctx, -20, -20, 40, 40, "rgba(184, 242, 255, 0.25)");
    drawPixelRect(ctx, -18, -18, 36, 2, PALETTE.glassLight);
    drawPixelRect(ctx, -18, 16, 36, 2, PALETTE.glassLight);
    drawPixelRect(ctx, -18, -18, 2, 36, PALETTE.glassLight);
    drawPixelRect(ctx, 16, -18, 2, 36, PALETTE.glassLight);
  }

  // Base pedestal
  drawPixelRect(ctx, -12, -12, 24, 24, PALETTE.brassDark);
  drawPixelRect(ctx, -10, -10, 20, 20, PALETTE.stoneMid);

  // Rotate mirror blade
  ctx.rotate((angle * Math.PI) / 180);
  // Brass backing
  drawPixelRect(ctx, -16, -6, 32, 12, PALETTE.brassDark);
  drawPixelRect(ctx, -14, -4, 28, 8, PALETTE.brassMid);
  // Reflective glass face
  drawPixelRect(ctx, -12, -4, 24, 4, PALETTE.glassMid);
  drawPixelRect(ctx, -8, -4, 16, 2, PALETTE.glassLight);

  ctx.restore();
}

export function drawBeam(ctx, segments) {
  ctx.save();
  ctx.lineCap = "square";
  // Outer glow
  ctx.strokeStyle = PALETTE.beamGlow;
  ctx.lineWidth = 10;
  for (const seg of segments) {
    ctx.beginPath();
    ctx.moveTo(snap(seg.x1), snap(seg.y1));
    ctx.lineTo(snap(seg.x2), snap(seg.y2));
    ctx.stroke();
  }
  // Core beam
  ctx.strokeStyle = PALETTE.beamCore;
  ctx.lineWidth = 4;
  for (const seg of segments) {
    ctx.beginPath();
    ctx.moveTo(snap(seg.x1), snap(seg.y1));
    ctx.lineTo(snap(seg.x2), snap(seg.y2));
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPlayer(ctx, player, elapsed, nearMirror = false) {
  const { x, y, moving, facingX } = player;
  const bob = moving ? Math.sin(elapsed * 14) * 2 : 0;
  const sx = snap(x);
  const sy = snap(y + bob);

  // Ground shadow
  drawPixelRect(ctx, x - 10, y + 10, 20, 6, "rgba(0, 0, 0, 0.45)");

  // Boots
  const stride = moving ? Math.sin(elapsed * 14) * 3 : 0;
  drawPixelRect(ctx, sx - 6, sy + 6 + stride, 5, 6, "#1f2433");
  drawPixelRect(ctx, sx + 1, sy + 6 - stride, 5, 6, "#1f2433");

  // Observatory coat / tunic
  drawPixelRect(ctx, sx - 8, sy - 6, 16, 14, "#2c4a75");
  drawPixelRect(ctx, sx - 6, sy - 4, 12, 10, "#3e68a3");
  // Brass belt
  drawPixelRect(ctx, sx - 8, sy + 2, 16, 3, PALETTE.brassMid);
  drawPixelRect(ctx, sx - 2, sy + 2, 4, 3, PALETTE.brassLight);

  // Head & helmet
  drawPixelRect(ctx, sx - 7, sy - 18, 14, 12, "#f0cfa0");
  // Brass observatory cap
  drawPixelRect(ctx, sx - 8, sy - 20, 16, 6, PALETTE.brassDark);
  drawPixelRect(ctx, sx - 6, sy - 18, 12, 4, PALETTE.brassMid);

  // Eyes / goggles oriented by facing direction
  const eyeOffset = facingX < 0 ? -3 : 1;
  drawPixelRect(ctx, sx + eyeOffset, sy - 13, 4, 4, "#53b8d9");
  drawPixelRect(ctx, sx + eyeOffset + 1, sy - 12, 2, 2, "#e8fbff");

  // Interaction prompt when near a mirror
  if (nearMirror) {
    drawPixelRect(ctx, sx - 12, sy - 38, 24, 14, "rgba(15, 23, 42, 0.9)");
    drawPixelRect(ctx, sx - 12, sy - 38, 24, 2, PALETTE.glassLight);
    ctx.fillStyle = PALETTE.glassLight;
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "center";
    ctx.fillText("E", sx, sy - 28);
  }
}

// Simple ray-casting step to trace the sun beam across mirrors, pillars, and receptors
export function traceBeam(sun, mirrors, receptors, pillars, bounds) {
  const segments = [];
  for (const r of receptors) r.lit = false;

  const maxBounces = 8;
  let ox = sun.x;
  let oy = sun.y;
  let dx = Math.cos((sun.angle * Math.PI) / 180);
  let dy = Math.sin((sun.angle * Math.PI) / 180);

  const step = 4;
  const maxDist = 900;

  for (let bounce = 0; bounce < maxBounces; bounce++) {
    let px = ox + dx * 18;
    let py = oy + dy * 18;
    let hit = false;

    for (let d = 0; d < maxDist; d += step) {
      px += dx * step;
      py += dy * step;

      // Play area bounds
      if (px <= bounds.x || px >= bounds.x + bounds.w || py <= bounds.y || py >= bounds.y + bounds.h) {
        segments.push({ x1: ox, y1: oy, x2: px, y2: py });
        hit = true;
        break;
      }

      // Check pillars
      const hitPillar = pillars.find(
        (p) => px >= p.x && px <= p.x + p.w && py >= p.y && py <= p.y + p.h
      );
      if (hitPillar) {
        segments.push({ x1: ox, y1: oy, x2: px, y2: py });
        hit = true;
        break;
      }

      // Check receptors
      const hitReceptor = receptors.find(
        (r) => Math.hypot(px - r.x, py - r.y) <= 14
      );
      if (hitReceptor) {
        hitReceptor.lit = true;
        segments.push({ x1: ox, y1: oy, x2: hitReceptor.x, y2: hitReceptor.y });
        hit = true;
        break;
      }

      // Check mirrors (skip the mirror we just bounced from on step 0)
      if (d > 20) {
        const hitMirror = mirrors.find((m) => Math.hypot(px - m.x, py - m.y) <= 16);
        if (hitMirror) {
          segments.push({ x1: ox, y1: oy, x2: hitMirror.x, y2: hitMirror.y });
          // Reflect ray off mirror normal
          const rad = (hitMirror.angle * Math.PI) / 180;
          const nx = -Math.sin(rad);
          const ny = Math.cos(rad);
          const dot = dx * nx + dy * ny;
          dx = dx - 2 * dot * nx;
          dy = dy - 2 * dot * ny;
          ox = hitMirror.x;
          oy = hitMirror.y;
          hit = true;
          bounce++;
          if (bounce >= maxBounces) return segments;
          // Continue outer bounce loop cleanly
          d = -1;
          break;
        }
      }
    }

    if (!hit) {
      segments.push({ x1: ox, y1: oy, x2: px, y2: py });
      break;
    }
    // If we didn't hit a mirror, stop bouncing
    if (!mirrors.some((m) => Math.hypot(ox - m.x, oy - m.y) < 1)) {
      break;
    }
  }

  return segments;
}
