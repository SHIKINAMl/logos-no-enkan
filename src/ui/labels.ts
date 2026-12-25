// 画面に出す言葉
import type { Effect, Kind } from '../core/spell.ts';
import type { PrizeSource } from '../game/game.ts';

export const KIND: Record<Kind, string> = { resonance: '共鳴', repulsion: '反発', unrelated: '無関係' };
/** 兆しの印。陣の模様に合わせて、共鳴は花、反発は刃 */
export const OMEN: Record<Kind, string> = { resonance: '❀', repulsion: '▲', unrelated: '' };
/** 札の隅に、兆しの印を出す。omen がなければ消す */
export function showOmen(mark: HTMLElement, omen: { kind: Kind; level: number } | undefined) {
  mark.textContent = omen ? OMEN[omen.kind].repeat(omen.level) : '';
  if (!omen) { mark.removeAttribute('role'); mark.removeAttribute('aria-label'); return; }
  mark.setAttribute('role', 'img');
  mark.setAttribute('aria-label', omen.level ? `${KIND[omen.kind]}、強さ${omen.level}` : KIND[omen.kind]);
}
export const EFFECT: Record<Effect, { mark: string; comment: string }> = {
  weak: { mark: '◎ 弱点', comment: '急所を射抜いた！' },
  good: { mark: '○ 効く', comment: '深く届いた' },
  shallow: { mark: '△ 浅い', comment: 'かすめただけ' },
  none: { mark: '× 効かない', comment: '闇に呑まれた' },
};
/** 道の兆し。手札全体で、どれくらい通りそうか */
export const REACH: Record<Effect, string> = { weak: '◎ よく通る', good: '○ 通る', shallow: '△ 通りにくい', none: '× 通らない' };
export const SOURCE: Record<PrizeSource, string> = { enemy: '魔物の真名', kin: '魔物の眷属', shadow: '魔物と相反する影' };
/** 言葉の力 */
export const magic = (power: number) => `魔力${power}`;
/** 何体目の魔物か */
export const NUMERALS = '一二三四五六七八九十';
export const number = (n: number) => Math.round(n).toLocaleString('ja-JP');
/** 秘儀の名。漢字の名の上に、カタカナの読みを重ねる */
export function titled({ title, ruby }: { title: string; ruby: string }): HTMLElement {
  const e = document.createElement('ruby'), reading = document.createElement('rt');
  reading.textContent = ruby;
  e.append(title, reading);
  return e;
}
