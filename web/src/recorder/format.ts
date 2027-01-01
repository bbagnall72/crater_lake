const pose = ['x', 'y', 'z', 'qx', 'qy', 'qz', 'qw'];
const movement = ['vx', 'vy', 'vz', 'spinX', 'spinY', 'spinZ'];
const under = (name: string, fields: string[]) => fields.map((field) => name + '.' + field);

export const columns = [
  'sessionSeconds', 'gameSeconds', 'frameSeconds', 'area', 'frame',
  ...under('head', pose), ...under('rig', pose),
  ...['left', 'right'].flatMap((side) => under(side, [
    ...under('controller', pose), ...under('drawn', pose),
    'grip', 'trigger', 'stickX', 'stickY', 'buttons', 'near', 'pointing',
    'held', ...under('held', [...pose, ...movement]),
    'targetGap', 'targetAngle', 'strain', 'stuck', 'fitted', 'lever',
    'part', 'partValue', 'partGap',
  ])),
];

export type Cell = number | string | boolean | null;
export type Event = { time: number; hand: string | null; event: string; data?: unknown };
export type Row = Cell[] | Event;
export type Header = {
  version: number; build: string; session: string; started: string;
  part: number; area: string; userAgent: string; frameRate: number | null; units: string; columns: string[];
};

export function recordingPath({ started, session }: Header) {
  return `${started.slice(0, 10)}/${started.slice(11, 19).replaceAll(':', '')}-${session}`;
}
export type ToWorker =
  | { kind: 'token'; token: string }
  | { kind: 'validate'; token: string }
  | { kind: 'begin' | 'finish'; session: string }
  | { kind: 'rows'; header: Header; rows: Row[]; local: boolean; close: boolean }
  | { kind: 'download' }
  | { kind: 'retry' };

export type FromWorker =
  | { kind: 'status'; waiting: number; lastSent?: number; problem?: string }
  | { kind: 'validated'; problem?: string }
  | { kind: 'download'; file?: Blob; problem?: string };
