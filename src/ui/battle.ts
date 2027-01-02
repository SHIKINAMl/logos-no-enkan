// 戦いの画面。唱えるまでは、威力も関係も陣も見せない
import BATTLE from '../data/battle.json';
import type { CastRecord, Caster, Omens } from '../game/game.ts';
import { byId, circleImage, element, replay, setAura, sparks } from './dom.ts';
import type { Engine } from './engine.ts';
import type { Keepsake } from './keepsake.ts';
import { EFFECT, KIND, NUMERALS, OMEN, magic, number, showOmen } from './labels.ts';
import { sound } from './sound.ts';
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
  /** あと何回唱えられるか */
  castsLeft: number;
  /** 棒が敵の生命か。対戦では、威力の割合を表すだけなので、当たった分を減らさず、倒れる動きも見せない */
  mortal: boolean;
  /** 始まりに大きく出す文 */
  opening: string;
  /** これまでに唱えた呪文の一覧。新しい順 */
  log: string[];
  /** もう唱えられないときの、続きのボタンの文と、押したときの動き。唱えられる間は null */
  finish: { label: string; go: () => void } | null;
  /** 唱える。画面で見せる結果と、その後の様子を返す。echo は、結果のあとに添える一文 */
  cast: (names: string[]) => Promise<{ result: Casting; next: Scene; echo?: string }>;
  /** 威力の大きさ（0〜1）。光の量に使う */
  impact: (damage: number) => number;
}
/** 陣の写しが魔物に届くまでの時間 */
const FLIGHT = 420;
export const describeCast = (c: CastRecord) => `「${c.title}」${c.words.join('→')}　${number(c.damage)}`;

