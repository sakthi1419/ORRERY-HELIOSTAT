// Modular, reusable simulation logic for Orrey Heliostat mechanics:
// - Epicycle-arm heliostats
// - Retrograde planetary arms
// - Moving light collectors
// - Charged nodes

/**
 * Updates all epicycle arms and retrograde planetary arms, computing the
 * world positions of attached heliostat mirrors.
 */
export function updateOrreryArms(arms, dt, state) {
  if (!arms || !arms.length) return;

  for (const arm of arms) {
    // Advance primary arm angle (direction: 1 = prograde, -1 = retrograde)
    const dir = arm.retrograde ? -1 : 1;
    arm.orbitAngle += arm.orbitSpeed * dir * dt;

    const tipX = arm.pivotX + Math.cos(arm.orbitAngle) * arm.radius;
    const tipY = arm.pivotY + Math.sin(arm.orbitAngle) * arm.radius;
    arm.tipX = tipX;
    arm.tipY = tipY;

    // Optional attached retrograde planetary sub-arm (epicycle)
    if (arm.subArm) {
      const sub = arm.subArm;
      const subDir = sub.retrograde === false ? 1 : -1;
      sub.orbitAngle += sub.orbitSpeed * subDir * dt;
      sub.pivotX = tipX;
      sub.pivotY = tipY;
      sub.tipX = tipX + Math.cos(sub.orbitAngle) * sub.radius;
      sub.tipY = tipY + Math.sin(sub.orbitAngle) * sub.radius;

      if (typeof sub.mirrorIndex === "number" && state.mirrors[sub.mirrorIndex]) {
        state.mirrors[sub.mirrorIndex].x = sub.tipX;
        state.mirrors[sub.mirrorIndex].y = sub.tipY;
      }
    } else if (typeof arm.mirrorIndex === "number" && state.mirrors[arm.mirrorIndex]) {
      state.mirrors[arm.mirrorIndex].x = tipX;
      state.mirrors[arm.mirrorIndex].y = tipY;
    }
  }
}

/**
 * Updates moving light collectors along linear patrol tracks or circular orbits.
 */
export function updateCollectors(collectors, dt) {
  if (!collectors || !collectors.length) return;

  for (const c of collectors) {
    if (c.track) {
      c.trackT = (c.trackT || 0) + dt * c.speed;
      // Smooth ping-pong between track.from and track.to
      const wave = 0.5 - 0.5 * Math.cos(c.trackT);
      c.x = c.track.from.x + (c.track.to.x - c.track.from.x) * wave;
      c.y = c.track.from.y + (c.track.to.y - c.track.from.y) * wave;
    } else if (c.orbit) {
      c.orbitAngle = (c.orbitAngle || 0) + dt * c.speed * (c.retrograde ? -1 : 1);
      c.x = c.orbit.x + Math.cos(c.orbitAngle) * c.orbit.radius;
      c.y = c.orbit.y + Math.sin(c.orbitAngle) * c.orbit.radius;
    }
  }
}

/**
 * Updates charge levels on all receptor/collector nodes.
 * Illuminated nodes gain charge rapidly; unlit nodes decay slowly unless locked.
 * Returns true when every node is fully charged.
 */
export function updateChargedNodes(nodes, dt, chargeRate = 0.55, decayRate = 0.14) {
  if (!nodes || !nodes.length) return false;

  let allCharged = true;
  for (const node of nodes) {
    if (typeof node.charge !== "number") node.charge = 0;

    if (node.charged) {
      node.charge = 1;
      continue;
    }

    if (node.lit) {
      node.charge = Math.min(1, node.charge + chargeRate * dt);
      if (node.charge >= 1) {
        node.charged = true;
      }
    } else {
      node.charge = Math.max(0, node.charge - decayRate * dt);
    }

    if (!node.charged) allCharged = false;
  }

  return allCharged;
}

/**
 * Propagates an interactive gear's angular changes through a linked gear train.
 * Each connection is an index pair: { a, b }; meshing gears rotate in opposite
 * directions at a ratio determined by their tooth counts.
 */
export function updateInterlockedGears(gears, connections, mirrors) {
  if (!gears || !gears.length || !connections || !connections.length) return;

  const driverIndex = gears.findIndex((gear) => typeof gear.driverMirrorIndex === "number");
  if (driverIndex === -1) return;

  const driver = gears[driverIndex];
  if (!mirrors[driver.driverMirrorIndex]) return;
  const inputAngle = mirrors[driver.driverMirrorIndex].angle;
  const delta = ((inputAngle - driver.inputAngle + 540) % 360) - 180;
  driver.inputAngle = inputAngle;
  driver.angle += delta;

  const deltas = Array(gears.length).fill(null);
  deltas[driverIndex] = delta;
  const queue = [driverIndex];

  while (queue.length) {
    const currentIndex = queue.shift();
    for (const link of connections) {
      let nextIndex;
      let ratio;
      if (link.a === currentIndex) {
        nextIndex = link.b;
        ratio = -gears[link.a].teeth / gears[link.b].teeth;
      } else if (link.b === currentIndex) {
        nextIndex = link.a;
        ratio = -gears[link.b].teeth / gears[link.a].teeth;
      } else {
        continue;
      }

      if (deltas[nextIndex] !== null) continue;
      deltas[nextIndex] = deltas[currentIndex] * ratio;
      gears[nextIndex].angle += deltas[nextIndex];
      queue.push(nextIndex);
    }
  }

  for (const gear of gears) {
    if (typeof gear.mirrorIndex !== "number" || !mirrors[gear.mirrorIndex]) continue;
    const offset = gear.mirrorOffset || 0;
    mirrors[gear.mirrorIndex].angle = ((gear.angle + offset) % 360 + 360) % 360;
  }
}
