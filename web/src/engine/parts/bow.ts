import { BufferGeometry, Group, Line, LineBasicMaterial, Quaternion, Vector3, type Object3D } from 'three';
import type { Area } from '../area';
import type { Grip, Handle } from '../hands';
import { WOOD, box, type Prop } from '../physics';

const FULL_DRAW = 0.5;
const FULL_SPEED = 26;
const LEAST_DRAW = 0.08;
const ARROW: [number, number, number] = [0.02, 0.02, 0.6];

/**
 * The bow. Hold it in one hand, take the string with the other, pull back and let go. Holding the trigger of the bow
 * hand (F on a normal screen) draws it by itself. Arrows never run out: a shot arrow comes back to the area's
 * `arrowReturn` point, where it can be picked up, or straight to the quiver when the area has none.
 */
export function makeBow(area: Area): Prop {
  const bow = new Group();
  area.scene.add(bow);
  for (const [y, z, tilt] of [[0.32, 0.05, 0.35], [0.12, -0.01, 0.12], [-0.12, -0.01, -0.12], [-0.32, 0.05, -0.35]]) {
    area.decor({ parent: bow, box: [0.03, 0.24, 0.03], at: [0, y, z], turn: [(tilt * 180) / Math.PI, 0, 0], color: 0x8a5a2b });
  }
  const string = new Line(new BufferGeometry().setFromPoints([new Vector3(), new Vector3(), new Vector3()]), new LineBasicMaterial({ color: 0xffffff }));
  string.frustumCulled = false;
  bow.add(string);
  const nocked = area.decor({ parent: bow, box: ARROW, at: [0, 0, 0], color: 0xe8d9a0 });

  const prop = area.physics.addProp(bow, box(0.05, 0.86, 0.12), WOOD);
  prop.tag = 'bow';
  prop.hold = { offset: new Vector3(), turn: new Quaternion() };
  let drawn = 0;
  let selfDrawing = false;
  let handOnString: Object3D | null = null;
  let onItsWay = 0;

  const shoot = () => {
    const pull = drawn;
    drawn = 0;
    if (pull < LEAST_DRAW) return;
    const turn = bow.getWorldQuaternion(new Quaternion());
    const ahead = new Vector3(0, 0, -1).applyQuaternion(turn);
    const from = bow.getWorldPosition(new Vector3()).addScaledVector(ahead, 0.25);
    const arrow = area.prop({ box: ARROW, at: from.toArray(), color: 0xe8d9a0, material: WOOD });
    arrow.tag = 'arrow';
    area.physics.moveTo(arrow, from, turn);
    arrow.body.setLinvel(ahead.multiplyScalar((FULL_SPEED * pull) / FULL_DRAW), true);
    area.sound.play('twang', bow);
    onItsWay++;
    area.physics.onTouch(arrow.collider, ({ other }) => {
      if (!arrow.body.isDynamic() || other) return;
      area.physics.fix(arrow, 0.05); // it stays in whatever it hit
      area.sound.play('thud', arrow.mesh);
    });
    const back = () => { area.remove(arrow); onItsWay--; };
    void area.wait(4).then(() => {
      if (!area.arrowReturn) return back();
      area.physics.free(arrow);
      area.physics.moveTo(arrow, area.arrowReturn, new Quaternion());
      area.physics.fix(arrow, 0.02);
      arrow.onGrab = () => void area.wait(0.3).then(() => { area.game.player.letGo(arrow); back(); });
    });
  };

  prop.use = (pressed) => {
    selfDrawing = pressed && onItsWay < 3;
    if (!pressed) shoot();
  };
  const handle: Handle = {
    meshes: [],
    distance: (at) => (prop.held && onItsWay < 3 ? at.distanceTo(bow.localToWorld(new Vector3(0, 0, 0.12))) : Infinity),
    grab(hand): Grip {
      handOnString = hand;
      return { update() {}, release() { handOnString = null; shoot(); } };
    },
    click() {},
  };
  area.handles.push(handle);
  area.onUpdate((dt) => {
    if (handOnString) drawn = Math.max(0, Math.min(FULL_DRAW, bow.worldToLocal(handOnString.getWorldPosition(new Vector3())).z - 0.12));
    else if (selfDrawing && prop.held) drawn = Math.min(FULL_DRAW, drawn + dt * 0.8);
    else if (!prop.held) drawn = 0;
    const points = string.geometry.getAttribute('position');
    points.setXYZ(0, 0, 0.42, 0.1);
    points.setXYZ(1, 0, 0, 0.1 + drawn);
    points.setXYZ(2, 0, -0.42, 0.1);
    points.needsUpdate = true;
    nocked.visible = drawn > 0;
    nocked.position.z = drawn - 0.2;
  });
  return prop;
}
