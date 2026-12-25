import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWords, dot, normalize, powerOf, sum, vectorOf } from '../src/core/words.ts';
import { castSpell } from '../src/core/spell.ts';
import { formOf } from '../src/core/title.ts';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const table = json('../prototype/tab.json'), TITLES = json('../src/data/titles.json'), POOL = json('../src/data/title_words.json');
const cast = (list) => castSpell(words, table, list.map((word) => ({ word, power: powerOf(words, word) })), vectorOf(words, '竜'));

test('関係の並び方で、名前の形が決まる', () => {
  const R = 'resonance', P = 'repulsion', U = 'unrelated';
  const cases = [[[R], 'resonance'], [[R, R, R], 'resonance'], [[P], 'repulsion'], [[P, P, U], 'repulsion'], [[R, R, P], 'falling'], [[P, U, R], 'rising'], [[R, P, R], 'mixed'], [[U], 'unrelated'], [[R, U], 'unrelated'], [[U, U, P], 'unrelated']];
  for (const [kinds, form] of cases) assert.equal(formOf(kinds, false), form, kinds.join());
  assert.equal(formOf([R, R, R], true), 'closed');
  assert.equal(formOf([R, P], true), 'falling', '輪が閉じていても、反発があれば円環にしない');
});
test('名前には、唱えた言葉と同じ字を使わない', () => {
  for (const list of [['炎'], ['夢', '海'], ['荒野', '砂漠', '狼', '草原'], ['ドラゴン', '炎', '嵐']]) {
    const { title } = cast(list), used = new Set(list.join(''));
    assert.ok(![...title].some((c) => used.has(c)), `${list}：${title}`);
  }
});
test('名前に使う言葉の一覧は、今の語彙と合い、病気や惨事や薬物や性の言葉を含まない', () => {
  const directions = TITLES.avoid.directions.map((d) => normalize(sum(d.map((w) => vectorOf(words, w)))));
  const usable = new Set(POOL.kanji.index.map((i) => words.list[i]));
  for (const w of ['アクメ', '悶絶', 'コレラ', 'サリン', 'ヘロイン']) assert.ok(words.index.has(w) && !usable.has(w) && !words.nameable.includes(words.index.get(w)), w);
  const { index, common } = POOL.kanji;
  assert.equal(index.length, common.length);
  for (const i of index) {
    assert.match(words.list[i], /^[一-龥]{2}$/);
    const v = vectorOf(words, words.list[i]);
    assert.ok(directions.every((d) => dot(d, v) < TITLES.avoid.at), words.list[i]);
  }
});
