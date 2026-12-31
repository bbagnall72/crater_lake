import { Vector3 } from 'three';

/** Direction from the crater toward the moon, shared by the road and campground. */
export const MOON_DIRECTION = [0.42, 0.72, 0.55] as const;

export const moonRadius = 5.6;
const offset = new Vector3(...MOON_DIRECTION).normalize().multiplyScalar(232);

/** The night sky follows the viewer horizontally at a fixed height above the campground. */
export function nightMoonAt(x: number, z: number, at: Vector3) {
  return at.set(x + offset.x, offset.y, z + offset.z);
}
