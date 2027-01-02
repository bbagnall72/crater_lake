import { Rooms } from './rooms';
import {
  BoxGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh, Light, Line, Matrix4, Mesh, MeshBasicMaterial, Object3D,
  PointLight, Quaternion, Scene, SpotLight, Sprite, Vector3, type BufferGeometry, type ColorRepresentation, type Texture,
} from 'three';
import type { Collider } from '@dimforge/rapier3d-compat';
import { Palms } from './palms';
import { dress, type LookName } from '../looks';
import { storyArea, type AreaId, type ItemId, type StoryFlag } from '../story';
import type { Script } from './dialogue';
import type { Pinch } from './pinch';
import { Footsteps, type GroundKind, type GroundShape } from './footsteps';
import type { Game } from './game';
import type { Handle, Selectable, WorkSpot } from './hands';
import { makeItem } from './items';
import type { Made, Thing } from './progress';
import { box, cylinder, METAL, Physics, TIN, WOOD, type Material, type Mover, type Prop, type Surface } from './physics';
import { knocksOf, listen, type Knocks } from './knock';
import { Bite, Breakable, Button, Character, Chop, Crank, Hinge, Ladder, Latch, Pad, Pry, Screw, Slider, Socket, Tie, ToolSpot, Zone } from './parts';
import type { BiteOptions, BreakableOptions, ButtonOptions, CharacterOptions, ChopOptions, CrankOptions, HingeOptions, LadderOptions, LatchOptions, PadOptions, PryOptions, ScrewOptions, SliderOptions, SocketOptions, TieOptions, ToolSpotOptions, ZoneOptions } from './parts';
import { ShapeStore, solidShape, turnOf, type Shape, type V3 } from './shapes';
import type { Ambience, Effect, Loop } from './sound';
import { Panel, type PanelLook } from './text';

export type { V3 } from './shapes';

export interface Look extends Shape {
  color: ColorRepresentation;
  at: V3;
  /** Degrees about x, y and z. */
  turn?: V3;
  parent?: Object3D;
  /** 0 to 1: shines by itself, for lamps and screens. */
  glow?: number;
}
export type SolidLook = Look;

export interface PropLook extends Look {
  name?: string;
  /** What kind of thing it is, for sockets, pads and tool spots. */
  tag?: string;
  material?: Material;
  /** Too big to pick up, but it falls and rolls. */
  heavy?: boolean;
  /** A drawing from src/looks.ts instead of the plain shape. */
  dress?: LookName;
  /** What it sounds like on impact. Without this its material decides. */
  knocks?: Knocks;
  /** A second solid part, for a tool with a head. */
  head?: { box: V3; at: V3 };
  /** Where the business end is. */
  tip?: V3;
  /** Held between the tips of thumb and finger, however it was picked up. */
  pinch?: Pinch;
  /** An open cup: the cylinder is hollow, with walls so thick. Things can stand in it. */
  hollow?: number;
}

export interface OutdoorOptions {
  sky?: ColorRepresentation;
  ground?: ColorRepresentation;
  /** Metres at which the fog closes in. */
  fog?: number;
  /** 0 is pitch dark, 1 is a bright day. */
  light?: number;
  ambience?: Ambience;
}

const SURFACES = new Map<Material, Surface>([[WOOD, 'wood'], [METAL, 'metal'], [TIN, 'tin']]);

/** The bottom of an open cup. */
const cupFloor = ({ cylinder: [radius, high] = [0, 0], hollow = 0 }: PropLook) => solidShape({ cylinder: [radius, hollow] }).setTranslation(0, (hollow - high) / 2, 0);

/** What src/areas/<id>/index.ts has to export. It fills the area once, each time the player arrives. */
export type BuildArea = (area: Area) => void | Promise<void>;

const UNSEEN = new MeshBasicMaterial({ visible: false });

export interface Examined extends Partial<Pick<Selectable, 'enabled' | 'range' | 'aimed' | 'through'>> {
  /** The name also makes the label, "Look at the ...", and the node, "look_...". */
  name: string;
  label?: string;
  object?: Object3D;
  at?: V3;
  box?: V3;
  turn?: V3;
  parent?: Object3D;
  lines?: string[];
}

/**
 * One area of the game: its own scene, physics and script. This is the whole toolkit for building one.
 * Everything made here disappears when the player leaves. What must be remembered goes in `progress`.
 */
