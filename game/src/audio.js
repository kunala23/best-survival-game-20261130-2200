// Emberfall Vale — sound, synthesized.
// One clear job: every sound the game makes, built from oscillators and
// filtered noise in the Web Audio API. No audio files, no network, nothing
// to load. Silent until the first user gesture creates the context.

let ctx = null;
let master = null;
let muted = false;

/** Create the audio context on the first gesture (browsers demand one). */
export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

/** Toggle the mute; returns the new muted state. */
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.32;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || !master || muted) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  } catch { /* a sound never breaks the game */ }
}

function noise(dur, vol, filterFreq, type = 'lowpass') {
  if (!ctx || !master || muted) return;
  try {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
    src.stop(ctx.currentTime + dur);
  } catch { /* a sound never breaks the game */ }
}

/** A wood knock: the chop landing. */
export function sfxChop() {
  noise(0.09, 0.5, 900);
  tone(140, 0.08, 'triangle', 0.35, 70);
}

/** A stone clink: the pick landing. */
export function sfxMine() {
  tone(1150, 0.05, 'square', 0.14, 700);
  noise(0.06, 0.3, 2400, 'highpass');
}

/** A soft pluck: berries and fiber coming free. */
export function sfxPick() {
  tone(660, 0.09, 'sine', 0.3, 990);
  tone(990, 0.12, 'sine', 0.18, 1320);
}

/** A bright clink: something crafted. */
export function sfxCraft() {
  tone(523, 0.1, 'triangle', 0.3);
  setTimeout(() => tone(784, 0.14, 'triangle', 0.3), 70);
  setTimeout(() => tone(1046, 0.18, 'triangle', 0.25), 140);
}

/** A whoosh: a swing through the air. */
export function sfxSwing() {
  noise(0.12, 0.25, 1600, 'bandpass');
}

/** A thud and yelp: a hit landing on a wolf. */
export function sfxHit() {
  noise(0.12, 0.5, 500);
  tone(220, 0.12, 'sawtooth', 0.22, 110);
}

/** A low growl: a wolf closing in. */
export function sfxGrowl() {
  tone(70, 0.7, 'sawtooth', 0.22, 48);
  tone(93, 0.7, 'sawtooth', 0.12, 60);
}

/** A dull thump: the player taking a bite. */
export function sfxHurt() {
  tone(160, 0.18, 'sawtooth', 0.3, 60);
  noise(0.15, 0.35, 300);
}

/** A warm two-note chime: dawn breaking. */
export function sfxDawn() {
  tone(392, 0.25, 'sine', 0.25);
  setTimeout(() => tone(587, 0.4, 'sine', 0.25), 180);
}

/** A low drone: night falling. */
export function sfxDusk() {
  tone(196, 0.6, 'sine', 0.2, 130);
  tone(98, 0.8, 'triangle', 0.18, 65);
}

/** A crackle: a campfire catching. */
export function sfxFire() {
  noise(0.4, 0.3, 1200, 'bandpass');
  tone(180, 0.2, 'triangle', 0.15, 90);
}

/** A munch: eating. */
export function sfxEat() {
  tone(300, 0.07, 'triangle', 0.25, 180);
  setTimeout(() => tone(260, 0.07, 'triangle', 0.22, 160), 90);
}

/** A soft denial buzz: a recipe that cannot be made. */
export function sfxDenied() {
  tone(180, 0.12, 'square', 0.12, 140);
}
