import { Object3D, Scene, ShaderChunk } from 'three';

/** Where a thing was in the last frame. `parent` is null when it has to be worked out again whatever happens. */
interface Pose { parent: Object3D | null; at: Float64Array }
type Posed = Object3D & { lastPose?: Pose };

/**
 * three.js works out the place of every single thing in a scene again for every frame, moved or not, and that was the largest
 * part of the processor time. After this, what stands still is only looked at, and what moved is worked out as before.
 */
export function restWhatIsStill() {
  const everything = Object3D.prototype.updateMatrixWorld;
  const compose = Object3D.prototype.updateMatrix;
  let quick = false;

  const moved = (object: Posed) => {
    const { position: p, quaternion: q, scale: s, lastPose } = object;
    if (!lastPose) return true;
    const { at } = lastPose;
    return at[0] !== p.x || at[1] !== p.y || at[2] !== p.z || at[3] !== q.x || at[4] !== q.y || at[5] !== q.z || at[6] !== q.w || at[7] !== s.x || at[8] !== s.y || at[9] !== s.z;
  };
  const remember = (object: Posed) => {
    const { position: p, quaternion: q, scale: s } = object;
    const { at } = object.lastPose ??= { parent: null, at: new Float64Array(10) };
    [at[0], at[1], at[2], at[3], at[4], at[5], at[6], at[7], at[8], at[9]] = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z];
    object.lastPose.parent = object.parent;
  };

  // Something may be moved, looked at and put back between two frames. Then its matrix is not the one of its pose any more.
  Object3D.prototype.updateMatrix = function (this: Posed) {
    if (this.lastPose && moved(this)) this.lastPose.parent = null;
    compose.call(this);
  };
  Object3D.prototype.updateMatrixWorld = function (this: Posed, force?: boolean) {
    if (!quick || !this.matrixAutoUpdate || !this.matrixWorldAutoUpdate || this.pivot) return everything.call(this, force || quick);
    if (!this.parent || this.lastPose?.parent !== this.parent || moved(this)) {
      compose.call(this);
      remember(this);
    }
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      else this.matrixWorld.copy(this.matrix);
      this.matrixWorldNeedsUpdate = false;
      force = true;
    }
    const { children } = this;
    for (let i = 0; i < children.length; i++) children[i].updateMatrixWorld(force);
  };
  Scene.prototype.updateMatrixWorld = function (force?: boolean) {
    const { x, y, z } = this.position;
    if (force || quick || x || y || z || this.quaternion.w !== 1) return everything.call(this, force);
    // The scene itself never moves, so it does not pass on that it has to be done again.
    if (this.matrixWorldNeedsUpdate) this.updateMatrix();
    this.matrixWorldNeedsUpdate = false;
    quick = true;
    try { for (let i = 0; i < this.children.length; i++) this.children[i].updateMatrixWorld(false); } finally { quick = false; }
  };
}

/** Lamps that do not reach a spot, or are out, are skipped there instead of being added up as nothing. The picture is the same. */
export function skipDarkLamps() {
  const line = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replaceAll(line, `if ( directLight.visible ) { ${line} }`);
}
