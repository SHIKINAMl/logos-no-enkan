# データの出典

- chiVe（Works Applications）Apache License 2.0 https://github.com/WorksApplications/chiVe （ライセンス https://www.apache.org/licenses/LICENSE-2.0 ）
- spaCy ja_core_news_lg 3.8.0（Explosion）CC BY-SA 4.0 https://github.com/explosion/spacy-models/releases/tag/ja_core_news_lg-3.8.0

`prototype/` と `lab/` の vocab.json、power.json、tab.json は、上の spaCy モデルに収められた chiVe の単語ベクトルを加工したもので、CC BY-SA 4.0（ https://creativecommons.org/licenses/by-sa/4.0/ ）で配布する。

加えた変更：名詞を4万語（`lab/` は2万語、100次元）選び、長さをそろえ、全体の平均を引き、次元を並べ替え、int8 に丸めた。手順は `tools/build_vocab.py`。
