// 部品の線に沿って付ける飾り。部品の形そのものは変えない。
// どの飾りが、どの順で、どの細かさで付くかは、その部品を受け持つ言葉のベクトルで決まる。
// つながりの強さと言葉の力は、どこまで飾るか（grade）だけに使う
import DATA from '../data/circle.json' with { type: 'json' };
import { levelOf, type Relation } from '../core/spell.ts';
import { TAU, paletteOf, type Reader } from './params.ts';
import { CENTER, around, joined, type Pen, type Point, type Segment, type Shape } from './shapes.ts';
import { rune } from './rune.ts';

const C = DATA.ornament;

/** 飾りの段階（0〜7）：隣とのつながりの強い方（0〜3）＋ 言葉の力の段階（0〜4） */
export function gradeOf(power: number, edges: (Pick<Relation, 'kind' | 'swing'> | undefined)[]): number {
  return Math.max(0, ...edges.map((e) => (e ? levelOf(e) : 0))) + C.powerTiers.filter((least) => power >= least).length;
}

interface Line { points: Point[]; closed: boolean; length: number }
/** 線の上の1点。out は陣の外を向く法線 */
interface Spot { at: Point; along: Point; out: Point; swell: number }

const measure = (points: Point[]) => points.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - points[i - 1]![0], p[1] - points[i - 1]![1]) : 0), 0);

