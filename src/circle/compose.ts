// 部品を重ねて、1つの陣にする。返すのは図形の一覧で、画面には触らない
import DATA from '../data/circle.json' with { type: 'json' };
import { normalize, sum, type Vector } from '../core/words.ts';
import type { Relation } from '../core/spell.ts';
import { createReader, favorite, outlineKind, paletteOf, type Palette, type Reader } from './params.ts';
import { CENTER, createPen, joined, type Color, type Pen, type Point, type Segment, type Shape } from './shapes.ts';
import { innerScale, outline } from './outline.ts';
import { rays } from './rays.ts';
import { runeRing } from './rune.ts';
import { frame } from './frame.ts';
import { crest } from './crest.ts';
import { decorate, gradeOf } from './ornament.ts';
import { lattice, marks } from './solo.ts';
import { flowOf, layoutOf, windowOf } from './layout.ts';

export interface Circle {
  palette: Palette;
  shapes: Shape[];
  /** 最後の演出の番号。shapes のうち step がこれ以下のものを順に見せていく */
  lastStep: number;
  /** 図形を見せる範囲。Shape の window が番号で指す */
  windows?: Segment[][];
}
const MIDDLE: Point = [CENTER, CENTER];
const S = DATA.stance, L = DATA.layout;
/** 部品が、拡大しないときに届く、おおよその距離 */
const NATIVE = { crest: 56, lattice: 93, frame: 158, band: 145 };
const [OUTLINE, FRAME, LATTICE, CREST, BAND] = [0, 1, 2, 3, 4];

/** 構え：外形、骨組み、編み目、紋、文字の帯のうち、どれを主役にするか。主役は大きく太く、外形は主役でなければ淡く描く */
export const stanceOf = (r: Reader) => favorite(r, S.taste, S.names.length);
/** k 番目の部品の大きさの揺れ（0.9〜1.1倍） */
const sway = (r: Reader, k: number) => 0.9 + 0.2 * r.uni(S.sway + k);

/** 線の太さと濃さを、主役かどうかで変える */
function weigh(shapes: Shape[], { width, opacity }: { width: number; opacity: number }): Shape[] {
  return shapes.map((s) => ({ ...s, ...(s.width && { width: s.width * width }), ...(opacity < 1 && { opacity: (s.opacity ?? 1) * opacity }) }));
}
const weightOf = (part: number, stance: number) => (part === stance ? S.lead : part === OUTLINE ? S.faint : S.rest);

/** 文字の帯。2本の輪の間に、言葉の印が並ぶ */
function band(pen: Pen, vectors: Vector[], r: Reader) {
  pen.circle(MIDDLE, 145, 'sub', 1);
  pen.circle(MIDDLE, 121, 'sub', 0.8);
  runeRing(pen, vectors, r, DATA.runes.soloCount, 133);
}

/** 言葉の線を、主役の線が size まで届く大きさで置く。色はその言葉の色のまま。
 * amount：core は、中心が空かないように外形のほかをすべて描く。lead は主役の線だけ。whole は1語だけのときに、外形も描く */
function settle({ palette, parts, core, lead }: WordParts, size: number, step: number, window: number | undefined, amount: 'core' | 'lead' | 'whole'): Shape[] {
  const own = (c: Color): Color => (c === 'main' || c === 'sub' ? palette[c] : c), k = amount === 'whole' ? size : size / lead.reach, thick = k ** -(k < 1 ? L.thicken : 1);
  return (amount === 'whole' ? parts : amount === 'core' ? core : lead.shapes).map((s): Shape => ({
    ...s, step, scale: s.scale * k, ...(window !== undefined && { window }),
    ...(s.stroke && { stroke: own(s.stroke), width: (s.width ?? 1) * thick }), ...(s.fill && { fill: own(s.fill) }),
  }));
}

/**
 * 呪文の陣。唱えた言葉の陣を、手札で見たときの形と色のまま、内から外へ噛み合わせて1つの陣にする。
 * はじめの言葉が中心、結びの言葉が一番外。境目の形（布陣）は、あとの言葉ほど重くした和で決まり、並べ替えると変わりやすい。
 * step 0 はじめの言葉、1〜 は次の言葉、最後に全体の輪郭が閉じる。
 * powers は言葉ごとの力。強くつながった言葉、力の育った言葉ほど、その言葉の線が飾られていく
 */
