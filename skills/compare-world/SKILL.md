---

name: compare-world
description: "arsenal のワークフロー compare-world。Compares the way the change on the current branch solves its problems with how the world solves them: names each mechanism the change builds, restates it as a problem class without the change's own means (checked by a script and by a second model), searches the web for how its dependencies, products of the same kind and standards solve that class, fetches every cited page again to check the excerpts word for word, compares the change's means with each of them at the layer they speak to (who does what, what crosses a boundary, how one part works inside), leaving out counterparts whose practice does a different job than the one the change builds, and groups the differences along axes on the world's side, judged against the causes it leaves in place and its stated way of thinking. Use it when asked to compare a change, or given files or folders, with how others solve the same problem with arsenal (for example 「arsenal で、この変更を世の中の解き方と比べて」), or when compare-world is named."

# 作った物: bun run --cwd dev fix が、arsenal/weapons/compare-world.yaml の description と skills/run-workflow/SKILL.md から作る（engine/entry/entry.ts）。手で直さない。

---

# arsenal のワークフロー `compare-world` を動かす

この手順で動かすワークフローは `compare-world` で、定義は `${CLAUDE_PLUGIN_ROOT}/arsenal/weapons/compare-world.yaml` である。定義の `description` の全文は、次のとおりである。

```text
Compares the way the change on the current branch solves its problems with how the world solves them: names each mechanism the change builds, restates it as a problem class without the change's own means (checked by a script and by a second model), searches the web for how its dependencies, products of the same kind and standards solve that class, fetches every cited page again to check the excerpts word for word, compares the change's means with each of them at the layer they speak to (who does what, what crosses a boundary, how one part works inside), leaving out counterparts whose practice does a different job than the one the change builds, and groups the differences along axes on the world's side, judged against the causes it leaves in place and its stated way of thinking. Use it when asked to compare a change, or given files or folders, with how others solve the same problem with arsenal (for example 「arsenal で、この変更を世の中の解き方と比べて」), or when compare-world is named.

Before comparing, it maps the world's structure of each field the change belongs to (the parts, the domains above and below, and who builds each part: a product, parts the user puts together, each company's own, or only standards and research), each item backed by verbatim excerpts fetched again by a script, places the change's mechanisms on the map of their field, and writes each challenge for who builds that part; the map of a field is one model of the world, cut by two viewpoints (the rows of the system, and the phases of the work) without mapping twice; what the change lacks is read by who builds it: what users put together, what each company builds for itself, and what only standards, research or criticism speak of are added to the differences as candidates for a real gap and grouped into the axes, what products offer as a feature is listed as settled by installing a tool, and items outside the field are only shown. Cost and time grow with the number of fields that have to be mapped; keep a copy of the file an earlier run returned as tally.maps and pass it with --input maps=<path of the copy>: a field whose sentence is the same letter for letter is not mapped again. A field whose map-making run fails is listed in tally.unmapped with why, and the run goes on without its map; it fails only when no field has a map. Changes no file, but sends search queries and page fetches to outside services: the repository and the diff are not given to the searchers, and the sentence naming each field leaves the machine (the full list is in the comments at the head of arsenal/weapons/compare-world.yaml). Returns JSON, in this order. causes: what a part behind the trouble needs, that another place in the repository holds, and that an AI read in the code, beyond the diff too, as still not reaching that part. Check these first, since the change may be aimed at the wrong spot: open needed_at and held_at, because no script checked them, and whether it produced the trouble is not known. An empty list means only that none of this kind was found. lacking: the axes that answer such a cause, then those where the way of thinking needs what the change lacks. Each carries removes: the mechanisms of the change that choosing the world side may make unneeded, since the problem they answer does not arise there. Give each with the condition in its challenge (by): when that condition holds, the mechanism stays needed. moot names the differences about the same mechanism in other lacking axes, which need no answer if it goes. An empty removes means only that no such mechanism was found. Each axis, here and in omittable, carries places: where an AI found, in the repository outside the change, what the world side has, and searched: where and for what it looked, by its own account. A script looked up each quote: matched gives the line numbers (by_change: those the change itself added), unmatched gives why, and the verdict is left as it was, so open an unmatched place yourself. A match does not prove that the thing reaches the change. omittable: the axes that are fine to leave out, because the repository already has it and it reaches the change, or because the way of thinking does not need it, folded, with the reason; no script checks them against causes, so compare the two when causes is not empty. misjudged and unbundled: the axes and differences that did not fit the checks. An empty lacking is clean only when causes, misjudged, unbundled and tally.unmapped are empty too. tally: every place where the change differs from the world (tally.differs, whose ids the axes use: which mechanism, against what, the world's practice, a challenge to the change, and the sources), the pairs left out as a different job, the counts of same and of nothing to compare, and the lines and pairs that did not come back, with the reasons. When the purpose document and the change write no reason for their way of thinking, the axes are returned unjudged. Run it with --no-worktree or --from <branch>. When the current branch sits on another branch not yet merged, pass that branch's plain name (without origin/) with --input against=<branch> to leave its changes out; it cannot be combined with paths. Take the branch from the user's request; when the request does not name it and the user says the branch sits on another one, ask for it; do not guess it. Pass the purpose with --input purpose=<absolute path of a document stating the purpose of the change>, taken from the user's own words, the pull request description or the plan, not from a summary written by the AI that made the change. To compare what already exists instead of a change (documents or a mechanism already merged), pass --input paths="<path> <path> ..." (relative to the repository root): the files under them, as they are in the working tree, are read as a change that adds them whole, and the branch needs no change. Keep the paths narrow: there is no size limit, and everything under them is read as one change. Files git ignores and tracked files deleted from the working tree are left out, and a binary file is one line.
```

