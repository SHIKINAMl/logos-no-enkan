// 実行: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWords, vectorOf, powerOf } from '../src/core/words.ts';
import { castSpell, affinity, swing } from '../src/core/spell.ts';
import RULES from '../src/data/rules.json' with { type: 'json' };

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const table = json('../prototype/tab.json');

for (const g of json('./golden.json')) {
  test(`${g.spell.join('→')} を「${g.enemy}」に唱えると正解データと同じ結果`, () => {
    const cards = g.spell.map((word) => ({ word, power: powerOf(words, word) }));
    const r = castSpell(words, table, cards, vectorOf(words, g.enemy));
    assert.deepEqual(r.edges.map((e) => [e.kind, e.power]), g.edges.map((e) => [e.kind, e.power]));
    r.edges.forEach((e, i) => assert.ok(Math.abs(e.rate - g.edges[i].rate) < 1e-3));
    assert.equal(r.damage, g.damage);
    assert.equal(r.chant, g.chant);
    assert.equal(r.title, g.title);
  });
}
test('振り切りは0〜100に収まる', () => {
  for (let c = -1; c <= 1; c += 0.01) assert.ok(swing(c, table) >= 0 && swing(c, table) <= 100);
});
test('相性は0.4〜3倍で、とても近くても正反対でも高く、無関係なら低い', () => {
  const enemy = vectorOf(words, '竜'), opposite = enemy.map((x) => -x);
  assert.ok(affinity([enemy], enemy, table) > 2.9 && affinity([opposite], enemy, table) > 2.9);
  assert.equal(affinity([enemy, opposite], enemy, table), RULES.affinity.min, '打ち消し合うと効かない');
  for (const w of words.list.slice(0, 500)) {
    const rate = affinity([vectorOf(words, w)], enemy, table);
    assert.ok(rate >= 0.4 - 1e-9 && rate <= 3 + 1e-9);
  }
});
const cards = ['剣', '炎', '支出', '法令'].map((word) => ({ word, power: powerOf(words, word) }));
test('威力は、辺の威力に、その2語の和と敵の相性を掛けて足したもの', () => {
  const enemy = vectorOf(words, '竜'), r = castSpell(words, table, cards, enemy);
  r.edges.forEach((e, i) => assert.equal(e.rate, affinity([r.vectors[i], r.vectors[i + 1]], enemy, table)));
  assert.equal(r.damage, Math.round(r.edges.reduce((s, e) => s + e.power * e.rate, 0)));
});
test('一度ぶつけた組だけ、相性が半分になる', () => {
  const enemy = vectorOf(words, '竜'), first = castSpell(words, table, cards, enemy);
  const again = castSpell(words, table, cards, enemy, (a, b) => (a === '剣' && b === '炎' ? 1 : 0));
  assert.deepEqual(again.edges.map((e) => e.rate), first.edges.map((e, i) => (i ? e.rate : e.rate / 2)));
});
