// Whether fights are drawn by the Three.js layer (src/render3d/) instead of
// the 2D puppets and painted plates. Off unless the page is opened with
// ?3d=1; the layer and three.js itself are only downloaded when it is on.
const param = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('3d');

// three.js draws with WebGL 2 and throws where there is none. The probe's
// context is handed straight back: a page is only allowed a few.
function hasWebGL2() {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
}

export const view3d = {
  enabled: param === '1',
  // { Arena3D, ThreeWarriorRenderer } once load() has resolved.
  module: null,

  get ready() { return this.enabled && this.module !== null; },

  async load() {
    if (!this.enabled || this.module) return;
    if (!hasWebGL2()) {
      console.warn('3D fight layer needs WebGL 2; using the 2D look.');
      this.enabled = false;
      return;
    }
    try {
      this.module = await import('./index.js');
    } catch (error) {
      console.warn('3D fight layer failed to load; using the 2D look.', error);
      this.enabled = false;
    }
  },
};
