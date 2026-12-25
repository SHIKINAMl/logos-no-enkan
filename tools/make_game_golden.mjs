// 試作で五番勝負を通しで遊び、操作と結果を test/game_golden.json に保存する。
// 実行: node tools/make_game_golden.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createWords, dot, vectorOf } from '../src/core/words.ts';
import { relation, swing } from '../src/core/spell.ts';
import { nextRandom } from '../src/game/random.ts';
import { startPrototype } from './game_prototype.mjs';

const url = (p) => new URL(p, import.meta.url);
const json = (p) => JSON.parse(readFileSync(url(p), 'utf8'));
const words = createWords(json('../prototype/vocab.json'), json('../prototype/power.json'));
const table = json('../prototype/tab.json');

/** 試作の相性。今の src/ とは決め方が違う */
const affinity = (cos) => (cos < 0 ? 1 + (2 * swing(cos, table)) / 100 : 1 - (0.7 * swing(cos, table)) / 100);

/** 手札のすべての並びから、一番強い4語を選ぶ */
function strongest(hand, enemy) {
  const vs = hand.map((c) => vectorOf(words, c.w)), n = hand.length;
  const edge = vs.map((a, i) => vs.map((b, j) => Math.round((relation(a, b, table).swing * (hand[i].p + hand[j].p)) / 10)));
  const end = vs.map((v) => affinity(dot(v, enemy)));
  let best = null, top = -1;
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) for (let d = 0; d < n; d++) {
    if (new Set([a, b, c, d]).size < 4) continue;
    const s = (edge[a][b] + edge[b][c] + edge[c][d]) * end[d];
    if (s > top) { top = s; best = [a, b, c, d]; }
  }
  return best.map((i) => hand[i].w);
}

/** weak を渡すと、手札の先頭から1〜4語を並べるだけの弱い唱え方をする */
async function play(seed, weak) {
  const state = { random: seed };
  const game = await startPrototype(() => nextRandom(state));
  const packs = game.$('packs').childNodes.map((b) => b.childNodes[1].textContent.split('、'));
  const pack = seed % packs.length;
  game.$('packs').childNodes[pack].onclick();
  const run = { seed, packs, pack, enemies: [...game.st.foes], steps: [] };
  for (let turn = 0; ; turn++) {
    const st = game.st, battle = st.n;
    const names = weak ? st.hand.slice(0, 1 + (turn % 4)).map((c) => c.w) : strongest(st.hand, st.ev);
    st.sel = [...names];
    await game.cast();
    const { d, t } = { d: +st.log[0].split('　')[1].replaceAll(',', ''), t: st.log[0].match(/^「(.*?)」/)[1] };
    const step = { cast: names, battle, title: t, damage: d, hp: Math.max(0, st.hp), castsLeft: st.left, marks: st.hand.map((c) => c.k), phase: st.phase };
    run.steps.push(step);
    if (st.phase === 'lose') break;
    if (st.phase !== 'prize') continue;
    game.prize();
    if (st.phase === 'win') { step.phase = 'win'; break; }
    const cards = game.$('pc').childNodes;
    step.prizes = cards.map((c) => [c.childNodes[1].textContent, +c.childNodes[2].textContent.slice(1), c.childNodes[3].textContent]);
    step.take = (seed + battle) % cards.length;
    cards[step.take].onclick();
  }
  const st = game.st;
  return { ...run, hand: st.hand.map((c) => [c.w, c.p]), stolen: st.got, strongest: { words: st.top.w, title: st.top.t, damage: st.top.d } };
}

const runs = await Promise.all([[1, false], [2, false], [3, false], [4, false], [5, false], [6, true], [7, true]].map((a) => play(...a)));
writeFileSync(url('../test/game_golden.json'), `[\n${runs.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
for (const r of runs) console.log(`種${r.seed}: ${r.steps.at(-1).battle + 1}戦目まで、${r.steps.length}回唱えて ${r.steps.at(-1).phase}`);
