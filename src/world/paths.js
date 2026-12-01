// The Colossi walk fixed circuits. Their trails are browsed bare of Spires,
// which is both lore and a convenient way to keep 50 m animals out of the trees.
export const TRAILS = [
  { R: 122, wob: 20, k: 3, ph: 1.0, speed: 1.8, start: -2.05 },
  { R: 222, wob: 13, k: 4, ph: 2.0, speed: 1.5, start: 1.2 },
];
export const trailRadius = (tr, a) => tr.R + tr.wob * Math.sin(tr.k * a + tr.ph);
export function nearTrail(x, z, pad) {
  const a = Math.atan2(z, x), d = Math.hypot(x, z);
  return TRAILS.some((tr) => Math.abs(d - trailRadius(tr, a)) < pad);
}
