"""単語ベクトルから、ゲーム用のデータ（vocab.json / power.json / tab.json）を作る。

使い方:
  pip install numpy msgpack murmurhash janome
  # spaCy の ja_core_news_lg-3.8.0 の wheel を取得しておく（chiVe v1.1 mc90, 48万語・300次元を含む）
  # https://github.com/explosion/spacy-models/releases/tag/ja_core_news_lg-3.8.0
  python tools/build_vocab.py --wheel ja_core_news_lg-3.8.0-py3-none-any.whl --out prototype

chiVe v1.3 など別のモデルに替えるときは load_spacy_wheel() と同じ形
（頻度順の単語リスト, 単語×次元の配列）を返す関数を足す。
"""
import argparse, base64, json, re, zipfile, io
from pathlib import Path
import numpy as np

M64 = 0xC6A4A7935BD1E995
MASK = (1 << 64) - 1

def murmur64a(b: bytes, seed: int = 1) -> int:
    """spaCy の StringStore と同じハッシュ。"""
    h = (seed ^ (len(b) * M64)) & MASK
    n = len(b) // 8
    for i in range(n):
        x = int.from_bytes(b[i * 8:i * 8 + 8], "little") * M64 & MASK
        x = (x ^ (x >> 47)) * M64 & MASK
        h = (h ^ x) * M64 & MASK
    if b[n * 8:]:
        h = (h ^ int.from_bytes(b[n * 8:], "little")) * M64 & MASK
    h = (h ^ (h >> 47)) * M64 & MASK
    return h ^ (h >> 47)

def load_spacy_wheel(path):
    import msgpack
    with zipfile.ZipFile(path) as z:
        base = next(n for n in z.namelist() if n.endswith("vocab/vectors"))[:-len("vectors")]
        vec = np.load(io.BytesIO(z.read(base + "vectors")))
        key2row = msgpack.unpackb(z.read(base + "key2row"), strict_map_key=False)
        strings = json.loads(z.read(base + "strings.json"))
    rows = {}
    for s in strings:
        r = key2row.get(murmur64a(s.encode()))
        if r is not None and r >= 0:
            rows[r] = s
    order = sorted(rows)  # 行番号はおおむね頻度の高い順
    return [rows[i] for i in order], np.array(order), vec

def select_words(words, rows, limit, max_row, block):
    from janome.tokenizer import Tokenizer
    tok = Tokenizer()
    bad = re.compile("|".join(block))
    keep, idx = [], []
    for r, w in zip(rows, words):
        if r > max_row or len(keep) >= limit:
            break
        if not re.fullmatch("[ぁ-んァ-ヶー一-龥々]{1,7}", w):
            continue
        if re.fullmatch("[ぁ-んー]", w) or re.fullmatch("[ァ-ヶー]{1,2}", w) or bad.search(w):
            continue
        t = list(tok.tokenize(w))
        if len(t) != 1:
            continue
        p = t[0].part_of_speech.split(",")
        noun = p[0] == "名詞" and (
            p[1] in ("一般", "サ変接続", "形容動詞語幹", "副詞可能")
            or (len(w) == 1 and p[1] not in ("非自立", "代名詞", "数")))
        if not noun or (re.fullmatch("[ァ-ヶー]+", w) and t[0].reading == "*"):
            continue
        keep.append(w); idx.append(r)
    return keep, np.array(idx)

def unit(x):
    return x / np.linalg.norm(x, axis=1, keepdims=True)

def main():
    a = argparse.ArgumentParser()
    a.add_argument("--wheel", required=True)
    a.add_argument("--out", required=True)
    a.add_argument("--words", type=int, default=40000)
    a.add_argument("--dim", type=int, default=300)
    a.add_argument("--max-row", type=int, default=330000)
    o = a.parse_args()
    block = [l for l in (Path(__file__).parent / "blocklist.txt").read_text("utf-8").splitlines() if l]
    words, rows, vec = load_spacy_wheel(o.wheel)
    keep, idx = select_words(words, rows, o.words, o.max_row, block)
    raw = vec[idx].astype(np.float64)
    length = np.linalg.norm(raw, axis=1)

    # 長さをそろえ、全体の平均を引き、違いの大きい順に次元を並べ替える
    x = unit(raw); x = unit(x - x.mean(0))
    u, _, _ = np.linalg.svd(x.T @ x)
    y = unit((x @ u)[:, :o.dim])
    q = np.round(np.clip(y / np.abs(y).max() * 127, -127, 127)).astype(np.int8)
    z = unit(q.astype(np.float64))

    # 言葉の力（10〜99）：もとのベクトルの長さの順位
    power = (10 + length.argsort().argsort() / len(keep) * 89).round().astype(int)

    # 振り切りの換算表：無作為な2語の cos を、正負それぞれ41分位で持つ
    rng = np.random.default_rng(3)
    hi = min(5000, len(keep))
    c = (z[rng.integers(100, hi, 80000)] * z[rng.integers(100, hi, 80000)]).sum(1)
    c = c[c < .999]; qs = np.linspace(0, 1, 41)
    tab = {"pos": np.quantile(c[c > 0], qs).round(4).tolist(),
           "neg": np.quantile(-c[c <= 0], qs).round(4).tolist()}

    out = Path(o.out); out.mkdir(parents=True, exist_ok=True)
    dump = lambda n, d: (out / n).write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), "utf-8")
    dump("vocab.json", [{"words": " ".join(keep), "dim": o.dim, "vec": base64.b64encode(q.tobytes()).decode()}])
    dump("power.json", [{"pow": power.tolist()}])
    dump("tab.json", tab)
    print(len(keep), "語", o.dim, "次元", "先頭:", keep[:10])

if __name__ == "__main__":
    main()
