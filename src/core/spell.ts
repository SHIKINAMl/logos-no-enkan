// 呪文の計算：関係、威力、相性、詠唱と陣の名。数値は data/rules.json、つなぎの言葉は data/links.json
import RULES from '../data/rules.json' with { type: 'json' };
import LINKS from '../data/links.json' with { type: 'json' };
import { titleOf } from './title.ts';
import { vectorOf, dot, normalize, sum, type Vector, type Words } from './words.ts';

export type Kind = 'resonance' | 'repulsion' | 'unrelated';
/** 振り切りの換算表 tab.json（正負それぞれ41分位） */
export interface SwingTable { pos: number[]; neg: number[] }
export interface Relation { cos: number; swing: number; kind: Kind }
/** 唱えた辺。rate は、2語が結ばれて生まれた意味と敵の相性 */
export interface Edge extends Relation { power: number; rate: number; effect: Effect }
export interface Card { word: string; power: number }

/** cos を 0〜100 の振り切りに換算する */
export function swing(cos: number, table: SwingTable): number {
  const t = table[cos > 0 ? 'pos' : 'neg'];
  const a = Math.abs(cos);
  let i = 1;
  while (i < 40 && t[i]! < a) i++;
  const u = Math.min(1, Math.max(0, (a - t[i - 1]!) / (t[i]! - t[i - 1]! || 1)));
  return Math.min(100, (i - 1 + u) * 2.5);
}

/** 隣り合う2語の関係 */
export function relation(a: Vector, b: Vector, table: SwingTable): Relation {
  const cos = dot(a, b);
  const s = swing(cos, table);
  return { cos, swing: s, kind: s < RULES.relatedAt ? 'unrelated' : cos > 0 ? 'resonance' : 'repulsion' };
}

/**
 * 言葉（隣り合う2語なら、その和）と敵の相性。言葉同士と同じで、とても近いか正反対なら高く、無関係なら低い。
 * times は、同じ組をこの敵にもう何度ぶつけたか。慣れられて効きにくくなる
 */
export function affinity(meaning: Vector[], enemy: Vector, table: SwingTable, times = 0): number {
  const { min, max, curve, worn } = RULES.affinity;
  const v = normalize(sum(meaning)), s = v ? swing(dot(v, enemy), table) : 0;
  return (min + (max - min) * (s / 100) ** curve) * worn ** times;
}

export type Effect = 'weak' | 'good' | 'shallow' | 'none';
/** 相性の倍率を4段階で表す：弱点、効く、浅い、効かない */
export function effectOf(rate: number): Effect {
  const { weak, good, shallow } = RULES.effectAt;
  return rate >= weak ? 'weak' : rate >= good ? 'good' : rate >= shallow ? 'shallow' : 'none';
}

/** 関係の強さの段階。無関係は0、共鳴と反発は1〜3 */
export const levelOf = ({ kind, swing }: Pick<Relation, 'kind' | 'swing'>) =>
  kind === 'unrelated' ? 0 : swing >= RULES.extremeAt ? 3 : swing >= RULES.strongAt ? 2 : 1;
/** 詠唱の1節。word は呼びかける相手の次の言葉、link は関係を表すつなぎ、end は区切り */
export interface Clause { word: string; link: string; end: string }
export interface Chant { opening: string; clauses: Clause[] }
/**
 * 詠唱：はじめの言葉へ呼びかけ、続く言葉との関係を順に命じる。選んだ言葉をそのまま使う。
 * 例：惨劇よ、沈黙に溶け、悪夢と一つになり、幽霊に満ちよ。
 */
export function chantOf(names: string[], edges: Pick<Relation, 'kind' | 'swing'>[]): Chant {
  if (!edges.length) return { opening: `${names[0]}よ、${LINKS.alone}。`, clauses: [] };
  const clauses = edges.map((edge, i) => {
    const last = i === edges.length - 1, [flowing, order] = LINKS[edge.kind][Math.max(0, levelOf(edge) - 1)]![i % 3]!;
    return { word: names[i + 1]!, link: (last ? order : flowing)!, end: last ? '。' : '、' };
  });
  return { opening: `${names[0]}よ、`, clauses };
}

export const chantText = ({ opening, clauses }: Chant): string => opening + clauses.map((c) => c.word + c.link + c.end).join('');

/**
 * 呪文を組み立てる。cards は1〜4枚で、唱える順。enemy は敵の単位ベクトル。
 * timesOf は、隣り合う2語の組を、この敵にもう何度ぶつけたか
 */
export function castSpell(words: Words, table: SwingTable, cards: Card[], enemy: Vector, timesOf: (a: string, b: string) => number = () => 0) {
  const names = cards.map((c) => c.word);
  const vectors = names.map((w) => vectorOf(words, w));
  const edges = vectors.slice(1).map((v, i): Edge => {
    const r = relation(vectors[i]!, v, table);
    const rate = affinity([vectors[i]!, v], enemy, table, timesOf(names[i]!, names[i + 1]!));
    return { ...r, power: Math.round((r.swing * (cards[i]!.power + cards[i + 1]!.power)) / RULES.powerDivisor), rate, effect: effectOf(rate) };
  });
  const base = edges.length ? edges.reduce((s, e) => s + e.power, 0) : cards[0]!.power;
  const damage = Math.round(edges.length ? edges.reduce((s, e) => s + e.power * e.rate, 0) : base * affinity([vectors[0]!], enemy, table));
  const chant = chantOf(names, edges);
  return {
    vectors, edges, base, damage, chant,
    /** 呪文全体の相性。辺の相性を、威力の重みで平均したもの */
    affinity: base ? damage / base : 0,
    title: titleOf(words, names, vectors, edges.map((e) => e.kind),
      vectors.length > 2 && relation(vectors.at(-1)!, vectors[0]!, table).kind === 'resonance'),
  };
}
