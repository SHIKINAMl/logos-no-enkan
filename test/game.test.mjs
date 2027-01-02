import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWords, dot, nearestMany, powerOf, vectorOf } from '../src/core/words.ts';
import { effectOf, levelOf, relation } from '../src/core/spell.ts';
import { deckNameOf } from '../src/core/deck.ts';
import { drawPaths, reachOf, systemOf } from '../src/game/paths.ts';
import { bondsOf, cast, chooseHand, choosePath, newGame, omensOf, pathOmensOf, proceed, strongestCast, takePrize } from '../src/game/game.ts';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const world = { words, table: json('../prototype/tab.json') };
const BATTLE = json('../src/data/battle.json');
// 試作は、敵、体力、手札の上限が今と違い、名前に魔法の向きを足さない。照合では試作に合わせ、イベントは素通りする
const prototype = { ...world, words: { ...words, magic: words.magic.map(() => 0) }, battle: json('./prototype_battle.json') };
const RULES = json('../src/data/rules.json');
const ENEMIES = Object.values(BATTLE.enemies).flat();
const golden = json('./game_golden.json');

const PHASE = { fight: 'fighting', prize: 'prize', win: 'won', lose: 'lost' };
/** 種 seed で、並んだ順に2語を選んで始める */
const begin = (seed) => { const s = newGame(world, seed); return choosePath(world, chooseHand(world, s, s.offers.slice(0, 2)), 0); };
/** 途中で変えられていないかを確かめるため、奥まで凍らせる */
const freeze = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(freeze); Object.freeze(x); } return x; };

