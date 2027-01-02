// 呪文の陣の「布陣」。唱えた言葉の陣を、内から外へどう噛み合わせて1つにするかを決める。左右には分けない
import DATA from '../data/circle.json' with { type: 'json' };
import { normalize, sum, type Vector } from '../core/words.ts';
import { TAU, favorite, type Reader } from './params.ts';
import { CENTER, around, joined, polar, type Point, type Segment } from './shapes.ts';

const D = DATA.layout;
export interface Layout {
  /** 言葉ごとの、主役の線が届く距離（1で枠いっぱい） */
  sizes: number[];
  /** 内側の言葉と外側の言葉の境目。内から順に、言葉の数より1つ少ない。重ねるだけの布陣では空 */
  borders: Point[][];
  /** 全体の輪郭。境目と同じ形。ないときは、全体の意味から作る外形を輪郭にする */
  edge: Point[] | null;
  /** 境目どうし、境目と輪郭を結ぶ線 */
  struts: [Point, Point][];
  /** 重ねるだけの布陣で、線を減らすために、生まれつきの飾りを外すか */
  plain: boolean;
}

/** 境目の形。中心から一番遠いところが radius になる、閉じた線。order は内から何番目か */
type Border = (radius: number, lobes: number, order: number) => Point[];
const loop = (radius: (t: number) => number): Point[] => Array.from({ length: 360 }, (_, i) => polar(radius((i / 360) * TAU), (i / 360) * TAU));
const sidesOf = (lobes: number) => Math.min(lobes, 6);
const ring: Border = (radius) => around(radius, 120);
/** 星窓：とがった星 */
const star: Border = (radius, n) => Array.from({ length: n * 2 }, (_, i) => polar(i % 2 ? radius * D.notch : radius, (i * Math.PI) / n));
/** 角窓：多角形を、1つごとに半分ずつ回す。内側の頂点が、外側の辺の真ん中に触れる */
const corners: Border = (radius, n, order) => around(radius, sidesOf(n), order % 2 ? Math.PI / sidesOf(n) : 0);
/** 花窓：丸い花弁 */
const petals: Border = (radius, n) => loop((t) => radius * (0.8 + 0.2 * Math.abs(Math.cos((n * t) / 2))));
const BORDERS: Border[] = [ring, star, corners, petals];
/** 境目の一番遠いところまでの距離。言葉の数ごとに、内から順 */
const RADII = [[], [], [112], [80, 138], [62, 104, 150]];
const EDGE = 200;

/** 布陣を決める意味。あとに唱えた言葉ほど重くした和なので、同じ言葉でも、並べ替えると布陣が変わりやすい */
export const flowOf = (vectors: Vector[]): Vector => normalize(sum(vectors.map((v, i) => v.map((x) => x * (i + 1))))) ?? new Float32Array(vectors[0]!.length);
/** 布陣の番号。並びは data/circle.json の layout.names と同じ */
export const layoutKind = (flow: Reader) => favorite(flow, D.taste, D.names.length);

export function layoutOf(count: number, flow: Reader, kind = layoutKind(flow)): Layout {
  const border = BORDERS[kind];
  // 透かしと重層：境目を作らず、はじめの言葉を芯に、次の言葉の主役の線を外へ外へと重ねる。透かしは飾りを外し、重層は残す
  if (!border || count === 1) return { borders: [], edge: null, struts: [], plain: count > 1 && kind === BORDERS.length, sizes: Array.from({ length: count }, (_, i) => (count === 1 ? 0.95 : 0.42 + (0.53 * i) / (count - 1))) };
  const lobes = flow.pick(D.lobes), radii = [...RADII[count]!, EDGE], last = radii.length - 1;
  // 回した多角形は、外側の辺に触れる大きさにそろえる。辺を越えないように、外から順に決める
  if (border === corners) for (let i = last - 1; i >= 0; i--) radii[i] = Math.min(radii[i]! * 1.15, radii[i + 1]! * Math.cos(Math.PI / sidesOf(lobes)));
  const shapes = radii.map((radius, i) => border(radius, lobes, i)), dent = border === star ? (1 + D.notch) / 2 : border === corners ? (1 + Math.cos(Math.PI / sidesOf(lobes))) / 2 : border === petals ? 0.9 : 1;
  // 内側の言葉の主役の線は、境目を越えて、外側の言葉の中まで伸びる。これで内と外が噛み合う
  const sizes = radii.map((radius, i) => ((i === last ? radius * (border === ring ? 0.9 : 0.97) : radius + (radii[i + 1]! - radius) * D.overhang) * dent) / 190);
  const struts = border === corners ? [] : radii.slice(1).flatMap((far, i) => Array.from({ length: lobes }, (_, k): [Point, Point] => [polar(radii[i]!, (k / lobes) * TAU), polar(i + 1 === last && border === ring ? 176 : far, (k / lobes) * TAU)]));
  return { borders: shapes.slice(0, last), edge: border === ring ? null : shapes[last]!, struts, plain: false, sizes };
}
/** order 番目の言葉が見える範囲。全体の輪郭の中で、1つ内側の境目の外。重なりの偶奇で抜く */
export function windowOf({ borders, edge }: Layout, order: number): Segment[] | undefined {
  if (!borders.length) return undefined;
  const outer = edge ?? ([[-CENTER, -CENTER], [CENTER * 3, -CENTER], [CENTER * 3, CENTER * 3], [-CENTER, CENTER * 3]] as Point[]), inner = borders[order - 1];
  return [...joined(outer), ['Z'], ...(inner ? [...joined(inner), ['Z'] as Segment] : [])];
}
