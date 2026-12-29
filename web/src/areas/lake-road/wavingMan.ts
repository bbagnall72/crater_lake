import type { Area } from '../../engine/area';
import { person } from '../../objects/person';
import fisherman from '../../objects/fisherman.glb?url';

/** The first welcome lasts 3.36 seconds. Reach full extension on “drive right on in”. */
export function wavingMan(area: Area) {
  const local = person(area, fisherman, false, false, { gazeRange: 40 });
  local.play('wave');
  return {
    drawn: local.drawn,
    async directTraffic() {
      local.play('talk');
      await area.wait(1.52);
      local.play('point');
      await area.wait(2);
      local.play('wave');
    },
  };
}
