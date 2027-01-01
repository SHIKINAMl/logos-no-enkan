// 対戦の画面：相手を選ぶ → 唱え合う（戦いの画面を借りる） → 結果
import type { Deck } from '../game/deck.ts';
import { totalOf, verdictOf, type Duelist, type DuelState } from '../game/duel.ts';
import { describeCast, type createBattle, type Scene } from './battle.ts';
import { byId, choices, circleImage, element } from './dom.ts';
import type { Engine } from './engine.ts';
import { number } from './labels.ts';
import { loadDeck } from './storage.ts';

const VERDICT = { win: '勝利', lose: '敗北', draw: '引き分け' };

export function createArena(engine: Engine, battle: ReturnType<typeof createBattle>, show: (scene: 'arena' | 'fight' | 'verdict') => void) {
  const message = byId('arena-message'), form = byId<HTMLFormElement>('code-form'), input = byId<HTMLInputElement>('code');
  const words = (deck: Deck) => deck.hand.map((c) => `${c.word}（${c.power}）`).join('、');

  async function fight(mine: Deck, theirs: Deck) {
    battle.start(sceneOf(await engine.startDuel(mine, theirs, crypto.getRandomValues(new Uint32Array(1))[0]!), mine, theirs));
    show('fight');
  }

  /** 対戦の様子を、戦いの画面に渡す形にする。棒は、相手の威力が占める割合 */
  function sceneOf(state: DuelState, mine: Deck, theirs: Deck): Scene {
    const own = totalOf(state.mine), other = totalOf(state.theirs);
    return {
      caster: state.mine, gauge: own + other ? other / (own + other) : 0.5,
      impact: (damage) => damage / Math.max(1, damage, ...state.theirs.history.map((c) => c.damage)),
      heading: '相手のデッキの真名',
      status: `あなた ${number(own)}　対　相手 ${number(other)}`, castsLeft: state.castsLeft, mortal: false, opening: '相手のデッキの真名',
      log: state.mine.history.flatMap((c, i) => [`あなた：${describeCast(c)}`, `相手：${describeCast(state.theirs.history[i]!)}`]).reverse(),
      finish: state.phase === 'settled' ? { label: '勝敗を見る', go: () => showVerdict(state, mine, theirs) } : null,
      async cast(names) {
        const { state: next, answer, ...result } = await engine.castDuel(state, names);
        return { result, next: sceneOf(next, mine, theirs), echo: `相手の呪文${describeCast(answer)}` };
      },
    };
  }

  function showVerdict(state: DuelState, mine: Deck, theirs: Deck) {
    const verdict = verdictOf(state);
    const side = (label: string, duelist: Duelist, ahead: boolean) => element('div', ahead ? 'ahead' : '', element('span', 'soft', label),
      circleImage(engine.wordCircle(duelist.name)), element('b', 'brush', duelist.name), element('strong', '', number(totalOf(duelist))));
    byId('verdict-title').textContent = VERDICT[verdict];
    byId('verdict-sides').replaceChildren(side('あなた', state.mine, verdict === 'win'), side('相手', state.theirs, verdict === 'lose'));
    byId('verdict-rounds').replaceChildren(...state.mine.history.map((c, i) =>
      element('li', '', element('div', '', `あなた：${describeCast(c)}`), element('div', 'soft', `相手：${describeCast(state.theirs.history[i]!)}`))));
    choices([byId<HTMLButtonElement>('rematch')], () => fight(mine, theirs))[0]!.disabled = false;
    byId<HTMLButtonElement>('to-rivals').onclick = () => void open();
    show('verdict');
  }

  /** 相手を選ぶ画面を開く */
  async function open() {
    const [mine, rivals] = await Promise.all([loadDeck(engine), engine.rivals()]);
    message.textContent = '';
    const code = mine && await engine.encodeDeck(mine.hand);
    if (mine && code) {
      const copy = element('button', '', 'デッキコードをコピー'), shown = element('p', 'soft');
      copy.onclick = () => {
        const reveal = () => { shown.textContent = `デッキコード：${code}`; };
        if (!navigator.clipboard) reveal(); else navigator.clipboard.writeText(code).then(() => { shown.textContent = 'コピーしました。相手に送ると、このデッキと戦えます。'; }, reveal);
      };
      byId('arena-mine').replaceChildren(element('div', 'deck', circleImage(engine.wordCircle(mine.name)),
        element('div', '', element('span', 'soft', 'あなたのデッキ'), element('b', 'brush', mine.name), element('p', 'soft', words(mine)), copy, shown)));
    } else byId('arena-mine').replaceChildren(element('p', 'prompt', 'まだデッキがありません。旅ですべての魔物を退けると、そのときの手札がデッキとして残ります。'));
    const cards = rivals.map(({ rank, deck }) => element('button', 'prize foe', circleImage(engine.wordCircle(deck.name)), element('b', 'brush', deck.name), element('span', '', rank)));
    if (mine) choices(cards, (i) => fight(mine, rivals[i]!.deck));
    for (const button of [...cards, ...form.querySelectorAll('button')]) button.disabled = !mine;
    byId('rivals').replaceChildren(...cards);
    form.onsubmit = (event) => {
      event.preventDefault();
      if (!mine) return;
      message.textContent = '';
      engine.decodeDeck(input.value).then((theirs) => fight(mine, theirs)).catch((error: Error) => { message.textContent = error.message; });
    };
    show('arena');
  }
  return { open };
}
