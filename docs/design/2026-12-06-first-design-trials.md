# arsenal の最初の設計: 確かめの記録

[最初の設計](2026-12-06-first-design.md) の裏付けに、2026-12-06 に手元で確かめたことの記録。設計を読むだけなら、この文書は読まなくてよい。設計の本文から「確かめ 1」のように番号で引く。

確かめに使ったのは、Archon v0.18.0（linux-arm64 のリリースのバイナリ。SHA-256 を照合した）と、捨ててよい手元のリポジトリ。

## 確かめ 1: 値をファイルで渡し、AI に読ませる

目的: 指示文に値を差し込まずに、前の工程の値を AI に渡せるかを見る。使った workflow は `try-json-handoff/` に置いた。

3 つのノードをつないだ。

1. `produce`（script）: 差分と前回の指摘を JSON で出す。`output_format` で形を宣言する。
2. `prepare-review`（script）: `with: { payload: $produce.output }` で値を受け、`$ARTIFACTS_DIR/review/input.json` に書く。
   - `$produce.output` はフィールドを付けない形なので、`produce` の出力の全体を指す。
   - Archon はそれを JSON の文字列にして、環境変数 `INPUTS_PAYLOAD` に入れる。script はそれを読んで、そのままファイルに書く。
3. `review`（AI。`command: review`）: 指示文は固定の md で、「`$ARTIFACTS_DIR/review/input.json` を読め」と書くだけ。値は差し込まない。`output_format` で答えの形を決める。

結果:

- `archon validate workflows` と、通しの実行が通った。AI のノードは 4.7 秒、費用は約 0.18 ドル（入力 4.3 万トークンの大半は Claude Code の既定の文脈）。
- 実行の記録に、AI が `input.json` を Read で読んだ呼び出しが残った。答えの `first_key` はファイルにしか無い値（`calc.py:add:符号`）なので、AI がファイルから読んだと分かる。
- `produce` の出力の形を壊すと（配列の所に文字列）、`produce` が `output_contract` という種類の失敗で落ち、後ろの 2 つのノードは飛ばされた。`output_contract` は、出力が `output_format` で宣言した形に合わないときに Archon が付ける失敗の種類。形の崩れた値は、AI に渡る前に止まる。
- 指示文に残る置き換えは `$ARTIFACTS_DIR`（実行ごとの置き場のパス）だけだった。これは、どの workflow のどの実行にも Archon が用意する置き場の名前で、特定のノードの名前も値も含まない。だから指示文は、どの流れからでも同じ文のまま使える。
- 初見の読み手の検査で、指示文の書き足りない所（入力のフィールドの意味・答えの返し方）を直した。直した文でもう一度回して、同じ答えを得た（AI のノードは 4.6 秒、費用は約 0.05 ドル。2 回目はキャッシュが効いた）。`try-json-handoff/` に置いたのは、この 2 回目の文。

分かった制約: AI のノードの `command:` は、md のファイル 1 本しか引けない。部品を 5 種のファイルに分けたとき、1 つのノードで複数の部品をどう合わせて渡すかが残った。確かめ 2 で解いた。

## 確かめ 2: 部品を組み立てて、全文を 1 回で渡す

目的: 5 種の部品を 1 つの AI のノードに合わせて渡せるかを見る。使った workflow と部品は `try-assembled/` に置いた。

1. `produce`（script）: 確かめ 1 と同じ値を出す。
2. `assemble`（script。`with: { step: review, payload: $produce.output }`）:
   - `steps/review.json`（その工程がどの部品を使うかを書いたデータ）を読む。
   - `facets/` の 5 種の部品を、役・知識・方針・手順・出力の形の順につなぐ。
   - 最後に「入力」の節として、値の JSON を置く。
   - `{ prompt }` を出す。
3. `review`（AI）: `prompt: $assemble.output.prompt`。`output_format` で指摘の配列の形を決める。

結果:

- 検査と 1 回の実行が通った。AI のノードは 4.4 秒、費用は約 0.17 ドル。
- 答えは 2 件だった。前回の指摘（入力の節の値から）と、「試験が無い」という指摘（知識の部品「試験が壊れた実装で赤になるか」から）。部品と値の両方が AI に届いた。
- AI はファイルを読む呼び出しをしなかった（値は全文の中に在る）。
- 部品のファイル 5 本には、値もノードの名前も無い。

残る心配: Archon は、32,768 文字を超えるノードの出力をファイルに逃がし、`$(cat '<パス>')` の形に置き換える。組み立てた全文がこれを超えたとき、AI のノードに全文が渡るかは確かめていない（設計の「要確認」に載せた）。

## 確かめ 3: Archon の機能の洗い出し

Archon v0.18.0 の文書（リポジトリの `packages/docs-web/src/content/docs/`）を、workflow を書く側と動かす側に分けて全部読んだ。設計に効いた所だけを書く。

指示文の組み立てについて:

- 指示文の md（`command:`）には、別のファイルを取り込む仕組みも、ほかの md を引き継ぐ仕組みも無い（`guides/authoring-commands.md`）。
- Archon の置き換えは、`$` の参照を 1 回だけ値にすること。差し込んだ値の中身は、もう一度は読まれない（`reference/variables.md`）。
- 指示文の md の本文の `$` は、コードの囲みの中でも参照として扱われる。`$x.output` の形で指す先が無ければ読み込みで落ち、`$ARGUMENTS` などは黙って置き換わる。
- AI のノードごとに system の指示を渡す `systemPrompt:` が在る。

動かす側について（引数は手元のバイナリの `--help` でも見た）:

- `workflow run --item <鍵> --detach --json`: アイテムの鍵を付けて起こし、実行の id を返す。`--detach` を付けないと人向けの文字が混ざる。
- `workflow attention --watch --protocol --json`: 人を待っている物を流し続ける。cursor から読み直せる。
- `workflow answer <実行の id> --occurrence <id> --as <名乗り>`: 1 回の停止を指して答える。同じ停止に 2 度答えると、後のほうは断られる。
- `workflow result <実行の id> --json`、`workflow wake --watch`、`workflow notice`、`archon metrics`、`forge pr.merge`（承認した head の commit に固定してマージする）、`plugin add <owner/repo>@<tag>`。

確かめていない所: 実際に問いを出して、`--protocol` の出力を読むこと。つなぎを作るタスクで確かめる。

## 確かめ 4: takt の組み立ての部分の大きさ

takt 0.79.0 のソースを、コメントと空行を除いて数えた。

- takt が指示文を作る部分（`src/core/workflow/instruction/`）は約 2,500 行。大半は、git の決まり・レポートの指示・状態の判定・再試行の注意など、takt 自身の工程のための処理だった。
- 部品を並べる芯は、takt 本体ではなく、faceted-prompting という独立したライブラリに在る。takt と同じ作者が保守し、MIT ライセンスで、Node の標準の機能だけを使う。takt は 0.6.1 を自分のリポジトリに写して使っている（npm の最新は 0.8.0）。
  - 並べる処理: 35 行。役は system の指示に、知識・手順・出力の形・方針はこの順で本文に置き、同じ種類の部品は `---` でつなぐ。
  - 長い部品を切って、元のファイルの場所を添える処理: 36 行。
  - 雛形の空欄を埋める処理: 25 行。
  - 部品のファイルを探して読む処理ほか: 約 200 行。
