// ゲームの画面。場面（始まり、道、戦い、奪う、イベント、結果、対戦の相手選び、対戦の結果）を切り替える
import BATTLE from '../data/battle.json';
import { handLimitOf, strongestCast, type EndState, type FightingState, type PathState, type PrizeState } from '../game/game.ts';
import { systemOf } from '../game/paths.ts';
import { createArena } from './arena.ts';
import { createBattle, describeCast, type Scene } from './battle.ts';
import { byId, choices, circleImage, element, replay, setAura, sparks } from './dom.ts';
import { startEngine } from './engine.ts';
import { createEventScene } from './event.ts';
import { createKeepsake } from './keepsake.ts';
import { sound } from './sound.ts';
import { loadDeck, saveDeck } from './storage.ts';
import { mountCircle } from './svg.ts';
import { NUMERALS, KIND, OMEN, REACH, SOURCE, magic, number, showOmen } from './labels.ts';

const SCENES = ['start', 'choose', 'path', 'fight', 'prize', 'event', 'end', 'arena', 'verdict'] as const;
const status = byId('status');
/** 始まりの画面に浮かべる陣の言葉。ゆっくり回すので、外形が丸いものにする */
const TITLE_WORD = '魔法';

function show(scene: (typeof SCENES)[number]) {
  if (scene !== 'fight') setAura(null);
  sparks.clear();
  replay(byId('veil'), 'lift');
  if (document.body.dataset.scene !== scene) sound.play('turn');
  // 旅の途中だけ、何体目かの道のりを見せる
  if (!['path', 'fight', 'prize', 'event'].includes(scene)) showTrack(null);
  document.body.dataset.scene = scene;
  for (const id of SCENES) byId(id).hidden = id !== scene;
  scrollTo({ top: 0 });
  byId(scene).querySelector<HTMLElement>('h1, h2')?.focus({ preventScroll: true });
}

/** 道のり。退けた魔物、いまの魔物、まだ見ぬ魔物を、灯の列で見せる */
function showTrack(battle: number | null, cleared = false) {
  const track = byId('track'), total = BATTLE.hp.length;
  track.hidden = battle === null;
  if (battle === null) return;
  track.setAttribute('aria-label', `道のり：全${total}体のうち、第${NUMERALS[battle]}の魔物${cleared ? 'を退けた' : ''}`);
  track.replaceChildren(...BATTLE.hp.map((_, i) => element('li', i < battle || (cleared && i === battle) ? 'done' : i === battle ? 'now' : '', element('span', '', NUMERALS[i]!))));
}

/** 最初の1周だけ、アドレスの ?seed=数字 で種を指定できる */
function firstSeed(): number | null {
  const text = new URLSearchParams(location.search).get('seed');
  return text && /^\d{1,9}$/.test(text) ? Number(text) : null;
}
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000_000;

const guide = byId<HTMLDialogElement>('guide');
const speaker = byId<HTMLButtonElement>('sound');
const showSpeaker = () => { speaker.textContent = sound.on ? '音 ●' : '音 ○'; speaker.setAttribute('aria-label', '効果音'); speaker.setAttribute('aria-pressed', String(sound.on)); };
speaker.onclick = () => { sound.toggle(); showSpeaker(); };
showSpeaker();
// 戦いの札と詠唱には専用の音がある。ほかのボタンは、まとめて同じ音にする
addEventListener('click', (e) => { if ((e.target as Element).closest('button, summary') && !(e.target as Element).closest('#panel')) sound.play('tap'); });
byId<HTMLButtonElement>('help').onclick = () => guide.showModal();
byId<HTMLButtonElement>('guide-close').onclick = () => guide.close();

