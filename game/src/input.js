// Keyboard + mouse input. Movement is WASD or the arrow keys; the mouse aims and
// fires; Shift or right-click dashes; Space also fires and confirms; P pauses,
// M mutes, R restarts from the game-over screen.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;
export const ACTION_DASH = 16;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas, audio) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, inside: false, firing: false, seen: false };
  let actions = 0;
  let dashQueued = false;

  function toCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function onKeyDown(event) {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    audio.unlock();
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') dashQueued = true;
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    const p = toCanvas(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
    mouse.seen = true;
  }

  function onMouseDown(event) {
    audio.unlock();
    if (event.button === 2) { dashQueued = true; return; }
    if (event.button === 0) {
      mouse.firing = true;
      actions |= ACTION_CONFIRM;
    }
  }

  function onMouseUp(event) {
    if (event.button === 0) mouse.firing = false;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  function onBlur() {
    keys.clear();
    mouse.firing = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    /** Movement vector from the held keys, normalised. */
    move() {
      let x = 0;
      let y = 0;
      for (const code of keys) {
        const dir = MOVE_KEYS[code];
        if (dir) { x += dir[0]; y += dir[1]; }
      }
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    aim() {
      return { x: mouse.x, y: mouse.y, seen: mouse.seen };
    },
    firing() {
      return mouse.firing || keys.has('Space');
    },
    takeDash() {
      const queued = dashQueued;
      dashQueued = false;
      return queued;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
