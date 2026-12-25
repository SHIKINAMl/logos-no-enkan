import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWords, dot, powerOf, vectorOf } from '../src/core/words.ts';
import { blend, cross, rotate } from '../src/core/transform.ts';
import { relation } from '../src/core/spell.ts';
import { TRIES, bornFrom, describeEvent, drawEvent, inheritedPower } from '../src/game/events.ts';
import { chooseHand, chooseTrial, newGame, proceed, takePrize, tryEvent } from '../src/game/game.ts';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const world = { words, table: json('../prototype/tab.json') };
const BATTLE = json('../src/data/battle.json'), EVENTS = json('../src/data/events.json'), RITES = Object.keys(EVENTS.rites);
const v = (w) => vectorOf(words, w);
const close = (a, b, e = 1e-5) => assert.ok(Math.abs(a - b) < e, `${a} と ${b}`);
const card = (word) => ({ word, power: powerOf(words, word) });
const KITCHEN = ['台所', 'エアコン', 'フライパン', '洗濯', '置き場', '売り上げ', 'シート', '上映', '病院', '学校', '先生', '灯台'].map(card);
const born = (event, names) => bornFrom(words, names.map(card), { event, words: names }).word;

/** 1戦目に勝った直後の状態 */
const start = newGame(world, 1);
const won = (size) => ({ ...chooseHand(world, start, start.offers.slice(0, 2)), hand: KITCHEN.slice(0, size), phase: 'prize', hp: 0, prizes: [{ word: 'アイロン', power: 107, source: 'between' }] });
const atEvent = (event, size) => ({ ...takePrize(world, won(size), null), event });

