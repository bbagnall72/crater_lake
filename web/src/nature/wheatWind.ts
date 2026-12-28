import type { Object3D } from 'three';
import type { Area } from '../engine/area';

const CUTS = ['wind_wheat_1', 'wind_wheat_2', 'wind_wheat_3'] as const;

/** A quiet rustle in the fields, rising with the same wind that bends the stalks. */
export function wheatWind(area: Area, places: Object3D[], force: () => number) {
  const fields = places.map((place) => ({
    loops: CUTS.map((cut) => area.loop(cut, place, 14)),
    cut: Math.floor(Math.random() * CUTS.length),
  }));
  let gust = false;
  area.onUpdate(() => {
    const strength = force();
    if (!gust && strength > 0.32) {
      gust = true;
      for (const field of fields) field.cut = (field.cut + 1 + Math.floor(Math.random() * (CUTS.length - 1))) % CUTS.length;
    } else if (strength < 0.24) gust = false;
    for (const { loops, cut } of fields) {
      loops.forEach((loop, i) => loop.set(i === cut && strength > 0 ? 0.35 * strength : 0));
    }
  });
}
