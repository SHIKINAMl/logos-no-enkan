// ゲームの進行。画面には触らず、「今の状態 + 操作 → 次の状態」だけを決める。
// 状態はそのままJSONにできる。乱数を使うのは、最初の言葉、道に並ぶ敵、奪う候補、儀式の抽選だけ。
import BATTLE from '../data/battle.json' with { type: 'json' };
import { affinity, castSpell, effectOf, levelOf, relation, type Card, type Effect, type Kind, type SwingTable } from '../core/spell.ts';
import { nearestMany, vectorOf, type Words } from '../core/words.ts';
import { drawPaths, pathOmen, type Systems } from './paths.ts';
import { TRIES, bornFrom, drawEvent, sameMaterials, type EventId } from './events.ts';
import { fillFrom, pickOne, shuffled, type RandomState } from './random.ts';

/** ゲーム中に変わらないもの */
export interface World {
  words: Words;
  table: SwingTable;
  /** 規則の差し替え。省いたものは data/battle.json の値になる */
  battle?: Partial<BattleRules>;
}
export type BattleRules = Omit<typeof BATTLE, 'enemies'> & { enemies: Systems };
const rulesOf = (world: World): BattleRules => ({ ...BATTLE, ...world.battle });
export const handLimitOf = ({ battle }: Pick<World, 'battle'>) => battle?.handLimit ?? BATTLE.handLimit;

export interface CastRecord { battle: number; words: string[]; powers: number[]; title: string; damage: number }
/** 敵そのもの、敵と共鳴する眷属、敵と反発する影 */
export type PrizeSource = 'enemy' | 'kin' | 'shadow';
export interface Prize { word: string; power: number; source: PrizeSource }

interface Base extends RandomState { seed: number }
interface Progress extends Base {
  hand: Card[];
  /** 戦った順の敵。道を選ぶと、次の敵が加わる */
  enemies: string[];
  /** 何戦目か（0始まり） */
  battle: number;
  hp: number;
  castsLeft: number;
  stolen: string[];
  history: CastRecord[];
  /** 直前の儀式。続けて同じものを出さないために覚えておく */
  lastRite: EventId | null;
}
/** 儀式で試した組み合わせと、そこから生まれる言葉 */
export interface Trial { words: string[]; born: Card }
/** 並んだ言葉 offers から、最初の手札を選ぶ */
export type ChoosingState = Base & { phase: 'choosing'; offers: string[] };
/** 戦いの前。並んだ敵 paths から、挑む1体を選ぶ */
export type PathState = Progress & { phase: 'path'; paths: string[] };
export type FightingState = Progress & { phase: 'fighting' };
export type PrizeState = Progress & { phase: 'prize'; prizes: Prize[] };
/** 戦いの合間。儀式 event で材料を何度か試し、試した中から1つを迎えるか、素通りする */
export type EventState = Progress & { phase: 'event'; event: EventId; trials: Trial[] };
/** 儀式で新しい言葉が生まれた直後。offering は捧げた言葉 */
export type ChangedState = Progress & { phase: 'changed'; event: EventId; trial: Trial; offering: string };
export type EndState = Progress & { phase: 'won' | 'lost' };
export type GameState = ChoosingState | PathState | FightingState | PrizeState | EventState | ChangedState | EndState;

function expectPhase<P extends GameState['phase']>(state: GameState, phase: P): asserts state is Extract<GameState, { phase: P }> {
  if (state.phase !== phase) throw new Error(`今はできない操作です（${state.phase}）`);
}

/** 新しい1周を始め、最初の手札の候補を並べる。共鳴か反発をする2語を何組か引いて、混ぜる */
export function newGame(world: World, seed: number): ChoosingState {
  const { words, table } = world, { startingHand: S, seeds: allSeeds } = rulesOf(world);
  const base: Base = { seed, random: seed >>> 0 };
  const seeds = new Set<string>();
  fillFrom(base, seeds, S.pairs, allSeeds);
  const offers = new Set(seeds);
  for (const word of seeds) {
    // 元の言葉と共鳴か反発をする言葉を広く集め、その中で魔法の向きに近いものから1つ選ぶ
    const self = vectorOf(words, word), { from, below, top } = S.partner;
    const partners = nearestMany(words, words.magic, top, (i) => {
      if (i < S.wordsFrom || i >= S.wordsTo || offers.has(words.list[i]!)) return false;
      const { swing } = relation(self, vectorOf(words, words.list[i]!), table);
      return swing >= from && swing < below;
    });
    offers.add(pickOne(base, partners));
  }
  const mixed = shuffled(base, [...offers]);
  return { ...base, phase: 'choosing', offers: mixed };
}

