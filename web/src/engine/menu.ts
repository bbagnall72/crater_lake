import { Group, MathUtils, Vector3 } from 'three';
import { Panel } from './text';
import type { Selectable } from './hands';
import type { Clearance } from './clearance';
import type { Player } from './player';

const ROW = 0.1;
const COLUMN = 0.78;
const DOWN = -0.12;
const IN_FRONT = 0.88;
const NEAREST = 0.42;
/** Degrees to the side that a menu may hang when there is no room straight ahead. */
const WAYS = [0, 18, -18, 36, -36];

export interface MenuRow { name: string; text: string; faded?: boolean; paper?: string; action(): void; }

/** Buttons that hang in the air in front of the player. Point at one and press the trigger, or click it. */
export class Menu extends Group {
  selectables: Selectable[] = [];
  private panels: Panel[] = [];
  private heading?: Panel;
  private faded: boolean[] = [];

  constructor(rows: MenuRow[], player: Player, clearance: Clearance, title = '', mostRows = 9, down = DOWN, banner = '') {
    super();
    const columns = Math.ceil(rows.length / mostRows);
    const tall = Math.min(rows.length, mostRows);
    const add = (panel: Panel, x: number, y: number) => {
      panel.position.set(x, y, 0);
      this.add(panel);
      this.panels.push(panel);
    };
    if (title) {
      this.heading = new Panel({ width: COLUMN * columns, height: ROW, paper: '#16242b', centred: true, onTop: true, line: 0.055 }, title);
      add(this.heading, 0, (tall / 2 + 0.6) * ROW);
    }
    if (banner) add(new Panel({ width: 1.5, height: 0.2, paper: '#16242b', ink: '#f6d9a0', centred: true, onTop: true, line: 0.115 }, banner), 0, (tall / 2 + (title ? 2.3 : 1.3)) * ROW);
    rows.forEach((row, i) => {
      const panel = new Panel({ width: COLUMN - 0.03, height: ROW - 0.015, paper: row.faded ? '#3a4448' : row.paper ?? '#26505e', ink: row.faded ? '#9aa5a8' : '#fff', line: 0.048, onTop: true }, row.text);
      panel.name = row.name;
      this.faded.push(!!row.faded);
      add(panel, (Math.floor(i / mostRows) - (columns - 1) / 2) * COLUMN, ((tall - 1) / 2 - (i % mostRows)) * ROW);
      this.selectables.push({ name: row.name, object: panel, label: '', range: 10, enabled: () => true, action: row.action });
    });
    const head = player.head();
    const ahead = player.camera.getWorldDirection(new Vector3()).setY(0).normalize();
    // It hangs in front of whatever is there: a menu behind the wall it is drawn on cannot be looked at. Nearer is smaller.
    const best = columns > 1 ? 1.3 : 1.05;
    const [wide, high] = [banner ? 0.75 : (columns * COLUMN) / 2, ((tall + (title ? 2 : 0) + (banner ? 4 : 0)) * ROW) / 2];
    const up = new Vector3(0, 1, 0);
    let room = 0;
    let turn = 0;
    for (const way of WAYS) {
      const angle = MathUtils.degToRad(way);
      const corners = [[0, 0], [-wide, -high], [wide, -high], [-wide, high], [wide, high], [-wide, 0], [wide, 0]];
      const free = Math.min(...corners.map(([x, y]) => {
        const to = new Vector3(x, y + down, -best);
        const far = to.length();
        return (clearance.ahead(head, to.normalize().applyAxisAngle(up, Math.atan2(-ahead.x, -ahead.z) + angle), far / IN_FRONT) * IN_FRONT) / far;
      }));
      if (free > room + 0.08) [room, turn] = [free, angle];
      if (room > 0.98) break;
    }
    ahead.applyAxisAngle(up, turn);
    this.scale.setScalar(Math.max(NEAREST / best, Math.min(1, room)));
    this.position.copy(head).addScaledVector(ahead, best * this.scale.x).add(new Vector3(0, down * this.scale.x, 0));
    this.rotation.y = Math.atan2(-ahead.x, -ahead.z);
  }

  updateRows(rows: MenuRow[]) {
    if (rows.length !== this.selectables.length || rows.some((row, i) =>
      row.name !== this.selectables[i].name || !!row.faded !== this.faded[i])) return false;
    rows.forEach((row, i) => {
      const target = this.selectables[i];
      (target.object as Panel).write(row.text);
      target.action = row.action;
    });
    return true;
  }

  setTitle(title: string) { this.heading?.write(title); }

  /** Lights up the row that is pointed at. */
  highlight(target: Selectable | null) {
    for (const { object } of this.selectables) object.scale.setScalar(MathUtils.lerp(object.scale.x, object === target?.object ? 1.05 : 1, 0.4));
  }

  dispose() {
    this.removeFromParent();
    this.panels.forEach((p) => p.dispose());
  }
}
