// Emberfall Vale — rendering.
// One clear job: everything the eye sees — the vale, its creatures and
// fires, the day-night light, the weather, the HUD and the title, pause,
// game-over and victory screens. Nothing here changes the simulation.

import {
  VIEW_W, VIEW_H, WORLD_W, WORLD_H, COLORS, DAY_LENGTH, DAYLIGHT,
  DAYS_TO_WIN, PLAYER, FIRE, TORCH_LIGHT_RADIUS, PLAYER_LIGHT_RADIUS,
} from './config.js';
import { clamp, lerp } from './random.js';
import { isDay, daylightFraction, dayTimeOf } from './world.js';
import { RECIPES, craftBlockReason } from './crafting.js';
import { swingReach } from './player.js';

let lightCanvas = null;
let lightCtx = null;

/**
 * Pre-render the still ground once per world: grass, meadow and dirt
 * patches, flowers and the sandy shore around the pond. Water, trees and
 * everything that moves is drawn live on top.
 */
export function buildTerrain(world) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const g = canvas.getContext('2d');
  g.fillStyle = COLORS.grass;
  g.fillRect(0, 0, WORLD_W, WORLD_H);
  for (const patch of world.patches) {
    g.fillStyle = patch.kind === 'meadow' ? COLORS.meadow : patch.kind === 'dirt' ? COLORS.dirt : COLORS.grassDark;
    g.globalAlpha = 0.55;
    g.beginPath();
    g.ellipse(patch.x, patch.y, patch.r, patch.r * 0.7, patch.r * 0.13, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // Sandy shore around the pond.
  g.fillStyle = COLORS.sand;
  g.beginPath();
  g.ellipse(world.pond.x, world.pond.y, world.pond.rx + 26, world.pond.ry + 20, 0, 0, Math.PI * 2);
  g.fill();
  // Grass dabs for texture.
  for (let i = 0; i < 900; i += 1) {
    const x = (i * 7919) % WORLD_W;
    const y = (i * 104729) % WORLD_H;
    g.fillStyle = i % 3 === 0 ? COLORS.grassDark : COLORS.meadow;
    g.globalAlpha = 0.35;
    g.fillRect(x, y, 3, 6);
  }
  g.globalAlpha = 1;
  for (const flower of world.flowers) {
    g.fillStyle = flower.color;
    g.beginPath();
    g.arc(flower.x, flower.y, flower.size, 0, Math.PI * 2);
    g.fill();
  }
  // The stone ring of the old campfire clearing.
  g.strokeStyle = '#6f6f76';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(world.clearing.x, world.clearing.y, 46, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#8d8d94';
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2;
    g.beginPath();
    g.arc(world.clearing.x + Math.cos(a) * 46, world.clearing.y + Math.sin(a) * 46, 6, 0, Math.PI * 2);
    g.fill();
  }
  return canvas;
}

/** Draw the whole frame for `state` onto `ctx`. */
export function render(ctx, state) {
  const { player } = state;
  const camX = clamp(player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W) + state.shakeX;
  const camY = clamp(player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H) + state.shakeY;
  state.camera.x = camX;
  state.camera.y = camY;
  ctx.save();
  ctx.translate(-camX, -camY);

  ctx.drawImage(state.terrain, 0, 0);
  drawPond(ctx, state);
  drawNodes(ctx, state);
  drawWalls(ctx, state);
  drawFires(ctx, state);
  drawWolves(ctx, state);
  drawPlayer(ctx, state);
  drawParticles(ctx, state);
  drawFloaters(ctx, state);
  ctx.restore();

  drawLighting(ctx, state, camX, camY);
  drawWeather(ctx, state);
  if (state.screen === 'play' || state.screen === 'paused') drawHud(ctx, state);
  drawMessages(ctx, state);
  if (state.screen === 'title') drawTitle(ctx, state);
  if (state.screen === 'over') drawEndScreen(ctx, state, false);
  if (state.screen === 'win') drawEndScreen(ctx, state, true);
  if (state.screen === 'paused') drawPaused(ctx);
}

function drawPond(ctx, state) {
  const { pond } = state.world;
  const t = state.time;
  ctx.fillStyle = COLORS.waterDeep;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.water;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx - 12, pond.ry - 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Slow ripples, deterministic in the run's own clock.
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const phase = ((t * 0.25 + i / 3) % 1);
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, (pond.rx - 20) * phase, (pond.ry - 16) * phase, 0, 0, Math.PI * 2);
    ctx.globalAlpha = 0.3 * (1 - phase);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawNodes(ctx, state) {
  const t = state.time;
  for (const node of state.world.nodes) {
    // Berry bushes and fiber regrow at dawn; while they are bare, hide them.
    if (node.hp <= 0 && (node.kind === 'bush' || node.kind === 'fiber')) continue;
    const sway = Math.sin(t * 1.2 + node.sway) * 0.02;
    ctx.save();
    ctx.translate(node.x, node.y);
    ctx.rotate(sway);
    if (node.hp <= 0 && node.kind === 'tree') drawStump(ctx, node);
    else if (node.hp <= 0 && node.kind === 'rock') drawRubble(ctx, node);
    else if (node.kind === 'tree') drawTree(ctx, node, t);
    else if (node.kind === 'rock') drawRock(ctx, node);
    else if (node.kind === 'bush') drawBush(ctx, node);
    else drawFiber(ctx, node, t);
    ctx.restore();
    if (node.hp > 0 && node.hp < node.maxHp) {
      ctx.fillStyle = 'rgba(20,16,10,0.8)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('·'.repeat(node.hp), node.x, node.y + 34);
    }
  }
}

/** A felled tree leaves a stump behind. */
function drawStump(ctx, node) {
  const s = node.size;
  ctx.fillStyle = '#6b4a2f';
  ctx.beginPath();
  ctx.ellipse(0, 6 * s, 12 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a8845c';
  ctx.beginPath();
  ctx.ellipse(0, 4 * s, 9 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** A mined-out rock leaves rubble behind. */
function drawRubble(ctx, node) {
  const s = node.size;
  ctx.fillStyle = COLORS.rockDark;
  ctx.beginPath();
  ctx.moveTo(-14 * s, 8 * s);
  ctx.lineTo(-4 * s, -2 * s);
  ctx.lineTo(8 * s, 6 * s);
  ctx.lineTo(2 * s, 10 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.rock;
  ctx.beginPath();
  ctx.arc(10 * s, 6 * s, 5 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawTree(ctx, node, t) {
  const s = node.size;
  ctx.fillStyle = node.pine ? COLORS.pineTrunk : COLORS.oakTrunk;
  ctx.fillRect(-4 * s, -6 * s, 8 * s, 22 * s);
  if (node.pine) {
    ctx.fillStyle = COLORS.pine;
    for (let i = 0; i < 3; i += 1) {
      const w = (34 - i * 9) * s;
      const y = (-8 - i * 16) * s;
      ctx.beginPath();
      ctx.moveTo(-w / 2, y + 14 * s);
      ctx.lineTo(0, y - 8 * s);
      ctx.lineTo(w / 2, y + 14 * s);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.fillStyle = COLORS.oak;
    ctx.beginPath();
    ctx.arc(0, -20 * s, 20 * s, 0, Math.PI * 2);
    ctx.arc(-16 * s, -10 * s, 13 * s, 0, Math.PI * 2);
    ctx.arc(16 * s, -10 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5d8a3e';
    ctx.beginPath();
    ctx.arc(-6 * s, -26 * s, 9 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  if (node.hp < node.maxHp) {
    ctx.strokeStyle = 'rgba(240,220,180,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6 * s, 4 * s);
    ctx.lineTo(4 * s, 12 * s);
    ctx.stroke();
  }
}

function drawRock(ctx, node) {
  const s = node.size;
  ctx.fillStyle = COLORS.rockDark;
  ctx.beginPath();
  ctx.moveTo(-20 * s, 10 * s);
  ctx.lineTo(-12 * s, -14 * s);
  ctx.lineTo(8 * s, -18 * s);
  ctx.lineTo(20 * s, 2 * s);
  ctx.lineTo(12 * s, 12 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.rock;
  ctx.beginPath();
  ctx.moveTo(-14 * s, 6 * s);
  ctx.lineTo(-8 * s, -12 * s);
  ctx.lineTo(6 * s, -14 * s);
  ctx.lineTo(14 * s, 0 * s);
  ctx.lineTo(6 * s, 8 * s);
  ctx.closePath();
  ctx.fill();
  if (node.hp < node.maxHp) {
    ctx.strokeStyle = 'rgba(30,30,36,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4 * s, -10 * s);
    ctx.lineTo(2 * s, 2 * s);
    ctx.lineTo(-2 * s, 8 * s);
    ctx.stroke();
  }
}

function drawBush(ctx, node) {
  const s = node.size;
  ctx.fillStyle = '#3f6b2e';
  ctx.beginPath();
  ctx.arc(-10 * s, 2 * s, 12 * s, 0, Math.PI * 2);
  ctx.arc(10 * s, 2 * s, 12 * s, 0, Math.PI * 2);
  ctx.arc(0, -8 * s, 14 * s, 0, Math.PI * 2);
  ctx.fill();
  if (node.hp > 0) {
    ctx.fillStyle = COLORS.berry;
    for (const [bx, by] of [[-12, -4], [4, -12], [12, 4], [-2, 6]]) {
      ctx.beginPath();
      ctx.arc(bx * s, by * s, 4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFiber(ctx, node, t) {
  const s = node.size;
  ctx.strokeStyle = COLORS.fiber;
  ctx.lineWidth = 3;
  for (let i = -2; i <= 2; i += 1) {
    const bend = Math.sin(t * 1.6 + node.sway + i) * 3;
    ctx.beginPath();
    ctx.moveTo(i * 6 * s, 8 * s);
    ctx.quadraticCurveTo(i * 6 * s + bend, -6 * s, i * 7 * s + bend * 1.6, -14 * s);
    ctx.stroke();
  }
}

function drawWalls(ctx, state) {
  for (const wall of state.walls) {
    ctx.fillStyle = '#7a5c36';
    ctx.fillRect(wall.x - 24, wall.y - 20, 48, 40);
    ctx.fillStyle = COLORS.wall;
    ctx.fillRect(wall.x - 21, wall.y - 17, 42, 34);
    ctx.strokeStyle = '#5d4526';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(wall.x + i * 14, wall.y - 17);
      ctx.lineTo(wall.x + i * 14, wall.y + 17);
      ctx.stroke();
    }
    if (wall.hp < wall.maxHp) {
      ctx.fillStyle = 'rgba(20,16,10,0.75)';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${wall.hp}/${wall.maxHp}`, wall.x, wall.y - 26);
    }
  }
}

function drawFires(ctx, state) {
  const t = state.time;
  for (const fire of state.fires) {
    if (fire.fuel <= 0) {
      ctx.fillStyle = '#4a4a4a';
      ctx.beginPath();
      ctx.arc(fire.x, fire.y, 10, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.fillStyle = '#8d8d94';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fire.x + Math.cos(a) * 20, fire.y + Math.sin(a) * 20, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(fire.x - 12, fire.y + 8);
    ctx.lineTo(fire.x + 12, fire.y - 6);
    ctx.moveTo(fire.x + 12, fire.y + 8);
    ctx.lineTo(fire.x - 12, fire.y - 6);
    ctx.stroke();
    const flicker = 1 + Math.sin(t * 9 + fire.x) * 0.12 + Math.sin(t * 23 + fire.y) * 0.08;
    const h = 30 * flicker * Math.min(1, fire.fuel / 30 + 0.3);
    ctx.fillStyle = '#e86a1d';
    ctx.beginPath();
    ctx.moveTo(fire.x - 11, fire.y);
    ctx.quadraticCurveTo(fire.x - 8, fire.y - h * 0.7, fire.x, fire.y - h);
    ctx.quadraticCurveTo(fire.x + 8, fire.y - h * 0.7, fire.x + 11, fire.y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f6c945';
    ctx.beginPath();
    ctx.moveTo(fire.x - 6, fire.y);
    ctx.quadraticCurveTo(fire.x - 4, fire.y - h * 0.45, fire.x, fire.y - h * 0.62);
    ctx.quadraticCurveTo(fire.x + 4, fire.y - h * 0.45, fire.x + 6, fire.y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawWolves(ctx, state) {
  const t = state.time;
  for (const wolf of state.wolves) {
    const moving = Math.hypot(wolf.vx, wolf.vy) > 10;
    const bob = moving ? Math.sin(t * 12 + wolf.x * 0.1) * 2 : 0;
    const dir = wolf.vx >= 0 ? 1 : -1;
    ctx.save();
    ctx.translate(wolf.x, wolf.y + bob);
    ctx.scale(dir, 1);
    // Tail.
    ctx.strokeStyle = '#3a3340';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-14, -2);
    ctx.quadraticCurveTo(-26, -6 + bob, -24, 4);
    ctx.stroke();
    // Body.
    ctx.fillStyle = wolf.flash > 0 ? '#e8e8e8' : '#4a4450';
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs.
    ctx.strokeStyle = '#3a3340';
    ctx.lineWidth = 4;
    const step = moving ? Math.sin(t * 14 + wolf.x * 0.1) * 4 : 0;
    for (const [lx, off] of [[-10, step], [10, -step]]) {
      ctx.beginPath();
      ctx.moveTo(lx, 6);
      ctx.lineTo(lx + off, 14);
      ctx.stroke();
    }
    // Head, ears, snout.
    ctx.fillStyle = wolf.flash > 0 ? '#e8e8e8' : '#554e5e';
    ctx.beginPath();
    ctx.arc(16, -6, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(10, -14);
    ctx.lineTo(13, -22);
    ctx.lineTo(17, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a3340';
    ctx.beginPath();
    ctx.ellipse(25, -4, 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eyes: amber, glowing — the thing you see first in the dark.
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.arc(19, -8, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (wolf.hp < 30) {
      ctx.fillStyle = 'rgba(20,16,10,0.7)';
      ctx.fillRect(wolf.x - 16, wolf.y - 34, 32, 5);
      ctx.fillStyle = COLORS.danger;
      ctx.fillRect(wolf.x - 16, wolf.y - 34, 32 * (wolf.hp / 30), 5);
    }
  }
}

function drawPlayer(ctx, state) {
  const { player } = state;
  const t = state.time;
  const moving = player.moving;
  const stepPhase = moving ? Math.sin(t * 11) * 4 : 0;
  ctx.save();
  ctx.translate(player.x, player.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Feet.
  ctx.fillStyle = '#4a3626';
  ctx.fillRect(-9, 8 + stepPhase * 0.4, 7, 8);
  ctx.fillRect(2, 8 - stepPhase * 0.4, 7, 8);
  // Cloak.
  ctx.fillStyle = player.hurtTimer > 0 && Math.floor(t * 12) % 2 === 0 ? '#c95a4a' : '#3e7d5a';
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.quadraticCurveTo(14, -12, 13, 10);
  ctx.lineTo(-13, 10);
  ctx.quadraticCurveTo(-14, -12, 0, -22);
  ctx.closePath();
  ctx.fill();
  // Belt and satchel.
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(-12, -2, 24, 4);
  ctx.fillStyle = '#8a6b48';
  ctx.fillRect(6, 0, 9, 10);
  // Hood, turned toward where the player faces.
  const fx = Math.cos(player.facing);
  const fy = Math.sin(player.facing);
  ctx.fillStyle = '#2f6247';
  ctx.beginPath();
  ctx.arc(fx * 3, -16 + fy * 2, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2d8a0';
  ctx.beginPath();
  ctx.arc(fx * 5, -15 + fy * 2, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c2417';
  ctx.beginPath();
  ctx.arc(fx * 6.5, -16 + fy * 2, 1.3, 0, Math.PI * 2);
  ctx.fill();
  // Torch flame in the off hand.
  if (player.tools.torch) {
    const fl = 1 + Math.sin(t * 10) * 0.15;
    ctx.fillStyle = '#e86a1d';
    ctx.beginPath();
    ctx.moveTo(-16, -8);
    ctx.quadraticCurveTo(-18, -16 * fl, -14, -20 * fl);
    ctx.quadraticCurveTo(-10, -14, -12, -8);
    ctx.closePath();
    ctx.fill();
  }
  // The swing: a sweeping arc in the facing direction.
  if (player.swingTimer > 0) {
    const progress = 1 - player.swingTimer / 0.35;
    const arc = player.swingAngle - 0.9 + progress * 1.8;
    const reach = swingReach(player);
    ctx.strokeStyle = 'rgba(246,232,196,0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, reach * (0.6 + progress * 0.4), arc - 0.35, arc + 0.35);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px system-ui, sans-serif';
  for (const f of state.floaters) {
    const alpha = Math.max(0, f.life / f.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

/** Day tint and night darkness, with warm holes cut around every light. */
function drawLighting(ctx, state, camX, camY) {
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW_W;
    lightCanvas.height = VIEW_H;
    lightCtx = lightCanvas.getContext('2d');
  }
  const day = isDay(state);
  const frac = daylightFraction(state);
  const g = lightCtx;
  g.clearRect(0, 0, VIEW_W, VIEW_H);
  g.globalCompositeOperation = 'source-over';
  if (day) {
    // Golden hour near dawn and dusk; bright and clear at noon.
    const warmth = 1 - Math.abs(frac - 0.5) * 2;
    g.fillStyle = `rgba(232, 164, 60, ${0.10 * warmth})`;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  } else {
    // Night: deep blue dark, lighter just after dusk and before dawn.
    const dark = 0.62 - 0.18 * Math.abs(frac - 0.5) * 2;
    g.fillStyle = `rgba(8, 12, 34, ${dark})`;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    // Cut a hole of light around every flame and the player.
    g.globalCompositeOperation = 'destination-out';
    const holes = [];
    for (const fire of state.fires) {
      if (fire.fuel > 0) holes.push({ x: fire.x - camX, y: fire.y - camY, r: FIRE.lightRadius, a: 0.95 });
    }
    holes.push({ x: state.player.x - camX, y: state.player.y - camY, r: PLAYER_LIGHT_RADIUS, a: 0.5 });
    if (state.player.tools.torch) {
      holes.push({ x: state.player.x - camX, y: state.player.y - camY, r: TORCH_LIGHT_RADIUS, a: 0.85 });
    }
    for (const hole of holes) {
      const grad = g.createRadialGradient(hole.x, hole.y, 10, hole.x, hole.y, hole.r);
      grad.addColorStop(0, `rgba(0,0,0,${hole.a})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    // Warm tint inside the firelight.
    for (const fire of state.fires) {
      if (fire.fuel <= 0) continue;
      const fx = fire.x - camX;
      const fy = fire.y - camY;
      const grad = g.createRadialGradient(fx, fy, 8, fx, fy, FIRE.lightRadius);
      grad.addColorStop(0, 'rgba(232, 140, 40, 0.20)');
      grad.addColorStop(1, 'rgba(232, 140, 40, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(fx, fy, FIRE.lightRadius, 0, Math.PI * 2);
      g.fill();
    }
    // Fireflies, deterministic in the run's clock.
    g.fillStyle = 'rgba(190, 230, 120, 0.8)';
    for (let i = 0; i < 26; i += 1) {
      const fx = ((i * 397 + state.time * 12 * (1 + (i % 3) * 0.3)) % (VIEW_W + 80)) - 40;
      const fy = 90 + ((i * 211) % 480) + Math.sin(state.time * 0.7 + i * 2.4) * 18;
      g.globalAlpha = 0.35 + 0.35 * Math.sin(state.time * 2 + i);
      g.beginPath();
      g.arc(fx, fy, 2, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  ctx.drawImage(lightCanvas, 0, 0);
  // Vignette, always: the vale has edges.
  const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawWeather(ctx, state) {
  if (state.weather.kind !== 'rain') return;
  ctx.strokeStyle = 'rgba(180, 200, 230, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const drop of state.weather.drops) {
    ctx.moveTo(drop.x, drop.y);
    ctx.lineTo(drop.x - 6, drop.y + 16);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(40, 60, 90, 0.12)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// ---- HUD ----

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.hudPanel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 232, 196, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x + 1, y + 1, Math.max(0, (w - 2) * clamp(frac, 0, 1)), h - 2, 5);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h - 5);
  ctx.textAlign = 'right';
  ctx.fillText(value, x + w - 6, y + h - 5);
}

function drawHud(ctx, state) {
  const { player } = state;
  // Top-left: the three vitals.
  panel(ctx, 14, 12, 268, 92);
  bar(ctx, 26, 24, 244, 18, player.hp / 100, '#d84a3a', '♥ Health', `${Math.ceil(player.hp)}`);
  bar(ctx, 26, 48, 244, 18, player.hunger / 100, '#e8a33d', '🍖 Hunger', `${Math.ceil(player.hunger)}`);
  bar(ctx, 26, 72, 244, 18, player.warmth / 100, '#5aa8d8', '🔥 Warmth', `${Math.ceil(player.warmth)}`);

  // Top-center: the day dial — text above, the sun/moon arc below it.
  const day = state.day;
  const frac = daylightFraction(state);
  const night = !isDay(state);
  panel(ctx, VIEW_W / 2 - 150, 12, 300, 76);
  ctx.fillStyle = COLORS.parchment;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${day} of ${DAYS_TO_WIN} — ${night ? 'Night' : 'Day'}`, VIEW_W / 2, 34);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = night ? '#9db8e8' : '#e8a33d';
  const phaseText = night
    ? `Dawn in ${Math.ceil(DAY_LENGTH - dayTimeOf(state))}s — hold the fire`
    : `Night falls in ${Math.ceil(DAYLIGHT - dayTimeOf(state))}s`;
  ctx.fillText(phaseText, VIEW_W / 2, 54);
  // Sun/moon arc, riding low in the panel so it never touches the text.
  ctx.strokeStyle = 'rgba(246,232,196,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(VIEW_W / 2, 82, 16, Math.PI, 0);
  ctx.stroke();
  const arcA = Math.PI + frac * Math.PI;
  const ox = VIEW_W / 2 + Math.cos(arcA) * 16;
  const oy = 82 + Math.sin(arcA) * 16;
  ctx.fillStyle = night ? '#dfe8ff' : '#f6c945';
  ctx.beginPath();
  ctx.arc(ox, oy, 5, 0, Math.PI * 2);
  ctx.fill();

  // Top-right: score.
  panel(ctx, VIEW_W - 214, 12, 200, 58);
  ctx.fillStyle = COLORS.parchment;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`Score ${state.score.total}`, VIEW_W - 28, 34);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`🐺 ${state.score.wolvesSlain} slain · 🌲 ${state.score.gathered} gathered`, VIEW_W - 28, 54);

  // Bottom-center: the pack.
  const items = [
    ['🪵', 'Wood', player.inventory.wood],
    ['🪨', 'Stone', player.inventory.stone],
    ['🌾', 'Fiber', player.inventory.fiber],
    ['🫐', 'Berries', player.inventory.berry],
    ['🥩', 'Meat', player.inventory.meat],
    ['🍖', 'Cooked', player.inventory.cooked],
  ];
  const slotW = 74;
  const invW = items.length * slotW + 16;
  const invX = VIEW_W / 2 - invW / 2;
  const invY = VIEW_H - 64;
  panel(ctx, invX, invY, invW, 52);
  ctx.textAlign = 'center';
  items.forEach(([icon, name, count], i) => {
    const x = invX + 8 + i * slotW + slotW / 2;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(icon, x, invY + 24);
    ctx.fillStyle = count > 0 ? COLORS.parchment : 'rgba(246,232,196,0.45)';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`${count}`, x, invY + 44);
    ctx.fillStyle = 'rgba(246,232,196,0.6)';
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(name, x, invY + 14);
  });
  // Tools owned, shown beside the pack.
  const tools = [];
  if (player.tools.axe) tools.push('🪓 Axe');
  if (player.tools.spear) tools.push('🔱 Spear');
  if (player.tools.torch) tools.push('🔥 Torch');
  if (tools.length > 0) {
    ctx.fillStyle = COLORS.parchment;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(tools.join('  '), invX, invY - 8);
  }

  // Right: the craft panel — the vale's workbench, always in view.
  if (state.showCraft) drawCraftPanel(ctx, state);

  // Bottom-left: the objective and the nearest hint.
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillStyle = '#fff';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 4;
  ctx.fillText(state.objective, 16, VIEW_H - 78);
  if (state.hint) {
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(state.hint, 16, VIEW_H - 58);
  }
  ctx.shadowBlur = 0;
  if (state.weather.kind === 'rain') {
    ctx.fillStyle = '#b8c8e8';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('🌧 Rain — the cold bites harder', 16, VIEW_H - 100);
  }
}

function drawCraftPanel(ctx, state) {
  const { player } = state;
  const x = VIEW_W - 262;
  const y = 104;
  const rowH = 44;
  const h = 34 + RECIPES.length * rowH + 8;
  panel(ctx, x, y, 248, h);
  ctx.fillStyle = COLORS.parchment;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Craft — press 1–7', x + 12, y + 22);
  RECIPES.forEach((recipe, i) => {
    const ry = y + 34 + i * rowH;
    const reason = craftBlockReason(recipe, player, state.fires);
    const ok = reason === '';
    ctx.fillStyle = ok ? 'rgba(246,232,196,0.14)' : 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.roundRect(x + 6, ry, 236, rowH - 6, 6);
    ctx.fill();
    ctx.fillStyle = ok ? '#fff' : 'rgba(255,255,255,0.55)';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(recipe.icon, x + 12, ry + 24);
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`${recipe.key} · ${recipe.name}`, x + 38, ry + 18);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = ok ? '#ffe9b0' : 'rgba(255,233,176,0.6)';
    const cost = Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    ctx.fillText(ok ? cost : reason, x + 38, ry + 34);
  });
}

function drawMessages(ctx, state) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 16px Georgia, serif';
  let y = 96;
  for (const msg of state.messages) {
    const alpha = clamp(msg.life / 1.2, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 6;
    ctx.fillText(msg.text, VIEW_W / 2, y);
    y += 24;
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(10, 14, 8, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.parchment;
  ctx.font = 'bold 64px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 12;
  ctx.fillText('EMBERFALL VALE', VIEW_W / 2, 190);
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText('Gather by day. Build by dusk. Survive the night.', VIEW_W / 2, 232);
  ctx.shadowBlur = 0;
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  const lines = [
    'WASD / arrows — walk · Shift — sprint · Mouse — aim · Click / Space — swing at wolves',
    'E — gather · 1–7 — craft · B — eat berries · M — mute · P — pause',
    'Chop wood, mine stone, pick berries. Craft an axe, a torch, a spear —',
    'raise a campfire before dark. The shade wolves hunt at night,',
    'and the cold bites anyone far from the fire. Survive 5 days.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 300 + i * 28));
  const pulse = 0.65 + 0.35 * Math.sin(state.time * 3);
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillStyle = COLORS.accent;
  ctx.fillText('Click or press Enter to begin', VIEW_W / 2, 500);
  ctx.globalAlpha = 1;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('An original game — no network, no downloads, everything drawn here.', VIEW_W / 2, 540);
}

function drawEndScreen(ctx, state, won) {
  ctx.fillStyle = won ? 'rgba(20, 30, 12, 0.72)' : 'rgba(12, 8, 8, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffe9b0' : '#e8a33d';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(won ? 'THE VALE IS YOURS' : 'THE VALE CLAIMS YOU', VIEW_W / 2, 200);
  ctx.fillStyle = COLORS.parchment;
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText(
    won ? 'Five dawns survived — Wren walks home at last.' : state.overReason || 'The night was too much.',
    VIEW_W / 2,
    246,
  );
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  const stats = [
    `Days survived: ${state.score.daysSurvived} of ${DAYS_TO_WIN}`,
    `Wolves slain: ${state.score.wolvesSlain} · Gathered: ${state.score.gathered} · Crafted: ${state.score.crafted}`,
    `Campfires lit: ${state.player.firesLit} · Final score: ${state.score.total}`,
  ];
  stats.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 310 + i * 30));
  const pulse = 0.65 + 0.35 * Math.sin(state.time * 3);
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillStyle = COLORS.accent;
  ctx.fillText('Press R to play again', VIEW_W / 2, 450);
  ctx.globalAlpha = 1;
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10, 10, 10, 0.5)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.parchment;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText('Paused', VIEW_W / 2, VIEW_H / 2 - 10);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Press P to resume', VIEW_W / 2, VIEW_H / 2 + 30);
}
