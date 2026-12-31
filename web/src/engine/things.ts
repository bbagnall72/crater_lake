import { Quaternion, Vector3, type Object3D } from 'three';
import type { Game } from './game';
import { itemName } from './items';
import type { Prop } from './physics';
import type { Made, Thing } from './progress';

/** Seconds between two looks at where everything is. */
const EVERY = 2;
/** Half the width and length of the truck bed, and how high things can be piled on it. */
const BED = new Vector3(0.82, 0.9, 1.02);

const round = (n: number) => Math.round(n * 1e4) / 1e4;

/**
 * Keeps things where the player put them: carried items anywhere, and whatever lies in the bed of the truck, which goes
 * along to wherever the truck is next.
 */
export class Things {
  private since = 0;

  constructor(private game: Game) {}

  /** Lays everything out again, once an area has been built. */
  putBack() {
    const { area, progress } = this.game;
    for (const thing of progress.leftIn(area.id)) area.putBack(thing);
    if (area.truck) for (const thing of progress.truck) area.putBack(thing, thing.cab ? area.truckCab ?? area.truck.parent : area.truck);
  }

  update(dt: number) {
    this.since += dt;
    if (this.since > EVERY) this.save();
  }

  save() {
    this.since = 0;
    const { area, progress, sack } = this.game;
    const left: Thing[] = [];
    const truck: Thing[] = [];
    const hands: string[] = [];
    for (const prop of area.physics.props) {
      if (prop.held) {
        if (prop.item) hands.push(prop.item);
      } else {
        const storage = prop.body.isEnabled() ? this.containerOf(prop) : null;
        if (storage && (prop.item || (prop.taken && prop.made))) {
          const thing = this.where(prop, storage);
          if (storage !== area.truck) {
            thing.cab = true;
            if (prop.stuck > 0 && Number.isFinite(prop.stuck)) thing.secured = prop.stuck;
          }
          truck.push(thing);
        } else if (prop.item && prop.taken) left.push(this.where(prop, null));
      }
    }
    progress.keep(area.id, { left, truck: area.truck ? truck : undefined, hands, loose: sack.loose(), stockedTruck: area.stockedTruck });
  }

  onTruck(prop: Prop) { return prop.body.isEnabled() && !!this.containerOf(prop); }

  containerOf({ mesh }: Prop) {
    const { truck, truckCab } = this.game.area;
    if (!truck) return null;
    const at = truck.worldToLocal(mesh.position.clone());
    if (Math.abs(at.x) < BED.x && Math.abs(at.z) < BED.z && at.y > -0.05 && at.y < BED.y) return truck;
    const cab = truckCab ?? truck.parent!;
    cab.worldToLocal(at.copy(mesh.position));
    return Math.abs(at.x) < 0.88 && at.y > 0.53 && at.y < 1.74 && at.z > -1.27 && at.z < 0.92 ? cab : null;
  }

  where(prop: Prop, inside: Object3D | null): Thing {
    const at = prop.mesh.position.clone();
    const turn = prop.mesh.quaternion.clone();
    if (inside) {
      inside.worldToLocal(at);
      turn.premultiply(inside.getWorldQuaternion(new Quaternion()).invert());
    }
    return {
      ...(prop.item ? { item: prop.item } : { made: remember(prop) }),
      at: [round(at.x), round(at.y), round(at.z)],
      turn: [round(turn.x), round(turn.y), round(turn.z), round(turn.w)],
    };
  }
}

/** How to make this again, as it is now. */
export function remember(prop: Prop): Made {
  const { made, tag, tip } = prop;
  return { ...made!, look: { ...made!.look, tag }, tip: tip && [tip.x, tip.y, tip.z], label: labelOf(prop) };
}

/** What to call it: "good_plug" is a good plug. */
export function labelOf({ item, made, name, tag }: Prop): string {
  if (item) return itemName(item);
  const words = (made?.label ?? (name || tag)).replace(/[_.\d]+/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : 'Something';
}
