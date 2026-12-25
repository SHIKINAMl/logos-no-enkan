// 戦いの画面。唱えるまでは、威力も関係も陣も見せない
import BATTLE from '../data/battle.json';
import type { CastRecord, Caster, Omens } from '../game/game.ts';
import { byId, circleImage, element, replay, setAura, sparks } from './dom.ts';
import type { Engine } from './engine.ts';
import type { Keepsake } from './keepsake.ts';
import { EFFECT, KIND, magic, number, showOmen } from './labels.ts';
import { css, mountCircle } from './svg.ts';
import { createTimeline, type Timeline } from './timeline.ts';
import type { Casting } from './worker.ts';

/** 唱える側の、いまの様子。旅の戦いと対戦とで、中身を差し替える */
export interface Scene {
  caster: Caster;
  /** 敵の名前の上に出す文 */
  heading: string;
  /** 棒の長さ（0〜1）と、その下の文 */
  gauge: number;
  status: string;
  /** これまでに唱えた呪文の一覧。新しい順 */
  log: string[];
  /** もう唱えられないときの、続きのボタンの文と、押したときの動き。唱えられる間は null */
  finish: { label: string; go: () => void } | null;
  /** 唱える。画面で見せる結果と、その後の様子を返す。echo は、結果のあとに添える一文 */
  cast: (names: string[]) => Promise<{ result: Casting; next: Scene; echo?: string }>;
  /** 威力の大きさ（0〜1）。光の量に使う */
  impact: (damage: number) => number;
}
export const describeCast = (c: CastRecord) => `「${c.title}」${c.words.join('→')}　${number(c.damage)}`;

export function createBattle(engine: Engine, keep: Keepsake) {
  const castButton = byId<HTMLButtonElement>('cast'), circle = byId<SVGSVGElement>('circle');
  const chant = byId('chant'), edges = byId('edges'), affinity = byId('affinity'), title = byId('title'), damage = byId('damage'), growth = byId('growth'), keepButton = byId<HTMLButtonElement>('keep');
  let scene: Scene, selected: string[] = [], timeline: Timeline | null = null;
  let omens: Omens = { links: {}, alone: {} };

  /** 前の呪文の結果を片づけ、まだ何も描かれていない陣に戻す */
  function clearResult() {
    for (const e of [chant, edges, affinity, title, damage, growth, byId('echo')]) e.replaceChildren();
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
    byId('battle-number').textContent = scene.heading;
    byId('hp-bar').style.width = `${scene.gauge * 100}%`;
    byId('hp-text').textContent = scene.status;
    byId('log').replaceChildren(...scene.log.map((line) => element('li', '', line)));
  }

  function showHand() {
    const fighting = !scene.finish;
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
    castButton.textContent = scene.finish ? scene.finish.label : selected.length ? '唱える' : `ロゴスを選ぶ（${BATTLE.maxWords}つまで）`;
    castButton.disabled = fighting && !selected.length;
    byId('hand').replaceChildren(...scene.caster.hand.map(({ word, power }) => {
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
    if (scene.finish) return;
    const now = scene;
    engine.omens(now.caster).then((found) => { if (scene === now) { omens = found; showHand(); } }, console.error);
  }

  /** 結果を順に見せる：中心 → 辺ごとに外の輪 → 外形と名前 → 相性 → 威力 */
  async function reveal({ spell, grown, circle: drawing }: Casting, names: string[], { wait }: Timeline) {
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
    sparks.volley(circle, byId('enemy-circle'), Math.min(1, scene.impact(spell.damage)));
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
      const { result, next, echo } = await scene.cast(names);
      await reveal(result, names, now);
      if (echo) byId('echo').textContent = echo;
      scene = next;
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

  keepButton.onclick = () => void keep(scene.caster.history.at(-1)!, scene.caster.enemies[scene.caster.battle]!);
  castButton.onclick = () => {
    if (timeline) timeline.hurry();
    else if (scene.finish) scene.finish.go();
    else if (selected.length) void cast();
  };

  return {
    start(next: Scene) {
      scene = next;
      selected = [];
      const enemy = next.caster.enemies[next.caster.battle]!;
      byId('enemy-name').textContent = enemy;
      byId('enemy-circle').replaceChildren(circleImage(engine.wordCircle(enemy)));
      clearResult();
      showStatus();
      foresee();
    },
  };
}
