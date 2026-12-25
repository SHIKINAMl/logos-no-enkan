// 単語ベクトルを持ち、重い計算をまとめて引き受ける Web Worker。
// 画面の側は engine.ts を通して呼ぶ。
import { deckNameOf } from '../core/deck.ts';
import { chantOf, relation, type Card } from '../core/spell.ts';
import { vectorOf } from '../core/words.ts';
import { spellCircle, wordCircle } from '../circle/compose.ts';
import { bondsOf, cast, chooseHand, choosePath, chooseTrial, newGame, omensOf, pathOmensOf, proceed, takePrize, tryEvent, type FightingState, type GameState, type PathState, type World } from '../game/game.ts';
import { loadWords } from './data.ts';

function createOperations(world: World) {
  const { words, table } = world;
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
    /** デッキの名前 */
    deckName: (hand: Card[]) => deckNameOf(words, hand),
    omens: (state: FightingState) => omensOf(world, state),
    /** 唱えた結果と、その陣 */
    cast(state: GameState, names: string[]) {
      const { spell, effect, powers, grown, state: next } = cast(world, state, names);
      const { edges, chant, title, affinity, damage } = spell;
      return { state: next, grown, spell: { edges, chant, title, affinity, damage, effect }, circle: spellCircle(spell.vectors, edges, words.spread, powers) };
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
export type CastResult = ReturnType<Operations['cast']>;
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
