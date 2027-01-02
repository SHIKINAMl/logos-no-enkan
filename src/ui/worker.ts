// 単語ベクトルを持ち、重い計算をまとめて引き受ける Web Worker。
// 画面の側は engine.ts を通して呼ぶ。
import DUEL from '../data/duel.json';
import { chantOf, relation, type Card } from '../core/spell.ts';
import { vectorOf } from '../core/words.ts';
import { spellCircle, wordCircle } from '../circle/compose.ts';
import { bondsOf, cast, chooseHand, choosePath, chooseTrial, newGame, omensOf, pathOmensOf, proceed, takePrize, tryEvent, type Caster, type GameState, type PathState, type World } from '../game/game.ts';
import { decodeDeck, encodeDeck, openDeck, type Deck } from '../game/deck.ts';
import { castDuel, startDuel, type DuelState } from '../game/duel.ts';
import { loadWords } from './data.ts';

function createOperations(world: World) {
  const { words, table } = world;
  /** 唱えた結果を、画面で見せる形にする */
  const draw = ({ spell, effect, powers, grown }: Pick<ReturnType<typeof cast>, 'spell' | 'effect' | 'powers' | 'grown'>) => {
    const { edges, chant, title, affinity, damage } = spell;
    return { grown, spell: { edges, chant, title, affinity, damage, effect }, circle: spellCircle(spell.vectors, edges, words.spread, powers) };
  };
  return {
    newGame: (seed: number) => newGame(world, seed),
    bonds: (list: string[]) => bondsOf(world, list),
    chooseHand: (state: GameState, names: string[]) => chooseHand(world, state, names),
    takePrize: (state: GameState, index: number | null, discard: string | null) => takePrize(world, state, index, discard),
    tryEvent: (state: GameState, names: string[]) => tryEvent(world, state, names),
    chooseTrial: (state: GameState, index: number, discard: string | null) => chooseTrial(world, state, index, discard),
    proceed: (state: GameState) => proceed(world, state),
    choosePath: (state: GameState, index: number) => choosePath(world, state, index),
    pathOmens: (state: PathState) => pathOmensOf(world, state),
    /** 言葉と力を確かめて、名前の付いたデッキにする */
    openDeck: (hand: unknown) => openDeck(words, hand, true),
    encodeDeck: (hand: Card[]) => encodeDeck(words, hand),
    decodeDeck: (code: string) => decodeDeck(words, code),
    rivals: () => DUEL.rivals.map(({ rank, hand }) => ({ rank, deck: openDeck(words, hand) })),
    startDuel: (mine: Deck, theirs: Deck, seed: number) => startDuel(mine, theirs, seed),
    castDuel: (state: DuelState, names: string[]) => { const { answer, state: next, ...result } = castDuel(world, state, names); return { ...draw({ ...result, grown: [] }), answer, state: next }; },
    omens: (state: Caster) => omensOf(world, state),
    /** 唱えた結果と、その陣 */
    cast(state: GameState, names: string[]) {
      const { state: next, ...result } = cast(world, state, names);
      return { ...draw(result), state: next };
    },
    wordCircle: (word: string) => wordCircle(vectorOf(words, word), words.spread),
    /** 一度唱えた呪文の陣と詠唱を、もう一度作る */
    recall(names: string[], powers: number[]) {
      const vectors = names.map((w) => vectorOf(words, w)), edges = vectors.slice(1).map((v, i) => relation(vectors[i]!, v, table));
      return { circle: spellCircle(vectors, edges, words.spread, powers), chant: chantOf(names, edges), kinds: edges.map((e) => e.kind) };
    },
  };
}
export type Operations = ReturnType<typeof createOperations>;
/** 画面で順に見せる、1回の詠唱 */
export type Casting = Pick<ReturnType<Operations['cast']>, 'spell' | 'grown' | 'circle'>;
export interface Request { id: number; operation: keyof Operations; args: unknown[] }
export type Message =
  | { type: 'progress'; bytes: number }
  | { type: 'ready' }
  | { type: 'broken'; message: string }
  | { type: 'done'; id: number; value: unknown }
  | { type: 'failed'; id: number; message: string };

const post = (message: Message) => self.postMessage(message);
const text = (error: unknown) => (error instanceof Error ? error.message : String(error));

loadWords((bytes) => post({ type: 'progress', bytes })).then((world) => {
  const operations = createOperations(world);
  self.onmessage = ({ data: { id, operation, args } }: MessageEvent<Request>) => {
    try {
      const run = operations[operation] as (...args: unknown[]) => unknown;
      post({ type: 'done', id, value: run(...args) });
    } catch (error) {
      post({ type: 'failed', id, message: text(error) });
    }
  };
  post({ type: 'ready' });
}, (error) => post({ type: 'broken', message: text(error) }));
