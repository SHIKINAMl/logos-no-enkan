// 画面に漂う光の粒と、詠唱で飛ぶ光。飾りだけなので、結果には関わらない
interface Mote { x: number; y: number; vx: number; vy: number; size: number; phase: number }
interface Spark { from: DOMPoint; bend: DOMPoint; to: DOMPoint; age: number; life: number; size: number }
/** 砕けて飛び散る火花 */
interface Shard { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number }
interface Ring { at: DOMPoint; age: number }

const MOTES = 70, IDLE = '#cdbcff', GOLD = '#ffd36e';
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const between = (a: number, b: number) => a + Math.random() * (b - a);
/** 要素の真ん中（画面上の位置） */
const middle = (e: Element) => { const r = e.getBoundingClientRect(); return new DOMPoint(r.x + r.width / 2, r.y + r.height / 2); };

export function createSparks(canvas: HTMLCanvasElement) {
  const pen = canvas.getContext('2d')!;
  let color = IDLE, last = 0, sparks: Spark[] = [], rings: Ring[] = [], shards: Shard[] = [], running = false;
  const motes: Mote[] = Array.from({ length: MOTES }, () => ({
    x: Math.random(), y: Math.random(), vx: between(-.004, .004), vy: between(-.014, -.003), size: between(.6, 2), phase: between(0, 6.3),
  }));

  /** にじんだ光の点。粒ごとにぼかすと重いので、色ごとに1枚だけ作って使い回す */
  const glows = new Map<string, HTMLCanvasElement>();
  function glow(c: string) {
    const made = glows.get(c);
    if (made) return made;
    if (glows.size > 24) glows.clear();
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
  const dot = (x: number, y: number, size: number, alpha: number, c: string) => {
    pen.globalAlpha = Math.max(0, Math.min(1, alpha));
    pen.drawImage(glow(c), x - size * 4, y - size * 4, size * 8, size * 8);
  };

  function frame(now: number) {
    if (quiet.matches) { running = false; pen.clearRect(0, 0, canvas.width, canvas.height); return; }
    const dt = Math.min(.05, (now - last) / 1000), w = innerWidth, h = innerHeight, ratio = Math.min(2, devicePixelRatio);
    last = now;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, w, h);
    pen.globalCompositeOperation = 'lighter';
    for (const [i, m] of motes.entries()) {
      m.x = (m.x + m.vx * dt + 1) % 1;
      m.y = (m.y + m.vy * dt + 1) % 1;
      dot(m.x * w, m.y * h, m.size, .3 + .3 * Math.sin(now / 900 + m.phase), i % 4 ? color : GOLD);
    }
    sparks = sparks.filter((s) => (s.age += dt) < s.life);
    for (const s of sparks) if (s.age > 0) for (let tail = 0; tail < 4; tail++) {
      const t = Math.max(0, s.age / s.life - tail * .035), e = t * t, u = 1 - e;
      dot(u * u * s.from.x + 2 * u * e * s.bend.x + e * e * s.to.x, u * u * s.from.y + 2 * u * e * s.bend.y + e * e * s.to.y, s.size * (1 - tail * .2), .9 - tail * .22, tail % 2 ? color : GOLD);
    }
    shards = shards.filter((s) => (s.age += dt) < s.life);
    for (const s of shards) {
      s.x += s.vx * dt; s.y += s.vy * dt;
      s.vx *= 1 - 2.2 * dt; s.vy = s.vy * (1 - 2.2 * dt) + 260 * dt;
      dot(s.x, s.y, s.size * (1 - s.age / s.life * .6), 1 - s.age / s.life, s.size > 2.4 ? GOLD : color);
    }
    rings = rings.filter((r) => (r.age += dt) < .7);
    for (const r of rings) {
      const t = r.age / .7;
      pen.globalAlpha = (1 - t) * .8;
      pen.strokeStyle = color;
      pen.lineWidth = 5 * (1 - t) + .5;
      pen.beginPath();
      pen.arc(r.at.x, r.at.y, 30 + 190 * (1 - (1 - t) ** 3), 0, Math.PI * 2);
      pen.stroke();
    }
    requestAnimationFrame(frame);
  }
  const wake = () => { if (!running && !quiet.matches) { running = true; last = performance.now(); requestAnimationFrame(frame); } };
  quiet.addEventListener('change', wake);
  wake();

  return {
    /** 粒の色を変える。null なら元に戻す */
    tint(next: string | null) { color = next ?? IDLE; },
    /** 陣から相手へ光を飛ばす。strength は 0〜1 */
    volley(from: Element, to: Element, strength: number) {
      if (quiet.matches) return;
      const goal = middle(to), box = from.getBoundingClientRect(), center = middle(from);
      for (let i = 0; i < 16 + 60 * strength; i++) {
        const angle = between(0, 6.3), r = box.width * .33;
        const start = new DOMPoint(center.x + r * Math.cos(angle), center.y + r * Math.sin(angle));
        sparks.push({ from: start, bend: new DOMPoint(center.x + 2.2 * r * Math.cos(angle), center.y + 2.2 * r * Math.sin(angle)), to: goal, age: -between(0, .15), life: between(.4, .55), size: between(1.2, 2.6) });
      }
    },
    /** 飛んでいる光と輪を消す。漂う粒は残す */
    clear() { sparks = []; rings = []; shards = []; },
    /** 当たったところから火花を散らす */
    scatter(at: Element, count: number) {
      if (quiet.matches) return;
      const { x, y } = middle(at), reach = at.getBoundingClientRect().width * .3;
      for (let i = 0; i < count; i++) {
        const angle = between(0, 6.3), r = between(0, reach), speed = between(80, 620);
        shards.push({ x: x + r * Math.cos(angle), y: y + r * Math.sin(angle), vx: speed * Math.cos(angle), vy: speed * Math.sin(angle) - 90, age: 0, life: between(.5, 1.3), size: between(1, 3.4) });
      }
    },
    /** 光の輪を広げる */
    burst(at: Element) { if (!quiet.matches) rings.push({ at: middle(at), age: 0 }); },
  };
}
export type Sparks = ReturnType<typeof createSparks>;
