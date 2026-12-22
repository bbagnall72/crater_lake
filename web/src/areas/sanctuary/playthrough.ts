import type { Tester } from '../../../tests/tester';

/** Everything the player does in area 16: the audience, two wrong things on the scale, then the camera and a lever. */
export default async function play(t: Tester) {
  const state = () => t.area.find<{ asked: boolean; heard: boolean }>('sanctuary');
  const onScale: [number, number, number] = [-0.55, 0.95, -1.3];

  await t.walkTo(0, 3);
  await t.choose(1);
  await t.until('the scale to be explained', () => state().asked, 120);
  await t.quiet();

  // The notepad is not enough.
  await t.walkTo(-1.6, 1.9);
  await t.hold('notepad');
  await t.walkTo(-0.9, -0.5);
  await t.carry('notepad', [-0.55, 1.3, -1.1], onScale);
  await t.quiet();
  await t.carry('notepad', [-0.9, 1.3, -1], [-1.1, 0.2, -1]);

  // Nor is the photo.
  await t.unpack('picnic_photo');
  await t.carry('picnic_photo', [-0.55, 1.3, -1.1], onScale);
  await t.quiet();
  if (state().heard) throw new Error('They answered before the camera was given up');
  await t.stow('picnic_photo');

  await t.walkTo(-0.9, 1.9);
  await t.walkTo(-2.4, 1.9);
  await t.hold('camera');
  await t.walkTo(-0.9, -0.5);
  await t.carry('camera', [-0.55, 1.3, -1.1], onScale);
  await t.until('them to answer', () => state().heard, 5);
  await t.quiet();

  await t.walkTo(-0.9, -0.2);
  await t.walkTo(1.3, 1.2);
  await t.move('lever_keep', 1);
  await t.flag('choice.made', 60);
  await t.until('leaving', () => t.leftFor === 'endings', 10);
}