arsenal のワークフローは、起動スクリプトを通してだけ動かす。`archon` を直接は打たない。

1〜4 のコマンドは、作業の対象のリポジトリの中で打つ。起動スクリプトは `bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts"` で、どれも、これに続けて書く。5 の再生は、自分のコマンド（`engine/replay/replay.ts`）を打つ。

## 1. ワークフローを確かめる

動かすワークフローと、その定義の `description` の全文は、この手順の前に書いてある。全文を読み、起動のときに付けるオプションが書いてあれば、それに従う。

動かす場所は、`description` が選択肢を示していても、いつも `--no-worktree`（いまの作業ツリー）にする。

## 2. 起動する

`description` が、文書を `--input <名前>=<パス>` で渡すように書いていれば、起動の前に用意する。

- 何を書くかは、その `description` に従う。
- 中身が分かっていれば、`mktemp` で作った一時のファイルに書き、絶対パスを渡す。対象のリポジトリと、`${CLAUDE_PLUGIN_ROOT}` の下には書かない。
- 分からなければ、使う人に聞く。推測で書かない。無いと言われたら、`--input` を付けずに起動する。

起動の前に、作業ツリーの状態を控える。出力の `state` の値を、実行 ID と一緒に覚えておく。

```sh
bun "${CLAUDE_PLUGIN_ROOT}/arsenal/scripts/tree-state.ts"
```

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow try --workflow <名前> --no-worktree <description に書いてある、ほかのオプション> --no-queue --json
```

出力の JSON の `ok` が `true` なら、`runId` が実行 ID である。

`ok` が `false` のときと、JSON が出ないときは、起動に失敗している。出力の文が示す直し方に従い、上と同じコマンドで起動し直す（文が `archon workflow run` で起動し直せと言っても、使わない）。

- 出力が `archon ...` を打てと言うとき（例: `archon provider add claude`）は、`archon` を起動スクリプトに置き換えて打ち、起動し直す。
- 道具を入れる、ログインする、など使う人の環境を変える直しは、使う人に頼む。代わりにしない。`launch: version-mismatch` のときは、出力の末尾の入れる 1 行（`bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/install-archon.ts"`）を、使う人に打ってもらう。出力が `it cannot be installed on this machine` を含むときは、この機械には入れられないので、入れるように頼まず、出力の訳と、入れられる成果物の名前を使う人に伝えて止まる。
- 出力が `--no-queue refuses to queue it` を含むときは、この作業ツリーで、別の実行がまだ終わっていない。`workflow runs --json` の一覧から、`working_path` がいまの作業ツリーで、`status` が `pending`、`running`、`paused` のどれかの実行を探し、その実行を使う人に伝え、3 の待つコマンドで終わりを待ってから起動し直す。待つコマンドが、終わり（`attention.kind` が `terminal`）のほかで戻ったら、その実行は待っても終わらないので、起動し直さず、続けるか外すか（`workflow abandon --run <実行 ID>`）を使う人に聞く。
- 直し方が分からないときと、直しても同じ失敗になるときは、出力をそのまま使う人に見せて止まる。

