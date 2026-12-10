---

name: design-review
description: "arsenal のワークフロー design-review。Review how a screen looks: take screenshots of an HTML page or URL in the given scenes, have four lenses (three designers for information design, typography and visual consistency, and a first-time user) grade what they see without seeing each other's findings, plus a UX lens that picks scenes, has the page operated (JavaScript run in the page) and shot, and judges whether the reader's tasks work, group the findings that name the same problem, and pick what to fix: every blocker and high group, and medium groups raised by two or more lenses. Use it when asked to review how a screen looks with arsenal (for example 「arsenal で、この画面を講評して」), or when design-review is named. Done when no blocker or high is left, every lens reported that it saw every image, and every scene's JavaScript ran without error. Changes no file, but runs AI-written JavaScript in the page without blocking the page's network requests. Needs a Chrome-family browser on PATH. Pass --input page=<absolute path of an HTML file, or a URL> and --input scenes=<absolute path of a JSON file, each scene with its own name: {\"scenes\": [{\"name\": \"top\", \"width\": 1500, \"height\": 950, \"run\": \"optional body of an async JavaScript function run after the page loads\"}]}>. Ask the user the width they usually view the screen at and include a scene at that width; other widths alone miss what breaks there. Write that width in the constraints document too, so that the UX lens picks its scene widths from it. Optional: --input constraints=<absolute path of a document listing what must not change>, --input reference=<absolute path of an image to match>. Returns the groups to fix, the other groups, whether it is done, and the lenses and scenes that were not seen as asked, as JSON."

# 作った物: bun run --cwd dev fix が、weapons/design-review.yaml の description と skills/run-workflow/SKILL.md から作る（engine/entry/entry.ts）。手で直さない。

---

# arsenal のワークフロー `design-review` を動かす

この手順で動かすワークフローは `design-review` で、定義は `${CLAUDE_PLUGIN_ROOT}/weapons/design-review.yaml` である。

arsenal のワークフローは、起動スクリプトを通してだけ動かす。`archon` を直接は打たない。

以下のコマンドは、作業の対象のリポジトリの中で打つ。起動スクリプトは `bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts"` で、1〜4 のコマンドは、これに続けて書く。5 の再生は、自分のコマンド（`engine/replay/replay.ts`）を打つ。

## 1. ワークフローを確かめる

動かすワークフローは、この手順を本文に入れた入口のスキルが、頭に書いた物である（この手順は、入口のスキルを作る元で、単独では使わない）。その定義の `description` を読む。`description` に、起動のときに付けるオプションが書いてあれば、それに従う。

動かす場所は、`description` が選択肢を示していても、いつも `--no-worktree`（いまの作業ツリー）にする。横の作業ツリーを作ると、対象のリポジトリにブランチができる。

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
- 道具を入れる、ログインする、など使う人の環境を変える直しは、使う人に頼む。代わりにしない。`launch: version-mismatch` は、Archon が無いか版が違うという意味で、入れる 1 行（`bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/install-archon.ts"`）が出力の末尾に出る。その 1 行を、使う人に打ってもらう。
- 出力が `Credential preflight failed` を含むときは、起動スクリプトに認証が届いていない。代わりに直さず、出力の全文と次を使う人に伝えて止まる。
  - 訳: 環境変数 `CLAUDE_CODE_OAUTH_TOKEN` は、会話から打つコマンドに届かない（確かめた）。ほかの認証の環境変数も届かないかは、確かめていない。ログインしていないときも、同じ文になる。
  - 直し方: 端末から起動スクリプトを打つ（`${CLAUDE_PLUGIN_ROOT}/README.md` の「会話を使わずに動かす」）。会話から使い続けるなら、使う人の側の仕組みが認証を自分の子の環境に入れ、起動スクリプトをその子として呼ぶ形にする（HOME の `.bashrc` で `export` しても消える。`${CLAUDE_PLUGIN_ROOT}/docs/specs/launch.md` の 5 章）。
- 出力が `Project "<名前>" is already registered at <パス>, a different clone of the same remote` を含むときは、出力が勧める `/update-project` は打たず、`git worktree list` で `<パス>` を分ける（訳は `${CLAUDE_PLUGIN_ROOT}/README.md` の「動かないとき」のこの文面の項）。coleam00/Archon#7404 が直ったら、この項を消す。
  - `<パス>` が一覧に出るか、`test -e <パス>` で無いとき: 問わずに次を打ち（`<本体のパス>` は一覧の 1 行目）、断られた `workflow run` を 1 回だけ打ち直す。付け替えの成否は、打ち直しの結果で見る（失敗しても終了コードは 0。検証 26）。また断られたら、両方の出力を見せて止まる。付け替えた事は、結果と一緒に 1 行で伝える。

    ```sh
    bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" chat '/update-project "<名前>" <本体のパス>'
    ```

  - それ以外（別の clone）: 打たずに、出力の全文と README のこの項を伝えて止まる。
- 直し方が分からないときと、直しても同じ失敗になるときは、出力をそのまま使う人に見せて止まる。

## 3. 待つ

