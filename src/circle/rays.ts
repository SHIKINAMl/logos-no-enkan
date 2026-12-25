// 放射線。1本が1次元で、長さと向きがその値を表す
import { TAU, type Reader } from './params.ts';
import { polar, type Pen, type Segment } from './shapes.ts';

const RADII = [116, 110, 104];

export function rays(pen: Pen, r: Reader) {
  const n = Math.floor(r.v.length / RADII.length);
  RADII.forEach((radius, ring) => {
    const segments: Segment[] = [];
    for (let i = 0; i < n; i++) {
      const t = ((i + ring / RADII.length) / n) * TAU;
      const length = Math.max(-1, Math.min(1, r.z(ring * n + i) / 2.2)) * 4.5;
      segments.push(['M', polar(radius, t)], ['L', polar(radius + length, t)]);
    }
    pen.path(segments, 'main', 1.05);
  });
}
