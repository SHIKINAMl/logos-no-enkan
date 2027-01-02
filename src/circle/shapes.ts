// 陣を作る図形の一覧。画面の仕組みを知らない、ただのデータとして持つ
import { TAU, type Hsl } from './params.ts';

export type Point = [x: number, y: number];
/** main と sub は、陣全体の色。言葉ごとの色は、値で直接持つ */
export type Color = 'ink' | 'bg' | 'main' | 'sub' | Hsl;
/** M：移動、L：直線、Q：曲線（制御点、終点）、Z：閉じる */
export type Segment = ['M' | 'L', Point] | ['Q', Point, Point] | ['Z'];

export interface Style {
  stroke?: Color;
  fill?: Color;
  width?: number;
  dash?: [number, number];
  opacity?: number;
  /** 線の端を丸くする */
  round?: boolean;
}
export type Figure =
  | { type: 'path'; segments: Segment[] }
  | { type: 'circle'; center: Point; r: number }
  | { type: 'rect'; at: Point; size: Point; corner: number }
  | { type: 'polygon'; points: Point[] };
export type Shape = Figure & Style & {
  /** 何番目の演出で現れるか */
  step: number;
  /** 陣の中心を基準にした拡大率。線の太さにも掛かる */
  scale: number;
  /** 拡大したあとに、中心からずらす距離 */
  shift?: Point;
  /** 傾き（ラジアン） */
  turn?: number;
  /** 傾ける前に、縦に潰す割合。斜めから見た陣に使う */
  flat?: number;
};

/** 陣は 400×400。中心は (200, 200) */
export const CENTER = 200;

/** 中心から距離 r、真上から時計回りに角度 t の点 */
export const polar = (r: number, t: number): Point => [CENTER + r * Math.sin(t), CENTER - r * Math.cos(t)];
/** 円周上に等間隔に並ぶ n 個の点 */
export const around = (r: number, n: number, turn = 0): Point[] => Array.from({ length: n }, (_, i) => polar(r, (i / n) * TAU + turn));
/** 点を順に直線で結ぶ */
export const joined = (points: Point[]): Segment[] => points.map((p, i) => [i ? 'L' : 'M', p]);

/** 図形を1つずつ足していく筆。step と scale は、足した図形すべてに付く */
export function createPen(step = 0, scale = 1) {
  const shapes: Shape[] = [];
  const add = (figure: Figure, style: Style) => { shapes.push({ ...figure, ...style, step, scale }); };
  return {
    shapes,
    path: (segments: Segment[], stroke: Color, width: number, style: Style = {}) => add({ type: 'path', segments }, { stroke, width, ...style }),
    /** 角度ごとの距離 radius(t) で描く、閉じた曲線 */
    loop(radius: (t: number) => number, stroke: Color, width: number, samples = 720) {
      const points = Array.from({ length: samples + 1 }, (_, i) => { const t = (i / samples) * TAU; return polar(radius(t), t); });
      add({ type: 'path', segments: [...joined(points), ['Z']] }, { stroke, width });
    },
    circle: (center: Point, r: number, stroke: Color, width: number, style: Style = {}) => add({ type: 'circle', center, r }, { stroke, width, ...style }),
    dot: (center: Point, r: number, fill: Color) => add({ type: 'circle', center, r }, { fill }),
    rect: (at: Point, size: Point, corner: number, stroke: Color, width: number) => add({ type: 'rect', at, size, corner }, { stroke, width }),
    polygon: (points: Point[], stroke: Color, width: number, style: Style = {}) => add({ type: 'polygon', points }, { stroke, width, ...style }),
  };
}
export type Pen = ReturnType<typeof createPen>;
