import { BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, MathUtils, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three';
import type { Area } from '../engine/area';
import { doorPlace, windowEnds, type DoorName } from './doors';
import { LOW, cabX } from './shape';

const TOP = 1.628;
const STROKE = TOP - LOW;
const FULL_TRAVEL = 3.5;
const ROWS = 2;
const BASE_X = cabX(LOW) - 0.004;
const LEAN = (cabX(TOP) - cabX(LOW)) / STROKE;
const glassX = (y: number) => BASE_X + (y - LOW) * LEAN;

function glassPaint() {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
    uniforms: { tint: { value: new Color(0x587361) }, shine: { value: new Color(0xc6d8d0) } },
    vertexShader: `
      attribute vec2 along;
      varying vec2 paneUv;
      varying vec3 sight;
      void main() {
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        vec3 tangent = mat3(modelViewMatrix) * vec3(along.x, 0.0, along.y);
        vec3 normal = mat3(modelViewMatrix) * vec3(along.y, 0.0, -along.x);
        vec3 up = mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0);
        sight = vec3(dot(-at.xyz, normalize(tangent)), dot(-at.xyz, normalize(up)), dot(-at.xyz, normalize(normal)));
        paneUv = uv;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `
      uniform vec3 tint, shine;
      varying vec2 paneUv;
      varying vec3 sight;
      void main() {
        vec3 eye = normalize(sight);
        // Each diagonal lives in the pane's coordinates. Parallax shifts both as the viewer moves.
        float slant = paneUv.x - paneUv.y * 0.57 + eye.x * 0.14 - eye.y * 0.10;
        float streak = 1.0 - smoothstep(0.012, 0.062, abs(slant - 0.06));
        streak += 0.76 * (1.0 - smoothstep(0.010, 0.056, abs(slant - 0.32)));
        // The high strip sits a little below the seal, so it still reads with the glass fully raised.
        float edge = 1.0 - smoothstep(0.004, 0.022, abs(1.0 - paneUv.y - 0.046));
        float reflection = 0.105 * streak + 0.40 * edge;
        gl_FragColor = vec4(mix(tint, shine, reflection / (0.10 + reflection)), 0.10 + reflection);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** The four pieces of side glass share one draw. Build only the portion above the belt seal. */
export function addWindows(area: Area, truck: Object3D, doors: Map<DoorName, Object3D>) {
  const geometry = new BufferGeometry();
  const position = new Float32BufferAttribute(new Float32Array(doors.size * ROWS * 2 * 3), 3).setUsage(DynamicDrawUsage);
  const uv = new Float32BufferAttribute(new Float32Array(doors.size * ROWS * 2 * 2), 2).setUsage(DynamicDrawUsage);
  const along = new Float32BufferAttribute(new Float32Array(doors.size * ROWS * 2 * 2), 2).setUsage(DynamicDrawUsage);
  const triangles: number[] = [];
  const glass = new Mesh(geometry, glassPaint());
  glass.name = 'side_window_glass';
  glass.renderOrder = 2;
  glass.frustumCulled = false;
  truck.add(glass);

  const panes = [...doors].map(([name, door], index) => {
    const front = name.startsWith('front');
    const [low, high] = windowEnds(front);
    const { side, hinge } = doorPlace(name);
    const motor = area.loop('window_motor', door, 0.9, 0.035);
    let height = front ? 0 : 1;
    let angle = Infinity, oldHeight = -1, moving = false;
    const first = index * ROWS * 2;
    for (let row = 0; row < ROWS - 1; row++) {
      const i = first + row * 2;
      triangles.push(i, i + 1, i + 3, i, i + 3, i + 2);
    }
    return {
      name,
      get height() { return height; },
      /** Where a reach crosses the exposed pane, in either direction. */
      stop(from: Vector3, to: Vector3) {
        if (height === 0) return 1;
        const c = Math.cos(door.rotation.y), s = Math.sin(door.rotation.y);
        const gap = (at: Vector3) =>
          (c * (at.x - hinge[0]) - s * (at.z - hinge[2]) + hinge[0]) * side - glassX(at.y);
        const start = gap(from), end = gap(to);
        const edge = Math.sign(start) * 0.025;
        if (Math.abs(start) < 0.001 || (end - edge) * start >= 0 || Math.abs(end - start) < 1e-6) return 1;
        const hit = Math.max(0, (start - edge) / (start - end));
        const y = MathUtils.lerp(from.y, to.y, hit);
        const upper = LOW + height * STROKE;
        if (y < LOW || y > upper) return 1;
        const x = MathUtils.lerp(from.x, to.x, hit), z = MathUtils.lerp(from.z, to.z, hit);
        const along = s * (x - hinge[0]) + c * (z - hinge[2]) + hinge[2];
        const fraction = 1 - (upper - y) / STROKE;
        if (along < MathUtils.lerp(low[0], high[0], fraction) || along > MathUtils.lerp(low[1], high[1], fraction)) return 1;
        return hit;
      },
      move(way: number, dt: number) {
        const next = MathUtils.clamp(height - way * dt / FULL_TRAVEL, 0, 1);
        const runs = next !== height;
        height = next;
        if (runs) motor.set(0.34, way > 0 ? 0.96 : 1);
        if ((!runs && moving) || (runs && (height === 0 || height === 1))) {
          motor.set(0);
          area.sound.play('window_stop', door, height === 0 ? 0.88 : 1, 0.10, 0.9);
        }
        moving = runs && height > 0 && height < 1;
      },
      draw() {
        if (height === oldHeight && door.rotation.y === angle) return false;
        oldHeight = height;
        angle = door.rotation.y;
        const c = Math.cos(angle), s = Math.sin(angle);
        const rise = height * STROKE;
        // Measure along the original edge, then lower the visible portion through the seal.
        const upper = LOW + rise;
        for (const [row, y] of [LOW - 0.008, upper].entries()) for (const end of [0, 1]) {
          const fraction = 1 - (upper - y) / STROKE;
          const z = MathUtils.lerp(low[end], high[end], fraction) - hinge[2];
          const x = side * glassX(y) - hinge[0];
          const i = first + row * 2 + end;
          position.setXYZ(i, hinge[0] + c * x + s * z, y, hinge[2] + c * z - s * x);
          uv.setXY(i, end, fraction);
          along.setXY(i, s, c);
        }
        if (height === 0) {
          for (let i = first + 1; i < first + ROWS * 2; i++) {
            position.setXYZ(i, position.getX(first), position.getY(first), position.getZ(first));
          }
        }
        return true;
      },
    };
  });
  geometry.setAttribute('position', position);
  geometry.setAttribute('uv', uv);
  geometry.setAttribute('along', along);
  geometry.setIndex(triangles);
  const draw = () => {
    let changed = false;
    for (const pane of panes) if (pane.draw()) changed = true;
    if (changed) position.needsUpdate = uv.needsUpdate = along.needsUpdate = true;
  };
  const from = new Vector3(), to = new Vector3();
  area.handStops.push((start, end) => {
    truck.worldToLocal(from.copy(start));
    // Use the same local coordinates for both ends, including a scaled driving cab.
    truck.worldToLocal(to.copy(end));
    let part = 1;
    for (const pane of panes) part = Math.min(part, pane.stop(from, to));
    return part;
  });
  draw();
  return { panes, draw };
}
