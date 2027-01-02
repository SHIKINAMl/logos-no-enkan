// 部品を重ねて、1つの陣にする。返すのは図形の一覧で、画面には触らない
import DATA from '../data/circle.json' with { type: 'json' };
import { normalize, sum, type Vector } from '../core/words.ts';
import type { Relation } from '../core/spell.ts';
import { TAU, createReader, favorite, outlineKind, paletteOf, type Palette, type Reader } from './params.ts';
import { CENTER, createPen, type Color, type Pen, type Point, type Shape } from './shapes.ts';
import { innerScale, outline } from './outline.ts';
import { rays } from './rays.ts';
import { runeRing } from './rune.ts';
import { frame } from './frame.ts';
import { crest } from './crest.ts';
import { decorate, gradeOf } from './ornament.ts';
import { lattice, marks } from './solo.ts';
import { flowOf, layoutOf, type Place } from './layout.ts';

export interface Circle {
  palette: Palette;
  shapes: Shape[];
  /** 最後の演出の番号。shapes のうち step がこれ以下のものを順に見せていく */
  lastStep: number;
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

/** 言葉の線を place のとおりに置く。色はその言葉の色のまま */
function settle({ palette, parts, lead }: WordParts, { at, size, turn, flat, whole }: Place, step: number): Shape[] {
  const own = (c: Color): Color => (c === 'main' || c === 'sub' ? palette[c] : c), k = whole ? size : size / lead.reach, thick = k ** -(k < 1 ? L.thicken : 1) * flat ** -0.3;
  return (whole ? parts : lead.shapes).map((s): Shape => ({
    ...s, step, scale: s.scale * k, shift: at, turn, flat,
    ...(s.stroke && { stroke: own(s.stroke), width: (s.width ?? 1) * thick }), ...(s.fill && { fill: own(s.fill) }),
  }));
}

/** 斜めから見た2つの陣の、縁と縁を結ぶ光の柱 */
function beam(pen: Pen, from: Place, to: Place, count: number) {
  const rim = ({ at, size, turn, flat }: Place, t: number): Point => {
    const x = 170 * size * Math.cos(t), y = 170 * size * flat * Math.sin(t);
    return [CENTER + at[0] + x * Math.cos(turn) - y * Math.sin(turn), CENTER + at[1] + x * Math.sin(turn) + y * Math.cos(turn)];
  };
  for (let i = 0; i < count; i++) pen.path([['M', rim(from, (i / count) * TAU)], ['L', rim(to, (i / count) * TAU)]], 'main', i % (count / 2) ? 0.7 : 1.5);
}

/**
 * 呪文の陣。唱えた言葉の陣の、主役の線を、手札で見たときの形と色のまま大きく重ねて、1つの陣に編む。
 * 重ね方（布陣）は、あとの言葉ほど重くした和で決まり、並べ替えると変わりやすい。全体を閉じる輪郭は、唱えた言葉すべての和で決まる。
 * step 0 はじめの言葉、1〜 は次の言葉、最後に全体の輪郭が閉じる。
 * powers は言葉ごとの力。強くつながった言葉、力の育った言葉ほど、その言葉の線が飾られていく
 */
export function spellCircle(vectors: Vector[], edges: Pick<Relation, 'kind' | 'swing'>[], spread: ArrayLike<number>, powers: number[] = []): Circle {
  const lastStep = edges.length + 1, grades = vectors.map((_, i) => gradeOf(powers[i] ?? 0, [edges[i - 1], edges[i]]));
  const words = vectors.map((v, i) => wordParts(v, spread, grades[i]!));
  const total = createReader(normalize(sum(vectors)) ?? new Float32Array(vectors[0]!.length), spread);
  const flow = createReader(flowOf(vectors), spread), { places, beams } = layoutOf(vectors.length, flow), closing = total.pick(L.closing);
  // 積み上げる布陣では、全体の輪郭も同じ向きに寝かせて、一番大きな陣の下に敷く
  const ground = beams ? places.flat().reduce((a, b) => (b.size > a.size ? b : a)) : null;
  const close = (scale: number, draw: (pen: Pen) => void): Shape[] => {
    const pen = createPen(lastStep, scale * (ground ? ground.size : 1));
    draw(pen);
    return weigh(pen.shapes.map((s) => (ground ? { ...s, shift: ground.at, turn: ground.turn, flat: ground.flat } : s)), S.rest);
  };
  return {
    palette: paletteOf(total), lastStep,
    shapes: [
      ...(closing < 2 ? close(1, (pen) => { outline(pen, total); decorate(pen, total, Math.round(grades.reduce((s, g) => s + g, 0) / grades.length), DATA.size.outline); }) : []),
      ...(closing > 0 ? close(closing === 2 ? 1.3 : 1.02, (pen) => band(pen, vectors, total)) : []),
      ...(beams ? places.slice(1).flatMap(([to], i) => { const pen = createPen(i + 1); beam(pen, places[i]![0]!, to!, flow.pick(L.beams) * 2); return weigh(pen.shapes, S.faint); }) : []),
      ...places.flatMap((list, i) => list.flatMap((p) => settle(words[i]!, p, i))),
    ],
  };
}

interface WordParts {
  palette: Palette;
  parts: Shape[];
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
function wordParts(v: Vector, spread: ArrayLike<number>, grown: number): WordParts {
  const r = createReader(v, spread), kind = outlineKind(r), stance = stanceOf(r), inside = innerScale(kind), reach = S.solo[stance]!;
  const born = r.pick({ dim: S.grade, min: 1, count: 4 }), grade = born + ((7 - born) * grown) / 7;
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
  const parts = [
    ...part(OUTLINE, 1, 1, (pen) => outline(pen, r, kind), D.outline),
    ...(shown(BAND) ? part(BAND, reach.band, NATIVE.band, (pen) => band(pen, [v], r)) : []),
    ...(twin ? part(BAND, reach.band * (0.5 + 0.28 * r.uni(S.rays + 3)), NATIVE.band, (pen) => band(pen, [v.map((x) => -x)], r)) : []),
    ...(shown(FRAME) ? part(FRAME, reach.frame, NATIVE.frame, (pen) => frame(pen, r), D.frame) : []),
    ...(shown(LATTICE) ? part(LATTICE, reach.lattice, NATIVE.lattice, (pen) => { lattice(pen, r); if (stance !== CREST) marks(pen, r); }, D.lattice) : []),
    ...(r.z(S.rays) > 0 ? part(-1, 60 + 100 * r.uni(S.rays + 1), 116, (pen) => rays(pen, r)) : []),
    ...part(CREST, reach.crest, NATIVE.crest, (pen) => crest(pen, r), D.crest),
  ];
  return { palette: paletteOf(r), parts, lead: { shapes: lead, reach: (inside * (stance === OUTLINE ? 190 : stance === FRAME ? reach.frame : stance === LATTICE ? reach.lattice : stance === CREST ? reach.crest : reach.band)) / 190 } };
}
