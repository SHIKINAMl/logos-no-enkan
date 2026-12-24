// 実行: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWords, vectorOf, powerOf } from '../src/words.mjs';
import { castSpell, affinity, swing } from '../src/spell.mjs';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const table = json('../prototype/tab.json');

for (const g of json('./golden.json')) {
  test(`${g.spell.join('→')} を「${g.enemy}」に唱えると試作と同じ結果`, () => {
    const cards = g.spell.map((word) => ({ word, power: powerOf(words, word) }));
    const r = castSpell(words, table, cards, vectorOf(words, g.enemy));
    assert.deepEqual(r.edges.map((e) => [e.kind, e.power]), g.edges.map((e) => [e.kind, e.power]));
    assert.equal(r.damage, g.damage);
    assert.equal(r.chant, g.chant);
    assert.equal(r.title, g.title);
  });
}
test('振り切りは0〜100、相性は0.3〜3倍に収まる', () => {
  for (let c = -1; c <= 1; c += 0.01) {
    assert.ok(swing(c, table) >= 0 && swing(c, table) <= 100);
    assert.ok(affinity(c, table) >= 0.3 - 1e-9 && affinity(c, table) <= 3 + 1e-9);
  }
});
test('同じ結びを続けると相性が下がる', () => {
  const card = (word) => ({ word, power: powerOf(words, word) });
  const cards = ['剣', '炎', '支出', '法令'].map(card);
  const first = castSpell(words, table, cards, vectorOf(words, '竜'));
  assert.ok(castSpell(words, table, cards, first.enemyAfter).affinity < first.affinity);
});
