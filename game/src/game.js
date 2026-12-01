// Emberfall Vale — the simulation.
// One clear job: the game's state and its fixed-step update — the day clock,
// gathering, combat, wolves, fires, hunger and warmth, winning and dying.
// Drawing lives in render.js; browser wiring lives in main.js.

import {
  DAY_LENGTH, DAYLIGHT, DAYS_TO_WIN, PLAYER, GATHER, SCORE, WOLF,
} from './config.js';
import { makeRng, clamp, dist, angleTo } from './random.js';
import {
  generateWorld, nodeAlive, regrowNodes, isDay, dayTimeOf, daylightFraction,
  makeWeather, stepWeather,
} from './world.js';
import {
  makePlayer, give, stepPlayer, hurtPlayer, eat, gatherSeconds, startSwing,
  swingReach, swingDamage,
} from './player.js';
import { wolvesForNight, makeWolf, stepWolves, scatterWolves, hurtWolf } from './wolves.js';
import { RECIPES, craft, refuelFire } from './crafting.js';
import * as sfx from './audio.js';

/** A fresh run: day 1, dawn, the vale just grown from `seed`. */
export function createGame(seed) {
  const world = generateWorld(seed);
  const player = makePlayer(world);
  return {
    seed,
    world,
    weather: makeWeather(seed),
    player,
    wolves: [],
    fires: [],
    walls: [],
    particles: [],
    floaters: [],
    messages: [],
    time: 0,
    day: 1,
    wasDay: true,
    screen: 'title',
    paused: false,
    showCraft: true,
    muted: false,
    overReason: '',
    lastHarm: '',
    objective: 'Gather wood, stone and berries before dark.',
    hint: 'Walk to a tree and press E to chop it.',
    score: { total: 0, gathered: 0, crafted: 0, wolvesSlain: 0, daysSurvived: 0, wallsBuilt: 0 },
    camera: { x: 0, y: 0 },
    shake: 0,
    shakeX: 0,
    shakeY: 0,
    rng: makeRng(seed ^ 0x51ab),
    terrain: null,
    spawnQueue: 0,
  };
}

/** The live score: days, wolves, gathering and crafting, all counted. */
export function computeScore(state) {
  const s = state.score;
  return (
    s.daysSurvived * SCORE.perDaySurvived +
    s.wolvesSlain * SCORE.perWolf +
    s.gathered * SCORE.perGather +
    s.crafted * SCORE.perCraft +
    s.wallsBuilt * SCORE.perWallBuilt
  );
}

export function addMessage(state, text) {
  state.messages.push({ text, life: 4 });
  if (state.messages.length > 3) state.messages.shift();
}

export function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color: color || '#fff', life: 1.1, maxLife: 1.1 });
}

function burst(state, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = state.rng() * Math.PI * 2;
    const v = speed * (0.4 + state.rng() * 0.6);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 20,
      life: 0.5 + state.rng() * 0.4,
      maxLife: 0.9,
      size: 2 + state.rng() * 2.5,
      color,
    });
  }
}

/** The nearest living node within `range` of the player, or null. */
export function nearestNode(state, range) {
  let best = null;
  let bestD = range;
  for (const node of state.world.nodes) {
    if (!nodeAlive(node)) continue;
    const d = dist(state.player.x, state.player.y, node.x, node.y);
    if (d < bestD) {
      best = node;
      bestD = d;
    }
  }
  return best;
}

/** The nearest living node of `kind` anywhere in the vale, or null. */
export function nearestNodeOfKind(state, kind) {
  let best = null;
  let bestD = Infinity;
  for (const node of state.world.nodes) {
    if (node.kind !== kind || !nodeAlive(node)) continue;
    const d = dist(state.player.x, state.player.y, node.x, node.y);
    if (d < bestD) {
      best = node;
      bestD = d;
    }
  }
  return best;
}

