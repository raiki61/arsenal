# arsenal

仕事をワークフローにして AI に回させ、使うほど貯まる武器庫

![実行の再生の画面。deep-review（変更のレビュー）を、このリポジトリの変更に動かした実行を後から見ている。左に流れの図と、目（観点ごとのレビュー）ごとの進みと指摘の数、右に選んだ目の AI の発言と答え](docs/replay.png)

このリポジトリの変更を deep-review でレビューした実行を、終わった後に再生した画面（「実行を流れの図の上で見る」）。左で目ごとの進みと指摘の数を、右でその目の AI が何を言い、何を返したかを見る。

## できる事

Claude Code の会話で「arsenal で、〜して」と頼むと、次のワークフローが動き、結果が会話に返る。

| ワークフロー     | すること                                                                                                             | 返す物                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `deep-review`    | いまのブランチの変更を、いくつもの目（決まり、欠陥、簡素化、セキュリティなど）で並べて見て、指摘を原因ごとにまとめる | 原因ごとのまとまり（重さ、直し方）、その上の根、誤りと分かって外した指摘 |
| `design-review`  | 画面を撮って、デザイナーの目 3 つと初見の人の目と UX の目で講評する                                                  | 同じ問題をまとめた指摘と、直す物                                         |
| `find-removable` | 目的に要らず、丸ごと消せる所（ファイル、仕組み、節）を探す                                                           | 消せる物と、要らない根拠、消すと一緒に消える物                           |
| `simplify-loop`  | いまの変更を、直す所が無くなるまで簡素化する（作業ツリーを書き換え、commit はしない）                                | 回ごとの見つけた問題と直した物、残した問題                               |

### 例: deep-review の中と、返る物

目が並んで変更を見て、判定のステップ（judge）が指摘を原因ごとに束ねる。図は YAML から作った流れの図で、押すと大きく開く。

[![deep-review の流れの図。入口から変更を集め、目が並んで見て、judge が束ねて返す](docs/flows/deep-review.svg)](docs/flows/deep-review.svg)

返る物の抜粋（上の画面と同じ実行。字は短く切った）。束ねた原因（`units`）ごとに、重さ（`label`）、直し方（`fixes`）、元の指摘と見た目（`findings` の `lens`）が入り、その上に、いくつかの原因をまとめた根（`roots`）が入る。

```json
{
  "leverage": "alias-reasons-as-pipeline-policy",
  "roots": [
    {
      "key": "alias-reasons-as-pipeline-policy",
      "cause": "The change records why the alias values are what they are as a general selection policy …",
      "units": ["aliases.yaml header: general model/effort selection policy … contradicts docs/design.md 2.8", "…"]
    }
  ],
  "units": [
    {
      "label": "block",
      "cause": "The change writes a general judgment rule for choosing models into the config header …",
      "fixes": [{ "kind": "zero", "how": "Delete the header bullets that state the general model rule …" }],
      "findings": [{ "lens": "review", "finding": { "path": "aliases.yaml", "problem": "…" } }, { "lens": "defects", "finding": { "path": "aliases.yaml", "problem": "…" } }]
    }
  ],
  "dropped": ["…"]
}
```

## 動く仕組み

![頼んでから結果が返るまで。1 会話で頼む、2 arsenal が起動する、3 Archon がワークフローを動かし、ステップごとに AI が仕事をする、4 結果が会話に返る。質問で止まったら、会話で答えると続きが動く](docs/how-it-runs.svg)

ワークフローは、名前を 1 つ指定して起動できる作業の単位である（例: 変更をレビューして、指摘を原因ごとにまとめる）。Archon（ワークフロー実行ツール）の書式で書く。貯まるのは、ワークフローと、それを組み立てるステップと部品（AI に渡す文。`materials/` の Markdown）。

いま対応している AI のツールは、Claude Code だけである。ワークフローの中の AI は Archon の Claude 用のプロバイダー（Claude Code を呼ぶ）で動き、レビューの観点の一部は Claude Code に同梱のスキル（`simplify`、`security-review`）とほかの人の Claude Code のプラグイン（`pr-review-toolkit`）に乗り、会話からの入口も Claude Code のスキルとプラグインである。Codex などほかの AI のツール向けの物は、まだ無い。作りは Claude Code に縛られない方針で、方針と、Claude Code に頼る所の一覧は、[方式設計書](docs/design.md) の 2.8 にある。

## 必要なもの

