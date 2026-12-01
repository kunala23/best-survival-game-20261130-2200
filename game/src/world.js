// Emberfall Vale — the world itself.
// One clear job: grow the vale from a seed — terrain patches, the pond, the
// stone-ringed campfire clearing, and every gatherable node — and keep the
// weather clock. Nothing here knows about the player or the wolves.

import { WORLD_W, WORLD_H, COLORS, DAY_LENGTH, DAYLIGHT } from './config.js';
import { makeRng, randFloat, randInt, pick, clamp } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_FIBER = 'fiber';

/** How far apart nodes sit, so the vale never spawns an unreachable cluster. */
const NODE_SPACING = 70;
const CLEARING = { x: WORLD_W / 2, y: WORLD_H / 2, r: 170 };

/**
 * Grow a fresh world from `seed`. Returns the terrain patches, the pond, the
 * campfire clearing and the gatherable nodes, all placed by the seed.
 */
export function generateWorld(seed) {
  const rng = makeRng(seed);
  const patches = [];
  for (let i = 0; i < 26; i += 1) {
    patches.push({
      x: randFloat(rng, 0, WORLD_W),
      y: randFloat(rng, 0, WORLD_H),
      r: randFloat(rng, 90, 260),
      kind: pick(rng, ['meadow', 'meadow', 'dirt', 'grassDark']),
    });
  }
  const flowers = [];
  for (let i = 0; i < 140; i += 1) {
    flowers.push({
      x: randFloat(rng, 40, WORLD_W - 40),
      y: randFloat(rng, 40, WORLD_H - 40),
      color: pick(rng, ['#e8d44d', '#e89ec4', '#f2f2f2', '#d97b4f']),
      size: randFloat(rng, 2, 4),
    });
  }
  const pond = {
    x: randFloat(rng, WORLD_W * 0.62, WORLD_W * 0.8),
    y: randFloat(rng, WORLD_H * 0.6, WORLD_H * 0.78),
    rx: randFloat(rng, 150, 210),
    ry: randFloat(rng, 100, 140),
  };

  const nodes = [];
  const placed = [];
  function farEnough(x, y) {
    if (Math.hypot(x - CLEARING.x, y - CLEARING.y) < CLEARING.r + 30) return false;
    const dx = (x - pond.x) / (pond.rx + 40);
    const dy = (y - pond.y) / (pond.ry + 40);
    if (dx * dx + dy * dy < 1) return false;
    for (let i = 0; i < placed.length; i += 1) {
      if (Math.hypot(x - placed[i].x, y - placed[i].y) < NODE_SPACING) return false;
    }
    return true;
  }
  function scatter(kind, count, jitter) {
    let made = 0;
    let tries = 0;
    while (made < count && tries < count * 40) {
      tries += 1;
      const x = randFloat(rng, 60, WORLD_W - 60) + randFloat(rng, -jitter, jitter);
      const y = randFloat(rng, 60, WORLD_H - 60) + randFloat(rng, -jitter, jitter);
      if (!farEnough(x, y)) continue;
      placed.push({ x, y });
      nodes.push(makeNode(rng, kind, x, y));
      made += 1;
    }
  }
  scatter(KIND_TREE, 46, 0);
  scatter(KIND_ROCK, 26, 0);
  scatter(KIND_BUSH, 22, 0);
  scatter(KIND_FIBER, 30, 0);
  // A few guaranteed neighbours near the clearing, so the first minute teaches gathering.
  scatter(KIND_TREE, 4, 0);
  return { seed, patches, flowers, pond, clearing: CLEARING, nodes };
}

function makeNode(rng, kind, x, y) {
  const base = { kind, x, y, regrow: 0, sway: randFloat(rng, 0, Math.PI * 2) };
  if (kind === KIND_TREE) {
    return { ...base, hp: 3, maxHp: 3, pine: rng() < 0.55, size: randFloat(rng, 0.9, 1.25) };
  }
  if (kind === KIND_ROCK) {
    return { ...base, hp: 3, maxHp: 3, size: randFloat(rng, 0.85, 1.3) };
  }
  if (kind === KIND_BUSH) {
    return { ...base, hp: 1, maxHp: 1, berries: 2, size: randFloat(rng, 0.9, 1.2) };
  }
  return { ...base, hp: 1, maxHp: 1, size: randFloat(rng, 0.9, 1.3) };
}

/** A node is usable when it has hits left and is not waiting to regrow. */
export function nodeAlive(node) {
  return node.hp > 0 && node.regrow <= 0;
}

/** Berry bushes and fiber tufts grow back at the next dawn. */
export function regrowNodes(world) {
  for (const node of world.nodes) {
    if ((node.kind === KIND_BUSH || node.kind === KIND_FIBER) && node.hp <= 0) {
      node.hp = node.maxHp;
      node.regrow = 0;
    }
  }
}

/** Is (x, y) inside the pond (impassable water)? */
export function inPond(world, x, y) {
  const dx = (x - world.pond.x) / world.pond.rx;
  const dy = (y - world.pond.y) / world.pond.ry;
  return dx * dx + dy * dy < 1;
}

/** Is (x, y) inside the stone-ringed clearing at the vale's heart? */
export function inClearing(world, x, y) {
  return Math.hypot(x - world.clearing.x, y - world.clearing.y) < world.clearing.r;
}

/**
 * Weather state for the run. Rain rolls in on a slow seeded schedule from
 * day 2 on, never on the first day, and clears by itself.
 */
export function makeWeather(seed) {
  return { rng: makeRng(seed ^ 0x9e3779b9), kind: 'clear', timer: randFloat(makeRng(seed ^ 0x51ed), 100, 160), drops: [] };
}

/** Advance the weather clock by `dt`; `day` is the current day number. */
export function stepWeather(weather, dt, day) {
  weather.timer -= dt;
  if (weather.timer <= 0) {
    if (weather.kind === 'clear' && day >= 2) {
      weather.kind = 'rain';
      weather.timer = 25 + weather.rng() * 25;
    } else {
      weather.kind = 'clear';
      weather.timer = 60 + weather.rng() * 90;
    }
  }
  if (weather.kind === 'rain') {
    for (let i = 0; i < 3; i += 1) {
      weather.drops.push({
        x: randFloat(weather.rng, -40, 1320),
        y: -10,
        speed: randFloat(weather.rng, 520, 760),
      });
    }
  }
  for (let i = weather.drops.length - 1; i >= 0; i -= 1) {
    const drop = weather.drops[i];
    drop.y += drop.speed * dt;
    drop.x -= drop.speed * dt * 0.18;
    if (drop.y > 740) weather.drops.splice(i, 1);
  }
  if (weather.drops.length > 420) weather.drops.splice(0, weather.drops.length - 420);
}

/** Seconds into the current day, 0..DAY_LENGTH. */
export function dayTimeOf(state) {
  return state.time % DAY_LENGTH;
}

/** True while the sun is up. */
export function isDay(state) {
  return dayTimeOf(state) < DAYLIGHT;
}

/** 0 at dawn, 1 at dusk, for the daylight stretch; 0..1 across the night after. */
export function daylightFraction(state) {
  const t = dayTimeOf(state);
  if (t < DAYLIGHT) return t / DAYLIGHT;
  return (t - DAYLIGHT) / (DAY_LENGTH - DAYLIGHT);
}

/** Clamp a point inside the world, keeping `radius` clear of the edge. */
export function clampToWorld(x, y, radius) {
  return {
    x: clamp(x, radius + 8, WORLD_W - radius - 8),
    y: clamp(y, radius + 8, WORLD_H - radius - 8),
  };
}
