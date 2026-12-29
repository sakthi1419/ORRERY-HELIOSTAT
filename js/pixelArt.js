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
const MOUNTAIN_RIDGE = Array.from({ length: 40 }, (_, i) => {
  const x = i * 20;
  return {
    x,
    height: 26 + Math.floor((Math.sin(x * 0.015) + Math.cos(x * 0.032)) * 14),
  };
});

const BACKGROUND_CACHE = new Map();
const TERRACE_CACHE = new Map();

function createCacheCanvas(width, height) {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height);
  }
  if (typeof document !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  return null;
}

export function snap(v) {
  return Math.round(v / PIXEL) * PIXEL;
}

export function drawPixelRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(snap(x), snap(y), snap(w), snap(h));
}

function drawBackgroundBase(ctx, width, height) {
  // Banded twilight sky
  const bandH = height / 4;
  drawPixelRect(ctx, 0, 0, width, bandH, PALETTE.skyTop);
  drawPixelRect(ctx, 0, bandH, width, bandH, PALETTE.skyMid);
  drawPixelRect(ctx, 0, bandH * 2, width, bandH, PALETTE.skyLow);
  drawPixelRect(ctx, 0, bandH * 3, width, bandH + 4, PALETTE.horizon);

}

export function drawBackground(ctx, width, height, elapsed) {
  const key = `${width}x${height}`;
  let base = BACKGROUND_CACHE.get(key);
  if (!base) {
    base = createCacheCanvas(width, height);
    if (base) {
      const baseContext = base.getContext("2d");
      baseContext.imageSmoothingEnabled = false;
      drawBackgroundBase(baseContext, width, height);
      BACKGROUND_CACHE.set(key, base);
    }
  }

  if (base) ctx.drawImage(base, 0, 0);
  else drawBackgroundBase(ctx, width, height);
  for (const star of STARS) {
    const twinkle = Math.sin(elapsed * 2.2 + star.phase);
    const color = twinkle > 0.25 ? PALETTE.star : PALETTE.starDim;
    drawPixelRect(ctx, star.x, star.y, star.size, star.size, color);
  }

  ctx.fillStyle = PALETTE.mountain;
  for (const ridge of MOUNTAIN_RIDGE) {
    ctx.fillRect(ridge.x, 128 - ridge.height, 20, ridge.height + 60);
  }
}

