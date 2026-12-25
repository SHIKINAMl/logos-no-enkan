// ゲームの画面。6つの場面（始まり、道、戦い、奪う、イベント、結果）を切り替える
import BATTLE from '../data/battle.json';
import { handLimitOf, strongestCast, type EndState, type PathState, type PrizeState } from '../game/game.ts';
import { systemOf } from '../game/paths.ts';
import { createBattle } from './battle.ts';
import { byId, choices, circleImage, element, setAura, sparks } from './dom.ts';
import { startEngine } from './engine.ts';
import { createEventScene } from './event.ts';
import { createKeepsake } from './keepsake.ts';
import { mountCircle } from './svg.ts';
import { NUMERALS, KIND, OMEN, REACH, SOURCE, magic, number, showOmen } from './labels.ts';

const SCENES = ['start', 'path', 'fight', 'prize', 'event', 'end'] as const;
const status = byId('status');
/** 始まりの画面に浮かべる陣の言葉。ゆっくり回すので、外形が丸いものにする */
const TITLE_WORD = '魔法';

function show(scene: (typeof SCENES)[number]) {
  if (scene !== 'fight') setAura(null);
  sparks.clear();
  document.body.dataset.scene = scene;
  for (const id of SCENES) byId(id).hidden = id !== scene;
  scrollTo({ top: 0 });
  byId(scene).querySelector<HTMLElement>('h1, h2')?.focus({ preventScroll: true });
}

/** 最初の1周だけ、アドレスの ?seed=数字 で種を指定できる */
function firstSeed(): number | null {
  const text = new URLSearchParams(location.search).get('seed');
  return text && /^\d{1,9}$/.test(text) ? Number(text) : null;
}
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000_000;

