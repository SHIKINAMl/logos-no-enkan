import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWords, normalize, sum, vectorOf } from '../src/core/words.ts';
import { relation } from '../src/core/spell.ts';
import { spellCircle, stanceOf, wordCircle } from '../src/circle/compose.ts';
import { frameKind } from '../src/circle/frame.ts';
import { tasteOf } from '../src/circle/ornament.ts';
import { crest } from '../src/circle/crest.ts';
import { innerScale, outline } from '../src/circle/outline.ts';
import { createReader, outlineKind, paletteOf } from '../src/circle/params.ts';
import { rays } from '../src/circle/rays.ts';
import { runeRing } from '../src/circle/rune.ts';
import { createPen } from '../src/circle/shapes.ts';
import { lattice, marks } from '../src/circle/solo.ts';
import { difference } from '../tools/circle_compare.mjs';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const table = json('../prototype/tab.json');
const DATA = json('../src/data/circle.json');
const golden = json('./circle_golden.json');

const draw = (names) => {
  const vectors = names.map((w) => vectorOf(words, w));
  return spellCircle(vectors, vectors.slice(1).map((v, i) => relation(vectors[i], v, table)), words.spread);
};
const reader = (w) => createReader(vectorOf(words, w), words.spread);

/** 試作での外形の決め方。4つの次元の符号を使う */
const oldKind = (r) => [0, 1, 2, 3].reduce((n, dim, i) => n + (r.v[dim] > 0 ? 1 << i : 0), 0);
/** 試作の、1語の陣の組み立て。いまは構えに応じて大きさと有る無しを変えるが、部品そのものの形は変えていない */
function oldCircle(w) {
  const r = reader(w), kind = oldKind(r), outer = createPen(), pen = createPen(0, innerScale(kind)), middle = [200, 200];
  outline(outer, r, kind);
  lattice(pen, r);
  rays(pen, r);
  pen.circle(middle, 110, 'main', 0.4);
  crest(pen, r);
  marks(pen, r);
  pen.circle(middle, 145, 'sub', 1);
  pen.circle(middle, 121, 'sub', 0.8);
  runeRing(pen, [r.v], r, DATA.runes.soloCount, 133);
  return { palette: paletteOf(r), lastStep: 0, shapes: [...outer.shapes, ...pen.shapes] };
}
for (const g of golden.filter((x) => x.solo)) test(`「${g.words[0]}」の陣の部品が試作と同じ`, () => assert.equal(difference(oldCircle(g.words[0]), g), null));

test('正解データに、外形16種類と紋6種類がすべて入っている', () => {
  const solo = golden.filter((g) => g.solo).map((g) => g.words[0]);
  assert.equal(new Set(solo.map((w) => oldKind(reader(w)))).size, DATA.outline.names.length);
  assert.equal(new Set(solo.map((w) => reader(w).pick(DATA.crest.kind))).size, DATA.crest.names.length);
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
test('外形16種類と構え5種類は、どれも偏りすぎずに使われる', () => {
  for (const [kindOf, count] of [[outlineKind, DATA.outline.names.length], [stanceOf, DATA.stance.names.length]]) {
    const kinds = words.list.slice(0, 3000).map((w) => kindOf(reader(w)));
    for (let k = 0; k < count; k++) { const share = kinds.filter((x) => x === k).length / kinds.length; assert.ok(share > 0.4 / count && share < 2 / count, `${k}：${share.toFixed(3)}`); }
  }
});
test('呪文の外形と構えは、唱えた言葉すべての和で決まる。はじめの言葉が同じでも変わる', () => {
  const rest = ['星', '海', '森', '城', '炎', '剣', '祈り', '魔女', '鐘', '夜', '詩', '幻想'];
  const spells = rest.flatMap((a, i) => rest.slice(i + 1).map((b) => createReader(normalize(sum(['竜', a, b].map((w) => vectorOf(words, w)))), words.spread)));
  assert.ok(new Set(spells.map(outlineKind)).size >= 6 && new Set(spells.map(stanceOf)).size >= 4);
});
test('どの言葉の陣も、枠から大きくはみ出さず、座標が数になっている', () => {
  for (const w of words.list.slice(0, 600)) for (const s of wordCircle(vectorOf(words, w), words.spread).shapes.filter((x) => x.type !== 'path' || x.segments.length)) {
    const spots = s.type === 'circle' ? [-s.r, s.r].map((r) => s.center.map((x) => x + r)) : s.type === 'rect' ? [s.at, s.at.map((x, i) => x + s.size[i])] : s.type === 'polygon' ? s.points : s.segments.flatMap(([, ...points]) => points);
    const far = s.scale * Math.max(...spots.flat().map((x) => Math.abs(x - 200)));
    // 曲線は制御点で測るので、実際の絵より少し大きく出る
    assert.ok(Number.isFinite(far) && far < 230, `${w}：${far}`);
  }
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
