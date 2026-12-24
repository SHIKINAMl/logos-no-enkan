// 呪文の計算：関係、威力、相性、詠唱と陣の名
import { vectorOf, dot, normalize, nearest } from './words.mjs';

export const RULES = {
  relatedAt: 60,        // 振り切りがこれ未満なら無関係
  strongAt: 80, extremeAt: 95, // つなぎの言葉の段階
  associate: 0.55,      // 連想で隣の言葉へ寄せる（遠ざける）強さ
  enemyDrift: 0.5,      // 敵の意味が結びの言葉へ動く強さ
};

export const LINKS = {
  resonance: [['の', 'に寄り添う', 'を抱く'], ['に宿る', 'と響く', 'に重なる'], ['に溶ける', 'と一つになる', 'に満ちる']],
  repulsion: [['に背く', 'を拒む', 'を惑わす'], ['を裂く', 'を砕く', 'を断つ'], ['を喰らう', 'を滅ぼす', 'を焼き尽くす']],
  unrelated: [['と', '、そして', 'と'], ['と', '、そして', 'と'], ['と', '、そして', 'と']],
};

/** cos を 0〜100 の振り切りに換算する。table は tab.json（正負それぞれ41分位） */
export function swing(cos, table) {
  const t = table[cos > 0 ? 'pos' : 'neg'];
  const a = Math.abs(cos);
  let i = 1;
  while (i < 40 && t[i] < a) i++;
  const u = Math.min(1, Math.max(0, (a - t[i - 1]) / (t[i] - t[i - 1] || 1)));
  return Math.min(100, (i - 1 + u) * 2.5);
}

/** 隣り合う2語の関係 */
export function relation(a, b, table) {
  const cos = dot(a, b);
  const s = swing(cos, table);
  return { cos, swing: s, kind: s < RULES.relatedAt ? 'unrelated' : cos > 0 ? 'resonance' : 'repulsion' };
}

/** 結びの言葉と敵の相性（0.3〜3倍）。遠いほど高い */
export function affinity(cos, table) {
  return cos < 0 ? 1 + (2 * swing(cos, table)) / 100 : 1 - (0.7 * swing(cos, table)) / 100;
}

const tier = (e) => (e.swing >= RULES.extremeAt ? 2 : e.swing >= RULES.strongAt ? 1 : 0);
export const linkWord = (edge, position) => LINKS[edge.kind][tier(edge)][position % 3];

/**
 * 呪文を組み立てる。
 * cards: [{ word, power }]（1〜4枚、唱える順）、enemy: 敵の現在の単位ベクトル
 */
export function castSpell(words, table, cards, enemy) {
  const names = cards.map((c) => c.word);
  const vectors = names.map((w) => vectorOf(words, w));
  const edges = vectors.slice(1).map((v, i) => {
    const r = relation(vectors[i], v, table);
    return { ...r, power: Math.round((r.swing * (cards[i].power + cards[i + 1].power)) / 10) };
  });
  const base = edges.length ? edges.reduce((s, e) => s + e.power, 0) : cards[0].power;
  const last = vectors[vectors.length - 1];
  const aff = affinity(dot(last, enemy), table);
  return {
    edges, base, affinity: aff, damage: Math.round(base * aff),
    enemyAfter: normalize(Array.from(enemy, (x, j) => x + RULES.enemyDrift * last[j])),
    ...nameSpell(words, names, vectors, edges),
  };
}

/** 詠唱と陣の名 */
export function nameSpell(words, names, vectors, edges) {
  const associated = [];
  vectors.forEach((v, i) => {
    const neighbor = i < vectors.length - 1 ? i + 1 : i - 1;
    const edge = edges[Math.min(i, edges.length - 1)];
    const g = !edge || edge.kind === 'unrelated' ? 0 : edge.kind === 'resonance' ? RULES.associate : -RULES.associate;
    const target = v.map((x, j) => x + (neighbor >= 0 ? g * vectors[neighbor][j] : 0));
    const used = new Set([...names, ...associated].join('')); // 同じ字を含む言葉は避ける
    associated.push(nearest(words, target, words.nameable, (w) => ![...w].some((c) => used.has(c))).word);
  });
  let strongest = 0;
  edges.forEach((e, i) => { if (e.swing > edges[strongest].swing) strongest = i; });
  return {
    associated,
    chant: associated.map((w, i) => (i ? linkWord(edges[i - 1], i - 1) : '') + w).join(''),
    title: edges.length
      ? associated[strongest] + linkWord(edges[strongest], 0) + associated[strongest + 1]
      : associated[0],
  };
}