test('回転は、言葉の長さと、言葉同士の角度を変えない', () => {
  const [a, b] = [v('竜'), v('海')], f = (x) => rotate(x, 60);
  close(dot(f(a), f(b)), dot(a, b)); close(dot(f(a), f(a)), 1); close(dot(f(a), a), 0.5);
});
test('外積は材料のどちらとも直交し、順番を入れ替えると正反対になる', () => {
  const [a, b] = [v('城'), v('星')], c = cross(a, b);
  close(dot(c, a), 0); close(dot(c, b), 0);
  assert.deepEqual([...cross(b, a)].map((x) => x + 0), [...c].map((x) => 0 - x));
});
test('計算の結果に一番近い言葉が生まれる', () => {
  assert.equal(born('subtract', ['灯台', '海']), '鉄塔');
  assert.equal(born('blend', ['灯台', '海']), '海岸');
  assert.notEqual(born('cross', ['城', '星']), born('cross', ['星', '城']));
});
test('反転の秘儀で生まれる言葉は、材料の和と反発する', () => {
  for (const pair of [['竜', '城'], ['台所', '洗濯'], ['星', '月']]) {
    const w = born('invert', pair);
    assert.equal(relation(blend(v(pair[0]), v(pair[1])).map((x) => x / 2), v(w), world.table).cos < 0, true, `${pair}と${w}`);
  }
});
test('どの儀式も、手札にない言葉を生み、同じ入力なら同じ結果になる', () => {
  for (const event of RITES) {
    const choice = { event, words: KITCHEN.slice(0, describeEvent(event).roles.length).map((c) => c.word) }, found = bornFrom(words, KITCHEN, choice);
    assert.ok(!KITCHEN.some((k) => k.word === found.word));
    assert.deepEqual(found, bornFrom(words, KITCHEN, choice));
    assert.ok(describeEvent(event).name && describeEvent(event).text);
  }
});
test('生まれた言葉は材料の力を受け継いで強くなり、もとの力より低くはならない', () => {
  const at = (...powers) => inheritedPower(words, '竜', powers.map((power) => ({ word: '城', power })));
  assert.equal(at(100, 200), Math.round(150 * EVENTS.inherit.rate));
  assert.equal(at(1, 1), powerOf(words, '竜'));
  assert.equal(at(5000, 5000), EVENTS.inherit.max);
});
test('儀式は1つに決まる。材料が足りないものと、直前と同じものは出ない', () => {
  const seen = (size, last) => new Set(Array.from({ length: 200 }, (_, seed) => drawEvent({ random: seed }, size, last)));
  assert.deepEqual([...seen(2, null)].sort(), RITES.filter((id) => describeEvent(id).roles.length <= 2).sort());
  assert.deepEqual([...seen(3, null)].sort(), [...RITES].sort());
  for (const last of RITES) assert.ok(!seen(3, last).has(last));
  const state = takePrize(world, won(4), null);
  assert.equal(proceed(world, state).lastRite, state.event);
});
test('倒して1つ、儀式で1つ増え、材料は残る', () => {
  const state = { ...takePrize(world, won(2), 0), event: 'blend' };
  assert.deepEqual(state.hand.map((c) => c.word), ['台所', 'エアコン', 'アイロン']);
  const tried = tryEvent(world, tryEvent(world, state, ['台所', 'アイロン']), ['エアコン', 'アイロン']);
  assert.deepEqual(tried.hand, state.hand, '試しただけでは手札は変わらない');
  const changed = chooseTrial(world, tried, 1);
  assert.deepEqual(changed.hand, [...state.hand, tried.trials[1].born]);
  const next = proceed(world, JSON.parse(JSON.stringify(changed)));
  assert.deepEqual([next.phase, next.battle, next.hp, next.hand.length], ['fighting', 1, BATTLE.hp[1], 4]);
  assert.ok(!('trial' in next) && !('trials' in next) && !('event' in next));
});
test('奪わず、儀式もせずに進める', () => {
  const next = proceed(world, takePrize(world, won(3), null));
  assert.deepEqual([next.phase, next.hand.length], ['fighting', 3]);
});
test('手札が上限のときは、1語手放さないと増やせない', () => {
  const full = won(BATTLE.handLimit);
  assert.equal(full.hand.length, BATTLE.handLimit);
  assert.throws(() => takePrize(world, full, 0), new RegExp(`${BATTLE.handLimit}語まで`));
  assert.throws(() => takePrize(world, full, 0, '手札にない言葉'), /手札にない/);
  const swapped = takePrize(world, full, 0, '台所');
  assert.ok(swapped.hand.length === BATTLE.handLimit && !swapped.hand.some((c) => c.word === '台所') && swapped.hand.at(-1).word === 'アイロン');
  const rite = tryEvent(world, atEvent('blend', BATTLE.handLimit), ['台所', '洗濯']);
  assert.throws(() => chooseTrial(world, rite, 0), new RegExp(`${BATTLE.handLimit}語まで`));
  const changed = chooseTrial(world, rite, 0, '台所');
  assert.ok(changed.hand.length === BATTLE.handLimit && !changed.hand.some((c) => c.word === '台所'));
});
test('順番を入れ替えても結果が同じ儀だけ、入れ替えを同じ組み合わせとみなす', () => {
  for (const event of RITES) {
    const { roles, ordered } = describeEvent(event), state = atEvent(event, 8);
    if (roles.length > 2) continue;
    const [a, b] = ['台所', '病院'].map((w) => (state.hand.some((c) => c.word === w) ? w : 'エアコン'));
    const once = tryEvent(world, state, [a, b]), other = bornFrom(words, state.hand, { event, words: [b, a] });
    if (ordered) assert.equal(tryEvent(world, once, [b, a]).trials.length, 2);
    else { assert.throws(() => tryEvent(world, once, [b, a]), /もう試しました/); assert.deepEqual(other, once.trials[0].born); }
  }
});
test('試せるのは決まった回数まで。できない組み合わせは断る', () => {
  const state = atEvent('blend', 6), names = state.hand.map((c) => c.word);
  assert.throws(() => tryEvent(world, state, ['台所']), /2つ/);
  assert.throws(() => tryEvent(world, state, ['台所', '台所']), /一度しか/);
  assert.throws(() => tryEvent(world, state, ['台所', '竜']), /手札にない/);
  assert.throws(() => chooseTrial(world, state, 0), /試していません/);
  let tried = state;
  for (let i = 0; i < TRIES; i++) tried = tryEvent(world, tried, [names[i], names[i + 1]]);
  assert.throws(() => tryEvent(world, tryEvent(world, state, names.slice(0, 2)), names.slice(0, 2)), /もう試しました/);
  assert.throws(() => tryEvent(world, tried, ['台所', '洗濯']), /回まで/);
  assert.equal(proceed(world, tried).hand.length, 6, '試した後でも、迎えずに進める');
});
