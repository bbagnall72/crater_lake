import type { Item } from '../engine/items';
import { CLOTH } from '../engine/physics';
import { Panel } from '../engine/text';

const PEOPLE = [0x7fa7c9, 0x8a7a5c, 0x9db58a, 0xe0a0b0, 0x7d6a58]; // Marjorie, Sheriff Hale, Mr. Lindqvist, Peggy and a young Amos

/** The town picnic of 1958. Everyone in it except Amos looks exactly the same today. */
export default {
  name: 'Picnic photo, 1958',
  make(area) {
    const photo = area.prop({ tag: 'photo', box: [0.24, 0.18, 0.006], at: [0, 0, 0], color: 0xf0ead6, material: CLOTH });
    area.decor({ parent: photo.mesh, box: [0.21, 0.11, 0.002], at: [0, 0.02, 0.004], color: 0xa8b7a0 });
    PEOPLE.forEach((color, i) => {
      area.decor({ parent: photo.mesh, box: [0.022, 0.05, 0.002], at: [-0.08 + i * 0.04, 0, 0.006], color });
      area.decor({ parent: photo.mesh, box: [0.016, 0.016, 0.002], at: [-0.08 + i * 0.04, 0.035, 0.006], color: 0xe3c4a0 });
    });
    const caption = new Panel({ width: 0.22, height: 0.035, paper: '#f0ead6', ink: '#3a3226', line: 0.024, handwritten: true, centred: true }, 'Crater Lake picnic, 1958');
    caption.position.set(0, -0.065, 0.005);
    photo.mesh.add(caption);
    return photo;
  },
} satisfies Item;
