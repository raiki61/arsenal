---

name: map-field
description: "arsenal のワークフロー map-field。Maps a field from one sentence that names it, cut by one viewpoint: guesses the cut from knowledge alone, searches the web for candidate sources, reads them for the rows and the items of that cut, searches again for the empty cells and the guessed items the cut lacks, and challenges the items placed as built by products until no more of them break; every item is placed by who builds it in the world, decided by a script from the kinds of its sources: product (products offer it as a feature), parts (products offer the pieces and leave putting them together to the user), own (only companies' own accounts tell of it; each builds it for itself), or unplaced (only standards or research speak of it). Use it when asked to map a field, or to find what products of a kind are made of and who builds each part, with arsenal (for example 「arsenal で、LLM の応用の品質の評価の分野の地図を作って」), or when map-field is named."

# 作った物: bun run --cwd dev fix が、arsenal/weapons/map-field.yaml の description と skills/run-workflow/SKILL.md から作る（engine/entry/entry.ts）。手で直さない。

---

# arsenal のワークフロー `map-field` を動かす

この手順で動かすワークフローは `map-field` で、定義は `${CLAUDE_PLUGIN_ROOT}/arsenal/weapons/map-field.yaml` である。定義の `description` の全文は、次のとおりである。

```text
Maps a field from one sentence that names it, cut by one viewpoint: guesses the cut from knowledge alone, searches the web for candidate sources, reads them for the rows and the items of that cut, searches again for the empty cells and the guessed items the cut lacks, and challenges the items placed as built by products until no more of them break; every item is placed by who builds it in the world, decided by a script from the kinds of its sources: product (products offer it as a feature), parts (products offer the pieces and leave putting them together to the user), own (only companies' own accounts tell of it; each builds it for itself), or unplaced (only standards or research speak of it). Use it when asked to map a field, or to find what products of a kind are made of and who builds each part, with arsenal (for example 「arsenal で、LLM の応用の品質の評価の分野の地図を作って」), or when map-field is named.

compare-world runs this workflow once per field of a change and places the change's mechanisms on each map; use this one alone to map a field named in one sentence. Every item carries verbatim excerpts, fetched again by a script to check them word for word; an item with no excerpt left is dropped and listed with the reasons. Viewpoints: system cuts the field into its parts, with the domains above and below it; engineer-work cuts it into the tasks of the engineers who build and run the field's products, by the steps of their work. Changes no file in the repository. Without a subject it reads no repository. It sends search queries and page fetches to outside services: the sentence naming the field is given to the searchers as written (the full list is in the comments at the head of arsenal/weapons/map-field.yaml). Returns, as JSON, the map and the difference as paths of JSON files to read, with the field, the viewpoint, the date the map was made and the ids and names of the items in every row and column (grid); for the difference (an empty object without a subject), the assumptions it needed that are not written (unstated) and how many entries each kind has. The map file holds what was looked at, the rows, every item (row, name, phase, condition, column, excerpts with kind, owner, published date, URL and whether its URL was among the search candidates), the links between items that a source states, the items and links dropped with why, the count of excerpts over the cap that were not checked, how many kept excerpts came from the candidates and how many from pages the model knew, what the targeted search did not find with the queries it ran (trail), and every challenge of the product column with its outcome and queries. Pass the field with --input field="<one sentence naming the field>". Write it in general words: it leaves the machine as it is. Pass the viewpoint with --input viewpoint=<system or engineer-work>. It has no default: when the request does not name one, ask the user which way to cut the field before starting. To compare our side with the world, pass what our side is with --input subject="<a consultation text, paths relative to the repository root, or the whole repository>": a step with read tools only builds our cut by the same viewpoint, without seeing the world's cut; the assumptions it needed that are not written are not asked about: the run goes on without them and returns them as questions in the difference (unstated); then the items are paired, and a script writes where each of our items sits on the world's cut (placed) and the difference in four kinds: what the world has and ours lacks (read by who builds it, with the words looked for in our cut and their hits), what only ours has (as a question with the world's other way, when it holds, and how to check the deciding fact; never judged as not needed), pairs built by another maker, and world items that make our problem go away. Before starting with a subject, when it leaves out facts that our side's items turn on, ask the user and add the answers to the subject. Run it with --no-worktree.
```

arsenal のワークフローは、起動スクリプトを通してだけ動かす。`archon` を直接は打たない。

以下のコマンドは、作業の対象のリポジトリの中で打つ。起動スクリプトは `bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts"` で、1〜4 のコマンドは、これに続けて書く。5 の再生は、自分のコマンド（`engine/replay/replay.ts`）を打つ。

## 1. ワークフローを確かめる

動かすワークフローと、その定義の `description` の全文は、この手順の前に書いてある。全文を読み、起動のときに付けるオプションが書いてあれば、それに従う。

動かす場所は、`description` が選択肢を示していても、いつも `--no-worktree`（いまの作業ツリー）にする。

## 2. 起動する

`description` が、文書を `--input <名前>=<パス>` で渡すように書いていれば、起動の前に用意する。

