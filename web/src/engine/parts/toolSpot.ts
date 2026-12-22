import { Group, Mesh, MeshBasicMaterial, TorusGeometry, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../area';

export interface ToolSpotOptions {
  name: string;
  at: V3;
  parent?: Object3D;
  /** Tag of the tool: `wrench`, `fire`, ... */
  tool: string;
  /** Metres between the tool and the spot. */
  reach?: number;
  /** How long the tool has to stay there. */
  seconds?: number;
  onDone(): void;
}

/** A place where a held tool does something: a bolt for a wrench, a rag for a torch. Works once, until `again()`. */
export class ToolSpot {
  done = false;
  place = new Group();
  private worked = 0;
  private marker = new Mesh(new TorusGeometry(0.05, 0.006, 8, 24), new MeshBasicMaterial({ color: 0xffd27a }));

  constructor(private area: Area, readonly options: ToolSpotOptions) {
    this.place.position.set(...options.at);
    (options.parent ?? area.scene).add(this.place);
    this.place.add(this.marker);
    area.toolSpots.push(this);
    area.register(options.name, this);
    area.onUpdate((dt) => this.update(dt));
  }

  position() { return this.place.getWorldPosition(new Vector3()); }
  again() { this.done = false; this.worked = 0; }

  finish() {
    if (this.done) return;
    this.done = true;
    this.marker.visible = false;
    this.area.sound.play('click', this.place);
    this.options.onDone();
  }

  private update(dt: number) {
    if (this.done) return;
    const tools = this.area.physics.props.filter((p) => p.held && p.tag === this.options.tool);
    this.marker.visible = tools.length > 0;
    const at = this.position();
    const near = tools.some((p) => at.distanceTo(p.collider.projectPoint(at, true)!.point as Vector3) < (this.options.reach ?? 0.1));
    this.worked = near ? this.worked + dt : 0;
    this.marker.rotation.z = this.worked * 6;
    if (this.worked >= (this.options.seconds ?? 0.8)) this.finish();
  }
}
