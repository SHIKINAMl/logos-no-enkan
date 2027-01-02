// 画面に漂う光の粒と、陣から出る光。飾りだけなので、結果には関わらない
import type { Effect, Kind } from '../core/spell.ts';

interface Mote { x: number; y: number; vx: number; vy: number; size: number; phase: number }
/** 陣の線の上の点と、その線の色 */
export interface Glint { x: number; y: number; color: string }
/** 曲がりながら from から to へ飛ぶ光。turn は、曲がる向きと大きさ */
interface Spark { from: Glint; to: Glint; turn: number; age: number; life: number; size: number }
/** 陣から相手へ伸びる光の筋。共鳴は撚り合う帯、反発は稲妻 */
interface Ray { kind: Kind; from: Glint; to: Glint; age: number; life: number; width: number; phase: number }
/** 砕けて飛び散る火花 */
interface Shard { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; color: string }
/** 広がる輪。to が小さければ、すぼまる */
interface Ring { x: number; y: number; from: number; to: number; age: number; life: number; width: number; color: string }
/** 当たったところから伸びる光芒 */
interface Spoke { x: number; y: number; angle: number; reach: number; age: number; life: number; color: string }

const MOTES = 70, IDLE = '#cdbcff', GOLD = '#ffd36e', PALE = '#b9b6dd';
/** 一度に飛ばせる光の上限。重ねて唱えても、動きが重くならないようにする */
const MOST = 700;
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const between = (a: number, b: number) => a + Math.random() * (b - a);
/** 要素の真ん中と、幅の半分（画面上の位置） */
function area(e: Element) { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, half: r.width / 2 }; }

/** 陣の、いま見えている線の上から、長さに応じて点を拾う。step を渡すと、その段階の線だけから拾う */
export function glintsOf(svg: SVGSVGElement, count: number, step?: number): Glint[] {
  const lines = [...svg.querySelectorAll<SVGGeometryElement>(`${step === undefined ? '' : `[data-step="${step}"] `}.trace`)]
    .flatMap((line) => { const place = line.getScreenCTM(), length = place ? line.getTotalLength() : 0; return place && length ? [{ line, place, length, color: line.getAttribute('stroke') ?? IDLE }] : []; });
  const total = lines.reduce((sum, l) => sum + l.length, 0);
  if (!total) { const { x, y, half } = area(svg); return Array.from({ length: count }, (_, i) => ({ x: x + half * .6 * Math.cos(i * 2.4), y: y + half * .6 * Math.sin(i * 2.4), color: IDLE })); }
  let at = 0, seen = 0;
  // 等間隔に拾い、陣の形が点だけでも読めるようにする
  return Array.from({ length: count }, (_, i) => {
    const goal = (i + Math.random()) / count * total;
    while (at < lines.length - 1 && seen + lines[at]!.length < goal) seen += lines[at++]!.length;
    const { line, place, color } = lines[at]!, p = line.getPointAtLength(goal - seen).matrixTransform(place);
    return { x: p.x, y: p.y, color };
  });
}