function drawTerraceArtwork(ctx, bounds) {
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

export function drawTerrace(ctx, bounds) {
  const key = `${bounds.x},${bounds.y},${bounds.w},${bounds.h}`;
  let surface = TERRACE_CACHE.get(key);
  if (!surface) {
    surface = createCacheCanvas(
      Math.ceil(bounds.x + bounds.w + 10),
      Math.ceil(bounds.y + bounds.h + 10)
    );
    if (surface) {
      const surfaceContext = surface.getContext("2d");
      surfaceContext.imageSmoothingEnabled = false;
      drawTerraceArtwork(surfaceContext, bounds);
      TERRACE_CACHE.set(key, surface);
    }
  }

  if (surface) ctx.drawImage(surface, 0, 0);
  else drawTerraceArtwork(ctx, bounds);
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
  const { x, y, lit, charged, charge = 0 } = r;
  const active = lit || charged;
  if (active) {
    const pulse = Math.sin(elapsed * (charged ? 4 : 7)) * 2;
    drawPixelRect(ctx, x - 20 - pulse, y - 20 - pulse, 40 + pulse * 2, 40 + pulse * 2, PALETTE.receptorGlow);
    for (let i = 0; i < 5; i++) {
      const phase = elapsed * (charged ? 1.6 : 2.8) + (i / 5) * Math.PI * 2;
      const orbit = 22 + Math.sin(phase * 0.7) * 3;
      drawPixelRect(
        ctx,
        x + Math.cos(phase) * orbit,
        y + Math.sin(phase) * orbit,
        3,
        3,
        charged ? "#9effc7" : PALETTE.glassLight
      );
    }
  }
  // Outer brass socket
  drawPixelRect(ctx, x - 14, y - 14, 28, 28, PALETTE.brassDark);
  drawPixelRect(ctx, x - 12, y - 12, 24, 24, charged ? PALETTE.receptorOn : PALETTE.brassMid);
  // Inner crystal
  const innerColor = charged ? "#9effc7" : lit ? PALETTE.receptorOn : PALETTE.receptorOff;
  drawPixelRect(ctx, x - 8, y - 8, 16, 16, innerColor);
  if (active) {
    drawPixelRect(ctx, x - 4, y - 4, 8, 8, "#ffffff");
  } else {
    drawPixelRect(ctx, x - 4, y - 4, 4, 4, "#5c6c91");
  }

  // Pixel charge progress bar above the node when charging or charged
  if (charge > 0) {
    const bw = 28;
    const bx = x - bw / 2;
    const by = y - 24;
    drawPixelRect(ctx, bx - 2, by - 2, bw + 4, 8, "#0f172a");
    drawPixelRect(ctx, bx, by, Math.round(bw * Math.min(1, charge)), 4, charged ? "#6cf0a6" : "#f6cf65");
  }
}

export function drawOrreryArm(ctx, arm) {
  if (arm.tipX == null || arm.tipY == null) return;

  // Track guide circle
  drawPixelCircleOutline(ctx, arm.pivotX, arm.pivotY, arm.radius, "rgba(201, 143, 46, 0.25)", 2);

  // Brass connecting rod
  ctx.save();
  ctx.strokeStyle = arm.retrograde ? "#7b61b8" : PALETTE.brassMid;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(snap(arm.pivotX), snap(arm.pivotY));
  ctx.lineTo(snap(arm.tipX), snap(arm.tipY));
  ctx.stroke();
  ctx.restore();

  // Pivot bearing hub
  drawPixelRect(ctx, arm.pivotX - 6, arm.pivotY - 6, 12, 12, PALETTE.brassDark);
  drawPixelRect(ctx, arm.pivotX - 4, arm.pivotY - 4, 8, 8, arm.retrograde ? "#b79cff" : PALETTE.brassLight);

  // Draw optional retrograde planetary sub-arm (epicycle)
  if (arm.subArm && arm.subArm.tipX != null) {
    const sub = arm.subArm;
    drawPixelCircleOutline(ctx, sub.pivotX, sub.pivotY, sub.radius, "rgba(183, 156, 255, 0.35)", 2);
    ctx.save();
    ctx.strokeStyle = "#b79cff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(snap(sub.pivotX), snap(sub.pivotY));
    ctx.lineTo(snap(sub.tipX), snap(sub.tipY));
    ctx.stroke();
    ctx.restore();

    drawPixelRect(ctx, sub.pivotX - 4, sub.pivotY - 4, 8, 8, "#7b61b8");
    drawPixelRect(ctx, sub.pivotX - 2, sub.pivotY - 2, 4, 4, "#e2d6ff");
  }
}

export function drawGearLink(ctx, first, second) {
  ctx.save();
  ctx.strokeStyle = "rgba(201, 143, 46, 0.62)";
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(snap(first.x), snap(first.y));
  ctx.lineTo(snap(second.x), snap(second.y));
  ctx.stroke();
  ctx.restore();
}

export function drawGear(ctx, gear) {
  const radius = gear.radius || 24;
  const toothCount = Math.max(8, Math.min(18, Math.round(gear.teeth / 6)));
  ctx.save();
  ctx.translate(snap(gear.x), snap(gear.y));
  ctx.rotate((gear.angle * Math.PI) / 180);

  const toothColor = gear.driverMirrorIndex !== undefined
    ? PALETTE.brassLight
    : PALETTE.brassMid;
  ctx.fillStyle = toothColor;
  for (let i = 0; i < toothCount; i++) {
    ctx.save();
    ctx.rotate((i / toothCount) * Math.PI * 2);
    ctx.fillRect(-3, -radius - 5, 6, 9);
    ctx.restore();
  }

  drawPixelCircleOutline(ctx, 0, 0, radius - 2, PALETTE.brassDark, 4);
  drawPixelCircleOutline(ctx, 0, 0, radius - 7, toothColor, 3);
  drawPixelRect(ctx, -5, -5, 10, 10, PALETTE.brassDark);
  drawPixelRect(ctx, -2, -2, 4, 4, PALETTE.brassLight);
  ctx.restore();
}

export function drawCollectorTrack(ctx, r) {
  if (r.track) {
    ctx.save();
    ctx.strokeStyle = "rgba(108, 240, 166, 0.25)";
    ctx.lineWidth = 4;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(snap(r.track.from.x), snap(r.track.from.y));
    ctx.lineTo(snap(r.track.to.x), snap(r.track.to.y));
    ctx.stroke();
    ctx.restore();

    drawPixelRect(ctx, r.track.from.x - 4, r.track.from.y - 4, 8, 8, PALETTE.brassDark);
    drawPixelRect(ctx, r.track.to.x - 4, r.track.to.y - 4, 8, 8, PALETTE.brassDark);
  } else if (r.orbit) {
    drawPixelCircleOutline(ctx, r.orbit.x, r.orbit.y, r.orbit.radius, "rgba(108, 240, 166, 0.28)", 2);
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

export function drawBeam(ctx, segments, elapsed = 0) {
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
  for (const seg of segments) {
    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;
    for (let i = 0; i < 3; i++) {
      const progress = (elapsed * 0.28 + i / 3) % 1;
      drawPixelRect(
        ctx,
        seg.x1 + dx * progress - 1,
        seg.y1 + dy * progress - 1,
        3,
        3,
        PALETTE.glassLight
      );
    }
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
