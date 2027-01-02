// 自動プレイで勝率と偏りを測る。実行: node tools/autoplay.mjs [1つの条件で遊ぶ回数] [--hp=戦いの数だけの体力]… [--only=条件,条件]
// --hp を何度か書くと、敵の体力を変えて比べられる。例: --hp=500,1500,3500,…
// 同じ種と同じ条件なら、いつも同じ結果になる。
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createWords, vectorOf } from '../src/core/words.ts';
import { affinity, effectOf, levelOf, relation } from '../src/core/spell.ts';
import { TRIES, describeEvent, sameMaterials } from '../src/game/events.ts';
import BATTLE from '../src/data/battle.json' with { type: 'json' };
import { bondsOf, cast, chooseHand, choosePath, pathOmensOf, chooseTrial, handLimitOf, newGame, proceed, takePrize, timesOf, tryEvent } from '../src/game/game.ts';
import { nextRandom } from '../src/game/random.ts';

/**
 * sees: 'tier' は、画面の兆しのとおり、関係と効き目を段階で知る。'links' は、関係だけを段階で知る。
 * noise は、兆しで分からないものの読み違えの大きさ。
 * tries は、1回の詠唱で見比べる並びの数（なければすべて）。人はすべてを試さないので、少ないほど人に近い
 */
export const PLAYERS = {
  でたらめ: { blind: true, events: 'random' },
  人なみ: { noise: 30, sees: 'tier', events: 'random' },
  最善: { noise: 0, events: 'random' },
  '人なみ・兆しを見ない': { noise: 30, events: 'random' },
  '人なみ・関係の兆しだけ': { noise: 30, sees: 'links', events: 'random' },
  '人なみ・100通り試す': { noise: 30, sees: 'tier', tries: 100, events: 'random' },
  // 道の兆しを見ずに、敵を無作為に選ぶ
  '人なみ・道は無作為': { noise: 30, sees: 'tier', tries: 100, events: 'random', onePath: true },
  '人なみ・30通り試す': { noise: 30, sees: 'tier', tries: 30, events: 'random' },
  '人なみ・共鳴だけ狙う': { noise: 30, sees: 'tier', only: 'resonance', events: 'random' },
  '人なみ・反発だけ狙う': { noise: 30, sees: 'tier', only: 'repulsion', events: 'random' },
  '人なみ・儀式は素通り': { noise: 30, sees: 'tier', events: 'skip' },
  // 奪う候補から、手札と一番強く共鳴するものを選び続ける。これが飛び抜けて勝つなら、似た言葉を集めやすすぎる
  '人なみ・似たものを集める': { noise: 30, sees: 'tier', tries: 100, events: 'random', collects: 'near' },
  // 戦いのはじめに選んだ並びを、最後まで唱え続ける。これが人なみより勝つなら、慣れが弱すぎる
  '人なみ・同じ並びを連発': { noise: 30, sees: 'tier', tries: 100, events: 'random', repeats: true },
  // 言葉の意味を見ずに、力の強い順に並べ、力の強い順に材料にする。これで勝てるなら、力が強すぎる
  力だけ見る: { powerOnly: true, events: 'strong' },
  '人なみ・強い順に材料': { noise: 30, sees: 'tier', tries: 100, events: 'strong' },
};

const below = (r, n) => Math.floor(nextRandom(r) * n);
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - nextRandom(r))) * Math.cos(2 * Math.PI * nextRandom(r));
const clamp = (x) => Math.max(0, Math.min(100, x));

