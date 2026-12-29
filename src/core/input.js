// Keyboard, multi-touch and game controller input, merged into one { steer, gas, brake, handbrake, nitro } state.

const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake',
  Space: 'handbrake', ShiftLeft: 'nitro', ShiftRight: 'nitro',
};

// Standard controller layout: what each button does while driving.
const PAD = { 2: 'lamps', 3: 'camera', 4: 'horn', 8: 'restart', 9: 'pause', 10: 'horn', 12: 'weather', 14: 'left', 15: 'right' };
const DEAD = 0.12;

/** Stick travel to steering: nothing around the middle, gentle at first, everything at the edge. */
const curve = (v) => {
  const a = Math.max(0, (Math.abs(v) - DEAD) / (0.97 - DEAD));
  return Math.sign(v) * Math.min(1, a) ** 1.45;
};

export const isTouch = () => matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches);

export class Input {
  constructor(pad) {
    this.keys = new Set();
    this.touch = new Set();
    this.actions = {}; // one-shot handlers: camera, pause, restart, mute
    this.state = { steer: 0, gas: 0, brake: 0, handbrake: 0, nitro: 0 };
    this.enabled = false;

    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = KEYS[e.code];
      if (k && this.enabled) {
        this.keys.add(k);
        e.preventDefault();
      }
      if (e.repeat) return;
      const once = { KeyC: 'camera', Escape: 'pause', KeyP: 'pause', KeyR: 'restart', KeyM: 'mute', KeyT: 'weather', KeyL: 'lamps', KeyQ: 'left', KeyE: 'right', KeyH: 'horn' }[e.code];
      if (once) this.actions[once]?.();
    });
    addEventListener('keyup', (e) => {
      const k = KEYS[e.code];
      if (k) this.keys.delete(k);
    });
    // A controller is looked for only after the browser says one is plugged in; until then none of this runs.
    this.pad = null; // index of the controller in use
    this.held = new Set();
    this.analog = { steer: 0, gas: 0, brake: 0, handbrake: 0, nitro: 0 };
    addEventListener('gamepadconnected', (e) => {
      if (this.pad !== null || e.gamepad.axes.length < 2 || e.gamepad.buttons.length < 8) return;
      this.pad = e.gamepad.index;
      this.held.clear();
      e.gamepad.buttons.forEach((b, i) => b.pressed && this.held.add(i)); // the press that woke it up means nothing
      this.onPad?.(true, /054c|dualsense|dualshock|playstation|wireless controller/i.test(e.gamepad.id));
    });
    addEventListener('gamepaddisconnected', (e) => {
      if (e.gamepad.index !== this.pad) return;
      this.pad = null;
      this.clearPad();
      this.onPad?.(false);
    });
    addEventListener('blur', () => this.release());
    document.addEventListener('visibilitychange', () => document.hidden && this.release());

    // Touch: re-read every active finger on each event, so a thumb can slide from left to right
    // without lifting and any number of buttons can be held together.
    const buttons = [...pad.querySelectorAll('[data-control]')];
    const read = (e) => {
      if (e.cancelable) e.preventDefault();
      this.touch.clear();
      for (const t of e.touches) {
        let best = null;
        let bd = Infinity;
        for (const b of buttons) {
          const r = b.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const d = Math.hypot(t.clientX - cx, t.clientY - cy);
          if (d < r.width * 0.72 && d < bd) {
            bd = d;
            best = b;
          }
        }
        if (best) this.touch.add(best.dataset.control);
      }
      for (const b of buttons) b.classList.toggle('held', this.touch.has(b.dataset.control));
    };
    for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) pad.addEventListener(n, read, { passive: false });

    // Mouse support for the on-screen pad, handy on hybrid laptops.
    for (const b of buttons) {
      b.addEventListener('mousedown', () => this.touch.add(b.dataset.control));
      for (const n of ['mouseup', 'mouseleave']) b.addEventListener(n, () => this.touch.delete(b.dataset.control));
    }

    // Belt and braces against scroll, pinch-zoom and long-press menus on iOS.
    const block = (e) => e.cancelable && !e.target.closest?.('.scrolls') && e.preventDefault();
    document.addEventListener('touchmove', block, { passive: false });
    for (const n of ['gesturestart', 'gesturechange', 'contextmenu', 'dblclick']) document.addEventListener(n, (e) => e.preventDefault(), { passive: false });
  }

  release() {
    this.keys.clear();
    this.touch.clear();
    this.clearPad();
  }

  clearPad() {
    for (const k in this.analog) this.analog[k] = 0;
  }

  /** Once per frame. menu: the buttons work the menus instead of the car. */
  poll(menu) {
    if (this.pad === null) return;
    const g = navigator.getGamepads()[this.pad];
    if (!g?.connected) return;
    const down = (i) => !!g.buttons[i]?.pressed;
    const pull = (i) => g.buttons[i]?.value || 0;
    const [x, y] = g.axes;
    const fresh = (i) => down(i) && !this.held.has(i);
    if (menu) {
      const dx = fresh(15) - fresh(14);
      const dy = fresh(13) - fresh(12);
      // The stick moves one step, then repeats while it is held over.
      const now = performance.now();
      const sx = Math.abs(x) > 0.6 ? Math.sign(x) : 0;
      const sy = Math.abs(y) > 0.6 ? Math.sign(y) : 0;
      let step = false;
      if (!sx && !sy) this.again = 0;
      else if (!this.again || now > this.again) {
        step = true;
        this.again = now + (this.again ? 170 : 380);
      }
      if (dx || dy) this.actions.move?.(dx, dy);
      else if (step) this.actions.move?.(sx, sx ? 0 : sy);
      if (fresh(0)) this.actions.accept?.();
      if (fresh(1)) this.actions.back?.();
      if (fresh(9)) this.actions.start?.();
      this.clearPad();
    } else {
      const a = this.analog;
      a.steer = curve(x || 0);
      a.gas = pull(7) > 0.04 ? pull(7) : 0;
      a.brake = pull(6) > 0.04 ? pull(6) : 0;
      a.nitro = down(0) ? 1 : 0;
      a.handbrake = down(1) || down(5) ? 1 : 0;
      for (const i in PAD) if (fresh(+i)) this.actions[PAD[i]]?.();
    }
    this.held.clear();
    g.buttons.forEach((b, i) => b.pressed && this.held.add(i));
  }

  /** Shakes the controller, if it can: strong and weak motor 0..1, milliseconds. */
  rumble(strong, weak, ms) {
    if (this.pad === null) return;
    const g = navigator.getGamepads()[this.pad];
    g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {});
  }

  read() {
    const on = (k) => (this.enabled && (this.keys.has(k) || this.touch.has(k)) ? 1 : 0);
    const s = this.state;
    s.steer = on('right') - on('left');
    s.gas = on('gas');
    s.brake = on('brake');
    s.handbrake = on('handbrake');
    s.nitro = on('nitro');
    // On touch, holding nitro implies full throttle, so one thumb is enough.
    if (this.enabled && this.touch.has('nitro')) s.gas = 1;
    if (this.enabled && this.pad !== null) {
      const a = this.analog;
      if (!s.steer) s.steer = a.steer;
      for (const k of ['gas', 'brake', 'handbrake', 'nitro']) s[k] = Math.max(s[k], a[k]);
    }
    return s;
  }
}