## 3. 待つ

次のコマンドを、Bash のツールの裏の実行（`run_in_background` を `true`）で打つ。ツールの `timeout` は 7200000（2 時間）にする。

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow wait <実行 ID> --json --timeout 86400
```

- 打った直後に、実行 ID と、裏で終わりを待っている事を、使う人に伝え、ほかの頼みを受ける。実行が終わるか、人の手が要る状態になると、裏の実行が終わった知らせが会話に来る。来るまで、出力のファイルを読みに行かない。
- 結果を返すまで（止まった実行の再開を待つ間も）、いまの作業ツリーを変えない（ファイルの編集、commit、ブランチの切り替え、stash）。使う人にも、上の知らせと一緒にそう伝える。変える事が要る頼みが来たら、いま変えると実行が無駄になりうる事を伝え、終わってからするか、使う人が望めば別の作業ツリーでする。

知らせが来たら、出力の最後の JSON で見分ける。`result` が `waiting` の行は、見分けに使わない。

- 実行が終わった（`result` が `attention`、`attention.kind` が `terminal`）: 4 に進む。
- 知らせが、裏の実行の時間の上限で止めたと言う（`was stopped after reaching its background time limit`）か、待つコマンドの時間が切れた（`result` が `deadline`）: 実行は続いているので、同じコマンドを、同じく裏でもう一度打つ。
- 利用の上限で止まっている（`attention.kind` が `usage_limit`）: 実行は、上限が空いても自分では続かない。`attention.resumeAt` の時刻と、それまでも作業ツリーを変えない事を使う人に伝え、その時刻まで裏の実行で `sleep` する（ツールの `timeout` は、待つコマンドと同じ）。時刻より前に止められたら、残りをもう一度 `sleep` する。時刻を過ぎたら、作業ツリーが起動の前と同じかを見て、「[失敗した実行を再開する](#失敗した実行を再開する)」のコマンドで再開し、3 に戻って待つ。使う人が、早く続けたいと言えばすぐに再開し、やめたいと言えば `workflow abandon --run <実行 ID>` を打つ。
- それ以外（実行が止まった、見つからない、など）: 出力をそのまま使う人に見せて止まる。

## 4. 結果を取る

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow result <実行 ID> --project-of <実行 ID> --json
```