function chooseSpell({ words, table }, state, player, r) {
  const hand = state.hand, n = hand.length, all = [...hand.keys()];
  if (player.blind) return Array.from({ length: Math.min(4, n) }, () => all.splice(below(r, all.length), 1)[0]).map((i) => hand[i].word);
  if (player.powerOnly) {
    const order = [...all].sort((a, b) => hand[b].power - hand[a].power), size = Math.min(4, n);
    const start = n >= size + state.castsLeft ? BATTLE.castsPerBattle - state.castsLeft : 0; // 唱えるたびに1つずらし、同じ組を避ける
    return order.slice(start, start + size).map((i) => hand[i].word);
  }
  const vs = hand.map((c) => vectorOf(words, c.word)), foe = vectorOf(words, state.enemies[state.battle]);
  const rough = { weak: 2.55, good: 1.75, shallow: 1.05, none: 0.5 };
  // 辺ごとの見込み：関係の強さ × 力 × 敵への効き目
  const edge = vs.map(() => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
    const e = relation(vs[i], vs[j], table);
    const seen = player.sees ? [30, 70, 87, 97][levelOf(e)] : clamp(e.swing + player.noise * gauss(r));
    const rate = affinity([vs[i], vs[j]], foe, table, timesOf(state, hand[i].word, hand[j].word));
    const strike = player.sees === 'tier' ? rough[effectOf(rate)] : player.noise ? Math.max(0.3, Math.min(3, rate + (player.noise / 40) * gauss(r))) : rate;
    edge[i][j] = edge[j][i] = (player.only && e.kind !== player.only ? 0 : seen * (hand[i].power + hand[j].power)) * strike;
  }
  // 並べ替えをすべて試す（tries があれば、そのうちの一部だけ）
  const length = Math.min(4, n), total = all.slice(0, length).reduce((t, _, i) => t * (n - i), 1), keep = player.tries ? player.tries / total : 1;
  let top = -1, best = all.slice(0, length);
  const walk = (path, score) => {
    if (path.length === length) {
      if (score > top && (keep >= 1 || nextRandom(r) < keep)) { top = score; best = path; }
      return;
    }
    for (const i of all) if (!path.includes(i)) walk([...path, i], path.length ? score + edge[path.at(-1)][i] : 0);
  };
  walk([], 0);
  return best.map((i) => hand[i].word);
}
const weakest = (hand) => hand.reduce((a, b) => (b.power < a.power ? b : a)).word;

/** 兆しを見る人は、結びつきが一番強い2語（同じなら無作為）を選ぶ。見ない人は無作為 */
function begin(world, state, player, r) {
  const { offers } = state, bonds = bondsOf(world, offers);
  const pairs = offers.flatMap((a, i) => offers.slice(i + 1).map((b) => ({ words: [a, b], score: (player.sees ? bonds[a][b].level : 0) + nextRandom(r) * 0.9 })));
  return chooseHand(world, state, pairs.reduce((a, b) => (b.score > a.score ? b : a)).words);
}

/** 兆しを見る人は、通りやすそうな敵（同じなら無作為）へ進む。見ない人は無作為 */
function walk(world, state, player, r, log) {
  const omens = pathOmensOf(world, state), rank = { weak: 3, good: 2, shallow: 1, none: 0 };
  for (const o of omens) log.omens[o] = (log.omens[o] ?? 0) + 1;
  if (rank[omens[0]] !== rank[omens[1]]) log.differ++;
  log.paths++;
  const score = omens.map((o) => (player.sees === 'tier' && !player.onePath ? rank[o] : 0) + nextRandom(r) * 0.9);
  return choosePath(world, state, score.indexOf(Math.max(...score)));
}

function playEvent(world, state, player, r, log) {
  if (player.events === 'skip') return proceed(world, state);
  const { event } = state;
  // 強い順なら1回、そうでなければ無作為に試せるだけ試して、一番強いものを迎える
  for (let k = 0; k < (player.events === 'strong' ? 1 : TRIES); k++) {
    const free = player.events === 'strong' ? [...state.hand].sort((a, b) => a.power - b.power).map((c) => c.word) : state.hand.map((c) => c.word);
    const words = describeEvent(event).roles.map(() => (player.events === 'strong' ? free.pop() : free.splice(below(r, free.length), 1)[0]));
    if (!state.trials.some((t) => sameMaterials(event, t.words, words))) state = tryEvent(world, state, words);
  }
  log.events[event] = (log.events[event] ?? 0) + 1;
  const best = state.trials.reduce((a, t, i, all) => (t.born.power > all[a].born.power ? i : a), 0);
  // 材料のうち、一番弱いものを捧げる
  const { words } = state.trials[best];
  return proceed(world, chooseTrial(world, state, best, weakest(state.hand.filter((c) => words.includes(c.word)))));
}

