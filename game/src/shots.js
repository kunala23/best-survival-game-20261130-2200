// Emberfall Vale — the screenshot scenes.
// One clear job: stage the four screenshots from the real game, played
// forward by a simple autopilot from a fixed seed, so every shot is a true
// render of the game's own code and the same seed always gives the same
// frame. Nothing here is shown to the player; main.js calls it only when
// the page opens with ?shot=.

import { DAY_LENGTH, DAYLIGHT, PLAYER } from './config.js';
import { stepGame, nearestNode, nearestNodeOfKind, tryCraft, tryEat } from './game.js';
import { isDay, dayTimeOf, inPond } from './world.js';
import { makeScriptedInput } from './input.js';
import { dist, angleTo } from './random.js';

const STEP = 1 / 30;
const SHOT_SEED = 20261130;

const START_SECONDS = 5;
const DAY_SECONDS = 55;
// Night 2, just after dusk: the fire is lit, the wolves are still closing
// in, and the threat is on screen — not yet slain.
const NIGHT_TARGET_TIME = DAY_LENGTH + DAYLIGHT + 12;
const END_LIMIT_SECONDS = 700;

/**
 * Stage `name` ('start' | 'day' | 'night' | 'end') on `state` and return the
 * screen to show. The state is already a fresh game from SHOT_SEED.
 */
export function stageShot(name, state) {
  state.screen = 'play';
  if (name === 'start') {
    state.screen = 'title';
    state.time = START_SECONDS;
    return state.screen;
  }
  if (name === 'day') {
    runPilot(state, DAY_SECONDS, false);
    // Stop mid-chop so the frame shows gathering in progress: wait until
    // the pilot starts an action (it may still be walking to the next node).
    for (let i = 0; i < 300 && !state.player.action && state.screen === 'play'; i += 1) {
      stepGame(state, pilotInput(state, false), STEP);
    }
    if (state.player.action) {
      for (let i = 0; i < 8; i += 1) stepGame(state, pilotInput(state, false), STEP);
    }
    return state.screen;
  }
  if (name === 'night') {
    runPilot(state, NIGHT_TARGET_TIME, true);
    return state.screen;
  }
  // end: a reckless run — gather a little, then face the night unprepared.
  runPilot(state, END_LIMIT_SECONDS, false, true);
  return state.screen;
}

/** Play the game forward with the autopilot until `untilSeconds` of run time. */
function runPilot(state, untilSeconds, surviveNight, reckless = false) {
  const limit = Math.ceil(untilSeconds / STEP);
  for (let i = 0; i < limit; i += 1) {
    if (state.screen !== 'play') break;
    stepGame(state, pilotInput(state, surviveNight, reckless), STEP);
  }
}

/**
 * One step of autopilot input. `surviveNight` plays carefully after dark
 * (stay by the fire, fight back); `reckless` never eats, never builds, and
 * stands still once night falls.
 */
