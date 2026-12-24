# 呪文の五番勝負（仮）引き継ぎ一式

言葉を4つ並べて呪文を唱えるローグライクの、試作と仕様です。2026-12-25時点。

## 最初に読むもの

1. `docs/企画書.md`：何を作るか
2. `CLAUDE.md`：開発の決まりと注意点（Claude Code が自動で読む）
3. `docs/SPEC.md`：計算式と定数
4. `docs/TASKS.md`：作業の順番と完了条件

## 動かす

```bash
npm test            # 計算が試作と一致するか（Node 20以上、追加パッケージ不要）
npm run prototype   # http://localhost:8000 で最新の試作
npm run lab         # http://localhost:8001 で実験室（古い威力計算）
```

Windows で `python3` が見つからないときは、`python -m http.server 8000 --directory prototype` を直接実行してください。

## 中身

| 場所 | 内容 |
|---|---|
| `src/words.mjs`, `src/spell.mjs` | 計算部分の書き直し。テスト済みで、このまま使える |
| `src/circle.prototype.js` | 魔法陣の描画。試作から取り出しただけで、要整理 |
| `test/` | 試作の出力（`golden.json`）との一致テスト |
| `prototype/` | 最新の試作（1つのHTML）とデータ |
| `lab/` | 足し算、仕込み（引き算）、旧ルールの実験ページ |
| `tools/build_vocab.py` | 単語ベクトルからデータを作る |
| `analysis/` | ルール比較の計算。記録用で、このままでは動かない |
