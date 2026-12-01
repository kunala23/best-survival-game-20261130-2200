// Emberfall Vale — input.
// One clear job: turn keyboard and mouse into a plain input state the loop
// reads — movement vector, aim, and one-shot actions (swing, interact,
// craft hotkeys, pause, mute). The game never reads DOM events directly.

/**
 * Attach listeners to `canvas` and return the live input state plus a
 * `consume()` view of the one-shot actions. `onKey` fires for single-press
 * keys the loop handles itself (craft hotkeys, pause, mute, restart).
 */
export function makeInput(canvas, onKey) {
  const keys = new Set();
  const input = {
    x: 0,
    y: 0,
    sprint: false,
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    swingQueued: false,
    interactQueued: false,
  };

  function updateVector() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    input.x = x;
    input.y = y;
    input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    updateVector();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.code === 'Space') input.swingQueued = true;
    if (event.code === 'KeyE') input.interactQueued = true;
    onKey(event.code);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    updateVector();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    updateVector();
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      input.mouseDown = true;
      input.swingQueued = true;
    }
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return input;
}

/** Clear the one-shot flags after the loop has read them. */
export function consumeInput(input) {
  input.swingQueued = false;
  input.interactQueued = false;
}

/** A synthetic input state for scripted play (screenshots, tests): no keys. */
export function makeScriptedInput() {
  return {
    x: 0, y: 0, sprint: false,
    mouseX: 0, mouseY: 0, mouseDown: false,
    swingQueued: false, interactQueued: false,
  };
}
