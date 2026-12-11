# プロンプト組み立ての仕様

- ステータス: 実装済み（組み立てのコードは `engine/assemble/assemble.ts`）。ステップとワークフローの配線は、固定した版（`ARCHON_VERSION`）の Archon で、フィクスチャ（`bun run --cwd dev workflow-test`）が確かめる。
- 位置づけ: [方式設計書の 7 章](../design.md#7-プロンプトの構成と値の受け渡し)で決めた方式を、ステップを書く人のための決まりとして具体化したもの。方式を選んだ理由は方式設計書にある。
- 読み手: ワークフロー（`arsenal/weapons/`）、ステップ（`arsenal/components/`）、部品（`arsenal/materials/`）、スクリプト（`arsenal/scripts/`）、フィクスチャ（`arsenal/tests/`）を書く人と、組み立てのコードを保守する人。
- 用語: [用語集](../terms.md) にある（ステップ、部品、組み立てのコードなど）。Archon は、ワークフロー実行ツールである。

## 1. 目的と境界

AI のノードに渡す文を、ためておける部品から作る。やることは「選んだ部品を、決めた順に並べる」だけである。人は、ステップの YAML 1 枚と、そこに書いた部品を読めば、AI に何が渡るかが分かる。決めたことと理由は、[方式設計書の 7.2](../design.md#72-決めたこと) と [7.3](../design.md#73-この構成にした理由) にある。

## 2. ステップの型

ステップは、Archon の書式の YAML 1 枚で、ワークフローから取り込む（`include:`）。どのステップも、次の形だけにする。

```yaml
name: step-<名前>
description: <何をするステップか>
inputs:
  input: { description: このステップに渡す物 }
returns: run
nodes:
  - id: assemble
    script: assemble
    runtime: bun
    with:
      system: [personas/<役>]
      prompt: [policies/<方針>, instructions/<手順>]
    output_format:
      type: object
      properties: { system: { type: string }, prompt: { type: string } }
      required: [system, prompt]
  - id: run
    depends_on: [assemble]
    context: fresh
    model: "@<別名>"
    allowed_tools: [Read, Grep, Glob]
    systemPrompt: $assemble.output.system
    prompt: |
      $assemble.output.prompt

      # 入力
      $INPUTS.input
    output_format: { ... }
```

この形は、検査が正本である（`engine/lint/rules.ts` の `step-has-the-shape`）。外れると、`bun run --cwd dev check` が、違う場所と直し方を出す。人が書くのは、`name:` の `<名前>`（ファイル名と同じ `step-<名前>`）、`inputs.input.description` の文、`with:` に並べる部品、`run` の `model`、`allowed_tools`、`output_format`、それと `description` の文だけである。新しいステップは、`bun run --cwd dev new-step step-<名前>` で、この型のひな形から作る。人が書く所は、仮の値（`TODO`、`@TODO`、空の並び、項目の無い `output_format`）で埋まっていて、ファイルの 1 行目に場所が並ぶ。作った直後のファイルは、検査をそのまま通る（`engine/scaffold/new-step.test.ts` が確かめる）。任意の欄として、出力の札（`output_type`。札の形は`arsenal/output-types.yaml` で、同じかは検査 `output-matches-its-type` が見る）、スキルの名指し（`skills`）、プラグインの名指し（`plugins`）を書ける。札は、同じ形を返すステップと、出力を札で集めて読まれるステップだけが書き（[方式設計書の「置き場と依存の向き」](../design.md#5-置き場と依存の向き)の出力の形の決定）、スキルとプラグインは、ほかの人の道具に乗るステップだけが書く。ひな形には置かない（例は `arsenal/components/` の目のステップ）。型に無いキー（`denied_tools`、`sandbox` など。[方式設計書の 8.1](../design.md#81-実行時の設定) の表と、その下の箇条書き）が要るステップを作るときは、検査の型（`engine/lint/rules.ts` の `stepForm`。人が書く所には、ひな形に置く仮の値も書く）と、この例を一緒に広げる。流れの図も、AI のノードに描き方を決めていないキーがあると作る所で止まるので（黙って落とすと、渡した物が図から読めない）、図にするか、図にしないと決めて、`engine/figure/figure.ts` の `KNOWN_AI` に足す。

`output_format` の項目は、短い値（数、真偽、ID、1 行の文字列）なら、型を付けてそのまま返させる。1 行に縛る `pattern` は、この短い値にだけ付ける。複数行の文章は、`output_format` の文字列で返させ（`pattern` を付けない）、すぐ後のスクリプトのノードがファイルに書く（[開発ルール 2.2](../rules.md#22-小さな値は型を付けた-json-で長い文章はファイルで渡す)）。AI にファイルを書かせるために、`allowed_tools` に書くツールを足さない。

型にした理由と、検査の外の決まり:

- `name:` は、ファイル名と同じ `step-<名前>` にする。ワークフローは、この名前で取り込み（`include:`）、展開先のフォルダも同じ名前になる（[起動スクリプトの仕様の 3 章](launch.md#3-環境変数向け直す場所展開)）。`step-` で始める訳は、[方式設計書の「置き場と依存の向き」](../design.md#5-置き場と依存の向き)にある。
- `assemble` に `system` と `prompt` の `output_format` を書くのは、`run` が `$assemble.output.system` を読むためである。
- 入力は `input` の 1 つである。2 つ以上を渡すときは、ワークフローの `with:` の `input` に、見出しを付けて 1 つの文にまとめる。書くのは見出しと値だけで、AI にさせる事は書かない（させる事は部品が持つ）。決めたことは、[方式設計書の 7.2](../design.md#72-決めたこと) の 2 にある。
- `run` を `context: fresh` にするのは、新しい会話で始めるためである。取り込んだステップの `context: fresh` のノードが、取り込んだ側のワークフローの前のノードの会話を引き継がないことは、実機で確かめた（検証 13）。
- 続きの問い（[開発ルール 3.6](../rules.md#36-同じ-ai-への続きの問いはステップの中で同じ会話に出す)）を出すステップは、3 つ目のノード `followup` を置く。`depends_on: [run]`、`context: { resume: run }` で `run` の会話を分岐して続け、`prompt` は `$assemble.output.followup` だけにする。ほかの値（`model`、`allowed_tools`、`systemPrompt`、`output_format` など）は、`run` と同じにする。違うと、要求の頭（道具の定義とシステムプロンプト）が変わり、`run` の会話をプロンプトのキャッシュから読めない（検証 29）。`output_format` は、YAML の参照（`&` と `*`）で 1 つを 2 か所から引く。`assemble` の `with:` と `output_format` に `followup` の欄を足し、`returns:` を `followup` にする。どれも検査が見る。新しいステップなら、`bun run --cwd dev new-step step-<名前> --followup` で、この形のひな形から作れる（`output_format` は参照で置かれ、`run` の 1 か所を埋めれば済む）。
- `systemPrompt` に入る物、モデルを別名で書いて effort を書かない訳、出力の書き方の文の置き場は、[方式設計書の 7.2](../design.md#72-決めたこと) の 4 と 7、[8.3](../design.md#83-モデルと-effort) にある。
- ステップのフィクスチャ（Archon の `workflow test` の fixtures）の置き先は、[起動スクリプトの仕様の 3 章](launch.md#3-環境変数向け直す場所展開)にある。

## 3. 組み立てのコード

- `engine/assemble/assemble.ts` の 1 本である。ステップの `script: assemble` から呼ばれる。
- `with:` の `system` と `prompt` に書いた部品を、書いた順に後ろへ足し、`{ system, prompt }` の 2 本を JSON で返す。`with:` に `followup`（続きの問い。[2 章](#2-ステップの型)）があれば、その 1 本も足して返す。部品の間には改行を 1 つ挟む。部品の本文は、Markdown のコメント（`<!-- … -->`。前の空行ごと）を取り除くほかは変えない（コメントの決まりは [4 章](#4-部品)）。
- つなぎ方は、関数 `parts`（部品ごとの範囲の並びを返す。範囲は、返す文のうち、その部品が占める字の区間で、並びの順につなぐと、返す文になる）の 1 か所が持つ。返す 2 本も、流れの図（`engine/figure/`）が見せる部品ごとの範囲も、この関数から作る。範囲は Archon には返さない（要るのは図だけで、返すと全部のステップの `output_format` が変わる）。
- 部品の名前は、`arsenal/materials/` からの、拡張子を除いたパスで書く（例: `personas/reviewer`）。展開先を Archon が写したコピーの根（`PACK_DIR`）の `materials/<名前>.md` を読む。
- 無い部品を書くと、失敗して何も返さない。Archon は、そのステップを失敗にし、AI は呼ばれない。
- 行数に上限を置く。検査が正本である（`engine/lint/rules.ts` の `script-node-stays-thin`）。

## 4. 部品

- 置き場所: `arsenal/materials/<種類>/<名前>.md`。種類のフォルダの名前は、`engine/expand/expand.ts` の `KINDS` が正本である（そこに無い種類の部品を並べたステップは、流れの図が作れずに `check` が止まる）。見分け方は用語集の部品にある。形式は UTF-8 の Markdown。
- 部品が知ってよい事と、外へ出す物は、[方式設計書の「設計の考え方」](../design.md#3-設計の考え方)の 1 にある。強調の語と確かめられない語（必ず、厳密に）は書かず、判断の理由を 1 文添える。
- 部品の中の Markdown のコメント（`<!-- … -->`）は、人のための書き添えで、AI には渡らない（組み立てのコードが取り除く。[3 章](#3-組み立てのコード)）。出所、足した訳、合わせたモデルや道具、確かめていない事など、部品について人に書き添える事は、部品の末尾のコメントに書く。部品を並べるステップの YAML のコメントに書かないのは、並べるステップがまだ無い部品と、2 つ以上のステップに並ぶ部品があるためである（同じ事を何か所にも写さない。[設計の考え方](../design.md#3-設計の考え方)の 2）。AI に渡さないのは、AI のステップは原典を開く道具を持たず、受け取っても判断の助けにならず、文が長くなるだけのためである。確かめた日は書かない（いつ直したかは git の履歴で分かる）。
- 値を入れる記号は書かない。書いても働かず、`$INPUTS` や `{{` も字のまま AI に届く（[方式設計書の 7.2](../design.md#72-決めたこと) と [7.3](../design.md#73-この構成にした理由)、Archon の文書 `reference/workflow-language.md`、確かめは [6 章](#6-テスト項目)のテスト）。値は、ステップの入力で渡す。
- ステップの `with:` に並べる部品には、モデルが元から知っていそうな一般の知識（名の知れた原則や体系の言い直し）を入れない。並べると毎回 AI に渡り、答えは変わらずに文だけが長くなるためである（オーナーの考え。PR #68）。並べてよいのは、原典どうしが割れていて選びが要る物、測る数、モデルが学んだ時期より新しい測定である。言い直しに見える部品を並べるときは、前後比べで答えが変わることを示す。
- 使うステップの無い知識の部品（[方式設計書の 12.1](../design.md#121-種類と保存先)）には、教科書にある一般の知識も置いてよい。並べるまで AI に渡らないためで、並べるときに上の線で見る（オーナーの言葉「アーキテクチャとか、デザインパターンとか、GoogleSREに書いてあることとか」）。
- 知識（knowledge）の部品は、1 つに 1 つの主題を置き、1 行目の見出しで何の判断かが分かるようにする。使うステップが無くても置いてよい（[方式設計書の 12.1](../design.md#121-種類と保存先)）。一覧のファイルは作らず、フォルダの中身と見出しで探す（一覧は写しになる。[設計の考え方](../design.md#3-設計の考え方)の 2）。外の原典に拠る部品は、末尾に `<!-- 出所: <題名>（<URL>） -->` を置く。

## 5. ワークフローからの使い方

ワークフローに書ける物は、[開発ルール 4.2](../rules.md#42-ワークフローと仕組みのコードにはつなぐ処理だけを置く) にある。繰り返し、分岐、並列は、ワークフローに Archon の書き方で書く。例は `arsenal/weapons/` の実物で、ノードのつながりは、その流れの図（`docs/flows/<名前>.svg`。`bun run --cwd dev fix` で作る）で見る。

- 置き場所は `arsenal/weapons/<名前>.yaml` とする。AI を呼ばないスクリプト（`script:` で呼ぶ物）は、`arsenal/scripts/` に置く（`<名前>.ts`。展開で、組み立てのコードと同じ所に写るので、`assemble` という名前は使えない）。スクリプトは、ノードの `with:` の値を、環境変数 `INPUTS_<名前>` で受け取る（Archon の文書の `guides/script-nodes.md`）。取り込むステップとスクリプトが無いと、Archon が読み込みで止める（`bun run --cwd dev workflow-test` が失敗する）。
- `returns:` には、ワークフローの結果として返すノードの id を書く（流れの図では、`returns:` の札へ線が出る段）。無い id を書くと、Archon が読み込みで止める（`bun run --cwd dev workflow-test` が失敗する）。
- ワークフローのフィクスチャの置き先は、[起動スクリプトの仕様の 3 章](launch.md#3-環境変数向け直す場所展開)にある。書き方は [6 章](#6-テスト項目)にある。

## 6. テスト項目

組み立てのコードの自動のテストは、`engine/assemble/assemble.test.ts` が正本である。

ステップとワークフローの配線は、フィクスチャ（`arsenal/tests/`）を使い、`bun run --cwd dev workflow-test` で確かめる（AI を呼ばない。動かし方は `engine/launch/workflow-test.ts` の頭のコメント）。

フィクスチャは、Archon の `workflow test` の fixtures の形で書く（Archon の文書の `reference/cli.md` の「`workflow test`」）。1 つの例が、1 つの `<名前>.stubs.yaml` である。決まったキーの外は、ノードの id ごとの答えの代わりの値になる。

- `<ノードの id>: <値>`: そのノードの出力の代わり。AI のノードには、`output_format` の形の値を書く。取り込んだステップのノードは、`<取り込むノードの id>__assemble`、`<取り込むノードの id>__run` の id で書く（例: `review__run`）。
- `fixture.expect`: 終わり方。`completed`（既定）、`failed` など。
- `fixture.reached`: 完了するか、値を差し替えられるはずのノードの id の並び。
- `fixture.inputs`: ワークフローかステップの `inputs:` に渡す値。ステップの例では `input`。
- `fixture.resolved-text-contains`: ノードの id ごとに、そのノードに渡る文に入るはずの字。部品の見出しを書くと、部品が AI のノードに届いたかを確かめられる。
- `exec-code: true`: `script:` のノードを、差し替えずに実際に動かす。ステップの例に書くと、組み立てのコードが動き、部品の文が AI のノードの文に入るかまで確かめられる。

## 7. 決めていない事項

- 日本語の長いプロンプトが、切り詰められずに全文渡るか（英数字の約 20 万文字は渡った。検証 10）。組み立てた文が数万字を超えるステップを作るときに確かめる。
