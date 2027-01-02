// クリアしたデッキ。名前は言葉から計算し直せるので、言葉と力だけを持ち運ぶ。
// デッキコード：版、言葉の数、言葉ごとに番号と力（2バイトずつ）、検査用の1バイトを、URLに使える64種類の文字で表す
import BATTLE from '../data/battle.json' with { type: 'json' };
import DUEL from '../data/duel.json' with { type: 'json' };
import { deckNameOf } from '../core/deck.ts';
import type { Card } from '../core/spell.ts';
import { isHidden, type Words } from '../core/words.ts';

export interface Deck { name: string; hand: Card[] }
/** 言葉の番号の付き方が変わったら（語彙を作り直したら）増やす。前の版のコードは読めなくなる */
const CODE_VERSION = 1;

/**
 * 言葉と力を確かめて、デッキにする。保存したものや、受け取ったものは、必ずここを通す。
 * own は、自分のブラウザに残したデッキ。後から「出さない」と決めた言葉が入っていても、失わずに使えるようにする
 */
export function openDeck(words: Words, hand: unknown, own = false): Deck {
  const { min } = DUEL.deck, limit = BATTLE.handLimit, max = BATTLE.power.max;
  if (!Array.isArray(hand) || hand.length < min || hand.length > limit) throw new Error(`デッキの言葉は${min}〜${limit}個です`);
  const cards = hand.map((c: Partial<Card> | null): Card => {
    const word = c?.word, power = c?.power, index = typeof word === 'string' ? words.index.get(word) : undefined;
    if (index === undefined || (!own && isHidden(index))) throw new Error('使えない言葉が入っています');
    if (!Number.isInteger(power) || power! < 1 || power! > max) throw new Error('力の値が正しくありません');
    return { word: word!, power: power! };
  });
  if (new Set(cards.map((c) => c.word)).size < cards.length) throw new Error('同じ言葉が重なっています');
  return { name: deckNameOf(words, cards), hand: cards };
}

/** 写し間違いを見つけるための値 */
const checkOf = (bytes: number[]) => bytes.reduce((sum, b) => (sum * 31 + b + 7) % 251, 0);

export function encodeDeck(words: Words, hand: Card[]): string {
  const bytes = [CODE_VERSION, hand.length, ...hand.flatMap(({ word, power }) => [words.index.get(word)!, power].flatMap((n) => [n >> 8, n & 255]))];
  return btoa(String.fromCharCode(...bytes, checkOf(bytes))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

export function decodeDeck(words: Words, code: string): Deck {
  const text = code.replace(/\s/g, ''), broken = new Error('デッキコードを読み取れません。写し間違いがないか確かめてください');
  if (!/^[\w-]{8,64}$/.test(text)) throw broken;
  let bytes: number[];
  try { bytes = [...atob(text.replaceAll('-', '+').replaceAll('_', '/'))].map((c) => c.charCodeAt(0)); } catch { throw broken; }
  const check = bytes.pop(), [version, count, ...body] = bytes;
  if (check !== checkOf(bytes) || body.length !== count! * 4) throw broken;
  if (version !== CODE_VERSION) throw new Error('このデッキコードは、違う版のものなので使えません');
  const at = (i: number) => body[i]! * 256 + body[i + 1]!;
  return openDeck(words, Array.from({ length: count! }, (_, i) => ({ word: words.list[at(i * 4)], power: at(i * 4 + 2) })));
}
