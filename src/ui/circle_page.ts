// 陣の描画を確かめるための開発用ページ。ゲーム本体ではない
import { castSpell, chantText } from '../core/spell.ts';
import { powerOf, vectorOf } from '../core/words.ts';
import { spellCircle, wordCircle } from '../circle/compose.ts';
import battle from '../data/battle.json';
import { loadWords } from './data.ts';
import { mountCircle } from './svg.ts';

const get = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const form = get<HTMLFormElement>('form'), input = get<HTMLInputElement>('#words'), power = get<HTMLInputElement>('#power'), button = get<HTMLButtonElement>('form button');
const message = get('#message'), chant = get('#chant'), title = get('#title'), circle = get<SVGSVGElement>('#circle');
const wait = (ms: number) => new Promise((done) => setTimeout(done, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms));

async function main() {
  const { words, table } = await loadWords();

  get('#enemies').replaceChildren(...battle.lastEnemies.map((word) => {
    const figure = document.createElement('figure'), caption = document.createElement('figcaption');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    mountCircle(svg, wordCircle(vectorOf(words, word), words.spread));
    caption.textContent = word;
    figure.append(svg, caption);
    return figure;
  }));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const names = input.value.split(/[\s、→]+/).filter(Boolean);
    const unknown = names.filter((w) => !words.index.has(w));
    if (!names.length || names.length > battle.maxWords) { message.textContent = `言葉を1〜${battle.maxWords}つ、空白で区切って入れてください。`; return; }
    if (unknown.length) { message.textContent = `語彙にない言葉です：${unknown.join('、')}`; return; }
    message.textContent = chant.textContent = title.textContent = '';
    button.disabled = true;
    const cards = names.map((word) => ({ word, power: Number(power.value) || powerOf(words, word) }));
    const spell = castSpell(words, table, cards, vectorOf(words, battle.lastEnemies[0]!));
    const view = mountCircle(circle, spellCircle(spell.vectors, spell.edges, words.spread, cards.map((c) => c.power)));
    for (let step = 0; step <= view.lastStep; step++) { view.show(step); await wait(600); }
    chant.textContent = chantText(spell.chant);
    title.textContent = `「${spell.title}」`;
    button.disabled = false;
  });
  message.textContent = '';
  button.disabled = false;
}
main().catch((error) => { message.textContent = '言葉のデータを読み込めませんでした。ページを開き直してください。'; console.error(error); });
