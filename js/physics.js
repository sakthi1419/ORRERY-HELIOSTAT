// Modular sprite collision, interaction validation, and gameplay state updates

export function checkCircleRectCollision(cx, cy, r, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= r * r;
}

export function checkCircleCircleCollision(ax, ay, ar, bx, by, br) {
  const dx = ax - bx;
  const dy = ay - by;
  const minDist = ar + br;
  return dx * dx + dy * dy <= minDist * minDist;
}

function distanceToRectSquared(x, y, rect) {
  const closestX = Math.max(rect.x, Math.min(x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(y, rect.y + rect.h));
  const dx = x - closestX;
  const dy = y - closestY;
  return dx * dx + dy * dy;
}

function signedDistanceToRect(x, y, rect) {
  const outsideDistance = Math.sqrt(distanceToRectSquared(x, y, rect));
  if (outsideDistance > 0) return outsideDistance;
  return -Math.min(
    x - rect.x,
    rect.x + rect.w - x,
    y - rect.y,
    rect.y + rect.h - y
  );
}

function sweptCircleRectTime(x1, y1, x2, y2, radius, rect) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const startDistance = distanceToRectSquared(x1, y1, rect);
  if (startDistance <= radius * radius) return 0;
  if (dx === 0 && dy === 0) return null;

  // Distance to a rectangle along a segment is convex, so find its minimum
  // before bisecting the first point of contact.
  let low = 0;
  let high = 1;
  for (let i = 0; i < 28; i++) {
    const third = (high - low) / 3;
    const t1 = low + third;
    const t2 = high - third;
    if (distanceToRectSquared(x1 + dx * t1, y1 + dy * t1, rect)
      <= distanceToRectSquared(x1 + dx * t2, y1 + dy * t2, rect)) {
      high = t2;
    } else {
      low = t1;
    }
  }

  const closestTime = (low + high) / 2;
  if (distanceToRectSquared(x1 + dx * closestTime, y1 + dy * closestTime, rect)
    > radius * radius) {
    return null;
  }

  low = 0;
  high = closestTime;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (distanceToRectSquared(x1 + dx * mid, y1 + dy * mid, rect)
      <= radius * radius) {
      high = mid;
    } else {
      low = mid;
    }
  }
  return high;
}

/**
 * Detects a circle crossing a rectangle during a frame, including corner hits.
 * The rectangle may be expressed in relative coordinates to test moving hazards.
 */
export function sweptCircleRectCollision(x1, y1, x2, y2, radius, rect) {
  return sweptCircleRectTime(x1, y1, x2, y2, radius, rect) !== null;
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

  const canEscapeOverlap = (fromX, fromY, toX, toY) => {
    let overlapping = false;
    for (const pillar of pillars) {
      const startDistance = signedDistanceToRect(fromX, fromY, pillar);
      if (startDistance <= radius) {
        if (signedDistanceToRect(toX, toY, pillar) < startDistance) return false;
        overlapping = true;
      }
    }

    if (sun && checkCircleCircleCollision(fromX, fromY, radius, sun.x, sun.y, 18)) {
      const startDistance = Math.hypot(fromX - sun.x, fromY - sun.y);
      const endDistance = Math.hypot(toX - sun.x, toY - sun.y);
      if (endDistance < startDistance) return false;
      overlapping = true;
    }
    return overlapping;
  };

  const clamped = clampToBounds(nextX, nextY, radius, bounds);
  const moveAxis = (targetX, targetY) => {
    const startX = player.x;
    const startY = player.y;
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    if (dx === 0 && dy === 0) return;

    let firstHit = null;
    for (const pillar of pillars) {
      const hit = sweptCircleRectTime(player.x, player.y, targetX, targetY, radius, pillar);
      if (hit !== null && (firstHit === null || hit < firstHit)) firstHit = hit;
    }

    if (sun) {
      const combinedRadius = radius + 18;
      const sx = player.x - sun.x;
      const sy = player.y - sun.y;
      const a = dx * dx + dy * dy;
      const b = 2 * (sx * dx + sy * dy);
      const c = sx * sx + sy * sy - combinedRadius * combinedRadius;
      let sunHit = null;
      if (c <= 0) {
        const endDistance = (targetX - sun.x) ** 2 + (targetY - sun.y) ** 2;
        if (endDistance < sx * sx + sy * sy) sunHit = 0;
      } else {
        const discriminant = b * b - 4 * a * c;
        if (discriminant >= 0) {
          const hit = (-b - Math.sqrt(discriminant)) / (2 * a);
          if (hit >= 0 && hit <= 1) sunHit = hit;
        }
      }
      if (sunHit !== null && (firstHit === null || sunHit < firstHit)) firstHit = sunHit;
    }

    if (firstHit === null) {
      player.x = targetX;
      player.y = targetY;
      return;
    }

    // Let a player escape an overlap caused by a moving obstacle, but do not
    // allow movement that pushes them farther into it.
    if (isBlocked(startX, startY) && canEscapeOverlap(startX, startY, targetX, targetY)) {
      player.x = targetX;
      player.y = targetY;
      return;
    }

    const safeTime = Math.max(0, firstHit - 1e-4);
    player.x += dx * safeTime;
    player.y += dy * safeTime;
  };

  moveAxis(clamped.x, player.y);
  moveAxis(player.x, clamped.y);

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
