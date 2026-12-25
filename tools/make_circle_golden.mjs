// 試作の描画コードが描く図形を、test/circle_golden.json に保存する。
// モデルや語彙を変えたときだけ作り直す。実行: node tools/make_circle_golden.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createWords, vectorOf, normalize, sum } from '../src/core/words.ts';
import { relation } from '../src/core/spell.ts';
import { loadPrototype } from './circle_prototype.mjs';

const url = (p) => new URL(p, import.meta.url);
const json = (p) => JSON.parse(readFileSync(url(p), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const table = json('../prototype/tab.json');
const battle = json('../src/data/battle.json');
const prototype = loadPrototype(words.dim, words.spread);

// ゲームに出る言葉から順に見て、まだ出ていない外形、紋、飾りを持つものを選ぶ
const pool = [...Object.values(battle.enemies).flat(), ...battle.lastEnemies, ...battle.seeds, ...words.list.slice(100, 5000)].filter((w) => words.index.has(w));
const TRIMMED = [0, 1, 2, 4, 7];
const covers = ({ outline, crest, mark, trim, satellite }) => [`外形${outline}`, `紋${crest}`, `頂点${mark}`,
  ...(TRIMMED.includes(outline) ? [`飾り${trim}`] : []), ...(outline === 6 ? [`衛星${satellite}`] : [])];
const pickNew = (seen, items, keysOf) => items.filter((item) => {
  const fresh = keysOf(item).filter((k) => !seen.has(k));
  fresh.forEach((k) => seen.add(k));
  return fresh.length > 0;
});
const soloWords = pickNew(new Set(), pool, (w) => covers(prototype.features(vectorOf(words, w))));

const cast = (names) => {
  const vectors = names.map((w) => vectorOf(words, w));
  return { vectors, edges: vectors.slice(1).map((v, i) => relation(vectors[i], v, table)), total: normalize(sum(vectors)) };
};
const spellKeys = (names) => {
  const { vectors, edges, total } = cast(names);
  return [`外形${prototype.features(vectors[0]).outline}`, `紋${prototype.features(total).crest}`, `語数${names.length}`,
    ...edges.map((e, i) => `辺${i}${e.kind}${Math.floor(e.swing / 24)}`)];
};
// 威力の正解データと同じ呪文に、ゲームの言葉を1〜4語ずつ並べたものを足す
const candidates = [...json('../test/golden.json').map((g) => g.spell), ...pool.map((_, i) => pool.slice(i, i + 1 + (i % 4)))];
const spells = pickNew(new Set(), candidates, spellKeys);

const out = [
  ...soloWords.map((w) => ({ words: [w], solo: true, ...prototype.solo(vectorOf(words, w)) })),
  ...spells.map((names) => { const { vectors, edges, total } = cast(names); return { words: names, solo: false, ...prototype.spell(vectors, edges, total) }; }),
];
writeFileSync(url('../test/circle_golden.json'), `[\n${out.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);
console.log(`1語の陣 ${soloWords.length}件、呪文の陣 ${spells.length}件を書き出しました`);
