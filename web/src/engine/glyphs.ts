import { CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';

/** The old beings' alphabet: each letter is a set of strokes between nine points in a square. The order is fixed for good. */
const STROKES = [
  '0-8 2-4', '0-6 6-8 2-4', '2-0 0-6 4-7', '0-2 2-6', '1-7 3-5 0-1', '0-6 0-2 4-5', '6-0 6-8 8-5', '0-6 2-8', '1-7 0-2',
  '2-8 8-6 0-1', '0-6 2-3 3-8', '0-6 6-8 4-5', '6-1 1-8', '6-0 0-8 8-2', '1-3 3-7 7-5 5-1', '6-0 0-2 2-4', '1-3 3-7 7-5 4-8',
  '6-0 0-5 3-8', '2-0 0-4 4-8', '0-2 1-4 6-8', '0-3 3-7 7-2', '0-7 7-2', '0-6 6-4 4-8 8-2', '0-8 2-6 3-5', '0-4 2-4 4-7', '0-2 2-6 6-8 3-5',
];

function drawGlyph(g: CanvasRenderingContext2D, letter: string, x: number, y: number, size: number) {
  const strokes = STROKES[letter.toUpperCase().charCodeAt(0) - 65];
  if (!strokes) return;
  g.beginPath();
  for (const stroke of strokes.split(' ')) {
    const [from, to] = stroke.split('-').map(Number);
    g.moveTo(x + (from % 3) * size * 0.35, y + Math.floor(from / 3) * size * 0.35);
    g.lineTo(x + (to % 3) * size * 0.35, y + Math.floor(to / 3) * size * 0.35);
  }
  g.stroke();
}

function board(width: number, height: number, paper: string | null, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement('canvas');
  const scale = 1024 / Math.max(width, height);
  [canvas.width, canvas.height] = [width * scale, height * scale];
  const g = canvas.getContext('2d')!;
  if (paper) {
    g.fillStyle = paper;
    g.fillRect(0, 0, canvas.width, canvas.height);
  }
  g.lineCap = 'round';
  draw(g, canvas.width, canvas.height);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map, transparent: !paper, side: DoubleSide }));
}

/** Writing on a wall in the old alphabet. A line break starts a new row. */
export function glyphWall(text: string, width: number, height: number, ink = '#7fe3d0', paper: string | null = null) {
  return board(width, height, paper, (g, w, h) => {
    const rows = text.split('\n');
    const size = Math.min(w / Math.max(...rows.map((r) => r.length)), h / rows.length);
    g.strokeStyle = ink;
    g.lineWidth = size * 0.09;
    rows.forEach((row, y) => [...row].forEach((letter, x) => {
      drawGlyph(g, letter, (w - row.length * size) / 2 + (x + 0.15) * size, (h - rows.length * size) / 2 + (y + 0.15) * size, size);
    }));
  });
}

/** The sheet that shows which glyph stands for which letter. */
export function glyphKey(width: number, height: number) {
  return board(width, height, '#e9dfc2', (g, w, h) => {
    const size = Math.min(w / 5, h / 6);
    g.strokeStyle = g.fillStyle = '#3a2f22';
    g.font = `${size * 0.34}px serif`;
    for (let i = 0; i < 26; i++) {
      const letter = String.fromCharCode(65 + i);
      const [x, y] = [(i % 5) * (w / 5), Math.floor(i / 5) * (h / 6)];
      g.lineWidth = size * 0.05;
      drawGlyph(g, letter, x + size * 0.12, y + size * 0.15, size * 0.75);
      g.fillText(letter, x + size * 0.72, y + size * 0.55);
    }
  });
}
