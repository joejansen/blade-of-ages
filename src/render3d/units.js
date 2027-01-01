// Point lights fall off with the square of distance, and distances here are
// in pixels, so their intensities are large. This is the intensity that
// lights a surface 300px away at about full strength.
export const LIGHT_UNIT = 300 * 300;
