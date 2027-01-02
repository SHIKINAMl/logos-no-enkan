// ゲームに出さない言葉を選び、src/data/hidden_words.json に番号で書き出す。語彙か hidden.json を変えたら作り直す。
// 性、病名、惨事、薬物の向き（seeds の和）に近い言葉と、病名らしい終わり方（endings）の言葉と、also の言葉を外す。keep は、近くても残す言葉。
// 語彙からは消さない。消すと番号がずれ、換算表や正解データをすべて作り直すことになる。
// 実行: node tools/make_hidden_words.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createWords, dot, normalize, sum, vectorOf } from '../src/core/words.ts';
const url = (p) => new URL(p, import.meta.url), json = (p) => JSON.parse(readFileSync(url(p), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const { directions, endings, also, keep } = json('../src/data/hidden.json');
const axes = directions.map(({ seeds, at }) => ({ at, v: normalize(sum(seeds.map((w) => vectorOf(words, w)))) }));
const hidden = words.list.flatMap((w, i) => {
  if (keep.includes(w)) return [];
  const v = vectorOf(words, w);
  return also.includes(w) || endings.some((e) => w.endsWith(e)) || axes.some((a) => dot(a.v, v) >= a.at) ? [i] : [];
});
writeFileSync(url('../src/data/hidden_words.json'), JSON.stringify(hidden));
console.log(`${hidden.length}語をゲームに出さない：`, hidden.map((i) => words.list[i]).join(' '));
