// DOMを組み立てる小さな道具
import type { Circle } from '../circle/compose.ts';
import { createSparks } from './sparks.ts';
import { mountCircle } from './svg.ts';

export function byId<T extends Element = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`画面に #${id} がありません`);
  return found as unknown as T;
}

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  e.append(...children);
  return e;
}

/** 飾りとして見せる陣。読み上げの対象にはしない */
export function circleImage(circle: Promise<Circle>): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 400 400');
  svg.setAttribute('aria-hidden', 'true');
  circle.then((c) => mountCircle(svg, c), console.error);
  return svg;
}

/** 並んだボタンのどれかを押したら、すべて押せなくしてから choose を呼ぶ。二度押しを防ぐ */
export function choices(items: HTMLButtonElement[], choose: (index: number) => Promise<void>): HTMLButtonElement[] {
  items.forEach((button, i) => {
    button.onclick = () => {
      items.forEach((b) => { b.disabled = true; });
      choose(i).catch((error) => { console.error(error); items.forEach((b) => { b.disabled = false; }); });
    };
  });
  return items;
}

export const sparks = createSparks(byId<HTMLCanvasElement>('sparks'), byId<HTMLCanvasElement>('blaze'));

/** 画面ににじむ光の色。null なら消える */
export function setAura(color: string | null) {
  document.documentElement.style.setProperty('--aura', color ?? 'transparent');
  sparks.tint(color);
}

/** 一度だけの動きを、はじめから見せる */
export function replay(target: Element, className: string) {
  target.classList.remove(className);
  target.getBoundingClientRect();
  target.classList.add(className);
}
