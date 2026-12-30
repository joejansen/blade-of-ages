// Whether the shader-based look is on. One switch for the whole game: F2
// flips it (kept between visits), ?fx=0 / ?fx=1 sets it for one load. The
// canvas renderer and browsers without the needed WebGL extension always
// get the plain look.
const KEY = 'blade-of-ages.fx';
const listeners = new Set();
let supported = false;
let enabled = true;

function stored() {
  try { return window.localStorage.getItem(KEY); } catch { return null; }
}

export const fx = {
  get on() { return supported && enabled; },
  get supported() { return supported; },

  init(isSupported) {
    supported = isSupported;
    const param = new URLSearchParams(window.location.search).get('fx');
    enabled = (param ?? stored()) !== '0';
  },

  toggle() {
    enabled = !enabled;
    try { window.localStorage.setItem(KEY, enabled ? '1' : '0'); } catch { /* private mode */ }
    for (const listener of [...listeners]) listener(this.on);
  },

  // Calls back now and on every change; returns an unsubscribe function.
  watch(listener) {
    listeners.add(listener);
    listener(this.on);
    return () => listeners.delete(listener);
  },
};