- 実行 ID は、2 か所に同じ値で渡す。
- 成否は、JSON の `status` で判定する。成功なら `completed`、失敗なら `failed` である。終了コードでは判定しない。
- 失敗の理由は、結果の JSON には出ない。`bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow get <実行 ID> --verbose` で、失敗したノードと理由を取る。下の「[失敗した実行を再開する](#失敗した実行を再開する)」に当たれば再開し、当たらなければ、理由を使う人に見せて止まる。理由が `Credential preflight failed` で始まるときは、代わりに直さず、理由の全文と、`${CLAUDE_PLUGIN_ROOT}/docs/usage.md` の「動かないとき」の、この断りの項（理由と、そこから指す手当て）を伝えて止まる。理由が `BASE_BRANCH is not set` で始まるときは、その文に続く直し方を、そのまま使う人に伝える。代わりに直さない。理由が `Claude plugin not installed` を含むときは、どのノードが、どのプラグインが無くて止まったかを伝え、`${CLAUDE_PLUGIN_ROOT}/README.md` の「入れる」の入れ方を使う人に案内する。代わりに入れない。
- 起動の前に作った一時のファイルは、結果を返した後に消す。失敗で止まるときは、再開できる実行なら消さずに場所を伝え、再開できないか、再開しないなら消す。
- ワークフローの返した値は、`result.value` にある。
- 結果の JSON の中身を、使う人に分かる形にまとめて返す。指摘の一覧を返すワークフローなら、指摘ごとに、ワークフローが返した欄（場所、問題、理由など）を省かずに返す。`description` が伝え方を決めている物は、それに従う。
- 結果のうち、見ていない物や、まだ決まっていない物を表す値は、省かずに返す。
- 結果を外へ出す操作（push、PR の作成、コメントの投稿）は、頼まれない限りしない。
- 結果を返すときに、実行の再生の頼み方を 1 行添える（例: 「この実行を流れの図の上で見るなら、『さっきの実行の再生を見せて』と頼む」）。コマンドは添えない。

### 失敗した実行を再開する

再開するのは、次の 2 つのときである。

- 失敗した後に、自分から（1 つの実行に 1 回だけ。使う人には問わない）: 下の 3 つのすべてに当たるとき。
  - 失敗したノードの種類（`--verbose` の出力の `Error:` の後のかっこの中）が、どれも `transient`、`unknown`、`schema_unmet` のどれかである。`child_failed` のノードは、その文の中の、呼ばれた側のノードの種類で見る。
  - `description` が、対象のファイルを書き換えるワークフローだと言っていない。
  - 作業ツリーが、起動の前と同じである。
- 使う人に「さっきの実行を再開して」のように頼まれたとき: `status` が `failed` で、作業ツリーが起動の前と同じなら、再開する。ファイルを書き換えるワークフローなら、途中から続けた結果は確かめていない事を、先に伝える。

作業ツリーが同じかは、控えた `state` を渡して次を打ち、成功するかで見る。失敗したら再開せず、変わった事を伝える。

```sh
INPUTS_BEFORE=<控えた state> bun "${CLAUDE_PLUGIN_ROOT}/arsenal/scripts/tree-state.ts"
```

再開は、次を打つ。

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow resume --run <実行 ID> --json
```

- 出力の `ok` が `true` なら、再開した事を使う人に 1 行で伝え、同じ実行 ID で 3 に戻って待つ。
- `ok` が `false` なら、起動し直さずに、`workflow get <実行 ID>` で状態を見る。`running` なら 3 に戻って待ち、ほかなら出力を使う人に見せて止まる。

自分から再開した実行がまた失敗したら、理由を使う人に見せて止まる。

## 5. 実行の再生を書き出す

「さっきの実行の再生を見せて」のように、実行の中身を見たいと頼まれたら、再生の HTML を書き出して、その場所を返す。git のリポジトリの中で打つ（対象のリポジトリでなくてもよい）。

```sh
mkdir -p ~/.arsenal/replays && t=$(mktemp ~/.arsenal/replays/.writing-XXXXXX) && echo "$t" && { bun "${CLAUDE_PLUGIN_ROOT}/engine/replay/replay.ts" <実行 ID> > "$t" || { rm -f "$t"; false; }; }
```

- 実行 ID は、2 で起動した実行の物を使う。
- 成功したら、1 行目に出た一時のファイルを、`mv <一時のファイル> ~/.arsenal/replays/<実行 ID>.html` で置き、その絶対パスを返す。
- 失敗したら、出力の文をそのまま使う人に見せて止まる。Archon が記録を片付けた実行と、実行の後で名前を替えたか消したワークフローの実行と、再生が断る形の段を持つ実行は、作れない（断るときは、出力の文がその段を名指す）。
