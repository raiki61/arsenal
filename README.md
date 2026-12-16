# arsenal

仕事をワークフローにして AI に回させ、使うほど貯まる武器庫

Claude Code の会話で「arsenal で、〜して」と頼むと、決まった手順（ワークフロー）で AI が作業し、結果を会話に返す。

貯まる物の芯は、AI に何に目を向けさせるかを書いた観点で、`arsenal/prompts/core/` に置く。動かすモデルと道具に合わせる文は `arsenal/prompts/adapters/` に分けてあり、モデルや道具を替えたら書き直す側である。

![実行の再生の画面。deep-review を、arsenal 自身の変更に動かした実行を、後から途中まで進めた所。左上に流れの図、左下にステップごとの状態、右に選んだステップの AI に渡った文と発言、下に時間軸](docs/replay.png)

上は、arsenal 自身の変更を `deep-review` でレビューした実行を、終わった後に再生した画面である。どのステップが動いているかが流れの図の上で分かり、右に、そのステップの AI に渡った文と、AI の発言が時刻の順に並ぶ（「[実行を再生する](#実行を再生する)」）。

## できる事

Claude Code の会話で、「arsenal で、この変更をレビューして」のように頼む。変更のレビューなど、決まった手順の作業を頼める。

ワークフローの一覧は `arsenal/weapons/` にあり、それぞれの頼み方、返る物、読むだけか書き換えるかは、定義（`arsenal/weapons/<名前>.yaml`）の `description` にある。会話からの入口のスキル（`skills/<名前>/SKILL.md`）は、この全文を本文に写して作る。Claude Code の会話で `/arsenal:` と打つと、候補に出る。

## はじめる

前に要る物: [bun](https://bun.sh/) と、ログインした Claude Code。ほかに要る物は「[必要なもの](#必要なもの)」にある。

1. arsenal を入れる。端末で次の 2 行を打つ。1 行目でプラグインの一覧 [raiki61/claude-plugins](https://github.com/raiki61/claude-plugins) を足し、2 行目で入れる。

   ```sh
   claude plugin marketplace add raiki61/claude-plugins
   claude plugin install arsenal@raiki61
   ```

2. `deep-review` が使う pr-review-toolkit（Anthropic の公式の一覧にあるプラグイン）を入れる。ステップがこの名前で指すので、一覧も `claude-plugins-official` の名前のまま足す（環境によって、既定の一覧の名前が違う）。

   ```sh
   claude plugin marketplace add anthropics/claude-plugins-official
   claude plugin install pr-review-toolkit@claude-plugins-official
   ```

3. レビューしたいリポジトリで Claude Code の会話を開き、「arsenal で、この変更をレビューして」と頼む。
   - 初めては、ワークフローを動かす道具 Archon が無いので、`launch: version-mismatch` で止まる（決まった動きである）。出力に、Archon を入れる 1 行が出るので、端末でそのまま打ってから、もう一度頼む。先に入れておくなら、「[必要なもの](#必要なもの)」の Archon の 1 行を打つ。
   - Archon の初めの設定（Claude 用のプロバイダーの導入）は、会話の AI が打つ。
   - 起動すると、会話の AI が裏で終わりを待つ。待つ間も、同じ会話でほかの事を頼める。
   - 終わると、結果が会話に返る。

`Credential preflight failed` で止まったら、起動スクリプトに Claude の認証が届いていない。会話から認証を届ける仕組みを入れるか、端末から動かす（「[必要なもの](#必要なもの)」の Claude の認証）。

ワークフローに渡す物（見る画面、撮る場面、見る範囲、変更の目的など）は、会話の AI が、足りなければ聞く。

### 返る物の例

![deep-review の中と、返る物。変更を、目（観点ごとのレビュー）が並んで見る。判定が、指摘を実物で確かめて原因ごとに束ねる。返るのは、原因ごとのまとまり（重さ、直し方、元の指摘）、その上の根、誤りと分かって外した指摘](docs/review-result.svg)

根は、いくつかのまとまりに共通する元の原因である。`deep-review` は、図の 3 つ（まとまり、根、外した指摘）より先に、変更の苦しい所（指摘が集まる所）と、まとまりが変更の大きさの割に多いか（多ければ、その訳）を返す。返る形の正本は、`arsenal/components/step-judge.yaml` の `output_format` である。

## 必要なもの

どれも、自動では入れない。

| 物                  | 要る時          | 版の正本         |
| ------------------- | --------------- | ---------------- |
| bun                 | いつも          | `.bun-version`   |
| Archon              | いつも          | `ARCHON_VERSION` |
| Claude の認証       | いつも          | —                |
| pr-review-toolkit   | `deep-review`   | —                |
| Chrome 系のブラウザ | `design-review` | —                |

### Archon

Archon（ワークフロー実行ツール）は、次の 1 行で入れる。固定した版を取り、SHA-256 を照合して `~/.local/bin/archon` に置く（`~/.local/bin` は `PATH` に入れておく）。

```sh
bun "<arsenal>/engine/launch/install-archon.ts"
```

- `<arsenal>` は arsenal の場所である。プラグインは、Claude Code の設定フォルダ（既定は `~/.claude/`）の `plugins/cache/raiki61/arsenal/<commit の先頭 12 桁>/` に入る。探さなくても、Archon が無いか版が違えば、起動がパスを埋めたこの 1 行を出す。
- 入れられる OS と CPU、失敗したときの動きは、[起動スクリプトの仕様の 6 章](docs/specs/launch.md#6-版の確認)にある。
- AI を呼ぶ所まで確かめたのは、Linux の arm64 だけである。macOS と Windows は、CI がフィクスチャ（AI を呼ばない）まで確かめている（[起動スクリプトの仕様の 9 章](docs/specs/launch.md#9-決めていない事項)）。

### Claude の認証

arsenal は認証を決めず、呼び出し元の物をそのまま使う。ワークフローの中の AI は、Claude Code だけに対応する。

- 環境変数 `CLAUDE_CODE_OAUTH_TOKEN` だけの認証は、会話から打つコマンドに届かない。普通のログイン（`claude` でログインした状態）で会話から届くかは、確かめていない。
- 会話から認証を届ける仕組みの例に、[launch-auth@raiki61](https://github.com/raiki61/claude-plugins/tree/main/launch-auth) がある（`claude plugin install launch-auth@raiki61`。ほかの仕組みでもよい）。無ければ、「[会話を使わずに動かす](#会話を使わずに動かす)」で動かす。
- どの形なら届くかは、[起動スクリプトの仕様の 5 章](docs/specs/launch.md#5-認証)にある。

### pr-review-toolkit と、ブラウザ

- pr-review-toolkit は、`deep-review` の目の一部が使う。入れ方は「[はじめる](#はじめる)」の手順 2。入っていないと、ワークフローが失敗する。
- Chrome 系のブラウザは、`design-review` が画面を撮るのに使う。`arsenal/scripts/cdp.ts` の `BROWSERS` に挙げた名前のどれかを `PATH` に置く。無いと、`cdp: no Chrome-family browser` で失敗する。

## 使うときに知っておく事

- かかる時間と費用: `deep-review` は重い。2026-12-11 に数えた手元の記録（目が 7 つの、完了した 20 回）では、6.5〜32 分、6〜43 ドルで、中央は約 15 分・約 18 ドルだった。変更が大きいほど伸びる。この数は、初見の読みをまとめる目と読み役 2 人、慣習の目を足す前の物で、その分（読み役は、2026-12-16 の小さな試しで 1 回 1〜2 分・約 0.3 ドル。ほかの 2 つは測っていない）は入っていない。
- 「arsenal で」を付けて頼む。付けないと、Claude Code に入っている別のレビューのスキル（`code-review`）が選ばれたことがある（[検証記録](docs/trials.md) の検証 23）。名前で呼ぶなら `/arsenal:deep-review` と打つ。
- 変更を見るワークフロー（`deep-review` など）が見るのは、いまのブランチがベースブランチから分かれた所から、作業ツリーまでの差分である（commit していない変更と新しいファイルも入る）。
  - main に入った文書や今ある仕組みのように、変更の無い物を見せたいときは、見せるファイルかフォルダを頼みに書く（「arsenal で、docs/design.md をレビューして」）。指定した物の今の中身を、丸ごと足した変更として見せる。git が無視するファイルと、作業ツリーから消したファイルは入らず、中身の読めないファイル（画像など）は 1 行になる。大きさの上限は無いので、範囲は絞って頼む。`simplify-loop` は、回ごとに指定した物の今の中身を読み直すので、2 回目からは、指定した物については前の回の直しの後の中身を見る。指定の外のファイルを直したときは、回ごとの検査は通すが、後の回では見直さない。
  - ベースブランチは、リモート `origin` の既定のブランチ（`origin` の `HEAD` の指す先）になる。`origin` が無いか、`HEAD` が実在しないブランチを指していると、差分を集める所で止まる。確かめ方: `git ls-remote --symref origin HEAD`。
- 書き換える物:
  - 起動スクリプトが書くのは `~/.arsenal/` の下だけである。ワークフローは、push、PR の作成、コメントの投稿をしない。
  - 対象のファイルを書き換えるのは、定義の `description` に書き換えると書いた物だけで、commit せずに残す。取り込むかは、使う人が決める。
- 読むだけでない所（守られない物、外へ出る物の一覧と訳は、[方式設計書の 8.2](docs/design.md#82-書き込みとコマンドの守り) と、`design-review`、`compare-world`、`compare-world` が呼ぶ `map-field` の各定義〔[`arsenal/weapons/design-review.yaml`](arsenal/weapons/design-review.yaml)、[`arsenal/weapons/compare-world.yaml`](arsenal/weapons/compare-world.yaml)、[`arsenal/weapons/map-field.yaml`](arsenal/weapons/map-field.yaml)〕の頭）:
  - `deep-review` のセキュリティの目は、手元の機械でコマンドを打てる。書き込みを止める囲いは無く、対象の作業ツリーが変わったら失敗して気づく。
  - `design-review` では、UX の役が書いた操作（押す、キーを送るなど）が、渡したページの上で実際に動く。ページの通信は止めないので、押すとデータが変わるページは渡さない。信用できないページは、中の字が AI を操り、手元のファイルを読ませてページから外へ送らせうるので、渡すかは使う人が決める。
  - `compare-world` は、外のサービスに問い合わせる。リポジトリと差分は渡さないが、変更が作る仕組みを言い直した一般の問題と、その問題がどの分野の話かを言う 1 文（分野ごとに地図を作るワークフロー `map-field` に渡り、`map-field` の Web 検索の語に入る）と、対象の依存の名前と版は届く。公開していないリポジトリにかけるかは、使う人が決める。
- arsenal の版を上げる: `claude plugin update arsenal@raiki61` を打つ（自動では上がらない）。Archon の版が変わっていれば、起動が `launch: version-mismatch` で止まるので、出た 1 行で入れ直す。入れ直した後の起動が `archon provider add` を打てと言ったら、Claude 用のプロバイダーを入れ直す（「[動かないとき](#動かないとき)」の 1 つ目）。前に `arsenal@arsenal`（このリポジトリを直に指す一覧）から入れたなら、`claude plugin uninstall arsenal@arsenal` で外す（両方あると、同じ名前のプラグインが 2 つ読まれる）。

## 動かないとき

まず、出力の文を読む。理由の後に直し方が続いていれば、それに従う。

- 起動の出力が `archon …` を打てと言う（例: `archon provider add claude`）: `archon` を、起動スクリプト（`bun <arsenal>/engine/launch/arsenal.ts`）に置き換えて打つ。直に打つと、Archon のホーム（`~/.arsenal/archon-home/`）ではなく `~/.archon/` に入る。

- `launch: version-mismatch` か `launch: expand-failed` で止まる: 版が違うなら、出た 1 行で入れ直す。入っている Archon のほうが新しいと言われたら、入れ直さず、新しい arsenal の写しを使う（会話なら、プラグインを読み直す）。ほかは、[起動スクリプトの仕様の 7 章](docs/specs/launch.md#7-エラー)（エラーの種類）。

- `Credential preflight failed` で止まる: 起動スクリプトに認証が届いていない（「[必要なもの](#必要なもの)」の Claude の認証）。

- `Project "<名前>" is already registered at <パス>, a different clone of the same remote` で止まる:
  - Archon は、リポジトリごとに作業場所を 1 つ登録し、作業ツリー（git worktree）は、その本体が登録されているときだけ通す（[検証記録](docs/trials.md) の検証 25）。本体は、`git worktree list` の 1 行目のパスである。
  - 出力が勧める `/update-project` は、いまの作業ツリーへの付け替えになるので使わない。下のコマンドで、本体へ付け替える。
  - ただし、`<パス>` が残っていて `git worktree list` に出ないときは、別の clone なので打たない。打つと、そちらから動かせなくなる。
  - 会話から動かしたときは、打ってよい場合だけ、会話の AI が問わずに打つ（[スキル](skills/run-workflow/SKILL.md) の 2）。

  ```sh
  bun <arsenal>/engine/launch/arsenal.ts chat '/update-project "<名前>" <本体のパス>'
  ```

- 起動した後に失敗する: 失敗の理由は、結果の JSON には出ず、実行の記録にだけある。起動したリポジトリの中で、次を打つと、どのノードがなぜ失敗したかが出る（`workflow logs` は記録をそのまま出す）。

  ```sh
  bun <arsenal>/engine/launch/arsenal.ts workflow get <実行 ID> --verbose
  bun <arsenal>/engine/launch/arsenal.ts workflow logs <実行 ID> --format text
  ```

  理由ごとの直し方:
  - `Claude plugin not installed`: 「[はじめる](#はじめる)」の手順 2 の pr-review-toolkit を入れる。
  - `collect:` で始まる: 対象のブランチに変更が無い（指摘 0 件ではなく失敗になる）か、`origin` の `HEAD` が決まらない（「[使うときに知っておく事](#使うときに知っておく事)」）か、追跡していない入れ子のリポジトリ（フォルダ）がある。変更の無い物を見せるときは、見せるファイルかフォルダを頼みに書く。
  - `pick-change:` で始まる: 見せるファイルかフォルダとして渡したパスに、ファイルが無い（無い、git が無視する物だけ、パスが空白だけ）か、リポジトリの外を指しているか、差分にできない物（入れ子のリポジトリのフォルダ、差分が空の物）がある。パスは、リポジトリの根からの字のままの形で渡す（`*` などは使えない）。
  - `tree-state:` で始まる: 目が見ている間に、対象の作業ツリー（HEAD を含む）が変わった。
  - `pick-fixes:` で始まる: 指摘を束ねる AI が、指摘を落とすか、2 つのまとまりに入れるか、無い指摘を指した（検証 30）。実行し直す。

## 動く仕組み

![頼んでから結果が返るまで。1 会話で頼む、2 arsenal が起動する、3 Archon がワークフローを動かし、ステップごとに AI が仕事をする、4 結果が会話に返る](docs/how-it-runs.svg)

- 会話からの入口は、ワークフローと同じ名前のスキル（例: `/arsenal:deep-review`）である。ほかのワークフローが呼ぶ部品だけのワークフローには、入口が無い（どれが当たるかは、入口のスキルを作るコード `engine/entry/entry.ts` の頭）。会話の AI が、頼み方に合うスキルを選び、いつも、いまの作業ツリーで動かす（`--no-worktree`）。
- スキルは、起動スクリプト（`engine/launch/arsenal.ts`）を通して Archon を動かす。起動スクリプトは、呼び出し元の Claude Code の設定がワークフローの中の AI に入らないようにする、ただ 1 つの入口である（[起動スクリプトの仕様](docs/specs/launch.md)）。
- 貯まるのは、ワークフローと、それを組み立てるステップと部品（AI に渡す文）である（「[足し方](#足し方)」）。
- 対応している AI のツールは、Claude Code だけである。レビューの目の一部は、Claude Code に同梱のスキル（`simplify`、`security-review`）と pr-review-toolkit に乗る。作りは Claude Code に縛られない方針で、頼る所は [方式設計書の 8.4](docs/design.md#84-ai-のツールに縛られない作り) に、替えるときの作業は [入れ替えの作業](docs/replacing.md) にある。

## 会話を使わずに動かす

端末から起動スクリプトを直に打つ（`archon` は直には打たない）。`<arsenal>` は arsenal の場所である（「[必要なもの](#必要なもの)」の Archon）。初めて使う前に 1 回だけ、Claude 用のプロバイダー（Archon が Claude を呼ぶための設定）を入れる。

```sh
bun <arsenal>/engine/launch/arsenal.ts provider add claude
```

対象のリポジトリの中で、次を順に打つ。足すオプション（`--input` など）と返す物は、そのワークフローの定義（`arsenal/weapons/<名前>.yaml`）の `description` にある。

1. 起動する。裏で動き、出力の JSON に実行 ID が出る。`--no-worktree` は、いまの作業ツリーをそのまま読む指定である。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow run deep-review --no-worktree --detach --json
   ```

2. 実行が終わるか、人の手が要る状態になるまで待つ。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow wait <実行 ID> --json
   ```

3. 結果を JSON で取る。同じ実行 ID を 2 か所に渡す（`--project-of` を付けないと失敗する）。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow result <実行 ID> --project-of <実行 ID> --json
   ```

   - 成否は `status` で見る（成功は `completed`、失敗は `failed`）。終了コードは、失敗でも 0 になる。失敗の理由は「[動かないとき](#動かないとき)」の「起動した後に失敗する」で見る。
   - ワークフローが返した値は、`result.value` にある。形は、定義の `returns:` が指すノードの `output_format` にある。

## 実行を再生する

終わった実行（会話から動かした物も）を、流れの図の上で再生する 1 枚の HTML にする。プラグインで入れただけでも動く。実行 ID は、起動の出力にある。

```sh
bun <arsenal>/engine/replay/replay.ts <実行 ID> > replay.tmp && mv replay.tmp replay.html
```

- ワークフローを動かした会話からは、「さっきの実行の再生を見せて」と頼めばよい。`~/.arsenal/replays/` に書き出して、場所を返す。
- HTML には、AI に渡した文、AI の発言、ツールの呼び出しの引数などが、切らずに入る。ホームのパスは `~` に縮めるが、ほかの字はそのまま入るので、人に渡すときは相手を選ぶ。
- Archon の記録は、実行が終わってから既定で 14 日で消え、その後は作れない。書き出した HTML は消えない。
- 何を読み、どこで止まるかは `engine/replay/` の各ファイルの頭に、再生できない実行は [方式設計書の「決めていない事項」](docs/design.md#決めていない事項)にある。

## 足し方

![ワークフローの組み立て。ワークフローはステップを取り込み、スクリプトを呼ぶ。ステップは部品を並べて AI に渡す。フィクスチャは、AI を呼ばずに配線を確かめる](docs/building-blocks.svg)

足すときに触るのは、`arsenal/` の下の置き場である（上の図の点線の枠）。中のフォルダごとに何を置くかと、分けた訳は、[方式設計書の「置き場と依存の向き」](docs/design.md#5-置き場と依存の向き) にある。`engine/`（展開、起動、組み立て、検査、図と再生の仕組み）は読まなくてよい。

足す作業は、arsenal の clone の中で行い、arsenal への PR にする（プラグインとして入った写しは書き換えない。merge は arsenal のオーナーが決める）。先に [開発ルール](docs/rules.md) を読み、`bun install --cwd dev` を 1 回打つ。すでにあるワークフローとステップを写して直すと早い。書き方の決まりは [組み立ての仕様](docs/specs/prompt-assembly.md) にある。

1. 部品を足す: `arsenal/prompts/<core、adapters、flows のどれか>/…/<名前>.md` に Markdown で書く（置き場所、種類、書き方は、[組み立ての仕様の 4 章](docs/specs/prompt-assembly.md#4-部品)）。
   - 部品の中の Markdown のコメント（`<!-- … -->`）は、人のための書き添えで、AI には渡らない。出所や足した訳は、末尾のコメントに書く。
   - 観点の部品（`core/`）は、使うステップが無くても、資産として置いてよい。一覧は作らず、フォルダの中身と 1 行目の見出しで探す。
2. ステップを足す: `bun run --cwd dev new-step step-<名前>` で、ステップとそのフィクスチャのひな形を作り、`TODO` や空の値の所を埋める（埋める所の一覧は、作られたファイルの 1 行目。型は[組み立ての仕様の 2 章](docs/specs/prompt-assembly.md#2-ステップの型)）。
   - `output_format` を埋めたら、フィクスチャの `run:` の値も、その形に直す（直さないと `workflow-test` が失敗する）。
   - 新しいモデルの別名は、`arsenal/aliases.yaml` に足す。`workflow-test` は別名を確かめないので、足し忘れは動かすまで分からない（検証 13）。
3. ワークフローを足す: `arsenal/weapons/<名前>.yaml` に、ステップを `include:` で取り込み、`with:` でつなぐ（[組み立ての仕様の 5 章](docs/specs/prompt-assembly.md#5-ワークフローからの使い方)）。AI を呼ばない処理は `arsenal/scripts/<名前>.ts` に書き、テストを隣に置く。
4. ワークフローのフィクスチャを、`arsenal/tests/weapons/<名前>/` に置く（[組み立ての仕様の 6 章](docs/specs/prompt-assembly.md#6-テスト項目)）。

流れの図（`docs/flows/`）と、会話からの入口のスキル（`skills/<名前>/SKILL.md`）は、`bun run --cwd dev fix` が作るので、手で書かない（[流れの図](docs/flows/README.md)）。新しいファイルを `git add` してから、次の 2 つを通す（arsenal の検査は git が管理するファイルだけを見る。どちらも AI は呼ばない）。

```sh
bun run --cwd dev check
bun run --cwd dev workflow-test  # Archon が要る
```

- `check` が落ちたら: 整形の違いだけなら `bun run --cwd dev fix` で直る。arsenal の検査は `error[<検査の名前>]` の行と `直し方:` の文を出すので、それに従う。
- `workflow-test` が落ちたら: `✘` の行の下に、どの例のどの確かめが落ちたかが出る。`resolved-text-contains` なら、部品か入力がノードに届いていない（ステップの `with:` か、ワークフローの `with:` の配線を見る）。`failed to load` なら、無いステップ、スクリプト、`returns:` の id を指している。

書く場所と書き方が決まりに無いときは、[方式設計書の「設計の考え方」](docs/design.md#3-設計の考え方)で決める。決められないときは、近い所に置かずに止める。

## 文書

足したり変えたりする前は、[開発ルール](docs/rules.md) を読む。文書の一覧と、それぞれが何を書く文書かは、[開発ルールの「文書の受け持ちと書き方」](docs/rules.md#17-文書の受け持ちと書き方) にある。

## ライセンス

[MIT](LICENSE)
