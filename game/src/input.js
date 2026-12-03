// input.js — keyboard state and mouse clicks, mapped to race controls.
export function makeInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const clicks = [];
  let onBlur = null;

  function keydown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  }
  function keyup(e) {
    keys.delete(e.code);
  }
  function blur() {
    keys.clear();
    if (onBlur) onBlur();
  }
  function click(e) {
    const rect = canvas.getBoundingClientRect();
    clicks.push({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }

  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', blur);
  canvas.addEventListener('click', click);

  return {
    readControls() {
      return {
        steer: (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0),
        throttle: keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0,
        brake: keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0,
        handbrake: keys.has('Space') ? 1 : 0,
      };
    },
    wasPressed(code) {
      return pressed.has(code);
    },
    clearEdges() {
      pressed.clear();
    },
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    setOnBlur(fn) {
      onBlur = fn;
    },
  };
}