待つ間も会話を止めないように、次のコマンドを、Bash のツールの裏の実行（`run_in_background` を `true`）で打つ。ツールの `timeout` は 7200000（2 時間）にする。

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow wait <実行 ID> --json
```

- 打った直後に、実行 ID と、裏で終わりを待っている事を、使う人に 1 行で伝え、ほかの頼みを受ける。終わるか質問で止まると、裏の実行が終わった知らせが会話に来る。来るまで、出力のファイルを読みに行かない。
- 待つコマンドに `--timeout` は付けない。付けないと、終わるか質問で止まるまで待つ（Archon の文書 `reference/cli.md` の `workflow wait`）。
- ツールの `timeout` は、裏の実行に時間の上限がある会話（`-p` で開いた会話など）で、上限を、上げられる最大にするためである。上限の無い会話（端末から開いた会話など）では効かない（Claude Code の文書 tools-reference の「Time limit for background commands」）。

知らせが来たら、出力の最後の JSON で見分ける。実行がまだ動いているうちに打つと、待つコマンドは、先に `result` が `waiting` の 1 行を出す。この行は、まだ待っているという意味で、見分けには使わない（検証 27）。

- 実行が終わった（`result` が `attention`、`attention.kind` が `terminal`）: 4 に進む。
- 人の回答を待っている（質問）: `bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow attention --json` で質問を取り、実行 ID が一致する物だけを使う人に見せて回答を聞く。回答を自分で選ばない。回答を `bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow respond <実行 ID> <選択肢の ID> "<コメント>" --detach --json` で返し、3 に戻る（もう一度、裏で待つ）。`--detach` を付けないと、続きの処理が終わるまで戻らない。
- 知らせが、裏の実行の時間の上限で止めたと言う（`was stopped after reaching its background time limit`）: 止まったのは待つコマンドだけで、実行は続いている（検証 27）。同じコマンドを、同じく裏でもう一度打つ。
- それ以外（実行が止まった、見つからない、など）: 出力をそのまま使う人に見せて止まる。

## 4. 結果を取る

```sh
bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow result <実行 ID> --project-of <実行 ID> --json
```

- `--project-of` は、実行 ID から、その実行のプロジェクトを引くオプションである。付けないと失敗するので、実行 ID を 2 か所に同じ値で渡す。
- 成否は、JSON の `status` で判定する。成功なら `completed`、失敗なら `failed` である。終了コードでは判定しない（ワークフローが失敗しても 0 になる）。
- 失敗の理由は、結果の JSON には出ない。`bun "${CLAUDE_PLUGIN_ROOT}/engine/launch/arsenal.ts" workflow get <実行 ID> --verbose` で、失敗したノードと理由を取り、使う人に見せて止まる。理由が `BASE_BRANCH is not set` で始まるときは、その文に続く直し方（リモートを足し、その `HEAD` を基準のブランチに向けて、`git ls-remote --symref origin HEAD` で確かめる）を、そのまま使う人に伝える。リモートの設定は使う人の環境なので、代わりに直さない。理由が `Claude plugin not installed` を含むときは、どのノードが、どのプラグインが無くて止まったかを伝え、`${CLAUDE_PLUGIN_ROOT}/README.md` の「必要なもの」の入れ方を使う人に案内する。代わりに入れない。
- ワークフローの返した値は、`result.value` にある。
- 結果の JSON の中身を、使う人に分かる形にまとめて返す。指摘の一覧を返すワークフローなら、指摘ごとに、ワークフローが返した欄（場所、問題、理由など）を省かずに返す。
- 結果のうち、見ていない物や、まだ決まっていない物を表す値は、省かずに返す。省くと、見ていないことが問題の無いことに読まれる。
- 結果を外へ出す操作（push、PR の作成、コメントの投稿）は、頼まれない限りしない。
- 結果を返すときに、実行の再生の頼み方を 1 行添える（例: 「この実行を流れの図の上で見るなら、『さっきの実行の再生を見せて』と頼む」）。コマンドは添えない（`${CLAUDE_PLUGIN_ROOT}` は、使う人の端末では空になる）。

## 5. 実行の再生を書き出す

「さっきの実行の再生を見せて」のように、実行の中身を見たいと頼まれたら、再生の HTML を書き出して、その場所を返す。対象のリポジトリの中で打つ。

```sh
mkdir -p ~/.arsenal/replays && t=$(mktemp ~/.arsenal/replays/.writing-XXXXXX) && echo "$t" && { bun "${CLAUDE_PLUGIN_ROOT}/engine/replay/replay.ts" <実行 ID> > "$t" || { rm -f "$t"; false; }; }
```

- 実行 ID は、2 で起動した実行の物を使う。分からなければ、`<実行 ID>` を省いて打つ（いまの場所のプロジェクトの直近の実行になる）。そのときは、標準エラーの `replay: the latest run of this project, <実行 ID>` の行から実行 ID を取る。
- 成功したら、1 行目に出た一時のファイルを、`mv <一時のファイル> ~/.arsenal/replays/<実行 ID>.html` で置き、その絶対パスを返す。HTML は 1 枚で完結していて、ほかのファイルを読まずに開ける。書き出しが失敗したときは、一時のファイルは消え、前に書き出した物は残る。
- 失敗したら、出力の文をそのまま使う人に見せて止まる。実行が終わってから日が経った物（既定で 14 日）は、Archon が記録を消しているので作れない。実行の後でワークフローの名前を替えたか消したときも、今の定義から図を組めないので作れない。
