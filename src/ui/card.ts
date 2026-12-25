// 唱えた呪文を1枚の画像（PNG）にする。陣、詠唱、陣の名、威力を、縦長の1枚に収める
import SHARE from '../data/share.json' with { type: 'json' };
import type { Circle } from '../circle/compose.ts';
import type { Chant, Kind } from '../core/spell.ts';
import { css, mountCircle } from './svg.ts';

export interface SpellCard { title: string; damage: number; enemy: string; chant: Chant; kinds: Kind[]; circle: Circle }
interface Run { text: string; kind?: Kind | undefined }

const W = 1080, H = 1350, CENTER = W / 2, CIRCLE = 740, MARGIN = 70, CHANT = 40;
const INK = '#f1efff', SOFT = '#a9a8d0', COLOR: Record<Kind, string> = { resonance: '#ffd36e', repulsion: '#ff8f7d', unrelated: SOFT };
const brush = (size: number) => `600 ${size}px "Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", serif`;
const plain = (size: number) => `400 ${size}px "Zen Kaku Gothic New", "Hiragino Sans", "Yu Gothic UI", sans-serif`;

/** 詠唱を、節の切れ目だけで折り返す。measure は文字の幅を返す */
export function wrapChant({ opening, clauses }: Chant, kinds: Kind[], width: number, measure: (text: string) => number): Run[][] {
  const units: Run[][] = [[{ text: opening }], ...clauses.map((c, i) => [{ text: c.word }, { text: c.link, kind: kinds[i] }, { text: c.end }])];
  const lines: Run[][] = [];
  let used = Infinity;
  for (const unit of units) {
    const w = unit.reduce((sum, r) => sum + measure(r.text), 0);
    if (used + w > width) { lines.push([]); used = 0; }
    lines.at(-1)!.push(...unit);
    used += w;
  }
  return lines;
}

/** 陣を、画像として読み込む */
async function circleBitmap(circle: Circle): Promise<HTMLImageElement> {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  mountCircle(svg, circle);
  for (const side of ['width', 'height']) svg.setAttribute(side, String(CIRCLE));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally { URL.revokeObjectURL(url); }
}

export async function drawCard({ title, damage, enemy, chant, kinds, circle }: SpellCard): Promise<Blob> {
  const name = `「${title}」`, power = damage.toLocaleString('ja-JP'), against = `魔物「${enemy}」に放った威力`, site = SHARE.url.replace(/^https:\/\/|\/$/g, '');
  const text = name + power + chant.opening + chant.clauses.map((c) => c.word + c.link + c.end).join('') + 'ロゴスの円環';
  // 書体は使う文字の分だけ届く。届かなくても、端末の明朝体で描く
  const [image] = await Promise.all([circleBitmap(circle), document.fonts.load(brush(40), text).catch(() => []), document.fonts.load(plain(28), against + site).catch(() => [])]);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;

  // 夜の色むらと、陣の色のにじみ
  c.fillStyle = '#070817';
  c.fillRect(0, 0, W, H);
  const glow = (x: number, y: number, r: number, color: string, alpha: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    c.globalAlpha = alpha;
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    c.globalAlpha = 1;
  };
  glow(W * 0.9, 0, 800, '#1c2a66', 1);
  glow(0, H, 850, '#43206b', 1);
  const main = css(circle.palette.main), middle = 50 + CIRCLE / 2;
  glow(CENTER, middle, 520, main, 0.16);

  c.shadowColor = main;
  c.shadowBlur = 16;
  c.drawImage(image, CENTER - CIRCLE / 2, 50, CIRCLE, CIRCLE);
  c.shadowBlur = 0;

  c.textBaseline = 'alphabetic';
  const centered = (value: string, y: number, color: string) => { c.textAlign = 'center'; c.fillStyle = color; c.fillText(value, CENTER, y); };

  c.font = brush(CHANT);
  const lines = wrapChant(chant, kinds, W - MARGIN * 2, (t) => c.measureText(t).width);
  // 詠唱が短いときは、余りを上下に分ける
  let y = 850 + (3 - Math.min(3, lines.length)) * 28;
  c.textAlign = 'left';
  for (const line of lines) {
    let x = CENTER - line.reduce((sum, r) => sum + c.measureText(r.text).width, 0) / 2;
    for (const run of line) {
      c.fillStyle = run.kind ? COLOR[run.kind] : INK;
      c.fillText(run.text, x, y);
      x += c.measureText(run.text).width;
    }
    y += 56;
  }

  c.font = brush(88);
  c.font = brush(Math.min(88, Math.floor((88 * (W - MARGIN * 2)) / c.measureText(name).width)));
  centered(name, (y += 56), INK);
  c.font = plain(26);
  centered(against, (y += 62), SOFT);
  c.font = brush(104);
  c.shadowColor = '#ffd36e8c';
  c.shadowBlur = 36;
  centered(power, y + 106, COLOR.resonance);
  c.shadowBlur = 0;

  c.font = brush(28);
  c.textAlign = 'left';
  c.fillStyle = SOFT;
  c.fillText('ロゴスの円環', MARGIN - 20, H - 36);
  c.font = plain(22);
  c.textAlign = 'right';
  c.fillText(site, W - MARGIN + 20, H - 36);

  return new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('画像にできませんでした'))), 'image/png'));
}
