// Emberfall Vale — crafting and building.
// One clear job: the recipes that turn gathered goods into answers — tools,
// fire, food and walls — and the rules for placing what gets built.

import { FIRE, FOOD } from './config.js';
import { canAfford, spend, give } from './player.js';
import { dist } from './random.js';
import { inPond } from './world.js';

/**
 * Every recipe, in the order the craft panel shows them. `key` is its
 * hotkey, `cost` what it spends, `once` whether it can only ever be made
 * once, `needsFire` whether a lit campfire must be near.
 */
export const RECIPES = [
  {
    id: 'axe', key: '1', name: 'Wooden Axe', once: true, needsFire: false,
    cost: { wood: 3, stone: 1 },
    blurb: 'Chop twice as fast, hit harder',
    icon: '🪓',
  },
  {
    id: 'torch', key: '2', name: 'Torch', once: true, needsFire: false,
    cost: { wood: 1, fiber: 1 },
    blurb: 'Light at night; wolves keep away',
    icon: '🔥',
  },
  {
    id: 'spear', key: '3', name: 'Spear', once: true, needsFire: false,
    cost: { wood: 2, stone: 2 },
    blurb: 'Long reach, heavy damage',
    icon: '🔱',
  },
  {
    id: 'campfire', key: '4', name: 'Campfire', once: false, needsFire: false,
    cost: { wood: 5, stone: 3 },
    blurb: 'Light, warmth and a place to cook',
    icon: '🔥',
  },
  {
    id: 'cooked', key: '5', name: 'Cook Meat', once: false, needsFire: true,
    cost: { meat: 1 },
    blurb: 'Needs a lit campfire nearby',
    icon: '🍖',
  },
  {
    id: 'bandage', key: '6', name: 'Bandage', once: false, needsFire: false,
    cost: { fiber: 2 },
    blurb: 'Restores 25 health',
    icon: '🩹',
  },
  {
    id: 'wall', key: '7', name: 'Wooden Wall', once: false, needsFire: false,
    cost: { wood: 4 },
    blurb: 'Blocks wolves where it stands',
    icon: '🧱',
  },
];

/** Is the player close enough to a lit campfire to cook? */
export function nearLitFire(player, fires) {
  for (const fire of fires) {
    if (fire.fuel > 0 && dist(player.x, player.y, fire.x, fire.y) < FIRE.cookRange) return true;
  }
  return false;
}

/**
 * Can this recipe be crafted right now? Returns '' when it can, else the
 * reason it cannot — the panel shows the reason beside the recipe.
 */
export function craftBlockReason(recipe, player, fires) {
  if (recipe.once && recipe.id === 'axe' && player.tools.axe) return 'Already made';
  if (recipe.once && recipe.id === 'torch' && player.tools.torch) return 'Already made';
  if (recipe.once && recipe.id === 'spear' && player.tools.spear) return 'Already made';
  if (recipe.needsFire && !nearLitFire(player, fires)) return 'Needs a lit campfire';
  if (!canAfford(player, recipe.cost)) return 'Not enough materials';
  return '';
}

/**
 * Craft `recipe` for the player. Returns `{ ok, message, placed }`: `placed`
 * carries the new campfire or wall for the world when one was built.
 */
export function craft(recipe, player, fires, world) {
  const blocked = craftBlockReason(recipe, player, fires);
  if (blocked) return { ok: false, message: blocked, placed: null };
  spend(player, recipe.cost);
  if (recipe.id === 'axe') {
    player.tools.axe = true;
    return { ok: true, message: 'Crafted a Wooden Axe — chopping is faster now', placed: null };
  }
  if (recipe.id === 'torch') {
    player.tools.torch = true;
    return { ok: true, message: 'Crafted a Torch — the dark is less dark', placed: null };
  }
  if (recipe.id === 'spear') {
    player.tools.spear = true;
    return { ok: true, message: 'Crafted a Spear — the wolves should worry', placed: null };
  }
  if (recipe.id === 'cooked') {
    give(player, 'cooked', 1);
    return { ok: true, message: 'Cooked the meat over the fire', placed: null };
  }
  if (recipe.id === 'bandage') {
    player.hp = Math.min(100, player.hp + FOOD.bandageHeal);
    return { ok: true, message: 'Bandaged up (+25 health)', placed: null };
  }
  if (recipe.id === 'campfire') {
    // A fire built near home goes on the old stone hearth at the clearing's
    // heart — the one place every player learns to come back to.
    const home = world.clearing;
    const nearHome = dist(player.x, player.y, home.x, home.y) < 240;
    const fire = nearHome
      ? { x: home.x, y: home.y, fuel: FIRE.fuelStart }
      : { x: player.x + Math.cos(player.facing) * 46, y: player.y + Math.sin(player.facing) * 46, fuel: FIRE.fuelStart };
    if (inPond(world, fire.x, fire.y)) {
      fire.x = player.x;
      fire.y = player.y;
    }
    player.firesLit += 1;
    return { ok: true, message: 'Campfire lit — warmth and light', placed: { kind: 'fire', ...fire } };
  }
  // A wall goes up just ahead of the player, facing the way they face.
  const wall = {
    x: player.x + Math.cos(player.facing) * 52,
    y: player.y + Math.sin(player.facing) * 52,
    hp: 40,
    maxHp: 40,
  };
  if (inPond(world, wall.x, wall.y)) return { ok: false, message: 'Too wet to build there', placed: null };
  return { ok: true, message: 'Wooden wall raised', placed: { kind: 'wall', ...wall } };
}

/** Feed `wood` into the nearest lit campfire, adding fuel. Returns true when fed. */
export function refuelFire(player, fires) {
  if ((player.inventory.wood || 0) < 1) return false;
  let best = null;
  let bestD = Infinity;
  for (const fire of fires) {
    const d = dist(player.x, player.y, fire.x, fire.y);
    if (d < 80 && d < bestD) {
      best = fire;
      bestD = d;
    }
  }
  if (!best) return false;
  player.inventory.wood -= 1;
  best.fuel = Math.min(FIRE.fuelMax, best.fuel + FIRE.refuelSeconds);
  return true;
}
