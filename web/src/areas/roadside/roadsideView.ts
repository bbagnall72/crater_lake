import { Area } from '../../engine/area';
import type { Game } from '../../engine/game';
import build from './index';
import { keptView, takeView, type View } from './view';

/** The view that was kept. After a reload of the page there is none, and the place is built again just for this. */
export function roadsideView(game: Game): View {
  return keptView() ?? buildView(game);
}

function buildView(game: Game): View {
  const area = new Area(game, 'roadside');
  build(area);
  for (const thing of game.progress.leftIn('roadside')) area.putBack(thing);
  area.scene.updateMatrixWorld(true);
  const view = takeView(area);
  area.dispose();
  keptView(); // leaving the area kept a second view, of the now empty place: the next drive must not start in that
  return view;
}
