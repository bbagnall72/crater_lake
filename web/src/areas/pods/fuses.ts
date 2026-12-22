import type { Area, V3 } from '../../engine/area';
import { TIN } from '../../engine/physics';

export interface FuseOptions {
  /** Where each fuse sits, sticking out toward +z. */
  at: V3[];
  /** Fuses that are already out: their places start empty. */
  out: number[];
  onOut(i: number): void;
  onIn(i: number): void;
}

/**
 * The fuses in the rack. Each is twisted anticlockwise by hand until it stands proud, then pulled out. Put back, it
 * is twisted home again.
 */
export function makeFuses(area: Area, { at, out, onOut, onIn }: FuseOptions) {
  at.forEach((place, i) => {
    let fuse;
    if (!out.includes(i)) {
      fuse = area.prop({ name: `fuse_${i}`, tag: 'fuse', cylinder: [0.035, 0.18], at: place, turn: [90, 0, 0], color: 0xd9b45b, material: TIN });
      // A bar across the cap, so that the eye sees it turn.
      area.decor({ parent: fuse.mesh, box: [0.085, 0.03, 0.022], at: [0, 0.1, 0], color: 0x2b2d30 });
    }
    const socket = area.socket({ name: `fuse_socket_${i}`, at: place, turn: [90, 0, 0], accepts: 'fuse', holds: fuse, onEmpty: () => onOut(i) });
    area.screw({ name: `fuse_thread_${i}`, socket, turns: 0.4, rise: 0.015, onTight: () => onIn(i) });
  });
}
