import { Group, InstancedMesh, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { MeshBasicMaterial } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';

type FeatherUV = (x: number, y: number) => [number, number];

/** A wing section with a rounded leading edge and a thin trailing edge, drawn on both sides. */
function section(builder: Builder, side: number, rows: V3[], look: FeatherUV, height = 0) {
  builder.surface(rows.length - 1, 6, (u, v) => {
    const row = u * (rows.length - 1);
    const i = Math.min(rows.length - 2, Math.floor(row));
    const t = row - i;
    const [span, front, back] = rows[i].map((n, k) => n + (rows[i + 1][k] - n) * t);
    const a = -v * Math.PI * 2;
    const chord = (1 - Math.cos(a)) / 2;
    return [front + (back - front) * chord, height + side * Math.sin(a) * (front - back) * 0.13 - span * span * 0.3, side * span];
  }, { uvAt: (u, v) => look(442 + u * 75, 454 + (1 - Math.cos(v * Math.PI * 2)) * 24) });
}

export function dressFlight(body: Builder, look: FeatherUV) {
  // The spread tail overlaps the folded tail, and the toes lie along the belly.
  section(body, 1, [[-0.056, -0.105, -0.202], [0, -0.104, -0.242], [0.056, -0.105, -0.202]], look, 0.056);
  for (const side of [-1, 1]) {
    body.pipe([[0, 0.081, side * 0.03], [-0.026, 0.064, side * 0.028], [-0.067, 0.067, side * 0.026]], 0.005, { sides: 4, uv: () => look(470, 500) });
  }
  return body.build();
}

export function flightBird(at: Vector3, size: number, i: number, roll: () => number) {
  const high = i % 2 === 0;
  const side = high || i % 4 === 3 ? 1 : -1;
  const source = new Object3D();
  const direction = side * (high ? 0.6 + roll() * 0.25 : 0.76 + roll() * 0.34);
  return {
    at, size, source, high, direction, bend: side * (high ? -0.43 : 0.64) * (0.7 + roll() * 0.6),
    delay: 0.10 + roll() * 0.15, // Those that cross the road keep ahead of the truck, or its driver would not see them.
    speed: high ? 11 + roll() * 3 : 6.4 + roll() * 1.9, life: 6 + roll() * 2,
    leaves: Infinity, airborne: false, gone: false, x: at.x, y: at.y, z: at.z, turn: 0,
  };
}

export function crowWings(look: FeatherUV) {
  const arm = new Builder();
  const hand = new Builder();
  section(arm, 1, [[0, 0.062, -0.096], [0.083, 0.059, -0.109], [0.175, 0.027, -0.079]], look);
  section(hand, 1, [[-0.022, 0.040, -0.075], [0.054, 0.022, -0.094], [0.134, -0.032, -0.093]], look);
  // The primaries overlap at the wrist and separate only at their curved ends.
  for (const [i, span] of [0.218, 0.231, 0.226, 0.209, 0.181].entries()) {
    hand.surface(2, 4, (u, v) => {
      const a = -v * Math.PI * 2;
      const width = Math.sin(Math.PI * (0.2 + 0.8 * u));
      return [
        -0.012 - i * 0.015 - u * (0.051 + i * 0.012) + Math.cos(a) * width * 0.016,
        -0.002 - 0.016 * u * u + Math.sin(a) * width * 0.003,
        0.084 - i * 0.004 + u * (span - 0.084 + i * 0.004),
      ];
    }, { uvAt: (u, v) => look(505 + 59 * u + i * 3, 512 + 45 * u + 5 * Math.cos(v * Math.PI * 2)) });
  }
  return [arm.build(),hand.build()] as const;
}

export function crowFlight(area: Area, count: number, body: ReturnType<typeof dressFlight>, paint: MeshBasicMaterial, look: FeatherUV) {
  const [arm,hand] = crowWings(look);
  // One geometry per joint, mirrored by a half turn about the bird's forward axis.
  const group = new Group();
  const bodies = new InstancedMesh(body, paint, count);
  const uppers = new InstancedMesh(arm, paint, count * 2);
  const tips = new InstancedMesh(hand, paint, count * 2);
  group.add(bodies, uppers, tips);
  for (const mesh of [bodies, uppers, tips]) { mesh.count = 0; mesh.frustumCulled = false; }
  area.scene.add(group);

  const hidden = new Matrix4().makeScale(0, 0, 0);
  const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), p = new Vector3();
  const hinge = new Vector3(), wrist = new Vector3(), wingTurn = new Quaternion();
  const xAxis = new Vector3(1, 0, 0), up = new Vector3(0, 1, 0), across = new Vector3(0, 0, 1);
  let flying = 0;
  return {
    begin() { flying = 0; },
    draw(bird: ReturnType<typeof flightBird>, i: number, t: number, dt: number, at: Vector3, facing: Quaternion) {
      const launch = Math.min(1, t / 0.2);
      const speed = 2.5 + (bird.speed - 2.5) * (1 - (1 - Math.min(1, t / 0.7)) ** 3);
      const curve = Math.max(0, t - (bird.high ? 0.45 : 0.15));
      const bend = bird.bend * (1 - Math.exp(-curve * 1.2));
      const heading = bird.direction + bend;
      const climb = bird.high ? 5.3 * Math.exp(-t * 0.56) + 0.6 : 0.65 + 2.8 * Math.min(1, t / 2.8) * Math.exp(-t * 0.23);
      const forward = Math.sqrt(Math.max(0.25, speed * speed - (climb * launch) ** 2));
      bird.x += Math.sin(heading) * forward * dt;
      bird.z -= Math.cos(heading) * forward * dt;
      bird.y += (climb * launch + 2.5 * (1 - launch)) * dt;
      const phase = Math.PI * 2 * (4 * t + 3 * Math.min(t, bird.high ? 1.6 : 1.1));
      const yaw = Math.atan2(Math.cos(heading), Math.sin(heading));
      const turn = bird.turn + Math.atan2(Math.sin(yaw - bird.turn), Math.cos(yaw - bird.turn)) * launch;
      const pitch = (Math.atan2(climb * launch, forward) - 0.29) * launch;
      facing.setFromAxisAngle(up, turn)
        .multiply(q.setFromAxisAngle(across, pitch))
        .multiply(q.setFromAxisAngle(xAxis, bend * Math.exp(-t * 0.62) * 1.1));
      at.set(bird.x, bird.y + 0.025 * Math.sin(phase) * launch, bird.z);
      // Tilt about the breast once the feet have left the rail.
      p.set(0, 0.14 * bird.size, 0).applyQuaternion(facing);
      at.sub(p);
      at.y += 0.14 * bird.size;
      bird.source.position.set(bird.x, bird.y + 0.15, bird.z);
      if (!bird.airborne) {
        bird.airborne = true;
        area.sound.play('wings', bird.source, 0.91 + i * 0.015, 0.42, 8);
        if (i % 3 === 0) area.sound.play(i % 2 ? 'crows' : 'crow_3', bird.source, 0.84 + i * 0.031, 0.65, 12);
      }
      s.setScalar(bird.size);
      bodies.setMatrixAt(flying, t < 0.10 ? hidden : m.compose(at, facing, s));
      const stroke = (0.85 - 0.34 * Math.min(1, t / 2)) * Math.cos(phase);
      for (let k = 0; k < 2; k++) {
        const side = k === 0 ? 1 : -1;
        hinge.set(0.022, 0.192, side * 0.044).multiplyScalar(bird.size).applyQuaternion(facing).add(at);
        wingTurn.copy(facing).multiply(q.setFromAxisAngle(xAxis, -side * stroke + k * Math.PI));
        uppers.setMatrixAt(flying * 2 + k, m.compose(hinge, wingTurn, s));
        wrist.set(0, 0, 0.175 * bird.size).applyQuaternion(wingTurn).add(hinge);
        wingTurn.multiply(q.setFromAxisAngle(xAxis, -side * (0.33 * Math.cos(phase - 1.1) - 0.08)));
        tips.setMatrixAt(flying * 2 + k, m.compose(wrist, wingTurn, s));
      }
      flying++;
    },
    end() {
      bodies.count = flying;
      uppers.count = tips.count = flying * 2;
      group.visible = flying > 0;
      if (flying) bodies.instanceMatrix.needsUpdate = uppers.instanceMatrix.needsUpdate = tips.instanceMatrix.needsUpdate = true;
    },
  };
}
