import { CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';

export interface PanelLook {
  /** Metres. */
  width: number;
  height: number;
  ink?: string;
  /** Leave out for a see-through background. */
  paper?: string;
  /** Height of a line of text in metres. */
  line?: number;
  /** Scribbly handwriting instead of plain letters. */
  handwritten?: boolean;
  centred?: boolean;
  /** Drawn last and without fog, for words that belong to the game and not to the world. Things in front still cover it. */
  onTop?: boolean;
}

const PIXELS_PER_METRE = 900;
const MOST_PIXELS = 1024;

function wrap(g: CanvasRenderingContext2D, text: string, width: number): string[] {
  const rows: string[] = [];
  for (const paragraph of text.split('\n')) {
    let row = '';
    for (const word of paragraph.split(' ')) {
      if (row && g.measureText(`${row} ${word}`).width > width) {
        rows.push(row);
        row = word;
      } else row = row ? `${row} ${word}` : word;
    }
    rows.push(row);
  }
  return rows;
}

/** A flat piece of text in the world. Line breaks in the text are kept, long lines are wrapped, and long texts shrink to fit. */
export class Panel extends Mesh<PlaneGeometry, MeshBasicMaterial> {
  private canvas = document.createElement('canvas');
  private texture = new CanvasTexture(this.canvas);
  private shown: string | null = null;

  constructor(private look: PanelLook, text = '') {
    super(new PlaneGeometry(look.width, look.height));
    const scale = Math.min(PIXELS_PER_METRE, MOST_PIXELS / Math.max(look.width, look.height));
    this.canvas.width = Math.round(look.width * scale);
    this.canvas.height = Math.round(look.height * scale);
    this.texture.colorSpace = SRGBColorSpace;
    this.material = new MeshBasicMaterial({
      map: this.texture, transparent: !look.paper || !!look.onTop, side: DoubleSide, fog: !look.onTop, depthWrite: !look.onTop,
    });
    if (look.onTop) this.renderOrder = 1000;
    this.write(text);
  }

  write(text: string) {
    if (text === this.shown) return;
    this.shown = text;
    const { width, height } = this.canvas;
    const g = this.canvas.getContext('2d')!;
    const { ink = '#f3f1e4', paper, line = 0.05, handwritten, centred } = this.look;
    g.clearRect(0, 0, width, height);
    if (paper) {
      g.fillStyle = paper;
      g.fillRect(0, 0, width, height);
    }
    let size = (line / this.look.height) * height;
    const margin = Math.min(size * 0.6, width * 0.08);
    let rows: string[] = [];
    for (; size > 8; size *= 0.92) {
      g.font = `${size * 0.78}px ${handwritten ? '"Comic Sans MS", "Segoe Print", cursive' : 'system-ui, sans-serif'}`;
      rows = wrap(g, text, width - margin * 2);
      if (rows.length * size + size * 0.4 <= height) break;
    }
    g.fillStyle = ink;
    g.textBaseline = 'middle';
    g.textAlign = centred ? 'center' : 'left';
    const top = centred || rows.length === 1 ? (height - rows.length * size) / 2 : Math.min(margin, (height - rows.length * size) / 2);
    rows.forEach((row, i) => g.fillText(row, centred ? width / 2 : margin, top + (i + 0.5) * size, width - margin));
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
