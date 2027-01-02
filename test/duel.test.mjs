import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deckNameOf } from '../src/core/deck.ts';
import { createWords } from '../src/core/words.ts';
import { decodeDeck, encodeDeck, openDeck } from '../src/game/deck.ts';
import { castDuel, chooseByOmens, startDuel, totalOf, verdictOf } from '../src/game/duel.ts';
import { cast } from '../src/game/game.ts';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const world = { words, table: json('../prototype/tab.json') }, DUEL = json('../src/data/duel.json');
const freeze = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(freeze); Object.freeze(x); } return x; };
const [weak, middle, strong] = DUEL.rivals.map((r) => freeze(openDeck(words, r.hand)));
const top = (side) => side.hand.slice(0, 4).map((c) => c.word);

test('デッキコードは、読み直すと同じデッキに戻る', () => {
  for (const deck of [weak, middle, strong]) {
    const code = encodeDeck(words, deck.hand);
    assert.match(code, /^[\w-]{47}$/);
    assert.deepEqual(decodeDeck(words, code), deck);
    assert.deepEqual(decodeDeck(words, ` ${code.slice(0, 20)}\n${code.slice(20)} `), deck, '途中の空白や改行は無視する');
    assert.equal(deck.name, deckNameOf(words, deck.hand));
  }
});

test('写し間違えたデッキコードは、1文字違っても断る', () => {
  const code = encodeDeck(words, strong.hand);
  for (let i = 0; i < code.length; i++) assert.throws(() => decodeDeck(words, code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1)), `${i}文字目`);
  for (const bad of ['', 'あいうえお', code.slice(0, -4), code + 'AAAA', '<script>', 'A'.repeat(48)]) assert.throws(() => decodeDeck(words, bad), Error);
});

test('正しくないデッキは断る', () => {
  const good = [{ word: '森', power: 30 }, { word: '海', power: 40 }], hidden = words.list[json('../src/data/hidden_words.json')[0]];
  assert.deepEqual(openDeck(words, good.map((c) => ({ ...c, extra: 1 }))).hand, good, '余分な値は捨てる');
  const old = good.map((c, i) => (i ? c : { ...c, word: '腫瘍' }));
  assert.deepEqual(openDeck(words, old, true).hand, old, '自分が残したデッキは、後から外した言葉があっても開ける');
  assert.throws(() => openDeck(words, old), /使えない言葉/);
  for (const bad of [null, {}, 'x', [], good.slice(0, 1), [good[0], good[0]], [good[0], null], [good[0], { word: 'ない言葉です', power: 3 }], [good[0], { word: hidden, power: 3 }],
    ...[0, -1, 1.5, 1000, '30', NaN].map((power) => [good[0], { word: '海', power }]), Array.from({ length: 9 }, (_, i) => ({ word: words.list[1000 + i], power: 30 }))])
    assert.throws(() => openDeck(words, bad), Error, JSON.stringify(bad));
});

test('対戦は、相手のデッキの名前を敵として、旅と同じ計算で唱える', () => {
  const start = freeze(startDuel(weak, strong, 7)), names = top(start.mine), { spell, state, answer, powers } = castDuel(world, start, names);
  assert.deepEqual([start.mine.enemies, start.theirs.enemies], [[strong.name], [weak.name]]);
  const same = cast(world, { ...start.mine, phase: 'fighting', hp: 1e9, castsLeft: 4 }, names);
  assert.equal(spell.damage, same.spell.damage);
  assert.deepEqual([state.mine.hand, state.theirs.hand], [weak.hand, strong.hand], '対戦では言葉は育たない');
  assert.deepEqual(powers, names.map((w) => weak.hand.find((c) => c.word === w).power));
  assert.deepEqual(state.theirs.history, [answer]);
  assert.equal(state.castsLeft, DUEL.casts - 1);
});

test('決まった回数で終わり、合計の大きい方が勝つ。同じ種なら同じ結果になる', () => {
  const play = () => {
    let state = startDuel(strong, weak, 11);
    while (state.phase === 'dueling') state = JSON.parse(JSON.stringify(castDuel(world, freeze(state), top(state.mine)).state));
    return state;
  };
  const state = play();
  assert.deepEqual(state, play());
  assert.deepEqual([state.mine.history.length, state.theirs.history.length, state.castsLeft], [DUEL.casts, DUEL.casts, 0]);
  assert.equal(verdictOf(state), totalOf(state.mine) > totalOf(state.theirs) ? 'win' : 'lose');
  assert.equal(verdictOf({ mine: state.mine, theirs: state.mine }), 'draw');
  assert.throws(() => castDuel(world, state, top(state.mine)), /もう終わって/);
});

test('自動の相手は、こちらの並びに左右されず、でたらめよりずっと強い呪文を選ぶ', () => {
  const start = startDuel(middle, strong, 3), a = castDuel(world, start, top(start.mine)), b = castDuel(world, start, top(start.mine).reverse());
  assert.deepEqual(a.answer, b.answer);
  const chosen = chooseByOmens(world, start.theirs, { random: 5 });
  assert.equal(new Set(chosen).size, 4);
  const damage = (names) => castDuel(world, startDuel(strong, middle, 1), names).spell.damage;
  const list = strong.hand.map((c) => c.word), others = list.map((_, i) => damage([0, 1, 2, 3].map((k) => list[(i + k * 3) % 8])));
  assert.ok(damage(chosen) > others.reduce((s, x) => s + x, 0) / others.length);
});

test('練習相手のデッキは、それぞれ名前が違う', () => assert.equal(new Set([weak.name, middle.name, strong.name]).size, 3));
