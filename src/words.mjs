// 単語ベクトルの読み込みと近傍検索
/** vocab.json と power.json の中身から辞書を作る */
export function createWords(vocab, power) {
  const [{ words, dim, vec }] = vocab;
  const list = words.split(' ');
  const bytes = Uint8Array.from(atob(vec), (c) => c.charCodeAt(0));
  const q = new Int8Array(bytes.buffer);
  const norms = new Float32Array(list.length);
  for (let i = 0; i < list.length; i++) {
    let s = 0;
    for (let j = 0; j < dim; j++) s += q[i * dim + j] ** 2;
    norms[i] = Math.sqrt(s);
  }
  const index = new Map(list.map((w, i) => [w, i]));
  // 名付けに使う候補：頻度上位26000語のうち、漢字1〜3字のもの
  const nameable = list.flatMap((w, i) => (i < 26000 && /^[一-龥々]{1,3}$/.test(w) ? [i] : []));
  return { list, index, dim, q, norms, nameable, power: power[0].pow };
}

/** 単語の単位ベクトル */
export function vectorOf(words, word) {
  const i = words.index.get(word);
  if (i === undefined) throw new Error(`語彙にない言葉: ${word}`);
  const v = new Float32Array(words.dim);
  for (let j = 0; j < words.dim; j++) v[j] = words.q[i * words.dim + j] / words.norms[i];
  return v;
}

export const powerOf = (words, word) => words.power[words.index.get(word)];

export function dot(a, b) {
  let s = 0;
  for (let j = 0; j < a.length; j++) s += a[j] * b[j];
  return s;
}

export function normalize(a) {
  const l = Math.hypot(...a);
  if (l < 1e-6) return null; // 打ち消し合ってゼロになった
  return a.map((x) => x / l);
}

/** v に一番近い言葉。candidates は単語番号の配列、accept(word) で除外できる */
export function nearest(words, v, candidates, accept = () => true) {
  let best = null;
  for (const i of candidates) {
    let c = 0;
    for (let j = 0; j < words.dim; j++) c += v[j] * words.q[i * words.dim + j];
    c /= words.norms[i];
    if ((!best || c > best.score) && accept(words.list[i])) best = { word: words.list[i], score: c };
  }
  return best;
}