/** 手札の言葉との共鳴の段階（0〜3）の平均。either なら反発も数える */
function closeness({ words, table }, hand, word, either = false) {
  const v = vectorOf(words, word), others = hand.filter((c) => c.word !== word);
  return others.reduce((sum, c) => { const e = relation(v, vectorOf(words, c.word), table); return sum + (either || e.kind === 'resonance' ? levelOf(e) : 0); }, 0) / others.length;
}

export function playOnce(world, player, seed) {
  const r = { random: seed * 7919 };
  const log = { won: false, battle: 0, casts: BATTLE.hp.map(() => 0), damage: BATTLE.hp.map(() => []), size: [], first: [], top: [], mean: [], kinds: { resonance: 0, repulsion: 0, unrelated: 0 }, events: {}, near: [], omens: {}, differ: 0, paths: 0, fresh: [], raised: [], again: 0, same: 0, spells: 0 };
  let state = walk(world, begin(world, newGame(world, seed), player, r), player, r, log);
  while (state.phase === 'fighting') {
    const last = state.history.at(-1);
    const names = player.repeats && last?.battle === state.battle ? last.words : chooseSpell(world, state, player, r), { spell, grown, state: next } = cast(world, state, names);
    if (!log.casts[state.battle]) { log.size[state.battle] = state.hand.length; log.first[state.battle] = spell.damage; const p = state.hand.map((c) => c.power); log.top[state.battle] = Math.max(...p); log.mean[state.battle] = Math.round(p.reduce((a, b) => a + b) / p.length); }
    log.casts[state.battle]++;
    log.damage[state.battle].push(spell.damage);
    for (const e of spell.edges) log.kinds[e.kind]++;
    log.battle = state.battle;
    // 同じ相手にもう一度ぶつけた組と、まったく同じ組だけでできた呪文
    const before = state.history, worn = names.slice(1).filter((w, i) => timesOf({ history: before, battle: state.battle }, names[i], w)).length;
    log.again += worn; log.same += +(worn === names.length - 1 && worn > 0); log.spells++;
    // 唱えて育った言葉の、この戦いでの伸び
    for (const g of grown) { const rise = (log.raised[state.battle] ??= {}); rise[g.word] = (rise[g.word] ?? 1) * (g.to / g.from); }
    state = next;
    if (state.phase !== 'prize') continue;
    // 奪う言葉が、いま使っている言葉（最後に唱えた言葉）の平均の何倍か
    const used = state.hand.filter((c) => state.history.at(-1).words.includes(c.word));
    log.fresh[state.battle] = state.prizes[0].power / (used.reduce((s, c) => s + c.power, 0) / used.length);
    const near = state.prizes.map((p) => closeness(world, state.hand, p.word));
    near.forEach((x) => log.near.push(x));
    const value = player.collects === 'near' ? near : player.powerOnly || player.blind || player.events === 'strong' ? state.prizes.map((p) => p.power)
      // 人は、魔力だけでなく、手札との結びつき（共鳴でも反発でも）も見て選ぶ
      : state.prizes.map((p) => p.power * (1 + closeness(world, state.hand, p.word, true)));
    const best = value.reduce((a, x, i) => (x > value[a] ? i : a), 0);
    const event = takePrize(world, state, best, state.hand.length >= handLimitOf(world) ? weakest(state.hand) : null);
    state = walk(world, playEvent(world, event, player, r, log), player, r, log);
  }
  log.won = state.phase === 'won';
  return log;
}

export function loadWorld() {
  const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
  return { words: createWords(json('../prototype/vocab.json'), json('../prototype/power.json')), table: json('../prototype/tab.json') };
}