export function createSparks(canvas: HTMLCanvasElement, front: HTMLCanvasElement) {
  // 漂う粒は画面の奥、陣から出る光は手前に描く
  const pen = canvas.getContext('2d')!, brush = front.getContext('2d')!;
  let color = IDLE, last = 0, running = false, dirty = false;
  let sparks: Spark[] = [], rays: Ray[] = [], rings: Ring[] = [], shards: Shard[] = [], spokes: Spoke[] = [];
  const motes: Mote[] = Array.from({ length: MOTES }, () => ({
    x: Math.random(), y: Math.random(), vx: between(-.004, .004), vy: between(-.014, -.003), size: between(.6, 2), phase: between(0, 6.3),
  }));

  /** にじんだ光の点。粒ごとにぼかすと重いので、色ごとに1枚だけ作って使い回す */
  const glows = new Map<string, HTMLCanvasElement>();
  function glow(c: string) {
    const made = glows.get(c);
    if (made) return made;
    if (glows.size > 60) glows.clear();
    const image = document.createElement('canvas');
    image.width = image.height = 32;
    const p = image.getContext('2d')!, g = p.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, '#fff');
    g.addColorStop(.22, c);
    g.addColorStop(1, 'transparent');
    p.fillStyle = g;
    p.fillRect(0, 0, 32, 32);
    glows.set(c, image);
    return image;
  }
  const dot = (p: CanvasRenderingContext2D, x: number, y: number, size: number, alpha: number, c: string) => {
    p.globalAlpha = Math.max(0, Math.min(1, alpha));
    p.drawImage(glow(c), x - size * 4, y - size * 4, size * 8, size * 8);
  };

  /** 光る線。太く淡い線に、細く白い線を重ねる */
  function streak(points: [number, number][], width: number, alpha: number, c: string) {
    brush.lineJoin = brush.lineCap = 'round';
    for (const [w, a, paint] of [[width * 5, .2, c], [width * 2, .7, c], [width * .5, .6, '#fff']] as const) {
      brush.globalAlpha = Math.max(0, alpha * a);
      brush.strokeStyle = paint;
      brush.lineWidth = w;
      brush.beginPath();
      for (const [x, y] of points) brush.lineTo(x, y);
      brush.stroke();
    }
  }
  function drawRay({ kind, from, to, age, life, width, phase }: Ray) {
    const dx = to.x - from.x, dy = to.y - from.y, long = Math.hypot(dx, dy) || 1, [nx, ny] = [-dy / long, dx / long], t = age / life;
    if (kind === 'repulsion') {
      // 稲妻：まっすぐ届き、折れ目が瞬くたびに変わる
      const flick = Math.floor(age / .05), head = Math.min(1, t * 6), n = 11;
      const jag = (i: number) => { const s = Math.sin((i + 1) * 91.7 + flick * 37.3 + phase * 53) * 43758.5; return (s - Math.floor(s) - .5) * 2; };
      const points = Array.from({ length: n + 1 }, (_, i): [number, number] => { const u = i / n * head, off = i % n ? jag(i) * long * .075 : 0; return [from.x + dx * u + nx * off, from.y + dy * u + ny * off]; });
      const alpha = (1 - t) * (flick % 3 === 1 ? .55 : 1);
      streak(points, width, alpha, from.color);
      const fork = points[3 + flick % 5]!, side = jag(flick) * long * .2;
      if (head === 1) streak([fork, [fork[0] + dx * .09 + nx * side * .5, fork[1] + dy * .09 + ny * side * .5], [fork[0] + dx * .2 + nx * side, fork[1] + dy * .2 + ny * side]], width * .5, alpha * .7, from.color);
      return;
    }
    // 帯：互いに巻き付きながら進み、相手のところで1つに集まる
    const head = Math.min(1, t * 1.5) ** 1.6, tail = Math.max(0, t * 1.5 - .5) ** 1.3;
    const points = Array.from({ length: 23 }, (_, i): [number, number] => {
      const u = tail + (head - tail) * i / 22, off = Math.sin(Math.PI * u) * Math.cos(u * 11 + phase - age * 5) * long * .085;
      return [from.x + dx * u + nx * off, from.y + dy * u + ny * off];
    });
    streak(points, width, t < .8 ? 1 : (1 - t) * 5, from.color);
    if (t < .7) dot(brush, ...points.at(-1)!, width * 1.6, 1, from.color);
  }

  function frame(now: number) {
    const w = innerWidth, h = innerHeight, ratio = Math.min(2, devicePixelRatio);
    if (quiet.matches) { running = false; for (const [c, p] of [[canvas, pen], [front, brush]] as const) p.clearRect(0, 0, c.width, c.height); return; }
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    for (const [c, p] of [[canvas, pen], [front, brush]] as const) {
      if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) { c.width = Math.round(w * ratio); c.height = Math.round(h * ratio); }
      p.setTransform(ratio, 0, 0, ratio, 0, 0);
      p.globalCompositeOperation = 'lighter';
    }
    pen.clearRect(0, 0, w, h);
    for (const [i, m] of motes.entries()) {
      m.x = (m.x + m.vx * dt + 1) % 1;
      m.y = (m.y + m.vy * dt + 1) % 1;
      dot(pen, m.x * w, m.y * h, m.size, .3 + .3 * Math.sin(now / 900 + m.phase), i % 4 ? color : GOLD);
    }
    // 手前は、光があるときだけ描き直す
    if (dirty) brush.clearRect(0, 0, w, h);
    dirty = sparks.length + rays.length + rings.length + shards.length + spokes.length > 0;
    sparks = sparks.filter((s) => (s.age += dt) < s.life);
    for (const s of sparks) if (s.age > 0) {
      const dx = s.to.x - s.from.x, dy = s.to.y - s.from.y;
      for (let tail = 0; tail < 3; tail++) {
        const t = Math.max(0, s.age / s.life - tail * .035), e = t * t * (3 - 2 * t), bow = Math.sin(Math.PI * e) * s.turn;
        dot(brush, s.from.x + dx * e - dy * bow, s.from.y + dy * e + dx * bow, s.size * (1 - tail * .25), .95 - tail * .3, e < .5 ? s.from.color : s.to.color);
      }
    }
    rays = rays.filter((r) => (r.age += dt) < r.life);
    for (const r of rays) if (r.age > 0) drawRay(r);
    shards = shards.filter((s) => (s.age += dt) < s.life);
    for (const s of shards) {
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= 1 - 2.2 * dt; s.vy = s.vy * (1 - 2.2 * dt) + 260 * dt;
      dot(brush, s.x, s.y, s.size * (1 - s.age / s.life * .6), 1 - s.age / s.life, s.color);
    }
    spokes = spokes.filter((s) => (s.age += dt) < s.life);
    for (const { x, y, angle, reach, age, life, color: c } of spokes) {
      const t = age / life, near = reach * t ** 1.5, far = reach * (1 - (1 - t) ** 3);
      streak([[x + near * Math.cos(angle), y + near * Math.sin(angle)], [x + far * Math.cos(angle), y + far * Math.sin(angle)]], 2.6 * (1 - t) + .3, 1 - t, c);
    }
    rings = rings.filter((r) => (r.age += dt) < r.life);
    for (const r of rings) if (r.age > 0) {
      const t = r.age / r.life;
      brush.globalAlpha = (1 - t) * .85;
      brush.strokeStyle = r.color;
      brush.lineWidth = r.width * (1 - t) + .5;
      brush.beginPath();
      brush.arc(r.x, r.y, r.from + (r.to - r.from) * (1 - (1 - t) ** 3), 0, Math.PI * 2);
      brush.stroke();
    }
    requestAnimationFrame(frame);
  }
  const wake = () => { if (!running && !quiet.matches) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
  quiet.addEventListener('change', wake);
  wake();

  const fly = (s: Omit<Spark, 'age'> & { delay?: number }) => { if (sparks.length < MOST) sparks.push({ ...s, age: -(s.delay ?? 0) }); };
  const ring = (x: number, y: number, from: number, to: number, more: Partial<Ring> = {}) => rings.push({ x, y, from, to, age: 0, life: .7, width: 5, color, ...more });

  return {
    /** 粒の色を変える。null なら元に戻す */
    tint(next: string | null) { color = next ?? IDLE; },
    /** 飛んでいる光をすべて消す。漂う粒は残す */
    clear() { sparks = []; rays = []; rings = []; shards = []; spokes = []; },
    /** 周りの闇から光を集め、陣の線にする */
    gather(svg: SVGSVGElement, count: number, step?: number) {
      if (quiet.matches) return;
      const { x, y, half } = area(svg);
      for (const to of glintsOf(svg, count, step)) {
        const angle = Math.atan2(to.y - y, to.x - x) + between(-.7, .7), r = half * between(1.25, 1.9);
        fly({ from: { x: x + r * Math.cos(angle), y: y + r * Math.sin(angle), color: to.color }, to, turn: .35, delay: between(0, .2), life: between(.35, .6), size: between(.8, 1.7) });
      }
    },
    /**
     * 陣の線から相手へ光を撃つ。共鳴は撚り合う帯、反発は稲妻、関係のない組や1語だけの呪文は散った粒になる。
     * step を渡すと、その段階で描いた線から出る。strength は 0〜1
     */
    shoot(svg: SVGSVGElement, target: Element, kind: Kind, strength: number, step?: number) {
      if (quiet.matches) return;
      const goal = area(target), aim = (spread: number, c: string): Glint => ({ x: goal.x + between(-1, 1) * goal.half * spread, y: goal.y + between(-1, 1) * goal.half * spread, color: c });
      const loose = kind === 'unrelated';
      for (const from of glintsOf(svg, Math.round((loose ? 24 : 10) + 46 * strength), step)) fly({ from, to: aim(loose ? .5 : .12, from.color), turn: between(-.28, .28), delay: between(0, .12), life: between(.38, .5), size: between(1, loose ? 2.6 : 1.8) });
      if (!loose) for (const from of glintsOf(svg, Math.round(3 + 4 * strength), step)) rays.push({ kind, from, to: aim(.1, from.color), age: 0, life: kind === 'repulsion' ? between(.5, .65) : .7, width: 1.3 + 2.2 * strength, phase: between(0, 6.3) });
    },
    /** 当たったところの光。弱点なら光芒が走り、浅ければ片側へ弾かれ、効かなければ闇にすぼまる。strength は 0〜1 */
    strike(at: Element, effect: Effect, strength: number) {
      if (quiet.matches) return;
      const { x, y, half } = area(at), size = Math.max(70, half);
      if (effect === 'none') { ring(x, y, size * 1.15, size * .1, { color: PALE, width: 3 }); ring(x, y, size * .8, size * .05, { color: PALE, width: 2, age: -.1 }); return; }
      ring(x, y, size * .2, size * (effect === 'shallow' ? .7 : 1.25), { width: effect === 'shallow' ? 2 : 5 + 4 * strength });
      if (effect === 'weak') {
        ring(x, y, size * .1, size * 1.7, { color: GOLD, width: 3, age: -.09 });
        const turn = between(0, 6.3), n = Math.round(8 + 10 * strength);
        for (let i = 0; i < n; i++) spokes.push({ x, y, angle: turn + i / n * Math.PI * 2 + between(-.1, .1), reach: size * between(1, 1.9), age: 0, life: between(.35, .6), color: i % 2 ? GOLD : color });
      }
      const count = Math.round((effect === 'shallow' ? 14 : 20) + 80 * strength), away = between(-2.6, -.5);
      for (let i = 0; i < count; i++) {
        const angle = effect === 'shallow' ? away + between(-.45, .45) : between(0, 6.3), r = between(0, size * .5), speed = between(80, 300 + 380 * strength), gold = Math.random() < .35;
        shards.push({ x: x + r * Math.cos(angle), y: y + r * Math.sin(angle), vx: speed * Math.cos(angle), vy: speed * Math.sin(angle) - 90, age: 0, life: between(.5, 1.3), size: between(1, 3.2), color: effect === 'shallow' ? PALE : gold ? GOLD : color });
      }
    },
    /** 陣を、線の形のまま砕く */
    shatter(svg: SVGSVGElement, count: number) {
      if (quiet.matches) return;
      const { x, y } = area(svg);
      for (const p of glintsOf(svg, count)) { const k = between(1, 4.5); shards.push({ x: p.x, y: p.y, vx: (p.x - x) * k + between(-50, 50), vy: (p.y - y) * k - between(20, 140), age: 0, life: between(.7, 1.6), size: between(1, 3), color: p.color }); }
    },
    /** 線の上の光を、別の線の上へ流す。儀式で、陣がほどけて別の陣になるところ。seconds は流れ終わるまで */
    pour(from: Glint[], to: Glint[], seconds: number, turn = .6) {
      if (quiet.matches || !from.length) return;
      to.forEach((end, i) => { const wait = between(0, seconds * .45); fly({ from: from[i % from.length]!, to: end, turn: turn * between(.5, 1.2), delay: wait, life: (seconds - wait) * between(.8, 1), size: between(1, 2.1) }); });
    },
    /** 光の輪を広げる */
    burst(at: Element) { if (!quiet.matches) { const { x, y, half } = area(at); ring(x, y, half * .25, half * 1.5); } },
  };
}
export type Sparks = ReturnType<typeof createSparks>;
