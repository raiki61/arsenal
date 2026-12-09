# プロンプト組み立ての仕様

- ステータス: 実装済み（つなぐコードは `engine/assemble/assemble.ts`）。型が固定した版の Archon で通しで動くことは、実機で確かめてある（[検証記録](../trials.md) の検証 13）。
- 位置づけ: [方式設計書](../design.md) の 2 章で決めた方式を、ステップを書く人のための決まりとして具体化したもの。方式を選んだ理由は方式設計書にある。
- 読み手: ワークフロー（`weapons/`）、ステップ（`components/`）、部品（`materials/`）、スクリプト（`scripts/`）、答えの例（`tests/`）を書く人と、つなぐコードを保守する人。
- 用語: 方式設計書の「用語」にある（ステップ、部品、つなぐコードなど）。Archon は、ワークフロー実行ツールである。

## 1. 目的と境界

AI のノードに渡す文を、ためておける部品から作る。やることは「選んだ部品を、決めた順に並べる」だけである。人は、ステップの YAML 1 枚と、そこに書いた部品を読めば、AI に何が渡るかが分かる。決めたことと理由は、方式設計書の 2.2 と 2.3 にある。

## 2. ステップの型

ステップは、Archon の書式の YAML 1 枚で、ワークフローから取り込む（`include:`）。どのステップも、次の形だけにする。

```yaml
name: step-review
description: One review step. Assembles the materials and asks the AI for findings.
inputs:
  input: { description: このステップに渡す物 }
returns: run
nodes:
  - id: assemble
    script: assemble
    runtime: bun
    with:
      system: [personas/reviewer]
      prompt: [policies/review, instructions/review]
    output_format:
      type: object
      properties: { system: { type: string }, prompt: { type: string } }
      required: [system, prompt]
  - id: run
    depends_on: [assemble]
    context: fresh
    model: "@review"
    allowed_tools: [Read, Grep, Glob]
    systemPrompt: $assemble.output.system
    prompt: |
      $assemble.output.prompt

      # 入力
      $INPUTS.input
    output_format: { ... }
```

この形は、検査が正本である（`engine/lint/rules.ts` の `step-has-the-shape`）。外れると、`bun run --cwd dev check` が、違う場所と直し方を出す。人が書くのは、`name:` の `<名前>`（ファイル名と同じ `step-<名前>`）、`inputs.input.description` の文、`with:` に並べる部品、`run` の `model`、`allowed_tools`、`output_format`、それと `description` の文だけである。新しいステップは、`bun run --cwd dev new-step step-<名前>` で、この型のひな形から作る。人が書く所は、仮の値（`TODO`、`@TODO`、空の並び、項目の無い `output_format`）で埋まっていて、ファイルの 1 行目に場所が並ぶ。作った直後のファイルは、検査をそのまま通る（`engine/scaffold/new-step.test.ts` が確かめる）。答えの例の模擬実行も通ることは、2026-12-09 に固定した版の Archon で手で確かめた。型に無いキー（`denied_tools`、`skills`、`sandbox` など。方式設計書の 2.8 の表と、その下の箇条書き）が要るステップを作るときは、検査の型（`engine/lint/rules.ts` の `stepForm`。人が書く所には、ひな形に置く仮の値も書く）と、この例を一緒に広げる。

`output_format` の項目は、短い値（数、真偽、ID、1 行の文字列）なら、型を付けてそのまま返させる。1 行に縛る `pattern`（`components/step-review.yaml` の例）は、この短い値にだけ付ける。複数行の文章は、`output_format` の文字列で返させ（`pattern` を付けない）、すぐ後のスクリプトのノードがファイルに書く（開発ルール 2.2）。AI にファイルを書かせるために、`allowed_tools` に書くツールを足さない。

型にした理由と、検査の外の決まり:

- `name:` は、ファイル名と同じ `step-<名前>` にする。ワークフローは、この名前で取り込み（`include:`）、展開先のフォルダも同じ名前になる（[起動スクリプトの仕様](launch.md) の 3 章）。`step-` で始める訳は、方式設計書の「置き場と依存の向き」にある。
- `assemble` に `system` と `prompt` の `output_format` を書くのは、`run` が `$assemble.output.system` を読むためである。
- 入力は `input` の 1 つである。2 つ以上を渡すときは、ワークフローの `with:` の `input` に、見出しを付けて 1 つの文にまとめ、見出しの直下に、中身が何で、どの形か（例: 変更の目的を書いた文書のパス。無ければ空）を 1 行書く。AI に届くのは `# 入力` の下の文だけで、`inputs.input.description` は届かないため、入力の説明はここに置く。決めたことは、方式設計書の 2.2 の 2 にある。
- `run` を `context: fresh` にするのは、新しい会話で始めるためである。取り込んだステップの `context: fresh` のノードが、取り込んだ側のワークフローの前のノードの会話を引き継がないことは、実機で確かめた（検証 13）。
- `systemPrompt` には、`system` に並べた部品だけが入る（方式設計書の 2.2 の 7）。
- モデルを別名（`@review` など）で書き、effort を書かない理由は、方式設計書の 2.8 にある。
- 出力の各フィールドの書き方の文は、`output_format` に書く（方式設計書の 2.2 の 4）。
- ステップの答えの例（Archon の `workflow test` の fixtures）の置き先は、起動スクリプトの仕様の 3 章にある。

## 3. つなぐコード

