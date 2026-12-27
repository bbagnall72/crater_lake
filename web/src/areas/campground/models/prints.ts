/** Where each picture is on art/prints.webp (tools/art/campground_prints.py): left, top, width and height of its 2048 dots. */
const PARTS = { map: [0, 0, 2048, 1184], poster: [0, 1190, 640, 853], rug: [650, 1190, 1390, 853] };
/** How wide each is for its height. */
export const SHAPE = { map: 848 / 639, poster: 864 / 1152, rug: 1064 / 672 };

/** A place on one of the pictures: u goes right and v goes up. */
export const onPrint = (name: keyof typeof PARTS) => (u: number, v: number): [number, number] => {
  const [x, y, w, h] = PARTS[name];
  return [(x + 1 + u * (w - 2)) / 2048, (y + 1 + (1 - v) * (h - 2)) / 2048];
};
