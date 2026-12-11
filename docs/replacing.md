# arsenal の入れ替えの作業

Archon（ワークフロー実行ツール）の版を上げるときと、AI のツールを Claude Code から別の物に替えるときと、モデルを替えるときに、する事と直す所である。その作業のときに読む。上げ方と替え方の決定と訳は、[方式設計書の 6.2](design.md#62-バージョンの更新手順) と [8.4](design.md#84-ai-のツールに縛られない作り) にある。

## Archon の版を上げる

更新は専用の PR 1 本で行う（[方式設計書の 6.2](design.md#62-バージョンの更新手順)）。その PR の手順:

1. リリースノートの Breaking と Changed を読み、影響する箇所を洗い出す。
2. `arsenal/weapons/`、`arsenal/components/`、`arsenal/scripts/`、`arsenal/tests/`、`arsenal/aliases.yaml`、`engine/` と、Archon のコマンドを書いた共通の手順（`skills/run-workflow/SKILL.md`）、README の手順、Archon のコマンドや動きを書いた文書（`docs/`。確かめ直した結果は検証記録へ）を修正する。`engine/` のうち、実行の再生が Archon の出力を読む所は、`engine/replay/archon.ts` の 1 つに閉じてある。
3. AI を呼ばないフィクスチャ（AI の答えを固定で返すテスト。`arsenal/tests/`）を、`bun run --cwd dev workflow-test` で実行する。あわせて、手元でワークフロー 1 本を通しで動かす。CI では AI を呼ばない（[方式設計書の 13.1](design.md#131-ci)）。更新 PR のブランチで、CI のジョブ `other-os` を手で動かし（打ち方は `.github/workflows/check.yml` のコメント）、macOS と Windows でも、新しい版の SHA-256（リポジトリの根のファイル `ARCHON_VERSION` の 3 行目から）で照合してから入ってフィクスチャが通ることを、main に入れる前に確かめる。
4. 設計が頼っている動きのうち、Archon の文書に無いもの（[検証記録](trials.md) で、見出しの下に「Archon の版を上げたら確かめ直す」と書いた検証）を、新しい版で確かめ直す（[開発ルール 4.4](rules.md#44-archon-の文書に書かれた動きだけに頼る)）。
5. バージョン、影響した変更、修正箇所、かかった工数を記録する。記録の置き先は、まだ無い。最初の更新のときに作る。

## AI のツールを替える

Claude Code への依存（AI のアダプター）を閉じ込めた場所は、[方式設計書の 8.4](design.md#84-ai-のツールに縛られない作り) にある。別の AI に替えるときに、作り直すものは、次のとおりである。呼び出し元の入口（`skills/` のスキルと、`.claude-plugin/` のプラグインの宣言）も Claude Code の物だが、ワークフローの中の AI ではなく呼び出し元の側なので、ここには数えない（[方式設計書の 9.3](design.md#93-会話からの入口プラグインとスキル)）。

- 設定の切り離し（読み込む設定の範囲の指定）
- 書き込みの禁止と、サンドボックスの指定
- ステップに書く、使えるツールとスキルの指定
- モデルの名前（別名の先）
- 実行の再生が、AI のツールの出来事から、サブエージェントへの頼み、スキルの呼び出し、構造化した答え、ツールの引数を読む所（`engine/replay/claude.ts`。知らないツールは、普通のツールの行として出すので、替えても止まらない）
- 続きの問い（[開発ルール 3.6](rules.md#36-同じ-ai-への続きの問いはステップの中で同じ会話に出す)）で、前のノードの会話を分岐して続けること（Archon は、元と同じ AI のツールが対応しているときだけ続ける）と、キャッシュのために続きのノードの値（`output_format` を含む）を前のノードとそろえる検査（そろえないとキャッシュから読めないことは、Claude Code で確かめた。検証 29）

ステップごとの、使えるツール、スキル、サンドボックスの指定と、`systemPrompt` は、ステップの YAML に直接書く Archon の書式で、分けられない（[方式設計書の 8.4](design.md#84-ai-のツールに縛られない作り)）。そのため、ステップごとに書き直し、ステップの型の検査（`engine/lint/rules.ts` の `stepForm`）と[組み立ての仕様の 2 章](specs/prompt-assembly.md#2-ステップの型)の例も直す。流れの図も、AI のノードに描き方を決めていないキーがあると止まるので、`engine/figure/figure.ts` の `KNOWN_AI`（AI のノードのうち、図の描き方を決めたキーの一覧）を一緒に直す。

あわせて、次の「[見直す物を探す](#見直す物を探す)」の手順で、道具に頼る部品と前提を確かめ直す。

## モデルを替える

別名の先（`arsenal/aliases.yaml`）を替える。そのうえで、次の「[見直す物を探す](#見直す物を探す)」の手順で、モデルに頼る部品と前提を確かめ直す。

## 見直す物を探す

AI のツールかモデルを替えるときに、見直す物は、フォルダではなく検索で探す。部品のフォルダは、その文が答える問いで分けてあり、何に左右されるかでは分けていない（実行環境の注意と知識の見分け方は、[開発ルールの 4.5](rules.md#45-モデルや実行ツールに合わせる文は実行環境の注意にだけ書く)）。

1. `arsenal/materials/` を、製品の名前（Claude Code、Claude API、GitHub、MCP など）と、出所のコメントのドメイン（`code.claude.com`、`platform.claude.com` など）で検索し（例: `grep -rlE 'Claude Code|Claude API|GitHub|MCP|code\.claude\.com|platform\.claude\.com' arsenal/materials`）、当たった部品の文が、替えた先でも正しいかを見直す。
2. `arsenal/components/` の前提と外す条件のコメント（例: `step-judge.yaml` の、部品 `many-units` の幅を測ったモデル）と、`arsenal/aliases.yaml` の、モデルの別名ごとの根拠のコメントを検索し（例: `grep -rn '外す条件' arsenal/components`）、替えた先で確かめ直す。
3. `arsenal/materials/runtime-notes/` の部品は、1 つずつ外して結果を比べ、効いていなければ消す（[開発ルールの 1.3](rules.md#13-足す前に外せるものを探す)）。
