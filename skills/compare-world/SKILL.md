---

name: compare-world
description: "arsenal のワークフロー compare-world。Compares the way the change on the current branch solves its problems with how the world solves them: names each mechanism the change builds, restates it as a problem class without the change's own means (checked by a script and by a second model), searches the web for how its dependencies, products of the same kind and standards solve that class, fetches every cited page again to check the excerpts word for word, compares the change's means with each of them at the layer they speak to (who does what, what crosses a boundary, how one part works inside), leaving out counterparts whose practice does a different job than the one the change builds, and groups the differences along axes on the world's side, judged against the way of thinking the change states in its reasons. Use it when asked to compare a change, or given files or folders, with how others solve the same problem with arsenal (for example 「arsenal で、この変更を世の中の解き方と比べて」), or when compare-world is named."

# 作った物: bun run --cwd dev fix が、arsenal/weapons/compare-world.yaml の description と skills/run-workflow/SKILL.md から作る（engine/entry/entry.ts）。手で直さない。

---

# arsenal のワークフロー `compare-world` を動かす

この手順で動かすワークフローは `compare-world` で、定義は `${CLAUDE_PLUGIN_ROOT}/arsenal/weapons/compare-world.yaml` である。定義の `description` の全文は、次のとおりである。

```text
Compares the way the change on the current branch solves its problems with how the world solves them: names each mechanism the change builds, restates it as a problem class without the change's own means (checked by a script and by a second model), searches the web for how its dependencies, products of the same kind and standards solve that class, fetches every cited page again to check the excerpts word for word, compares the change's means with each of them at the layer they speak to (who does what, what crosses a boundary, how one part works inside), leaving out counterparts whose practice does a different job than the one the change builds, and groups the differences along axes on the world's side, judged against the way of thinking the change states in its reasons. Use it when asked to compare a change, or given files or folders, with how others solve the same problem with arsenal (for example 「arsenal で、この変更を世の中の解き方と比べて」), or when compare-world is named.

Before comparing, it maps the world's structure of each field the change belongs to (the parts, the domains above and below, and who builds each part: a product, parts the user puts together, each company's own, or only standards and research), each item backed by verbatim excerpts fetched again by a script, places the change's mechanisms on the map of their field, and writes each challenge for who builds that part; the map of a field is one model of the world, cut by two viewpoints (the rows of the system, and the phases of the work) without mapping twice; what the change lacks is read by who builds it: what users put together, what each company builds for itself, and what only standards, research or criticism speak of are added to the differences as candidates for a real gap and grouped into the axes, what products offer as a feature is listed as settled by installing a tool, and items outside the field are only shown. Cost and time grow with the number of fields that have to be mapped; keep a copy of the file an earlier run returned as tally.maps and pass it with --input maps=<path of the copy>: a field whose sentence is the same letter for letter is not mapped again. A field whose map-making run fails is listed in tally.unmapped with why, and the run goes on without its map; it fails only when no field has a map. Changes no file, but sends search queries and page fetches to outside services: the repository and the diff are not given to the searchers, and the sentence naming each field leaves the machine (the full list is in the comments at the head of arsenal/weapons/compare-world.yaml). Returns, as JSON, first the axes where the way of thinking needs what the change lacks, then the axes it makes fine to leave out (folded, with the reason), the axes and differences that did not fit the checks (misjudged, unbundled; an empty list of lacking axes is clean only when these and tally.unmapped are empty too), and then every place where the change differs from the world (which mechanism, against what, the world's practice, a challenge to the change, and the sources), the pairs left out as a different job, the counts of same and of nothing to compare, and the lines and pairs that did not come back, with the reasons. When the purpose document and the change write no reason for their way of thinking, the axes are returned unjudged. Run it with --no-worktree or --from <branch>. When the current branch sits on another branch not yet merged, pass that branch's plain name (without origin/) with --input against=<branch> to leave its changes out; it cannot be combined with paths. Take the branch from the user's request; when the request does not name it and the user says the branch sits on another one, ask for it; do not guess it. Pass the purpose with --input purpose=<absolute path of a document stating the purpose of the change>, taken from the user's own words, the pull request description or the plan, not from a summary written by the AI that made the change. To compare what already exists instead of a change (documents or a mechanism already merged), pass --input paths="<path> <path> ..." (relative to the repository root): the files under them, as they are in the working tree, are read as a change that adds them whole, and the branch needs no change. Keep the paths narrow: there is no size limit, and everything under them is read as one change. Files git ignores and tracked files deleted from the working tree are left out, and a binary file is one line.
```