export class Area {
  scene = new Scene();
  readonly rooms = new Rooms();
  physics = new Physics(() => this.game.area === this ? this.game.recorder : null);
  readonly footsteps = new Footsteps(this);
  script: Script = {};
  /** Seconds since the player arrived. */
  time = 0;
  /** Where the player starts, and the direction in degrees: 0 looks north (-z), 90 looks west. */
  start: { at: V3; turn: number } = { at: [0, 0, 0], turn: 0 };
  /** Where shot arrows come back to. */
  arrowReturn: Vector3 | null = null;
  /** The flashlight's beam. There is only one, because each light costs the headset time. */
  beam = new SpotLight(0xfff2d0, 0, 18, 0.42, 0.5, 1.2);
  handles: Handle[] = [];
  /** Whether a fingertip is within reach of a physical control. */
  fingerControls: ((tip: Vector3, reach: number) => boolean)[] = [];
  /** Fraction of a tracked reach available before it meets a thin surface. */
  handStops: ((from: Vector3, to: Vector3) => number)[] = [];
  selectables: Selectable[] = [];
  sockets: Socket[] = [];
  workSpots: WorkSpot[] = [];
  characters: Character[] = [];
  chops: Chop[] = [];
  bites: Bite[] = [];
  /** What the solid things that are made from now on are made of, for the sound of an axe on them. */
  surface: Surface = 'earth';
  /** The bed of the truck, when the truck is here. What lies in it travels along. */
  truck: Object3D | null = null;
  stockedTruck = false;
  truckCab?: Object3D;

  private named = new Map<string, unknown>();
  private trackNewProps = false;
  private updaters: ((dt: number) => void)[] = [];
  private runningUpdaters?: ((dt: number) => void)[];
  private ownedLooks = new Set<Mesh>();
  private transferredScenery?: Object3D;
  private endings = new Map<Prop, (() => void)[]>();
  private farewells: (() => void)[] = [];
  private waiting: { ready: () => boolean; done: () => void }[] = [];
  private shapes = new ShapeStore();
  private daylight: { light: Light; full: number }[] = [];
  private brightness = 1;
  private moving = new Map<Object3D, Mover>();
  private madeOf = new Map<Object3D, Made>();
  private loops: Loop[] = [];
  private palms: Palms;
  private shelters: { place: Object3D; half: Vector3; closed: () => number }[] = [];

  constructor(readonly game: Game, readonly id: AreaId, readonly from?: string) {
    this.scene.add(this.beam, this.beam.target);
    this.scene.onBeforeRender = (renderer, _scene, camera) => {
      // Offscreen views (including the truck mirrors) have their own camera and draw all rooms.
      if (renderer.xr.isPresenting && !renderer.xr.enabled) return;
      if (!renderer.xr.isPresenting && renderer.getRenderTarget()) return;
      this.rooms.prepare(camera);
      this.rooms.drawWork();
    };
    this.scene.onAfterRender = () => this.rooms.restore();
    this.palms = new Palms(this);
  }

  get progress() { return this.game.progress; }
  get sound() { return this.game.sound; }

  /** A default surface, or a patch overriding the default. Later patches take precedence. */
  ground(kind: GroundKind, shape?: GroundShape) { this.footsteps.ground(kind, shape); }

  // --- Looks and solid things ---------------------------------------------------------------------------------------

  /** Sky, light, fog and a large flat ground. */
  outdoors({ sky = 0x9fb9c4, ground = 0x7d8478, fog = 90, light = 1, ambience = 'wind' }: OutdoorOptions = {}, quiet = false) {
    this.indoors({ dark: sky, fog, light, ambience }, quiet);
    const sun = new DirectionalLight(0xfff1d6, 2 * light);
    sun.position.set(6, 12, 4);
    this.scene.add(sun);
    this.daylight.push({ light: sun, full: sun.intensity });
    // The ground is a thick slab, so nothing can be pushed through it.
    this.solid({ box: [300, 1, 300], at: [0, -0.5, 0], color: ground });
  }

  /** Only light and background. Add your own floor and walls. */
  indoors({ dark = 0x101416, fog = 40, light = 0.6, ambience = 'none', loudness }: {
    dark?: ColorRepresentation; fog?: number; light?: number; ambience?: Ambience; loudness?: number;
  } = {}, quiet = false) {
    this.brightness = this.scene.userData.daylight = light;
    const color = new Color(dark);
    this.scene.background = color;
    this.scene.fog = new Fog(color, fog * 0.28, fog);
    const sky = new HemisphereLight(0xffffff, 0x6d6a60, 2.2 * light);
    this.scene.add(sky);
    this.daylight.push({ light: sky, full: sky.intensity });
    if (!quiet) this.sound.ambience(ambience, loudness);
  }

  /**
   * A recording that goes on until the player leaves: wind, water, an engine. It is silent until `set(loud, pitch)`, which
   * can be called every frame. `reach` is how many metres from `from` it is still as loud as it gets.
   * `fade` sets the gain envelope time constant in seconds.
   */
  loop(effect: Effect, from?: Object3D, reach?: number, fade?: number, rolloff?: number): Loop {
    const loop = this.sound.loop(effect, from, reach, fade, rolloff);
    this.loops.push(loop);
    return loop;
  }