async function main() {
  const engine = await startEngine((bytes) => { status.textContent = `ロゴスを呼び集めています（${(bytes / 1e6).toFixed(1)}MB）`; });
  mountCircle(byId<SVGSVGElement>('emblem'), await engine.wordCircle(TITLE_WORD));
  const keep = createKeepsake(engine);
  const battle = createBattle(engine, keep, (state) => (state.phase === 'prize' ? showPrizes(state) : showEnd(state)));

  const event = createEventScene(engine, () => show('event'), (state) => void showPaths(state));

  /** 並んだロゴスから2つを選ぶ。1つ選ぶと、残りの札に兆しが浮かぶ */
  async function begin(seed: number) {
    const state = await engine.newGame(seed), { offers } = state, bonds = await engine.bonds(offers), { size } = BATTLE.startingHand;
    const depart = byId<HTMLButtonElement>('depart');
    let selected: string[] = [];
    const cards = offers.map((word) => {
      const mark = element('i', 'omen'), card = element('button', 'prize', mark, circleImage(engine.wordCircle(word)), element('b', 'brush', word));
      card.onclick = () => {
        selected = selected.includes(word) ? selected.filter((w) => w !== word) : [...selected, word];
        update();
      };
      return { word, card, mark };
    });
    function update() {
      const full = selected.length >= size;
      for (const { word, card, mark } of cards) {
        const chosen = selected.includes(word), omen = chosen ? undefined : bonds[selected.at(-1)!]?.[word];
        card.setAttribute('aria-pressed', String(chosen));
        card.disabled = full && !chosen;
        card.className = omen && !full ? `prize foreseen ${omen.kind}` : 'prize';
        showOmen(mark, full ? undefined : omen);
      }
      depart.disabled = !full;
      const pair = full ? bonds[selected[0]!]![selected[1]!]! : null;
      status.textContent = pair ? `「${selected.join('」と「')}」は${KIND[pair.kind]}${OMEN[pair.kind].repeat(pair.level)}。${pair.level ? 'この2つで旅立ちますか' : '結びつきが弱く、はじめの魔物にも苦しみそうです'}`
        : selected.length ? 'もう1つ選んでください。札の印は、いま選んだロゴスとの相性です。' : '漂うロゴスから、旅に連れていく2つを選んでください。';
    }
    choices([depart], async () => showPaths(await engine.chooseHand(state, selected)));
    byId('offers').replaceChildren(...cards.map((c) => c.card));
    depart.hidden = false;
    update();
    show('start');
  }

  /** 並んだ魔物から、挑む1体を選ぶ。札の下に、いまの手札での通りやすさが浮かぶ */
  async function showPaths(state: PathState) {
    const last = state.battle === BATTLE.hp.length - 1, omens = await engine.pathOmens(state);
    byId('path-title').textContent = last ? '最後の魔物が待つ' : '道が分かれている';
    byId('path-text').textContent = `挑む魔物を1体選んでください。印は、いまの手札でどれくらい通りそうかの兆しです。退けると、その魔物にちなんだロゴスを奪えます。（第${NUMERALS[state.battle]}の魔物／全${BATTLE.hp.length}体）`;
    const cards = state.paths.map((enemy, i) => element('button', 'prize foe', circleImage(engine.wordCircle(enemy)), element('b', 'brush', enemy),
      element('span', '', systemOf(BATTLE.enemies, enemy) ?? '旅の終わり'), element('span', `reach ${omens[i]}`, REACH[omens[i]!])));
    byId('paths').replaceChildren(...choices(cards, async (i) => { battle.start(await engine.choosePath(state, i)); show('fight'); }));
    byId('path-hand').textContent = `手札：${state.hand.map((c) => `${c.word}（${c.power}）`).join('、')}`;
    show('path');
  }

  function showPrizes(state: PrizeState) {
    const limit = handLimitOf({}), full = state.hand.length >= limit;
    const take = async (index: number | null, discard: string | null = null) => event.start(await engine.takePrize(state, index, discard));
    byId('prize-title').textContent = `「${state.enemies[state.battle]}」を退けた`;
    byId('prize-text').textContent = `ロゴスを1つ奪い、手札に加えられます。奥の魔物から奪うほど、魔力は強くなります。手札は${state.hand.length}個で、${limit}個まで携えられます。`;
    const prizes = state.prizes.map((p) => element('button', 'prize', circleImage(engine.wordCircle(p.word)),
      element('b', 'brush', p.word), element('span', '', magic(p.power)), element('span', '', SOURCE[p.source])));
    const skip = element('button', '', '奪わずに立ち去る');
    choices([...prizes, skip], async (i) => {
      if (i === prizes.length) await take(null);
      else if (full) showDiscard(state, (word) => take(i, word), state.prizes[i]!.word);
      else await take(i);
    });
    byId('prizes').className = 'prizes';
    byId('prizes').replaceChildren(...prizes);
    byId('prize-actions').replaceChildren(skip);
    show('prize');
  }

  /** 手札がいっぱいのときに、代わりに手放す言葉を選ぶ */
  function showDiscard(state: PrizeState, discard: (word: string) => Promise<void>, gained: string) {
    byId('prize-title').textContent = `「${gained}」を奪う`;
    byId('prize-text').textContent = `携えられるロゴスは${handLimitOf({})}個までです。代わりに手放すロゴスを選んでください。`;
    const cards = state.hand.map((c) => element('button', 'card', element('b', 'brush', c.word), element('span', '', magic(c.power))));
    const back = element('button', '', '戻る');
    back.onclick = () => showPrizes(state);
    byId('prizes').className = 'word-grid';
    byId('prizes').replaceChildren(...choices(cards, (i) => discard(state.hand[i]!.word)));
    byId('prize-actions').replaceChildren(back);
    show('prize');
  }

  function showEnd(state: EndState) {
    const best = strongestCast(state.history)!;
    byId('end-title').textContent = state.phase === 'won' ? 'すべての魔物を退けた' : `「${state.enemies[state.battle]}」に呑まれた`;
    byId('end-best').textContent = `もっとも強く輝いた呪文は「${best.title}」（${best.words.join('→')}）、${number(best.damage)}。`;
    byId('end-hand').textContent = `2つで始まった手札は、${state.hand.length}個に育った：${state.hand.map((c) => `${c.word}（${c.power}）`).join('、')}`;
    // すべて退けたら、手札全体の意味から、デッキに名前が付く
    const won = state.phase === 'won';
    byId('end-deck').hidden = !won;
    if (won) {
      const name = engine.deckName(state.hand);
      byId('deck-crest').replaceChildren(circleImage(name.then((word) => engine.wordCircle(word))));
      byId('deck-name').textContent = '';
      name.then((word) => { byId('deck-name').textContent = word; }, console.error);
    }
    byId('end-circle').replaceChildren(circleImage(engine.recall(best.words, best.powers).then((r) => r.circle)));
    byId<HTMLButtonElement>('end-keep').onclick = () => void keep(best, state.enemies[best.battle]!);
    byId('end-stolen').textContent = state.stolen.length ? `奪ったロゴス：${state.stolen.join('、')}` : '';
    byId('end-seed').textContent = `星図の番号：${state.seed}`;
    show('end');
  }

  byId<HTMLButtonElement>('again').onclick = () => void begin(randomSeed());
  await begin(firstSeed() ?? randomSeed());
}

main().catch((error) => {
  status.textContent = 'ロゴスを呼び集められませんでした。ページを開き直してください。';
  console.error(error);
});
