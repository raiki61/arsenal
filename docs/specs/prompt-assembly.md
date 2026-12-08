# プロンプト組み立ての仕様

- ステータス: 実装済み（つなぐコードは `engine/scripts/assemble.ts`）。型が Archon v0.18.0 で通しで動くことは、実機で確かめてある（issue #23 の確かめ）。
- 位置づけ: [方式設計書](../design.md) の 2 章で決めた方式を、ステップを書く人のための決まりとして具体化したもの。方式を選んだ理由は設計書にある。
- 読み手: ステップ（`steps/`）と部品（`facets/`）を書く人と、つなぐコードを保守する人。
- 用語: 設計書の「用語」にある（ステップ、ファセット、つなぐコードなど）。Archon は、ワークフロー実行ツールである。

## 1. 目的と境界

AI のステップに渡す文を、ためておける部品（ファセット）から作る。やることは「選んだ部品を、決めた順に並べる」だけである。

- 並べる部品と順は、ステップの YAML の `with:` に書く。人は、ステップの YAML 1 枚を読めば、AI に何が渡るかが分かる。
- 部品をつなぐのは、つなぐコード（3 章）である。値の仕分け、確かめ、字数の上限は持たない。
- 値（ステップの入力）を運ぶのは Archon である。プロンプトに値を入れる所は、ステップの YAML の `$INPUTS.input` の 1 か所だけにする。
- 出力の形と、その書き方の文は、ステップの YAML の `output_format` の 1 か所に書く。出力の形を書く部品や、スキーマの別ファイルは持たない。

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

- 置き場所は `steps/<名前>.yaml`、`name:` は `step-<名前>` とする。展開すると `step-<名前>/step-<名前>.yaml` になる（[起動スクリプトの仕様](launch.md) の 3 章）。
- ノードは `assemble` と `run` の 2 つで、名前は固定する。
- `assemble` には、`runtime: bun` と、`system` と `prompt` の `output_format` を書く。`run` が `$assemble.output.system` を読むためである。
- 入力は `input` の 1 つにする。2 つ以上を渡すときは、つなぐ側（ワークフロー）が見出しを付けて 1 つにまとめる。
- `run` は、必ず `context: fresh` で、新しい会話で始める。取り込んだステップの `context: fresh` のノードが、呼び出し元の会話を引き継がないことは、実機で確かめた。
- `systemPrompt` は、Claude Code の既定のシステムプロンプトを丸ごと置き換える。`system` に並べた部品（役など）が、AI への指示のすべてになる（設計書の 2.2）。
- モデルは、別名（`@review` など）で書く。effort を直接書かない（設計書の 2.9）。
- 出力の形と、各フィールドの書き方の文（`description`）は、`run` の `output_format` に書く。
- ステップの答えの例（Archon の `workflow test` の fixtures）は、`tests/steps/<名前>/` に置く。

## 3. つなぐコード

- `engine/scripts/assemble.ts` の 1 本である。展開で `.shared/scripts/` に写り、ステップの `script: assemble` から呼ばれる。
- `with:` の `system` と `prompt` に書いた部品を、書いた順に後ろへ足し、`{ system, prompt }` の 2 本を JSON で返す。部品の間には改行を 1 つ挟む。部品の本文は変えない。
- 部品の名前は、`facets/` からの、拡張子を除いたパスで書く（例: `personas/reviewer`）。展開先の根（`PACK_DIR`）の `facets/<名前>.md` を読む。
- 無い部品を書くと、失敗して何も返さない。Archon は、そのステップを失敗にし、AI は呼ばれない。
- 行数に上限を置く。検査が正本である（`engine/lint/rules.ts` の `scripts-stay-thin`）。

## 4. ファセット

- 置き場所: `facets/<種類>/<名前>.md`。種類は 4 つ: `personas`（役）、`knowledge`（知識）、`policies`（方針）、`instructions`（手順）。
- 形式: UTF-8 の Markdown。
- 値を入れる記号は、働かない。本文中の `$INPUTS` や `{{` も、字のまま AI に届く。つなぐコードは本文を変えず（6 章のテスト）、Archon は置き換えた値を読み直さないためである（実機で確かめた）。値は、ステップの入力で渡す。
- モデルや実行ツールに合わせる文は、`facets/runtime-notes/` に分ける（開発ルール 4.5）。

## 5. ワークフローからの使い方

ワークフローは、ステップを `include:` で取り込み、`with:` でつなぐだけにする。繰り返し、分岐、並列は、ワークフローに Archon の書き方で書く。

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

- 置き場所は `workflows/<名前>.yaml` とする。AI を呼ばないスクリプト（例の `collect`）は、`engine/scripts/` に置く。
- ワークフローの答えの例は、`tests/workflows/<名前>/` に置く。取り込んだノードの答えは、`<ノードの id>__assemble`、`<ノードの id>__run` の名前で書く（例: `review__run`）。

## 6. テスト項目

つなぐコードは、Archon と同じ渡し方（`PACK_DIR` と `INPUTS_<名前>` の環境変数）で起動してテストする。

1. `with:` に書いた順に部品が並び、本文が変わらずに `system` と `prompt` の 2 本で返る。部品の中の `$INPUTS.input` などは、字のまま残る。
2. 空の並びは、空の文字列になる。
3. 無い部品を書くと、失敗して、何も返さない。

ステップとワークフローの配線は、答えの例を使った `workflow test` で確かめる（AI を呼ばない）。

## 7. この仕様で決めていない事項

- 1 本のステップに、2 つ以上の AI のノードを置くか。置きたい事例が出た時点で決める。
- `workflow test` の動かし方。展開先をそのまま渡すと答えの例が見つからないので、使い捨てのプロジェクトの `.archon/workflows/` に写して動かす（確かめで分かった）。1 本目のワークフローを作るとき（issue #6）に決める。
- ステップがこの型を守っているかの検査。ステップが 2 本になって、食い違いが出てから足す（issue #23）。