- `engine/assemble/assemble.ts` の 1 本である。ステップの `script: assemble` から呼ばれる。
- `with:` の `system` と `prompt` に書いた部品を、書いた順に後ろへ足し、`{ system, prompt }` の 2 本を JSON で返す。部品の間には改行を 1 つ挟む。部品の本文は変えない。
- 部品の名前は、`materials/` からの、拡張子を除いたパスで書く（例: `personas/reviewer`）。展開先を Archon が写したコピーの根（`PACK_DIR`）の `materials/<名前>.md` を読む。
- 無い部品を書くと、失敗して何も返さない。Archon は、そのステップを失敗にし、AI は呼ばれない。
- 行数に上限を置く。検査が正本である（`engine/lint/rules.ts` の `script-node-stays-thin`）。

## 4. 部品

- 置き場所: `materials/<種類>/<名前>.md`。形式は UTF-8 の Markdown。
- 部品は、自分の外を知らない（方式設計書の「設計の考え方」の 1）。知ってよいのは、何を見て、どう判断し、どう振る舞うかだけで、入力の並べ方、出力の形、流れ、ほかの部品、道具は外が持つ。判断に要る定義は部品に、その結果を書く欄と字は `output_format` に書く。値を入れる記号は書いても働かず、字のまま届く（方式設計書の 2.2 の 1、6 章のテスト）。止める形と代わりの形は、AGENTS.md の「レビューで見る事」にある。
- 種類は、その文が答える問いで分ける。1 つの文が 2 つの問いに答えるなら、文を分ける。
  - 役（`personas`）: 誰として、何をし、何をしないか。`system` に並べる（方式設計書の 2.2 の 7）。
  - 知識（`knowledge`）: 何を何と呼び、何をもって当てはまるとするか。レビュー観点も知識である。
  - 方針（`policies`）: 何を採り、何を採らず、ぶつかったらどちらを先にするか。
  - 手順（`instructions`）: 何から、どの順にするか。
  - 実行環境の注意（`runtime-notes`）: そのモデル、実行ツール、道具を替えたら要らなくなるか（開発ルール 1.3、4.5）。

## 5. ワークフローからの使い方

ワークフローに書ける物は、開発ルール 4.2 にある。繰り返し、分岐、並列は、ワークフローに Archon の書き方で書く。

```yaml
name: review-change
returns: review
nodes:
  - id: collect
    script: collect
    runtime: bun
  - id: review
    include: step-review
    depends_on: [collect]
    with: { input: $collect.output }
```

- 置き場所は `weapons/<名前>.yaml` とする。AI を呼ばないスクリプト（例の `collect`）は、`scripts/` に置く（`<名前>.ts`。展開で、つなぐコードと同じ所に写るので、`assemble` という名前は使えない）。スクリプトは、ノードの `with:` の値を、環境変数 `INPUTS_<名前>` で受け取る（Archon の文書の `guides/script-nodes.md`）。取り込むステップとスクリプトが無いと、Archon が読み込みで止める（`bun run --cwd dev workflow-test` が失敗する）。
- `returns:` には、ワークフローの結果として返すノードの id を書く（例では `review`）。無い id を書くと、Archon が読み込みで止める（`bun run --cwd dev workflow-test` が失敗する）。
- ワークフローの答えの例の置き先は、起動スクリプトの仕様の 3 章にある。書き方は 6 章にある。

## 6. テスト項目

つなぐコードは、Archon と同じ渡し方（`PACK_DIR` と `INPUTS_<名前>` の環境変数）で起動してテストする。

1. `with:` に書いた順に部品が並び、本文が変わらずに `system` と `prompt` の 2 本で返る。部品の中の `$INPUTS.input` などは、字のまま残る。
2. 空の並びは、空の文字列になる。
3. 無い部品を書くと、失敗して、何も返さない。

ステップとワークフローの配線は、答えの例（`tests/`）を使い、`bun run --cwd dev workflow-test` で確かめる（AI を呼ばない。動かし方は `engine/launch/workflow-test.ts` の頭のコメント）。

答えの例は、Archon の `workflow test` の fixtures の形で書く（Archon の文書の `reference/cli.md` の「`workflow test`」）。1 つの例が、1 つの `<名前>.stubs.yaml` である。決まったキーの外は、ノードの id ごとの答えの代わりの値になる。

- `<ノードの id>: <値>`: そのノードの出力の代わり。AI のノードには、`output_format` の形の値を書く。取り込んだステップのノードは、`<取り込むノードの id>__assemble`、`<取り込むノードの id>__run` の id で書く（例: `review__run`）。
- `fixture.expect`: 終わり方。`completed`（既定）、`failed` など。
- `fixture.reached`: 完了するか、値を差し替えられるはずのノードの id の並び。
- `fixture.inputs`: ワークフローかステップの `inputs:` に渡す値。ステップの例では `input`。
- `fixture.resolved-text-contains`: ノードの id ごとに、そのノードに渡る文に入るはずの字。部品の見出しを書くと、部品が AI のノードに届いたかを確かめられる。
- `exec-code: true`: `script:` のノードを、差し替えずに実際に動かす。ステップの例に書くと、つなぐコードが動き、部品の文が AI のノードの文に入るかまで確かめられる。

## 7. 決めていない事項

- 1 本のステップに、2 つ以上の AI のノードを置くか。置きたい事例が出た時点で決める。
