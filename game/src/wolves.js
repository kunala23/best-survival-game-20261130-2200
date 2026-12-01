// Emberfall Vale — the shade wolves.
// One clear job: the night threat. Wolves gather at the vale's edge when
// the sun goes down, hunt the player, shy away from campfire light and a
// torch, and scatter at dawn. Nothing here draws them or moves the player.

import { WOLF, WORLD_W, WORLD_H, FIRE } from './config.js';
import { makeRng, randFloat, clamp, dist, angleTo } from './random.js';
import { inPond } from './world.js';

/** How many wolves the coming night brings. */
export function wolvesForNight(day) {
  return Math.min(WOLF.spawnCap, WOLF.spawnBase + WOLF.spawnPerDay * day);
}

/** One wolf, at the vale's edge, hungry. */
export function makeWolf(rng, player) {
  const edge = Math.floor(rng() * 4);
  let x;
  let y;
  if (edge === 0) { x = randFloat(rng, 100, WORLD_W - 100); y = 80; }
  else if (edge === 1) { x = randFloat(rng, 100, WORLD_W - 100); y = WORLD_H - 80; }
  else if (edge === 2) { x = 80; y = randFloat(rng, 100, WORLD_H - 100); }
  else { x = WORLD_W - 80; y = randFloat(rng, 100, WORLD_H - 100); }
  // Never spawn on top of the player: push the spawn to the far side.
  if (dist(x, y, player.x, player.y) < 500) {
    x = WORLD_W - x;
    y = WORLD_H - y;
  }
  return {
    x, y,
    hp: WOLF.hp,
    state: 'hunt',
    attackCooldown: 0,
    flash: 0,
    growlTimer: randFloat(rng, 0, 2),
    wanderAngle: randFloat(rng, 0, Math.PI * 2),
    vx: 0,
    vy: 0,
  };
}

/**
 * Step every wolf for `dt`. Returns events for the caller to sound and score:
 * `{ attacked: bool, growled: bool }`. `nightFrac` is 0..1 across the night:
 * wolves quicken as dawn nears and they grow desperate.
 */
export function stepWolves(wolves, dt, player, fires, hasTorch, nightFrac, rng, world) {
  const events = { attacked: false, growled: false };
  const speed = WOLF.speed + (WOLF.speedNightLate - WOLF.speed) * nightFrac;
  for (const wolf of wolves) {
    wolf.attackCooldown = Math.max(0, wolf.attackCooldown - dt);
    wolf.flash = Math.max(0, wolf.flash - dt);
    wolf.growlTimer -= dt;
    if (wolf.growlTimer <= 0) {
      wolf.growlTimer = 4 + rng() * 5;
      events.growled = true;
    }
    const dPlayer = dist(wolf.x, wolf.y, player.x, player.y);
    // Firelight is a wall: a wolf inside a fire's glow backs away from it.
    let fleeX = 0;
    let fleeY = 0;
    for (const fire of fires) {
      if (fire.fuel <= 0) continue;
      const dFire = dist(wolf.x, wolf.y, fire.x, fire.y);
      if (dFire < FIRE.lightRadius + WOLF.fireAvoidRadius * 0.4) {
        const a = angleTo(fire.x, fire.y, wolf.x, wolf.y);
        fleeX += Math.cos(a);
        fleeY += Math.sin(a);
      }
    }
    // A torch keeps a wolf at arm's length; it circles instead of closing in.
    const torchShy = hasTorch && dPlayer < WOLF.torchKeepAway;
    let mx = 0;
    let my = 0;
    if (fleeX !== 0 || fleeY !== 0) {
      const len = Math.hypot(fleeX, fleeY) || 1;
      mx = fleeX / len;
      my = fleeY / len;
      wolf.state = 'flee';
    } else if (torchShy && dPlayer < WOLF.torchKeepAway * 0.7) {
      const a = angleTo(player.x, player.y, wolf.x, wolf.y);
      mx = Math.cos(a);
      my = Math.sin(a);
      wolf.state = 'stalk';
    } else if (torchShy) {
      // Circle the torch-bearer, waiting for an opening.
      const a = angleTo(player.x, player.y, wolf.x, wolf.y) + Math.PI / 2;
      const toward = dPlayer > WOLF.torchKeepAway + 20 ? 0.4 : -0.2;
      const ta = angleTo(wolf.x, wolf.y, player.x, player.y);
      mx = Math.cos(a) * 0.8 + Math.cos(ta) * toward;
      my = Math.sin(a) * 0.8 + Math.sin(ta) * toward;
      wolf.state = 'stalk';
    } else {
      const a = angleTo(wolf.x, wolf.y, player.x, player.y);
      mx = Math.cos(a);
      my = Math.sin(a);
      wolf.state = 'hunt';
    }
    const len = Math.hypot(mx, my) || 1;
    wolf.vx = (mx / len) * speed;
    wolf.vy = (my / len) * speed;
    const nx = wolf.x + wolf.vx * dt;
    const ny = wolf.y + wolf.vy * dt;
    // Wolves will not swim: the pond blocks them as it blocks the player.
    if (!inPond(world, nx, wolf.y)) wolf.x = clamp(nx, 30, WORLD_W - 30);
    if (!inPond(world, wolf.x, ny)) wolf.y = clamp(ny, 30, WORLD_H - 30);

    // Close enough to bite, and the bite is off cooldown.
    if (dPlayer < WOLF.attackRange && wolf.attackCooldown <= 0 && wolf.state === 'hunt') {
      wolf.attackCooldown = WOLF.attackCooldown;
      events.attacked = true;
    }
  }
  return events;
}

/** Wolves turn and run at dawn; call once when the sun rises. */
export function scatterWolves(wolves, player) {
  for (const wolf of wolves) {
    const a = angleTo(player.x, player.y, wolf.x, wolf.y);
    wolf.vx = Math.cos(a) * 260;
    wolf.vy = Math.sin(a) * 260;
    wolf.state = 'flee';
  }
}

/** Hurt a wolf; returns true when the blow kills it. */
export function hurtWolf(wolf, amount, fromAngle) {
  wolf.hp -= amount;
  wolf.flash = 0.18;
  wolf.x += Math.cos(fromAngle) * 14;
  wolf.y += Math.sin(fromAngle) * 14;
  return wolf.hp <= 0;
}
