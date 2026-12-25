// 新しい描画コードの図形を、試作の図形と同じ形に直して比べる
const n2 = (x) => +x.toFixed(3);

function flatten(s) {
  const body = {
    path: () => ({ commands: s.segments.map(([c]) => c).join(''), numbers: s.segments.flatMap(([, ...points]) => points.flat()) }),
    circle: () => ({ numbers: [...s.center, s.r] }),
    rect: () => ({ numbers: [...s.at, ...s.size, s.corner] }),
    polygon: () => ({ numbers: s.points.flat() }),
  }[s.type]();
  return {
    type: s.type, ...body, scale: +s.scale.toFixed(6), stroke: s.stroke ?? null, fill: s.fill ?? null, width: s.width ?? 0,
    ...(s.dash && { dash: s.dash.map(n2) }), ...(s.opacity && { opacity: s.opacity }), ...(s.round && { round: true }), step: s.step,
  };
}
const css = ({ h, s, l }) => `hsl(${h} ${s}% ${l}%)`;

/** 違いを文で返す。同じなら null。試作は座標を小数1桁に丸めているので、0.1までの差は同じとみなす */
export function difference(circle, golden, tolerance = 0.1 + 1e-6) {
  for (const k of ['main', 'sub']) if (css(circle.palette[k]) !== golden.colors[k]) return `色 ${k}: ${css(circle.palette[k])} と ${golden.colors[k]}`;
  if (circle.shapes.length !== golden.shapes.length) return `図形の数: ${circle.shapes.length} と ${golden.shapes.length}`;
  for (const [i, g] of golden.shapes.entries()) {
    const { numbers, ...rest } = flatten(circle.shapes[i]);
    const { numbers: expected, ...style } = g;
    for (const k of new Set([...Object.keys(rest), ...Object.keys(style)])) {
      if (JSON.stringify(rest[k]) !== JSON.stringify(style[k])) return `図形${i} ${k}: ${JSON.stringify(rest[k])} と ${JSON.stringify(style[k])}`;
    }
    if (numbers.length !== expected.length) return `図形${i} 座標の数: ${numbers.length} と ${expected.length}`;
    const at = numbers.findIndex((x, j) => !(Math.abs(x - expected[j]) <= tolerance));
    if (at >= 0) return `図形${i}（${g.type}）座標${at}: ${numbers[at]} と ${expected[at]}`;
  }
  return null;
}