export function createBattle(engine: Engine, keep: Keepsake) {
  const castButton = byId<HTMLButtonElement>('cast'), circle = byId<SVGSVGElement>('circle');
  const chant = byId('chant'), edges = byId('edges'), affinity = byId('affinity'), title = byId('title'), pops = byId('pops'), growth = byId('growth'), keepButton = byId<HTMLButtonElement>('keep');
  let scene: Scene, selected: string[] = [], timeline: Timeline | null = null;
  let omens: Omens = { links: {}, alone: {} };
  const fight = byId('fight'), enemyCircle = byId('enemy-circle');
  /** 手札の札。選ぶたびに作り直すと動きが途切れるので、手札が変わるまで使い回す */
  let cards = new Map<string, ReturnType<typeof createCard>>();

  /** 前の呪文の結果を片づけ、まだ何も描かれていない陣に戻す */
  function clearResult() {
    for (const e of [chant, edges, affinity, title, pops, growth, byId('echo')]) e.replaceChildren();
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

  const setGauge = (rate: number) => { for (const id of ['hp-bar', 'hp-ghost']) byId(id).style.width = `${rate * 100}%`; };

  function showStatus() {
    byId('battle-number').textContent = scene.heading;
    setGauge(scene.gauge);
    byId('hp-text').textContent = scene.status;
    byId('log').replaceChildren(...scene.log.map((line) => element('li', '', line)));
    byId('records').hidden = !scene.log.length;
    // 残りの詠唱を、灯の数で見せる
    const casts = byId('casts');
    casts.setAttribute('aria-label', `詠唱はあと${scene.castsLeft}回`);
    casts.setAttribute('role', 'img');
    casts.replaceChildren(...Array.from({ length: BATTLE.castsPerBattle }, (_, i) => element('i', i < scene.castsLeft ? 'lit' : '')));
    // 灯が減るほど、闇が迫る
    fight.style.setProperty('--dread', scene.mortal && scene.gauge > 0 ? String(1 - scene.castsLeft / BATTLE.castsPerBattle) : '0');
    enemyCircle.classList.toggle('wounded', scene.mortal && scene.gauge < .35);
  }

  function choose(word: string) {
    if (selected.includes(word)) sound.play('drop'); else sound.play('pick', selected.length, omens.links[selected.at(-1)!]?.[word]?.kind);
    selected = selected.includes(word) ? selected.filter((w) => w !== word) : [...selected, word];
    clearResult();
    showHand();
  }

  /** 縦長の札。中身は showHand で書き換える */
  function createCard(word: string) {
    const mark = element('i', 'omen'), power = element('span'), effect = element('em');
    const name = element('b', 'brush', word), button = element('button', 'card', mark, circleImage(engine.wordCircle(word)), name, power, effect);
    name.style.setProperty('--n', String(word.length));
    button.dataset.word = word;
    button.onclick = () => choose(word);
    return { button, mark, power, effect };
  }

  /** 詠唱の枠。選んだ順に並べ、間に結びつきと効き目を出す。枠を押すと外せる */
  function showSlots(active: boolean) {
    const list: Node[] = [];
    for (let i = 0; i < BATTLE.maxWords; i++) {
      const word = selected[i];
      if (i) {
        const omen = word === undefined ? undefined : omens.links[selected[i - 1]!]?.[word];
        list.push(element('div', omen ? `link ${omen.kind}` : 'link', element('i', '', omen ? OMEN[omen.kind].repeat(omen.level) || '…' : ''),
          element('b', omen?.effect, omen ? EFFECT[omen.effect].mark.charAt(0) : '')));
      }
      if (word === undefined) { list.push(element('div', 'slot', NUMERALS[i]!)); continue; }
      const slot = element('button', 'slot filled brush', word);
      slot.style.setProperty('--n', String(word.length));
      slot.setAttribute('aria-label', `${i + 1}番目の「${word}」を外す`);
      slot.disabled = !active;
      slot.onclick = () => { choose(word); cards.get(word)?.button.focus(); };
      list.push(slot);
    }
    byId('slots').replaceChildren(...list);
  }

  function showHand() {
    const fighting = !scene.finish, active = fighting && !timeline;
    fight.classList.toggle('casting', timeline !== null);
    showSlots(active);
    // 最後に選んだロゴスの次に置くと、どうなるか。もう置けないときは見せない
    const foreseen = active && selected.length < BATTLE.maxWords ? omens.links[selected.at(-1)!] : undefined;
    // 選んだ組ごとの、魔物への効き目。枠の印と同じことを、読み上げ用に文で出す
    const strikes = !active ? [] : selected.length === 1
      ? [{ label: `「${selected[0]}」だけなら`, effect: omens.alone[selected[0]!], times: 0 }]
      : selected.slice(1).map((word, i) => ({ label: `${selected[i]}＋${word}`, ...omens.links[selected[i]!]?.[word] }));
    byId('strikes').textContent = strikes.flatMap(({ label, effect, times }) => (effect ? [`${label} ${EFFECT[effect].mark}${times ? `（${times + 1}度目）` : ''}`] : [])).join('、');
    castButton.textContent = scene.finish ? scene.finish.label : selected.length ? '唱える' : 'ロゴスを選ぶ';
    castButton.disabled = fighting && !selected.length;
    castButton.classList.toggle('ready', !castButton.disabled && !timeline);

    const { hand } = scene.caster;
    if (hand.length !== cards.size || hand.some((c) => !cards.has(c.word))) {
      cards = new Map(hand.map(({ word }) => [word, createCard(word)]));
      byId('hand').replaceChildren(...[...cards.values()].map(({ button }, i) => { button.style.setProperty('--i', String(i)); return button; }));
      byId('hand').style.setProperty('--count', String(hand.length));
    }
    for (const { word, power } of hand) {
      const card = cards.get(word)!, at = selected.indexOf(word), omen = at < 0 ? foreseen?.[word] : undefined;
      const alone = selected.length === 1 && at === 0 && active ? omens.alone[word] : undefined, effect = omen?.effect ?? alone;
      showOmen(card.mark, omen);
      card.power.textContent = magic(power);
      card.effect.className = effect ?? '';
      card.effect.textContent = effect ? EFFECT[effect].mark + (omen?.times ? `（${omen.times + 1}度目）` : '') : at >= 0 ? `${at + 1}番目` : '';
      card.button.className = omen ? `card foreseen ${omen.kind}` : 'card';
      card.button.setAttribute('aria-pressed', String(at >= 0));
      card.button.disabled = !active || (at < 0 && selected.length >= BATTLE.maxWords);
    }
  }

  /** 兆しを取り直す。一度ぶつけた組は、効き目が落ちる */
  function foresee() {
    omens = { links: {}, alone: {} };
    showHand();
    if (scene.finish) return;
    const now = scene;
    engine.omens(now.caster).then((found) => { if (scene === now) { omens = found; showHand(); } }, console.error);
  }

  /** 魔物の上に、当たった数を浮かべる */
  function pop(text: string, className: string, offset = 0) {
    const e = element('b', `brush ${className}`, text);
    e.style.setProperty('--x', `${offset}%`);
    pops.append(e);
  }

  /** 陣の写しを飛ばし、魔物に刻みつける。当たるまでが FLIGHT */
  function launch(impact: number) {
    const from = circle.getBoundingClientRect(), to = enemyCircle.getBoundingClientRect(), copy = circle.cloneNode(true) as SVGSVGElement;
    for (const name of ['id', 'class', 'role', 'aria-label']) copy.removeAttribute(name);
    copy.setAttribute('aria-hidden', 'true');
    const shot = element('div', 'shot', copy), x = to.x + to.width / 2 - from.x - from.width / 2, y = to.y + to.height / 2 - from.y - from.height / 2, size = to.width / from.width;
    Object.assign(shot.style, { left: `${from.x}px`, top: `${from.y}px`, width: `${from.width}px`, height: `${from.height}px` });
    fight.append(shot);
    const pose = (k: number, lie: number, turn: number, scale: number) => `translate(${x * k}px, ${y * k}px) perspective(900px) rotateX(${lie}deg) rotateZ(${turn}deg) scale(${scale})`;
    const hit = FLIGHT / (FLIGHT + 520), large = size * (1.05 + .35 * impact);
    shot.animate([
      { transform: pose(0, 0, 0, 1), opacity: .9, easing: 'ease-out' },
      { transform: pose(-.06, 48, -25, 1.12), opacity: 1, offset: hit * .45, easing: 'ease-in' },
      { transform: pose(1, 0, 70, large), opacity: 1, offset: hit, easing: 'ease-out' },
      { transform: pose(1, 0, 84, large * 1.18), opacity: 0 },
    ], FLIGHT + 520).finished.catch(() => {}).finally(() => shot.remove());
  }

  /** 辺ごとに光を撃ち込み、最後に陣そのものを叩きつける */
  async function strike({ spell }: Casting, after: Scene, now: Timeline) {
    const { wait } = now;
    const hits = spell.edges.length ? spell.edges.map((e) => ({ amount: e.power * e.rate, effect: e.effect })) : [{ amount: spell.damage, effect: spell.effect }];
    const total = hits.reduce((sum, h) => sum + h.amount, 0) || 1, impact = Math.min(1, scene.impact(spell.damage)), from = scene.gauge;
    let done = 0;
    for (const [i, { amount, effect }] of hits.entries()) {
      // その組を描いた線から撃つ。組の関係で、光の形が変わる
      const kind = spell.edges[i]?.kind ?? 'unrelated';
      sparks.shoot(circle, enemyCircle, kind, Math.min(1, impact * (amount / total) + .1), hits.length > 1 ? i + 1 : undefined);
      sound.play('volley', kind);
      await wait(430);
      done += amount;
      if (hits.length > 1) pop(number(amount), `hit ${effect}`, (i - (hits.length - 1) / 2) * 30);
      if (scene.mortal) byId('hp-bar').style.width = `${(from + (after.gauge - from) * (done / total)) * 100}%`;
      sparks.strike(enemyCircle, effect, impact * .25);
      if (hits.length > 1) sound.play('hit', effect);
      replay(enemyCircle, 'struck');
      await wait(190);
    }
    await wait(hits.length > 1 ? 260 : 0);
    pops.replaceChildren();
    if (!now.hurried) { launch(impact); sound.play('launch'); }
    await wait(FLIGHT);
    sound.play('slam', impact, spell.effect);
    pop(number(spell.damage), `total ${spell.effect}`);
    pop(EFFECT[spell.effect].mark.slice(2), `verdict ${spell.effect}`);
    fight.style.setProperty('--shake', `${3 + 13 * impact}px`);
    replay(fight, 'quake');
    if (impact > .3) replay(byId('flash'), 'lit');
    sparks.strike(enemyCircle, spell.effect, impact);
    replay(enemyCircle, 'struck');
    setGauge(after.gauge);
    if (scene.mortal) byId('hp-text').textContent = after.status;
  }

  /** 結果を順に見せる：中心 → 辺ごとに外の輪 → 外形と名前 → 撃ち込み → 育ち */
  async function reveal({ spell, grown, circle: drawing }: Casting, after: Scene, names: string[], now: Timeline) {
    const { wait } = now;
    byId('stage').classList.remove('empty');
    const view = mountCircle(circle, drawing);
    circle.setAttribute('aria-label', '描かれていく魔法陣');
    view.show(0);
    if (!now.hurried) sparks.gather(circle, 70, 0);
    sound.play('weave', 0);
    setAura(css(drawing.palette.main));
    chant.replaceChildren(names.join(' → '));
    await wait(500);
    chant.replaceChildren(spell.chant.opening);
    for (const [i, edge] of spell.edges.entries()) {
      view.show(i + 1);
      if (!now.hurried) sparks.gather(circle, 70, i + 1);
      sound.play('weave', i + 1, edge.kind);
      replay(circle, 'pulse');
      const { word, link, end } = spell.chant.clauses[i]!;
      chant.append(word, element('span', edge.kind, link), end);
      await wait(800);
    }
    view.show(view.lastStep);
    sparks.burst(circle);
    sound.play('weave', view.lastStep);
    replay(circle, 'pulse');
    circle.setAttribute('aria-label', `魔法陣「${spell.title}」`);
    title.textContent = `「${spell.title}」`;
    await wait(900);
    await strike({ spell, grown, circle: drawing }, after, now);
    edges.replaceChildren(...spell.edges.map((edge, i) =>
      element('span', edge.kind, `${names[i]}と${names[i + 1]}：${KIND[edge.kind]} ${number(edge.power)} `, element('b', edge.effect, `×${edge.rate.toFixed(1)}`))));
    affinity.textContent = `威力 ${number(spell.damage)}（効き目 ×${spell.affinity.toFixed(1)}）　${EFFECT[spell.effect].comment}`;
    if (scene.mortal && after.gauge <= 0) {
      await wait(800);
      const fallen = enemyCircle.querySelector('svg');
      if (fallen) sparks.shatter(fallen, 220);
      sound.play('shatter');
      enemyCircle.classList.add('fallen');
      showBanner('退けた', scene.caster.enemies[scene.caster.battle]!);
      await wait(900);
    } else if (scene.mortal && after.finish) { sound.play('doom'); showBanner('灯が尽きた', '闇に呑まれる'); }
    if (grown.length) growth.textContent = `魔力が育った：${grown.map((g) => `${g.word} ${g.from}→${g.to}`).join('、')}`;
    if (grown.length && after.gauge > 0) sound.play('grow');
    for (const g of grown) cards.get(g.word)?.button.append(element('small', '', `+${g.to - g.from}`));
  }

  function showBanner(small: string, large: string) {
    byId('banner').replaceChildren(element('div', '', element('span', '', small), element('b', 'brush', large)));
  }

  async function cast() {
    const names = selected, now = createTimeline();
    timeline = now;
    clearResult();
    showHand();
    castButton.textContent = '詠唱を急ぐ';
    for (const { button } of cards.values()) button.querySelector('small')?.remove();
    try {
      const { result, next, echo } = await scene.cast(names);
      await reveal(result, next, names, now);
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
      const drawing = engine.wordCircle(enemy);
      enemyCircle.classList.remove('fallen', 'struck');
      enemyCircle.replaceChildren(circleImage(drawing));
      // 魔物の側の闇を、その魔物の陣の色に染める
      drawing.then((c) => { if (scene === next) fight.style.setProperty('--foe-glow', css(c.palette.main)); }, console.error);
      cards = new Map();
      byId<HTMLDetailsElement>('records').open = false;
      showBanner(next.opening, enemy);
      sound.play('appear');
      clearResult();
      showStatus();
      foresee();
    },
  };
}
