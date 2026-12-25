// 戦いの合間の儀式。手札の言葉を材料に、新しい言葉を1つ生む。材料は手札に残る。文と数値は data/events.json
import EVENTS from '../data/events.json' with { type: 'json' };
import { analogy, blend, cross, invert, rotate, subtract } from '../core/transform.ts';
import { nearestMany, normalize, powerOf, vectorOf, type Vector, type Words } from '../core/words.ts';
import type { Card } from '../core/spell.ts';
import { pickOne, type RandomState } from './random.ts';

export type EventId = keyof typeof EVENTS.rites;
/** words は、儀式の役割（roles）の順に選んだ手札の言葉 */
export interface EventChoice { event: EventId; words: string[] }

export const describeEvent = (id: EventId): { name: string; ruby: string; text: string; roles: string[]; /** 材料の順番で結果が変わるか */ ordered: boolean } => EVENTS.rites[id];

/** 1つの儀式で、材料の組み合わせを試せる回数 */
export const TRIES = EVENTS.tries;

/** 執り行う儀式を1つ抽選する。材料が足りないものと、直前と同じものは出さない */
export function drawEvent(random: RandomState, handSize: number, last: EventId | null): EventId {
  return pickOne(random, (Object.keys(EVENTS.rites) as EventId[]).filter((id) => id !== last && describeEvent(id).roles.length <= handSize));
}

/** 結果が同じになる組み合わせかどうか */
export const sameMaterials = (id: EventId, a: string[], b: string[]): boolean =>
  a.length === b.length && (describeEvent(id).ordered ? a.every((w, i) => w === b[i]) : a.every((w) => b.includes(w)));

/** 材料から、生まれる言葉の向きを決める */
function direction(event: EventId, [a, b, c]: Vector[]): Vector {
  switch (event) {
    case 'blend': return blend(a!, b!);
    case 'subtract': return subtract(a!, b!);
    case 'invert': return invert(blend(a!, b!));
    case 'cross': return cross(a!, b!);
    case 'rotate': return rotate(blend(a!, b!), EVENTS.angle);
    case 'analogy': return analogy(a!, b!, c!);
  }
}

/** 生まれた言葉は、材料の力の平均を受け継いで強くなる。もとの言葉の力より低くはならない */
export function inheritedPower(words: Words, word: string, materials: Card[]): number {
  const { rate, max } = EVENTS.inherit, average = materials.reduce((s, c) => s + c.power, 0) / materials.length;
  return Math.min(max, Math.max(powerOf(words, word), Math.round(average * rate)));
}

/** 材料から生まれる言葉。計算の結果に一番近い、手札にない言葉になる */
export function bornFrom(words: Words, hand: Card[], { event, words: names }: EventChoice): Card {
  const { roles } = describeEvent(event);
  if (names.length !== roles.length) throw new Error(`選ぶ言葉は${roles.length}つです`);
  if (new Set(names).size < names.length) throw new Error('同じ言葉は一度しか選べません');
  const materials = names.map((w) => {
    const card = hand.find((c) => c.word === w);
    if (!card) throw new Error(`手札にない言葉です：${w}`);
    return card;
  });
  const v = direction(event, names.map((w) => vectorOf(words, w)));
  const owned = new Set(hand.map((c) => words.index.get(c.word)));
  const word = nearestMany(words, normalize(v) ?? v, 1, (i) => i < EVENTS.candidateTop && !owned.has(i))[0]!;
  return { word, power: inheritedPower(words, word, materials) };
}
