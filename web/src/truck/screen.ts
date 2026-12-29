import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';

export const AUTO_CONTROL = { at: [0.004, 0.080, 0.002], size: [0.062, 0.016] } as const;

const ink = '#122944', blue = '#126bc3', white = '#f9fcff';

const stops = {
  fields: { label: 'Crater Lake 9 mi', x: 164, y: 262 },
  forest: { label: 'Crater Lake 3 mi', x: 166, y: 151 },
  shore: { label: 'Arrived', x: 166, y: 116 },
};

/** One backlit panel. A negative volume selects navigation. */
export class TruckScreen extends Mesh<PlaneGeometry, MeshBasicMaterial> {
  private ctx: CanvasRenderingContext2D;
  volume = -1;
  station = '';
  title = '';
  needle = 20;
  private auto: boolean | null = null;

  constructor(private stop: keyof typeof stops) {
    const canvas = document.createElement('canvas');
    canvas.width = 496;
    canvas.height = 384;
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    super(new PlaneGeometry(0.242, 0.178), new MeshBasicMaterial({ map, fog: false }));
    this.ctx = canvas.getContext('2d')!;
    this.position.set(0.024, 0.081, 0.0125);
    this.show();
  }

  get destination() { return stops[this.stop].label; }

  moveTo(stop: keyof typeof stops) {
    if (stop === this.stop) return;
    this.stop = stop;
    this.show(this.volume, this.station, this.title, this.needle);
  }

  setAuto(on: boolean) {
    if (this.auto === on) return;
    this.auto = on;
    this.show(this.volume, this.station, this.title, this.needle);
  }

  private autopilot() {
    const c = this.ctx;
    c.beginPath();
    c.roundRect(193, 3, 126, 31, 6);
    c.fillStyle = this.auto ? '#185a9a' : '#e3e6ed';
    c.fill();
    const mark = this.auto ? white : ink;
    c.beginPath();
    c.arc(213, 18.5, 10, 0, 2 * Math.PI);
    c.moveTo(203, 17);
    c.lineTo(223, 17);
    c.moveTo(213, 17);
    c.lineTo(213, 28);
    c.strokeStyle = mark;
    c.lineWidth = 2;
    c.stroke();
    this.label('AUTO', 267, 25.5, 22, mark);
  }

  private label(text: string, x: number, y: number, size: number, color = ink) {
    const c = this.ctx;
    c.fillStyle = color;
    c.font = '600 ' + size + 'px sans-serif';
    c.textAlign = 'center';
    c.fillText(text, x, y);
  }