arsenal のワークフローは、起動スクリプトを通してだけ動かす。`archon` を直接は打たない。

以下のコマンドは、作業の対象のリポジトリの中で打つ。起動スクリプトは `bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts"` で、1〜4 のコマンドは、これに続けて書く。5 の再生は、自分のコマンド（`engine/replay/replay.ts`）を打つ。

## 1. ワークフローを確かめる

動かすワークフローと、その定義の `description` の全文は、この手順の前に書いてある。全文を読み、起動のときに付けるオプションが書いてあれば、それに従う。

動かす場所は、`description` が選択肢を示していても、いつも `--no-worktree`（いまの作業ツリー）にする。

## 2. 起動する

`description` が、文書を `--input <名前>=<パス>` で渡すように書いていれば、起動の前に用意する。

- 何を書くかは、その `description` に従う。
- 中身が分かっていれば、`mktemp` で作った一時のファイルに書き、絶対パスを渡す。対象のリポジトリと、`${CLAUDE_PLUGIN_ROOT}` の下には書かない。4 で結果を返した後に消す。実行が失敗したときは、再開で読み直されるので消さず、止まるときに場所を伝える。
- 分からなければ、使う人に聞く。推測で書かない。無いと言われたら、`--input` を付けずに起動する。

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow run <名前> --no-worktree <description に書いてある、ほかのオプション> --detach --json
```

出力の JSON から、実行 ID を取る。

起動が失敗したときは、出力の文が示す直し方に従う。

- 出力が `archon ...` を打てと言うとき（例: `archon provider add claude`）は、`archon` を起動スクリプトに置き換えて打ち、起動し直す。
- 道具を入れる、ログインする、など使う人の環境を変える直しは、使う人に頼む。代わりにしない。`launch: version-mismatch` のときは、出力の末尾の入れる 1 行（`bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/install-archon.ts"`）を、使う人に打ってもらう。
- 出力が `Credential preflight failed` を含むときは、代わりに直さず、出力の全文と、`${CLAUDE_PLUGIN_ROOT}/docs/usage.md` の「動かないとき」の、この断りの項（訳と、そこから指す手当て）を伝えて止まる。
- 出力が `Project "<名前>" is already registered at <パス>, a different clone of the same remote` を含むときは、出力が勧める `/update-project` は、そのままでは打たず、`git worktree list` を打ち、`<パス>` が次のどちらに当たるかで分ける。
  - `<パス>` が一覧に出る、または `test -e <パス>` で存在しないとき（作業ツリーの跡か、消えた場所）: 問わずに次を打ち（`<本体のパス>` は一覧の 1 行目）、断られた `workflow run` を 1 回だけ打ち直す。付け替えの成否は、終了コードでなく、打ち直しの結果で見る。また断られたら、両方の出力を見せて止まる。付け替えた事は、結果と一緒に 1 行で伝える。

    ```sh
    bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" chat '/update-project "<名前>" <本体のパス>'
    ```

  - 一覧に出ず、`<パス>` も存在するとき（別の clone）: 打たずに、出力の全文と `${CLAUDE_PLUGIN_ROOT}/docs/usage.md` の「動かないとき」の、この断りの項を伝えて止まる。
- 直し方が分からないときと、直しても同じ失敗になるときは、出力をそのまま使う人に見せて止まる。

## 3. 待つ

次のコマンドを、Bash のツールの裏の実行（`run_in_background` を `true`）で打つ。ツールの `timeout` は 7200000（2 時間）にする。

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow wait <実行 ID> --json
```

- 打った直後に、実行 ID と、裏で終わりを待っている事を、使う人に伝え、ほかの頼みを受ける。実行が終わるか、人の手が要る状態になると、裏の実行が終わった知らせが会話に来る。来るまで、出力のファイルを読みに行かない。
- 実行が終わるまで、対象のリポジトリの作業ツリーを変えない（ファイルの編集、commit、ブランチの切り替え、stash）。使う人にも、終わるまで変えないように、上の知らせと一緒に伝える。変える事が要る頼みが来たら、いま変えると実行が無駄になりうる事を伝え、実行が終わってからする。
- 待つコマンドに `--timeout` は付けない。

知らせが来たら、出力の最後の JSON で見分ける。`result` が `waiting` の行は、見分けに使わない。

- 実行が終わった（`result` が `attention`、`attention.kind` が `terminal`）: 4 に進む。
- 知らせが、裏の実行の時間の上限で止めたと言う（`was stopped after reaching its background time limit`）: 実行は続いているので、同じコマンドを、同じく裏でもう一度打つ。
- それ以外（実行が止まった、見つからない、など）: 出力をそのまま使う人に見せて止まる。

## 4. 結果を取る

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow result <実行 ID> --project-of <実行 ID> --json
```

