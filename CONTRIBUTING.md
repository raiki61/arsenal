# arsenal の足し方の手引き

arsenal にワークフロー、ステップ、部品を足すか直す人が読む文書である。使い方は、[README](README.md) と [使い方の手引き](docs/usage.md) にある。

## 足し方

![ワークフローの組み立て。ワークフローはステップを取り込み、スクリプトを呼ぶ。ステップは部品を並べて AI に渡す。フィクスチャは、AI を呼ばずに配線を確かめる](docs/building-blocks.svg)

足すときに触るのは、`arsenal/` の下の置き場である（上の図の点線の枠）。中のフォルダごとに何を置くかと、分けた訳は、[方式設計書の「置き場と依存の向き」](docs/design.md#5-置き場と依存の向き) にある。`engine/`（展開、起動、組み立て、検査、図と再生の仕組み）は読まなくてよい。

足す作業は、arsenal の clone の中で行い、arsenal への PR にする（プラグインとして入った写しは書き換えない。merge は arsenal のオーナーが決める）。先に [開発ルール](docs/rules.md) を読み、`bun install --cwd dev` を 1 回打つ。この文書の `<arsenal>` は、clone の根である。すでにあるワークフローとステップを写して直すと早い。書き方の決まりは [組み立ての仕様](docs/specs/prompt-assembly.md) にある。

1. 部品を足す: `arsenal/prompts/<core、adapters、flows のどれか>/…/<名前>.md` に Markdown で書く（置き場所、種類、書き方は、[組み立ての仕様の 4 章](docs/specs/prompt-assembly.md#4-部品)）。
2. ステップを足す: `bun run --cwd dev new-step step-<名前>` で、ステップとそのフィクスチャのひな形を作り、`TODO` や空の値の所を埋める（埋める所の一覧は、作られたファイルの 1 行目。型は[組み立ての仕様の 2 章](docs/specs/prompt-assembly.md#2-ステップの型)）。
   - `output_format` を埋めたら、フィクスチャの `run:` の値も、その形に直す（直さないと `workflow-test` が失敗する）。
   - 新しいモデルの別名は、`arsenal/aliases.yaml` に足す。`workflow-test` は別名を確かめないので、足し忘れは動かすまで分からない（検証 13）。
3. ワークフローを足す: `arsenal/weapons/<名前>.yaml` に、ステップを `include:` で取り込み、`with:` でつなぐ（[組み立ての仕様の 5 章](docs/specs/prompt-assembly.md#5-ワークフローからの使い方)）。AI を呼ばない処理は `arsenal/scripts/<名前>.ts` に書き、テストを隣に置く。
4. ワークフローのフィクスチャを、`arsenal/tests/weapons/<名前>/` に置く（[組み立ての仕様の 6 章](docs/specs/prompt-assembly.md#6-テスト項目)）。

流れの図（`docs/flows/`）と、会話からの入口のスキル（`skills/<名前>/SKILL.md`）は、`bun run --cwd dev fix` が作るので、手で書かない（[流れの図](docs/flows/README.md)）。新しいファイルを `git add` してから、次の 2 つを通す（arsenal の検査は git が管理するファイルだけを見る。どちらも AI は呼ばない）。

```sh
bun run --cwd dev check
bun run --cwd dev workflow-test  # Archon が要る
```

- `workflow-test` には Archon が要る（入れ方は、[使い方の手引きの「Archon」](docs/usage.md#archon)）。
- 部品（`arsenal/prompts/`）を足すか直したら、PR を出す前に、ワークフロー `read-alone` もかける（打ち方は、[開発ルール](docs/rules.md)の冒頭）。
- `check` が落ちたら: 整形の違いだけなら `bun run --cwd dev fix` で直る。arsenal の検査は `error[<検査の名前>]` の行と `直し方:` の文を出すので、それに従う。
- `workflow-test` が落ちたら: `✘` の行の下に、どの例のどの確かめが落ちたかが出る。`resolved-text-contains` なら、部品か入力がノードに届いていない（ステップの `with:` か、ワークフローの `with:` の配線を見る）。`failed to load` なら、無いステップ、スクリプト、`returns:` の id を指している。

書く場所と書き方が決まりに無いときは、[開発ルール](docs/rules.md)の冒頭と [4.7](docs/rules.md#47-置き場の無い物は近い所に置かない) に従う。
