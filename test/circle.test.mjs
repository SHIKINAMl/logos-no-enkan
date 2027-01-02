import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWords, normalize, sum, vectorOf } from '../src/core/words.ts';
import { relation } from '../src/core/spell.ts';
import { spellCircle, stanceOf, wordCircle } from '../src/circle/compose.ts';
import { flowOf, layoutKind, layoutOf, windowOf } from '../src/circle/layout.ts';
import { frame, frameKind } from '../src/circle/frame.ts';
import { decorate, tasteOf } from '../src/circle/ornament.ts';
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
const totalOf = (names) => createReader(normalize(sum(names.map((w) => vectorOf(words, w)))), words.spread);
const flowReader = (names) => createReader(flowOf(names.map((w) => vectorOf(words, w))), words.spread);
/** 座標と大きさと色を除いた、図形の形。置き場所が違っても同じになる */
const formOf = ({ step, scale, window, width, stroke, fill, ...form }) => JSON.stringify(form);
test('呪文の陣には、唱えたどの言葉の線も、そのままの形で入っている。言葉ごとに1つずつ開く', () => {
  for (const names of [['剣', '支出', '炎', '法令'], ['魔女', '呪い', '祈り'], ['童話', '海'], ['竜']]) {
    const vectors = names.map((w) => vectorOf(words, w)), edges = vectors.slice(1).map(() => ({ kind: 'unrelated', swing: 0 }));
    const { shapes, lastStep } = spellCircle(vectors, edges, words.spread);
    assert.equal(lastStep, names.length);
    names.forEach((w, step) => {
      const forms = new Set(shapes.filter((s) => s.step === step).map(formOf));
      // 陣を丸ごとか、主役の線だけが入る
      const own = new Set(wordCircle(vectors[step], words.spread).shapes.map(formOf));
      assert.ok(forms.size && [...forms].some((s) => own.has(s)), `${names}の${w}`);
    });
    assert.ok(shapes.some((s) => s.step === lastStep), '最後に全体が閉じる');
  }
});
test('布陣6種類は、どれも偏りすぎずに使われる', () => {
  const list = words.list.slice(0, 3000), count = DATA.layout.names.length, N = 1200, used = Array(count).fill(0);
  for (let i = 0; i < N; i++) used[layoutKind(flowReader(Array.from({ length: 2 + (i % 3) }, (_, k) => list[(i * 37 + k * 911) % list.length])))]++;
  assert.ok(used.every((n) => n / N > 0.4 / count && n / N < 2 / count), String(used));
});
test('境目は交わらず輪郭に収まり、外の言葉ほど大きい。内側の言葉は境目を越えて、外側の言葉と噛み合う', () => {
  const far = (p) => Math.hypot(p[0] - 200, p[1] - 200), shrink = (p) => p.map((x) => 200 + (x - 200) * 0.99);
  /** 多角形の内側か（偶奇） */
  const inside = ([x, y], p) => p.reduce((odd, [ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]; return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd; }, false);
  const loops = (segments) => segments.reduce((all, [c, p]) => { if (c === 'M') all.push([p]); else if (p) all.at(-1).push(p); return all; }, []);
  const sees = (window, p) => loops(window).filter((l) => inside(p, l)).length % 2 === 1;
  for (let kind = 0; kind < DATA.layout.names.length; kind++) for (let n = 1; n <= 4; n++) for (const w of words.list.slice(0, 25)) {
    const layout = layoutOf(n, reader(w), kind), { sizes, borders, edge } = layout, name = `${DATA.layout.names[kind]} ${n}語`;
    assert.equal(sizes.length, n);
    assert.ok(sizes.every((s, i) => s >= 0.28 && s <= 1.03 && (!i || s > sizes[i - 1])), `${name}：${sizes}`);
    if (!borders.length) continue;
    const all = edge ? [...borders, edge] : borders;
    for (let i = 1; i < all.length; i++) assert.ok(all[i - 1].every((p) => inside(shrink(p), all[i])), `${name}：境目が交わる`);
    borders.forEach((b, i) => {
      assert.ok(sizes[i] * 190 > Math.min(...b.map((p, k) => far(p.map((x, j) => (x + b[(k + 1) % b.length][j]) / 2)))), `${name}：噛み合わない`);
      // 外側の言葉は、境目の中には描かない。内側の言葉は、境目の外にも見える
      const within = [200, 200], beyond = b.map((p) => p.map((x) => 200 + (x - 200) * 1.02)).filter((p) => !edge || inside(p, edge));
      assert.ok(!sees(windowOf(layout, i + 1), within) && beyond.every((p) => sees(windowOf(layout, i), p)), name);
    });
  }
});
test('強くつながるほど、また言葉の力が育つほど、陣が複雑になる', () => {
  const lines = (names, swing, power) => spellCircle(names.map((w) => vectorOf(words, w)), Array(3).fill({ kind: swing < 60 ? 'unrelated' : 'resonance', swing }), words.spread, Array(4).fill(power)).shapes
    .reduce((n, s) => n + (s.segments?.length ?? 1), 0);
  const grow = (values, what) => {
    // 混み合わないように上限を抑えているので、変わらない段階はあってよい。減ることはなく、最後は必ず増えている
    values.slice(1).forEach((n, i) => assert.ok(n >= values[i], `${what}：${values}`));
    assert.ok(values.at(-1) > values[0] * 1.15, `${what}：${values}`);
  };
  for (const names of [['竜', '星', '海', '城'], ['鐘', '幻想', '森', '剣'], ['魔女', '呪い', '祈り', '光']]) {
    grow([30, 60, 80, 95].map((swing) => lines(names, swing, 0)), `${names}のつながり`);
    grow([0, ...DATA.ornament.powerTiers].map((power) => lines(names, 30, power)), `${names}の力`);
  }
});
test('飾りは陣に足されるだけで、もとの姿は変わらない。共鳴か反発かでも変わらない', () => {
  const vectors = ['竜', '星', '海', '城'].map((w) => vectorOf(words, w));
  const draw = (kind) => spellCircle(vectors, Array(3).fill({ kind, swing: 90 }), words.spread, Array(4).fill(200));
  assert.deepEqual(draw('resonance'), draw('repulsion'));
  for (const w of ['竜', '星', '海', '城', '魔女', '剣']) {
    const pen = createPen();
    frame(pen, reader(w));
    const bare = pen.shapes.map((x) => JSON.stringify(x));
    decorate(pen, reader(w), 7, DATA.size.frame);
    assert.ok(pen.shapes.length > bare.length);
    assert.deepEqual(pen.shapes.slice(0, bare.length).map((x) => JSON.stringify(x)), bare, w);
  }
});
test('外形16種類と構え5種類は、どれも偏りすぎずに使われる', () => {
  for (const [kindOf, count] of [[outlineKind, DATA.outline.names.length], [stanceOf, DATA.stance.names.length]]) {
    const kinds = words.list.slice(0, 3000).map((w) => kindOf(reader(w)));
    for (let k = 0; k < count; k++) { const share = kinds.filter((x) => x === k).length / kinds.length; assert.ok(share > 0.4 / count && share < 2 / count, `${k}：${share.toFixed(3)}`); }
  }
});
test('呪文の外形と布陣は、唱えた言葉すべての和で決まる。はじめの言葉が同じでも変わる', () => {
  const rest = ['星', '海', '森', '城', '炎', '剣', '祈り', '魔女', '鐘', '夜', '詩', '幻想'];
  const spells = rest.flatMap((a, i) => rest.slice(i + 1).map((b) => ['竜', a, b]));
  assert.ok(new Set(spells.map((s) => outlineKind(totalOf(s)))).size >= 6 && new Set(spells.map((s) => layoutKind(flowReader(s)))).size >= 4);
  // 並べ替えるだけでも、半分近くは布陣から変わる
  const turned = spells.filter((s) => layoutKind(flowReader(s)) !== layoutKind(flowReader([...s].reverse()))).length / spells.length;
  assert.ok(turned > 0.35, `${turned}`);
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
