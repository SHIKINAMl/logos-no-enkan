// 仕様として計算やモデルを変えたときに、test/golden.json を今の src/ の結果で作り直す。
// 実行: node tools/make_golden.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createWords, vectorOf, powerOf } from '../src/core/words.ts';
import { castSpell, chantText } from '../src/core/spell.ts';
const url = (p) => new URL(p, import.meta.url);
const json = (p) => JSON.parse(readFileSync(url(p), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const table = json('../prototype/tab.json');
const out = json('../test/golden.json').map(({ enemy, spell }) => {
  const r = castSpell(words, table, spell.map((word) => ({ word, power: powerOf(words, word) })), vectorOf(words, enemy));
  return { enemy, spell, edges: r.edges.map((e) => ({ kind: e.kind, swing: +e.swing.toFixed(3), power: e.power, rate: +e.rate.toFixed(4) })),
    affinity: +r.affinity.toFixed(4), damage: r.damage, chant: chantText(r.chant), title: r.title };
});
writeFileSync(url('../test/golden.json'), JSON.stringify(out, null, 1));
console.log(out.length, '件を書き出しました');
