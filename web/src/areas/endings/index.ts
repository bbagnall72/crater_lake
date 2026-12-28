import type { Area, V3 } from '../../engine/area';
import { addExaminedShip, addExaminedStudio } from './examine';
import { buildShip } from './ship';
import { buildStudio } from './studio';

/** Area 17. Which ending is played depends on the lever pulled in area 16: false fame, or the starship. */
export default function build(area: Area) {
  const expose = area.has('choice.expose');
  area.ground(expose ? 'wood' : 'metal');
  const state = { ending: expose ? 'fame' : 'ship', step: '' };
  area.register('endings', state);

  /** The closing screen, and the offer to see what the other lever would have done. */
  async function close(at: V3, size = 1) {
    const { tall, straight } = area.progress;
    area.set('game.finished');
    const screen = area.sign(
      { at, width: 1.1, height: 0.62, paper: '#0b1114', ink: '#f3f1e4', line: 0.085, centred: true },
      `THE END\n${expose ? 'False fame' : 'The starship'}\n\nTold tall: ${tall}\nTold straight: ${straight}`,
    );
    screen.scale.setScalar(size); // smaller where he is close to it, so that the answers do not cover it
    area.sound.play('good', screen);
    const offer = async () => {
      if ((await area.choose(['See the other ending', 'Stay here a while'])) !== 0) return;
      area.set('choice.expose', !expose);
      area.go('endings');
    };
    area.selectable({ name: 'the_end', object: screen, label: 'See the other ending', range: 4, action: () => void offer() });
    state.step = 'end';
    await offer();
  }

  if (expose) {
    buildStudio(area, state, close);
    addExaminedStudio(area);
  } else {
    buildShip(area, state, close);
    addExaminedShip(area);
  }
}
