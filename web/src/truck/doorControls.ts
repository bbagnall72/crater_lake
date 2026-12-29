import { MathUtils, Mesh, Quaternion, Vector3, type BufferGeometry, type Material, type Object3D, type ShaderMaterial } from 'three';
import type { Area } from '../engine/area';
import type { Grip, Handle } from '../engine/hands';
import { aimMirror } from '../engine/mirror';
import type { Hinge } from '../engine/parts/mechanism';
import { doorKeys, type DoorKey } from './doorPanel';
import { doorPlace, panelSize, type DoorName } from './doors';
import { addWindows } from './windows';

const LIMIT = MathUtils.degToRad(12);
const MIRROR_SPEED = MathUtils.degToRad(14);
const SWITCH_TRAVEL = MathUtils.degToRad(14);
const DIAL_TRAVEL = MathUtils.degToRad(6);
const DRIVER = 'front_left';

export type SwitchLook = { geometry: BufferGeometry; spans: Map<string, [number, number]> };

function addSwitchPanel(
  area: Area, door: Object3D, name: DoorName, { geometry, spans }: SwitchLook, paint: Material,
  locked: (next: boolean, source: Object3D) => void, select: (name: 'front_left' | 'front_right') => void,
) {
  const caps = new Mesh(geometry.clone(), paint);
  caps.name = 'door_switches';
  door.add(caps);
  const { hinge, side } = doorPlace(name);
  const origin = new Vector3(...hinge);
  const keys = doorKeys(panelSize(name), name).map((key) => ({ ...key, point: new Vector3(...key.at).sub(origin) }));
  type Key = typeof keys[number];
  const point = new Vector3();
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
    click(_player, at) {
      clicked = at ? nearest(at, 0.02) : null;
      clickTime = clicked?.part === 'dial' ? 0.23 : clicked?.along ? 0.13 : 3.55;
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
  const axis = new Vector3(0, 0, -side);
  const alongAxis = new Vector3(-Math.SQRT1_2, -side * Math.SQRT1_2, 0);
  const faceNormal = new Vector3(-side * Math.SQRT1_2, Math.SQRT1_2, 0);
  const dialCenter = keys.find((key) => key.name === 'mirror_up')?.point.clone()
    .lerp(keys.find((key) => key.name === 'mirror_down')!.point, 0.5);
  const dialAxis = new Vector3();
  const turn = new Quaternion();
  const pivot = new Vector3();
  let selection = 1;
  const show = (key: Key, pressed: boolean) => {
    const [start, end] = spans.get(key.part)!;
    pivot.copy(key.point);
    if (key.way) pivot.lerp(keys.find((other) => other.part === key.part && other !== key)!.point, 0.5);
    if (key.part === 'dial' && dialCenter) {
      dialAxis.subVectors(key.point, dialCenter).crossVectors(faceNormal, dialAxis).normalize();
      pivot.copy(dialCenter).addScaledVector(faceNormal, -0.002);
      turn.setFromAxisAngle(dialAxis, pressed ? DIAL_TRAVEL : 0);
    } else {
      const way = key.part === 'mirror_select' ? selection : pressed ? key.way : 0;
      turn.setFromAxisAngle(key.along ? alongAxis : axis, -way * SWITCH_TRAVEL);
    }
    for (let i = start; i < end; i++) {
      scratch.fromBufferAttribute(restPosition, i).sub(pivot).applyQuaternion(turn).add(pivot);
      if (pressed && key.part === 'dial') scratch.addScaledVector(faceNormal, -0.002 * Math.SQRT2);
      positions.setXYZ(i, scratch.x, scratch.y, scratch.z);
      scratch.fromBufferAttribute(restNormal, i).applyQuaternion(turn);
      normals.setXYZ(i, scratch.x, scratch.y, scratch.z);
    }
    positions.needsUpdate = normals.needsUpdate = true;
  };

  const selector = keys.find((key) => key.name === 'mirror_select_left');
  const colors = caps.geometry.getAttribute('color');
  const restColors = geometry.getAttribute('color');
  const lightSelector = () => {
    for (const [name, way] of [['mirror_select_left', 1], ['mirror_select_right', -1]] as const) {
      const [start, end] = spans.get(name)!;
      const lit = selection === way;
      for (let i = start; i < end; i++) {
        colors.setXYZ(i, restColors.getX(i) * (lit ? 1.8 : 0.52),
          restColors.getY(i) * (lit ? 4.7 : 0.52), restColors.getZ(i) * (lit ? 2.6 : 0.52));
      }
    }
    colors.needsUpdate = true;
  };
  if (selector) {
    show(selector, false);
    lightSelector();
  }
  let active: Key | null = null;
  return {
    caps,
    get active() { return active; },
    position: (key: string) => door.localToWorld(keys.find(({ name }) => name === key)!.point.clone()),
    update(dt: number) {
      let finger: Key | null = null;
      let closest = Infinity;
      let pressing: Object3D | null = null;
      for (const hand of area.game.player.hands) {
        const tip = hand.grip || hand.carrying ? null : hand.fingertip();
        if (!tip) continue;
        const key = nearest(tip, 0.019);
        if (!key) continue;
        scratch.subVectors(point, key.point);
        const depth = scratch.dot(faceNormal);
        const distance = scratch.lengthSq();
        if (depth < -0.013 || depth > 0.012 || distance >= closest) continue;
        [finger, closest, pressing] = [key, distance, hand.hold];
      }
      const key = grabbed?.key ?? finger ?? clicked;
      if (key !== active) {
        if (active && active.part !== key?.part && active.part !== 'mirror_select') show(active, false);
        if (key) {
          if (key.part !== 'mirror_select' || key.way !== selection) {
            area.game.player.pulse(pressing, 0.28, 28);
            area.sound.play('switch_in', caps, 1, 0.20, 0.6);
          }
          if (key.part === 'lock') locked(key.name === 'lock', caps);
          if (key.part === 'mirror_select' && key.way !== selection) {
            selection = key.way;
            select(selection > 0 ? DRIVER : 'front_right');
            lightSelector();
          }
          show(key, true);
        }
        active = key;
      }
      if (clicked && (clickTime -= dt) <= 0) clicked = null;
      return active;
    },
  };
}

export function addDoorControls(
  area: Area, truck: Object3D, doors: Map<DoorName, Hinge>,
  mirrors: Map<DoorName, Mesh<BufferGeometry, ShaderMaterial>>,
  looks: Record<DoorName, SwitchLook>, paint: Material, mayUnlock: (name: DoorName) => boolean,
) {
  const allDoors = [...doors.values()];
  const head = new Vector3();
  const { panes: windows, draw: drawGlass } = addWindows(area, truck, new Map([...doors].map(([name, door]) => [name, door.part])));
  const driverWindow = windows.find((pane) => pane.name === DRIVER)!;
  const motors = [...mirrors].map(([name, glass]) => ({
    name, glass, pitch: 0, yaw: 0, sound: area.loop('mirror_motor', glass, 0.85, 0.028), moving: false,
  }));
  let selected: 'front_left' | 'front_right' = DRIVER;
  let centralLock = false;
  const setLocked = (next: boolean, source: Object3D) => {
    centralLock = next;
    const changed = [...doors].filter(([name, door]) => door.locked !== next && (next || mayUnlock(name)));
    if (!changed.length) return;
    for (const [, door] of changed) door.locked = next;
    area.sound.play('central_lock', source, next ? 0.94 : 1.04, 0.42);
  };
  const panels = new Map([...doors].map(([name, door]) => [
    name, addSwitchPanel(area, door.part, name, looks[name], paint, setLocked, (mirror) => { selected = mirror; }),
  ]));
  const driver = panels.get(DRIVER)!;
  area.onUpdate((dt) => {
    const key = driver.update(dt);
    for (const pane of windows) {
      const local = pane.name === DRIVER ? null : panels.get(pane.name)!.update(dt);
      pane.move(local?.part === pane.name ? local.way : key?.part === pane.name ? key.way : 0, dt);
    }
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

    // Prevent lockout if the driver has gone outside with no way to reach the unlock key.
    if (centralLock && allDoors.some((door) => !door.locked)) centralLock = false;
    if (centralLock && driverWindow.height > 0.25 && allDoors.every((door) => door.value < 0.06)) {
      truck.worldToLocal(head.copy(area.game.player.head()));
      if (Math.abs(head.x) > 0.90 || head.z > 0.94 || head.z < -1.27 || head.y > 1.77) setLocked(false, driver.caps);
    }
  });

  area.register('truck_door_controls', {
    position: (name: DoorKey['name'], door: DoorName = DRIVER) => panels.get(door)!.position(name),
    height: (name: DoorName) => windows.find((pane) => pane.name === name)!.height,
    get active() { return driver.active?.name; },
    get selected() { return selected; },
  });
  return { unlock: () => setLocked(false, driver.caps) };
}
