# ロゴスの円環

言葉を4つ並べて呪文を唱えるローグライクの、試作と仕様です。2026-12-25時点。

## 最初に読むもの

1. `docs/企画書.md`：何を作るか
2. `CLAUDE.md`：開発の決まりと注意点（Claude Code が自動で読む）
3. `docs/SPEC.md`：計算式と定数
4. `docs/TASKS.md`：作業の順番と完了条件

## 動かす

```bash
npm install         # 最初の1回だけ（Node 24以上）
npm run dev         # http://localhost:5173 でゲーム。/circle.html は魔法陣の確認ページ（開発用）
npm test            # 計算、魔法陣、ゲーム進行が試作と一致するか
node tools/autoplay.mjs 100   # 自動プレイで勝率と偏りを測る
npm run build       # 型の検査と、公開用ファイルの作成
npm run prototype   # http://localhost:8000 で最新の試作
npm run lab         # http://localhost:8001 で実験室（古い威力計算）
```

試作と実験室には Python が要ります。

## 中身

| 場所 | 内容 |
|---|---|
| `src/core/` | 単語ベクトルと呪文の計算。画面には触らない |
| `src/game/` | ゲームの進行。「今の状態 + 操作 → 次の状態」を決める。画面には触らない |
| `src/circle/` | 魔法陣の図形を作る計算。画面には触らない |
| `src/ui/` | 画面の処理。陣をSVGにするのは `svg.ts` だけ。重い計算は `worker.ts` に任せる |
| `src/data/` | 数値、つなぎの言葉、敵、陣の部品と次元の対応（JSON） |
| `tools/circle.prototype.js` | 試作の描画コード。陣の正解データを作るためだけに残す |
| `test/` | 試作の出力（`golden.json`）との一致テスト |
| `prototype/` | 最新の試作（1つのHTML）とデータ |
| `lab/` | 足し算、仕込み（引き算）、旧ルールの実験ページ |
| `tools/build_vocab.py` | 単語ベクトルからデータを作る |
| `analysis/` | ルール比較の計算。記録用で、このままでは動かない |
