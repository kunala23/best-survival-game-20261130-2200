// Emberfall Vale — the browser wiring.
// One clear job: own the canvas, the animation loop and the keys, and hand
// the simulation its input. The game itself lives in game.js; this file only
// connects it to a page. With ?shot=start|day|night|end it stages one
// screenshot scene instead of waiting for a player.

import { VIEW_W, VIEW_H } from './config.js';
import { createGame, stepGame, tryCraft, tryEat, addMessage } from './game.js';
import { buildTerrain, render } from './render.js';
import { makeInput, consumeInput } from './input.js';
import { stageShot } from './shots.js';
import { RECIPES } from './crafting.js';
import { ensureAudio, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') || '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : (Date.now() % 2147483647);

let state = createGame(shotName ? 20261130 : seed);
state.terrain = buildTerrain(state.world);

function startRun() {
  ensureAudio();
  if (state.screen === 'title') {
    // The title screen idles the clock for its animation; a run starts at dawn.
    state.time = 0;
    state.screen = 'play';
    addMessage(state, 'Day 1 — gather before dark.');
  }
}

function restartRun() {
  state = createGame(Date.now() % 2147483647);
  state.terrain = buildTerrain(state.world);
  window.__game = state;
  startRun();
}

const input = makeInput(canvas, (code) => {
  if (state.screen === 'title' && (code === 'Enter' || code === 'Space')) {
    startRun();
    return;
  }
  if ((state.screen === 'over' || state.screen === 'win') && code === 'KeyR') {
    restartRun();
    return;
  }
  if (state.screen !== 'play') return;
  if (code === 'KeyP') {
    state.paused = !state.paused;
    return;
  }
  if (code === 'KeyM') {
    state.muted = toggleMute();
    addMessage(state, state.muted ? 'Sound off (M to turn back on).' : 'Sound on.');
    return;
  }
  if (code === 'KeyC') {
    state.showCraft = !state.showCraft;
    return;
  }
  if (code === 'KeyB') {
    const message = tryEat(state, 'berry');
    if (message) addMessage(state, message);
    return;
  }
  if (code === 'KeyN') {
    const message = tryEat(state, 'cooked');
    if (message) addMessage(state, message);
    return;
  }
  if (code === 'KeyV') {
    const message = tryEat(state, 'meat');
    if (message) addMessage(state, message);
    return;
  }
  const recipeIndex = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7'].indexOf(code);
  if (recipeIndex >= 0) {
    const message = tryCraft(state, RECIPES[recipeIndex].id);
    if (message) addMessage(state, message);
  }
});

canvas.addEventListener('mousedown', () => {
  if (state.screen === 'title') startRun();
});

// Aim follows the mouse: the swing goes where the player looks.
function aimAngle() {
  const wx = state.camera.x + input.mouseX;
  const wy = state.camera.y + input.mouseY;
  return Math.atan2(wy - state.player.y, wx - state.player.x);
}

// For play-testing and screenshots: the live state, on the window.
window.__game = state;

if (shotName) {
  // Screenshot mode: play the scene forward synchronously, draw one frame,
  // and say so — the capture driver waits for this flag.
  stageShot(shotName, state);
  render(ctx, state);
  window.__shotReady = true;
  document.title = `shot-ready:${shotName}`;
} else {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!state.paused && state.screen === 'play') {
      input.aimAngle = aimAngle();
      stepGame(state, input, dt);
      consumeInput(input);
    } else if (state.screen === 'title' || state.screen === 'over' || state.screen === 'win') {
      // The clock idles here so the title, fireflies and prompts keep moving.
      state.time += dt;
    }
    render(ctx, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
