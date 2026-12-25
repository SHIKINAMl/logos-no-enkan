// 戦いの合間の画面：決まった儀式で材料の組み合わせを試す → 試した中から1つを迎える
import { TRIES, describeEvent, sameMaterials } from '../game/events.ts';
import { handLimitOf, type ChangedState, type EventState, type FightingState } from '../game/game.ts';
import { byId, choices, circleImage, element } from './dom.ts';
import type { Engine } from './engine.ts';
import { magic, titled } from './labels.ts';

/** show は、この場面を画面に出す。onDone は、次の戦いへ進むときに呼ばれる */
export function createEventScene(engine: Engine, show: () => void, onDone: (state: FightingState) => void) {
  const title = byId('event-title'), text = byId('event-text'), body = byId('event-body'), actions = byId('event-actions');

  function render(heading: string | HTMLElement, description: string, content: Node[], buttons: HTMLButtonElement[]) {
    title.replaceChildren(heading);
    text.textContent = description;
    body.replaceChildren(...content);
    actions.replaceChildren(...buttons);
    show();
  }
  const wordCard = (word: string, ...lines: string[]) => element('button', 'prize',
    circleImage(engine.wordCircle(word)), element('b', 'brush', word), ...lines.map((l) => element('span', '', l)));
  const onward = (label: string, state: EventState | ChangedState, className = '') =>
    choices([element('button', className, label)], async () => onDone(await engine.proceed(state)))[0]!;

  const heading = (event: EventState['event']) => { const { name, ruby } = describeEvent(event); return titled({ title: name, ruby }); };

  /** 材料を選んで試す。試した結果は下に並べ、見比べて1つを迎える */
  function showRite(state: EventState) {
    const { text: what, roles } = describeEvent(state.event), left = TRIES - state.trials.length;
    let selected: string[] = [];
    const prompt = element('p', 'prompt'), grid = element('div', 'word-grid');
    prompt.setAttribute('aria-live', 'polite');
    const attempt = choices([element('button', 'go', '試す')], async () => showRite(await engine.tryEvent(state, selected)))[0]!;

    function update() {
      const role = roles[selected.length], tried = state.trials.some((t) => sameMaterials(state.event, t.words, selected));
      prompt.textContent = tried ? 'その組み合わせは、もう試しました' : role ? `「${role}」を選んでください（あと${left}回試せます）` : `「${selected.join('」と「')}」で試しますか`;
      attempt.disabled = role !== undefined || tried;
      grid.replaceChildren(...state.hand.map(({ word, power }, i) => {
        const at = selected.indexOf(word);
        const button = element('button', 'card', element('b', 'brush', word), element('span', '', magic(power)), element('em', '', roles[at] ?? ''));
        button.setAttribute('aria-pressed', String(at >= 0));
        button.disabled = at < 0 && role === undefined;
        button.onclick = () => {
          selected = at >= 0 ? selected.filter((w) => w !== word) : [...selected, word];
          update();
          (grid.children[i] as HTMLElement | undefined)?.focus();
        };
        return button;
      }));
    }
    const full = state.hand.length >= handLimitOf({});
    const born = choices(state.trials.map((t) => wordCard(t.born.word, magic(t.born.power), t.words.join('、'))), async (i) => {
      if (full) showDiscard(state, i); else showBorn(await engine.chooseTrial(state, i, null));
    });
    const results = born.length ? [element('p', 'prompt', left ? '迎えるロゴスを選ぶか、別の組み合わせを試してください' : '迎えるロゴスを1つ選んでください'), element('div', 'prizes trials', ...born)] : [];
    if (left) update();
    render(heading(state.event), `${what}${TRIES}回まで試して、気に入った1つを迎えられます。材料は手札に残り、その魔力が新しいロゴスに受け継がれます。`,
      [...results, ...(left ? [prompt, grid] : [])], [...(left ? [attempt] : []), onward('迎えずに立ち去る', state)]);
  }

  /** 手札がいっぱいのときに、代わりに手放す言葉を選ぶ */
  function showDiscard(state: EventState, index: number) {
    const cards = choices(state.hand.map((c) => element('button', 'card', element('b', 'brush', c.word), element('span', '', magic(c.power)))),
      async (i) => showBorn(await engine.chooseTrial(state, index, state.hand[i]!.word)));
    const back = element('button', '', '戻る');
    back.onclick = () => showRite(state);
    render(`「${state.trials[index]!.born.word}」を迎える`, `携えられるロゴスは${handLimitOf({})}個までです。代わりに手放すロゴスを選んでください。`, [element('div', 'word-grid', ...cards)], [back]);
  }

  /** 新しい言葉が生まれたことを見せる */
  function showBorn(state: ChangedState) {
    const { words, born: { word, power } } = state.trial;
    const row = element('li', '', element('span', 'soft', words.join('と')), element('span', 'arrow', '→'), element('b', 'brush', word), circleImage(engine.wordCircle(word)));
    render(heading(state.event), `魔力${power}の「${word}」が生まれた。手札は${state.hand.length}個になった。`, [element('ul', 'changes', row)], [onward('次の魔物のもとへ', state, 'go')]);
    setTimeout(() => row.classList.add('changed'), 60);
  }

  return { start: showRite };
}
