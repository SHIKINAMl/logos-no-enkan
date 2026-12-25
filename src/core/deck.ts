// デッキの名前：手札のすべての言葉を、力の重みで足し合わせた意味に、一番近い言葉
import RULES from '../data/rules.json' with { type: 'json' };
import type { Card } from './spell.ts';
import { nearestMany, normalize, sum, vectorOf, type Words } from './words.ts';

/** 手札にない言葉から選ぶ。並び順によらず、同じ言葉と力なら同じ名前になる */
export function deckNameOf(words: Words, hand: Card[]): string {
  // 足す順番で端数が変わらないよう、並びをそろえてから足す
  const cards = [...hand].sort((a, b) => b.power - a.power || words.index.get(a.word)! - words.index.get(b.word)!);
  const vectors = cards.map(({ word, power }) => vectorOf(words, word).map((x) => x * power));
  const owned = new Set(cards.map((c) => words.index.get(c.word)));
  // 打ち消し合ったときは、一番強い言葉の向きにする
  return nearestMany(words, normalize(sum(vectors)) ?? vectorOf(words, cards[0]!.word), 1, (i) => i < RULES.nameableTop && !owned.has(i))[0]!;
}