/** 図形を、折れ線の並びに直す */
function linesOf(shape: Shape): Line[] {
  const line = (points: Point[], closed: boolean): Line => {
    const all = closed ? [...points, points[0]!] : points;
    return { points: all, closed, length: measure(all) };
  };
  if (shape.type === 'polygon') return [line(shape.points, true)];
  if (shape.type === 'circle') return [line(around(shape.r, 48).map(([x, y]) => [x - CENTER + shape.center[0], y - CENTER + shape.center[1]]), true)];
  if (shape.type === 'rect') {
    const [x, y] = shape.at, [w, h] = shape.size;
    return [line([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true)];
  }
  const lines: Line[] = [];
  let points: Point[] = [];
  const flush = (closed = false) => { if (points.length > 1) lines.push(line(points, closed)); points = []; };
  for (const s of shape.segments) {
    if (s[0] === 'M') { flush(); points = [s[1]]; }
    else if (s[0] === 'L') points.push(s[1]);
    else if (s[0] === 'Q') {
      const from = points.at(-1)!, [, c, to] = s;
      for (let i = 1; i <= 12; i++) {
        const t = i / 12, u = 1 - t;
        points.push([u * u * from[0] + 2 * u * t * c[0] + t * t * to[0], u * u * from[1] + 2 * u * t * c[1] + t * t * to[1]]);
      }
    } else flush(true);
  }
  flush();
  return lines;
}

/** 飾りの強弱。線を wave 個に区切り、大、小、なしの3段で繰り返す。なめらかに変えると草花のように見える */
interface Rhythm { wave: number; shift: number; sharp: number }
const stepped = (x: number) => (x > 0.65 ? 1.3 : x > 0.22 ? 0.75 : 0.45);
/** 線の上に、およそ gap ごとの点を等間隔に置く */
function spotsOf({ points, closed, length }: Line, gap: number, { wave, shift, sharp }: Rhythm): Spot[] {
  // 山ごとの数をそろえて、同じ並びを正確に繰り返す
  const n = Math.max(closed ? 3 : 2, Math.max(1, Math.round(length / gap / wave)) * wave), spots: Spot[] = [];
  let k = 1, before = 0;
  for (let i = 0; i < n; i++) {
    const want = (length * (closed ? i : i + 0.5)) / n;
    let a = points[k - 1]!, b = points[k]!, step = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (before + step < want && k < points.length - 1) {
      before += step; k++;
      a = points[k - 1]!; b = points[k]!; step = Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    const e = step ? (want - before) / step : 0, along: Point = step ? [(b[0] - a[0]) / step, (b[1] - a[1]) / step] : [1, 0];
    const at: Point = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
    const side = along[1] * (at[0] - CENTER) - along[0] * (at[1] - CENTER) >= 0 ? 1 : -1;
    spots.push({ at, along, out: [along[1] * side, -along[0] * side], swell: stepped(Math.abs(Math.sin(Math.PI * (wave * want / length + shift))) ** sharp) });
  }
  return spots;
}

/** 点から、線に沿って x、外へ y だけ動いた所 */
const from = ({ at, along, out }: Spot, x: number, y: number): Point => [at[0] + along[0] * x + out[0] * y, at[1] + along[1] * x + out[1] * y];
const disc = (s: Spot, y: number, r: number): Segment[] => [
  ['M', from(s, -r, y)], ['Q', from(s, -r, y + r), from(s, 0, y + r)], ['Q', from(s, r, y + r), from(s, r, y)],
  ['Q', from(s, r, y - r), from(s, 0, y - r)], ['Q', from(s, -r, y - r), from(s, -r, y)], ['Z'],
];
interface Brush { size: number; word: Reader; solid(segments: Segment[]): void; line(segments: Segment[], width?: number): void; hollow(segments: Segment[]): void }
/** whole は、隣同士をつなぐので間を抜けないもの */
interface Ornament { gap: number; /** 飾り1つの横幅 */ wide?: number; whole?: boolean; draw(spots: Spot[], b: Brush, closed: boolean): void }
/** 隣り合う点の組 */
const pairs = (spots: Spot[], closed: boolean) => spots.flatMap((s, i) => (closed || i < spots.length - 1 ? [[s, spots[(i + 1) % spots.length]!, i] as const] : []));
/** 点を基準に、飾りの大きさを1とした座標で折れ線を引く */
const stroke = (s: Spot, k: number, ...points: Point[]): Segment[] => joined(points.map(([x, y]) => from(s, x * k, y * k)));
const facet = (s: Spot, k: number, ...points: Point[]): Segment[] => [...stroke(s, k, ...points), ['Z']];

/** 並びは data/circle.json の ornament.names と同じ。直線と円だけで作り、草花に見える曲線は使わない */
const ORNAMENTS: Ornament[] = [
  // 珠
  { gap: 1.2, wide: 0.6, draw: (at, b) => b.solid(at.flatMap((s, i) => disc(s, 0, b.size * s.swell * (i % 3 ? 0.2 : 0.42)))) },
  // 鉤
  { gap: 2.5, wide: 1.7, draw: (at, b) => b.line(at.flatMap((s) => stroke(s, b.size * s.swell, [-0.9, 0], [-0.9, 1.4], [0.7, 1.4], [0.7, 0.5], [-0.2, 0.5], [-0.2, 0.9]))) },
  // 楔
  { gap: 1.7, wide: 1.15, draw: (at, b) => {
    const wedge = (s: Spot) => facet(s, b.size * s.swell, [-0.55, 0.4], [0, 1.6], [0.55, 0.4]);
    b.solid(at.filter((_, i) => i % 2 === 0).flatMap(wedge));
    b.hollow(at.filter((_, i) => i % 2).flatMap(wedge));
  } },
  // 歯
  { gap: 1.3, whole: true, draw: (at, b, closed) => b.line(pairs(at, closed).flatMap(([p, q, i]) => {
    const y = b.size * p.swell;
    return i % 2 ? [] : joined([p.at, from(p, 0, y), from(q, 0, y), q.at]);
  })) },
  // 目盛り
  { gap: 0.8, whole: true, draw: (at, b) => b.line(at.flatMap((s, i) => stroke(s, b.size, [0, 0], [0, i % 10 === 0 ? 1.7 : i % 5 === 0 ? 1.15 : 0.6])), 0.7) },
  // 輪
  { gap: 3.4, wide: 1.95, draw: (at, b) => { b.hollow(at.flatMap((s) => disc(s, 0, b.size * s.swell * 0.95))); b.solid(at.flatMap((s) => disc(s, 0, b.size * s.swell * 0.35))); } },
  // 菱
  { gap: 3.2, wide: 1.65, draw: (at, b) => {
    b.hollow(at.flatMap((s) => facet(s, b.size * s.swell, [0, -1.6], [0.8, 0], [0, 1.6], [-0.8, 0])));
    b.solid(at.flatMap((s) => facet(s, b.size * s.swell, [0, -0.7], [0.35, 0], [0, 0.7], [-0.35, 0])));
  } },
  // 綾
  { gap: 1.7, whole: true, draw: (at, b, closed) => b.line(pairs(at, closed).flatMap(([p, q]) => [-1, 1].flatMap((y) => joined([from(p, 0, y * b.size * p.swell), from(q, 0, -y * b.size * p.swell)]))), 0.7) },
  // 縁取り
  { gap: 1.8, draw: (at, b) => b.line(at.flatMap((s) => [-1, 1].flatMap((y) => stroke(s, b.size, [-0.6, y], [0.6, y])))) },
  // 矢筈
  { gap: 2.4, wide: 1.6, draw: (at, b) => b.line(at.flatMap((s) => [0.4, 1.05].flatMap((y) => stroke(s, b.size * s.swell, [-0.75, y], [0, y + 0.75], [0.75, y])))) },
  // 印
  { gap: 5.5, wide: 3.1, draw: (at, b) => {
    b.hollow(at.flatMap((s) => disc(s, 0, b.size * s.swell * 1.5)));
    b.line(at.flatMap((s) => rune(b.word.v, s.at, b.size * s.swell * 0.95, Math.atan2(s.at[0] - CENTER, CENTER - s.at[1]))), 0.9);
  } },
  // 十字
  { gap: 2.9, wide: 1.3, draw: (at, b) => {
    b.line(at.flatMap((s) => [...stroke(s, b.size * s.swell, [0, 0], [0, 2.1]), ...stroke(s, b.size * s.swell, [-0.6, 1.35], [0.6, 1.35])]));
    b.solid(at.flatMap((s) => disc(s, 0, b.size * s.swell * 0.28)));
  } },
];

/** その言葉が好む飾りの順。段階が上がるたびに、前から順に加わる */
export const tasteOf = (word: Reader) => ORNAMENTS.map((_, k) => ({ k, z: word.z(C.taste + k) })).sort((a, b) => b.z - a.z).map(({ k }) => k);

/** pen に描かれている部品の、主な線を飾る。size は飾りの大きさの目安 */
export function decorate(pen: Pen, word: Reader, grade: number, size: number) {
  if (!grade) return;
  const bold = Math.max(...pen.shapes.map((s) => s.width ?? 0));
  const lines = pen.shapes.filter((s) => (s.width ?? 0) >= bold * 0.6).flatMap(linesOf).filter((l) => l.length > size * 5);
  const { main, sub } = paletteOf(word), big = size * (1 + 0.06 * grade);
  // 線の多い部品ほど間をあけて、部品の形が埋もれないようにする
  const crowd = Math.max(1, lines.reduce((n, l) => n + l.length, 0) / (size * C.room));
  const dense = crowd * (0.85 + 0.5 * word.uni(C.gap)) * 0.92 ** grade;
  const span = 14 + 30 * word.uni(C.span), sharp = 0.6 + 2.2 * word.uni(C.sharp), fold = word.pick(DATA.outline.lobes);
  // 飾られた部品は、線も太く光る
  for (const shape of pen.shapes.filter((x) => x.stroke && (x.width ?? 0) >= bold * 0.6)) {
    const { fill: _, dash: __, ...bare } = shape;
    pen.shapes.push({ ...bare, width: shape.width! * (1.6 + 0.45 * grade), opacity: 0.12 + 0.03 * grade });
  }
  tasteOf(word).slice(0, Math.min(3, Math.ceil(grade / 2))).forEach((k, order) => {
    const { gap, wide = 0, draw, whole } = ORNAMENTS[k]!, color = order % 2 ? main : sub;
    const parts = { solid: [] as Segment[], hollow: [] as Segment[], lines: new Map<number, Segment[]>() };
    const brush: Brush = {
      size: big * (order ? 0.85 : 1), word,
      solid: (s) => parts.solid.push(...s),
      hollow: (s) => parts.hollow.push(...s),
      line: (s, width = 0.9) => parts.lines.set(width, [...(parts.lines.get(width) ?? []), ...s]),
    };
    for (const l of lines) {
      // 2つ目の飾りは、1つ目の谷に山が来る
      const wish = Math.max(1, Math.round(l.length / (size * span))), wave = l.closed && wish > 2 ? Math.max(1, Math.round(wish / fold)) * fold : wish;
      const wanted = Math.min(gap * 2 * size * dense, l.length / ((crowd > 1.5 ? 3 : 5) + Math.floor(grade / 2)));
      const spots = spotsOf(l, wanted, { wave, shift: 0.5 * ((order + 1) % 2), sharp });
      // 隣と重なる大きさなら、重ならないところまで縮める
      const room = l.length / spots.length, fit = wide ? Math.min(1, room / (wide * 1.4 * brush.size)) : 1;
      draw(whole ? spots : spots.filter((p) => p.swell > 0.5).map((p) => ({ ...p, swell: p.swell * fit })), brush, l.closed);
    }
    if (parts.hollow.length) pen.path(parts.hollow, color, 0.9, { fill: 'bg' });
    if (parts.solid.length) pen.path(parts.solid, color, 0.3, { fill: color });
    for (const [width, segments] of parts.lines) pen.path(segments, color, width);
  });
}
