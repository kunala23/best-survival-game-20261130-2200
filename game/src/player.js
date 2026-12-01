// Emberfall Vale — the player.
// One clear job: Wren the forager's body and pack — movement, hunger,
// warmth and health, the inventory, gathering swings and eating. Combat
// damage numbers and wolf behaviour live in their own files.

import { PLAYER, FOOD, GATHER, FIRE } from './config.js';
import { clamp, dist } from './random.js';
import { inPond, clampToWorld } from './world.js';

/** A fresh player standing in the clearing, pack empty, belly full. */
export function makePlayer(world) {
  return {
    x: world.clearing.x,
    y: world.clearing.y + 40,
    facing: -Math.PI / 2,
    moving: false,
    sprinting: false,
    hp: PLAYER.hpMax,
    hunger: PLAYER.hungerMax,
    warmth: PLAYER.warmthMax,
    hurtTimer: 0,
    swingTimer: 0,
    swingAngle: 0,
    swingKind: 'fists',
    action: null,
    inventory: { wood: 0, stone: 0, fiber: 0, berry: 0, meat: 0, cooked: 0 },
    tools: { axe: false, spear: false, torch: false },
    firesLit: 0,
    dead: false,
  };
}

/** Add `n` of `item` to the pack. */
export function give(player, item, n) {
  player.inventory[item] = (player.inventory[item] || 0) + n;
}

/** True when the pack holds at least the `cost` map. */
export function canAfford(player, cost) {
  for (const key of Object.keys(cost)) {
    if ((player.inventory[key] || 0) < cost[key]) return false;
  }
  return true;
}

/** Take the `cost` map out of the pack (call only after canAfford). */
export function spend(player, cost) {
  for (const key of Object.keys(cost)) player.inventory[key] -= cost[key];
}

/** Reach of the current swing: a spear reaches much further than fists. */
export function swingReach(player) {
  if (player.tools.spear) return PLAYER.swingReachSpear;
  return PLAYER.swingReach;
}

/** Damage of the current swing: spear > axe > fists. */
export function swingDamage(player) {
  if (player.tools.spear) return PLAYER.damageSpear;
  if (player.tools.axe) return PLAYER.damageAxe;
  return PLAYER.damageFists;
}

/** Start a swing toward `angle` if the cooldown allows it. */
export function startSwing(player, angle) {
  if (player.swingTimer > 0 || player.action) return false;
  player.swingTimer = PLAYER.swingCooldown;
  player.swingAngle = angle;
  player.facing = angle;
  player.swingKind = player.tools.spear ? 'spear' : player.tools.axe ? 'axe' : 'fists';
  return true;
}

/**
 * Walk the player by the input vector for `dt`, blocked by the pond, the
 * world edge and walls, and drain hunger and warmth for the effort.
 */