/** One fixed step of the run. `input` is the plain state input.js builds. */
export function stepGame(state, input, dt) {
  if (state.screen !== 'play' || state.paused) return;
  const { player } = state;
  state.time += dt;
  const day = Math.floor(state.time / DAY_LENGTH) + 1;
  const dayChanged = day !== state.day;
  state.day = day;

  // Dawn breaks: a new day, bushes regrow, the wolves scatter, a day survived.
  const dayNow = isDay(state);
  if (dayNow && !state.wasDay) {
    scatterWolves(state.wolves, player);
    state.wolves = [];
    regrowNodes(state.world);
    state.score.daysSurvived += 1;
    state.score.total = computeScore(state);
    addMessage(state, `Dawn of day ${day} — you survived the night.`);
    sfx.sfxDawn();
    if (day > DAYS_TO_WIN) {
      state.screen = 'win';
      return;
    }
  }
  // Dusk falls: the hunt begins.
  if (!dayNow && state.wasDay) {
    const count = wolvesForNight(day);
    for (let i = 0; i < count; i += 1) state.wolves.push(makeWolf(state.rng, player));
    addMessage(state, `Night falls — ${count} shade ${count === 1 ? 'wolf hunts' : 'wolves hunt'}. Stay by the fire!`);
    sfx.sfxDusk();
  }
  state.wasDay = dayNow;
  if (dayChanged && dayNow) state.objective = `Day ${day} of ${DAYS_TO_WIN} — gather, build, be ready for dark.`;

  stepWeather(state.weather, dt, day);

  // Movement and the body's needs.
  stepPlayer(player, input, dt, state.world, state.walls, state.fires, state.weather, !dayNow);
  if (player.hunger <= 0) state.lastHarm = 'hunger';
  if (player.warmth <= 0) state.lastHarm = 'cold';
  if (player.dead) return endRun(state, state.lastHarm || 'hunger');

  // A swing: the arc lands the instant it starts.
  if (input.swingQueued) {
    const angle = input.aimAngle !== undefined ? input.aimAngle : player.facing;
    if (startSwing(player, angle)) {
      sfx.sfxSwing();
      const reach = swingReach(player);
      const damage = swingDamage(player);
      for (let i = state.wolves.length - 1; i >= 0; i -= 1) {
        const wolf = state.wolves[i];
        const d = dist(player.x, player.y, wolf.x, wolf.y);
        if (d > reach + 16) continue;
        const toWolf = angleTo(player.x, player.y, wolf.x, wolf.y);
        let diff = Math.abs(toWolf - angle);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff > PLAYER.swingArc) continue;
        addFloater(state, wolf.x, wolf.y - 24, `-${damage}`, '#ffd34d');
        burst(state, wolf.x, wolf.y, '#ffd34d', 6, 120);
        if (hurtWolf(wolf, damage, toWolf)) {
          state.wolves.splice(i, 1);
          state.score.wolvesSlain += 1;
          state.score.total = computeScore(state);
          give(player, 'meat', 1);
          addFloater(state, wolf.x, wolf.y - 40, '+1 Meat', '#ff9d8a');
          addMessage(state, 'Wolf slain — +1 raw meat.');
          sfx.sfxHit();
        } else {
          sfx.sfxHit();
        }
      }
    }
  }

  // Gathering: E starts a timed action on the nearest node, or feeds a fire.
  if (input.interactQueued && !player.action) {
    const node = nearestNode(state, PLAYER.gatherRange);
    if (node) {
      player.action = { node, t: 0, dur: gatherSeconds(player, node) };
    } else if (refuelFire(player, state.fires)) {
      addMessage(state, 'Fed the campfire (+60s of fuel).');
      sfx.sfxFire();
    }
  }
  // Moving cancels a gather; standing still works it through.
  if (player.action) {
    if (player.moving) {
      player.action = null;
    } else {
      player.action.t += dt;
      if (player.action.t >= player.action.dur) {
        finishGather(state, player.action.node);
        player.action = null;
      }
    }
  }

  // Wolves hunt, bite, and chew on walls in their way.
  const nightFrac = dayNow ? 0 : daylightFraction(state);
  const events = stepWolves(state.wolves, dt, player, state.fires, player.tools.torch, nightFrac, state.rng, state.world);
  if (events.growled) sfx.sfxGrowl();
  if (events.attacked) {
    const damage = WOLF.damage + WOLF.damagePerDay * (day - 1);
    state.lastHarm = 'wolf';
    state.shake = 0.35;
    if (hurtPlayer(player, damage)) return endRun(state, 'wolf');
    addFloater(state, player.x, player.y - 30, `-${damage}`, '#ff6b5e');
    sfx.sfxHurt();
  }
  for (const wolf of state.wolves) {
    for (let i = state.walls.length - 1; i >= 0; i -= 1) {
      const wall = state.walls[i];
      if (dist(wolf.x, wolf.y, wall.x, wall.y) < 36) {
        wall.hp -= 8 * dt;
        if (wall.hp <= 0) {
          burst(state, wall.x, wall.y, '#9a7b4f', 14, 160);
          state.walls.splice(i, 1);
          addMessage(state, 'A wolf smashed through a wall!');
        }
      }
    }
  }

  // Campfires burn down; embers drift up while they live.
  for (let i = state.fires.length - 1; i >= 0; i -= 1) {
    const fire = state.fires[i];
    if (fire.fuel > 0) {
      fire.fuel -= dt;
      if (state.rng() < dt * 6) {
        state.particles.push({
          x: fire.x + (state.rng() - 0.5) * 16,
          y: fire.y - 6,
          vx: (state.rng() - 0.5) * 12,
          vy: -34 - state.rng() * 22,
          life: 0.7,
          maxLife: 0.7,
          size: 1.5 + state.rng() * 2,
          color: '#ffb02e',
        });
      }
      if (fire.fuel <= 0) addMessage(state, 'The campfire burns out.');
    }
  }

  // Leaves drift in the day breeze.
  if (dayNow && state.rng() < dt * 2) {
    state.particles.push({
      x: state.camera.x + state.rng() * 1280,
      y: state.camera.y - 10,
      vx: 20 + state.rng() * 30,
      vy: 40 + state.rng() * 40,
      life: 3,
      maxLife: 3,
      size: 2 + state.rng() * 2,
      color: '#7fae5a',
    });
  }

  // Particles, floaters, messages and shake all age out.
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
    const f = state.floaters[i];
    f.life -= dt;
    f.y -= 26 * dt;
    if (f.life <= 0) state.floaters.splice(i, 1);
  }
  for (let i = state.messages.length - 1; i >= 0; i -= 1) {
    state.messages[i].life -= dt;
    if (state.messages[i].life <= 0) state.messages.splice(i, 1);
  }
  state.shake = Math.max(0, state.shake - dt);
  if (state.shake > 0) {
    state.shakeX = (state.rng() - 0.5) * state.shake * 22;
    state.shakeY = (state.rng() - 0.5) * state.shake * 22;
  } else {
    state.shakeX = 0;
    state.shakeY = 0;
  }

  updateHints(state);
}