function pilotInput(state, surviveNight, reckless = false) {
  const input = makeScriptedInput();
  const { player } = state;
  const night = !isDay(state);

  if (reckless && night) return input; // Stand still in the dark. It ends badly.
  if (reckless && state.time > DAYLIGHT * 0.5) {
    // After a little gathering, wander off and wait for dark.
    steer(input, state, state.world.clearing.x + 500, state.world.clearing.y - 300);
    return input;
  }

  // Eat when hungry, cook when there is meat and a fire.
  if (!reckless) {
    if (player.hunger < 45 && player.inventory.berry > 0) tryEat(state, 'berry');
    else if (player.hunger < 55 && player.inventory.cooked > 0) tryEat(state, 'cooked');
    else if (player.inventory.meat > 0 && state.fires.some((f) => f.fuel > 0 && dist(player.x, player.y, f.x, f.y) < 90)) {
      tryCraft(state, 'cooked');
    }
  }

  // A wolf in reach gets a swing, whatever else is happening.
  let nearestWolf = null;
  let nearestWolfD = Infinity;
  for (const wolf of state.wolves) {
    const d = dist(player.x, player.y, wolf.x, wolf.y);
    if (d < nearestWolfD) {
      nearestWolf = wolf;
      nearestWolfD = d;
    }
  }
  if (nearestWolf && nearestWolfD < 110) {
    input.aimAngle = angleTo(player.x, player.y, nearestWolf.x, nearestWolf.y);
    if (nearestWolfD < 80) input.swingQueued = true;
    if (night && surviveNight) {
      // Fight from beside the fire, not out in the dark — and not standing
      // on the flames, so they stay visible in the frame.
      const fire = state.fires.find((f) => f.fuel > 0);
      if (fire) holdNearFire(input, state, fire);
      return input;
    }
  }

  // Night, played carefully: get to the fire and stay there — close enough
  // for warmth, but off to one side so the flames stay visible.
  if (night && surviveNight) {
    const fire = state.fires.find((f) => f.fuel > 0);
    if (fire) {
      if (!holdNearFire(input, state, fire) && player.inventory.wood > 0 && fire.fuel < 70) {
        input.interactQueued = true;
      }
      return input;
    }
  }

  // Craft what the moment needs, cheapest first. The campfire is built at
  // home: the pilot walks to the clearing first so the fire lands on the
  // stone hearth, where the night is survived from.
  if (!reckless) {
    if (!player.tools.axe && player.inventory.wood >= 3 && player.inventory.stone >= 1) tryCraft(state, 'axe');
    if (state.fires.length === 0 && player.inventory.wood >= 5 && player.inventory.stone >= 3) {
      const home = state.world.clearing;
      if (dist(player.x, player.y, home.x, home.y) > 120) {
        steer(input, state, home.x, home.y);
        return input;
      }
      tryCraft(state, 'campfire');
      return input;
    }
    if (!player.tools.torch && player.inventory.wood >= 1 && player.inventory.fiber >= 1) tryCraft(state, 'torch');
    if (!player.tools.spear && player.inventory.wood >= 2 && player.inventory.stone >= 2) tryCraft(state, 'spear');
  }

  // Finish a gather in progress before moving on.
  if (player.action) return input;

  // Gather the most-needed thing: wood first, then stone, fiber, berries.
  // The targets stay above what one day yields, so the pilot is still
  // gathering — not idling at home — when the day shot is taken.
  const want = [];
  if (player.inventory.wood < 14) want.push('tree');
  if (player.inventory.stone < 8) want.push('rock');
  if (player.inventory.fiber < 6) want.push('fiber');
  if (player.inventory.berry < 6) want.push('bush');
  if (player.inventory.wood < 8) want.unshift('tree');
  for (const kind of want) {
    const node = nearestNodeOfKind(state, kind);
    if (!node) continue;
    const d = dist(player.x, player.y, node.x, node.y);
    if (d < PLAYER.gatherRange - 6) {
      input.interactQueued = true;
      return input;
    }
    steer(input, state, node.x, node.y);
    return input;
  }
  // Nothing left to gather: wait by the clearing.
  steer(input, state, state.world.clearing.x, state.world.clearing.y);
  return input;
}

/** Hold a spot 45–70 px from `fire`: approach when far, step off the flames when on them. Returns true when it moved. */
function holdNearFire(input, state, fire) {
  const { player } = state;
  const d = dist(player.x, player.y, fire.x, fire.y);
  if (d > 70) {
    steer(input, state, fire.x, fire.y);
    return true;
  }
  if (d < 45) {
    const a = angleTo(fire.x, fire.y, player.x, player.y);
    steer(input, state, fire.x + Math.cos(a) * 70, fire.y + Math.sin(a) * 70);
    return true;
  }
  return false;
}

/** Steer `input` toward (tx, ty), sliding around the pond. */
function steer(input, state, tx, ty) {
  const { player } = state;
  let dx = tx - player.x;
  let dy = ty - player.y;
  const len = Math.hypot(dx, dy);
  if (len < 12) {
    input.x = 0;
    input.y = 0;
    return;
  }
  dx /= len;
  dy /= len;
  // If the step ahead is water, slide along the shore instead.
  const ahead = { x: player.x + dx * 34, y: player.y + dy * 34 };
  if (inPond(state.world, ahead.x, ahead.y)) {
    const px = -dy;
    const py = dx;
    const side = (player.x - state.world.pond.x) * px + (player.y - state.world.pond.y) * py > 0 ? 1 : -1;
    dx = px * side;
    dy = py * side;
  }
  input.x = dx;
  input.y = dy;
  input.aimAngle = Math.atan2(dy, dx);
}