  private box(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, w, h);
  }

  private path(shape: string, color: string, width = 0) {
    const c = this.ctx, path = new Path2D(shape);
    c.lineWidth = width;
    c.strokeStyle = c.fillStyle = color;
    if (width) c.stroke(path);
    else c.fill(path);
  }

  show(volume = -1, station = '', title = '', needle = 20) {
    this.volume = volume;
    this.station = station;
    this.title = title;
    this.needle = needle;
    this.box(0, 0, 496, 384, '#e3e6ed');
    if (volume < 0) this.navigation();
    else {
      this.label(station, 248, 138, 86);
      this.label(title, 248, 195, 31, ink);
      for (let i = 0; i <= 40; i++) this.box(48 + i * 10, 222, 2, i % 5 ? 10 : 19, '#69839d');
      this.box(46 + needle * 10, 217, 6, 29, blue);
      this.label('VOL', 62, 302, 22);
      this.box(104, 287, 302, 13, '#b5c5d4');
      this.box(104, 287, 302 * volume / 100, 13, blue);
      this.label(String(volume), 446, 302, 24);
    }
    this.box(0, 0, 496, 38, white);
    this.label(this.destination, 101, 27, 21);
    this.label('Outside   61°F', 394, 26, 16);
    if (this.auto !== null) this.autopilot();
    for (let i = 0; i < 4; i++) this.box(459 + i * 6, 24 - i * 4, 4, 5 + i * 4, blue);
    this.box(0, 331, 496, 53, '#000f2d');
    this.box(volume < 0 ? 99 : 0, 331, 99, 53, blue);
    this.path('M43 357V342L57 339V353M43 355h-6v3h6M57 352h-6v3h6M139 358l10 -19 10 19 -10 -4Z', white, 2.5);
    this.path('M237 340l5 -2 4 7 -3 3 6 6 4 -3 6 4 -2 5Q241 359 237 340', white);
    this.path('M335 356v-8l4 -7h14l4 7v8ZM335 349h22M337 358h4M351 358h4M436 342h18M436 349h18M436 356h18', white, 2);
    for (const [x, y] of [[440, 340], [448, 347], [442, 354]]) this.box(x, y, 4, 5, white);
    ['Audio', 'Map', 'Phone', 'Truck', 'Settings'].forEach((name, i) => this.label(name, 49 + 99 * i, 378, 15, white));
    this.material.map!.needsUpdate = true;
  }

  private navigation() {
    // Wheat fields south of the forest.
    this.box(0, 38, 324, 293, '#efe4bc');
    this.box(0, 203, 93, 61, '#e2ce96');
    this.box(96, 267, 94, 64, '#e5d39c');
    this.box(192, 192, 72, 72, '#e6d59f');
    this.box(266, 267, 58, 64, '#dec88e');
    this.path('M0 265H324M94 192V331M265 189V331M0 305H94M265 225H324', '#fff9e9', 3);
    this.path('M0 38H324V193L278 202L240 191L210 209L152 200L116 214L77 197L33 212L0 202Z', '#afd0b4');
    this.path('M0 38H324V155L260 173L212 150L157 179L81 151L0 177Z', '#99c3aa');
    this.path('M83 76Q101 50 149 54L190 48Q257 50 264 82L246 100Q215 128 153 116Q85 119 83 76', '#70b2db');
    this.path('M107 85l12 -11 11 8 -4 9 -14 2Z', '#99c3aa');
    for (const [x, y] of [[24, 125], [63, 164], [106, 140], [211, 169], [260, 128], [286, 160]]) {
      for (const dx of [0, 13, 26]) {
        const top = y - (dx === 13 ? 8 : 0);
        this.path(`M${x + dx} ${top}l-8 16h16Z`, '#639b80');
      }
    }
    for (let i = 0; i < 6; i++) {
      this.box(7, 218 + i * 7, 78, 2, '#ecdbaa');
      this.box(273, 274 + i * 9, 44, 2, '#eedba8');
    }
    const road = 'M164 332V217L159 184L168 151L166 126';
    this.path(road, white, 14);
    this.path(road, blue, 7);
    const { x, y } = stops[this.stop];
    const arrow = `M${x} ${y}l18 37 -18 -8 -18 8Z`;
    this.path(arrow, white, 5);
    this.path(arrow, '#cf3037');
    this.box(330, 44, 160, 281, white);
    this.label('My Truck', 410, 81, 20);
    this.pickup();
    this.label('Vehicle status', 410, 293, 15, blue);
  }

  private pickup() {
    const c = this.ctx;
    c.save();
    c.translate(335, 158);
    c.scale(0.56, 0.59);
    this.box(12, 83, 245, 5, '#d4dbe1');
    const body = 'M3 56L10 34Q16 29 63 25L94 4Q101 0 121 0H174L180 25H264V67L242 70H23L3 65Z';
    const paint = c.createLinearGradient(0, 0, 0, 70);
    paint.addColorStop(0, '#d45857');
    paint.addColorStop(0.36, '#ae2529');
    paint.addColorStop(0.45, '#ce4341');
    paint.addColorStop(0.68, '#8d1618');
    paint.addColorStop(0.76, '#b22e2f');
    paint.addColorStop(1, '#5f1013');
    c.fillStyle = paint;
    c.fill(new Path2D(body));
    this.path('M76 26L99 7L126 5V27H76ZM131 5H164L167 26H131Z', '#30383e');
    this.path('M80 24L101 8H124L106 24ZM134 7H161L147 22H134Z', '#68747a');
    this.path('M73 27V64H177L179 25H264M129 27V64', '#581518', 2);
    this.box(179, 24, 86, 3, '#231f23');
    this.box(66, 68, 126, 5, '#27262a');
    for (const x of [118, 161]) this.box(x, 33, 10, 4, '#291f22');
    this.box(78, 21, 13, 8, '#24262a');
    this.path('M8 38H24L18 49H5Z', '#ffe5bd');
    this.path('M253 32H264V48L255 43Z', '#ff7764');
    for (const x of [1, 249]) this.box(x, 56, 18, 10, '#909598');
    for (const x of [44, 214]) {
      for (const r of [25, 20, 12, 8, 4]) {
        c.beginPath();
        c.arc(x, 68, r, r === 25 ? Math.PI : 0, Math.PI * 2);
        c.fillStyle = r === 12 || r === 4 ? '#c4c7c9' : r === 8 ? '#65686b' : '#18191c';
        c.fill();
      }
    }
    c.restore();
  }
}
