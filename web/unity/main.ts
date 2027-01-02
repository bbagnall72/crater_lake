import { Frustum, Group, MathUtils, Matrix4, PerspectiveCamera, Quaternion, Vector3, type Camera, type Mesh, type Object3D, type Scene, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { Game } from '../src/engine/game';
import { handsReady } from '../src/engine/handLook';
import { loadPhysics } from '../src/engine/physics';
import { restWhatIsStill, skipDarkLamps } from '../src/engine/stillness';
import type { ControllerInput, FrameInput, Pose, UnityHost } from '../src/host/unity';
import type { AreaId } from '../src/story';
import { SceneBridge } from './scene';
import type { Sound } from './sound';
import type { View } from './views';

declare const unityHost: UnityHost;
declare const tickTimers: (dt: number) => void;

function move(object: Group | Game['player']['camera'], pose: Pose) {
  object.position.fromArray(pose.position);
  object.quaternion.fromArray(pose.orientation);
}

class Controller {
  grip = new Group();
  aim = new Group();
  private connected = false;
  private source;

  constructor(handedness: 'left' | 'right') {
    this.grip.visible = this.aim.visible = false;
    this.source = {
      handedness,
      gamepad: {
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 6 }, () => ({ pressed: false, touched: false, value: 0 })),
        hapticActuators: [{ pulse: (strength: number, ms: number) => {
          unityHost.buzz(handedness, strength, ms);
          return Promise.resolve(true);
        } }],
      },
    };
  }

  read(input: ControllerInput | null) {
    const gamepad = this.source.gamepad;
    gamepad.axes[2] = input?.axes[0] ?? 0;
    gamepad.axes[3] = input?.axes[1] ?? 0;
    for (let i = 0; i < gamepad.buttons.length; i++) {
      const button = input?.buttons[i];
      gamepad.buttons[i].pressed = button?.pressed ?? false;
      gamepad.buttons[i].touched = button?.touched ?? button?.pressed ?? false;
      gamepad.buttons[i].value = button?.value ?? 0;
    }
    if (this.connected !== !!input) {
      this.connected = !!input;
      this.grip.dispatchEvent({ type: input ? 'connected' : 'disconnected', data: this.source } as never);
    }
    const aim = input?.aim ?? input?.grip;
    this.grip.visible = !!input?.grip;
    this.aim.visible = !!aim;
    if (input?.grip) move(this.grip, input.grip);
    if (aim) move(this.aim, aim);
  }
}

/** Supplies the small subset of WebXR state that the shared player reads. */
class Tracking {
  readonly left = new Controller('left');
  readonly right = new Controller('right');
  private position = new Vector3();
  private orientation = new Quaternion();
  private transform = { position: this.position, orientation: this.orientation };
  private view = { transform: this.transform, views: [{ transform: this.transform }] };
  private frame = { getViewerPose: () => this.view };
  private referenceSpace = { addEventListener() {}, removeEventListener() {} };
  private target: WebGLRenderTarget | null = null;
  private clearTarget = false;

  constructor(private bridge: SceneBridge) {}

  private frustum = new Frustum();
  private projection = new Matrix4();
  readonly renderer = {
    domElement: { style: {}, addEventListener() {} },
    xr: {
      isPresenting: false, enabled: true,
      getControllerGrip: (index: number) => (index ? this.right : this.left).grip,
      getController: (index: number) => (index ? this.right : this.left).aim,
      getReferenceSpace: () => this.referenceSpace,
      getFrame: () => this.frame,
      setFoveation() {},
    },
    getRenderTarget: () => this.target,
    setRenderTarget: (target: WebGLRenderTarget | null) => {
      this.target = target;
      this.clearTarget = false;
    },
    clear: () => { this.clearTarget = this.target !== null; },
    info: { render: { calls: 0, triangles: 0 } },
    initTexture: (texture: Texture) => this.bridge.preparePicture(texture),
    prepareMesh: (mesh: Mesh) => this.bridge.prepareMesh(mesh),
    compile() {},
    compileAsync: async (scene: Object3D, _camera: Camera, lighting?: Scene) => {
      if (lighting) scene.traverse((object) => this.bridge.prepareMesh(object));
    },
    render: (scene: Scene, camera: Camera) => {
      scene.updateMatrixWorld();
      camera.updateWorldMatrix(true, false);
      const perspective = camera as PerspectiveCamera;
      if (this.target && this.clearTarget && perspective.isPerspectiveCamera) {
        this.bridge.renderPicture(this.target.texture, perspective);
        this.clearTarget = false;
        return;
      }
      this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const stats = this.renderer.info.render;
      stats.calls = stats.triangles = 0;
      scene.traverseVisible((object) => {
        const mesh = object as Mesh & { count?: number };
        if (this.target || (mesh.geometry && mesh.geometry.drawRange.count === 0)) this.bridge.prepareMesh(mesh);
        if (!mesh.geometry || !mesh.material || (mesh.frustumCulled && !this.frustum.intersectsObject(mesh))) return;
        const { index, attributes, drawRange, groups } = mesh.geometry;
        const count = Math.min(index?.count ?? attributes.position.count, drawRange.start + drawRange.count) - drawRange.start;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        if (!materials.some((material) => material.visible)) return;
        stats.calls += Array.isArray(mesh.material) ? groups.length : 1;
        if (mesh.isMesh) stats.triangles += Math.floor(count / 3) * (mesh.count ?? 1);
      });
    },
  };

