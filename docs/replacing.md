# arsenal の入れ替えの作業

Archon（ワークフロー実行ツール）の版を上げるときと、AI のツールを Claude Code から別の物に替えるときと、モデルを替えるときに、する事と直す所である。その作業のときに読む。上げ方と替え方の決定と訳は、[方式設計書の 6.2](design.md#62-バージョンの更新手順) と [8.4](design.md#84-ai-のツールに縛られない作り) にある。

## Archon の版を上げる

更新は専用の PR 1 本で行う（[方式設計書の 6.2](design.md#62-バージョンの更新手順)）。その PR の手順:

1. リリースノートの Breaking と Changed を読み、影響する箇所を洗い出す。
2. 置き場（`arsenal/` の下の、部品〔`arsenal/prompts/`〕を除く全部。部品を除く訳は[方式設計書の 6.2](design.md#62-バージョンの更新手順)）、`engine/`（実行の再生が Archon の出力を読む所は `engine/replay/archon.ts`）と、Archon のコマンドを書いた共通の手順（`skills/run-workflow/SKILL.md`）、[README](../README.md) と[使い方の手引き](usage.md)の手順、外のベンチで測る手順と変換のスクリプト（`evals/`）、Archon のコマンドや動きを書いた文書（`docs/`。確かめ直した結果の行き先は、[検証記録](trials.md)の頭）を修正する。
3. AI を呼ばないフィクスチャ（AI の答えを固定で返すテスト。`arsenal/tests/`）を、`bun run --cwd dev workflow-test` で実行する。あわせて、手元でワークフロー 1 本を通しで動かす（CI は AI を呼ばない。[方式設計書の 13.1](design.md#131-ci)）。更新 PR のブランチで、CI のジョブ `other-os` を手で動かし（打ち方は `.github/workflows/check.yml` のコメント）、macOS と Windows でも、上げる先の版の SHA-256（リポジトリの根のファイル `ARCHON_VERSION` の 3 行目から）で照合してから入ってフィクスチャが通ることを、main に入れる前に確かめる。
4. 設計が頼っている動きのうち、Archon の文書に無いもの（[検証記録](trials.md) で、見出しの下に「Archon の版を上げたら確かめ直す」と書いた検証）を、上げる先の版で確かめ直す（[開発ルール 4.4](rules.md#44-archon-の文書に書かれた動きだけに頼る)）。
5. バージョン、影響した変更、修正箇所、かかった工数を、その PR の本文に記録する（PR の本文の受け持ちは、[開発ルール 1.7](rules.md#17-文書の受け持ちと書き方)）。

## AI のツールを替える

Claude Code への依存（AI のアダプター）を閉じ込めた場所は、[方式設計書の 8.4](design.md#84-ai-のツールに縛られない作り) にある。別の AI に替えるときに、作り直すものは、次のとおりである。呼び出し元への入口（`skills/` のスキルと、`.claude-plugin/` のプラグインの宣言）は、ここに数えない（訳は[方式設計書の 5.2](design.md#52-分ける訳)）。

- 仕組みの側の Archon の設定（`engine/launch/archon-config.yaml`。中身と訳は、そのコメント）
- 書き込みの禁止と、サンドボックスの指定
- ステップに書く、使えるツールとスキルの指定
- モデルの名前（別名の先）
- 実行の再生が、AI のツールの出来事から、サブエージェントへの頼み、スキルの呼び出し、構造化した答え、ツールの引数を読む所（`engine/replay/claude.ts`。知らない名前のツールの扱いは、その頭のコメント）
- 公開のベンチの採点の AI の代わり（`evals/claude-code-judge.ts`。使う手順は、[walk-review を外のベンチで測るの「打つ順」](../evals/outside-bench.md#打つ順)）
- 続きの問い（[開発ルール 3.6](rules.md#36-同じ-ai-への続きの問いはステップの中で同じ会話に出す)）。ステップの 3 つ目のノード `followup` の形は、[組み立ての仕様の 2 章](specs/prompt-assembly.md#2-ステップの型)にある。替えた先の AI のツールで、次の 2 つを確かめる。
  - `followup` の `context: { resume: run }` で、Archon が `run` の会話を分岐して続けられること
  - `followup` が問い（`prompt`）のほかの値を `run` とそろえる形（検査 `step-has-the-shape` が強いる）で、`run` の会話をプロンプトのキャッシュから読めること

ステップごとの、使えるツール、スキル、サンドボックスの指定と、`systemPrompt` は、ステップごとに書き直す（訳は[方式設計書の 8.4](design.md#84-ai-のツールに縛られない作り)）。あわせて、次を直す。

- ステップの型の検査（`engine/lint/rules.ts` の `stepForm`）と、[組み立ての仕様の 2 章](specs/prompt-assembly.md#2-ステップの型)の例
- 流れの図の、AI のノードのうち図の描き方を決めたキー（`engine/figure/figure.ts` の `KNOWN_AI`）

あわせて、次の「[見直す物を探す](#見直す物を探す)」の手順で、道具に頼る部品と前提を確かめ直す。

## モデルを替える

別名の先（`arsenal/aliases.yaml`）を替える。そのうえで、次の「[見直す物を探す](#見直す物を探す)」の手順で、モデルに頼る部品と前提を確かめ直す。

## 見直す物を探す

AI のツールかモデルを替えるときに、見直す物は、フォルダではなく検索で探す（訳は、[開発ルールの 4.5](rules.md#45-モデルや実行ツールに合わせる文は実行環境の注意にだけ書く)）。

1. `arsenal/prompts/` を、製品の名前（Claude Code、Claude API、GitHub、MCP など）と、出所のコメントのドメイン（`code.claude.com`、`platform.claude.com` など）で検索し（例: `grep -rlE 'Claude Code|Claude API|GitHub|MCP|code\.claude\.com|platform\.claude\.com' arsenal/prompts`）、当たった部品の文が、替えた先でも正しいかを見直す。
2. `arsenal/components/` の前提と外す条件のコメントと、`arsenal/aliases.yaml` の、モデルの別名ごとの根拠のコメントを検索し（例: `grep -rn '外す条件' arsenal/components`）、替えた先で確かめ直す。
3. `arsenal/prompts/adapters/runtime-notes/` の部品は、1 つずつ外して結果を比べ、効いていなければ消す（[開発ルールの 1.3](rules.md#13-足す前に外せるものを探す)）。