  /** The inside of a building. What sounds outdoors is muffled there: by all of it, or by the part from 0 to 1 that `closed` gives. */
  shelter({ parent, at, box: size, closed = () => 1 }: { parent?: Object3D; at: V3; box: V3; closed?: () => number }) {
    if (!this.shelters.length) {
      const eyes = new Vector3();
      this.onUpdate(() => {
        const head = this.game.player.head();
        let cover = 0;
        for (const { place, half, closed } of this.shelters) {
          place.worldToLocal(eyes.copy(head));
          if (Math.abs(eyes.x) < half.x && Math.abs(eyes.y) < half.y && Math.abs(eyes.z) < half.z) cover = Math.max(cover, closed());
        }
        this.sound.shelter(cover);
      });
      this.onLeave(() => this.sound.shelter(0));
    }
    this.shelters.push({ place: this.unlist(this.place(at, undefined, parent)), half: new Vector3(...size).multiplyScalar(0.5), closed });
  }

  /** Downloads the recordings in src/sounds/<folder>, which are only for this area. */
  recordings(folder: string) {
    for (const _ of this.recordingSteps(folder)) { void _; }
  }

  *recordingSteps(folder: string) {
    this.loops.push({ set() {}, stop: () => this.sound.forget(folder) });
    yield* this.sound.fetchSteps(folder);
  }

  /** Dims the light that is everywhere, for walking into a dark house. 1 is as it was made, 0 is black. */
  dim(part: number) {
    for (const { light, full } of this.daylight) light.intensity = full * part;
    this.scene.userData.daylight = this.brightness * part;
  }

  /** A lamp. Use at most three or four in an area. */
  lamp(at: V3, { color = 0xffd9a0 as ColorRepresentation, strength = 6, reach = 8, parent = this.scene as Object3D } = {}): PointLight {
    const light = new PointLight(color, strength, reach, 1.4);
    light.position.set(...at);
    parent.add(light);
    return light;
  }

  group(at: V3 = [0, 0, 0], turn = 0, parent: Object3D = this.scene): Group {
    const group = new Group();
    group.position.set(...at);
    group.rotation.y = (turn * Math.PI) / 180;
    parent.add(group);
    return group;
  }

  /** Something to look at that everything passes through. */
  decor(look: Look, geometry = this.shapes.geometry(look)): Mesh {
    const mesh = new Mesh(geometry, this.shapes.material(look.color, look.glow));
    mesh.position.set(...look.at);
    mesh.quaternion.copy(turnOf(look.turn));
    (look.parent ?? this.scene).add(mesh);
    const { parent, ...part } = look;
    if (parent) this.madeOf.get(parent)?.parts.push(part);
    return mesh;
  }

  /** A wall, floor or piece of furniture. Inside the `part` of a door or a mover it moves along. */
  solid(look: SolidLook): Mesh {
    const mesh = this.decor(look);
    this.makeSolid(mesh, look);
    return mesh;
  }

  /** Solid but unseen: for things whose looks are part of one large drawing. */
  block({ parent, ...shape }: Shape & { at: V3; turn?: V3; parent?: Object3D }): Object3D {
    const place = this.place(shape.at, shape.turn, parent);
    this.makeSolid(place, shape);
    return this.unlist(place);
  }

  /**
   * Takes a mere place off the list of what has to be drawn, because an area has hundreds and every one is gone through for
   * every frame. It still knows what it belongs to, and is back on the list as soon as something is put in it.
   */
  private unlist(place: Object3D): Object3D {
    const { children } = place.parent!;
    children.splice(children.lastIndexOf(place), 1);
    place.add = (...things) => {
      delete (place as Partial<Object3D>).add;
      if (place.parent) children.push(place);
      return place.add(...things);
    };
    return place;
  }

  private place(at: V3, turn?: V3, parent: Object3D = this.scene): Object3D {
    const place = new Object3D();
    place.position.set(...at);
    place.quaternion.copy(turnOf(turn));
    parent.add(place);
    return place;
  }

  /** An unseen wall in the open, where the playable part ends. Words that hang in the air do not come nearer because of it. */
  edge(shape: Shape & { at: V3; turn?: V3 }) {
    const place = this.place(shape.at, shape.turn);
    this.physics.markEdge(this.makeSolid(place, shape));
    this.unlist(place);
  }

  makeSolid(object: Object3D, shape: Shape): Collider {
    for (let above: Object3D | null = object; above; above = above.parent) {
      const mover = this.moving.get(above);
      if (mover) return this.sounding(this.physics.addToMover(mover, object, solidShape(shape)));
    }
    return this.sounding(this.physics.addFixed(object, solidShape(shape)));
  }

