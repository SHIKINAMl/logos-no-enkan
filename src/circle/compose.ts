// 部品を重ねて、1つの陣にする。返すのは図形の一覧で、画面には触らない
import DATA from '../data/circle.json' with { type: 'json' };
import { normalize, sum, type Vector } from '../core/words.ts';
import type { Relation } from '../core/spell.ts';
import { createReader, favorite, outlineKind, paletteOf, type Palette, type Reader } from './params.ts';
import { CENTER, createPen, type Color, type Pen, type Point, type Shape } from './shapes.ts';
import { innerScale, outline } from './outline.ts';
import { rays } from './rays.ts';
import { runeRing } from './rune.ts';
import { frame } from './frame.ts';
import { crest } from './crest.ts';
import { decorate, gradeOf } from './ornament.ts';
import { lattice, marks } from './solo.ts';

export interface Circle {
  palette: Palette;
  shapes: Shape[];
  /** 最後の演出の番号。shapes のうち step がこれ以下のものを順に見せていく */
  lastStep: number;
}
const MIDDLE: Point = [CENTER, CENTER];
const S = DATA.stance;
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

/**
 * 呪文の陣。作りの違う部品を、言葉が1つずつ受け持つ。
 * 1語目は中央の紋、2語目は編み目、3語目は頂点の飾りと内側の骨組み、結びの言葉は外側の骨組み。
 * 外形と、どの部品を主役にするか（構え）は、唱えた言葉すべての和で決まる。1語でも変えれば、輪郭から変わる。
 * 言葉が4つに足りないときは、結びの言葉が残りをまとめて受け持つ。
 * step 0 は紋、1〜 は次の言葉の部品、最後に外形が閉じる。
 * powers は言葉ごとの力。強くつながった言葉、力の育った言葉ほど、受け持つ部品が飾られていく
 */
export function spellCircle(vectors: Vector[], edges: Pick<Relation, 'kind' | 'swing'>[], spread: ArrayLike<number>, powers: number[] = []): Circle {
  const words = vectors.map((v) => createReader(v, spread)), last = words.length - 1, lastStep = edges.length + 1;
  const grades = words.map((_, i) => gradeOf(powers[i] ?? 0, [edges[i - 1], edges[i]]));
  const total = createReader(normalize(sum(vectors)) ?? new Float32Array(vectors[0]!.length), spread);
  const kind = outlineKind(total), stance = stanceOf(total), inside = innerScale(kind), reach = S.spell[stance]!, D = DATA.spell;
  /** word が受け持つ部品を描いて、飾る */
  const part = (role: number, word: Reader, grade: number, size: number, scale: number, step: number, draw: (pen: Pen, word: Reader) => void): Shape[] => {
    const pen = createPen(step, scale), { main, sub } = paletteOf(word);
    draw(pen, word);
    decorate(pen, word, grade, size);
    const own = (c?: Color) => (c === 'main' || (c === 'ink' && !(role === OUTLINE && stance === OUTLINE)) ? main : c === 'sub' ? sub : c);
    return weigh(pen.shapes.map((s) => ({ ...s, ...(s.stroke && { stroke: own(s.stroke) }), ...(s.fill && { fill: own(s.fill) }) })), weightOf(role, stance));
  };
  const second = Math.min(1, last), third = Math.min(2, last), weaver = words[second]!;
  const size = (at: number, native: number) => (inside * at) / native, weave = size(reach.lattice, NATIVE.lattice);
  const whole = Math.round(grades.reduce((s, g) => s + g, 0) / grades.length);
  return {
    palette: paletteOf(total), lastStep,
    shapes: [
      ...part(OUTLINE, total, whole, D.outline.size, 1, lastStep, (pen) => outline(pen, total, kind)),
      ...(reach.band ? part(BAND, total, 0, 0, size(reach.band, NATIVE.band), lastStep, (pen) => band(pen, vectors, total)) : []),
      ...part(FRAME, words[last]!, grades[last]!, D.frame.size, size(reach.frame, NATIVE.frame), last, frame),
      ...part(LATTICE, weaver, grades[second]!, D.lattice.size, weave, second, lattice),
      ...(third < last ? part(FRAME, words[third]!, grades[third]!, D.frame.size, size(reach.inner, NATIVE.frame), third, frame) : []),
      ...part(CREST, words[0]!, grades[0]!, D.crest.size, size(reach.crest, NATIVE.crest), 0, crest),
      ...part(LATTICE, words[third]!, grades[third]!, D.marks.size, weave, third, (pen, word) => marks(pen, word, weaver, D.marks.scale * Math.min(1, 1 / weave))),
    ],
  };
}

/**
 * 言葉1つだけの陣。敵や、奪う候補を見せるときに使う。
 * 構えごとに、部品の大きさと有る無しが変わる。主役の部品だけを、飾りで細かくする
 */
export function wordCircle(v: Vector, spread: ArrayLike<number>): Circle {
  const r = createReader(v, spread), kind = outlineKind(r), stance = stanceOf(r), inside = innerScale(kind), reach = S.solo[stance]!;
  const grade = r.pick({ dim: S.grade, min: 1, count: 4 });
  const part = (role: number, at: number, native: number, draw: (pen: Pen) => void, size = 0): Shape[] => {
    if (!at) return [];
    const pen = createPen(0, role === OUTLINE ? 1 : (inside * at * (role === stance ? 1 : sway(r, role))) / native);
    draw(pen);
    if (size && role === stance) decorate(pen, r, grade, size);
    const tint = (c?: Color): Color | undefined => (c === 'ink' && role !== stance ? 'main' : c === 'main' && role === FRAME ? 'sub' : c);
    return weigh(pen.shapes.map((s) => ({ ...s, ...(s.stroke && { stroke: tint(s.stroke)! }) })), weightOf(role, stance));
  };
  const D = DATA.spell, some = (k: number) => stance === k || r.z(S.sway + k) > -0.6;
  // 文字の帯が主役のときは、2本目の帯か骨組みのどちらかを内側に置く。骨組みも編み目もないと寂しいので、そのときは編み目を出す
  const twin = stance === BAND && r.z(S.rays + 2) > 0, framed = reach.frame > 0 && !twin && some(FRAME);
  const shown = (k: number) => (k === FRAME ? framed : some(k) || (k === LATTICE && !framed));
  return {
    palette: paletteOf(r), lastStep: 0,
    shapes: [
      ...part(OUTLINE, 1, 1, (pen) => outline(pen, r, kind), D.outline.size),
      ...(shown(BAND) ? part(BAND, reach.band, NATIVE.band, (pen) => band(pen, [v], r)) : []),
      ...(twin ? part(BAND, reach.band * (0.5 + 0.28 * r.uni(S.rays + 3)), NATIVE.band, (pen) => band(pen, [v.map((x) => -x)], r)) : []),
      ...(shown(FRAME) ? part(FRAME, reach.frame, NATIVE.frame, (pen) => frame(pen, r), D.frame.size) : []),
      ...(shown(LATTICE) ? part(LATTICE, reach.lattice, NATIVE.lattice, (pen) => { lattice(pen, r); if (stance !== CREST) marks(pen, r); }, D.lattice.size) : []),
      ...(r.z(S.rays) > 0 ? part(-1, 60 + 100 * r.uni(S.rays + 1), 116, (pen) => rays(pen, r)) : []),
      ...part(CREST, reach.crest, NATIVE.crest, (pen) => crest(pen, r), D.crest.size),
    ],
  };
}
