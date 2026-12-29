// Modular sprite collision, interaction validation, and gameplay state updates

export function checkCircleRectCollision(cx, cy, r, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

export function checkCircleCircleCollision(ax, ay, ar, bx, by, br) {
  const dx = ax - bx;
  const dy = ay - by;
  const minDist = ar + br;
  return dx * dx + dy * dy < minDist * minDist;
}

export function clampToBounds(x, y, radius, bounds) {
  return {
    x: Math.max(bounds.x + radius, Math.min(bounds.x + bounds.w - radius, x)),
    y: Math.max(bounds.y + radius, Math.min(bounds.y + bounds.h - radius, y)),
  };
}

/**
 * Resolves player sprite collisions against terrace bounds, obstacle pillars,
 * and the central solar emitter pedestal with smooth axis-sliding.
 */
export function resolvePlayerCollisions(player, nextX, nextY, state) {
  const radius = player.radius || 12;
  const { bounds, pillars = [], sun } = state;

  const isBlocked = (px, py) => {
    for (const p of pillars) {
      if (checkCircleRectCollision(px, py, radius, p)) return true;
    }
    if (sun && checkCircleCircleCollision(px, py, radius, sun.x, sun.y, 18)) {
      return true;
    }
    return false;
  };

  const clamped = clampToBounds(nextX, nextY, radius, bounds);
  if (!isBlocked(clamped.x, player.y)) player.x = clamped.x;
  if (!isBlocked(player.x, clamped.y)) player.y = clamped.y;

  // Report whether the player is currently touching any solid object
  player.colliding = isBlocked(player.x + 1, player.y) || isBlocked(player.x - 1, player.y)
    || isBlocked(player.x, player.y + 1) || isBlocked(player.x, player.y - 1);
}

/**
 * Validates whether a mirror interaction (keyboard or mouse) is allowed.
 * Returns { valid: boolean, reason: string }.
 */
export function validateMirrorInteraction(index, state, options = {}) {
  const { paused = false, source = "mouse", interactRadius = 56 } = options;
  if (paused) return { valid: false, reason: "paused" };

  const mirrors = state.mirrors || [];
  if (index < 0 || index >= mirrors.length) {
    return { valid: false, reason: "invalid_target" };
  }

  const mirror = mirrors[index];
  if (source === "keyboard" && state.player) {
    const dist = Math.hypot(state.player.x - mirror.x, state.player.y - mirror.y);
    if (dist > interactRadius) {
      return { valid: false, reason: "out_of_range" };
    }
  }

  return { valid: true, reason: "ok" };
}

/**
 * Updates explicit status flags on the main gameplay objects so both logic
 * and pixel-art renderers share a single source of truth.
 */
export function updateGameplayStates(state, dt) {
  const { mirrors = [], receptors = [], beamSegments = [] } = state;

  // Update each mirror's beam-hit flag
  for (let i = 0; i < mirrors.length; i++) {
    const m = mirrors[i];
    m.hitByBeam = beamSegments.some(
      (seg) =>
        Math.hypot(seg.x2 - m.x, seg.y2 - m.y) <= 4 ||
        Math.hypot(seg.x1 - m.x, seg.y1 - m.y) <= 4
    );
    m.inRange = state.nearestMirrorIndex === i;
  }

  // Update explicit receptor/collector states
  let chargedCount = 0;
  for (const r of receptors) {
    if (r.charged) {
      r.status = "charged";
      chargedCount++;
    } else if (r.lit) {
      r.status = "charging";
    } else {
      r.status = "idle";
    }
  }

  state.chargedCount = chargedCount;
  state.status = state.completed ? "completed" : "playing";

  // Decay brief interaction feedback toast timer
  if (state.feedbackTimer && state.feedbackTimer > 0) {
    state.feedbackTimer = Math.max(0, state.feedbackTimer - dt);
    if (state.feedbackTimer === 0) state.feedbackText = "";
  }
}
