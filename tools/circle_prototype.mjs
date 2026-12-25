// 試作の描画コード（circle.prototype.js）を画面なしで動かし、描いた図形を一覧にする。
// 新しい描画コードが試作と同じ陣を描くかを確かめるためだけに使う。
import { readFileSync } from 'node:fs';

const T = Math.PI * 2;

/** 試作のコードが使う分だけの、小さな仮のDOM */
export class Element {
  constructor(tag) { this.tag = tag; this.attrs = {}; this.childNodes = []; this.parent = null; this.dataset = {}; this.style = {}; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  get lastChild() { return this.childNodes.at(-1); }
  append(...nodes) {
    for (const n of nodes) {
      if (n.parent) n.parent.childNodes.splice(n.parent.childNodes.indexOf(n), 1);
      n.parent = this;
      this.childNodes.push(n);
    }
  }
  replaceChildren(...nodes) { this.childNodes = []; this.append(...nodes); }
}

const COLORS = { 'var(--ink)': 'ink', 'var(--bg)': 'bg', '#ffd36e': 'resonance', '#ff8f7d': 'repulsion' };
const OLD_KIND = { resonance: '共', repulsion: '反', unrelated: '無' };

/** 線の指示を、絶対座標の M L Q Z と数値の列に直す */
function flattenPath(d) {
  let commands = '', x = 0, y = 0;
  const numbers = [];
  for (const [, c, rest] of d.matchAll(/([MLQZhv])([^MLQZhv]*)/g)) {
    const n = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    if (c === 'Z') { commands += 'Z'; continue; }
    if (c === 'h' || c === 'v') {
      if (c === 'h') x += n[0]; else y += n[0];
      commands += 'L'; numbers.push(+x.toFixed(2), +y.toFixed(2));
      continue;
    }
    commands += c; numbers.push(...n);
    [x, y] = n.slice(-2);
  }
  return { commands, numbers };
}

/** 要素を、比べやすい形の図形に直す。入れ子の拡大率は掛け合わせる */
function toShapes(node, mainColor, scale = 1) {
  const s = /scale\(([\d.]+)\)/.exec(node.attrs.transform ?? '');
  const total = +(scale * (s ? +s[1] : 1)).toFixed(6);
  if (node.tag === 'g' || node.tag === 'svg') return node.childNodes.flatMap((c) => toShapes(c, mainColor, total));
  const a = node.attrs, num = (...keys) => keys.map((k) => +(+(a[k] ?? 0)).toFixed(2));
  const color = (c) => (c === undefined || c === 'none' ? null : COLORS[c] ?? (c === mainColor ? 'main' : 'sub'));
  const body = {
    path: () => flattenPath(a.d),
    circle: () => ({ numbers: num('cx', 'cy', 'r') }),
    rect: () => ({ numbers: num('x', 'y', 'width', 'height', 'rx') }),
    polygon: () => ({ numbers: a.points.split(/[ ,]/).map(Number) }),
  }[node.tag]();
  const shape = { type: node.tag, ...body, scale: total, stroke: color(a.stroke), fill: color(a.fill), width: +(a['stroke-width'] ?? 0) };
  if (a['stroke-dasharray']) shape.dash = a['stroke-dasharray'].split(' ').map((x) => +(+x).toFixed(3));
  if (a.opacity) shape.opacity = +a.opacity;
  if (a['stroke-linecap']) shape.round = true;
  return [shape];
}

export function loadPrototype(D, SD) {
  const uni = (v, j) => 1 / (1 + Math.exp(-1.7 * v[j] / SD[j]));
  const pick = (v, j, n) => Math.min(n - 1, Math.floor(uni(v, j) * n));
  const shape = (v) => (v[0] > 0 ? 1 : 0) + (v[1] > 0 ? 2 : 0) + (v[2] > 0 ? 4 : 0) + (v[3] > 0 ? 8 : 0);
  const cor = (v) => 3 + pick(v, 6, 7);
  const dot = (a, b) => { let c = 0; for (let j = 0; j < D; j++) c += a[j] * b[j]; return c; };
  const source = readFileSync(new URL('./circle.prototype.js', import.meta.url), 'utf8');
  const { draw, spell } = new Function('document', 'NS', 'T', 'D', 'SD', 'uni', 'pick', 'shape', 'cor', 'dot',
    `${source}\nreturn { draw, spell };`)({ createElementNS: (_, t) => new Element(t) }, '', T, D, SD, uni, pick, shape, cor, dot);

  const colors = (cv) => {
    const h = Math.round((Math.atan2(cv[4], cv[3]) / T + 1) * 360) % 360;
    return { main: `hsl(${h} 85% 78%)`, sub: `hsl(${(h + 50 + uni(cv, 19) * 200) % 360} 75% 80%)` };
  };
  const drawn = (cv, paint) => { const svg = new Element('svg'); paint(svg); return toShapes(svg, colors(cv).main); };

  return {
    /** 特徴の番号。正解データに入れる言葉を選ぶときに使う */
    features: (v) => ({ outline: shape(v), crest: pick(v, 40, 6), mark: pick(v, 14, 10), trim: pick(v, 17, 6), satellite: pick(v, 20, 4) }),
    /** 言葉1つの陣 */
    solo(v) {
      const p = { v };
      return { colors: colors(v), shapes: drawn(v, (svg) => draw(svg, [p, p, p, p], v)).map((s) => ({ ...s, step: 0 })) };
    },
    /** 呪文の陣。step は、その図形が初めて現れる段階 */
    spell(vectors, edges, sum) {
      const old = edges.map((e) => ({ k: OLD_KIND[e.kind], s: e.swing }));
      const at = (step) => drawn(sum, (svg) => spell(svg, vectors, old, sum, step));
      const last = old.length + 1, all = at(last), keys = all.map((s) => JSON.stringify(s)), steps = all.map(() => null);
      for (let step = 0; step <= last; step++) {
        let i = 0;
        for (const s of at(step)) {
          const key = JSON.stringify(s);
          while (keys[i] !== key) if (++i >= keys.length) throw new Error('段階の途中にしかない図形がある');
          steps[i] ??= step;
          i++;
        }
      }
      return { colors: colors(sum), shapes: all.map((s, i) => ({ ...s, step: steps[i] })) };
    },
  };
}