export function summarize(name, logs) {
  const n = logs.length, stages = BATTLE.hp.map((_, b) => b), wins = logs.filter((l) => l.won).length;
  const reached = stages.map((b) => logs.filter((l) => l.casts[b] > 0));
  const median = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1] ?? 0;
  const kinds = logs.reduce((k, l) => { for (const x in k) k[x] += l.kinds[x]; return k; }, { resonance: 0, repulsion: 0, unrelated: 0 });
  const edges = Object.values(kinds).reduce((a, b) => a + b, 0);
  return {
    条件: name, 勝率: `${Math.round((wins / n) * 100)}%`, 誤差: `±${Math.round(196 * Math.sqrt((wins / n) * (1 - wins / n) / n))}`,
    敗れた戦: stages.map((b) => logs.filter((l) => !l.won && l.battle === b).length).join('/'),
    平均詠唱: reached.map((ls, b) => (ls.reduce((s, l) => s + l.casts[b], 0) / ls.length || 0).toFixed(1)).join('/'),
    '1回目の威力': reached.map((ls, b) => median(ls.map((l) => l.first[b]))).join('/'),
    手札: reached.map((ls, b) => median(ls.map((l) => l.size[b]))).join('/'),
    魔力の平均: reached.map((ls, b) => median(ls.map((l) => l.mean[b]))).join('/'),
    最強の魔力: reached.map((ls, b) => median(ls.map((l) => l.top[b]))).join('/'),
    道の兆し: ['weak', 'good', 'shallow', 'none'].map((o) => logs.reduce((s, l) => s + (l.omens[o] ?? 0), 0)).join('/'),
    道の差: `${Math.round((logs.reduce((s, l) => s + l.differ, 0) / logs.reduce((s, l) => s + l.paths, 0)) * 100)}%`,
    '奪う言葉÷使う言葉': stages.slice(0, -1).map((b) => median(logs.map((l) => l.fresh[b]).filter(Boolean)).toFixed(2)).join('/'),
    '使った言葉の伸び': stages.map((b) => median(logs.flatMap((l) => Object.values(l.raised[b] ?? {}))).toFixed(2)).join('/'),
    使い回し: `組${Math.round((logs.reduce((s, l) => s + l.again, 0) / edges) * 100)}%・呪文${Math.round((logs.reduce((s, l) => s + l.same, 0) / logs.reduce((s, l) => s + l.spells, 0)) * 100)}%`,
    候補の近さ: (logs.flatMap((l) => l.near).reduce((a, b, _, all) => a + b / all.length, 0)).toFixed(2),
    '共/反/無': Object.values(kinds).map((k) => Math.round((k / edges) * 100)).join('/'),
  };
}

const self = new URL(import.meta.url);
if (!isMainThread && workerData?.autoplay) {
  const world = loadWorld();
  parentPort.on('message', ({ key, name, rules, seed }) => parentPort.postMessage({ key, log: playOnce({ ...world, battle: rules }, PLAYERS[name], seed) }));
} else if (isMainThread && process.argv[1] && self.pathname.endsWith('/tools/autoplay.mjs') && /autoplay\.mjs$/.test(process.argv[1])) {
  const args = process.argv.slice(2), option = (name) => args.filter((a) => a.startsWith(`--${name}=`)).map((a) => a.split('=')[1].split(','));
  const runs = Number(args.find((a) => /^\d+$/.test(a)) ?? 100), names = option('only')[0] ?? Object.keys(PLAYERS);
  const variants = option('hp').map((h) => ({ label: `（体力${h.join('/')}）`, rules: { hp: h.map(Number) } }));
  const cases = (variants.length ? variants : [{ label: '', rules: {} }]).flatMap(({ label, rules }) => names.map((name) => ({ key: name + label, name, rules })));
  const jobs = cases.flatMap((c) => Array.from({ length: runs }, (_, i) => ({ ...c, seed: i + 1 })));
  const logs = Object.fromEntries(cases.map((c) => [c.key, []]));
  const workers = Array.from({ length: Math.max(1, +(process.env.WORKERS ?? availableParallelism() - 2)) }, () => new Worker(self, { workerData: { autoplay: true } }));
  let next = 0;
  await Promise.all(workers.map((w) => new Promise((done, fail) => {
    const give = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else { w.terminate(); done(); } };
    w.on('message', ({ key, log }) => { logs[key].push(log); give(); });
    w.on('error', fail);
    give();
  })));
  console.table(cases.map((c) => summarize(c.key, logs[c.key])));
}