for (const g of golden) test(`種${g.seed}：試作と同じ進み方をする`, () => {
  // 始め方は試作から変えたので、試作の手札と敵から始める
  const offers = g.packs[g.pack], size = offers.length;
  const first = choosePath(prototype, chooseHand({ ...prototype, battle: { ...prototype.battle, startingHand: { size } } }, { phase: 'choosing', seed: g.seed, random: g.seed, offers }, offers), 0);
  // 力の決め方も試作から変えたので、試作の力で始める
  let state = freeze({ ...first, hand: offers.map((word) => ({ word, power: powerOf(words, word) })), enemies: g.enemies });
  for (const s of g.steps) {
    assert.equal(state.battle, s.battle);
    // 相性の決め方は試作から変えたので、敵が倒れるかどうかだけを試作に合わせる
    const result = cast(prototype, { ...state, hp: s.hp ? 1e9 : 1 }, s.cast);
    if (s.hp) result.state.hp = s.hp;
    // 保存して読み直しても続けられることも、同時に確かめる
    state = freeze(JSON.parse(JSON.stringify(result.state)));
    assert.deepEqual([state.hp, state.castsLeft, state.phase], [s.hp, s.castsLeft, PHASE[s.phase]]);
    if (!s.prizes) continue;
    // 奪う候補の選び方も試作から変えたので、試作の候補に差し替えて続ける
    const prizes = s.prizes.map(([word, power]) => ({ word, power, source: 'enemy' }));
    // 敵の並べ方も試作から変えたので、道を1つ選んだうえで、試作の敵に戻す
    const path = proceed(prototype, freeze(takePrize(prototype, { ...state, enemies: g.enemies.slice(0, s.battle + 1), prizes }, s.take)));
    state = freeze({ ...choosePath(prototype, path, 0), enemies: g.enemies });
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

test('1戦目に並ぶ敵には、どの2語を選んでも、最初の組が必ず効く', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const start = newGame(world, seed);
    start.offers.forEach((a, i) => start.offers.slice(i + 1).forEach((b) => {
      const road = chooseHand(world, start, [a, b]);
      assert.equal(new Set(road.paths).size, BATTLE.paths);
      road.paths.forEach((_, i) => {
        const state = choosePath(world, road, i);
        assert.deepEqual(state.enemies, [road.paths[i]]);
        assert.ok(['weak', 'good'].includes(omensOf(world, state).links[a][b].effect), `種${seed}：${a}と${b}`);
      });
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
  again.edges.forEach((e, i) => { assert.equal(e.rate, spell.edges[i].rate * RULES.affinity.worn); assert.equal(later[names[i + 1]][names[i]].times, 1); });
  assert.equal(later[names[0]][names[2]].times, 0);
  for (const [a, row] of Object.entries(omens)) for (const [b, omen] of Object.entries(row)) {
    assert.deepEqual(omen, omens[b][a], '順番を入れ替えても同じ');
    assert.equal(omen.level === 0, omen.kind === 'unrelated');
  }
});

test('敵と最初の言葉は、すべて語彙にある', () => {
  const missing = [...ENEMIES, ...BATTLE.lastEnemies, ...BATTLE.seeds].filter((w) => !words.index.has(w));
  assert.deepEqual(missing, []);
  assert.equal(new Set(ENEMIES).size, ENEMIES.length, '2つの系統に入る敵はいない');
});

test('奪う候補は、敵と、敵に共鳴する言葉と、敵に反発する言葉。唱えた言葉ととても近いものは出ない', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const start = begin(seed), names = start.hand.map((c) => c.word), enemy = start.enemies[0], foe = vectorOf(words, enemy);
    const { state } = cast(world, { ...start, hp: 1 }, names);
    assert.deepEqual(cast(world, { ...start, hp: 1 }, names).state, state, '同じ状態からは同じ候補');
    assert.deepEqual(state.prizes.map((p) => p.source), ['enemy', 'kin', 'shadow']);
    const [self, kin, shadow] = state.prizes, to = (w) => relation(foe, vectorOf(words, w), world.table);
    assert.equal(self.word, enemy);
    assert.ok(self.power === kin.power && kin.power === shadow.power, '3つの候補の力は同じ');
    assert.equal(to(kin.word).kind, 'resonance');
    assert.equal(to(shadow.word).kind, 'repulsion');
    for (const { word } of [kin, shadow]) for (const w of names) {
      const r = relation(vectorOf(words, w), vectorOf(words, word), world.table);
      assert.ok(r.kind !== 'resonance' || levelOf(r) < 3, `${w}と${word}`);
    }
  }
});

test('奪う言葉の力は、戦いの後の手札の平均から決まり、何戦目かにはよらない', () => {
  const start = begin(3), names = start.hand.map((c) => c.word);
  const even = { ...world, battle: { hp: BATTLE.hp.map(() => 5000) } };
  const prize = (power, battle = 0) => cast(even, { ...start, battle, hand: names.map((word) => ({ word, power })), enemies: Array(9).fill(start.enemies[0]), hp: 1 }, names).state;
  for (const power of [30, 120, 400]) {
    const state = prize(power), average = state.hand.reduce((s, c) => s + c.power, 0) / state.hand.length;
    assert.ok(state.prizes.every((p) => p.power === Math.round(average * BATTLE.power.prize)));
    assert.equal(prize(power, 8).prizes[0].power, state.prizes[0].power);
  }
  assert.equal(prize(BATTLE.power.max).prizes[0].power, BATTLE.power.max);
});
test('唱えた言葉は、敵の生命を大きく削るほどよく育つ。唱えた威力には、育つ前の力を使う', () => {
  const start = begin(1), rate = BATTLE.power.grow, hand = ['森', '海', '星', '夜', '台所'].map((word) => ({ word, power: 100 })), names = ['森', '海', '星', '夜'];
  const at = (max, cards = hand) => cast({ ...world, battle: { hp: [max] } }, freeze({ ...start, hand: cards, hp: max }), names);
  const { damage } = at(1e9).spell;
  const risen = [0.5, 1, 2, 4, 100].map((times) => {
    const { spell, grown, powers, state } = at(damage * times), to = Math.round(100 * (1 + rate * Math.min(1, 1 / times)));
    assert.deepEqual([spell.damage, powers], [damage, [100, 100, 100, 100]]);
    assert.deepEqual(state.hand.map((c) => c.power), [to, to, to, to, 100], '唱えなかった言葉は育たない');
    assert.deepEqual(grown, to > 100 ? names.map((word) => ({ word, from: 100, to })) : []);
    return to;
  });
  assert.ok(risen[0] === risen[1] && risen[1] > risen[2] && risen[2] > risen[3] && risen[3] > risen[4], `${risen}`);
  // 1回で倒しても、何回かに分けても、育つ合計はほとんど変わらない
  assert.ok(Math.abs((1 + rate / 4) ** 4 - (1 + rate)) < 0.05);
  const most = at(damage, hand.map((c) => ({ ...c, power: BATTLE.power.max })));
  assert.ok(most.state.hand.every((c) => c.power === BATTLE.power.max) && !most.grown.length, '上限は超えない');
});

test('出さないと決めた言葉は、最初の候補にも、奪う候補にも、儀式にも出ない', () => {
  const HIDDEN = JSON.parse(readFileSync(new URL('../src/data/hidden_words.json', import.meta.url), 'utf8')).map((i) => words.list[i]);
  assert.ok(HIDDEN.includes('癩病') && HIDDEN.includes('コカイン'));
  for (const w of ['自閉症', '鬱病', '白血病', '腫瘍', '中耳炎']) assert.ok(HIDDEN.includes(w), w);
  for (const w of ['臆病', '火炎', '陽炎', '炎', '血', '死']) assert.ok(!HIDDEN.includes(w), w);
  for (const w of [...ENEMIES, ...BATTLE.lastEnemies, ...BATTLE.seeds]) assert.ok(!HIDDEN.includes(w), w);
  const near = HIDDEN.slice(0, 40).flatMap((w) => nearestMany(words, vectorOf(words, w), 5, () => true));
  assert.ok(near.every((w) => !HIDDEN.includes(w)));
});

test('道には別々の系統の敵が並ぶ。直前の系統は出ず、すべての系統に会うまで同じ系統とは戦わない', () => {
  const systems = BATTLE.enemies, names = Object.keys(systems), seen = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const random = { random: seed }, fought = [];
    for (let battle = 0; battle < BATTLE.hp.length - 1; battle++) {
      const paths = drawPaths(random, systems, ENEMIES, fought, 2), kinds = paths.map((e) => systemOf(systems, e));
      assert.notEqual(kinds[0], kinds[1]);
      assert.ok(paths.every((e) => !fought.includes(e)));
      if (battle) assert.ok(!kinds.includes(systemOf(systems, fought.at(-1))));
      // 残りが1つになるまでは、まだ戦っていない系統だけが並ぶ
      if (battle < names.length - 1) assert.ok(kinds.every((k) => !fought.some((e) => systemOf(systems, e) === k)));
      paths.forEach((e) => seen.add(e));
      fought.push(paths[seed % 2]);
    }
  }
  assert.equal(seen.size, ENEMIES.length, 'どの敵にも会える');
});

test('1周を通して、道を選んで進み、最後の戦いには最後の敵が並ぶ', () => {
  let state = begin(5);
  for (let battle = 0; battle < BATTLE.hp.length - 1; battle++) {
    assert.deepEqual([state.battle, state.hp, state.castsLeft, state.enemies.length], [battle, BATTLE.hp[battle], BATTLE.castsPerBattle, battle + 1]);
    const { state: prize } = cast(world, { ...state, hp: 1 }, state.hand.slice(0, 2).map((c) => c.word));
    const road = freeze(proceed(world, takePrize(world, prize, null)));
    assert.equal(road.phase, 'path');
    assert.deepEqual(road, proceed(world, takePrize(world, prize, null)), '同じ状態からは同じ道');
    assert.ok(road.paths.every((e) => !state.enemies.includes(e) && !road.hand.some((c) => c.word === e)));
    assert.equal(road.paths.every((e) => BATTLE.lastEnemies.includes(e)), battle === BATTLE.hp.length - 2);
    assert.throws(() => choosePath(world, road, 2), /その道はありません/);
    assert.throws(() => cast(world, road, [road.hand[0].word]), /今はできない/);
    state = choosePath(world, road, battle % 2);
    assert.ok(!('paths' in state));
  }
  assert.equal(cast(world, { ...state, hp: 1 }, state.hand.map((c) => c.word)).state.phase, 'won');
});

test('道の兆しは、手札で一番強い並びの効き目を、段階だけで知らせる', () => {
  const hand = ['森', '海', '星', '夜', '剣'].map((word, i) => ({ word, power: 30 + 10 * i })), paths = ['吹雪', '契約'];
  const orders = hand.flatMap((a) => hand.flatMap((b) => hand.flatMap((c) => hand.map((d) => [a, b, c, d])))).filter((o) => new Set(o).size === 4);
  const omens = pathOmensOf(world, { hand, paths });
  paths.forEach((enemy, i) => {
    const spells = orders.map((o) => cast({ ...world, battle: { hp: [1e9] } }, { ...begin(1), hand, enemies: [enemy], hp: 1e9 }, o.map((c) => c.word)).spell);
    const reach = Math.max(...spells.map((s) => s.damage)) / Math.max(...spells.map((s) => s.base));
    assert.ok(Math.abs(reach - reachOf(words, world.table, hand, enemy, 4)) < 0.01);
    assert.equal(omens[i], effectOf(reachOf(words, world.table, hand, enemy, 4)));
  });
});

test('デッキの名前は、力で重みを付けた和に一番近い、手札にない言葉', () => {
  const deck = (...cards) => cards.map(([word, power]) => ({ word, power }));
  const hand = deck(['冥府', 300], ['迷宮', 293], ['冥界', 255], ['車止め', 249], ['叢書', 208], ['使者', 203], ['悪魔', 197], ['死神', 197]);
  assert.equal(deckNameOf(words, hand), '邪神');
  assert.equal(deckNameOf(words, [...hand].reverse()), '邪神', '並び順によらない');
  assert.ok(!hand.some((c) => c.word === deckNameOf(words, hand)));
  assert.notEqual(deckNameOf(words, deck(['海', 300], ['剣', 30])), deckNameOf(words, deck(['海', 30], ['剣', 300])), '強い言葉ほど、名前に響く');
});
