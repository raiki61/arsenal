# arsenal

仕事をワークフローにして AI に回させ、使うほど貯まる武器庫

Claude Code の会話で「arsenal で、〜して」と頼むと、決まった手順（ワークフロー）で AI が作業し、結果を会話に返す。

![実行の再生の画面。deep-review を、arsenal 自身の変更に動かした実行を、後から途中まで進めた所。左上に流れの図、左下にステップごとの状態、右に選んだステップの AI に渡った文と発言、下に時間軸](docs/replay.png)

上は、実行の再生の画面である。arsenal 自身の変更を `deep-review` でレビューした実行を、終わった後に開き、途中まで進めた所。左上の流れの図の上で、どのステップが動いているかが分かり、右に、そのステップの AI に渡った文と、AI の発言が時刻の順に並ぶ。作り方は「実行を再生する」にある。

## できる事

Claude Code の会話で、次のように頼む。

| ワークフロー     | 頼み方                                           | 返る物                         |
| ---------------- | ------------------------------------------------ | ------------------------------ |
| `deep-review`    | 「arsenal で、この変更をレビューして」           | 原因ごとにまとめた指摘         |
| `design-review`  | 「arsenal で、この画面を講評して」               | 直す所をまとめた指摘           |
| `find-removable` | 「arsenal で、ごっそり消せる所がないか探して」   | 消せる物と、要らない根拠       |
| `simplify-loop`  | 「arsenal で、この変更を簡素化して」             | 直したファイルと、直した物     |
| `compare-world`  | 「arsenal で、この変更を世の中の解き方と比べて」 | 世の中と違う所と、その出どころ |

- `deep-review` は、いくつもの目（観点ごとのレビュー。決まり、欠陥、簡素化、セキュリティなど）を並べて変更を見る。
- `design-review` は、画面を撮り、デザイナーの目 3 つと、初見の人の目と、UX の目で講評する。
- `compare-world` は、変更が作る仕組みを、対象の名前を外した一般の問題に言い直し、依存、同じ種類の製品、標準がどう解いているかを web で探して、変更の解き方と比べる。出どころの抜き書きは、ページを取り直して字のままあるかを確かめる。
- `simplify-loop` だけは、作業ツリーのファイルを書き換える（commit はしない）。ほかは読むだけ。

## はじめる

