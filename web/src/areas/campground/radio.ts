import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import { cabinet, dial, DISPLAY, VOLUME, volumeKnob } from './models/radio';

export function addCampRadio(area: Area) {
  const stump = area.group([-36.4, 0, -22.55], 18);
  const wood = new Builder();
  wood.lathe([[0.264, 0], [0.223, 0.09], [0.208, 0.33], [0.221, 0.46]], [0, 0, 0], { sides: 11, color: 0x584230 });
  wood.rod(0.211, 0.017, [0, 0.46, 0], { sides: 11, color: 0x947554 });
  stump.add(new Mesh(wood.build(), new MeshStandardMaterial({ vertexColors: true })));
  area.block({ parent: stump, at: [0, 0.23, 0], cylinder: [0.22, 0.46] });
  const radio = area.group([0, 0.47, 0], 0, stump);
  radio.name = 'camp_radio';
  const enamel = new MeshStandardMaterial({ vertexColors: true, roughness: 0.39, metalness: 0.12, emissive: 0x251717, emissiveIntensity: 0.8 });
  radio.add(new Mesh(cabinet().build(), enamel));
  const thread = [
    [150, 114, 56, 255], [192, 153, 80, 255],
    [203, 165, 92, 255], [130, 98, 49, 255],
  ];
  const weave = new DataTexture(new Uint8Array(thread.flat()), 2, 2);
  weave.colorSpace = SRGBColorSpace;
  weave.wrapS = weave.wrapT = RepeatWrapping;
  weave.repeat.set(54, 17);
  weave.magFilter = LinearFilter;
  weave.minFilter = LinearMipmapLinearFilter;
  weave.generateMipmaps = true;
  weave.needsUpdate = true;
  const cloth = new Mesh(new PlaneGeometry(0.178, 0.054), new MeshStandardMaterial({
    map: weave, roughness: 0.96, emissive: 0x2e2110, emissiveIntensity: 0.55,
  }));
  cloth.position.set(-0.014, 0.058, 0.0642);
  radio.add(cloth);
  const lamp = new MeshBasicMaterial({ vertexColors: true, color: 0xffe0a0 });
  const face = new Mesh(dial().build(), lamp);
  face.position.set(...DISPLAY);
  radio.add(face);
  const knob = area.crank({ parent: radio, at: VOLUME, name: 'camp_radio_volume', axis: 'z', turns: -0.68, start: 0.7, grips: [[0, 0, 0.012]] });
  knob.part.add(new Mesh(volumeKnob().build(), enamel));
  area.block({ parent: knob.part, at: [0, 0, 0.006], box: [0.04, 0.04, 0.014] });
  const program = area.loop('camp_radio_program', radio, 3.6, 0.045, 1.12);
  let on = true, asleep = false;
  area.onUpdate(() => {
    const powered = knob.value > 0.035;
    if (powered !== on) area.sound.play(powered ? 'radio_on' : 'radio_off', knob.part, 1, 0.32, 1.4);
    on = powered;
    lamp.color.setHex(on ? 0xffe0a0 : 0x584a37);
    program.set(on && !asleep ? (0.16 + 0.61 * knob.value) : 0);
  });
  return (closed: boolean) => { asleep = closed; };
}