  private sounding(collider: Collider) {
    if (this.surface !== 'earth') this.physics.setSurface(collider, this.surface);
    return collider;
  }

  /** Four walls round a rectangle, with gaps. Each gap is a door or window in the wall on that side. */
  room({ at, size: [width, height, depth], color, thick = 0.15, gaps = [], roof = true, floor, parent }: {
    /** Middle of the floor. */
    at: V3; size: V3; color: ColorRepresentation; thick?: number; roof?: boolean; floor?: ColorRepresentation; parent?: Object3D;
    /** `from` is metres along the wall from its west or north end. `low` and `high` are heights above the floor. */
    gaps?: { side: 'north' | 'south' | 'west' | 'east'; from: number; width: number; low?: number; high?: number }[];
  }) {
    const base = this.group(at, 0, parent);
    for (const side of ['north', 'south', 'west', 'east'] as const) {
      const sideways = side === 'west' || side === 'east';
      const long = sideways ? depth : width;
      const away = (side === 'north' || side === 'west' ? -1 : 1) * ((sideways ? width : depth) / 2);
      const piece = (from: number, to: number, low: number, high: number) => {
        if (to - from < 0.01 || high - low < 0.01) return;
        const middle = (from + to) / 2 - long / 2;
        const extra = sideways ? 0 : thick; // the north and south walls close the corners
        const [grow, shift] = [(from ? 0 : extra / 2) + (to < long ? 0 : extra / 2), (to < long ? 0 : extra / 4) - (from ? 0 : extra / 4)];
        this.solid({
          parent: base, color,
          box: sideways ? [thick, high - low, to - from] : [to - from + grow, high - low, thick],
          at: sideways ? [away, (low + high) / 2, middle] : [middle + shift, (low + high) / 2, away],
        });
      };
      let done = 0;
      for (const gap of gaps.filter((g) => g.side === side).sort((a, b) => a.from - b.from)) {
        const [low, high] = [gap.low ?? 0, gap.high ?? 2.05];
        piece(done, gap.from, 0, height);
        piece(gap.from, gap.from + gap.width, 0, low);
        piece(gap.from, gap.from + gap.width, high, height);
        done = gap.from + gap.width;
      }
      piece(done, long, 0, height);
    }
    if (roof) this.solid({ parent: base, box: [width + thick, 0.12, depth + thick], at: [0, height + 0.06, 0], color });
    if (floor !== undefined) this.solid({ parent: base, box: [width, 0.1, depth], at: [0, -0.04, 0], color: floor });
    return base;
  }

  /** Pine trees at these places. Cheap to draw, however many there are. */
  trees(places: [x: number, z: number][], { solid = true, color = 0x687267 as ColorRepresentation } = {}) {
    const trunks = new InstancedMesh(new CylinderGeometry(0.15, 0.22, 1.5, 8), this.shapes.material(0x77716a), places.length);
    const crowns = new InstancedMesh(new ConeGeometry(1.5, 1, 8), this.shapes.material(color), places.length);
    places.forEach(([x, z], i) => {
      const height = 5 + (i % 5);
      trunks.setMatrixAt(i, new Matrix4().makeTranslation(x, 0.75, z));
      crowns.setMatrixAt(i, new Matrix4().compose(new Vector3(x, 1.2 + height / 2, z), new Quaternion(), new Vector3(1, height, 1)));
      if (!solid) return;
      const trunk = new Object3D();
      trunk.position.set(x, 0.75, z);
      this.physics.addFixed(trunk, cylinder(0.2, 1.5));
    });
    this.scene.add(trunks, crowns);
  }

  /** Text on a board, a page or a wall. */
  sign({ at, turn = 0, parent, ...look }: Omit<PanelLook, 'onTop'> & { at: V3; turn?: number; parent?: Object3D }, text: string | Texture): Panel {
    const panel = new Panel(look, text);
    panel.position.set(...at);
    panel.rotation.y = (turn * Math.PI) / 180;
    (parent ?? this.scene).add(panel);
    return panel;
  }

  // --- Loose things -------------------------------------------------------------------------------------------------