/** 言葉同士の関係の種類と段階。最初の手札を選ぶときの兆しに使う */
export type Bonds = Record<string, Record<string, Pick<Omen, 'kind' | 'level'>>>;
export function bondsOf({ words, table }: World, list: string[]): Bonds {
  return Object.fromEntries(list.map((a) => [a, Object.fromEntries(list.filter((b) => b !== a).map((b) => {
    const r = relation(vectorOf(words, a), vectorOf(words, b), table);
    return [b, { kind: r.kind, level: levelOf(r) }];
  }))]));
}

/** 最初の手札を選び、1戦目の敵を並べる */
export function chooseHand(world: World, state: GameState, names: string[]): PathState {
  expectPhase(state, 'choosing');
  const { words, table } = world, rules = rulesOf(world), { size } = rules.startingHand;
  if (names.length !== size || new Set(names).size < size) throw new Error(`最初の言葉は${size}つ選びます`);
  if (!names.every((w) => state.offers.includes(w))) throw new Error('並んでいない言葉です');
  const base: Base = { seed: state.seed, random: state.random };
  const hand = names.map((word) => ({ word, power: rules.power.start }));
  // はじめは組が1つしか作れないので、1戦目は、その組が効く敵だけを並べる
  const start = names.slice(0, 2).map((w) => vectorOf(words, w));
  const beats = (e: string) => ['weak', 'good'].includes(effectOf(affinity(start, vectorOf(words, e), table)));
  return showPaths(world, { ...base, hand, enemies: [], stolen: [], history: [], lastRite: null }, 0, beats);
}

type Carried = Pick<Progress, 'seed' | 'random' | 'hand' | 'enemies' | 'stolen' | 'history' | 'lastRite'>;
/** 次の戦いの敵を並べる。beats は、並べたい敵の条件。合う敵が足りなければ使わない */
function showPaths(world: World, { seed, random, hand, enemies, stolen, history, lastRite }: Carried, battle: number, beats?: (enemy: string) => boolean): PathState {
  const rules = rulesOf(world), next: Base = { seed, random };
  const all = battle === rules.hp.length - 1 ? rules.lastEnemies : Object.values(rules.enemies).flat();
  // すでに手札にある言葉は、敵として出さない
  const usable = all.filter((e) => world.words.index.has(e) && !enemies.includes(e) && !hand.some((c) => c.word === e));
  const beatable = beats ? usable.filter(beats) : usable;
  const paths = drawPaths(next, rules.enemies, beatable.length >= rules.paths ? beatable : usable, enemies, rules.paths);
  return {
    phase: 'path', paths, ...next, enemies, stolen, history, lastRite, battle,
    hand: hand.map((c) => ({ ...c })),
    hp: rules.hp[battle]!, castsLeft: rules.castsPerBattle,
  };
}

/** 並んだ敵から1体を選び、戦いを始める */
export function choosePath(_world: World, state: GameState, index: number): FightingState {
  expectPhase(state, 'path');
  const enemy = state.paths[index];
  if (enemy === undefined) throw new Error('その道はありません');
  return { ...progressOf(state), enemies: [...state.enemies, enemy], phase: 'fighting' };
}

/** 道の兆し。並んだ敵ごとに、今の手札全体での通りやすさを段階だけで知らせる */
export const pathOmensOf = ({ words, table }: World, { hand, paths }: Pick<PathState, 'hand' | 'paths'>): Effect[] =>
  paths.map((enemy) => pathOmen(words, table, hand, enemy, BATTLE.maxWords));

/** 隣り合う2語の組（順番は問わない）を、今の敵にもう何度ぶつけたか */
export function timesOf({ history, battle }: Pick<Progress, 'history' | 'battle'>, a: string, b: string): number {
  return history.filter((c) => c.battle === battle && c.words.some((w, i) => (w === a && c.words[i + 1] === b) || (w === b && c.words[i + 1] === a))).length;
}

