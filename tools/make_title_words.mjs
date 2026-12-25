// 陣の名に使う言葉を選び、src/data/title_words.json に書き出す。語彙や rules.json の magic、titles.json を変えたら作り直す。
// common は「ありふれ度」：魔法らしい言葉のうち、その言葉に近い30語との近さの平均（千分率）。
// 病気、惨事、薬物、性の向きに近い言葉は、名前にも詠唱にも出さない。
// 実行: node tools/make_title_words.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createWords, dot, normalize, sum, vectorOf } from '../src/core/words.ts';
const url = (p) => new URL(p, import.meta.url), json = (p) => JSON.parse(readFileSync(url(p), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const RULES = json('../src/data/rules.json'), { avoid } = json('../src/data/titles.json');
const top = words.list.slice(0, RULES.nameableTop).map((word, index) => ({ word, index, v: vectorOf(words, word) }));
const magical = [...top].map((c) => ({ ...c, m: dot(c.v, words.magic) })).sort((a, b) => b.m - a.m).slice(0, 2400).filter((_, i) => i % 6 === 0);
const directions = avoid.directions.map((seeds) => normalize(sum(seeds.map((w) => vectorOf(words, w)))));
const nearness = top.map((c) => Math.max(...directions.map((d) => dot(d, c.v))));
const dropped = top.filter((c) => nearness[c.index] >= avoid.at);
function pool(pattern) {
  const kept = top.filter((c) => pattern.test(c.word) && nearness[c.index] < avoid.at);
  const common = kept.map((c) => {
    const near = magical.filter((m) => m.word !== c.word).map((m) => dot(m.v, c.v)).sort((a, b) => b - a).slice(0, 30);
    return Math.round((near.reduce((s, x) => s + x, 0) / near.length) * 1000);
  });
  return { index: kept.map((c) => c.index), common };
}
const out = { kanji: pool(/^[一-龥]{2}$/), avoid: dropped.map((c) => c.index) };
writeFileSync(url('../src/data/title_words.json'), JSON.stringify(out));
console.log(`漢字${out.kanji.index.length}語。外した${dropped.length}語（境目に近い順）：`, dropped.sort((a, b) => nearness[a.index] - nearness[b.index]).map((c) => c.word).join(' '));
