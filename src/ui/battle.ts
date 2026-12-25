// 戦いの画面。唱えるまでは、威力も関係も陣も見せない
import BATTLE from '../data/battle.json';
import type { EndState, FightingState, Omens, PrizeState } from '../game/game.ts';
import { byId, circleImage, element, replay, setAura, sparks } from './dom.ts';
import type { Engine } from './engine.ts';
import type { Keepsake } from './keepsake.ts';
import { EFFECT, KIND, NUMERALS, magic, number, showOmen } from './labels.ts';
import { css, mountCircle } from './svg.ts';
import { createTimeline, type Timeline } from './timeline.ts';
import type { CastResult } from './worker.ts';

type AfterCast = FightingState | PrizeState | EndState;

/** onFinish は、戦いが終わり、続きのボタンが押されたときに呼ばれる */
export function createBattle(engine: Engine, keep: Keepsake, onFinish: (state: PrizeState | EndState) => void) {
  const castButton = byId<HTMLButtonElement>('cast'), circle = byId<SVGSVGElement>('circle');
  const chant = byId('chant'), edges = byId('edges'), affinity = byId('affinity'), title = byId('title'), damage = byId('damage'), growth = byId('growth'), keepButton = byId<HTMLButtonElement>('keep');
  let state: AfterCast, selected: string[] = [], timeline: Timeline | null = null;
  let omens: Omens = { links: {}, alone: {} };

  /** 前の呪文の結果を片づけ、まだ何も描かれていない陣に戻す */
  function clearResult() {
    for (const e of [chant, edges, affinity, title, damage, growth]) e.replaceChildren();
    keepButton.hidden = true;
    const draw = (tag: string, values: Record<string, string | number>) => {
      const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [k, v] of Object.entries(values)) e.setAttribute(k, String(v));
      return e;
    };
    const rings = [186, 122, 50].map((r) => draw('circle', { cx: 200, cy: 200, r, class: 'empty-ring' }));
    // 選んだロゴスを、唱える順に右回りで浮かべる。並びだけを示し、関係は見せない
    const floating = selected.map((word, i) => {
      const angle = (i / BATTLE.maxWords) * Math.PI * 2 - Math.PI / 2;
      const text = draw('text', { x: 200 + 122 * Math.cos(angle), y: 200 + 122 * Math.sin(angle), class: 'floating', 'font-size': Math.min(30, 118 / word.length) });
      text.textContent = word;
      return text;
    });
    setAura(null);
    byId('stage').classList.add('empty');
    circle.replaceChildren(...rings, ...floating);
    circle.setAttribute('aria-label', 'まだ眠っている魔法陣');
  }

  function showStatus() {
    const max = BATTLE.hp[state.battle]!;
    byId('battle-number').textContent = `第${NUMERALS[state.battle]}の魔物／全${BATTLE.hp.length}体`;
    byId('hp-bar').style.width = `${(state.hp / max) * 100}%`;
    byId('hp-text').textContent = `生命 ${number(state.hp)}／${number(max)}　詠唱はあと${state.castsLeft}回`;
    byId('log').replaceChildren(...state.history.filter((c) => c.battle === state.battle).reverse()
      .map((c) => element('li', '', `「${c.title}」${c.words.join('→')}　${number(c.damage)}`)));
  }

  function showHand() {
    const fighting = state.phase === 'fighting';
    byId('order').replaceChildren(...selected.flatMap((word, i) => {
      const omen = omens.links[selected[i - 1]!]?.[word];
      return i ? [element('span', omen?.kind, ' → '), word] : [word];
    }));
    // 最後に選んだロゴスの次に置くと、どうなるか。もう置けないときは見せない
    const foreseen = fighting && !timeline && selected.length < BATTLE.maxWords ? omens.links[selected.at(-1)!] : undefined;
    // 選んだ組ごとの、魔物への効き目
    const strikes = !fighting || timeline ? [] : selected.length === 1
      ? [{ label: `「${selected[0]}」だけなら`, effect: omens.alone[selected[0]!], times: 0 }]
      : selected.slice(1).map((word, i) => ({ label: `${selected[i]}＋${word}`, ...omens.links[selected[i]!]?.[word] }));
    byId('strikes').replaceChildren(...strikes.flatMap(({ label, effect, times }) =>
      effect ? [element('span', '', `${label} `, element('b', effect, EFFECT[effect].mark), times ? `（${times + 1}度目）` : '')] : []));
    castButton.textContent = state.phase === 'prize' ? 'ロゴスを奪う' : !fighting ? '旅の結末へ' : selected.length ? '唱える' : `ロゴスを選ぶ（${BATTLE.maxWords}つまで）`;
    castButton.disabled = fighting && !selected.length;
    byId('hand').replaceChildren(...state.hand.map(({ word, power }) => {
      const at = selected.indexOf(word);
      const omen = at < 0 ? foreseen?.[word] : undefined, effect = omen?.effect;
      const mark = element('i', 'omen');
      showOmen(mark, omen);
      const button = element('button', omen ? `card foreseen ${omen.kind}` : 'card', mark, element('b', 'brush', word), element('span', '', magic(power)),
        element('em', at < 0 ? effect : '', at >= 0 ? `${at + 1}番目` : effect ? EFFECT[effect].mark + (omen!.times ? `（${omen!.times + 1}度目）` : '') : ''));
      button.setAttribute('aria-pressed', String(at >= 0));
      button.dataset.word = word;
      button.disabled = !fighting || timeline !== null || (at < 0 && selected.length >= BATTLE.maxWords);
      button.onclick = () => {
        selected = at >= 0 ? selected.filter((w) => w !== word) : [...selected, word];
        clearResult();
        showHand();
        byId('hand').querySelector<HTMLElement>(`[data-word="${CSS.escape(word)}"]`)?.focus();
      };
      return button;
    }));
  }

  /** 兆しを取り直す。一度ぶつけた組は、効き目が落ちる */
  function foresee() {
    omens = { links: {}, alone: {} };
    showHand();
    if (state.phase !== 'fighting') return;
    const now = state;
    engine.omens(now).then((found) => { if (state === now) { omens = found; showHand(); } }, console.error);
  }

  /** 結果を順に見せる：中心 → 辺ごとに外の輪 → 外形と名前 → 相性 → 威力 */
  async function reveal({ spell, grown, circle: drawing }: CastResult, names: string[], { wait }: Timeline) {
    byId('stage').classList.remove('empty');
    const view = mountCircle(circle, drawing);
    circle.setAttribute('aria-label', '描かれていく魔法陣');
    view.show(0);
    setAura(css(drawing.palette.main));
    chant.replaceChildren(names.join(' → '));
    await wait(600);
    chant.replaceChildren(spell.chant.opening);
    for (const [i, edge] of spell.edges.entries()) {
      view.show(i + 1);
      const { word, link, end } = spell.chant.clauses[i]!;
      chant.append(word, element('span', edge.kind, link), end);
      edges.append(element('span', edge.kind, `${names[i]}と${names[i + 1]}：${KIND[edge.kind]} ${number(edge.power)} `, element('b', edge.effect, `×${edge.rate.toFixed(1)}`)));
      await wait(950);
    }
    view.show(view.lastStep);
    circle.setAttribute('aria-label', `魔法陣「${spell.title}」`);
    title.textContent = `「${spell.title}」`;
    await wait(1000);
    affinity.textContent = `魔物への効き目 ×${spell.affinity.toFixed(1)}　${EFFECT[spell.effect].comment}`;
    await wait(800);
    sparks.volley(circle, byId('enemy-circle'), Math.min(1, spell.damage / BATTLE.hp[state.battle]!));
    await wait(520);
    damage.textContent = number(spell.damage);
    sparks.burst(byId('enemy-circle'));
    replay(byId('enemy-circle'), 'struck');
    if (grown.length) growth.textContent = `魔力が育った：${grown.map((g) => `${g.word} ${g.from}→${g.to}`).join('、')}`;
  }

  async function cast() {
    const names = selected, now = createTimeline();
    timeline = now;
    clearResult();
    showHand();
    castButton.textContent = '詠唱を急ぐ';
    if (innerWidth < 800) scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const result = await engine.cast(state, names);
      await reveal(result, names, now);
      state = result.state as AfterCast;
      selected = [];
      keepButton.hidden = false;
    } catch (error) {
      console.error(error);
      byId('stage').classList.remove('empty');
      affinity.textContent = '詠唱が途切れました。もう一度唱えてください。';
    }
    timeline = null;
    showStatus();
    foresee();
  }

  keepButton.onclick = () => void keep(state.history.at(-1)!, state.enemies[state.battle]!);
  castButton.onclick = () => {
    if (timeline) timeline.hurry();
    else if (state.phase !== 'fighting') onFinish(state);
    else if (selected.length) void cast();
  };

  return {
    start(next: FightingState) {
      state = next;
      selected = [];
      const enemy = next.enemies[next.battle]!;
      byId('enemy-name').textContent = enemy;
      byId('enemy-circle').replaceChildren(circleImage(engine.wordCircle(enemy)));
      clearResult();
      showStatus();
      foresee();
    },
  };
}
