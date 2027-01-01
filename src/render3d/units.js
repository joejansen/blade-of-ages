// Point lights fall off with the square of distance, and distances here are
// in pixels, so their intensities are large. This is the intensity that
// lights a surface 300px away at about full strength.
export const LIGHT_UNIT = 300 * 300;

// A flash is asked for with the radius its 2D light reaches (StageFX.flash).
// The same flash as a point light in front of the fight plane lights that
// much of the stage when it is cut off this many times further out.
export const FLASH_REACH = 900 / 380;
