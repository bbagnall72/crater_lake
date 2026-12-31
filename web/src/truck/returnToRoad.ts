import { angle, roll, TURN_RADIUS, type FitsRoad, type Manoeuvre, type Pose } from './driving';

const STEP = 0.9;
const PROBE = 0.15;
const SEARCH_MS = 2;
const ready = (pose: Pose) => Math.abs(pose.x) < 0.55 && Math.abs(pose.heading) < 0.16;

interface Turn { pose: Pose; steer: number; direction: number; cost: number; score: number; from?: Turn }
const estimate = (pose: Pose) => 1.6 * Math.abs(pose.x) + TURN_RADIUS * Math.abs(pose.heading);
const keyOf = ({ x, z, heading }: Pose, direction: number) =>
  ((Math.round(x * 2.5) + 80) * 192 + Math.round(z * 2.5) + 96) * 88 + (Math.round(angle(heading) * 6.5) + 21) * 2 + (direction < 0 ? 1 : 0);

/** Find a low-speed route back into the ruts, sharing the search across frames. */
export function* returnToRoad(
  start: Pose, fits: FitsRoad, reference: Pose = { x: 0, z: start.z, heading: 0 }, inLane?: (pose: Pose) => boolean,
): Generator<void, Manoeuvre[] | null, void> {
  const c = Math.cos(reference.heading), s = Math.sin(reference.heading);
  const x = start.x - reference.x, z = start.z - reference.z;
  const local = { x: x * c - z * s, z: x * s + z * c, heading: angle(start.heading - reference.heading) };
  const world = (pose: Pose): Pose => ({
    x: reference.x + pose.x * c + pose.z * s,
    z: reference.z - pose.x * s + pose.z * c,
    heading: angle(pose.heading + reference.heading),
  });
  const first = { pose: local, steer: 0, direction: 1, cost: 0, score: estimate(local) };
  const heap: Turn[] = [first];
  const visited = new Map<number, number>([[keyOf(first.pose, 1), 0]]);
  const push = (turn: Turn) => {
    let at = heap.length;
    heap.push(turn);
    while (at > 0) {
      const parent = (at - 1) >> 1;
      if (heap[parent].score <= turn.score) break;
      heap[at] = heap[parent];
      at = parent;
    }
    heap[at] = turn;
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (!heap.length) return top;
    let at = 0;
    for (let child = 1; child < heap.length; child = at * 2 + 1) {
      if (child + 1 < heap.length && heap[child + 1].score < heap[child].score) child++;
      if (heap[child].score >= last.score) break;
      heap[at] = heap[child];
      at = child;
    }
    heap[at] = last;
    return top;
  };
  let deadline = performance.now() + SEARCH_MS;
  for (let tried = 0; heap.length && tried < 18000; tried++) {
    if (tried % 4 === 0 && performance.now() >= deadline) {
      yield;
      deadline = performance.now() + SEARCH_MS;
    }
    const node = pop();
    if (inLane ? inLane(world(node.pose)) : ready(node.pose)) {
      const route: Manoeuvre[] = [];
      for (let step = node; step.from; step = step.from) {
        const previous = route[route.length - 1];
        if (previous?.steer === step.steer && Math.sign(previous.metres) === step.direction) previous.metres += STEP * step.direction;
        else route.push({ metres: STEP * step.direction, steer: step.steer });
      }
      return route.reverse();
    }
    for (const direction of [node.direction, -node.direction]) for (const steer of [0, -1, 1]) {
      const pose = roll(node.pose, STEP * direction, steer);
      if (Math.abs(pose.z) > 22) continue;
      const key = keyOf(pose, direction);
      const cost = node.cost + STEP * (direction > 0 ? 1 : 1.16) + (direction === node.direction ? 0 : 1.1);
      if (cost >= (visited.get(key) ?? Infinity)) continue;
      let open = true;
      for (let d = PROBE; d <= STEP + 1e-5; d += PROBE) {
        const probe = roll(node.pose, d * direction, steer);
        if (!fits(world(probe))) { open = false; break; }
      }
      if (!open) continue;
      visited.set(key, cost);
      push({ pose, steer, direction, cost, score: cost + 2.3 * estimate(pose), from: node });
    }
  }
  return null;
}