/** 言葉を続けて置いたときの、関係と、その組の敵への効き目。強さは段階だけを知らせる */
export interface Omen { kind: Kind; level: number; effect: Effect; times: number }
export interface Omens {
  /** links[先の言葉][次の言葉] */
  links: Record<string, Record<string, Omen>>;
  /** 1語だけで唱えたときの効き目 */
  alone: Record<string, Effect>;
}
/** 手札の兆し。どれも段階だけで、威力や相性の数字と陣は、唱えるまで知らせない */
export function omensOf({ words, table }: World, state: Caster): Omens {
  const { hand } = state, enemy = vectorOf(words, state.enemies[state.battle]!);
  const vectors = hand.map((c) => vectorOf(words, c.word));
  const links = Object.fromEntries(hand.map((a, i) => [a.word, Object.fromEntries(hand.flatMap((b, j) => {
    if (i === j) return [];
    const r = relation(vectors[i]!, vectors[j]!, table), times = timesOf(state, a.word, b.word);
    const effect = effectOf(affinity([vectors[i]!, vectors[j]!], enemy, table, times));
    return [[b.word, { kind: r.kind, level: levelOf(r), effect, times }]];
  }))]));
  const alone = Object.fromEntries(hand.map((c, i) => [c.word, effectOf(affinity([vectors[i]!], enemy, table))]));
  return { links, alone };
}

/** 力が育った言葉 */
export interface Growth { word: string; from: number; to: number }
/** 唱えた言葉を育てる。share は、呪文が敵の最大体力の何割を削ったか（1まで）。大きく削るほどよく育つ */
function grow(hand: Card[], names: string[], share: number, { grow: rate, max }: BattleRules['power']) {
  const grown: Growth[] = [];
  const next = hand.map((card) => {
    const to = names.includes(card.word) ? Math.min(max, Math.round(card.power * (1 + rate * Math.min(1, share)))) : card.power;
    if (to <= card.power) return card;
    grown.push({ word: card.word, from: card.power, to });
    return { ...card, power: to };
  });
  return { hand: next, grown };
}

/** 呪文を唱える側。敵は enemies[battle] */
export type Caster = Pick<Progress, 'hand' | 'enemies' | 'battle' | 'history'>;
/** 手札の言葉を並べて1回唱える。言葉の育ちと、勝ち負けは決めない */
export function utter(world: World, state: Caster, names: string[]) {
  if (names.length < 1 || names.length > BATTLE.maxWords) throw new Error(`唱えられるのは1〜${BATTLE.maxWords}語です`);
  if (new Set(names).size < names.length) throw new Error('同じ言葉は一度しか使えません');
  const cards = names.map((name) => {
    const card = state.hand.find((c) => c.word === name);
    if (!card) throw new Error(`手札にない言葉です：${name}`);
    return card;
  });
  const spell = castSpell(world.words, world.table, cards, vectorOf(world.words, state.enemies[state.battle]!), (a, b) => timesOf(state, a, b));
  const effect = effectOf(spell.affinity), powers = cards.map((c) => c.power);
  const record: CastRecord = { battle: state.battle, words: [...names], powers, title: spell.title, damage: spell.damage };
  return { spell, effect, powers, record };
}

/** 今の敵に唱える。spell は、画面で順に見せるための計算結果 */
export function cast(world: World, state: GameState, names: string[]) {
  expectPhase(state, 'fighting');
  const { record, ...result } = utter(world, state, names), rules = rulesOf(world);
  const { hand, grown } = grow(state.hand, names, record.damage / rules.hp[state.battle]!, rules.power);
  const after: FightingState = { ...state, hand, hp: Math.max(0, state.hp - record.damage), castsLeft: state.castsLeft - 1, history: [...state.history, record] };
  return { ...result, grown, state: settle(world, after, names) };
}

/** 唱えた後に、戦いが続くか、終わったかを決める */
function settle(world: World, state: FightingState, names: string[]): GameState {
  const enemy = state.enemies[state.battle]!;
  if (state.hp > 0) return state.castsLeft > 0 ? state : { ...state, phase: 'lost' };
  if (state.battle === rulesOf(world).hp.length - 1) return { ...state, phase: 'won', stolen: [...state.stolen, enemy] };
  const next = { ...state };
  return { ...next, prizes: prizesFor(world, next, enemy, names), random: next.random, phase: 'prize' };
}

/**
 * 奪う候補：敵そのもの、敵と共鳴する眷属、敵と反発する影。
 * 呪文の側からは選ばない。いま唱えた言葉ととても強く共鳴するものも外し、似た言葉ばかりが集まるのを防ぐ
 */
