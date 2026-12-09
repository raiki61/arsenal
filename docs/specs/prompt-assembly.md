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
- 入力は `input` の 1 つである。2 つ以上を渡すときは、ワークフローの `with:` の `input` に、見出しを付けて 1 つの文にまとめ、見出しの直下に、中身が何で、どの形か（例: 変更の目的を書いた文書のパス。無ければ空）を 1 行書く。AI に届くのは `# 入力` の下の文だけで、`inputs.input.description` は届かないため、入力の説明はここに置く。入力が 1 つで、キーの名前や中身の頭で形が分かるときは、書かない。決めたことは、方式設計書の 2.2 の 2 にある。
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

- 置き場所: `materials/<種類>/<名前>.md`。形式は UTF-8 の Markdown（拡張子は、`engine/lint/rules.ts` の `content-is-not-code` が見る。文字コードは見ない）。

部品を書くときの芯は、この節に 1 か所で書く。かっこの中は、出た元の決定と、見張る検査である。

**芯**: 部品は、自分の外を知らない（方式設計書の「設計の考え方」の 1 を、部品に当てはめた物）。部品が知ってよいのは、何を見て、どう判断し、どう振る舞うかだけである。そうすれば、1 つだけ取り出して読んでも通じ、別のステップに並べても使える。部品は書いたとおりに AI に届くので、単独で読んだ中身と、AI が読む中身は、ほぼ同じになる（違うのは、ほかの部品とつながる所と、後ろに入力が付く所だけ）。

**種類**（フォルダの名前）。迷ったら、部品に書こうとしている文が答える問いで分ける。1 つの文が 2 つの問いに答えるなら、文を 2 つに分ける。

- 役（`personas`）: 誰として、何をし、何をしないか。しない事は、ほかの工程の名前を出さずに書く（「指摘を束ねず、全部を返す」）。ステップの `with:` の `system` には、役の部品だけを並べる（型は数を縛らないので、PR のレビューで見る）。`system` は `systemPrompt` に入り、Claude Code の既定の指示を置き換える（方式設計書の 2.2 の 7）。数文にする。
- 知識（`knowledge`）: 判断に使う定義と基準。「何を何と呼ぶか」「何をもって当てはまるとするか」。レビュー観点（何を探し、何をもって当てはまるとするか）も知識で、それを当てる順は手順に書く。
- 方針（`policies`）: 守る事と、ぶつかったときの優先の順。「何を採り、何を採らないか」。
- 手順（`instructions`）: する事の順。「何から、どの順にするか」。
- 実行環境の注意（`runtime-notes`）: 特定のモデル、実行ツール、道具に合わせる文だけ。見分け方は、それを替えたら要らなくなるか。道具に合わせる文（どう呼び、呼べなかったときにどうするか）は、道具を渡すステップを作るときに書く。モデルの癖を直す文は、空に近く始め、困った事実が出たときだけ足す（方式設計書の 2.6、開発ルール 1.3 と 4.5）。

**外の面と、その行き先**。下の並びは例で、全部ではない。並びに無い面に出会ったら、柱 1 の問い（別のステップに並べても通じるか。通じないなら、その知識の正本はどこか）で決める。