前に要る物: [bun](https://bun.sh/) と、ログインした Claude Code。ほかに要る物は「必要なもの」にある。

1. arsenal を入れる。端末で次の 2 行を打つ。1 行目でプラグインの一覧 [raiki61/claude-plugins](https://github.com/raiki61/claude-plugins) を足し、2 行目で入れる。

   ```sh
   claude plugin marketplace add raiki61/claude-plugins
   claude plugin install arsenal@raiki61
   ```

2. pr-review-toolkit（Anthropic の公式の一覧にあるプラグイン）を入れる。`deep-review` だけが使う。手順 3 の頼み方は `deep-review` を動かすので、ここで入れる。この名前のまま入れる（ステップがこの名前で指す）。

   ```sh
   claude plugin marketplace add anthropics/claude-plugins-official
   claude plugin install pr-review-toolkit@claude-plugins-official
   ```

3. レビューしたいリポジトリで Claude Code の会話を開き、「arsenal で、この変更をレビューして」と頼む。`deep-review` が動く。
   - 初めては、ワークフローを動かす道具 Archon が無いので、`launch: version-mismatch` で止まる。止まった出力に、Archon を入れる 1 行が、arsenal の場所を埋めた形で出る。端末でその 1 行をそのまま打ってから、もう一度頼む。
   - 起動すると、会話の AI が裏で終わりを待つ。待つ間も、同じ会話でほかの事を頼める。記録では、終わるまで 5.5〜21 分かかった（「使うときに知っておく事」）。
   - 終わると、結果が会話に返る。質問で止まったときは、質問が返る。会話で答えると続きが動く。

`Credential preflight failed` で止まったら、起動スクリプトに Claude の認証が届いていない（「必要なもの」の Claude の認証）。

### 返る物の例

`deep-review` の中では、目が並んで変更を見て、判定のステップが指摘を実物で確かめ、同じ原因の物を 1 つに束ねる。束ねた上に、いくつかの原因の元（根）もまとめる。

![deep-review の中と、返る物。変更を、目（観点ごとのレビュー）が並んで見る。判定が、指摘を実物で確かめて原因ごとに束ねる。返るのは、原因ごとのまとまり（重さ、直し方、元の指摘）、その上の根、誤りと分かって外した指摘](docs/review-result.svg)

## 必要なもの

bun、Archon、pr-review-toolkit、ブラウザは、自動では入れない。

| 物                  | 要る時          | 版の正本         |
| ------------------- | --------------- | ---------------- |
| bun                 | いつも          | `.bun-version`   |
| Archon              | いつも          | `ARCHON_VERSION` |
| Claude の認証       | いつも          | —                |
| pr-review-toolkit   | `deep-review`   | —                |
| Chrome 系のブラウザ | `design-review` | —                |

### Archon

Archon（ワークフロー実行ツール）は、次の 1 行で入れる。

```sh
bun "<arsenal>/engine/launch/install-archon.ts"
```

- `<arsenal>` は arsenal の場所。clone か、プラグインの入った場所である。
- プラグインは、Claude Code の設定フォルダ（既定は `~/.claude/`）の `plugins/cache/raiki61/arsenal/<commit の先頭 12 桁>/` に入る。
- パスを探さなくてよい。Archon が無いか版が違うと、起動が `launch: version-mismatch` で止まり、パスを埋めたこの 1 行を出す。

この 1 行がする事:

- 固定した版を取得し、SHA-256 を照合してから `~/.local/bin/archon`（Windows は `archon.exe`）に置く。照合に失敗すると、置かずに止まる。
- `~/.local/bin` は、`PATH` に入れておく。
- 入れられるのは、`ARCHON_VERSION` に行のある OS と CPU だけ。ほかでは、入れずに止まる。

確かめた範囲: Linux の arm64 では、AI を呼ぶ所まで確かめた。macOS と Windows で CI が確かめているのは、入れる所からフィクスチャ（AI を呼ばない）までで、AI を呼ぶ所は確かめていない（[方式設計書](docs/design.md) の 7.1、[起動スクリプトの仕様](docs/specs/launch.md) の 9 章）。

### Claude の認証

- ワークフローの中の AI は、いまは Claude Code だけに対応する（依存の範囲は、[方式設計書](docs/design.md) の 2.8）。
- 認証は、arsenal が決めない。呼び出し元の物をそのまま使う。
- どの形なら起動スクリプトまで届くか（会話から打つときを含む）は、[起動スクリプトの仕様](docs/specs/launch.md) の 5 章にある。
- 環境変数 `CLAUDE_CODE_OAUTH_TOKEN` だけの認証は、会話から打つコマンドに届かない。
- 普通のログイン（`claude` でログインした状態）で、会話から届くかは、確かめていない。
- 会話から認証を届ける仕組みの例に、[launch-auth@raiki61](https://github.com/raiki61/claude-plugins/tree/main/launch-auth) がある（ほかの仕組みでもよい）。使うなら、arsenal を入れた後に `claude plugin install launch-auth@raiki61` で入れる。
- 届く仕組みが無ければ、下の「会話を使わずに動かす」で動かす。

### pr-review-toolkit

`deep-review` の目の一部が使う。入れ方は「はじめる」の手順 2。一覧は `claude-plugins-official` の名前で足す（環境によって、既定の一覧の名前が違う）。入っていないと、ワークフローが失敗する（「動かないとき」）。

### Chrome 系のブラウザ

`design-review` が、画面を撮るのに使う。探す名前は `arsenal/scripts/cdp.ts` の `BROWSERS` にあり、どれかを `PATH` に置く。無いと、撮る所で `cdp: no Chrome-family browser` と、探した名前を出して失敗する。

## 使うときに知っておく事

- かかる時間と費用: `deep-review` は重い。記録の実測（目が 6 つのとき）では、12 回動かして 5.5〜21 分、3.8〜37 ドルだった。中央は約 14 分・約 18 ドルで、変更が大きいほど伸びる。
- 「arsenal で」を付けて頼む。付けないと、Claude Code に入っている別のレビューのスキル（`code-review`）が選ばれたことがある（[検証記録](docs/trials.md) の検証 23）。名前で呼ぶなら `/arsenal:deep-review` と打つ。
- `deep-review` が見る範囲: いまのブランチがベースブランチから分かれた所から、作業ツリーまでの差分。commit していない変更と、新しいファイルも入る。
  - ベースブランチは、Archon が、リモート `origin` の既定のブランチ（`origin` の `HEAD` の指す先。ふつうは `main`）にする。
  - そのため、`origin` があり、その `HEAD` が実在するブランチを指している必要がある。確かめ方: `git ls-remote --symref origin HEAD`。
  - 無いと、差分を集める所で止まる。`--no-worktree` と `--base` は一緒に使えないので、`--base` では替えられない。
- 書き換える物:
  - 起動スクリプトが書くのは `~/.arsenal/` の下だけ。プラグインの場所と、対象のリポジトリには書かない（[方式設計書](docs/design.md) の 3.3）。
  - ワークフローは、push、PR の作成、コメントの投稿をしない。
  - 対象のファイルを書き換えるのは、定義の `description` に、作業ツリーのファイルを書き換えると書いた物だけ。書き換えた所は commit せずに残す。取り込むかは、使う人が決める。
  - ほかのワークフローは、読むだけ。
- 読むだけでない所:
  - `deep-review` の目のうち、セキュリティの目だけは、手元の機械でコマンドを打てる。書き込みを止める囲いは無い。対象の作業ツリーが変わったら、失敗して気づく。
  - `design-review` では、UX の役が書いた操作（押す、キーを送るなど）が、渡したページの上で実際に動く。押した先の通信は止めないので、押すとデータが変わるページは渡さない。
  - `compare-world` は、ファイルは書き換えないが、外のサービスに問い合わせる。リポジトリと差分は検索する AI に渡さないが、言い直した問題と検索語、対象の依存の名前と版は外の検索のサービスに届き、出どころに挙げられた URL は使う人の機械から取りに行く。公開していないリポジトリにかけるかは、使う人が決める（守られない物と訳は、[方式設計書](docs/design.md) の 5.3）。
  - 守られない物と訳は、[方式設計書](docs/design.md) の 2.8 にある。
- 新しい版に上げる: `claude plugin update arsenal@raiki61` を打つ。自動では上がらない。
  - 上げた版で Archon の版が変わっていると、起動が `launch: version-mismatch` で止まる。出た 1 行を打って、Archon を入れ直す。
  - 前に `arsenal@arsenal`（このリポジトリを直に指す一覧）から入れたなら、`claude plugin uninstall arsenal@arsenal` で外す。両方が入っていると、同じ名前のプラグインが 2 つ読まれる。

## 動かないとき

- 起動の出力が `archon …` を打てと言う（例: `archon provider add claude`）: `archon` を、起動スクリプト（`bun <arsenal>/engine/launch/arsenal.ts`）に置き換えて打つ。`archon` を直に打つと、Archon のホーム（`~/.arsenal/archon-home/`）ではなく `~/.archon/` に入る。

- 起動が `launch: version-mismatch` か `launch: expand-failed` で止まる: [起動スクリプトの仕様](docs/specs/launch.md) の 7 章（エラーの種類）を見る。版の比べ方は 6 章、置き場の決まりは 3 章にある。版が違うときは、出た 1 行で入れ直す（「必要なもの」の Archon）。

- 起動が `Project "<名前>" is already registered at <パス>, a different clone of the same remote` で止まる:
  - Archon は、リポジトリごとに作業場所を 1 つ登録する。作業ツリー（git worktree）は、その本体が登録されているときだけ通す（[検証記録](docs/trials.md) の検証 25）。本体は、作業ツリーを作った元の clone で、`git worktree list` の 1 行目のパスである。
  - 出力が勧める `/update-project` は使わない。いまの作業ツリーへの付け替えになるため。下のコマンドで、本体へ付け替える。
  - ただし、`<パス>` が残っていて `git worktree list` に出ないときは、別の clone なので打たない。打つと、そちらから動かせなくなる。
  - 会話からは、打ってよいときは会話の AI が打つ（[スキル](skills/run-workflow/SKILL.md) の 2）。

  ```sh
  bun <arsenal>/engine/launch/arsenal.ts chat '/update-project "<名前>" <本体のパス>'
  ```

- 起動が `Credential preflight failed` で止まる: 起動スクリプトに認証が届いていない。「必要なもの」の Claude の認証を見る（訳は、[起動スクリプトの仕様](docs/specs/launch.md) の 5 章）。

- 起動した後に失敗する（AI のノードの失敗、出力の形が合わない、など）:
  - 失敗の理由は、結果の JSON には出ない。実行の記録にだけある。
  - 起動したリポジトリの中で、下のコマンドを打つと、どのノードがなぜ失敗したかが出る。`workflow logs` は、実行の記録をそのまま出す。
  - 実行の状態は `~/.arsenal/archon-home/` にある。

  ```sh
  bun <arsenal>/engine/launch/arsenal.ts workflow get <実行 ID> --verbose
  bun <arsenal>/engine/launch/arsenal.ts workflow logs <実行 ID> --format text
  ```

- 失敗の理由に `Claude plugin not installed` が出る: 「はじめる」の手順 2 の pr-review-toolkit を入れる。

- 失敗の理由に `tree-state: the working tree of the target repository changed` が出る: 目が見ている間に、対象の作業ツリー（HEAD を含む）が変わった。理由の文の直し方に従う。

- 失敗の理由が `pick-fixes:` で始まり、`is in no group`、`more than one group`、`does not exist` を含む: 指摘を束ねる AI が、指摘を落とすか、2 つのまとまりに入れるか、無い指摘を指した（[検証記録](docs/trials.md) の検証 30）。実行し直す。

- 失敗の理由が `collect:`（変更を集める所）で始まる:
  - 対象のブランチに変更が無いと、指摘 0 件ではなく失敗になる。
  - リモート `origin` が無いか、`origin` の `HEAD` が実在しないブランチを指していると、ベースブランチが決まらずに失敗する。
  - 失敗の理由の文に、直し方が続く。理由は、「起動した後に失敗する」の `workflow get --verbose` か `workflow logs` で見る。

## 動く仕組み

![頼んでから結果が返るまで。1 会話で頼む、2 arsenal が起動する、3 Archon がワークフローを動かし、ステップごとに AI が仕事をする、4 結果が会話に返る。質問で止まったら、会話で答えると続きが動く](docs/how-it-runs.svg)

- ワークフローは、名前を 1 つ指定して起動できる作業の単位である。Archon の書式で書く。
- 会話からの入口は、ワークフローと同じ名前のスキルである（例: `/arsenal:deep-review`）。会話の AI が、頼み方に合うスキルを選ぶ。
- スキルは、ワークフローの定義の説明と、共通の手順（`skills/run-workflow/SKILL.md`。スキルの一覧には出ない）から作ってある。
- スキルは、いつも、いまの作業ツリーで動かす（`--no-worktree`）。初めてのときは、Claude 用のプロバイダー（Archon が Claude を呼ぶための設定）の導入（`provider add claude`）も、スキルが打つ。
- 貯まるのは、ワークフローと、それを組み立てるステップと部品（AI に渡す文。`arsenal/materials/` の Markdown）である。

いま対応している AI のツールは、Claude Code だけである。

- ワークフローの中の AI は、Archon の Claude 用のプロバイダー（Claude Code を呼ぶ）で動く。
- レビューの目の一部は、Claude Code に同梱のスキル（`simplify`、`security-review`）と、ほかの人のプラグイン（`pr-review-toolkit`）に乗る。
- Codex など、ほかの AI のツール向けの物は、まだ無い。作りは Claude Code に縛られない方針で、方針と、Claude Code に頼る所は [方式設計書](docs/design.md) の 2.8 に、替えるときに作り直す物の一覧は [入れ替えの作業](docs/replacing.md) にある。

## 会話を使わずに動かす

端末から起動スクリプト（`engine/launch/arsenal.ts`）を直に打って動かす。`archon` は直には打たない。`<arsenal>` は、arsenal の場所である（「必要なもの」の Archon）。

初めて使う前に 1 回だけ、Claude 用のプロバイダーを入れる。

```sh
bun <arsenal>/engine/launch/arsenal.ts provider add claude
```

`deep-review` を例に、レビューする対象のリポジトリの中で、次を順に打つ。ほかのワークフローも同じ手順で動かす。足すオプション（`--input` など）と返す物は、そのワークフローの定義（`arsenal/weapons/<名前>.yaml`）の `description` にある。

1. 起動する。裏で動き、出力の JSON に実行 ID が出る。`--no-worktree` は、いまの作業ツリーをそのまま読む指定である（commit していない変更も入る）。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow run deep-review --no-worktree --detach --json
   ```

2. 終わるまで待つ。質問で止まるワークフローでは、質問で戻る。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow wait <実行 ID> --json
   ```

   質問で戻ったら、`workflow attention --json` で質問を取る。`workflow respond <実行 ID> <選択肢の ID> "<コメント>"` で答えて、もう一度待つ（どちらも起動スクリプトに続けて打つ）。

3. 結果を JSON で取る。同じ実行 ID を 2 か所に渡す（`--project-of` は、実行 ID からその実行のプロジェクトを引く指定で、付けないと失敗する）。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow result <実行 ID> --project-of <実行 ID> --json
   ```

   - まず `status` で成否を見る。成功なら `completed`、失敗なら `failed` である。終了コードでは分からない（失敗でも 0 になる）。
   - 失敗の理由は、結果の JSON には出ない（「動かないとき」）。
   - 原因ごとにまとめた指摘は `result.value.units` に、誤りと分かって外した指摘は `result.value.dropped` に入る。形は、ワークフローの定義の `returns:` が指すノードが取り込むステップの `output_format` にある。

   上の画面と同じ実行の結果の抜粋（字は短く切った）:

   ```json
   {
     "leverage": "alias-reasons-as-pipeline-policy",
     "roots": [
       {
         "key": "alias-reasons-as-pipeline-policy",
         "cause": "The change records why the alias values are what they are …",
         "units": ["aliases.yaml header: general model selection policy …", "…"]
       }
     ],
     "units": [
       {
         "label": "block",
         "cause": "The change writes a general judgment rule into the config header …",
         "fixes": [{ "kind": "zero", "how": "Delete the header bullets that state …" }],
         "findings": [{ "lens": "review", "finding": { "problem": "…" } }, "…"]
       }
     ],
     "dropped": ["…"]
   }
   ```

## 実行を再生する

終わった実行（会話から動かした物も）の中身を、流れの図の上で再生する 1 枚の HTML にできる。どのステップに何が渡り、AI が何をして、何を返したかを、時刻の順に、文を切らずに見せる。プラグインで入れただけでも動く（`dev/` の `bun install` は要らない）。

```sh
bun <arsenal>/engine/replay/replay.ts <実行 ID> > replay.tmp && mv replay.tmp replay.html
```

- 失敗すると、理由を標準エラーに出し、終了コードが 0 以外になる。上の形なら、前の `replay.html` は残る。
- 実行 ID は、起動の出力にある。
- ワークフローを動かした会話からは、「さっきの実行の再生を見せて」と頼めばよい。`~/.arsenal/replays/` に書き出して、場所を返す。別の会話から頼んで入口のスキルが選ばれるかは、確かめていない（方式設計書の「決めていない事項」）。
- HTML には、組み直した実行の記録の全部が、切らずに入る。AI に渡した文、AI の発言、答え、スクリプトの出力、サブエージェントへの頼みと返事、ツールの呼び出しの引数などである。ツールの呼び出しのどの引数が入るかは、`engine/replay/claude.ts` にある。
- ホームのパスは `~` に縮めるが、ほかの字はそのまま入る。人に渡すときは、相手を選ぶ。
- Archon の記録は、実行が終わってから既定で 14 日で消える（Archon の設定 `retention.days`）。その後は作れない。書き出した HTML は消えない。
- 何を読むかは `engine/replay/archon.ts` の頭にある。どこで止まるかは `engine/replay/timeline.ts` と `archon.ts` の頭にある。まだ再生できない実行は、[方式設計書](docs/design.md) の「決めていない事項」にある。

## 足し方

![ワークフローの組み立て。ワークフローはステップを取り込み、スクリプトを呼ぶ。ステップは部品を並べて AI に渡す。フィクスチャは、AI を呼ばずに配線を確かめる](docs/building-blocks.svg)

ワークフローを読んだり足したりするときに触るのは、次の置き場（`arsenal/` の下。上の図の点線の枠）である（構成と、そう分けた訳は、[方式設計書](docs/design.md) の「置き場と依存の向き」）。

- `arsenal/weapons/`: ワークフロー。ノードのつながりは、流れの図（`docs/flows/<名前>.svg`。AI に渡る文まで見るなら、同じ名前の `.html`）で見る。図は git に入れていないので、`bun run --cwd dev fix` で作る（[流れの図](docs/flows/README.md)）。
- `arsenal/components/`: ステップ（AI に 1 回仕事をさせる単位。Claude Code のプラグインの中身ではない）
- `arsenal/materials/`: 部品
- `arsenal/scripts/`: スクリプト（AI を呼ばない処理。例: 差分を集める）
- `arsenal/tests/`: フィクスチャ（AI を呼ばずに配線を確かめる）
- `arsenal/aliases.yaml`: モデルの別名（ステップの `model` が指す、モデルと effort（推論の強さ）の組）

`engine/`（展開、起動、組み立てのコード、検査、ひな形、流れの図と実行の再生の仕組み）は、読まなくてよい。使う人が打つ `engine/` の中のコマンドは、上の「必要なもの」「会話を使わずに動かす」「実行を再生する」に挙げた物だけである。

足す作業と下のコマンドは、arsenal の clone の中で行い、arsenal への PR にする。会話から使うプラグインとして入った写しは、書き換えない。merge は arsenal のオーナーが決める。例は、`arsenal/weapons/` の今あるワークフローを写して直すと早い。先に `bun install --cwd dev` を 1 回打つ（検査の道具が `dev/` に入る）。

1. 部品を足す。AI に渡す文を、`arsenal/materials/<種類>/<名前>.md` に Markdown で書く（種類と書き方は、[組み立ての仕様](docs/specs/prompt-assembly.md) の 4 章）。
2. ステップを足す。`bun run --cwd dev new-step step-<名前>` で、ステップ（`arsenal/components/step-<名前>.yaml`）と、そのフィクスチャ（`arsenal/tests/components/step-<名前>/assembled.stubs.yaml`）を作る。同じ AI に続きの問いを出すステップは、`--followup` を付ける（組み立ての仕様の 2 章）。
   - 人が書く所（説明の文、並べる部品、`model`、`allowed_tools`、`output_format`）だけが、`TODO` や空の値になっている。その場所の一覧は、作られた各ファイルの 1 行目のコメントにある。そこを埋める（書き方は組み立ての仕様の 2 章。埋めた例は `arsenal/components/` の今あるステップ）。
   - `output_format` を埋めたら、フィクスチャの `run:` の行（AI の答えの代わりの値）も、その形の値に直す。例: 項目が `findings` の並びなら `run: { findings: [] }`。直さないと `workflow-test` が失敗する。
   - 新しいモデルの別名が要るときは、`arsenal/aliases.yaml` に、今ある別名の行を写して足す。`workflow-test` は別名を確かめないので、足し忘れは動かすまで分からない（[検証記録](docs/trials.md) の検証 13）。
3. ワークフローを足す。`arsenal/weapons/<名前>.yaml` に、ステップを `include:` で取り込み、`with:` でつなぐ。今あるワークフローを写して直す（組み立ての仕様の 5 章）。
   - 流れの図は、`bun run --cwd dev fix` が作る（手で描かない）。
   - AI を呼ばない処理（差分を集める、合否を判定する）は、`arsenal/scripts/<名前>.ts` に書き、`script: <名前>` で呼ぶ。そのテストは、スクリプトの隣に置く（`arsenal/scripts/<名前>.test.ts`）。
   - 会話からの入口のスキル（`skills/<名前>/SKILL.md`）は、`fix` が定義から作るので、手で書かない。
   - 上の「できる事」の表と頼み方の例に、そのワークフローの行を 1 つずつ足す（手で書いている）。
4. ワークフローのフィクスチャを足す。AI の答えの代わりの値を、`arsenal/tests/weapons/<名前>/` に置く。`arsenal/tests/weapons/` の下の今の例を写して直す（書き方は、組み立ての仕様の 6 章。ステップのフィクスチャは、手順 2 で作ってある）。

書く場所と書き方が、上の手順と仕様に無いときは、[方式設計書](docs/design.md) の「設計の考え方」で決める。決められないときは、近い所に置かずに止める。

書いたら、`bun run --cwd dev fix` で流れの図を作り、新しいファイルを `git add` してから、次の 2 つを通す。arsenal の検査 `engine/lint/rules.ts` は、git が管理するファイルだけを見る。どちらも AI は呼ばない。

```sh
bun run --cwd dev check
bun run --cwd dev workflow-test  # Archon（上の「必要なもの」で入れる）が要る
```

足すときに検査が落ちたら:

- `check` が失敗する: 整形の違いだけなら、`bun run --cwd dev fix` で直る。arsenal の検査は、`error[<検査の名前>]` の行と `直し方:` の文を出すので、それに従う（Biome、`tsc`、rumdl は、それぞれの道具の形で出す）。ステップの形が型（組み立ての仕様の 2 章）と違うときは `error[step-has-the-shape]` が出て、ファイル名の後の括弧に、違うキーとその違いが出る（例: `arsenal/components/step-x.yaml（nodes.1.context: 無い）`）。

- `workflow-test` が失敗する: `✘` の行の下に、どの例のどの確かめが落ちたかが出る。`resolved-text-contains` が落ちたら、確かめた字がノードに届いていない。ステップの例なら、ステップの `with:` に部品を並べ忘れていないかを見る（並べていない部品は、検査では見つからない）。ワークフローの例なら、ワークフローの `with:` の入力の配線を見る。`failed to load` は、無いステップ、スクリプト、`returns:` の id を指している（`returns:` は、組み立ての仕様の 5 章）。

## 文書

足したり変えたりする前に、[開発ルール](docs/rules.md) を読む。文書ごとの役目は、[方式設計書](docs/design.md) の冒頭の「関連する文書」にある。

- [開発ルール](docs/rules.md)
- [方式設計書](docs/design.md)
- [用語集](docs/terms.md)
- [プロンプト組み立ての仕様](docs/specs/prompt-assembly.md)
- [起動スクリプトの仕様](docs/specs/launch.md)
- [リポジトリの設定](docs/repo-settings.md)
- [検証記録](docs/trials.md)

## ライセンス

[MIT](LICENSE)
