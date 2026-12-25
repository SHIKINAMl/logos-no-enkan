// 戦いの前に並べる敵（道）の抽選と、手札全体での通りやすさ。敵の一覧は data/battle.json の enemies に、系統ごとに置く
import { affinity, effectOf, relation, type Card, type Effect, type SwingTable } from '../core/spell.ts';
import { vectorOf, type Words } from '../core/words.ts';
import { pickOne, type RandomState } from './random.ts';

/** 系統の名前 → 敵の言葉 */
export type Systems = Record<string, string[]>;
/** 敵の系統。最後の敵のように、系統のない言葉は null */
export const systemOf = (systems: Systems, enemy: string): string | null =>
  Object.keys(systems).find((name) => systems[name]!.includes(enemy)) ?? null;

/** 条件に合うものだけに絞る。1つも残らなければ、絞らない */
const prefer = <T>(items: T[], accept: (item: T) => boolean): T[] => {
  const found = items.filter(accept);
  return found.length ? found : items;
};

/**
 * pool から、重ならない敵を count 体引く。fought は、これまでに戦った敵（順番どおり）。
 * 直前に戦った系統を避け、戦った回数の少ない系統から、なるべく別々の系統を選ぶ
 */
export function drawPaths(random: RandomState, systems: Systems, pool: string[], fought: string[], count: number): string[] {
  const paths: string[] = [], last = fought.length ? systemOf(systems, fought.at(-1)!) : null;
  const times = (system: string | null) => fought.filter((e) => systemOf(systems, e) === system).length;
  while (paths.length < count) {
    const left = pool.filter((e) => !fought.includes(e) && !paths.includes(e));
    if (!left.length) throw new Error('選べる敵が足りない');
    const offered = paths.map((e) => systemOf(systems, e));
    let open = prefer([...new Set(left.map((e) => systemOf(systems, e)))], (s) => !offered.includes(s));
    open = prefer(open, (s) => s === null || s !== last);
    const fewest = Math.min(...open.map(times));
    const system = pickOne(random, open.filter((s) => times(s) === fewest));
    paths.push(pickOne(random, left.filter((e) => systemOf(systems, e) === system)));
  }
  return paths;
}

/** 手札から一番強く唱えられる並びの威力が、相性を抜きにした一番強い並びの何倍になるか */
export function reachOf(words: Words, table: SwingTable, hand: Card[], enemy: string, maxWords: number): number {
  const foe = vectorOf(words, enemy), vectors = hand.map((c) => vectorOf(words, c.word)), n = hand.length;
  if (n < 2) return affinity(vectors, foe, table);
  const plain = hand.map(() => new Float64Array(n)), strike = hand.map(() => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
    const pair = [vectors[i]!, vectors[j]!], power = relation(pair[0]!, pair[1]!, table).swing * (hand[i]!.power + hand[j]!.power);
    plain[i]![j] = plain[j]![i] = power;
    strike[i]![j] = strike[j]![i] = power * affinity(pair, foe, table);
  }
  const base = strongestChain(plain, Math.min(maxWords, n));
  return base ? strongestChain(strike, Math.min(maxWords, n)) / base : 0;
}
/** 隣り合う辺の合計が一番大きくなる、length 個の並びの合計 */
function strongestChain(edges: Float64Array[], length: number): number {
  let best = 0;
  const used = edges.map(() => false);
  const walk = (from: number, left: number, total: number) => {
    if (!left) { best = Math.max(best, total); return; }
    for (let to = 0; to < edges.length; to++) if (!used[to]) {
      used[to] = true;
      walk(to, left - 1, from < 0 ? 0 : total + edges[from]![to]!);
      used[to] = false;
    }
  };
  walk(-1, length, 0);
  return best;
}

/** 道の兆し。手札全体での通りやすさを、4段階だけで知らせる */
export const pathOmen = (words: Words, table: SwingTable, hand: Card[], enemy: string, maxWords: number): Effect =>
  effectOf(reachOf(words, table, hand, enemy, maxWords));