export function spellCircle(vectors: Vector[], edges: Pick<Relation, 'kind' | 'swing'>[], spread: ArrayLike<number>, powers: number[] = []): Circle {
  const lastStep = edges.length + 1, last = vectors.length - 1;
  const total = createReader(normalize(sum(vectors)) ?? new Float32Array(vectors[0]!.length), spread);
  const layout = layoutOf(vectors.length, createReader(flowOf(vectors), spread)), { sizes, borders, edge, struts } = layout;
  // 透かしでは、生まれつきの飾りを外して線を減らす
  const words = vectors.map((v, i) => wordParts(v, spread, L.grow * gradeOf(powers[i] ?? 0, [edges[i - 1], edges[i]]), layout.plain));
  // 境目と、境目どうしを結ぶ線は、全体の色で細く描く。内と外を仕切るより、つなぐものに見せる
  const rims = borders.flatMap((points, i) => {
    const pen = createPen(i + 1);
    pen.polygon(points, 'main', 1, { opacity: 0.6 });
    return pen.shapes;
  });
  const ties = struts.map(([a, b], i): Shape => ({ type: 'path', segments: joined([a, b]), stroke: 'main', width: 1, opacity: 0.5, scale: 1, step: 1 + Math.floor((i * (last || 1)) / struts.length) }));
  // 最後に全体の輪郭が閉じる。境目と同じ形か、全体の意味から作る16種類の外形
  const closing = createPen(lastStep);
  if (edge) { closing.polygon(edge, 'ink', 1.8); closing.polygon(edge.map(([x, y]): Point => [CENTER + (x - CENTER) * 0.965, CENTER + (y - CENTER) * 0.965]), 'main', 0.8); }
  else if (last > 0) { outline(closing, total); closing.shapes.splice(0, Infinity, ...weigh(closing.shapes, S.rest)); }
  else closing.circle(MIDDLE, 198, 'main', 1, { dash: [14, 7] });
  return {
    palette: paletteOf(total), lastStep, windows: borders.length ? vectors.map((_, i) => windowOf(layout, i)!) : [],
    shapes: [...words.flatMap((w, i) => settle(w, sizes[i]!, i, borders.length ? i : undefined, last === 0 ? 'whole' : i === 0 ? 'core' : 'lead')), ...rims, ...ties, ...closing.shapes],
  };
}

interface WordParts {
  palette: Palette;
  parts: Shape[];
  /** 外形を除いたもの。外形が主役の言葉では、外形も残す */
  core: Shape[];
  /** 主役の部品だけを取り出したもの。reach は届く距離（1で枠いっぱい） */
  lead: { shapes: Shape[]; reach: number };
}
/**
 * 言葉1つだけの陣。敵や、奪う候補を見せるときに使う。
 * 構えごとに、部品の大きさと有る無しが変わる。主役の部品だけを、飾りで細かくする。
 * grown（0〜7）は、力や結びつきで育った段階。上がるほど飾りが増えるだけで、もとの姿は変わらない
 */
export function wordCircle(v: Vector, spread: ArrayLike<number>, grown = 0): Circle {
  const { palette, parts } = wordParts(v, spread, grown);
  return { palette, shapes: parts, lastStep: 0 };
}
function wordParts(v: Vector, spread: ArrayLike<number>, grown: number, plain = false): WordParts {
  const r = createReader(v, spread), kind = outlineKind(r), stance = stanceOf(r), inside = innerScale(kind), reach = S.solo[stance]!;
  const born = plain ? 0 : r.pick({ dim: S.grade, min: 1, count: 4 }), grade = born + ((7 - born) * grown) / 7;
  let lead: Shape[] = [];
  const part = (role: number, at: number, native: number, draw: (pen: Pen) => void, size = 0): Shape[] => {
    if (!at) return [];
    const pen = createPen(0, role === OUTLINE ? 1 : (inside * at * (role === stance ? 1 : sway(r, role))) / native);
    draw(pen);
    if (size && role === stance) decorate(pen, r, grade, size);
    const tint = (c?: Color): Color | undefined => (c === 'ink' && role !== stance ? 'main' : c === 'main' && role === FRAME ? 'sub' : c);
    const shapes = weigh(pen.shapes.map((s) => ({ ...s, ...(s.stroke && { stroke: tint(s.stroke)! }) })), weightOf(role, stance));
    if (role === stance && !lead.length) lead = shapes;
    return shapes;
  };
  const D = DATA.size, some = (k: number) => stance === k || r.z(S.sway + k) > -0.6;
  // 文字の帯が主役のときは、2本目の帯か骨組みのどちらかを内側に置く。骨組みも編み目もないと寂しいので、そのときは編み目を出す
  const twin = stance === BAND && r.z(S.rays + 2) > 0, framed = reach.frame > 0 && !twin && some(FRAME);
  const shown = (k: number) => (k === FRAME ? framed : some(k) || (k === LATTICE && !framed));
  const edge = part(OUTLINE, 1, 1, (pen) => outline(pen, r, kind), D.outline), inner = [
    ...(shown(BAND) ? part(BAND, reach.band, NATIVE.band, (pen) => band(pen, [v], r)) : []),
    ...(twin ? part(BAND, reach.band * (0.5 + 0.28 * r.uni(S.rays + 3)), NATIVE.band, (pen) => band(pen, [v.map((x) => -x)], r)) : []),
    ...(shown(FRAME) ? part(FRAME, reach.frame, NATIVE.frame, (pen) => frame(pen, r), D.frame) : []),
    ...(shown(LATTICE) ? part(LATTICE, reach.lattice, NATIVE.lattice, (pen) => { lattice(pen, r); if (stance !== CREST) marks(pen, r); }, D.lattice) : []),
    ...(r.z(S.rays) > 0 ? part(-1, 60 + 100 * r.uni(S.rays + 1), 116, (pen) => rays(pen, r)) : []),
    ...part(CREST, reach.crest, NATIVE.crest, (pen) => crest(pen, r), D.crest),
  ];
  const parts = [...edge, ...inner];
  return { palette: paletteOf(r), parts, core: stance === OUTLINE ? parts : inner, lead: { shapes: lead, reach: (inside * (stance === OUTLINE ? 190 : stance === FRAME ? reach.frame : stance === LATTICE ? reach.lattice : stance === CREST ? reach.crest : reach.band)) / 190 } };
}
