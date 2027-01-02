// 呪文の陣の「布陣」。唱えた言葉の陣を、どう重ね、傾け、積み上げて1つにするかを決める。
// 小さくした陣を中に並べることはしない。どの言葉の線も、陣いっぱいに広がる
import DATA from '../data/circle.json' with { type: 'json' };
import { normalize, sum, type Vector } from '../core/words.ts';
import { TAU, favorite, type Reader } from './params.ts';
import { CENTER, polar, type Point } from './shapes.ts';

const D = DATA.layout;
export interface Place {
  /** 中心からのずれ */
  at: Point;
  /** 届く距離。1で枠いっぱい */
  size: number;
  /** 傾き（ラジアン） */
  turn: number;
  /** 奥行きの方向に潰す割合。1なら正面、小さいほど斜めから見た姿になる */
  flat: number;
  /** その言葉の陣を丸ごと描くか、主役の線だけを描くか */
  whole: boolean;
}
export interface Layout {
  /** 言葉ごとの置き方。同じ線を、回して何度も重ねることもある */
  places: Place[][];
  /** 斜めから見た陣を、光の柱で結ぶか */
  beams: boolean;
}
const put = (size: number, more: Partial<Place> = {}): Place => ({ at: [0, 0], size, turn: 0, flat: 1, whole: false, ...more });
const between = (t: Reader, k: number, a: number, b: number) => a + (b - a) * t.uni(D.values + k);
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

type Arrange = (n: number, t: Reader) => { places: Place[][]; beams?: boolean };
/** 重層：はじめの言葉を芯に、次の言葉の線が外へ外へと重なる */
const layers: Arrange = (n, t) => {
  const core = between(t, 1, 0.34, 0.46);
  return { places: range(n).map((i) => [put(n === 1 ? 0.95 : core + ((0.95 - core) * i) / (n - 1), { whole: i === 0 })]) };
};
/** 交差：どの言葉の線も同じくらい大きく、少しずつ回して編み合わせる */
const weave: Arrange = (n, t) => {
  const step = between(t, 1, 0.07, 0.13), inward = t.z(D.values + 2) > 0;
  return { places: range(n).map((i) => [put(0.95 - step * (inward ? i : n - 1 - i), { turn: (i * TAU) / 24, whole: i === (inward ? 0 : n - 1) })]) };
};
/** 天球：はじめの言葉の陣を芯に、斜めから見た大きな陣が、向きを変えて交わる */
const sphere: Arrange = (n, t) => {
  const others = n - 1, all = Math.max(2, others), flat = between(t, 1, 0.28, 0.4), turn = between(t, 2, 0, TAU / 4);
  return { places: [[put(0.46, { whole: true })], ...range(others).map((i) => range(others === 1 ? 2 : 1).map((c) => put(0.96, { flat, whole: true, turn: turn + ((i + c) / all) * (TAU / 2) })))] };
};
/** 積み上げた陣を、軸の向き turn に並べる */
const stack = (n: number, t: Reader, turn: number, flat: number): { places: Place[][]; beams: boolean } => {
  const shrink = t.pick({ dim: D.values + 1, min: 0, count: 3 }), sizes = range(n).map((i) => (shrink === 0 ? 0.95 - (0.5 * i) / (n - 1) : shrink === 1 ? (i % 2 ? 0.6 : 0.92) : 0.5 + (0.45 * i) / (n - 1)));
  // 端の陣が枠に収まるところまで、軸に沿って離す
  const low = 190 * (0.97 - flat * sizes[0]!), high = 190 * (0.97 - flat * sizes[n - 1]!);
  return { beams: true, places: sizes.map((size, i) => { const d = low - ((low + high) * i) / (n - 1); return [put(size * (turn ? 0.86 : 1), { at: [-Math.sin(turn) * d, Math.cos(turn) * d], turn, flat, whole: true })]; }) };
};
/** 塔：斜め上から見た陣が、下から上へ積み上がる */
const tower: Arrange = (n, t) => stack(n, t, 0, between(t, 2, 0.3, 0.4));
/** 螺旋：斜め上から見た陣が、軸のまわりを巡りながら昇っていく */
const stairs: Arrange = (n, t) => {
  const { places } = stack(n, t, 0, 0.38), start = between(t, 2, 0, TAU), way = t.z(D.values + 3) > 0 ? 1 : -1;
  return { beams: true, places: places.map(([p]) => p!).map((p, i) => { const size = 0.46 + 0.24 * p.size; return [{ ...p, size, at: [(190 - 195 * size) * Math.sin(start + (way * i * TAU) / Math.max(3, n)), p.at[1]] }]; }) };
};
/** 砲列：陣が斜めの軸に沿って、奥から手前へ連なる */
const barrel: Arrange = (n, t) => stack(n, t, (t.z(D.values + 3) > 0 ? 1 : -1) * between(t, 2, 0.7, 1.2), 0.42);

/** 並びは data/circle.json の layout.names と同じ */
const LAYOUTS: Arrange[] = [layers, weave, sphere, tower, barrel, stairs];

/** 布陣を決める意味。あとに唱えた言葉ほど重くした和なので、同じ言葉でも、並べ替えると布陣が変わりやすい */
export const flowOf = (vectors: Vector[]): Vector => normalize(sum(vectors.map((v, i) => v.map((x) => x * (i + 1))))) ?? new Float32Array(vectors[0]!.length);
/** 布陣の番号 */
export const layoutKind = (flow: Reader) => favorite(flow, D.taste, D.names.length);
export function layoutOf(count: number, flow: Reader, kind = layoutKind(flow)): Layout {
  return { beams: false, ...(count === 1 ? layers : LAYOUTS[kind]!)(count, flow) };
}