- 何を書くかは、その `description` に従う。
- 中身が分かっていれば、`mktemp` で作った一時のファイルに書き、絶対パスを渡す。対象のリポジトリと、`${CLAUDE_PLUGIN_ROOT}` の下には書かない。4 で結果を取った後に消す。
- 分からなければ、使う人に聞く。推測で書かない。無いと言われたら、`--input` を付けずに起動する。

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow run <名前> --no-worktree <description に書いてある、ほかのオプション> --detach --json
```

出力の JSON から、実行 ID を取る。

起動が失敗したときは、出力の文が示す直し方に従う。

- 出力が `archon ...` を打てと言うとき（例: `archon provider add claude`）は、`archon` を起動スクリプトに置き換えて打ち、起動し直す。
- 道具を入れる、ログインする、など使う人の環境を変える直しは、使う人に頼む。代わりにしない。`launch: version-mismatch` のときは、出力の末尾の入れる 1 行（`bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/install-archon.ts"`）を、使う人に打ってもらう。
- 出力が `Credential preflight failed` を含むときは、代わりに直さず、出力の全文と次を使う人に伝えて止まる。
  - 起動スクリプトに認証が届いていない。環境変数 `CLAUDE_CODE_OAUTH_TOKEN` は、会話から打つコマンドに届かない。ログインしていないときも、同じ文になる。
  - 直し方: 端末から起動スクリプトを打つ（`${CLAUDE_PLUGIN_ROOT}/README.md` の「会話を使わずに動かす」）。会話から使い続けるなら、使う人の側の仕組みが認証を自分の子の環境に入れ、起動スクリプトをその子として呼ぶ形にする（HOME の `.bashrc` で `export` しても消える。`${CLAUDE_PLUGIN_ROOT}/docs/specs/launch.md` の「認証」）。
- 出力が `Project "<名前>" is already registered at <パス>, a different clone of the same remote` を含むときは、出力が勧める `/update-project` は、そのままでは打たず、`git worktree list` を打ち、`<パス>` が次のどちらに当たるかで分ける。
  - `<パス>` が一覧に出る、または `test -e <パス>` で存在しないとき（作業ツリーの跡か、消えた場所）: 問わずに次を打ち（`<本体のパス>` は一覧の 1 行目）、断られた `workflow run` を 1 回だけ打ち直す。付け替えの成否は、終了コードでなく、打ち直しの結果で見る。また断られたら、両方の出力を見せて止まる。付け替えた事は、結果と一緒に 1 行で伝える。

    ```sh
    bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" chat '/update-project "<名前>" <本体のパス>'
    ```

  - 一覧に出ず、`<パス>` も存在するとき（別の clone）: 打たずに、出力の全文と README のこの項を伝えて止まる。
- 直し方が分からないときと、直しても同じ失敗になるときは、出力をそのまま使う人に見せて止まる。

## 3. 待つ

次のコマンドを、Bash のツールの裏の実行（`run_in_background` を `true`）で打つ。ツールの `timeout` は 7200000（2 時間）にする。

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow wait <実行 ID> --json
```

- 打った直後に、実行 ID と、裏で終わりを待っている事を、使う人に 1 行で伝え、ほかの頼みを受ける。実行が終わるか、人の手が要る状態になると、裏の実行が終わった知らせが会話に来る。来るまで、出力のファイルを読みに行かない。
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
- 失敗の理由は、結果の JSON には出ない。`bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow get <実行 ID> --verbose` で、失敗したノードと理由を取り、使う人に見せて止まる。理由が `BASE_BRANCH is not set` で始まるときは、その文に続く直し方（リモートを足し、その `HEAD` をベースブランチに向けて、`git ls-remote --symref origin HEAD` で確かめる）を、そのまま使う人に伝える。代わりに直さない。理由が `Claude plugin not installed` を含むときは、どのノードが、どのプラグインが無くて止まったかを伝え、`${CLAUDE_PLUGIN_ROOT}/README.md` の「必要なもの」の入れ方を使う人に案内する。代わりに入れない。
- ワークフローの返した値は、`result.value` にある。
- 結果の JSON の中身を、使う人に分かる形にまとめて返す。指摘の一覧を返すワークフローなら、指摘ごとに、ワークフローが返した欄（場所、問題、理由など）を省かずに返す。
- 結果のうち、見ていない物や、まだ決まっていない物を表す値は、省かずに返す。
- 結果を外へ出す操作（push、PR の作成、コメントの投稿）は、頼まれない限りしない。
- 結果を返すときに、実行の再生の頼み方を 1 行添える（例: 「この実行を流れの図の上で見るなら、『さっきの実行の再生を見せて』と頼む」）。コマンドは添えない。

## 5. 実行の再生を書き出す

「さっきの実行の再生を見せて」のように、実行の中身を見たいと頼まれたら、再生の HTML を書き出して、その場所を返す。対象のリポジトリの中で打つ。

```sh
mkdir -p ~/.arsenal/replays && t=$(mktemp ~/.arsenal/replays/.writing-XXXXXX) && echo "$t" && { bun "${CLAUDE_PLUGIN_ROOT}/engine/replay/replay.ts" <実行 ID> > "$t" || { rm -f "$t"; false; }; }
```

- 実行 ID は、2 で起動した実行の物を使う。
- 成功したら、1 行目に出た一時のファイルを、`mv <一時のファイル> ~/.arsenal/replays/<実行 ID>.html` で置き、その絶対パスを返す。
- 失敗したら、出力の文をそのまま使う人に見せて止まる。実行が終わってから日が経った物（既定で 14 日）と、実行の後で名前を替えたか消したワークフローの実行は、作れない。
