import type { PanelLook } from '../engine/text';
import type { AreaId } from '../story';

/** The public API installed as globalThis.CraterLake by the classic script. */
export interface CraterLake {
  start(host: UnityHost, area?: AreaId): Promise<void>;
  frame(dt: number, input: FrameInput): void;
  stop(): Promise<void>;
}

export type Asset = string | { bytes: ArrayBuffer; mime: string };
export type Pose = { position: readonly [number, number, number]; orientation: readonly [number, number, number, number] };
export interface ControllerInput {
  grip: Pose | null;
  aim: Pose | null;
  /** WebXR standard order: trigger, squeeze, touchpad, stick, first button, second button. */
  buttons: readonly { pressed: boolean; touched?: boolean; value: number }[];
  /** Thumbstick X and Y, with negative Y forward. */
  axes: readonly [number, number];
}
export interface FrameInput {
  /** Poses are in local-floor tracking space, in metres. */
  head: Pose | null;
  left: ControllerInput | null;
  right: ControllerInput | null;
}
export type Attribute = { array: ArrayBufferView; size: number; normalized: boolean; stride?: number; offset?: number };
export interface Shape {
  treeCard?: boolean;
  topology?: 'Line' | 'LineSegments' | 'LineLoop' | 'Points';
  attributes: Record<string, Attribute>;
  index: Attribute | null;
  groups: readonly { start: number; count: number; materialIndex?: number }[];
  range: { start: number; count: number };
  morph: Record<string, Attribute[]>;
  relativeMorphs: boolean;
}
export type Drawing = readonly (readonly unknown[])[];
export interface Picture {
  file?: Asset;
  width: number;
  height: number;
  target?: boolean;
  drawing?: Drawing;
  pixels?: ArrayBufferView;
  text?: { text: string; look: PanelLook };
  wrap: number[];
  offset: number[];
  repeat: number[];
  center: number[];
  rotation: number;
  flipY: boolean;
  colorSpace: string;
  channel: number;
}
export interface Surface {
  kind: string;
  name: string;
  color?: number[];
  maps: Record<string, number>;
  opacity: number;
  transparent: boolean;
  side: number;
  blending: number;
  visible: boolean;
  vertexColors: boolean;
  depthWrite: boolean;
  depthTest: boolean;
  alphaTest: number;
  roughness?: number;
  metalness?: number;
  emissive?: number[];
  fog?: boolean;
  effect?: 'moon' | 'dome' | 'veil' | 'flame' | 'smoke' | 'mirror' | 'eyelids' | 'treeNear' | 'treeMiddle' | 'treeFar' | 'windows' | 'windowSpill' | 'halo';
  effectValues?: number[];
  /** Light of the night that is never missing plus 1. Below 0 when it is to be worked out at the corners. 0 or nothing: no night. */
  night?: number;
}
export interface SceneObject {
  id: number;
  parent: number;
  name: string;
  kind: string;
  shape?: number;
  materials?: number[];
  order: number;
  held?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  viewRange?: number[];
  light?: { color: number[]; intensity: number; distance?: number; decay?: number; angle?: number; penumbra?: number;
    target?: number; targetPosition?: number[]; ground?: number[] };
  instances?: { count: number; matrices: ArrayBufferView; colors?: ArrayBufferView; cells?: Uint8Array };
  emitters?: { count: number; feet: ArrayBufferView; looks: ArrayBufferView };
  skin?: { bones: Uint32Array; inverses: Float32Array; bind: Float32Array };
  morph?: number[];
}
export interface SceneFrame {
  added: readonly SceneObject[];
  updated: readonly SceneObject[];
  removed: Uint32Array;
  ids: Uint32Array;
  /** Column-major world matrices, one 16-value matrix for each id. */
  matrices: Float64Array;
  /** Effective visibility including ancestors, 0 or 1 for each id. */
  visible: Uint8Array;
}
export interface AudioStart {
  kind: 'effect' | 'speech' | 'music' | 'ambience' | 'loop';
  file?: string;
  effect?: string;
  duration?: number;
  /** Start time in the clip, in seconds. */
  offset?: number;
  loop?: boolean;
  object?: number;
  position?: number[];
  loud: number;
  pitch: number;
  reach?: number;
  wall?: number;
  rolloff?: number;
  outdoors?: boolean;
  ambience?: { filter: number; wobble: number; tone?: number };
  synth?: { noise: number; tone: number; end: number; seconds: number };
  region?: [number, number];
}
export interface HostOption { id: string; title: string; choices: string[]; value: number; }

export interface SceneEnvironment {
  area: string;
  background?: number[];
  fog?: { color: number[]; near?: number; far?: number; density?: number };
}
export interface PictureView {
  matrix: number[];
  fov: number;
  aspect: number;
  near: number;
  far: number;
}
export interface UnityHost {
  options?(): HostOption[];
  setOption?(id: string, value: number): void;
  stats?(): string;
  quit?(): void;
  nextTask?(callback: () => void): void;
  now(): number; // monotonic milliseconds, for measuring work
  fetch(file: string): ArrayBuffer | Promise<ArrayBuffer>;
  image?(file: Asset): { width: number; height: number } | Promise<{ width: number; height: number }>;
  measureText?(font: string, text: string): number;
  worker?(file: string, input: unknown): unknown | Promise<unknown>;
  read(key: string): string | null;
  save(key: string, value: string | null): void;
  audioClip(file: string): { duration: number; sampleRate?: number; samples?: Float32Array } | null |
    Promise<{ duration: number; sampleRate?: number; samples?: Float32Array } | null>;
  audioStart(id: number, sound: AudioStart): void;
  audioSet(id: number, loud: number, pitch: number, wall: number): void;
  audioStop(id: number, fade: number): void;
  audioRelease(id: number): void;
  audioForget?(file: string): void;
  audioShelter(part: number, quiet: number): void;
  buzz(hand: 'left' | 'right', strength: number, ms: number): void;
  fade(opacity: number): void;
  /** The host consumes or copies buffers during each callback. Resource numbers last until released. */
  shape(id: number, shape: Shape): void;
  material(id: number, material: Surface): void;
  picture(id: number, picture: Picture): void;
  renderPicture?(id: number, view: PictureView): void;
  scene(frame: SceneFrame): void;
  environment?(data: SceneEnvironment): void;
  /** The lights of the night, see `Night.writeTo`, and the two pictures of the lamps that never change. */
  night?(values: number[], light: number, side: number): void;
  release?(shapes: number[], materials: number[], pictures: number[]): void;
}