- [bun](https://bun.sh/): 起動スクリプトと検査を動かす。版は、`.bun-version` が正本である。

- [Archon](https://github.com/coleam00/Archon): ワークフローを動かす。版は、`ARCHON_VERSION` が正本である。入れ方は、下の手順に従う。

- Claude の認証: ワークフローの中の AI は、いまは Claude Code だけに対応する（依存の範囲は、[方式設計書](docs/design.md) の 2.8）。認証は、arsenal が決めずに呼び出し元の物をそのまま使い、どの形なら起動スクリプトまで届くか（会話から打つときを含む）は、[起動スクリプトの仕様](docs/specs/launch.md) の 5 章にある。会話から認証を届ける仕組みの例に、[launch-auth@raiki61](https://github.com/raiki61/claude-plugins/tree/main/launch-auth) がある（ほかの仕組みでもよい）。使うなら、「使い方」の手順 1 の後に `claude plugin install launch-auth@raiki61` で入れる。

- pr-review-toolkit（Anthropic の公式の一覧にある、ほかの人の Claude Code のプラグイン）: `deep-review` の目の一部が使う。次の 2 行で入れる。ステップは `pr-review-toolkit@claude-plugins-official` の名前で名指しするので、一覧はこの名前で足す（環境によって、既定の一覧の名前が違う）。入っていないと、ワークフローが失敗する（下の「動かないとき」）。

  ```sh
  claude plugin marketplace add anthropics/claude-plugins-official
  claude plugin install pr-review-toolkit@claude-plugins-official
  ```

- Chrome 系のブラウザ: `design-review`（画面の見た目の講評）が、画面を撮るのに使う。探す名前は `scripts/cdp.ts` の `BROWSERS` にあり、どれかを `PATH` に置く。無いと、撮る所で `cdp: no Chrome-family browser` と、探した名前を出して失敗する。

bun、Archon、pr-review-toolkit、ブラウザは、自動では入れない。

Archon は、次の 1 行で入れる。`<arsenal>` は arsenal の場所である（clone か、プラグインの入った場所。プラグインは、Claude Code の設定フォルダ（既定は `~/.claude/`）の `plugins/cache/raiki61/arsenal/<commit の先頭 12 桁>/` に入る）。パスを探さなくても、Archon が無いか版が違うと、起動が `launch: version-mismatch` で止まり、パスを埋めたこの 1 行を出す。

```sh
bun "<arsenal>/engine/launch/install-archon.ts"
```

固定した版を取得し、SHA-256 を照合してから `~/.local/bin/archon`（Windows は `archon.exe`）に置く。照合に失敗すると、置かずに止まる。`~/.local/bin` は、`PATH` に入れておく。入れられるのは、`ARCHON_VERSION` に行のある OS と CPU だけである。ほかでは、入れずに止まる。Linux の arm64 では、AI を呼ぶ所まで確かめた。macOS と Windows で CI が確かめているのは、入れる所から答えの例（AI を呼ばない）までで、AI を呼ぶ所は確かめていない（[方式設計書](docs/design.md) の 7.1、[起動スクリプトの仕様](docs/specs/launch.md) の 9 章）。

## 使い方

arsenal は、Claude Code のプラグインとして入れて、会話から使う。arsenal を clone する必要も、対象のリポジトリに arsenal を入れる必要もない。bun は先に入れておく。Archon は、手順 1 の後に、「必要なもの」の 1 行で入れる。

1. 入れる。端末で次の 2 行を打つ。arsenal は、プラグインの一覧 [raiki61/claude-plugins](https://github.com/raiki61/claude-plugins) に載っていて、1 行目でその一覧を `raiki61` の名前で足し、2 行目で入れる。

   ```sh
   claude plugin marketplace add raiki61/claude-plugins
   claude plugin install arsenal@raiki61
   ```

2. 作業の対象のリポジトリで Claude Code の会話を開き、頼む。例: 「arsenal で、この変更をレビューして」（名前で呼ぶなら `/arsenal:deep-review`）。「arsenal で」を付けないと、Claude Code に入っている別のレビューのスキル（`code-review`）が選ばれたことがある（[検証記録](docs/trials.md) の検証 23）。レビューするのは、いまのブランチが基準のブランチ（比べる元のブランチ。Archon が、リモート `origin` の既定のブランチ（`origin` の `HEAD` の指す先。ふつうは `main`）にする）から分かれた所から、作業ツリーまでの差分である。commit していない変更と、新しいファイルも入る。そのため、`origin` があり、その `HEAD` が実在するブランチを指している必要がある（確かめ方: `git ls-remote --symref origin HEAD`）。無いと、差分を集める所で止まる（`--no-worktree` と `--base` は一緒に使えないので、`--base` では替えられない）。レビューは、目を 7 つ並べるワークフローで動くので重い。記録の実測（目が 6 つのとき）では、このワークフローを 12 回動かして 5.5〜21 分、3.8〜37 ドル（中央は約 14 分・約 18 ドル）で、変更が大きいほど伸びる。

会話からの入口は、ワークフローと同じ名前のスキルである（例: `/arsenal:deep-review`）。会話で頼むと、頼み方に合うスキルを会話の AI が選ぶ。名前を打って呼んでもよい。どのスキルも、ワークフローの定義の説明と、共通の手順（`skills/run-workflow/SKILL.md`。スキルの一覧には出ない）から作ってある。会話から使うには、会話から打つコマンドに認証が届く必要がある。環境変数 `CLAUDE_CODE_OAUTH_TOKEN` だけの認証は、届かない。届く形は、[起動スクリプトの仕様](docs/specs/launch.md) の 5 章にある。届く仕組みが無ければ、下の「会話を使わずに動かす」で動かす。初めて使うときは、Claude 用のプロバイダー（Archon が Claude を呼ぶための設定）の導入（`provider add claude`）も、スキルが打つ。スキルは、起動した後、終わりを裏で待つ（Claude Code の Bash のツールの裏の実行）。待つ間も、同じ会話でほかの事を頼め、終わるか質問で止まると、会話の AI が結果か質問を返す。

新しい版に上げるときは、`claude plugin update arsenal@raiki61` を打つ。自動では上がらない。前に、このリポジトリを直に指す一覧から入れた（`arsenal@arsenal`）なら、`claude plugin uninstall arsenal@arsenal` で外す（両方が入っていると、同じ名前のプラグインが 2 つ読まれる）。上げた版で `ARCHON_VERSION` が変わっていれば、起動が `launch: version-mismatch` で止まり、「必要なもの」の入れる 1 行にパスを埋めた物を出すので、それを打って Archon を入れ直す。

起動スクリプトが書くのは `~/.arsenal/` の下だけで、プラグインの場所と対象のリポジトリには書かない（[方式設計書](docs/design.md) の 3.3）。スキルは、いつも、いまの作業ツリーで動かす（`--no-worktree`）。ワークフローは、push、PR の作成、コメントの投稿をしない。対象のリポジトリのファイルを書き換えるのは、定義の `description` で、作業ツリーのファイルを書き換えると書いた物だけで、書き換えた所は commit せずに作業ツリーに残す（何を見てから取り込むかは、使う人が決める）。ほかのワークフローは、読むだけである。ただし、変更をレビューするワークフロー（`deep-review`）が並べる 6 つの目（観点ごとのレビュー）のうち、セキュリティの目だけは、コマンドを実行する道具を持ち、手元の機械でコマンドを打てる。書き込みを止める囲いは無く、対象の作業ツリーが変わったら失敗して気づく形である（守られない物と訳は、[方式設計書](docs/design.md) の 2.8）。また、`design-review` では、UX の役が書いた操作（押す、キーを送るなど）が、渡したページ（ファイルでも URL でも）の上で実際に動く。押した先の通信は止めないので、押すとデータが変わるページは渡さない（守られない物と訳は、[方式設計書](docs/design.md) の 2.8）。

### 会話を使わずに動かす

Claude Code の会話を通さず、端末から起動スクリプトを直接打って動かす。

ワークフローは、起動スクリプト（`engine/launch/arsenal.ts`）を通して動かす。`archon` を直接は打たない。以下の `<arsenal>` は、arsenal の場所のパスである（clone か、プラグインの入った場所。「必要なもの」を参照）。

初めて使う前に 1 回だけ、Claude 用のプロバイダーを入れる。

```sh
bun <arsenal>/engine/launch/arsenal.ts provider add claude
```

例として、いまのブランチの変更をレビューして、指摘を原因ごとにまとめる（`deep-review`。かかる時間と費用は、上の手順 2）。レビューする対象のリポジトリの中で、次を順に打つ。

1. 起動する。裏で動かし、出力の JSON から実行 ID を取る。`--no-worktree` は、いまの作業ツリーをそのまま読む指定である（「その場」で動かす。commit していない変更も入る）。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow run deep-review --no-worktree --detach --json
   ```

2. 終わるまで待つ。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow wait <実行 ID> --json
   ```

   質問で止まるワークフローでは、このコマンドが質問で戻る。`workflow attention --json` で質問を取り、`workflow respond <実行 ID> <選択肢の ID> "<コメント>"` で回答して、もう一度待つ（どちらも起動スクリプトに続けて打つ）。

3. 結果を JSON で取る。まず `status` で成否を見る。成功なら `completed`、失敗なら `failed` である（終了コードでは分からない。失敗でも 0 になる）。失敗の理由は、結果の JSON には出ない（下の「動かないとき」）。原因ごとにまとめた指摘は `result.value.units` の配列に、誤りと分かって外した指摘は `result.value.dropped` に入る（形は、ワークフローの定義の `returns:` が指すノードが取り込むステップの `output_format`）。ほかのワークフローも同じ手順で動かす。足すオプション（`--input` など）と、返す物は、そのワークフローの定義（`weapons/<名前>.yaml`）の `description` にある。`--project-of` は、実行 ID からその実行のプロジェクトを引く指定で、付けないと失敗する。そのため、同じ実行 ID を 2 か所に渡す。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow result <実行 ID> --project-of <実行 ID> --json
   ```

### 実行を流れの図の上で見る

終わった実行（会話から動かした物も）の中身を、流れの図の上で再生する 1 枚の HTML にできる。どのステップに何が渡り、AI が何をして、何を返したかを、時刻の順に、文を切らずに見せる。プラグインで入れただけでも動く（`dev/` の `bun install` は要らない）。

```sh
bun <arsenal>/engine/replay/replay.ts <実行 ID> > replay.tmp && mv replay.tmp replay.html
```

- 失敗すると、理由を標準エラーに出して、終了コードが 0 以外になる（上の形なら、前の `replay.html` は残る）。実行 ID は、上の手順 1 の起動の出力にある。ワークフローを動かした会話からは、「さっきの実行の再生を見せて」と頼めば、`~/.arsenal/replays/` に書き出して場所を返す（別の会話から頼んで入口のスキルが選ばれるかは、確かめていない。方式設計書の「決めていない事項」）。
- HTML には、組み直した実行の記録の全部（AI に渡した文、AI の発言、答え、スクリプトの出力、サブエージェントへの頼みと返事、ツールの呼び出しの引数など。ツールの呼び出しのどの引数が入るかは、`engine/replay/claude.ts` にある）が、切らずに入る。ホームのパスは `~` に縮めるが、ほかの字はそのままなので、人に渡すときは相手を選ぶ。
- Archon の記録は、実行が終わってから既定で 14 日で消える（Archon の設定 `retention.days`）ので、その後は作れない。書き出した HTML は消えない。
- 何を読むかは `engine/replay/archon.ts` の頭に、どこで止まるかは `engine/replay/timeline.ts` と `archon.ts` の頭に、まだ再生できない実行は [方式設計書](docs/design.md) の「決めていない事項」にある。

## 足し方

![ワークフローの組み立て。ワークフローはステップを取り込み、スクリプトを呼ぶ。ステップは部品を並べて AI に渡す。答えの例は、AI を呼ばずに配線を確かめる](docs/building-blocks.svg)

ワークフローを読んだり足したりするときに触るのは、次の置き場である（構成と、そう分けた訳は、[方式設計書](docs/design.md) の「置き場と依存の向き」）。

- `weapons/`: ワークフロー（ノードのつながりは、`bun run --cwd dev fix` で作る流れの図（`docs/flows/<名前>.svg`。AI に渡る文まで見るなら、同じ名前の `.html`）で見る。作り方は [流れの図](docs/flows/README.md)）
- `components/`: ステップ（AI に 1 回仕事をさせる単位。Claude Code のプラグインの中身ではない）
- `materials/`: 部品
- `scripts/`: スクリプト（AI を呼ばない処理。例: 差分を集める）
- `tests/`: 答えの例（AI を呼ばずに配線を確かめる）
- `aliases.yaml`: モデルの別名（ステップの `model` が指す、モデルと effort（推論の強さ）の組）

`engine/`（展開、起動、つなぐコード、検査、ひな形、流れの図と実行の再生の仕組み）は、読まなくてよい。使う人が打つ `engine/` の中のコマンドは、下の「必要なもの」と「使い方」に挙げた物だけである。

ワークフローを足すときに書くのは、次の置き場（答えの例を含む）である。例は、`weapons/` の今あるワークフローを写して直すと早い。ノードのつながりは、そのワークフローの流れの図（`docs/flows/<名前>.svg`。git に入れていないので、下の `fix` で作る）で見る。足す作業と下のコマンドは、arsenal の clone の中で行い、arsenal への PR にする（会話から使うプラグインとして入った写しは、書き換えない。merge は arsenal のオーナーが決める）。先に `bun install --cwd dev` を 1 回打つ（検査の道具が `dev/` に入る）。

1. 部品を足す。AI に渡す文を、`materials/<種類>/<名前>.md` に Markdown で書く（種類と書き方は、[組み立ての仕様](docs/specs/prompt-assembly.md) の 4 章）。
2. ステップを足す。AI に 1 回仕事をさせる単位（`components/step-<名前>.yaml`）と、その答えの例（`tests/components/step-<名前>/assembled.stubs.yaml`）を、`bun run --cwd dev new-step step-<名前>` で作る（同じ AI に続きの問いを出すステップは、`--followup` を付ける。組み立ての仕様の 2 章）。形は決まっているので、人が書く所（説明の文、並べる部品、`model`、`allowed_tools`、`output_format`）だけが `TODO` や空の値になっていて、その場所の一覧は、作られた各ファイルの 1 行目のコメントにある。そこを埋める（書き方は組み立ての仕様の 2 章。埋めた例は `components/` の今あるステップ）。`output_format` を埋めたら、答えの例（`assembled.stubs.yaml`）の `run:` の行（AI の答えの代わりの値）も、`output_format` に書いた項目の形の値に直す（例: 項目が `findings` の並びなら `run: { findings: [] }`。直さないと `workflow-test` が失敗する）。新しいモデルの別名が要るときは、`aliases.yaml` に、今ある別名の行を写して足す（`workflow-test` は別名を確かめないので、足し忘れは動かすまで分からない。[検証記録](docs/trials.md) の検証 13）。
3. ワークフローを足す。`weapons/<名前>.yaml` に、ステップを `include:` で取り込み、`with:` でつなぐ。今あるワークフローを写して直す（組み立ての仕様の 5 章）。流れの図は、`bun run --cwd dev fix` が作る（手で描かない）。AI を呼ばない処理（差分を集める、合否を判定する）は、`scripts/<名前>.ts` に書き、`script: <名前>` で呼ぶ。そのテストは、スクリプトの隣に置く（`scripts/<名前>.test.ts`）。会話からの入口のスキル（`skills/<名前>/SKILL.md`）は、下の `fix` が定義から作るので、手で書かない。上の「できる事」の表に、そのワークフローの行を 1 つ足す（表は手で書いている）。
4. ワークフローの答えの例を足す。AI の答えの代わりの値を、`tests/weapons/<名前>/` に置く。`tests/weapons/` の下の今の例を写して直す（書き方は、組み立ての仕様の 6 章。ステップの答えの例は、手順 2 で作ってある）。

書く場所と書き方が、上の手順と仕様に無いときは、[方式設計書](docs/design.md) の「設計の考え方」で決める。決められないときは、近い所に置かずに止める。

書いたら、`bun run --cwd dev fix` で流れの図を作り、新しいファイルを `git add` してから、次の 2 つを通す（arsenal の検査 `engine/lint/rules.ts` は、git が管理するファイルだけを見る）。AI は呼ばない。

```sh
bun run --cwd dev check
bun run --cwd dev workflow-test  # Archon（上の「必要なもの」で入れる）が要る
```

## 動かないとき

- `check` が失敗する: 整形の違いだけなら、`bun run --cwd dev fix` で直る。arsenal の検査は、`error[<検査の名前>]` の行と `直し方:` の文を出すので、それに従う（Biome、`tsc`、rumdl は、それぞれの道具の形で出す）。ステップの形が型（組み立ての仕様の 2 章）と違うときは `error[step-has-the-shape]` が出て、ファイル名の後の括弧に、違うキーとその違いが出る（例: `components/step-x.yaml（nodes.1.context: 無い）`）。

- `workflow-test` が失敗する: `✘` の行の下に、どの例のどの確かめが落ちたかが出る。`resolved-text-contains` が落ちたら、確かめた字がノードに届いていない。ステップの例なら、ステップの `with:` に部品を並べ忘れていないかを見る（並べていない部品は、検査では見つからない）。ワークフローの例なら、ワークフローの `with:` の入力の配線を見る。`failed to load` は、無いステップ、スクリプト、`returns:` の id を指している（`returns:` は、組み立ての仕様の 5 章）。

- 起動の出力が `archon …` を打てと言う（例: `archon provider add claude`）: `archon` を、起動スクリプト（`bun <arsenal>/engine/launch/arsenal.ts`）に置き換えて打つ。`archon` を直に打つと、専用フォルダ（`~/.arsenal/archon-home/`）ではなく `~/.archon/` に入る。

- 起動が `launch: version-mismatch` か `launch: expand-failed` で止まる: [起動スクリプトの仕様](docs/specs/launch.md) の 7 章（エラーの種類）を見る。版の比べ方は 6 章、置き場の決まりは 3 章にある。版が違うときは、出た 1 行で入れ直す（「必要なもの」）。

- 起動が `Project "<名前>" is already registered at <パス>, a different clone of the same remote` で止まる: Archon は、リポジトリごとに作業場所を 1 つ登録し、作業ツリー（git worktree）は、その本体（作業ツリーを作った元の clone。`git worktree list` の 1 行目のパス）が登録されているときだけ通す（[検証記録](docs/trials.md) の検証 25）。出力が勧める `/update-project` は、いまの作業ツリーへの付け替えなので使わず、下のコマンドで本体へ付け替える。ただし、`<パス>` が残っていて `git worktree list` に出ないときは別の clone なので、打たない（打つと、そちらから動かせなくなる）。会話からは、打ってよいときは会話の AI が打つ（[スキル](skills/run-workflow/SKILL.md) の 2）。

  ```sh
  bun <arsenal>/engine/launch/arsenal.ts chat '/update-project "<名前>" <本体のパス>'
  ```

- 起動が `Credential preflight failed` で止まる: 起動スクリプトに認証が届いていない。会話から打ったときは、「使い方」の、会話から使うときの認証の段落を見る（訳は、[起動スクリプトの仕様](docs/specs/launch.md) の 5 章）。

- 起動した後に失敗する（AI のノードの失敗、出力の形が合わない、など）: 失敗の理由は、結果の JSON には出ず、実行の記録にだけある。起動したリポジトリの中で、下のコマンドで、どのノードがなぜ失敗したかを見る。`workflow logs` は、実行の記録をそのまま出す。実行の状態は `~/.arsenal/archon-home/` にある。

  ```sh
  bun <arsenal>/engine/launch/arsenal.ts workflow get <実行 ID> --verbose
  bun <arsenal>/engine/launch/arsenal.ts workflow logs <実行 ID> --format text
  ```

- 失敗の理由に `Claude plugin not installed` が出る: 「必要なもの」の pr-review-toolkit を入れる。

- 失敗の理由に `tree-state: the working tree of the target repository changed` が出る: 目が見ている間に、対象の作業ツリー（HEAD を含む）が変わった。理由の文の直し方に従う。

- 失敗の理由が `pick-fixes:` で始まり、`is in no group`、`more than one group`、`does not exist` を含む: 指摘を束ねる AI が、指摘を落とすか、2 つのまとまりに入れるか、無い指摘を指した（[検証記録](docs/trials.md) の検証 30）。実行し直す。

- 失敗の理由が `collect:`（変更を集める所）で始まる: 対象のブランチに変更が無いと、指摘 0 件ではなく失敗になる。リモート `origin` が無いか、`origin` の `HEAD` が実在しないブランチを指していると、基準のブランチが決まらずに失敗する。失敗の理由の文に、直し方が続く。理由は、「起動した後に失敗する」の `workflow get --verbose` か `workflow logs` で見る。

## 文書

足したり変えたりする前に、[開発ルール](docs/rules.md) を読む。文書ごとの役目は、[方式設計書](docs/design.md) の冒頭の「関連する文書」にある。

- [開発ルール](docs/rules.md)
- [方式設計書](docs/design.md)
- [プロンプト組み立ての仕様](docs/specs/prompt-assembly.md)
- [起動スクリプトの仕様](docs/specs/launch.md)
- [リポジトリの設定](docs/repo-settings.md)
- [検証記録](docs/trials.md)

## ライセンス

[MIT](LICENSE)
