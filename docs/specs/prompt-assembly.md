# プロンプト組み立ての仕様

- ステータス: 実装済み（つなぐコードは `engine/scripts/assemble.ts`）。型が Archon v0.18.0 で通しで動くことは、実機で確かめてある（[検証記録](../trials.md) の検証 13）。
- 位置づけ: [方式設計書](../design.md) の 2 章で決めた方式を、ステップを書く人のための決まりとして具体化したもの。方式を選んだ理由は設計書にある。
- 読み手: ステップ（`steps/`）と部品（`facets/`）を書く人と、つなぐコードを保守する人。
- 用語: 設計書の「用語」にある（ステップ、ファセット、つなぐコードなど）。Archon は、ワークフロー実行ツールである。

## 1. 目的と境界

AI のステップに渡す文を、ためておける部品（ファセット）から作る。やることは「選んだ部品を、決めた順に並べる」だけである。人は、ステップの YAML 1 枚と、そこに書いた部品を読めば、AI に何が渡るかが分かる。決めたことと理由は、設計書の 2.2 と 2.3 にある。

## 2. ステップの型

ステップは、Archon の取り込める（`include:`）小さなワークフロー 1 枚である。どのステップも、次の形だけにする。

```yaml
name: step-review
description: One review step. Assembles the facets and asks the AI for findings.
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

この形は、検査が正本である（`engine/lint/rules.ts` の `step-has-the-shape`）。外れると、`bun run check` が、違う場所と直し方を出す。人が書くのは、`name:` の `<名前>`、`with:` に並べる部品、`run` の `model`、`allowed_tools`、`output_format`、それと `description` の文だけである。

型にした理由と、検査の外の決まり:

- `name:` を `step-<名前>` にするのは、ワークフローがこの名前で取り込むためである（展開先は [起動スクリプトの仕様](launch.md) の 3 章）。
- `assemble` に `system` と `prompt` の `output_format` を書くのは、`run` が `$assemble.output.system` を読むためである。
- 入力を `input` の 1 つにする理由は、設計書の 2.2 の 2 にある。
- `run` を `context: fresh` にするのは、新しい会話で始めるためである。取り込んだステップの `context: fresh` のノードが、呼び出し元の会話を引き継がないことは、実機で確かめた（検証 13）。
- `systemPrompt` には、`system` に並べた部品だけが入る（設計書の 2.2 の 7）。
- モデルを別名（`@review` など）で書き、effort を書かない理由は、設計書の 2.8 にある。
- 出力の各フィールドの書き方の文を `output_format` に書く理由は、設計書の 2.2 の 4 にある。
- ステップの答えの例（Archon の `workflow test` の fixtures）の置き場は、起動スクリプトの仕様の 3 章にある。

## 3. つなぐコード

- `engine/scripts/assemble.ts` の 1 本である。ステップの `script: assemble` から呼ばれる。
- `with:` の `system` と `prompt` に書いた部品を、書いた順に後ろへ足し、`{ system, prompt }` の 2 本を JSON で返す。部品の間には改行を 1 つ挟む。部品の本文は変えない。
- 部品の名前は、`facets/` からの、拡張子を除いたパスで書く（例: `personas/reviewer`）。展開先を Archon が写したコピーの根（`PACK_DIR`）の `facets/<名前>.md` を読む。
- 無い部品を書くと、失敗して何も返さない。Archon は、そのステップを失敗にし、AI は呼ばれない。
- 行数に上限を置く。検査が正本である（`engine/lint/rules.ts` の `scripts-stay-thin`）。

## 4. ファセット

- 置き場所: `facets/<種類>/<名前>.md`。種類は 4 つ: `personas`（役）、`knowledge`（知識）、`policies`（方針）、`instructions`（手順）。
- 形式: UTF-8 の Markdown。
- 値を入れる記号は書かない。書いても働かず、`$INPUTS` や `{{` も字のまま AI に届く（設計書の 2.2 と 2.3、確かめは 6 章のテストと検証 13）。値は、ステップの入力で渡す。
- ほかに、モデルや実行ツールに合わせる文（実行環境の注意）は、`facets/runtime-notes/` に分ける（開発ルール 4.5）。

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

- 置き場所は `workflows/<名前>.yaml` とする。AI を呼ばないスクリプト（例の `collect`）は、`engine/scripts/` に置く。取り込むステップとスクリプトが無いと、Archon が読み込みで止める（`bun run workflow-test` が失敗する）。
- ワークフローの答えの例の置き場は、起動スクリプトの仕様の 3 章にある。答えの例のファイルでは、取り込んだステップのノードの出力を、`<取り込むノードの id>__assemble`、`<取り込むノードの id>__run` のキーで書く（例: `review__run`）。

## 6. テスト項目

つなぐコードは、Archon と同じ渡し方（`PACK_DIR` と `INPUTS_<名前>` の環境変数）で起動してテストする。

1. `with:` に書いた順に部品が並び、本文が変わらずに `system` と `prompt` の 2 本で返る。部品の中の `$INPUTS.input` などは、字のまま残る。
2. 空の並びは、空の文字列になる。
3. 無い部品を書くと、失敗して、何も返さない。

ステップとワークフローの配線は、答えの例（`tests/`）を使い、`bun run workflow-test` で確かめる（AI を呼ばない。動かし方は `engine/launch/workflow-test.ts` の頭のコメント）。ステップの例に `exec-code: true` を書くと、つなぐコードが実際に動き、部品の文が AI のノードの文に入るかまで確かめられる。

## 7. この仕様で決めていない事項

- 1 本のステップに、2 つ以上の AI のノードを置くか。置きたい事例が出た時点で決める。
