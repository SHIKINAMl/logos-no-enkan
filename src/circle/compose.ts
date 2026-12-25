// 部品を重ねて、1つの陣にする。返すのは図形の一覧で、画面には触らない
import DATA from '../data/circle.json' with { type: 'json' };
import { normalize, sum, type Vector } from '../core/words.ts';
import type { Relation } from '../core/spell.ts';
import { createReader, paletteOf, type Palette, type Reader } from './params.ts';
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

/**
 * 呪文の陣。作りの違う部品を、言葉が1つずつ受け持つ。
 * 1語目は中央の紋と外形、2語目は編み目、3語目は頂点の飾りと内側の骨組み、結びの言葉は外形の近くまで届く骨組み。
 * 言葉が4つに足りないときは、結びの言葉が残りをまとめて受け持つ。
 * step 0 は紋、1〜 は次の言葉の部品、最後に外形が閉じる。
 * powers は言葉ごとの力。強くつながった言葉、力の育った言葉ほど、受け持つ部品が飾られていく
 */
export function spellCircle(vectors: Vector[], edges: Pick<Relation, 'kind' | 'swing'>[], spread: ArrayLike<number>, powers: number[] = []): Circle {
  const words = vectors.map((v) => createReader(v, spread)), last = words.length - 1, lastStep = edges.length + 1;
  const grades = words.map((_, i) => gradeOf(powers[i] ?? 0, [edges[i - 1], edges[i]]));
  const inside = innerScale(words[0]!), S = DATA.spell;
  /** i 番目の言葉が受け持つ部品を描いて、飾る */
  const part = (i: number, size: number, draw: (pen: Pen, word: Reader) => void, { scale = inside, step = i, ink = false } = {}): Shape[] => {
    const word = words[i]!, pen = createPen(step, scale);
    draw(pen, word);
    decorate(pen, word, grades[i]!, size);
    const { main, sub } = paletteOf(word);
    const own = (c?: Color) => (c === 'main' || (c === 'ink' && !ink) ? main : c === 'sub' ? sub : c);
    return pen.shapes.map((s) => ({ ...s, ...(s.stroke && { stroke: own(s.stroke) }), ...(s.fill && { fill: own(s.fill) }) }));
  };
  const weaver = words[Math.min(1, last)]!, third = Math.min(2, last);
  const total = createReader(normalize(sum(vectors)) ?? new Float32Array(vectors[0]!.length), spread);
  return {
    palette: paletteOf(total), lastStep,
    shapes: [
      ...part(0, S.outline.size, outline, { scale: 1, step: lastStep, ink: true }),
      ...part(last, S.frame.size, frame, { scale: inside }),
      ...part(Math.min(1, last), S.lattice.size, lattice),
      ...(third < last ? part(third, S.frame.size, frame, { scale: inside * S.frame.inner }) : []),
      ...part(0, S.crest.size, crest, { scale: inside * S.crest.scale }),
      ...part(third, S.marks.size, (pen, word) => marks(pen, word, weaver, S.marks.scale)),
    ],
  };
}

/** 言葉1つだけの陣。敵や、奪う候補を見せるときに使う */
export function wordCircle(v: Vector, spread: ArrayLike<number>): Circle {
  const r = createReader(v, spread);
  const outer = createPen();
  outline(outer, r);
  const pen = createPen(0, innerScale(r));
  lattice(pen, r);
  rays(pen, r);
  pen.circle(MIDDLE, 110, 'main', 0.4);
  crest(pen, r);
  marks(pen, r);
  pen.circle(MIDDLE, 145, 'sub', 1);
  pen.circle(MIDDLE, 121, 'sub', 0.8);
  runeRing(pen, [v], r, DATA.runes.soloCount, 133);
  return { palette: paletteOf(r), lastStep: 0, shapes: [...outer.shapes, ...pen.shapes] };
}