/** What the player just finished gathering, and what it is worth. */
function finishGather(state, node) {
  const { player } = state;
  if (node.kind === 'tree') {
    node.hp -= 1;
    give(player, 'wood', GATHER.woodPerHit);
    state.score.gathered += 1;
    addFloater(state, node.x, node.y - 30, `+${GATHER.woodPerHit} Wood`, '#ffe9b0');
    burst(state, node.x, node.y, '#8a6b48', 8, 90);
    sfx.sfxChop();
  } else if (node.kind === 'rock') {
    node.hp -= 1;
    give(player, 'stone', GATHER.stonePerHit);
    state.score.gathered += 1;
    addFloater(state, node.x, node.y - 26, `+${GATHER.stonePerHit} Stone`, '#d8d8de');
    burst(state, node.x, node.y, '#8d8d94', 8, 90);
    sfx.sfxMine();
  } else if (node.kind === 'bush') {
    node.hp = 0;
    node.regrow = 1;
    give(player, 'berry', GATHER.berriesPerBush);
    state.score.gathered += 1;
    addFloater(state, node.x, node.y - 26, `+${GATHER.berriesPerBush} Berries`, '#ff9db4');
    sfx.sfxPick();
  } else {
    node.hp = 0;
    node.regrow = 1;
    give(player, 'fiber', GATHER.fiberPerTuft);
    state.score.gathered += 1;
    addFloater(state, node.x, node.y - 26, `+${GATHER.fiberPerTuft} Fiber`, '#d8e88a');
    sfx.sfxPick();
  }
  state.score.total = computeScore(state);
}

/** Try a recipe by its hotkey id; returns the message the game shows. */
export function tryCraft(state, id) {
  const recipe = RECIPES.find((r) => r.id === id);
  if (!recipe) return '';
  const result = craft(recipe, state.player, state.fires, state.world);
  if (!result.ok) {
    sfx.sfxDenied();
    return result.message;
  }
  if (result.placed) {
    if (result.placed.kind === 'fire') state.fires.push(result.placed);
    else {
      state.walls.push(result.placed);
      state.score.wallsBuilt += 1;
    }
  }
  if (recipe.id === 'campfire') sfx.sfxFire();
  else sfx.sfxCraft();
  state.score.crafted += 1;
  state.score.total = computeScore(state);
  return result.message;
}

/** Eat from the pack: `item` is 'berry', 'meat' or 'cooked'. */
export function tryEat(state, item) {
  const message = eat(state.player, item);
  if (message) sfx.sfxEat();
  if (state.player.dead) endRun(state, 'hunger');
  return message;
}

/** The run ends: name the cause and open the game-over screen. */
function endRun(state, cause) {
  state.player.dead = true;
  state.screen = 'over';
  if (cause === 'wolf') state.overReason = 'A shade wolf got the better of you in the dark.';
  else if (cause === 'cold') state.overReason = 'The night cold crept in, far from any fire.';
  else state.overReason = 'Hunger hollowed you out — the vale gives, but you must take.';
  return state;
}

/** The objective line and the contextual hint under the HUD. */
function updateHints(state) {
  const { player } = state;
  const node = nearestNode(state, PLAYER.gatherRange);
  if (player.action) {
    const kinds = { tree: 'Chopping…', rock: 'Mining…', bush: 'Picking berries…', fiber: 'Gathering fiber…' };
    state.hint = kinds[player.action.node.kind] || 'Working…';
    return;
  }
  if (node) {
    const verbs = { tree: 'Press E to chop this tree', rock: 'Press E to mine this rock', bush: 'Press E to pick the berries', fiber: 'Press E to gather fiber' };
    state.hint = verbs[node.kind];
    return;
  }
  const fireNear = state.fires.some((f) => f.fuel > 0 && dist(player.x, player.y, f.x, f.y) < 90);
  if (fireNear && player.inventory.wood > 0) {
    state.hint = 'Press E near the fire to feed it wood.';
    return;
  }
  if (!isDay(state) && state.fires.length === 0) {
    state.hint = 'Night! Craft a campfire (4) before the cold and the wolves close in.';
    return;
  }
  if (player.hunger < 35 && player.inventory.berry > 0) {
    state.hint = 'Hungry — press B to eat berries, N for cooked meat.';
    return;
  }
  if (player.inventory.wood < 3) {
    state.hint = 'Find a tree — wood is everything out here.';
    return;
  }
  state.hint = '';
}