export function stepPlayer(player, input, dt, world, walls, fires, weather, isNight) {
  const speed = PLAYER.speed * (input.sprint ? PLAYER.sprintMultiplier : 1);
  const len = Math.hypot(input.x, input.y);
  player.moving = len > 0.01;
  player.sprinting = input.sprint && player.moving;
  if (player.moving) {
    const nx = player.x + (input.x / len) * speed * dt;
    const ny = player.y + (input.y / len) * speed * dt;
    player.facing = Math.atan2(input.y, input.x);
    const blocked = (x, y) => {
      if (inPond(world, x, y)) return true;
      for (const wall of walls) {
        if (Math.abs(x - wall.x) < 26 && Math.abs(y - wall.y) < 26) return true;
      }
      return false;
    };
    const clamped = clampToWorld(nx, player.y, PLAYER.radius);
    if (!blocked(clamped.x, clamped.y)) player.x = clamped.x;
    const clampedY = clampToWorld(player.x, ny, PLAYER.radius);
    if (!blocked(clampedY.x, clampedY.y)) player.y = clampedY.y;
  }

  // Hunger: walking burns it, sprinting burns it three times as fast.
  const drain = PLAYER.hungerDrain * (player.sprinting ? PLAYER.sprintHungerMultiplier : 1);
  player.hunger = clamp(player.hunger - drain * dt, 0, PLAYER.hungerMax);

  // Warmth: the night and the rain chill; a campfire warms; day restores.
  let nearFire = false;
  for (const fire of fires) {
    if (fire.fuel > 0 && dist(player.x, player.y, fire.x, fire.y) < FIRE.warmthRadius) {
      nearFire = true;
      break;
    }
  }
  if (isNight) {
    if (nearFire) player.warmth = clamp(player.warmth + PLAYER.warmthRestoreFire * dt, 0, PLAYER.warmthMax);
    else {
      const rate = weather.kind === 'rain' ? PLAYER.warmthDrainRain : PLAYER.warmthDrainNight;
      player.warmth = clamp(player.warmth - rate * dt, 0, PLAYER.warmthMax);
    }
  } else if (nearFire) {
    player.warmth = clamp(player.warmth + PLAYER.warmthRestoreFire * dt, 0, PLAYER.warmthMax);
  } else {
    player.warmth = clamp(player.warmth + PLAYER.warmthRestoreDay * dt, 0, PLAYER.warmthMax);
  }

  // Starving or freezing eats health; a fed, warm, unhurt player regrows it.
  if (player.hunger <= 0) player.hp -= PLAYER.starveDamage * dt;
  if (player.warmth <= 0) player.hp -= PLAYER.freezeDamage * dt;
  player.hurtTimer = Math.max(0, player.hurtTimer - dt);
  if (player.hunger > PLAYER.regenHungerGate && player.warmth > PLAYER.regenWarmthGate && player.hurtTimer <= 0) {
    player.hp = clamp(player.hp + PLAYER.healthRegen * dt, 0, PLAYER.hpMax);
  }
  player.swingTimer = Math.max(0, player.swingTimer - dt);
  if (player.hp <= 0) {
    player.hp = 0;
    player.dead = true;
  }
}

/** Hurt the player by `amount`, starting the regen delay. Returns true if it kills. */
export function hurtPlayer(player, amount) {
  if (player.dead) return true;
  player.hp = Math.max(0, player.hp - amount);
  player.hurtTimer = PLAYER.regenDelayAfterHurt;
  if (player.hp <= 0) player.dead = true;
  return player.dead;
}

/** Eat one `item` from the pack, applying its effect. Returns a message or ''. */
export function eat(player, item) {
  if ((player.inventory[item] || 0) <= 0) return '';
  player.inventory[item] -= 1;
  if (item === 'berry') {
    player.hunger = clamp(player.hunger + FOOD.berryHunger, 0, PLAYER.hungerMax);
    return 'Ate a berry (+hunger)';
  }
  if (item === 'cooked') {
    player.hunger = clamp(player.hunger + FOOD.cookedMeatHunger, 0, PLAYER.hungerMax);
    player.hp = clamp(player.hp + FOOD.cookedMeatHeal, 0, PLAYER.hpMax);
    return 'Ate cooked meat (+hunger, +health)';
  }
  // Raw meat fills a little and bites back — a hungry choice, not a safe one.
  player.hunger = clamp(player.hunger + FOOD.rawMeatHunger, 0, PLAYER.hungerMax);
  player.hp = Math.max(0, player.hp - FOOD.rawMeatDamage);
  if (player.hp <= 0) player.dead = true;
  return 'Ate raw meat (+a little hunger, −health)';
}

/** Seconds a gather action on `node` takes with the player's tools. */
export function gatherSeconds(player, node) {
  if (node.kind === 'tree') return player.tools.axe ? GATHER.chopSecondsAxe : GATHER.chopSeconds;
  if (node.kind === 'rock') return GATHER.mineSeconds;
  return GATHER.pickSeconds;
}