  /** A loose object that falls, collides and can be picked up. An optional geometry belongs to this prop alone. */
  prop(look: PropLook, geometry?: BufferGeometry, addParts?: (prop: Prop) => void): Prop {
    const prop = this.physics.addProp(this.decor({ ...look, parent: this.scene }, geometry), look.hollow ? cupFloor(look) : solidShape(look), look.material ?? WOOD);
    if (geometry) {
      const mesh = prop.mesh as Mesh;
      this.ownedLooks.add(mesh);
      this.whenGone(prop, () => {
        this.ownedLooks.delete(mesh);
        geometry.dispose();
      });
    }
    if (look.hollow) this.physics.addWalls(prop, ...look.cylinder!, look.hollow, look.material ?? WOOD);
    if (look.dress) dress(prop.mesh as Mesh, look.dress);
    prop.tag = look.tag ?? '';
    prop.heavy = look.heavy;
    if (look.tip) prop.tip = new Vector3(...look.tip);
    if (look.head) this.physics.addHead(prop, box(...look.head.box), new Vector3(...look.head.at), METAL);
    const surface = SURFACES.get(look.material ?? WOOD);
    if (surface) for (const collider of [prop.collider, prop.head]) if (collider) this.physics.setSurface(collider, surface);
    addParts?.(prop);
    listen(this, prop, look.knocks ?? knocksOf(look.material ?? WOOD));
    const { parent: _, ...bare } = look;
    prop.made = { look: bare, parts: [] };
    this.madeOf.set(prop.mesh, prop.made);
    if (look.name) this.register(look.name, prop);
    if (this.trackNewProps) this.rooms.trackLoose(prop.mesh);
    return prop;
  }

  /** Initial bounds include the detail added by the area once each prop is built. */
  trackPropsForDrawing() {
    for (const prop of this.physics.props) this.rooms.trackLoose(prop.mesh);
    this.trackNewProps = true;
  }

  /** A sheet of paper with writing, to pick up and read. */
  page({ name, at, turn, size = [0.21, 0.28], handwritten = true }: { name?: string; at: V3; turn?: V3; size?: [number, number]; handwritten?: boolean }, text: string): Prop {
    const prop = this.prop({ name, tag: 'page', at, turn, box: [size[0], size[1], 0.006], color: 0xe9e2cc, knocks: 'paper' });
    const writing = new Panel({ width: size[0], height: size[1], paper: '#e9e2cc', ink: '#2d2a26', line: 0.022, handwritten }, text);
    writing.position.z = 0.005;
    prop.mesh.add(writing);
    prop.made!.page = { text, handwritten };
    return prop;
  }

  /** Makes a loose object again that was brought along from another area. */
  remake({ look, parts, page, tip, label }: Made): Prop {
    const { name: _, ...bare } = look;
    const [width, height] = look.box ?? [0, 0];
    const prop = page ? this.page({ at: look.at, size: [width, height], handwritten: page.handwritten }, page.text) : this.prop(bare);
    prop.tag = look.tag ?? '';
    for (const part of parts) this.decor({ ...part, parent: prop.mesh });
    if (tip) prop.tip = new Vector3(...tip);
    prop.made!.label = label;
    prop.taken = true;
    return prop;
  }

  /** Puts something back where it was left. `inside` is what the place is measured from, such as the bed of the truck. */
  putBack({ item, made, at, turn, secured }: Thing, inside: Object3D | null = null) {
    const place = new Vector3(...at);
    const way = new Quaternion(...turn).normalize();
    if (inside) {
      inside.localToWorld(place);
      way.premultiply(inside.getWorldQuaternion(new Quaternion()));
    }
    const prop = item ? this.spawnItem(item, place, way) : this.remake(made!);
    if (made) {
      this.physics.moveTo(prop, place, way);
      prop.home.copy(place);
      prop.homeTurn.copy(way);
    }
    prop.taken = true;
    if (secured) this.physics.fix(prop, secured);
    return prop;
  }

  /**
   * Puts a carried item here to be found. Returns null when the player has it, or has put it down here. The area that
   * `gives` it has the only one; elsewhere it is a spare, for whoever left theirs behind.
   */
  item(id: ItemId, at: V3, turn?: V3): Prop | null {
    const only = storyArea(this.id)?.gives.includes(id);
    if (this.progress.sack.includes(id) || this.progress.isLeft(id, only ? undefined : this.id)) return null;
    return this.spawnItem(id, new Vector3(...at), turnOf(turn));
  }

  spawnItem(id: string, at: Vector3, turn = new Quaternion()): Prop {
    const prop = makeItem(this, id);
    prop.item = id;
    prop.name = id;
    this.named.set(id, prop);
    this.physics.moveTo(prop, at, turn);
    prop.home.copy(at);
    prop.homeTurn.copy(turn);
    return prop;
  }

  remove(prop: Prop) {
    if (!this.physics.props.includes(prop)) return;
    this.game.player.letGo(prop);
    this.physics.removeProp(prop);
    this.rooms.forget(prop.mesh);
    prop.mesh.removeFromParent();
    for (const forget of this.endings.get(prop) ?? []) forget();
    this.endings.delete(prop);
    this.madeOf.delete(prop.mesh);
    if (this.named.get(prop.name) === prop) this.named.delete(prop.name);
  }

