import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWords, dot, vectorOf } from '../src/core/words.ts';
import { levelOf, linkWord, relation } from '../src/core/spell.ts';
import { bondsOf, cast, chooseHand, newGame, omensOf, proceed, strongestCast, takePrize } from '../src/game/game.ts';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const world = { words, table: json('../prototype/tab.json') };
const BATTLE = json('../src/data/battle.json');
// 試作は、敵、体力、手札の上限が今と違い、名前に魔法の向きを足さない。照合では試作に合わせ、イベントは素通りする
const prototype = { ...world, words: { ...words, magic: words.magic.map(() => 0) }, battle: json('./prototype_battle.json') };
const golden = json('./game_golden.json');

/** 試作の陣の名：一番強い辺の2語を、つなぎの言葉で結ぶ。名付けは変えたので、連想の計算だけを照合する */
const oldTitle = ({ edges, associated }) => {
  if (!edges.length) return associated[0];
  const i = edges.reduce((best, e, k) => (e.swing > edges[best].swing ? k : best), 0);
  return associated[i] + linkWord(edges[i], 0) + associated[i + 1];
};
const PHASE = { fight: 'fighting', prize: 'prize', win: 'won', lose: 'lost' };
const SOURCE = { 敵そのもの: 'enemy', 敵と呪文のあいだ: 'between', 呪文が生んだ言葉: 'born' };
/** 種 seed で、並んだ順に2語を選んで始める */
const begin = (seed) => { const s = newGame(world, seed); return chooseHand(world, s, s.offers.slice(0, 2)); };
/** 途中で変えられていないかを確かめるため、奥まで凍らせる */
const freeze = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(freeze); Object.freeze(x); } return x; };

for (const g of golden) test(`種${g.seed}：試作と同じ進み方をする`, () => {
  // 始め方は試作から変えたので、試作の手札と敵から始める
  const offers = g.packs[g.pack], size = offers.length;
  const first = chooseHand({ ...prototype, battle: { ...prototype.battle, startingHand: { size } } }, { phase: 'choosing', seed: g.seed, random: g.seed, offers }, offers);
  let state = freeze({ ...first, enemies: g.enemies });
  for (const s of g.steps) {
    assert.equal(state.battle, s.battle);
    // 相性の決め方は試作から変えたので、敵が倒れるかどうかだけを試作に合わせる
    const result = cast(prototype, { ...state, hp: s.hp ? 1e9 : 1 }, s.cast);
    if (s.hp) result.state.hp = s.hp;
    // 保存して読み直しても続けられることも、同時に確かめる
    state = freeze(JSON.parse(JSON.stringify(result.state)));
    assert.equal(oldTitle(result.spell), s.title);
    assert.deepEqual([state.hp, state.castsLeft, state.phase], [s.hp, s.castsLeft, PHASE[s.phase]]);
    if (!s.prizes) continue;
    assert.deepEqual(state.prizes, s.prizes.map(([word, power, why]) => ({ word, power, source: SOURCE[why] })));
    state = freeze(proceed(prototype, freeze(takePrize(prototype, state, s.take))));
    assert.ok(!('prizes' in state) && !('trials' in state));
  }
  assert.deepEqual(state.hand.map((c) => [c.word, c.power]), g.hand);
  assert.deepEqual(state.stolen, g.stolen);
  const record = strongestCast(state.history);
  assert.ok(state.history.every((c) => c.damage <= record.damage));
});

test('同じ種なら同じ始まり、違う種なら違う始まりになる', () => {
  assert.deepEqual(newGame(world, 42), newGame(world, 42));
  assert.notDeepEqual(newGame(world, 42).offers, newGame(world, 43).offers);
});

test('最初に並ぶ6語は重ならず、共鳴か反発をする組が必ず3つ以上ある', () => {
  const { from, below, pairs } = { ...BATTLE.startingHand.partner, ...BATTLE.startingHand }, kinds = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const { offers } = newGame(world, seed);
    assert.equal(new Set(offers).size, pairs * 2);
    let good = 0;
    offers.forEach((a, i) => offers.slice(i + 1).forEach((b) => {
      const r = relation(vectorOf(words, a), vectorOf(words, b), world.table);
      if (r.kind !== 'unrelated' && r.swing >= from && r.swing < below) { good++; kinds.add(r.kind); }
    }));
    assert.ok(good >= pairs, `種${seed}：${offers}`);
  }
  assert.equal(kinds.size, 2);
});

test('最初の言葉の兆しは、関係の種類と段階だけを知らせる', () => {
  const { offers } = newGame(world, 3), bonds = bondsOf(world, offers);
  for (const a of offers) for (const b of offers) if (a !== b) {
    const r = relation(vectorOf(words, a), vectorOf(words, b), world.table);
    assert.deepEqual(bonds[a][b], { kind: r.kind, level: levelOf(r) });
  }
});

