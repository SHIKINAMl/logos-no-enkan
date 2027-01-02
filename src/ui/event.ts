// 戦いの合間の画面：決まった儀式で材料の組み合わせを試す → 迎える1つを選ぶ → 捧げる陣を選ぶ → 陣が生まれ変わる
import type { Circle } from '../circle/compose.ts';
import type { Card } from '../core/spell.ts';
import { TRIES, describeEvent, sameMaterials } from '../game/events.ts';
import type { ChangedState, EventState, PathState } from '../game/game.ts';
import { byId, choices, circleImage, element, replay, setAura, sparks } from './dom.ts';
import type { Engine } from './engine.ts';
import { magic, titled } from './labels.ts';
import { sound } from './sound.ts';
import { glintsOf } from './sparks.ts';
import { css } from './svg.ts';
import { createTimeline } from './timeline.ts';

/** 儀式の場での、材料の陣の置き場所（陣の幅を100とする） */
const PLACES: Record<number, [x: number, y: number][]> = { 2: [[-74, 0], [74, 0]], 3: [[-78, 16], [0, -44], [78, 16]] };

/** show は、この場面を画面に出す。onDone は、次の敵が待つ道へ進むときに呼ばれる */
export function createEventScene(engine: Engine, show: () => void, onDone: (state: PathState) => void) {
  const title = byId('event-title'), text = byId('event-text'), body = byId('event-body'), actions = byId('event-actions');

  function render(heading: string | HTMLElement, description: string, content: Node[], buttons: HTMLButtonElement[]) {
    title.replaceChildren(heading);
    text.textContent = description;
    body.replaceChildren(...content);
    actions.replaceChildren(...buttons);
    show();
  }
  const picture = (word: string) => circleImage(engine.wordCircle(word));
  const wordCard = ({ word, power }: Card, ...lines: string[]) => element('button', 'prize',
    picture(word), element('b', 'brush', word), ...[magic(power), ...lines].map((l) => element('span', '', l)));
  const onward = (label: string, state: EventState | ChangedState, className = '') =>
    choices([element('button', className, label)], async () => { setAura(null); onDone(await engine.proceed(state)); })[0]!;
  const heading = (event: EventState['event']) => { const { name, ruby } = describeEvent(event); return titled({ title: name, ruby }); };

  /** 材料を選んで試す。試した結果は下に並べ、見比べて1つを迎える */
  function showRite(state: EventState) {
    const { text: what, roles } = describeEvent(state.event), left = TRIES - state.trials.length;
    let selected: string[] = [];
    const prompt = element('p', 'prompt'), grid = element('div', 'word-grid');
    prompt.setAttribute('aria-live', 'polite');
    const attempt = choices([element('button', 'go', '試す')], async () => {
      const next = await engine.tryEvent(state, selected);
      // 選んだ陣の線から光を拾っておき、現れた幻へ流し込む
      const lights = cards.filter((c) => selected.includes(c.word)).flatMap((c) => glintsOf(c.image, 60));
      showRite(next);
      const ghost = body.querySelector<SVGSVGElement>('.trials > :last-child svg');
      if (!ghost) return;
      await engine.wordCircle(next.trials.at(-1)!.born.word); // 陣が描かれるのを待つ
      sound.play('weave', next.trials.length * 2);
      ghost.parentElement!.classList.add('fresh');
      sparks.pour(lights, glintsOf(ghost, 120), .8);
    })[0]!;

    const cards = state.hand.map(({ word, power }) => {
      const role = element('em'), image = picture(word), button = element('button', 'card material', image, element('b', 'brush', word), element('span', '', magic(power)), role);
      button.onclick = () => {
        const on = selected.includes(word);
        sound.play(on ? 'drop' : 'pick', selected.length);
        selected = on ? selected.filter((w) => w !== word) : [...selected, word];
        update();
      };
      return { word, role, image, button };
    });
    grid.replaceChildren(...cards.map((c) => c.button));
    function update() {
      const role = roles[selected.length], tried = state.trials.some((t) => sameMaterials(state.event, t.words, selected));
      prompt.textContent = tried ? 'その組み合わせは、もう試しました' : role ? `「${role}」を選んでください（あと${left}回試せます）` : `「${selected.join('」と「')}」で試しますか`;
      attempt.disabled = role !== undefined || tried;
      for (const c of cards) {
        const at = selected.indexOf(c.word);
        c.role.textContent = roles[at] ?? '';
        c.button.setAttribute('aria-pressed', String(at >= 0));
        c.button.disabled = at < 0 && role === undefined;
      }
    }
    const born = state.trials.map((t, i) => { const b = wordCard(t.born, t.words.join('、')); b.onclick = () => showOffering(state, i); return b; });
    const results = born.length ? [element('p', 'prompt', left ? '幻を見比べて、迎えるロゴスを選ぶか、別の組み合わせを試してください' : '幻を見比べて、迎えるロゴスを1つ選んでください'), element('div', 'prizes trials', ...born)] : [];
    if (left) update();
    render(heading(state.event), `${what}${TRIES}回まで幻を見て、気に入った1つを迎えられます。迎えるときは、材料の陣を1つ捧げます。`,
      [...results, ...(left ? [prompt, grid] : [])], [...(left ? [attempt] : []), onward('迎えずに立ち去る', state)]);
  }

  /** 迎えるロゴスを決めた後に、材料のうち、どの陣を捧げるかを選ぶ */
  function showOffering(state: EventState, index: number) {
    const { words, born } = state.trials[index]!;
    const cards = words.map((w) => wordCard(state.hand.find((c) => c.word === w)!, 'この陣を捧げる'));
    const row = element('div', 'prizes offerings', ...cards), back = element('button', '', '戻る');
    row.style.setProperty('--count', String(words.length));
    choices([...cards, back], async (i) => {
      const offering = words[i];
      if (offering === undefined) showRite(state); else await perform(await engine.chooseTrial(state, index, offering));
    });
    render(`「${born.word}」を迎える`, `捧げた陣はほどけて、魔力${born.power}の「${born.word}」の陣に生まれ変わります。捧げたロゴスは手札から失われ、ほかの材料は残ります。`,
      [row], [back]);
  }

  /** 儀式：材料の陣が秘儀の形に動く → 捧げた陣がほどける → その光が、新しい陣の線になる */
  async function perform(state: ChangedState) {
    const { trial: { words, born }, offering, event } = state, now = createTimeline(), { wait } = now;
    const places = PLACES[words.length]!, drawn = await Promise.all([...words, born.word].map((w) => engine.wordCircle(w)));
    const figure = (word: string, circle: Circle, className: string) => {
      const image = circleImage(Promise.resolve(circle)), e = element('figure', className, image, element('figcaption', 'brush', word));
      return { e, image, color: css(circle.palette.main) };
    };
    const materials = words.map((w, i) => figure(w, drawn[i]!, `material ${w === offering ? 'offered' : 'guide'}`));
    materials.forEach(({ e }, i) => { const [x, y] = places[i]!; for (const [k, v] of Object.entries({ x, y })) e.style.setProperty(`--${k}`, `${v}%`); });
    // 導く陣は、捧げる陣の左右に分かれて退く
    const guides = materials.filter((m) => !m.e.classList.contains('offered'));
    guides.forEach(({ e }, i) => e.style.setProperty('--rest', `${guides.length > 1 ? (i ? 86 : -86) : words[0] === offering ? 86 : -86}%`));
    const newborn = figure(born.word, drawn.at(-1)!, 'newborn'), given = materials[words.indexOf(offering)]!;
    const altar = element('div', `altar ${event}`, ...materials.map((m) => m.e), newborn.e), line = element('p', 'prompt', `「${offering}」を捧げる`);
    line.setAttribute('aria-live', 'polite');
    const hurry = element('button', '', '儀式を急ぐ');
    hurry.onclick = () => now.hurry();
    const phase = (name: string) => { altar.dataset.phase = name; };
    phase('enter');
    render(heading(event), '', [altar, line], [hurry]);
    await new Promise((done) => setTimeout(done, 30)); // 陣がはじめの場所に置かれるのを待つ
    setAura(given.color);

    phase('stand');
    sound.play('weave', 0);
    await wait(750);
    phase('meet'); // 秘儀ごとの動き（style.css の .altar）
    sound.play('weave', 3);
    await wait(1250);
    phase('offer');
    sound.play('turn');
    await wait(1150);

    const lights = now.hurried ? [] : glintsOf(given.image, 340);
    phase('unravel');
    sound.play('unravel');
    setAura(newborn.color);
    if (!now.hurried) sparks.pour(lights, glintsOf(newborn.image, 340), 1.5);
    await wait(1150);
    phase('weave');
    sound.play('weave', 5);
    await wait(900);

    phase('born');
    sparks.burst(newborn.e);
    replay(byId('flash'), 'lit');
    sound.play('born');
    line.textContent = `「${offering}」の陣は、「${born.word}」に生まれ変わった。${magic(born.power)}`;
    actions.replaceChildren(onward('先へ進む', state, 'go'));
  }

  return { start: showRite };
}