  // --- Moving parts and puzzle parts --------------------------------------------------------------------------------

  /** Makes a group solid while it moves: a truck, a boat, a lift. Call this before adding solid parts to it. */
  mover(object: Object3D): Mover {
    const mover = this.physics.addMover(object);
    this.moving.set(object, mover);
    return mover;
  }

  hinge(options: HingeOptions) { return new Hinge(this, options); }
  /** The handle on the inside of a door that keeps it shut. */
  latch(options: LatchOptions) { return new Latch(this, options); }
  slider(options: SliderOptions) { return new Slider(this, options); }
  socket(options: SocketOptions) { return new Socket(this, options); }
  /** A push button for a fingertip, which stays in until it is pressed again. */
  button(options: ButtonOptions) { return new Button(this, options); }
  /** A thread to work with a tool and by hand: a spark plug, a bolt, a jar lid. */
  screw(options: ScrewOptions) { return new Screw(this, options); }
  /** Something to turn round and round: a winch, a valve, a well. */
  crank(options: CrankOptions) { return new Crank(this, options); }
  /** A place for a crowbar or a branch: fit it and push. */
  pry(options: PryOptions) { return new Pry(this, options); }
  /** Something that a blow with an axe takes apart. */
  chop(options: ChopOptions) { return new Chop(this, options); }
  /** A block of wood that an axe stays stuck in. */
  bite(options: BiteOptions) { return new Bite(this, options); }
  /** A post to wind a rope round, or to unwind it from. */
  tie(options: TieOptions) { return new Tie(this, options); }
  toolSpot(options: ToolSpotOptions) { return new ToolSpot(this, options); }
  pad(options: PadOptions) { return new Pad(this, options); }
  breakable(options: BreakableOptions) { return new Breakable(this, options); }
  zone(options: ZoneOptions) { return new Zone(this, options); }
  ladder(options: LadderOptions) { return new Ladder(this, options); }
  character(options: CharacterOptions) { return new Character(this, options); }
  /** A target that reacts to being hit, by an arrow for example. `push` is weight times speed. */
  target(object: Mesh, collider: Collider, onHit: (by: Prop, push: number) => void) {
    this.physics.onTouch(collider, ({ other, push }) => { if (other) onHit(other, push); });
    return object;
  }

  /** Something to point at and choose. */
  selectable({ enabled = () => true, range = 2.5, ...rest }: Partial<Pick<Selectable, 'enabled' | 'range'>> & Omit<Selectable, 'enabled' | 'range'>): Selectable {
    const selectable = { ...rest, enabled, range };
    this.selectables.push(selectable);
    this.register(rest.name, selectable);
    return selectable;
  }

  /**
   * Something that Wally has a comment about when the player points at it and pulls the trigger: a thing, or a box at a place.
   * Every node of script.json in `lines` is one comment; they come in turn. It never speaks by itself, and what can be taken or
   * used comes first.
   */
  examine({ name, label = `Look at the ${name.replace(/_/g, ' ')}`, object, at, box, turn, parent, lines = [`look_${name}`], range = 5, ...rest }: Examined) {
    if (!object) {
      object = new Mesh(new BoxGeometry(...box!), UNSEEN);
      object.position.set(...at!);
      object.quaternion.copy(turnOf(turn));
      (parent ?? this.scene).add(object);
    }
    let next = 0;
    // Several may have the same name, so they are not registered.
    this.selectables.push({ enabled: () => true, ...rest, name: `look.${name}`, object, label, range, look: true, action: () => {
      if (this.game.dialogue.busy) return;
      void this.say(lines[next++ % lines.length]);
    } });
  }

  /** True when the flashlight shines on this place. */
  isLit(at: Vector3): boolean {
    if (!this.beam.intensity) return false;
    const from = this.beam.getWorldPosition(new Vector3());
    const way = at.clone().sub(from);
    const ahead = this.beam.target.getWorldPosition(new Vector3()).sub(from);
    return way.length() < this.beam.distance && way.angleTo(ahead) < this.beam.angle;
  }

  // --- Story --------------------------------------------------------------------------------------------------------

  /** Shows a short message for a moment. For the prototype only; story goes through `say`. */
  toast(text: string) { this.game.toast(text); }

  /** Speaks a node of script.json. Await it to do something afterwards. */
  say(node: string): Promise<void> { return this.game.dialogue.say(this, node); }

  /** The same, but dropped when someone is already speaking. For comments that do not matter. */
  remark(node: string) { if (!this.game.dialogue.busy) void this.say(node); }

  /** Shows answers to pick from. Resolves to the number of the chosen one, starting at 0. */
  choose(answers: string[]): Promise<number> { return this.game.choose(answers); }

