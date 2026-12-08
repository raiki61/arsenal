---

name: run-workflow
description: arsenal のワークフローで済む作業（例: 「この変更をレビューして」）を頼まれたときに使う。ワークフローを動かし、結果を会話に返す。
---

# arsenal のワークフローを動かす

arsenal のワークフローは、起動スクリプトを通してだけ動かす。`archon` を直接は打たない。

以下のコマンドは、作業の対象のリポジトリの中で打つ。`<起動>` は、次の 1 行の略である。

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts"
```

## 1. ワークフローを選ぶ

ワークフローの一覧は、`${CLAUDE_PLUGIN_ROOT}/workflows/` にある（1 本が 1 つの `<名前>.yaml`）。頼まれた作業に合う物を、各ファイルの `name` と `description` で選ぶ。`description` に、起動のときに付けるオプションが書いてあれば、それに従う。

動かす場所は、`description` が選択肢を示していても、いつも `--no-worktree`（いまの作業ツリー）にする。横の作業ツリーを作ると、対象のリポジトリにブランチができる。

合う物が無ければ、起動せず、無いと答える。

## 2. 起動する

```sh
<起動> workflow run <名前> --no-worktree <description に書いてある、ほかのオプション> --detach --json
```

出力の JSON から、実行 ID を取る。

起動が失敗したときは、出力の文が示す直し方に従う。

- 出力が `archon ...` を打てと言うとき（例: `archon provider add claude`）は、`archon` を `<起動>` に置き換えて打ち、起動し直す。
- 道具を入れる、ログインする、など利用者の環境を変える直しは、利用者に頼む。代わりにしない。`launch: version-mismatch` は、Archon が無いか版が違うという意味で、入れ方は `${CLAUDE_PLUGIN_ROOT}/docs/design.md` の 1.2 にある。
- 直し方が分からないときと、直しても同じ失敗になるときは、出力をそのまま利用者に見せて止まる。

## 3. 待つ

```sh
<起動> workflow wait <実行 ID> --json --timeout 540
```

Bash のツールの時間の上限を 10 分（600000 ミリ秒）にして打つ。

戻ったら、出力の JSON で見分ける。

- 実行が終わった: 4 に進む。
- 人の答えを待っている（質問）: `<起動> workflow attention --json` で質問を取り、利用者に見せて答えを聞く。答えを自分で選ばない。答えを `<起動> workflow respond <実行 ID> <選択肢の ID> "<コメント>" --detach --json` で返し、3 に戻る。`--detach` を付けないと、続きの処理が終わるまで戻らない。
- `--timeout` の時間が過ぎた: 同じコマンドをもう一度打つ。
- それ以外（実行が止まった、見つからない、など）: 出力をそのまま利用者に見せて止まる。

## 4. 結果を取る

```sh
<起動> workflow result <実行 ID> --project-of <実行 ID> --json
```

- 成否は、JSON の `status` と `outcome` で判定する。終了コードでは判定しない（ワークフローが失敗しても 0 になる）。
- 結果の JSON の中身を、利用者に分かる形にまとめて返す。
- 結果を外へ出す操作（push、PR の作成、コメントの投稿）は、頼まれない限りしない。
