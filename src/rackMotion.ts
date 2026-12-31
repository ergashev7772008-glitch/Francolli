// Normalized units: one rail pitch per garment, seconds, radians.
// Treat the hook as a moving pivot. The lower fabric follows the hanger
// through a second damped spring. A steady pull should not keep it swinging.
export type Suspension = {
  angle: number;
  speed: number;
  hem: number;
  hemSpeed: number;
  depth: number;
  lift: number;
};
export const suspension = (selected: boolean): Suspension => ({
  angle: 0,
  speed: 0,
  hem: 0,
  hemSpeed: 0,
  depth: +selected,
  lift: 0,
});

export function advance(
  part: Suspension,
  dt: number,
  impulse: number,
  frequency: number,
  selected: boolean,
) {
  part.speed = Math.max(-3, Math.min(3, part.speed + impulse * 0.32));
  const steps = Math.ceil(dt * 120);
  const t = dt / Math.max(1, steps);
  for (let j = 0; j < steps; j++) {
    part.speed -=
      t * (frequency ** 2 * Math.sin(part.angle) + 6.6 * part.speed);
    part.angle += t * part.speed;
    part.hemSpeed += t * (184 * (part.angle - part.hem) - 10 * part.hemSpeed);
    part.hem += t * part.hemSpeed;
    part.lift += t * (260 * (+selected - part.depth) - 24 * part.lift);
    part.depth += t * part.lift;
  }
  if (
    Math.abs(part.speed) +
      Math.abs(part.hemSpeed) +
      Math.abs(part.lift) +
      10 *
        (Math.abs(part.angle) +
          Math.abs(part.hem) +
          Math.abs(part.depth - +selected)) <
    0.018
  ) {
    Object.assign(part, suspension(selected));
    return false;
  }
  return true;
}

// Smoothly transfer visual emphasis at the midpoint of a swipe.
export function focusScale(offset: number, pitch: number, depth: number) {
  const t = Math.min(1, Math.abs(offset) / pitch);
  return 1.055 - 0.335 * t * t * (3 - 2 * t) + 0.012 * depth;
}