  /** Black bars and no walking while this runs. The player can always look around. */
  async cutscene(play: () => Promise<void>) {
    this.game.player.locked = true;
    await play();
    this.game.player.locked = false;
  }

  /** Writes a task or a question in the notepad. */
  note(id: string, text: string) { if (this.progress.note(this.noteId(id), text)) this.game.toast('Written in the notepad'); }

  /** Ticks it off. For a note from another area, give its full id, such as `roadside.pulse`. */
  check(id: string) { if (this.progress.check(this.noteId(id))) this.game.toast('Ticked off in the notepad'); }

  /** Remembers a lasting change to this place, such as a door that was broken open, until the area is started again. */
  mark(what: string) { this.progress.mark(`${this.id}.${what}`); }
  marked(what: string) { return this.progress.marked(`${this.id}.${what}`); }

  has(flag: StoryFlag) { return this.progress.has(flag); }
  set(flag: StoryFlag, on = true) { this.progress.set(flag, on); }

  /** Fades out and moves on to another area. */
  go(area: AreaId) { void this.game.go(area); }

  // --- Time ---------------------------------------------------------------------------------------------------------

  private previews: ((dt: number) => void)[] = [];

  /** The player's eyes in this area's coordinates, including while it is staged. */
  readonly worldFromArea = new Matrix4();
  readonly areaFromWorld = new Matrix4();

  setSceneTransform(transform?: Matrix4) {
    if (transform) this.worldFromArea.copy(transform);
    else this.worldFromArea.identity();
    this.areaFromWorld.copy(this.worldFromArea).invert();
    this.worldFromArea.decompose(this.scene.position, this.scene.quaternion, this.scene.scale);
  }

  eyes() { return this.game.player.head().applyMatrix4(this.areaFromWorld); }

  /** Visual updates that also run when another area owns the player and physics. */
  onPreview(update: (dt: number) => void) {
    this.previews.push(update);
    this.onUpdate(update);
  }

  preview(dt: number) { for (const update of this.previews) update(dt); }

  /** Calls back every frame. Returns what stops it. */
  onUpdate(update: (dt: number) => void): () => void {
    if (this.updaters === this.runningUpdaters) this.updaters = [...this.updaters];
    this.updaters.push(update);
    return () => { this.updaters = this.updaters.filter((u) => u !== update); };
  }

  /** Calls back when this loose object is taken out of the world for good: time to forget whatever was set up for it. */
  whenGone(prop: Prop, forget: () => void) { this.endings.set(prop, [...(this.endings.get(prop) ?? []), forget]); }

  /** Calls back when the player goes to another area: the last chance to take something out of the scene. */
  onLeave(farewell: () => void) { this.farewells.push(farewell); }

  /** Seconds of game time. Never resolves once the player has left. */
  wait(seconds: number): Promise<void> {
    const end = this.time + seconds;
    return this.until(() => this.time >= end);
  }

  until(ready: () => boolean): Promise<void> {
    return new Promise((done) => this.waiting.push({ ready, done }));
  }

  /** Calls back every frame for a while with a number that goes from 0 to 1. */
  async animate(seconds: number, frame: (part: number) => void) {
    const start = this.time;
    const step = () => { if (this.time <= start + seconds) frame((this.time - start) / seconds); };
    const stop = this.onUpdate(step);
    await this.wait(seconds);
    stop();
    frame(1);
  }

  // --- Used by the engine and the tests -----------------------------------------------------------------------------

  /** Gives something an id, so that tests can find it. */
  register(name: string, thing: unknown) {
    if (this.named.has(name)) throw new Error(`Two things in ${this.id} are called "${name}"`);
    this.named.set(name, thing);
    if (thing && typeof thing === 'object' && 'body' in thing && 'name' in thing) thing.name = name;
  }

  recordingName(thing: object) {
    for (const [name, named] of this.named) if (named === thing) return name;
  }

  unregister(name: string) { this.named.delete(name); }

  find<T>(name: string): T {
    if (!this.named.has(name)) throw new Error(`Nothing in ${this.id} is called "${name}". Known: ${[...this.named.keys()].join(', ')}`);
    return this.named.get(name) as T;
  }

  update(dt: number) {
    this.time += dt;
    const previous = this.runningUpdaters;
    this.runningUpdaters = this.updaters;
    try {
      for (const update of this.runningUpdaters) update(dt);
    } finally {
      this.runningUpdaters = previous;
    }
    this.palms.update(dt);
    this.physics.update(dt);
    const waiting = this.waiting;
    const count = waiting.length;
    let kept = 0;
    for (let i = 0; i < count; i++) {
      const wait = waiting[i];
      if (wait.ready()) wait.done();
      else waiting[kept++] = wait;
    }
    // Keep any wait added from inside a predicate for the next update.
    if (kept < count) {
      waiting.copyWithin(kept, count);
      waiting.length -= count - kept;
    }
  }