  read(game: Game, input: FrameInput) {
    const { xr } = this.renderer;
    const entering = xr.isPresenting !== !!input.head;
    xr.isPresenting = !!input.head;
    if (entering) game.player.switchView();
    if (input.head) {
      this.position.fromArray(input.head.position);
      this.orientation.fromArray(input.head.orientation);
      if (!entering) move(game.player.camera, input.head);
    }
    this.left.read(input.left);
    this.right.read(input.right);
  }
}

/** Seconds until the headset has told where the head is. */
const SETTLES = 0.4;
const areas: readonly AreaId[] = ['roadside', 'lake-road', 'campground', 'dream'];

export async function create(area?: AreaId, startScreen = false) {
  restWhatIsStill();
  skipDarkLamps();
  await loadPhysics();
  const bridge = new SceneBridge(unityHost);
  const tracking = new Tracking(bridge);
  const game = new Game(tracking.renderer as unknown as WebGLRenderer, unityHost, areas);
  game.quit = () => unityHost.quit?.();
  const sound = game.sound as unknown as Sound;
  const saved = area ?? game.progress.area;
  const wanted = areas.includes(saved) ? saved : 'roadside';
  if (wanted !== game.progress.area) game.progress.assume(wanted);
  if (startScreen) game.holdForStart(game.progress.begun);
  await game.load(wanted);
  await handsReady;

  let opacity = game.fadeOpacity;
  let waited = 0;
  const viewCamera = new PerspectiveCamera(104, 1.5, .05, game.player.camera.far);
  function draw(view?: View, tracked = false) {
    const area = game.area;
    const held = game.player.held.map((prop) => prop.mesh);
    if (!view && !tracked && area.id === 'roadside') {
      bridge.draw(area.scene, held, area.id);
      return;
    }
    area.scene.updateMatrixWorld();
    if (view) {
      viewCamera.position.set(view.x, view.y, view.z);
      viewCamera.rotation.set(MathUtils.degToRad(view.pitch), MathUtils.degToRad(view.yaw), 0, 'YXZ');
      viewCamera.fov = view.fov;
      viewCamera.aspect = 960 / view.height;
    } else {
      game.player.camera.getWorldPosition(viewCamera.position);
      game.player.camera.getWorldQuaternion(viewCamera.quaternion);
      // Allow for both eyes and for shadows near the edge of the headset view.
      viewCamera.fov = 104;
      viewCamera.aspect = 1.5;
    }
    viewCamera.far = game.player.camera.far;
    viewCamera.updateProjectionMatrix();
    viewCamera.updateMatrixWorld();
    const renderer = game.player.renderer;
    const eye = game.player.camera;
    const [at, turn] = [eye.position.clone(), eye.quaternion.clone()];
    if (view) {
      // What an area draws depends on where the player looks.
      eye.parent!.updateWorldMatrix(true, false);
      viewCamera.matrixWorld.clone().premultiply(eye.parent!.matrixWorld.clone().invert()).decompose(eye.position, eye.quaternion, eye.scale);
      eye.updateMatrixWorld();
      area.preview(0);
    }
    const renderArgs = [renderer, area.scene, viewCamera, null];
    // This also picks what can be seen from here. Doing it twice would hide what the first time had joined together.
    Reflect.apply(area.scene.onBeforeRender, area.scene, renderArgs);
    try {
      bridge.draw(area.scene, held, area.id, area.id === 'roadside' ? undefined : { renderer, camera: viewCamera });
    } finally {
      area.rooms.restore();
      Reflect.apply(area.scene.onAfterRender, area.scene, renderArgs);
      if (view) {
        eye.position.copy(at);
        eye.quaternion.copy(turn);
        eye.updateMatrixWorld();
      }
    }
  }

  unityHost.fade(opacity);
  draw();
  return {
    game,
    frame(dt: number, input?: FrameInput, displayDt?: number, view?: View, displayFrames = 1, shown = true) {
      if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Invalid frame duration');
      if (input) tracking.read(game, input);
      if (displayDt) game.frameRate.update(displayDt, true, !!input?.head, displayFrames);
      if (game.starting && input?.head && waited <= SETTLES && (waited += dt) > SETTLES) game.showStart();
      tickTimers(dt);
      game.update(dt);
      sound.step();
      if (opacity !== game.fadeOpacity) unityHost.fade(opacity = game.fadeOpacity);
      if (shown) draw(view, !!input?.head); // the app may take several steps for one picture
    },
    stop() {
      try {
        game.stop();
      } finally {
        sound.stop();
        bridge.draw(null);
      }
    },
  };
}
