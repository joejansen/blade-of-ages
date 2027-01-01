// Materials that are finished with, kept until the next fight has drawn.
//
// three.js frees a shader program with the last material that uses it, and
// every fight uses the same programs as the one before: disposing a fight's
// materials as it ends means compiling some forty programs again as the next
// begins, which was half the wait at its start. Retired materials are let go
// once the next stage has drawn a frame and holds the programs itself.
const retired = [];

export function retire(material) {
  retired.push(material);
}

export function releaseRetired() {
  for (const material of retired.splice(0)) material.dispose();
}