1. 入力の並び（値と、値を入れる記号、見出しの名前、パスか中身か、形式、無いときの印、並び順）→ 入力を組むワークフローの `with:` の文（2 章）。部品は、要る物を物の名前で書く（「変更」「変更の目的」）。記号は書いても働かず、字のまま届く（方式設計書の 2.2 の 1。検証 13）。
2. 出力の形（欄の名前、値の字、書き方、件数の上限）→ ステップの `output_format`（方式設計書の 2.2 の 4。`material-has-no-output-names`）。
3. 流れ（前後の工程、回数、後で誰が何をするか、人が答えられる実行か。「次の回」「判定の段」「夜の無人の実行」など）→ ワークフロー（ステップとワークフローの名前は `naming-follows-direction`）。
4. ほかの部品（名前と、並べた順。「前に渡されている方針」など）→ ステップの `with:`。
5. 道具（スキル、プラグインの名前と呼び方）→ 呼び方は実行環境の注意、どれを渡すかはステップの欄（`skills:` など。開発ルール 4.5）。
6. 実行の環境（モデルや実行ツールの癖。どう起動されたかは 3）→ 実行環境の注意（方式設計書の 2.6）。
7. 人に向けた訳と経過（なぜこの文を足したか、日付、対象のモデルの版）→ その部品だけの訳は、部品を並べたステップのコメント。複数にまたがる設計の訳は、文書（開発ルール 1.2 と 1.3）。
8. 特定の使い手にしか通じない前提（特定の人や組織の呼び名、特定のリポジトリの事情）→ 入力で渡すか、書かない。

機械で見ているのは、2 と 3 の名前だけである。ほかの面は、PR のレビューで見る。

**境目**: 判断に要る定義（何を誤りと呼ぶか、何をもって当てはまらないとするか）は部品に書く。その結果を、どの欄に、どの字で書くかは `output_format` に書く。物が無いときや読めないときにどうするかも判断なので部品に書き、入れ方の言葉（「空なら」）ではなく、物の言葉（「目的が無いときは」）で書く。同じ説明を両方に書かない（開発ルール 1.5）。部品は、判断の結果に日本語の名前（「必須」「当てはまらない」など）を付けて定義し、`output_format` の `description` が、その名前と `enum` の字を結ぶ。例: 部品は「観点が変更に当てはまらないときは、当てはまらないとする」と書き、`not-applicable` の字と、どの欄に入れるかは `output_format` の `enum` と `description` が持つ。

**書き方**:

- 優先の順と目標を、文で言う。例だけに任せない。
- 禁止の文には、代わりにする事を対にして書く。
- AI に向けた理由（なぜそう判断するか）は、1 文で添える。書いていない場面でも、AI が同じ向きに判断できるようにするためである。人に向けた訳は、部品に書かない（外の面の 7）。例: 「差分の外も、判断に要るだけ読む。差分だけでは、変更した物を使う所の食い違いが見えないため」は部品に書く。「この行は、使う所の見落としが 3 回続いたので足した」は、ステップのコメントに書く。
- 抽象の種類ではなく、AI が実際に出会う名前で書く（「決まりの文書」ではなく「`AGENTS.md`、`CLAUDE.md`」）。
- 例は、規則の後に 1 組（前と後）だけ置く。出力の形は `output_format` が縛るので、形を寄せるための例は置かない。
- 強調の語（必ず、絶対に）と、確かめられない語（厳密に、適切に、きれいに）を書かない。入れ子は 2 段までにする。

根拠（公開の原典）: 理由と文脈を添えること、禁止より代わりの形を言うこと、強い強調の語を和らげることは、Anthropic の Claude の指示文の書き方の文書（<https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices>）。書かれた優先の規則が、例だけより選択を動かした測定は、arXiv:2610.38244（Precedent or Intent? What Coding Agents Follow When Evolving Existing Code）と arXiv:2610.30571（Stale Instruction Files Override the Code in Coding Agents）。例に引っ張られることは、Google の Gemini の文書（<https://ai.google.dev/gemini-api/docs/prompting-strategies>）。実際の名前を挙げた指示のほうが従われやすいことは、実務者の実験だけで、確かさは弱い。食い違う所: Anthropic の文書は、例を 3〜5 個、多様に置くことと、XML のタグで区切ることを勧める。前者は出力の形を寄せるための例で、arsenal は形をスキーマで縛るので採らない。後者は、部品を Markdown の見出しで区切る今の形で困った事実が無いので、変えない。

**確かめ方**（PR のレビューで見る）: 部品を足す・直す PR は、部品の文ごとに、外の何かを知っているかを見て、知っていた文の数を面ごとに説明に書く。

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
