import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWords, vectorOf } from '../src/core/words.ts';
import { relation } from '../src/core/spell.ts';
import { spellCircle, wordCircle } from '../src/circle/compose.ts';
import { frameKind } from '../src/circle/frame.ts';
import { tasteOf } from '../src/circle/ornament.ts';
import { createReader, outlineKind } from '../src/circle/params.ts';
import { difference } from '../tools/circle_compare.mjs';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const table = json('../prototype/tab.json');
const DATA = json('../src/data/circle.json');
const golden = json('./circle_golden.json');

const draw = (names, solo = false) => {
  const vectors = names.map((w) => vectorOf(words, w));
  if (solo) return wordCircle(vectors[0], words.spread);
  return spellCircle(vectors, vectors.slice(1).map((v, i) => relation(vectors[i], v, table)), words.spread);
};
const reader = (w) => createReader(vectorOf(words, w), words.spread);

for (const g of golden) {
  const name = g.words.join('→');
  if (g.solo) test(`「${name}」1語の陣が試作と同じ`, () => assert.equal(difference(draw(g.words, true), g), null));
  // 呪文の陣は、内側の描き方を試作から変えた。変えていない外形だけを照合する
  // 飾りは足されるだけなので、外形は先頭にそのまま残っている
  else test(`${name} の陣の外側が試作と同じ`, () => {
    const { palette, shapes, lastStep } = draw(g.words);
    const plain = spellCircle(g.words.map((w) => vectorOf(words, w)), g.words.slice(1).map(() => ({ kind: 'unrelated', swing: 0 })), words.spread).shapes.filter((s) => s.step === lastStep);
    const outside = shapes.filter((s) => s.step === lastStep).slice(0, plain.length).map((s) => ({ ...s, step: 0 }));
    assert.equal(difference({ palette, shapes: outside }, { ...g, shapes: g.shapes.slice(0, outside.length) }), null);
  });
}
test('正解データに、外形16種類と紋6種類がすべて入っている', () => {
  const solo = golden.filter((g) => g.solo).map((g) => g.words[0]);
  assert.equal(new Set(solo.map((w) => outlineKind(reader(w)))).size, DATA.outline.names.length);
  assert.equal(new Set(solo.map((w) => reader(w).pick(DATA.crest.kind))).size, DATA.crest.names.length);
  assert.equal(new Set(golden.filter((g) => !g.solo).map((g) => outlineKind(reader(g.words[0])))).size, DATA.outline.names.length);
});
test('同じ並びなら同じ陣、並べ替えると違う陣になる', () => {
  assert.deepEqual(draw(['剣', '支出', '炎', '法令']), draw(['剣', '支出', '炎', '法令']));
  assert.notDeepEqual(draw(['剣', '支出', '炎', '法令']), draw(['剣', '炎', '支出', '法令']));
});
/** 図形が中心から一番遠くまで届く距離 */
const reach = (s) => s.scale * Math.max(...(s.type === 'circle' ? [Math.hypot(s.center[0] - 200, s.center[1] - 200) + s.r]
  : s.type === 'rect' ? [Math.hypot(s.size[0], s.size[1]) / 2]
  : (s.type === 'polygon' ? s.points : s.segments.flatMap(([, ...points]) => points)).map(([x, y]) => Math.hypot(x - 200, y - 200))));
test('陣は中心から外へ、辺ごとに1段ずつ広がる', () => {
  for (const names of [['剣', '支出', '炎', '法令'], ['魔女', '呪い', '祈り'], ['童話', '海']]) {
    const { shapes, lastStep } = draw(names);
    assert.equal(lastStep, names.length);
    const reaches = Array.from({ length: lastStep + 1 }, (_, step) => Math.max(...shapes.filter((s) => s.step === step).map(reach)));
    for (let i = 1; i < reaches.length; i++) assert.ok(reaches[i] > reaches[i - 1], `${names}：${reaches}`);
  }
});
test('強くつながるほど、また言葉の力が育つほど、陣が複雑になる', () => {
  const lines = (names, swing, power) => spellCircle(names.map((w) => vectorOf(words, w)), Array(3).fill({ kind: swing < 60 ? 'unrelated' : 'resonance', swing }), words.spread, Array(4).fill(power)).shapes
    .reduce((n, s) => n + (s.segments?.length ?? 1), 0);
  const grow = (values, what) => values.slice(1).forEach((n, i) => assert.ok(n > values[i], `${what}：${values}`));
  for (const names of [['竜', '星', '海', '城'], ['鐘', '幻想', '森', '剣'], ['魔女', '呪い', '祈り', '光']]) {
    grow([30, 60, 80, 95].map((swing) => lines(names, swing, 0)), `${names}のつながり`);
    grow([0, ...DATA.ornament.powerTiers].map((power) => lines(names, 30, power)), `${names}の力`);
  }
});
test('飾りは部品に足されるだけで、部品の形は変わらない。共鳴か反発かでも変わらない', () => {
  const names = ['竜', '星', '海', '城'], vectors = names.map((w) => vectorOf(words, w));
  const draw = (kind, swing, power) => spellCircle(vectors, Array(3).fill({ kind, swing }), words.spread, Array(4).fill(power));
  const grown = new Set(draw('resonance', 97, 500).shapes.map((s) => JSON.stringify(s)));
  for (const s of draw('unrelated', 30, 0).shapes) assert.ok(grown.has(JSON.stringify(s)), '飾ると消えた部品がある');
  assert.deepEqual(draw('resonance', 90, 200), draw('repulsion', 90, 200));
});
test('骨組みは、12種類がどれも使われる', () => {
  const kinds = words.list.slice(0, 3000).map((w) => frameKind(reader(w))), count = DATA.frame.names.length;
  for (let k = 0; k < count; k++) assert.ok(kinds.filter((x) => x === k).length / kinds.length > 0.3 / count, DATA.frame.names[k]);
});
test('飾りの好みは言葉ごとに散らばり、どの飾りも使われる', () => {
  const firsts = words.list.slice(0, 3000).map((w) => tasteOf(reader(w))[0]), count = DATA.ornament.names.length;
  const shares = Array.from({ length: count }, (_, k) => firsts.filter((x) => x === k).length / firsts.length);
  assert.ok(Math.min(...shares) > 0.3 / count && Math.max(...shares) < 2.5 / count, shares.map((x) => x.toFixed(3)).join(' '));
});
test('意味が打ち消し合ってゼロになっても描ける', () => {
  const v = vectorOf(words, '竜');
  const { shapes } = spellCircle([v, v.map((x) => -x)], [{ kind: 'repulsion', swing: 100 }], words.spread);
  assert.ok(!JSON.stringify(shapes).includes('null'), '座標に数でない値がある');
});
