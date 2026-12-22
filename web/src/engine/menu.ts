import { Group, MathUtils, Vector3 } from 'three';
import { Panel } from './text';
import type { Selectable } from './hands';
import type { Player } from './player';

const ROW = 0.1;
const COLUMN = 0.78;

export interface MenuRow { name: string; text: string; faded?: boolean; paper?: string; action(): void; }

/** Buttons that hang in the air in front of the player. Point at one and press the trigger, or click it. */
export class Menu extends Group {
  selectables: Selectable[] = [];
  private panels: Panel[] = [];

  constructor(rows: MenuRow[], player: Player, title = '', mostRows = 9) {
    super();
    const columns = Math.ceil(rows.length / mostRows);
    const tall = Math.min(rows.length, mostRows);
    const add = (panel: Panel, x: number, y: number) => {
      panel.position.set(x, y, 0);
      this.add(panel);
      this.panels.push(panel);
    };
    if (title) add(new Panel({ width: COLUMN * columns, height: ROW, paper: '#16242b', centred: true, onTop: true, line: 0.055 }, title), 0, (tall / 2 + 0.6) * ROW);
    rows.forEach((row, i) => {
      const panel = new Panel({ width: COLUMN - 0.03, height: ROW - 0.015, paper: row.faded ? '#3a4448' : row.paper ?? '#26505e', ink: row.faded ? '#9aa5a8' : '#fff', line: 0.048, onTop: true }, row.text);
      add(panel, (Math.floor(i / mostRows) - (columns - 1) / 2) * COLUMN, ((tall - 1) / 2 - (i % mostRows)) * ROW);
      this.selectables.push({ name: row.name, object: panel, label: '', range: 10, enabled: () => true, action: row.action });
    });
    const head = player.head();
    const ahead = player.camera.getWorldDirection(new Vector3()).setY(0).normalize();
    this.position.copy(head).addScaledVector(ahead, columns > 1 ? 1.3 : 1.05).add(new Vector3(0, -0.12, 0));
    this.rotation.y = Math.atan2(-ahead.x, -ahead.z);
  }

  /** Lights up the row that is pointed at. */
  highlight(target: Selectable | null) {
    for (const { object } of this.selectables) object.scale.setScalar(MathUtils.lerp(object.scale.x, object === target?.object ? 1.05 : 1, 0.4));
  }

  dispose() {
    this.removeFromParent();
    this.panels.forEach((p) => p.dispose());
  }
}
