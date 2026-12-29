import { MathUtils, Mesh, Quaternion, Vector3, type BufferGeometry, type Material, type Object3D, type ShaderMaterial } from 'three';
import type { Area } from '../engine/area';
import type { Grip, Handle } from '../engine/hands';
import { aimMirror } from '../engine/mirror';
import type { Hinge } from '../engine/parts/mechanism';
import type { Player } from '../engine/player';
import { doorKeys, type DoorKey } from './doorPanel';
import { doorPlace, panelSize, type DoorName } from './doors';
import { addWindows } from './windows';

const LIMIT = MathUtils.degToRad(12);
const MIRROR_SPEED = MathUtils.degToRad(14);
const SWITCH_TRAVEL = MathUtils.degToRad(14);
const DIAL_TRAVEL = MathUtils.degToRad(6);
const DRIVER = 'front_left';

export function addDoorControls(
  area: Area, truck: Object3D, doors: Map<DoorName, Hinge>,
  mirrors: Map<DoorName, Mesh<BufferGeometry, ShaderMaterial>>,
  geometry: BufferGeometry, spans: Map<string, [number, number]>, paint: Material, mayUnlock: (name: DoorName) => boolean,
) {
  const door = doors.get(DRIVER)!.part;
  const allDoors = [...doors.values()];
  const caps = new Mesh(geometry.clone(), paint);
  caps.name = 'door_switches';
  door.add(caps);
  const hinge = new Vector3(...doorPlace(DRIVER).hinge);
  const keys = doorKeys(panelSize(DRIVER)).map((key) => ({ ...key, point: new Vector3(...key.at).sub(hinge) }));
  const point = new Vector3();
  const head = new Vector3();
  const { panes: windows, draw: drawGlass } = addWindows(area, truck, new Map([...doors].map(([name, door]) => [name, door.part])));
  const driverWindow = windows.find((pane) => pane.name === DRIVER)!;
  const motors = [...mirrors].map(([name, glass]) => ({
    name, glass, pitch: 0, yaw: 0, sound: area.loop('mirror_motor', glass, 0.85, 0.028), moving: false,
  }));
  let selected: DoorName = DRIVER;
  let centralLock = false;
  const setLocked = (next: boolean) => {
    centralLock = next;
    const changed = [...doors].filter(([name, door]) => door.locked !== next && (next || mayUnlock(name)));
    if (!changed.length) return;
    for (const [, door] of changed) door.locked = next;
    area.sound.play('central_lock', caps, next ? 0.94 : 1.04, 0.42);
  };

  type Key = typeof keys[number];
  const nearest = (world: Vector3, reach: number) => {
    door.worldToLocal(point.copy(world));
    let best: Key | null = null;
    let distance = reach ** 2;
    for (const key of keys) {
      const far = key.point.distanceToSquared(point);
      if (far < distance) [best, distance] = [key, far];
    }
    return best;
  };

  let grabbed: { key: Key } | null = null;
  let clicked: Key | null = null;
  let clickTime = 0;
  const handle: Handle = {
    meshes: [caps],
    distance: (at) => nearest(at, 0.026) ? 0 : Infinity,
    grab(at): Grip {
      const key = nearest(at.getWorldPosition(new Vector3()), 0.026);
      const press = key && { key };
      grabbed ??= press;
      return { update() {}, release() { if (grabbed === press) grabbed = null; } };
    },
    click(_player: Player, at?: Vector3) {
      clicked = at ? nearest(at, 0.02) : null;
      clickTime = clicked?.way ? 3.55 : clicked?.part === 'dial' ? 0.23 : 0.13;
    },
  };
  // The caps also belong to the door's visible subtree. Give their clicks precedence over the door.
  area.handles.unshift(handle);
  area.fingerControls.push((tip, reach) => !!nearest(tip, reach));

  const positions = caps.geometry.getAttribute('position');
  const normals = caps.geometry.getAttribute('normal');
  const restPosition = geometry.getAttribute('position');
  const restNormal = geometry.getAttribute('normal');
  const scratch = new Vector3();
  const axis = new Vector3(0, 0, 1);
  const selectorAxis = new Vector3(-Math.SQRT1_2, Math.SQRT1_2, 0);
  const faceNormal = new Vector3(Math.SQRT1_2, Math.SQRT1_2, 0);
  const dialCenter = keys.find((key) => key.name === 'mirror_up')!.point.clone()
    .lerp(keys.find((key) => key.name === 'mirror_down')!.point, 0.5);
  const dialAxis = new Vector3();
  const turn = new Quaternion();
  const pivot = new Vector3();
  const show = (key: Key, pressed: boolean) => {
    const [start, end] = spans.get(key.part)!;
    pivot.copy(key.point);
    if (key.way) {
      const other = keys.find((other) => other.part === key.part && other !== key)!;
      pivot.lerp(other.point, 0.5);
    }
    const selector = key.part === 'mirror_select';
    if (key.part === 'dial') {
      dialAxis.subVectors(key.point, dialCenter).crossVectors(faceNormal, dialAxis).normalize();
      pivot.copy(dialCenter).addScaledVector(faceNormal, -0.002);
      turn.setFromAxisAngle(dialAxis, pressed ? DIAL_TRAVEL : 0);
    } else {
      const angle = selector ? (selected === DRIVER ? -0.13 : 0.13) : (pressed ? -key.way * SWITCH_TRAVEL : 0);
      turn.setFromAxisAngle(selector ? selectorAxis : axis, angle);
    }
    for (let i = start; i < end; i++) {
      scratch.fromBufferAttribute(restPosition, i).sub(pivot).applyQuaternion(turn).add(pivot);
      if (pressed && !key.way && !selector) {
        scratch.x -= 0.002;
        scratch.y -= 0.002;
      }
      positions.setXYZ(i, scratch.x, scratch.y, scratch.z);
      scratch.fromBufferAttribute(restNormal, i).applyQuaternion(turn);
      normals.setXYZ(i, scratch.x, scratch.y, scratch.z);
    }
    positions.needsUpdate = normals.needsUpdate = true;
  };

  show(keys.find((key) => key.part === 'mirror_select')!, false);
  let active: Key | null = null;
  area.onUpdate((dt) => {
    let finger: Key | null = null;
    let closest = Infinity;
    let pressing: Object3D | null = null;
    for (const hand of area.game.player.hands) {
      const tip = hand.grip || hand.carrying ? null : hand.fingertip();
      if (!tip) continue;
      const key = nearest(tip, 0.019);
      if (!key) continue;
      const dx = point.x - key.point.x, dy = point.y - key.point.y;
      // The keys face diagonally into the cab.
      const depth = (dx + dy) * Math.SQRT1_2;
      const distance = key.point.distanceToSquared(point);
      if (depth < -0.013 || depth > 0.012 || distance >= closest) continue;
      [finger, closest, pressing] = [key, distance, hand.hold];
    }
    const key = grabbed?.key ?? finger ?? clicked;
    if (key !== active) {
      if (active) show(active, false);
      // Sliding over the same switch can reverse a rocker. Momentary keys need release before repeating.
      if (key) {
        if (key.part !== active?.part) {
          area.game.player.pulse(pressing, 0.28, 28);
          if (key.part === 'lock' || key.part === 'unlock') setLocked(key.part === 'lock');
          else {
            area.sound.play('switch_in', caps, 1, 0.20, 0.6);
            if (key.part === 'mirror_select') selected = selected === DRIVER ? 'front_right' : DRIVER;
          }
        }
        show(key, true);
      }
      active = key;
    }
    for (const pane of windows) pane.move(key?.part === pane.name ? key.way : 0, dt);
    drawGlass();
    for (const motor of motors) {
      const name = motor.name === selected && key?.part === 'dial' ? key.name : '';
      const pitch = MathUtils.clamp(motor.pitch + ((name === 'mirror_down' ? 1 : 0) - (name === 'mirror_up' ? 1 : 0)) * MIRROR_SPEED * dt, -LIMIT, LIMIT);
      const yaw = MathUtils.clamp(motor.yaw + ((name === 'mirror_forward' ? 1 : 0) - (name === 'mirror_back' ? 1 : 0)) * MIRROR_SPEED * dt, -LIMIT, LIMIT);
      const moving = pitch !== motor.pitch || yaw !== motor.yaw;
      if (moving) {
        aimMirror(motor.glass, pitch, yaw);
        [motor.pitch, motor.yaw] = [pitch, yaw];
        motor.sound.set(0.18);
      } else if (motor.moving) motor.sound.set(0);
      motor.moving = moving;
    }
    if (clicked && (clickTime -= dt) <= 0) clicked = null;

    // Prevent lockout if the driver has gone outside with no way to reach the unlock key.
    if (centralLock && allDoors.some((door) => !door.locked)) centralLock = false;
    if (centralLock && driverWindow.height > 0.25 && allDoors.every((door) => door.value < 0.06)) {
      truck.worldToLocal(head.copy(area.game.player.head()));
      if (Math.abs(head.x) > 0.90 || head.z > 0.94 || head.z < -1.27 || head.y > 1.77) setLocked(false);
    }
  });

  area.register('truck_door_controls', {
    position: (name: DoorKey['name']) => door.localToWorld(keys.find((key) => key.name === name)!.point.clone()),
    height: (name: DoorName) => windows.find((pane) => pane.name === name)!.height,
    get active() { return active?.name; },
    get selected() { return selected; },
  });
  return { unlock: () => setLocked(false) };
}
