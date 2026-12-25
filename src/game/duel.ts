// デッキ同士の対戦。お互いに、相手のデッキの名前を敵とみなして同じ回数だけ唱え、威力の合計を競う。
// 相手のデッキは、手札の兆しと同じ情報だけを見て自動で唱える。数値は data/duel.json
import BATTLE from '../data/battle.json' with { type: 'json' };
import DUEL from '../data/duel.json' with { type: 'json' };
import type { Card } from '../core/spell.ts';
import type { Deck } from './deck.ts';
import { omensOf, utter, type CastRecord, type Caster, type World } from './game.ts';
import { shuffled, type RandomState } from './random.ts';

/** 対戦の片方。enemies には、相手のデッキの名前だけが入る */
export interface Duelist extends Caster { name: string }
export interface DuelState extends RandomState { phase: 'dueling' | 'settled'; seed: number; mine: Duelist; theirs: Duelist; castsLeft: number }

const enter = (deck: Deck, foe: Deck): Duelist => ({ name: deck.name, hand: deck.hand.map((c) => ({ ...c })), enemies: [foe.name], battle: 0, history: [] });

export const startDuel = (mine: Deck, theirs: Deck, seed: number): DuelState =>
  ({ phase: 'dueling', seed, random: seed >>> 0, mine: enter(mine, theirs), theirs: enter(theirs, mine), castsLeft: DUEL.casts });

export const totalOf = ({ history }: Pick<Duelist, 'history'>) => history.reduce((sum, c) => sum + c.damage, 0);
export type Verdict = 'win' | 'lose' | 'draw';
export function verdictOf({ mine, theirs }: Pick<DuelState, 'mine' | 'theirs'>): Verdict {
  const gap = totalOf(mine) - totalOf(theirs);
  return gap > 0 ? 'win' : gap < 0 ? 'lose' : 'draw';
}

/** 自動で唱える並び。いくつかの並びを思い浮かべ、兆しと力から、一番強そうなものを選ぶ */
export function chooseByOmens(world: World, side: Duelist, random: RandomState): string[] {
  const { tries, bond, effect: effects } = DUEL.rival, { links } = omensOf(world, side);
  const length = Math.min(BATTLE.maxWords, side.hand.length);
  const scoreOf = (cards: Card[]) => cards.slice(1).reduce((sum, card, i) => {
    const before = cards[i]!, omen = links[before.word]![card.word]!;
    return sum + bond[omen.level]! * (before.power + card.power) * effects[omen.effect];
  }, 0);
  let best: Card[] = [], top = -1;
  for (let i = 0; i < tries; i++) {
    const cards = shuffled(random, side.hand).slice(0, length), score = scoreOf(cards);
    if (score > top) { top = score; best = cards; }
  }
  return best.map((c) => c.word);
}

/** お互いに1回ずつ唱える。相手は、こちらの並びを知らずに選ぶ */
export function castDuel(world: World, state: DuelState, names: string[]) {
  if (state.phase !== 'dueling') throw new Error('対戦はもう終わっています');
  const random: RandomState = { random: state.random };
  const answer = utter(world, state.theirs, chooseByOmens(world, state.theirs, random)), own = utter(world, state.mine, names);
  const castsLeft = state.castsLeft - 1;
  const next: DuelState = {
    ...state, ...random, castsLeft, phase: castsLeft ? 'dueling' : 'settled',
    mine: { ...state.mine, hand: own.hand, history: [...state.mine.history, own.record] },
    theirs: { ...state.theirs, hand: answer.hand, history: [...state.theirs.history, answer.record] },
  };
  return { ...own, answer: answer.record as CastRecord, state: next };
}
