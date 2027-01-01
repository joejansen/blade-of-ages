// Whether fights are drawn by the Three.js layer (src/render3d/) instead of
// the 2D puppets and painted plates. Off unless the page is opened with
// ?3d=1; the layer and three.js itself are only downloaded when it is on.
const param = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('3d');

export const view3d = {
  enabled: param === '1',
  // { Arena3D, ThreeWarriorRenderer } once load() has resolved.
  module: null,

  get ready() { return this.enabled && this.module !== null; },

  async load() {
    if (!this.enabled || this.module) return;
    try {
      this.module = await import('./index.js');
    } catch (error) {
      console.warn('3D fight layer failed to load; using the 2D look.', error);
      this.enabled = false;
    }
  },
};