function prizesFor(world: World, state: FightingState, enemy: string, names: string[]): Prize[] {
  const { words, table } = world, { power: W, prizes: P, startingHand: S } = rulesOf(world);
  const foe = vectorOf(words, enemy), spoken = names.map((w) => vectorOf(words, w));
  const taken = new Set([...state.hand.map((c) => c.word), enemy]);
  const related = (kind: Kind, top: number) => {
    // 敵と関係のある言葉を、魔法の向きに近い順に集め、その中から抽選する
    const found = nearestMany(words, words.magic, top, (i) => {
      if (i < S.wordsFrom || i >= S.wordsTo || taken.has(words.list[i]!)) return false;
      const v = vectorOf(words, words.list[i]!), r = relation(foe, v, table);
      return r.kind === kind && r.swing >= P.from && r.swing < P.below
        && spoken.every((s) => { const own = relation(s, v, table); return own.kind !== 'resonance' || levelOf(own) < 3; });
    });
    const word = pickOne(state, found);
    taken.add(word);
    return word;
  };
  // 手札の平均から決めるので、育てた言葉と差が開かない。3つの候補の力は同じにして、意味だけで選べるようにする
  const average = state.hand.reduce((sum, c) => sum + c.power, 0) / state.hand.length;
  const power = Math.min(W.max, Math.round(average * W.prize));
  const prize = (word: string, source: PrizeSource): Prize => ({ word, source, power });
  const found = [prize(enemy, 'enemy'), prize(related('resonance', P.kin), 'kin'), prize(related('repulsion', P.shadow), 'shadow')];
  return found.filter((p) => !state.hand.some((c) => c.word === p.word));
}

/** 次の戦いへ持ち越すものだけを取り出す */
const progressOf = ({ seed, random, hand, enemies, battle, hp, castsLeft, stolen, history, lastRite }: Progress): Progress =>
  ({ seed, random, hand, enemies, battle, hp, castsLeft, stolen, history, lastRite });

/** 手札に1語加える。上限に達しているときは、代わりに手放す言葉 discard を選ぶ */
function gain(world: World, hand: Card[], card: Card, discard: string | null): Card[] {
  if (discard !== null && !hand.some((c) => c.word === discard)) throw new Error(`手札にない言葉です：${discard}`);
  const kept = hand.filter((c) => c.word !== discard), limit = handLimitOf(world);
  if (kept.length >= limit) throw new Error(`手札は${limit}語までです。手放す言葉を選んでください`);
  return [...kept, { word: card.word, power: card.power }];
}

/** 候補から1つ奪い、手札に加えて儀式へ進む。index が null なら奪わない */
export function takePrize(world: World, state: GameState, index: number | null, discard: string | null = null): EventState {
  expectPhase(state, 'prize');
  const next = progressOf(state);
  if (index !== null) {
    const prize = state.prizes[index];
    if (!prize) throw new Error('その候補はありません');
    next.hand = gain(world, next.hand, prize, discard);
    next.stolen = [...next.stolen, prize.word];
  }
  const event = drawEvent(next, next.hand.length, next.lastRite);
  return { ...next, lastRite: event, phase: 'event', event, trials: [] };
}

/** 材料の組み合わせを試し、何が生まれるかを見る。手札はまだ変わらない */
export function tryEvent({ words }: World, state: GameState, names: string[]): EventState {
  expectPhase(state, 'event');
  if (state.trials.length >= TRIES) throw new Error(`試せるのは${TRIES}回までです`);
  if (state.trials.some((t) => sameMaterials(state.event, t.words, names))) throw new Error('その組み合わせはもう試しました');
  const born = bornFrom(words, state.hand, { event: state.event, words: names });
  return { ...state, trials: [...state.trials, { words: [...names], born }] };
}

/** 試した中から1つを迎える。材料のうち offering を捧げ、その場所に生まれた言葉が入る。ほかの材料は残る */
export function chooseTrial(_world: World, state: GameState, index: number, offering: string): ChangedState {
  expectPhase(state, 'event');
  const trial = state.trials[index];
  if (!trial) throw new Error('その組み合わせは試していません');
  if (!trial.words.includes(offering)) throw new Error(`材料にしていない言葉は捧げられません：${offering}`);
  const hand = state.hand.map((c) => (c.word === offering ? { ...trial.born } : c));
  return { ...progressOf(state), hand, phase: 'changed', event: state.event, trial, offering };
}

/** 次の敵が待つ道へ進む。何も迎えずに素通りすることもできる */
export function proceed(world: World, state: GameState): PathState {
  if (state.phase !== 'changed') expectPhase(state, 'event');
  return showPaths(world, state, state.battle + 1);
}

/** 1周で一番強かった呪文 */
export const strongestCast = (history: CastRecord[]) => history.reduce<CastRecord | null>((best, c) => (!best || c.damage > best.damage ? c : best), null);