  stop() {
    for (const farewell of this.farewells.splice(0)) farewell();
    for (const loop of this.loops.splice(0)) loop.stop();
  }

  /** Capture a stretch of scenery which can be unloaded while the area is still being played. */
  scenery() {
    const roots = new Set(this.scene.children);
    const updates = new Set(this.updaters);
    const loops = new Set(this.loops);
    const names = new Set(this.named.keys());
    const handles = new Set(this.handles), selectables = new Set(this.selectables);
    const props = new Set(this.physics.props);
    const fixed = new Set<number>();
    this.physics.world.forEachCollider((collider) => fixed.add(collider.handle));
    return () => {
      const objects = this.scene.children.filter((object) => !roots.has(object));
      const callbacks = new Set(this.updaters.filter((update) => !updates.has(update)));
      const recordings = this.loops.filter((loop) => !loops.has(loop));
      const addedNames = [...this.named.keys()].filter((name) => !names.has(name));
      const grips = new Set(this.handles.filter((handle) => !handles.has(handle)));
      const choices = new Set(this.selectables.filter((spot) => !selectables.has(spot)));
      const loose = this.physics.props.filter((prop) => !props.has(prop));
      const colliders: Collider[] = [];
      this.physics.world.forEachCollider((collider) => {
        if (!fixed.has(collider.handle) && !collider.parent()) colliders.push(collider);
      });
      const shapes = new Set<BufferGeometry>();
      const materials = new Set<import('three').Material>();
      return () => {
        this.updaters = this.updaters.filter((update) => !callbacks.has(update));
        this.handles = this.handles.filter((handle) => !grips.has(handle));
        this.selectables = this.selectables.filter((spot) => !choices.has(spot));
        this.loops = this.loops.filter((loop) => !recordings.includes(loop));
        for (const name of addedNames) this.named.delete(name);
        for (const loop of recordings) loop.stop();
        // Keep any loose tool that came with the player or made it onto the truck.
        for (const prop of loose) if (prop.held || this.game.things.onTruck(prop)) {
          const i = objects.indexOf(prop.mesh);
          if (i >= 0) objects.splice(i, 1);
        }
        for (const object of objects) object.removeFromParent();
        return (function* (area: Area) {
          for (const prop of loose) {
            if (!prop.mesh.parent) area.remove(prop);
            yield;
          }
          for (let count = 0; colliders.length; count++) {
            const collider = colliders.pop()!;
            if (collider.isValid()) area.physics.removeCollider(collider);
            if (count % 12 === 11) yield;
          }
          while (objects.length) {
            const object = objects.pop()!;
            area.rooms.forget(object);
            objects.push(...object.children);
            if (object instanceof Mesh || object instanceof Line || object instanceof Sprite) {
              if (!shapes.has(object.geometry)) {
                shapes.add(object.geometry);
                object.geometry.dispose();
              }
              for (const material of [object.material].flat()) if (!materials.has(material)) {
                materials.add(material);
                material.dispose();
              }
              if (object instanceof InstancedMesh) object.dispose();
            }
            yield;
          }
        })(this);
      };
    };
  }

  dispose() { for (const _ of this.disposeSteps()) { void _; } }

  keepScenery(group: Object3D) { this.transferredScenery = group; }

  *disposeSteps() {
    this.stop();
    this.physics.dispose();
    yield;
    const pending = [...this.scene.children];
    const geometries = new Set<BufferGeometry>();
    const materials = new Set<import('three').Material>();
    this.transferredScenery?.traverse((object) => {
      if (!(object instanceof Mesh || object instanceof Line || object instanceof Sprite)) return;
      geometries.add(object.geometry);
      for (const material of [object.material].flat()) materials.add(material);
    });
    this.transferredScenery = undefined;
    let count = 0;
    for (const mesh of this.ownedLooks) if (!mesh.parent) {
      mesh.geometry.dispose();
      if (++count % 32 === 0) yield;
    }
    this.ownedLooks.clear();
    while (pending.length) {
      const object = pending.pop()!;
      for (const child of object.children) pending.push(child);
      if (object instanceof Mesh || object instanceof Line || object instanceof Sprite) {
        if (!geometries.has(object.geometry)) {
          object.geometry.dispose();
          geometries.add(object.geometry);
        }
        for (const material of [object.material].flat()) if (!materials.has(material)) {
          material.dispose();
          materials.add(material);
        }
        if (object instanceof InstancedMesh) object.dispose();
      }
      if (++count % 32 === 0) yield;
    }
    this.scene.clear();
  }

  private noteId(id: string) { return id.includes('.') ? id : `${this.id}.${id}`; }
}