async function main() {
  const engine = await startEngine((bytes) => { status.textContent = `ロゴスを呼び集めています（${(bytes / 1e6).toFixed(1)}MB）`; });
  mountCircle(byId<SVGSVGElement>('emblem'), await engine.wordCircle(TITLE_WORD));
  const keep = createKeepsake(engine);
  const battle = createBattle(engine, keep);
  const arena = createArena(engine, battle, show);
  byId<HTMLButtonElement>('leave-arena').onclick = () => show('start');
  for (const id of ['to-arena', 'end-arena']) byId<HTMLButtonElement>(id).onclick = () => void arena.open();

  /** 旅の戦いを、戦いの画面に渡す形にする */
  function sceneOf(state: FightingState | PrizeState | EndState): Scene {
    const max = BATTLE.hp[state.battle]!;
    return {
      caster: state, gauge: state.hp / max, impact: (damage) => damage / max,
      heading: systemOf(BATTLE.enemies, state.enemies[state.battle]!) ?? '旅の終わり',
      status: `生命 ${number(state.hp)}／${number(max)}`,
      castsLeft: state.castsLeft, mortal: true, opening: state.battle === BATTLE.hp.length - 1 ? '最後の魔物' : `第${NUMERALS[state.battle]}の魔物`,
      log: state.history.filter((c) => c.battle === state.battle).reverse().map(describeCast),
      finish: state.phase === 'fighting' ? null : state.phase === 'prize' ? { label: 'ロゴスを奪う', go: () => showPrizes(state) } : { label: '旅の結末へ', go: () => showEnd(state) },
      async cast(names) {
        const { state: next, ...result } = await engine.cast(state, names);
        return { result, next: sceneOf(next as FightingState | PrizeState | EndState) };
      },
    };
  }

  const event = createEventScene(engine, () => show('event'), (state) => void showPaths(state));
  const choosing = byId('choose-text');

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
      choosing.textContent = pair ? `「${selected.join('」と「')}」は${KIND[pair.kind]}${OMEN[pair.kind].repeat(pair.level)}。${pair.level ? 'この2つで旅立ちますか' : '結びつきが弱く、はじめの魔物にも苦しみそうです'}`
        : selected.length ? 'もう1つ選んでください。札の印は、いま選んだロゴスとの相性です。' : '漂うロゴスから、旅に連れていく2つを選んでください。';
    }
    choices([depart], async () => { await showPaths(await engine.chooseHand(state, selected)); });
    byId('offers').replaceChildren(...cards.map((c) => c.card));
    update();
    show('choose');
  }

  /** 並んだ魔物から、挑む1体を選ぶ。札の下に、いまの手札での通りやすさが浮かぶ */
  async function showPaths(state: PathState) {
    const last = state.battle === BATTLE.hp.length - 1, omens = await engine.pathOmens(state);
    byId('path-title').textContent = last ? '最後の魔物が待つ' : '道が分かれている';
    byId('path-text').textContent = `挑む魔物を1体選んでください。印は、いまの手札でどれくらい通りそうかの兆しです。退けると、その魔物にちなんだロゴスを奪えます。`;
    const cards = state.paths.map((enemy, i) => element('button', 'prize foe', circleImage(engine.wordCircle(enemy)), element('b', 'brush', enemy),
      element('span', '', systemOf(BATTLE.enemies, enemy) ?? '旅の終わり'), element('span', `reach ${omens[i]}`, REACH[omens[i]!])));
    byId('paths').replaceChildren(...choices(cards, async (i) => { battle.start(sceneOf(await engine.choosePath(state, i))); show('fight'); }));
    byId('path-hand').replaceChildren(...state.hand.map((c) => element('span', '', element('b', 'brush', c.word), String(c.power))));
    showTrack(state.battle);
    show('path');
  }

  function showPrizes(state: PrizeState) {
    const limit = handLimitOf({}), full = state.hand.length >= limit;
    const take = async (index: number | null, discard: string | null = null) => event.start(await engine.takePrize(state, index, discard));
    byId('prize-title').textContent = `「${state.enemies[state.battle]}」を退けた`;
    byId('prize-text').textContent = `ロゴスを1つ奪い、手札に加えられます。その魔力は、いまの手札の平均より少し強くなります。手札は${state.hand.length}個で、${limit}個まで携えられます。`;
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
    showTrack(state.battle, true);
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

  /** デッキに名前を付けて見せる。残しているデッキがなければそのまま残し、あれば入れ替えるかを選ばせる */
  async function nameDeck({ hand }: EndState) {
    const message = byId('deck-message'), save = byId<HTMLButtonElement>('save-deck');
    byId('deck-name').textContent = message.textContent = '';
    save.hidden = true;
    const [deck, old] = await Promise.all([engine.openDeck(hand), loadDeck(engine)]);
    byId('deck-name').textContent = deck.name;
    byId('deck-crest').replaceChildren(circleImage(engine.wordCircle(deck.name)));
    const store = () => {
      const saved = saveDeck(deck);
      message.textContent = saved ? 'このデッキをブラウザに残しました。対戦で使えます。' : 'このブラウザには、デッキを残せませんでした。';
      save.hidden = saved;
    };
    save.onclick = store;
    if (!old) store();
    else { save.hidden = false; message.textContent = `いまは「${old.name}」のデッキを残しています。残せるのは1つだけで、このデッキを残すと入れ替わります。`; }
  }

  function showEnd(state: EndState) {
    const best = strongestCast(state.history)!;
    byId('end-title').textContent = state.phase === 'won' ? 'すべての魔物を退けた' : `「${state.enemies[state.battle]}」に呑まれた`;
    byId('end-best').textContent = `もっとも強く輝いた呪文は「${best.title}」（${best.words.join('→')}）、${number(best.damage)}。`;
    byId('end-hand').textContent = `2つで始まった手札は、${state.hand.length}個に育った：${state.hand.map((c) => `${c.word}（${c.power}）`).join('、')}`;
    // すべて退けたら、手札全体の意味から、デッキに名前が付く
    const won = state.phase === 'won';
    byId('end-deck').hidden = !won;
    if (won) void nameDeck(state).catch(console.error);
    byId('end-circle').replaceChildren(circleImage(engine.recall(best.words, best.powers).then((r) => r.circle)));
    byId<HTMLButtonElement>('end-keep').onclick = () => void keep(best, state.enemies[best.battle]!);
    byId('end-stolen').textContent = state.stolen.length ? `奪ったロゴス：${state.stolen.join('、')}` : '';
    byId('end-seed').textContent = `星図の番号：${state.seed}`;
    show('end');
  }

  byId<HTMLButtonElement>('again').onclick = () => void begin(randomSeed());
  let seed = firstSeed();
  byId<HTMLButtonElement>('begin').onclick = () => { void begin(seed ?? randomSeed()); seed = null; };
  status.textContent = '';
  byId('menu').hidden = false;
}

main().catch((error) => {
  status.textContent = 'ロゴスを呼び集められませんでした。ページを開き直してください。';
  console.error(error);
});