- 実行 ID は、2 か所に同じ値で渡す。
- 成否は、JSON の `status` で判定する。成功なら `completed`、失敗なら `failed` である。終了コードでは判定しない。
- 失敗の理由は、結果の JSON には出ない。`bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow get <実行 ID> --verbose` で、失敗したノードと理由を取る。下の「[失敗した実行を再開する](#失敗した実行を再開する)」に当たれば再開し、当たらなければ、理由を使う人に見せて止まる。理由が `BASE_BRANCH is not set` で始まるときは、その文に続く直し方（リモートを足し、その `HEAD` をベースブランチに向けて、`git ls-remote --symref origin HEAD` で確かめる）を、そのまま使う人に伝える。代わりに直さない。理由が `Claude plugin not installed` を含むときは、どのノードが、どのプラグインが無くて止まったかを伝え、`${CLAUDE_PLUGIN_ROOT}/README.md` の「入れる」の入れ方を使う人に案内する。代わりに入れない。
- ワークフローの返した値は、`result.value` にある。
- 結果の JSON の中身を、使う人に分かる形にまとめて返す。指摘の一覧を返すワークフローなら、指摘ごとに、ワークフローが返した欄（場所、問題、理由など）を省かずに返す。
- 結果のうち、見ていない物や、まだ決まっていない物を表す値は、省かずに返す。
- 結果を外へ出す操作（push、PR の作成、コメントの投稿）は、頼まれない限りしない。
- 結果を返すときに、実行の再生の頼み方を 1 行添える（例: 「この実行を流れの図の上で見るなら、『さっきの実行の再生を見せて』と頼む」）。コマンドは添えない。

### 失敗した実行を再開する

次のすべてに当たるときは、始めから起動し直さず、問わずに 1 回だけ再開する。済んだ段は使い回され、失敗した段と、まだ動いていない段だけが動く。

- `status` が `failed` である（`cancelled` は再開できない）。
- 失敗した理由が、どれも AI の呼び出しの失敗（API のエラーなど）である。利用の上限（`usage or credit limit`）なら、いまは再開せず、理由に出た空く時刻と、空いた後に「さっきの実行を再開して」と頼めば続きから動く事を伝えて止まる。
- `description` が、対象のファイルを書き換えるワークフローだと言っていない。
- 起動してから、作業ツリーを変えていない。

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow resume <実行 ID> --detach --json
```

- 出力の `ok` が `true` なら、再開した事を使う人に 1 行で伝え、同じ実行 ID で 3 に戻って待つ。
- 出力の `ok` が `false` のときと、再開した実行がまた失敗したときは、出力か理由を使う人に見せて止まる。

## 5. 実行の再生を書き出す

「さっきの実行の再生を見せて」のように、実行の中身を見たいと頼まれたら、再生の HTML を書き出して、その場所を返す。対象のリポジトリの中で打つ。

```sh
mkdir -p ~/.arsenal/replays && t=$(mktemp ~/.arsenal/replays/.writing-XXXXXX) && echo "$t" && { bun "${CLAUDE_PLUGIN_ROOT}/engine/replay/replay.ts" <実行 ID> > "$t" || { rm -f "$t"; false; }; }
```

- 実行 ID は、2 で起動した実行の物を使う。
- 成功したら、1 行目に出た一時のファイルを、`mv <一時のファイル> ~/.arsenal/replays/<実行 ID>.html` で置き、その絶対パスを返す。
- 失敗したら、出力の文をそのまま使う人に見せて止まる。実行が終わってから日が経った物（既定で 14 日）と、実行の後で名前を替えたか消したワークフローの実行と、再生が断る形の段を持つ実行は、作れない（断るときは、出力の文がその段を名指す）。
