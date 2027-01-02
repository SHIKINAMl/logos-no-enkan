// 図形の一覧をSVGにする。陣の描画でDOMに触るのはこのファイルだけ
import DATA from '../data/circle.json' with { type: 'json' };
import type { Circle } from '../circle/compose.ts';
import type { Hsl, Palette } from '../circle/params.ts';
import { CENTER, type Color, type Point, type Segment, type Shape } from '../circle/shapes.ts';

const MARGIN = 13;
const NS = 'http://www.w3.org/2000/svg';
const f = (x: number) => x.toFixed(1);
const at = (p: Point) => p.map(f).join(' ');
export const css = ({ h, s, l }: Hsl) => `hsl(${h} ${s}% ${l}%)`;
const colorOf = (c: Color, palette: Palette) => (typeof c === 'object' ? css(c) : c === 'main' || c === 'sub' ? css(palette[c]) : DATA.colors[c]);
const pathData = (segments: Segment[]) => segments.map(([c, ...points]) => c + points.map(at).join(' ')).join('');

function attributes(s: Shape): Record<string, string> {
  switch (s.type) {
    case 'path': return { d: pathData(s.segments) };
    case 'circle': return { cx: f(s.center[0]), cy: f(s.center[1]), r: f(s.r) };
    case 'rect': return { x: f(s.at[0]), y: f(s.at[1]), width: f(s.size[0]), height: f(s.size[1]), rx: f(s.corner) };
    case 'polygon': return { points: s.points.map(at).join(' ') };
  }
}

function toElement(s: Shape, palette: Palette): SVGElement {
  const a = attributes(s);
  a.fill = s.fill ? colorOf(s.fill, palette) : 'none';
  if (s.stroke) { a.stroke = colorOf(s.stroke, palette); a['stroke-width'] = String(s.width ?? 1); }
  if (s.dash) a['stroke-dasharray'] = s.dash.join(' ');
  if (s.opacity) a.opacity = String(s.opacity);
  if (s.round) a['stroke-linecap'] = 'round';
  const [dx, dy] = s.shift ?? [0, 0];
  if (s.scale !== 1 || s.shift) a.transform = `translate(${f(CENTER + dx)} ${f(CENTER + dy)})${s.turn ? ` rotate(${f((s.turn * 180) / Math.PI)})` : ''} scale(${s.scale} ${s.scale * (s.flat ?? 1)}) translate(${-CENTER} ${-CENTER})`;
  // 破線でない線は、筆が走るように描ける（style.css の .trace）
  if (s.stroke && !s.dash) { a.class = 'trace'; a.pathLength = '1'; }
  const e = document.createElementNS(NS, s.type);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, v);
  return e;
}

/** 陣を描く。返り値の show(step) で、その段階までの図形だけを見せる */
export function mountCircle(svg: SVGSVGElement, { shapes, palette, lastStep }: Circle) {
  // 外形の飾りが枠から少し出るので、余白を取る
  svg.setAttribute('viewBox', `${-MARGIN} ${-MARGIN} ${(CENTER + MARGIN) * 2} ${(CENTER + MARGIN) * 2}`);
  // 同じ段階の図形が続くところを1つの層にまとめ、層ごとに見せる
  const layers: { step: number; group: SVGGElement }[] = [];
  for (const shape of shapes) {
    if (layers.at(-1)?.step !== shape.step) {
      const group = document.createElementNS(NS, 'g');
      group.setAttribute('class', 'layer');
      layers.push({ step: shape.step, group });
    }
    layers.at(-1)!.group.append(toElement(shape, palette));
  }
  const show = (step: number) => layers.forEach((l) => { l.group.style.display = l.step <= step ? '' : 'none'; });
  show(lastStep);
  svg.replaceChildren(...layers.map((l) => l.group));
  return { show, lastStep };
}
