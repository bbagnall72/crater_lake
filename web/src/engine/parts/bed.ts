import { BoxGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../area';

interface Surface {
  /** Centre of the top, in the bed's own coordinates. */
  at: V3;
  size: [number, number];
  widthAt?: (x: number) => number;
}

interface BedOptions {
  parent: Object3D;
  mattress: Surface;
  pillow?: Surface;
  available(): boolean;
  ready(): boolean;
  denied(): void;
  beforeSleep?(): void | Promise<void>;
  sleep(lying: boolean): void | Promise<void>;
  wake?(): void;
  /** True while the eyes are closed, including the silent beat before the transfer. */
  closed?(closed: boolean): void;
  reach?: number;
  aimSize?: Surface['size'];
}

const TOUCH = 0.28;
const REAL_FLOOR = 0.6;
const DWELL = 0.7;

function covers({ at, size, widthAt }: Surface, eyes: Vector3) {
  const x = eyes.x - at[0];
  return Math.abs(x) <= size[0] / 2 && Math.abs(eyes.z - at[2]) <= (widthAt?.(x) ?? size[1]) / 2;
}

/** A bed's origin is on the room floor. Head tracking uses the XR floor, before any lift for the mattress. */
export function addBed(area: Area, options: BedOptions) {
  const { player, sound } = area.game;
  const { parent, mattress, pillow } = options;
  const name = `${area.id}.go_to_sleep`;
  const eyes = new Vector3();
  const centre = parent.localToWorld(new Vector3(...mattress.at)).setY(parent.getWorldPosition(new Vector3()).y);
  const contact = () => {
    const realHeight = player.bedEyes(eyes);
    if (realHeight === null || realHeight < 0) return null;
    parent.worldToLocal(eyes);
    const surface = pillow && covers(pillow, eyes) ? pillow : covers(mattress, eyes) ? mattress : null;
    if (!surface) return null;
    const y = surface.at[1];
    if ((eyes.y >= y && eyes.y <= y + TOUCH) || (y > 0 && realHeight < REAL_FLOOR)) {
      return Math.min(mattress.at[1], Math.max(0, y + 0.2 - eyes.y));
    }
    return null;
  };

  let running = false;
  let dwell = 0;
  let tried = false;
  const start = async () => {
    if (running || !options.available()) return;
    if (!options.ready()) {
      options.denied();
      return;
    }
    running = true;
    const lift = contact();
    const physical = lift !== null;
    if (physical) player.restOn(name, lift);
    sound.play('pillow', parent);
    const settling = options.beforeSleep?.();
    await sleepScene(area, physical, () => player.restingAt === name, async () => {
      await settling;
      await options.sleep(physical);
    }, options.closed);
    options.wake?.();
    running = false;
  };

  const [aimLength, aimWidth] = options.aimSize ?? mattress.size;
  const target = new Mesh(new BoxGeometry(aimLength, 0.4, aimWidth), new MeshBasicMaterial({ visible: false }));
  target.position.set(...mattress.at);
  parent.add(target);
  area.selectable({
    name: 'go_to_sleep', object: target, label: 'Go to sleep', range: options.reach ?? 2.6,
    through: !!options.reach,
    enabled: () => !running && options.available() && player.feet().distanceToSquared(centre) < 2.6 ** 2,
    action: start,
  });

  area.onUpdate((dt) => {
    if (player.restingAt !== name && !options.available()) return;
    const lift = contact();
    if (player.restingAt === name) {
      if (lift === null) player.leaveBed(name);
      else player.restOn(name, lift);
    }
    if (lift === null) {
      dwell = 0;
      tried = false;
    } else if (!tried && !running && options.available() && !player.locked && !area.game.menu) {
      dwell += dt;
      if (dwell + 1e-6 >= DWELL) {
        tried = true;
        void start();
      }
    } else {
      dwell = 0;
    }
  });
  return start;
}

/** Screen-space so the same soft edges close over both eyes, even when looking straight up. */
async function sleepScene(area: Area, physical: boolean, resting: () => boolean, asleep: () => Promise<void>, closed?: (closed: boolean) => void) {
  const { game } = area;
  const closure = { value: 0 };
  const lids = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: { closure },
    vertexShader: `
      varying vec2 screen;
      void main() {
        screen = position.xy;
        gl_Position = vec4(screen, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform float closure;
      varying vec2 screen;
      void main() {
        float gap = mix(1.18, -0.16, closure) - 0.12 * screen.x * screen.x;
        float edge = abs(screen.y + 0.1 * closure) - gap;
        float shade = smoothstep(-0.07, 0.06, edge);
        gl_FragColor = vec4(vec3(0.045, 0.021, 0.013) * (1.0 - smoothstep(0.04, 0.20, edge)), shade);
      }
    `,
    transparent: true, depthTest: false, depthWrite: false,
  }));
  lids.frustumCulled = false;
  lids.renderOrder = 1000;
  game.player.camera.add(lids);

  let shut = 0;
  let opening = 1;
  let transferring = false;
  let eyesClosed = false;
  const watch = (dt: number) => {
    if (physical && !resting()) opening = Math.max(0, opening - dt * 5);
    closure.value = shut * opening;
    lids.visible = closure.value > 0;
    game.sound.sleepQuiet(closure.value, !!closed);
    const full = closure.value >= 0.999;
    if (eyesClosed !== full) closed?.(eyesClosed = full);
  };
  const stop = area.onUpdate(watch);
  const clear = () => {
    if (!lids.parent) return;
    lids.removeFromParent();
    lids.geometry.dispose();
    lids.material.dispose();
    game.sound.sleepQuiet(0);
    if (eyesClosed) closed?.(eyesClosed = false);
  };
  lids.visible = false;
  area.onLeave(() => { if (!transferring) clear(); });

  await area.animate(1.75, (p) => { shut = p * p * (3 - 2 * p); });
  for (let i = 0; i < 3; i++) {
    if ((!closed || i === 0) && (!physical || resting())) game.sound.breath();
    await area.wait(1.2);
  }

  transferring = true;
  try {
    await asleep();
    const morning = game.area;
    if (morning !== area) {
      morning.onLeave(clear);
      const stopMorning = morning.onUpdate(watch);
      await morning.animate(1.3, (p) => { shut = 1 - p; });
      stopMorning();
    } else {
      transferring = false;
      await area.animate(1.3, (p) => { shut = 1 - p; });
    }
  } finally {
    stop();
    clear();
  }
}