test('1戦目の敵には、どの2語を選んでも、最初の組が必ず効く', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const start = newGame(world, seed);
    start.offers.forEach((a, i) => start.offers.slice(i + 1).forEach((b) => {
      const state = chooseHand(world, start, [a, b]);
      assert.ok(['weak', 'good'].includes(omensOf(world, state).links[a][b].effect), `種${seed}：${a}と${b}`);
      assert.equal(new Set(state.enemies).size, BATTLE.hp.length);
    }));
  }
});

test('最初に並ぶ言葉は、よく使う言葉の平均より魔法の向きに近い', () => {
  const closeness = (list) => list.reduce((s, w) => s + dot(words.magic, vectorOf(words, w)), 0) / list.length;
  assert.ok(closeness(Array.from({ length: 20 }, (_, i) => newGame(world, i + 1).offers).flat()) > closeness(words.list.slice(100, 5000)) + 0.1);
});

test('どの種の言葉からも、組になる言葉を引ける', () => {
  const S = BATTLE.startingHand, { offers } = newGame({ ...world, battle: { startingHand: { ...S, pairs: BATTLE.seeds.length } } }, 1);
  assert.equal(new Set(offers).size, BATTLE.seeds.length * 2);
  assert.ok(BATTLE.seeds.every((w) => offers.includes(w)));
});

test('できない操作は断り、状態を変えない', () => {
  const start = freeze(newGame(world, 1));
  assert.throws(() => cast(world, start, ['薬']), /今はできない/);
  assert.throws(() => chooseHand(world, start, start.offers.slice(0, 1)), /2つ/);
  assert.throws(() => chooseHand(world, start, [start.offers[0], start.offers[0]]), /2つ/);
  assert.throws(() => chooseHand(world, start, [start.offers[0], '台所']), /並んでいない/);
  const hand = ['鐘', '幻想', '城', '森', '剣'];
  const state = freeze({ ...begin(1), hand: hand.map((word) => ({ word, power: 40 })) });
  assert.throws(() => chooseHand(world, state, start.offers.slice(0, 2)), /今はできない/);
  assert.throws(() => takePrize(world, state, 0), /今はできない/);
  assert.throws(() => cast(world, state, []), /1〜4語/);
  assert.throws(() => cast(world, state, hand.slice(0, 5)), /1〜4語/);
  assert.throws(() => cast(world, state, [hand[0], hand[0]]), /一度しか/);
  assert.throws(() => cast(world, state, ['手札にない言葉']), /手札にない/);
});

test('唱えるまで、状態に威力や関係の情報が入っていない', () => {
  const state = begin(1);
  assert.deepEqual(Object.keys(state).sort(), ['battle', 'castsLeft', 'enemies', 'hand', 'history', 'hp', 'lastRite', 'phase', 'random', 'seed', 'stolen']);
  assert.deepEqual(Object.keys(state.hand[0]).sort(), ['power', 'word']);
});

test('兆しは、唱えたときの関係と効き目と同じで、数字は含まない', () => {
  const names = ['鐘', '幻想', '城', '森', '剣'].slice(0, 4), state = { ...begin(1), hand: names.map((word) => ({ word, power: 40 })) };
  const { links: omens, alone } = omensOf(world, state), { spell, state: next } = cast({ ...world, battle: { hp: [1e9] } }, { ...state, hp: 1e9 }, names);
  spell.edges.forEach((e, i) => assert.deepEqual(omens[names[i]][names[i + 1]], { kind: e.kind, level: levelOf(e), effect: e.effect, times: 0 }));
  assert.equal(alone[names[0]], cast(world, state, [names[0]]).effect);
  // 唱えた後は、ぶつけた組だけ効き目が落ちる
  const later = omensOf(world, next).links, again = cast(world, next, names).spell;
  again.edges.forEach((e, i) => { assert.equal(e.rate, spell.edges[i].rate / 2); assert.equal(later[names[i + 1]][names[i]].times, 1); });
  assert.equal(later[names[0]][names[2]].times, 0);
  for (const [a, row] of Object.entries(omens)) for (const [b, omen] of Object.entries(row)) {
    assert.deepEqual(omen, omens[b][a], '順番を入れ替えても同じ');
    assert.equal(omen.level === 0, omen.kind === 'unrelated');
  }
});

test('敵と最初の言葉は、すべて語彙にある', () => {
  const missing = [...BATTLE.enemies, ...BATTLE.lastEnemies, ...BATTLE.seeds].filter((w) => !words.index.has(w));
  assert.deepEqual(missing, []);
});
