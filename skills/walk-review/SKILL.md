---

name: walk-review
description: "arsenal のワークフロー walk-review。Walks through the change on the current branch along seven scenarios (the programmer calling it, the person using the product, its values, its failures, its lifetime, an attacker, the next person to edit it) and from inside the changed functions, and questions deeply only the places where something snagged; given the purpose of the change, it also decides from the purpose alone what must be protected and looks for whole parts nothing needs, parts that protect the same thing twice, large parts that may not be worth their size, and what nothing protects. It finds problems of who knows and decides what, half-done states, misleading names, needless parts, comments and tests that are not needed or are missing, and writes what to tell the author, stepping back to doubt the split itself. It can also take given files or folders in place of a change. Use it when asked with arsenal to walk through a change (for example 「arsenal で、この変更をシナリオごとにたどって見て」), or when walk-review is named."

# 作った物: bun run --cwd dev fix が、arsenal/weapons/walk-review.yaml の description と skills/run-workflow/SKILL.md から作る（engine/entry/entry.ts）。手で直さない。

---

# arsenal のワークフロー `walk-review` を動かす

この手順で動かすワークフローは `walk-review` で、定義は `${CLAUDE_PLUGIN_ROOT}/arsenal/weapons/walk-review.yaml` である。定義の `description` の全文は、次のとおりである。

```text
Walks through the change on the current branch along seven scenarios (the programmer calling it, the person using the product, its values, its failures, its lifetime, an attacker, the next person to edit it) and from inside the changed functions, and questions deeply only the places where something snagged; given the purpose of the change, it also decides from the purpose alone what must be protected and looks for whole parts nothing needs, parts that protect the same thing twice, large parts that may not be worth their size, and what nothing protects. It finds problems of who knows and decides what, half-done states, misleading names, needless parts, comments and tests that are not needed or are missing, and writes what to tell the author, stepping back to doubt the split itself. It can also take given files or folders in place of a change. Use it when asked with arsenal to walk through a change (for example 「arsenal で、この変更をシナリオごとにたどって見て」), or when walk-review is named.

Changes no file and runs no code; every AI reads only. It does not check the repository's own rules or documents one by one (deep-review does), nor every test of the change (audit-tests does): it looks only at tests a walk stopped at. Runs up to sixteen AI steps: six walks, one that asks four questions about every single thing the change adds or alters, one that stands inside at most twelve of the changed functions, one that looks from the purpose (beside the walks, without their marks), one that groups the marks and those answers, up to five that question the causes (one per kind of cause) and one that steps back. When no cause is found and no purpose is given, only the walks, the four questions, the look from inside and the grouping run. Returns JSON: whole (what stepping back shows), units (what to tell the author, heaviest first: message, weight must, should or could, how it is told, the findings in full, causes brought back in restored, and places), questions (what only a person can decide, with no weight: kind worth, whether a large part is worth its size, gap, something the purpose needs protected that nothing protects, or owner, who should know or decide something, with the places that have to be edited together on the day it changes; each with its findings and places, and with options except for owner), places (every place of a unit or a question once, as path, start_line and end_line; a script found the lines, and a place it could not find on one line has path alone), prune (what the look from the purpose covered; status not-run when no purpose was given, so nothing was looked at from it), probes (for each kind of cause, whether every cause was checked, and why not when it was cut short), dropped (findings dropped at the end) and dropped_early (causes dropped when questioned), each with why, unanswered (causes nobody answered about; probes says why when one was cut short), not_walked (scenarios that do not apply to the change or on which nothing was looked at, with why; caller is the programmer calling it, user the person using the product, failure its failures, time its lifetime, hostile an attacker, change its values and the next person to edit it, and asked the four questions about every single thing the change adds or alters, and inside the look from inside the changed functions), unwalked (changed lines at which no walk stopped, by file; no lines means a file whose change adds no line), not_stood (functions the change adds or alters that were not looked at from inside), stood_path (a file with the job of each function looked at from inside and everything questioned there, with those found needed), misplaced (marks, findings or causes that were left out, used twice or do not exist), counts (what became of the causes, by walk, by viewpoint and by kind) and record_path (a file with one row per cause). Report whole first. Then report every must and should unit in the order given, each with its message in full and its places, because message does not name them all; give a place without lines by its path alone, not by a line number read elsewhere in the result. For could units, give only their count and one line each, its key, and tell the user that their messages and places come out when asked. Then report every question with all its options and its places, without answering it for the user; then what prune did not look at, dropped, dropped_early, unanswered, not_walked, unwalked, not_stood and misplaced. Run it with --no-worktree or --from <branch>. Pass the purpose with --input purpose=<absolute path of a document stating the purpose of the change>, taken from the user's own words, the pull request description or the plan, not from a summary written by the AI that made the change. When the current branch sits on another branch not yet merged, pass that branch's plain name (without origin/) with --input against=<branch> to leave its changes out; it cannot be combined with paths. Take the branch from the user's request; when the request does not name it and the user says the branch sits on another one, ask for it; do not guess it. To look at what already exists instead of a change, pass --input paths="<path> <path> ..." (relative to the repository root). Keep the paths narrow: everything under them is read as one change.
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
- 道具を入れる、ログインする、など使う人の環境を変える直しは、使う人に頼む。代わりにしない。`launch: version-mismatch` のときは、出力の末尾の入れる 1 行（`bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/install-archon.ts"`）を、使う人に打ってもらう。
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
