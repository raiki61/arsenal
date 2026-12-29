# arsenal の足し方の手引き

arsenal にワークフロー、ステップ、部品を足すか直す人のための手引きである。不具合と頼みは、[issue](https://github.com/raiki61/arsenal/issues) に書く。

## 足し方

![ワークフローの組み立て。ワークフローはステップを取り込み、スクリプトを呼ぶ。ステップは部品を並べて AI に渡す。フィクスチャは、AI を呼ばずに配線を確かめる](docs/building-blocks.svg)

足すときに触るのは、`arsenal/` の下の置き場である（上の図の点線の枠）。中のフォルダごとに何を置くかと、分けた訳は、[方式設計書の「置き場と依存の向き」](docs/design.md#5-置き場と依存の向き) にある。`engine/`（展開、起動、組み立て、検査、図と再生の仕組み）は読まなくてよい。

足す作業は、arsenal の clone の中で行い、arsenal への PR にする（プラグインとして入った写しは書き換えない。merge は arsenal のオーナーが決める）。先に [開発ルール](docs/rules.md) を読み、下の「[通す検査](#通す検査)」の 1 のとおり道具を入れる。すでにあるワークフローとステップを写して直すと早い。書き方の決まりは [組み立ての仕様](docs/specs/prompt-assembly.md) にある。

1. 部品を足す: `arsenal/prompts/<core、adapters、flows のどれか>/…/<名前>.md` に Markdown で書く（置き場所、種類、書き方は、[組み立ての仕様の 4 章](docs/specs/prompt-assembly.md#4-部品)）。
2. ステップを足す: `bun run --cwd dev new-step step-<名前>` で、ステップとそのフィクスチャのひな形を作り、`TODO` や空の値の所を埋める（埋める所の一覧は、作られたファイルの 1 行目。型は[組み立ての仕様の 2 章](docs/specs/prompt-assembly.md#2-ステップの型)）。
   - `output_format`（AI に返させる出力の形）を埋めたら、フィクスチャの `run:` の値（AI の代わりに返す値）も、その形に直す（直さないと `workflow-test` が失敗する）。
   - 新しいモデルの別名は、`arsenal/aliases.yaml` に足す。`workflow-test` は別名を確かめないので、足し忘れは動かすまで分からない（[検証記録](docs/trials.md)の検証 13）。
3. ワークフローを足す: `arsenal/weapons/<名前>.yaml` に、ステップを `include:` で取り込み、`with:` でつなぐ（[組み立ての仕様の 5 章](docs/specs/prompt-assembly.md#5-ワークフローからの使い方)）。AI を呼ばない処理は `arsenal/scripts/<名前>.ts` に書き、テストを隣に置く。
4. ワークフローのフィクスチャを、`arsenal/tests/weapons/<名前>/` に置く（[組み立ての仕様の 6 章](docs/specs/prompt-assembly.md#6-テスト項目)）。

流れの図（`docs/flows/`）と、会話からの入口のスキル（`skills/<名前>/SKILL.md`）は、`bun run --cwd dev fix` が作るので、手で書かない（[流れの図](docs/flows/README.md)）。`fix` が書き換えたファイルも、同じ PR に入れる（`check` が作り直して比べる）。

書く場所と書き方が決まりに無いときは、[方式設計書の「設計の考え方」](docs/design.md#3-設計の考え方)で決める。決められないときは、近い所に置かずに止めて、arsenal のオーナーに知らせる（issue に書く）。

## 通す検査

PR を出す前に、次を手元で通す（決まりと訳は、[開発ルール](docs/rules.md)の冒頭）。`check` は git が管理するファイルだけを見るので、新しいファイルは先に `git add` する。

1. 道具を入れ、検査を通す。

   ```sh
   bun install --cwd dev
   bun run --cwd dev check
   ```

   - 失敗したら、表示された理由と直し方に従って直す。整形の違いだけなら、`bun run --cwd dev fix` で直る（Markdown の表も対象）。

2. ワークフローとステップの配線を、フィクスチャで確かめる（Archon〔ワークフロー実行ツール〕が要る。入れ方は、[使い方の手引きの「Archon」](docs/usage.md#archon)。AI は呼ばない）。

   ```sh
   bun run --cwd dev workflow-test
   ```

   - 落ちたら、`✘` の行の下に、どの例のどの確かめが落ちたかが出る。
   - `resolved-text-contains` なら、ノード（ワークフローの中の 1 つの仕事）に届いた文に、例が期待する字が無い。落ちた画面（`workflow-test` の出力）には、期待した字だけが出て、届いた字は出ない。原因と、届く字の形は、[組み立ての仕様の 6 章](docs/specs/prompt-assembly.md#6-テスト項目)にある。
   - `failed to load` なら、無いステップ、スクリプト、`returns:` の id を指している。

3. テストを直したときは、そのファイルだけを実行する。テストの全部（`bun run --cwd dev test`）は、手元では実行しない（CI が実行する）。

   ```sh
   bun test <ファイル>
   ```

   ワークフローを足すか直したときは、`bun test engine/replay/template/state.test.ts` も実行する。[実行の再生](docs/terms.md)（終わった実行を流れの図の上で再生する 1 枚の HTML）が、そのワークフローの図で、出力を渡すステップから受け取るステップへの線を見つけられるかを確かめる。落ちたら、書いたワークフローの YAML の誤りではなく `engine/` の側の不具合なので、自分で直さず [issue](https://github.com/raiki61/arsenal/issues) に書く。

4. 部品（`arsenal/prompts/`）を足すか直したときは、ワークフロー `read-alone` を、足すか直した部品にかける。返った指摘の扱いは、[開発ルール](docs/rules.md)の冒頭にある。
   1. リポジトリの根で、次を打つ（git が知っている物だけを拾うので、足した部品は先に `git add` する）。

      ```sh
      bun engine/launch/arsenal.ts workflow try --workflow read-alone --no-worktree --json \
        --input paths="$(git diff --name-only --diff-filter=AMR "$(git merge-base origin/main HEAD)" -- arsenal/prompts | tr '\n' ' ')"
      ```

   2. `read-alone` の実行の終わりを待ち、その結果を取る（打ち方は、[使い方の手引きの「会話を使わずに動かす」](docs/usage.md#会話を使わずに動かす)の 2 と 3）。

## リポジトリの設定を変える

GitHub のリポジトリの設定の値は、`.github/` の下のファイルが正本で、そう設定した訳は[リポジトリの設定](docs/repo-settings.md)にある。GitHub は、これらのファイルを自動では読まない。

1. PR で、ファイルと[リポジトリの設定](docs/repo-settings.md)を直し、マージする。

2. リポジトリの管理者が、リポジトリの根で、次を打って適用する。

   ```sh
   gh api -X PUT repos/{owner}/{repo}/vulnerability-alerts
   gh api -X PUT repos/{owner}/{repo}/private-vulnerability-reporting
   gh api -X PATCH repos/{owner}/{repo} --input .github/repo-settings.json
   gh api repos/{owner}/{repo}/rulesets --jq '.[] | "\(.id) \(.name)"'
   gh api -X PUT repos/{owner}/{repo}/rulesets/<ID> --input .github/rulesets/main.json
   gh api -X PUT repos/{owner}/{repo}/actions/permissions --input .github/actions-permissions.json
   ```

   - `<ID>` は、4 行目が出す一覧の、main のルールセットの id である。

   - ルールセットが無い場合は、4〜5 行目の代わりに、作成する。

     ```sh
     gh api -X POST repos/{owner}/{repo}/rulesets --input .github/rulesets/main.json
     ```

3. GitHub の実際の設定が、ファイルと同じかを確かめる（`gh api repos/{owner}/{repo}` などで値を取って、`.github/` の下の各ファイルと見比べる。訳は[リポジトリの設定](docs/repo-settings.md)）。ファイルに入らない 2 つ（脆弱性の通知と、脆弱性の非公開の報告）は、`gh api repos/{owner}/{repo}/vulnerability-alerts` と `gh api repos/{owner}/{repo}/private-vulnerability-reporting` で、有効かを読む。設定を変える PR を出すときにも、突き合わせる。
