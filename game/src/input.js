// Keyboard + mouse, read fresh every frame. Steering and pedals are held state;
// the named actions are edges: they fire once, on the frame the key goes down.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'boost',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, boost: false };
  const pressed = new Set();
  let mouseBoost = false;
  let mouseConfirm = false;

  function onKeyDown(event) {
    const name = KEYMAP[event.code];
    if (name) {
      held[name] = true;
      pressed.add(name);
      event.preventDefault();
      return;
    }
    if (event.code === 'Enter') { pressed.add('confirm'); event.preventDefault(); }
    if (event.code === 'KeyP') pressed.add('pause');
    if (event.code === 'KeyM') pressed.add('mute');
    if (event.code === 'KeyR') pressed.add('restart');
  }

  function onKeyUp(event) {
    const name = KEYMAP[event.code];
    if (name) held[name] = false;
  }

  function onMouseDown(event) {
    event.preventDefault();
    mouseBoost = true;
    mouseConfirm = true;
  }

  function onMouseUp() {
    mouseBoost = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  if (canvas) {
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
  }

  return {
    /** -1, 0 or 1: which way the wheel is turned this frame. */
    steer() {
      return (held.right ? 1 : 0) - (held.left ? 1 : 0);
    },
    throttle() {
      return held.up;
    },
    brake() {
      return held.down;
    },
    boost() {
      return held.boost || mouseBoost;
    },
    /** Actions pressed since the last call, as a bitmask. */
    takeActions() {
      let actions = 0;
      if (pressed.has('boost') || pressed.has('confirm') || mouseConfirm) actions |= ACTION_CONFIRM;
      if (pressed.has('pause')) actions |= ACTION_PAUSE;
      if (pressed.has('mute')) actions |= ACTION_MUTE;
      if (pressed.has('restart')) actions |= ACTION_RESTART;
      pressed.clear();
      mouseConfirm = false;
      return actions;
    },
  };
}
