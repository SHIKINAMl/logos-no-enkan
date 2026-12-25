// 試作の画面コード（prototype/index.html）を、仮のDOMと種つきの乱数で動かす。
// 新しいゲーム進行が試作と同じ進み方をするかを確かめるためだけに使う。
import { readFileSync } from 'node:fs';
import { Element } from './circle_prototype.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

/** random は 0以上1未満を返す関数。試作の Math.random の代わりに使う */
export async function startPrototype(random) {
  const source = read('../prototype/index.html').match(/<script>\s*([\s\S]*)<\/script>/)[1].trim();
  const boot = source.lastIndexOf('window.claude?.hot?.ready');
  if (boot < 0) throw new Error('試作の起動部分が見つからない');
  const body = `${source.slice(0, boot)} await start(); return { $, begin, cast, prize, get st() { return st } }; }`;
  const ids = new Map();
  const document = {
    getElementById: (id) => ids.get(id) ?? ids.set(id, new Element(id)).get(id),
    createElement: (tag) => new Element(tag),
    createElementNS: (_, tag) => new Element(tag),
  };
  const fakeMath = Object.create(Math, { random: { value: random } });
  for (const k of Object.getOwnPropertyNames(Math)) if (k !== 'random') Object.defineProperty(fakeMath, k, { value: Math[k] });
  const AsyncFunction = (async () => {}).constructor;
  return new AsyncFunction('document', 'window', 'Math', 'fetch', 'matchMedia', 'scrollTo', 'innerWidth', body)(
    document, {}, fakeMath, async (u) => new Response(read(`../prototype/${u}`)), () => ({ matches: true }), () => {}, 1000);
}
