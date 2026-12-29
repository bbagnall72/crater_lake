import { InstancedMesh, Matrix4, Quaternion, Vector3, type Material } from 'three';
import { drawWheel } from './sides';
import { FRONT_WHEEL, REAR_WHEEL, WHEEL } from './shape';

export class RoadWheels extends InstancedMesh {
  private at = new Vector3();
  private turn = new Quaternion();
  private axle = new Quaternion();
  private spin = new Quaternion();
  private scaleOne = new Vector3(1, 1, 1);
  private wheelMatrix = new Matrix4();
  private radius = 0.385;
  private phase = 0;
  private lastSteer = NaN;
  private yAxis = new Vector3(0, 1, 0);
  private zAxis = new Vector3(0, 0, 1);

  constructor(material: Material) {
    super(drawWheel().shade((_, normal) => 0.62 + 0.22 * Math.abs(normal.y)).build(), material, 4);
    this.name = 'road_wheels';
    this.update(0, 0);
    this.computeBoundingSphere();
  }

  update(metres: number, steer: number) {
    if (metres === 0 && steer === this.lastSteer) return;
    this.lastSteer = steer;
    this.phase = (this.phase - metres / this.radius) % (2 * Math.PI);
    let i = 0;
    for (const z of [FRONT_WHEEL, REAR_WHEEL]) for (const side of [-1, 1]) {
      this.at.set(side * 0.79, WHEEL, z);
      this.turn.setFromAxisAngle(this.yAxis, z === FRONT_WHEEL ? steer : 0);
      this.turn.multiply(this.axle.setFromAxisAngle(this.zAxis, -side * Math.PI / 2));
      this.turn.multiply(this.spin.setFromAxisAngle(this.yAxis, side * this.phase));
      this.setMatrixAt(i++, this.wheelMatrix.compose(this.at, this.turn, this.scaleOne));
    }
    this.instanceMatrix.needsUpdate = true;
  }
}
