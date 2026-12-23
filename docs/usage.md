# arsenal の使い方の手引き

arsenal を入れた後に、使う人が引く手引きである。

## 必要なもの

### Archon

Archon（ワークフロー実行ツール）は、次の 1 行で入れる。入れ方は、この 1 行だけである（訳は[方式設計書の 6.1](design.md#61-バージョンの固定)）。その arsenal が固定した版を取り、SHA-256 を照合して、版ごとの名前で `~/.arsenal/bin/` に置く（場所の名前は[起動スクリプトの仕様の 6 章](specs/launch.md#6-版の確認)）。起動スクリプトは `PATH` の `archon` を使わないので、`PATH` に足さなくてよい。

```sh
bun "<arsenal>/engine/launch/install-archon.ts"
```

- `<arsenal>` は arsenal の場所である（clone して使うなら、clone の根）。プラグインは、Claude Code の設定フォルダ（既定は `~/.claude/`）の `plugins/cache/raiki61/arsenal/<commit の先頭 12 桁>/` に入る（`ls ~/.claude/plugins/cache/raiki61/arsenal/` で見られる）。探さなくても、Archon が無いか版が違えば、起動がパスを埋めたこの 1 行を出す。
- 入れられる OS と CPU、失敗したときの動きは、[起動スクリプトの仕様の 6 章](specs/launch.md#6-版の確認)にある。
- AI を呼ぶ所まで確かめたのは、Linux の arm64 だけである。macOS と Windows は、CI がフィクスチャ（AI を呼ばない）まで確かめている（[起動スクリプトの仕様の 9 章](specs/launch.md#9-決めていない事項)）。

### Claude の認証

arsenal は認証を決めず、呼び出し元の物をそのまま使う。ワークフローの中の AI は、Claude Code だけに対応する。

- 環境変数 `CLAUDE_CODE_OAUTH_TOKEN` だけの認証は、会話から打つコマンドに届かない（`.bashrc` での `export` も同じ）。普通のログイン（`claude` でログインした状態）で会話から届くかは、確かめていない。
- 会話から認証を届ける仕組みの例に、[launch-auth@raiki61](https://github.com/raiki61/claude-plugins/tree/main/launch-auth) がある（`claude plugin install launch-auth@raiki61`。ほかの仕組みでもよい）。無ければ、端末で `export CLAUDE_CODE_OAUTH_TOKEN=<トークン>` を打ち、同じ端末で「[会話を使わずに動かす](#会話を使わずに動かす)」で動かす（端末から打つ起動スクリプトには届く。検証 12）。
- どの形なら届くかは、[起動スクリプトの仕様の 5 章](specs/launch.md#5-認証)にある。

### ブラウザ

- Chrome 系のブラウザは、`design-review` が画面を撮るのに使う。`arsenal/scripts/cdp.ts` の `BROWSERS` に挙げた名前のどれかを `PATH` に置く。無いと、`cdp: no Chrome-family browser` で失敗する。

## 使うときに知っておく事

- かかる時間と費用: `deep-review` は重い。変更が大きいほど伸びる。測った値は次のとおりである。
  - 2026-12-11 に数えた手元の記録（完了した 20 回）: 6.5〜32 分、6〜43 ドルで、中央は約 15 分・約 18 ドル。文書を見る目（ワークフロー `doc-lenses` の目。どれがあるかは、[`arsenal/weapons/doc-lenses.yaml`](../arsenal/weapons/doc-lenses.yaml) の頭）のうち、文書の目（`step-docs`）のほかの分は、この値に入っていない。
  - 読み役 1 人の分（2026-12-16 の小さな試し）: 1 回 1〜2 分、約 0.3 ドル。`doc-lenses` のほかの目の分は、測っていない。

- 待つ間に作業ツリーを変えない: 結果が返るまで（止まった実行を再開するまでの間も）、対象の作業ツリーで、ファイルの編集、commit、ブランチの切り替え、stash をしない。会話から動かすときと、端末から `--no-worktree` で動かすときは、どのノード（ワークフローの中の 1 つの仕事）も、動いた時の作業ツリーを読む。`deep-review` は、目（観点ごとのレビュー）が見ている間に変わると、目が全部終わった後に失敗し、そこまでの費用が無駄になる。ほかのワークフローは、失敗せずに、前と後の中身を混ぜて読みうる。待つ間に直しを進めるなら、別の作業ツリー（`git worktree add`）でする。

- 「arsenal で」を付けて頼む。付けないと、Claude Code に入っている別のレビューのスキル（`code-review`）が選ばれたことがある（[検証記録](trials.md) の検証 23）。名前で呼ぶなら `/arsenal:deep-review` と打つ。

- 変更を見るワークフロー（`deep-review` など）が見るのは、いまのブランチが比べる先のブランチ（既定はベースブランチ）から分かれた所から、作業ツリーまでの差分である（commit していない変更と新しいファイルも入る）。
  - main に入った文書や今ある仕組みのように、変更の無い物を見せたいときは、見せるファイルかフォルダを頼みに書く（「arsenal で、docs/design.md をレビューして」）。指定した物の今の中身を、丸ごと足した変更として見せる。git が無視するファイルと、作業ツリーから消したファイルは入らず、中身の読めないファイル（画像など）は 1 行になる。大きさの上限は無いので、範囲は絞って頼む。`simplify-loop` は、回ごとに指定した物の今の中身を読み直すので、2 回目からは、指定した物については前の回の直しの後の中身を見る。指定の外のファイルを直したときは、回ごとの検査は通すが、後の回では見直さない。

  - ベースブランチは、リモート `origin` の既定のブランチ（`origin` の `HEAD` の指す先）になる。`origin` が無いか、`HEAD` が実在しないブランチを指していると、差分を集める所で止まる。確かめ方: `git ls-remote --symref origin HEAD`。

  - いまのブランチを、ベースブランチに入っていない別のブランチ（例: `feature/y`）の上に乗せたときは、比べる先のブランチをそれに替える。替えないと、そのブランチにしか無い変更まで見る。会話からは、比べる先のブランチを頼みに書く（「arsenal で、feature/y と比べてこの変更をレビューして」）。[会話を使わずに動かす](#会話を使わずに動かす)ときは、起動に `--input against=feature/y` を足す。名前は `origin/` を付けずに書く。ワークツリーで動かすときは、Archon の `--base` も比べる先を替えるが、両方を渡すと `--input against=` が勝つ。見せるファイルかフォルダの指定とは、一緒に使えない。

- 書き換える物:
  - 起動スクリプトが書くのは `~/.arsenal/` の下だけである。ワークフローは、push、PR の作成、コメントの投稿をしない。
  - 対象のファイルを書き換えるのは、定義の `description` に書き換えると書いた物だけで、commit せずに残す。取り込むかは、使う人が決める。

- 読むだけでない所（守られない物、外へ出る物の一覧と訳は、[方式設計書の 8.2](design.md#82-書き込みとコマンドの守り) と、`design-review`、`compare-world`、`compare-world` が呼ぶ `map-field` の各定義〔[`arsenal/weapons/design-review.yaml`](../arsenal/weapons/design-review.yaml)、[`arsenal/weapons/compare-world.yaml`](../arsenal/weapons/compare-world.yaml)、[`arsenal/weapons/map-field.yaml`](../arsenal/weapons/map-field.yaml)〕の頭）:
  - `deep-review` のセキュリティの目は、手元の機械でコマンドを打てる。書き込みを止める囲いは無く、対象の作業ツリーが変わったら失敗して気づく。
  - `design-review` では、UX の役が書いた操作（押す、キーを送るなど）が、渡したページの上で実際に動く。ページの通信は止めないので、押すとデータが変わるページは渡さない。信用できないページは、中の字が AI を操り、手元のファイルを読ませてページから外へ送らせうるので、渡すかは使う人が決める。
  - `compare-world` は、外のサービスに問い合わせる。届く物は、定義の頭にある。公開していないリポジトリにかけるかは、使う人が決める。

## arsenal の版を上げる

`claude plugin update arsenal@raiki61` を打つ（自動では上がらない）。Archon の版が変わっていれば、起動が `launch: version-mismatch` で止まるので、出た 1 行で新しい版を入れる。前の版の Archon は残り、プラグインを読み直していない会話は、前の版のまま動く。入れた後の起動が `archon provider add` を打てと言ったら、Claude 用のプロバイダーを入れ直す（「[動かないとき](#動かないとき)」の 1 つ目）。前に `arsenal@arsenal`（このリポジトリを直に指す一覧）から入れたなら、`claude plugin uninstall arsenal@arsenal` で外す（両方あると、同じ名前のプラグインが 2 つ読まれる）。

### 古い版の Archon を片付ける

古い版の Archon は、入れるスクリプトも起動スクリプトも消さない（訳は[方式設計書の 6.1](design.md#61-バージョンの固定)）。`~/.local/bin/archon`（Archon を `~/.local/bin` に置く版の arsenal の写しが使う物）も、誰が置いた物でも触らない。消すときは、手で消す。

- 消してよいのは、どの arsenal の写しも固定していない版である。写しが固定した版は、写しの `ARCHON_VERSION` の 1 行目にある。プラグインの写しは `head -1 ~/.claude/plugins/cache/raiki61/arsenal/*/ARCHON_VERSION` で見られ、ここに無い版は、開いている会話のどれも使っていない（Claude Code は、使っている会話のある写しを消さない。Claude Code の文書 plugins/loading の「Cleanup of previous versions」）。このコマンドが見るのは、既定の設定フォルダ（`~/.claude/`）のプラグインの写しだけである。別の設定フォルダと、clone して使う写しは、手で見る。
- `~/.arsenal/bin/` の Archon は、そのファイルを消す（例: `rm ~/.arsenal/bin/archon-v0.19.0`。Windows は末尾に `.exe` が付く）。
- `~/.local/bin/archon` は、それを使う写しが残っていなければ消してよい。プラグインの写しは、`grep -lF .local/bin ~/.claude/plugins/cache/raiki61/arsenal/*/engine/launch/install-archon.ts` が何も出さなければ残っていない（上と同じく、ほかの設定フォルダと clone は手で見る）。arsenal のほかに `archon` を直に打つ使い方があれば、残す。
- 消し過ぎても壊れない。要る版が無ければ、起動が `launch: version-mismatch` で止まって入れる 1 行を出すので、それを打てば戻る。

## 会話を使わずに動かす

端末から起動スクリプトを直に打つ（`archon` は直には打たない）。`<arsenal>` は arsenal の場所である（「[必要なもの](#必要なもの)」の Archon）。初めて使う前に 1 回だけ、Claude 用のプロバイダー（Archon が Claude を呼ぶための設定）を入れる。会話の AI がこれを打ったことがあれば、済んでいる（どの写しの起動スクリプトも、同じ Archon のホーム〔`~/.arsenal/archon-home/`〕を使う）。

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

`--no-worktree` を付けずに、Archon が作るワークツリーで動かすとき、作業中のブランチに変更を加えたいなら、`workflow run <名前> --from <ブランチ>` で、そのブランチを起点にする。結果は、Archon が作ったブランチから、元のブランチに fast-forward で取り込む。取り込んだ後、`complete <Archon が作ったブランチ>` で、作業ツリーとブランチを片付ける（Archon の文書 `reference/cli.md`）。

## 実行を再生する

終わった実行（会話から動かした物も）を、流れの図の上で再生する 1 枚の HTML にする。プラグインで入れただけでも動く。実行 ID は、起動の出力にある。

```sh
mkdir -p ~/.arsenal/replays
bun <arsenal>/engine/replay/replay.ts <実行 ID> > ~/.arsenal/replays/replay.tmp && mv ~/.arsenal/replays/replay.tmp ~/.arsenal/replays/<実行 ID>.html
```

- ワークフローを動かした会話からは、「さっきの実行の再生を見せて」と頼めばよい。`~/.arsenal/replays/` に書き出して、場所を返す。
- HTML には、AI に渡した文、AI の発言、ツールの呼び出しの引数などが、切らずに入る。ホームのパスは `~` に縮めるが、ほかの字はそのまま入るので、人に渡すときは相手を選ぶ。
- 記録を片付けた実行（「[終わった実行の記録を片付ける](#終わった実行の記録を片付ける)」）の再生は、作れない。書き出した HTML は消えない。
- 何を読み、どこで止まるかは `engine/replay/` の各ファイルの頭に、再生できない実行は [方式設計書の「決めていない事項」](design.md#決めていない事項)にある。

## 終わった実行の記録を片付ける

終わった実行の成果物、ログ、ワークフローの写しと、AI から流れてきた文を、Archon の片付けで消す。残す日数と訳は、[方式設計書の 6.3](design.md#63-終わった実行の記録を残す日数)にある。片付けはひとりでには動かないので、OS の予約（systemd のタイマー、cron など）に登録して、1 日 1 回動かす。

1. 初めに 1 回だけ、`~/.arsenal/archon-home/config.yaml` に次を足す。

   ```yaml
   retention:
     days: 7
   ```

2. 消える物を見る。何も消さない。このホームで動かした、すべてのプロジェクトの実行が対象になる。出力の `ended more than 7 days ago` の日数が、1 で書いた値と同じかを確かめる。違えば、1 の書き方を直す。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow cleanup --retention
   ```

3. 残したい実行があれば、消える前に再生を書き出す（「[実行を再生する](#実行を再生する)」）。消した記録は戻せず、その実行の再生の書き出しも再開もできなくなる。

4. 消すコマンドを 1 回打って、通るかを確かめる。`--retention` を落とさない（落とすと、実行の状態と結果まで消す別の片付けになる）。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow cleanup --retention --yes
   ```

5. 同じコマンドを、OS の予約に登録する。機械ごとに 1 回だけする。
   - `bun` と `<arsenal>` は、絶対パスで書く。`<arsenal>` には、clone した arsenal のような、版が上がっても変わらない場所を使う。プラグインの写しは、版ごとにフォルダの名前が変わり、古い物は消える。

   - 前の回が終わる前に次を始めず、時間の上限も付けない。止まっていて逃した回は、次に起きたときに動かす。出力と失敗を、後から見られる所に残す。

   - systemd なら、次の 2 つを `~/.config/systemd/user/` に置き、`systemctl --user enable --now arsenal-retention.timer` を打つ。ログインしていないときも動かすには、`loginctl enable-linger` も打つ。失敗は `systemctl --user --failed` に、直近の出力は `~/.arsenal/retention.log` に残る。

     ```ini
     # arsenal-retention.service
     [Service]
     Type=oneshot
     ExecStart=<bun> <arsenal>/engine/launch/arsenal.ts workflow cleanup --retention --yes
     StandardOutput=truncate:%h/.arsenal/retention.log
     StandardError=inherit
     ```

     ```ini
     # arsenal-retention.timer
     [Timer]
     OnCalendar=daily
     Persistent=true

     [Install]
     WantedBy=timers.target
     ```

- 実行の状態と結果は残る。
- 実行中と待ちの実行の記録は消えない。ただし、その実行が呼んだ別の実行は、終わって日数を過ぎていれば消え、呼んだ側の再生も作れなくなる。
- 途中で止めると、消し残したファイルは、打ち直しても消えない。
- データベース（`archon.db`）のファイルは、片付けても縮まない（[方式設計書の「決めていない事項」](design.md#決めていない事項)）。

## 失敗した実行を再開する

AI の呼び出しの失敗で止まった実行は、続きから動かせる。済んだノードは使い回され、失敗したノードと、まだ動いていないノードだけが動く。会話から動かした実行は、一時の失敗なら会話の AI が 1 回だけ自分で再開する。後から「さっきの実行を再開して」と頼んでもよい。

再開しないとき:

- 起動した後に作業ツリーを変えた: 済んだノードは、変える前の中身を見ている。起動し直す。
- 取り消した実行（`cancelled`。`workflow abandon` で外した物も）: 再開できない。起動し直す。
- 記録を片付けた実行（「[終わった実行の記録を片付ける](#終わった実行の記録を片付ける)」）: 再開できない。起動し直す。
- 定義の `description` に、対象のファイルを書き換えると書いたワークフロー: 再開した結果を、確かめていない。

起動したリポジトリの中で、次を打つ。

```sh
bun <arsenal>/engine/launch/arsenal.ts workflow resume <実行 ID> --detach --json
```

- 出力の `ok` が `true` なら、同じ実行 ID で、「[会話を使わずに動かす](#会話を使わずに動かす)」の 2 と 3 で結果を取る。`false` なら、`workflow get <実行 ID>` で状態を見る（動き始めていることがある）。
- 起動した実行が呼んだ別の実行（`doc-lenses` など）の中で失敗したときも、起動した実行の ID で再開する。呼ばれた側の済んだノードも使い回される。
- `--input purpose=` などで渡した文書は、起動のときのパスから読み直されるので、再開した実行が終わるまで消さない。
- AI の利用の上限に当たった実行は、普通は失敗せずに止まり、上限が空く時刻に自分で続く。失敗で終わっていたら、上限が空いてから再開する。
- 再開できる条件の全部は、Archon の文書 `reference/cli.md` の `workflow resume` にある。

## 動かないとき

まず、出力の文を読む。理由の後に直し方が続いていれば、それに従う。下のコマンドの `<arsenal>` は arsenal の場所である（「[必要なもの](#必要なもの)」の Archon）。

- 起動の出力が `archon …` を打てと言う（例: `archon provider add claude`）: `archon` を、起動スクリプト（`bun <arsenal>/engine/launch/arsenal.ts`）に置き換えて打つ。直に打つと、Archon のホーム（`~/.arsenal/archon-home/`）ではなく `~/.archon/` に入る。

- `launch: version-mismatch` か `launch: expand-failed` で止まる: 版の Archon が無いか違うなら、出た 1 行で入れる。ほかは、[起動スクリプトの仕様の 7 章](specs/launch.md#7-エラー)（エラーの種類）。

- `Credential preflight failed` で止まる: 起動スクリプトに認証が届いていない。ログインしていないときも、同じ文になる。届かない形と手当ては、「[必要なもの](#必要なもの)」の Claude の認証にある。

- `Project "<名前>" is already registered at <パス>, a different clone of the same remote` で止まる:
  - Archon は、リポジトリごとに作業場所を 1 つ登録し、作業ツリー（git worktree）は、その本体が登録されているときだけ通す（[検証記録](trials.md) の検証 25）。本体は、`git worktree list` の 1 行目のパスである。出力が勧める `/update-project` は、いまの作業ツリーへの付け替えになるので使わない。
  - `git worktree list` を打ち、`<パス>` が次のどれに当たるかで分ける。
    1. 一覧の 2 行目より下に出る（本体でない作業ツリー）: 下のコマンドで、本体へ付け替える。
    2. 一覧に出ず、`<パス>` がもう無い（消えた場所）: 1 と同じく、本体へ付け替える。
    3. 一覧に出ず、`<パス>` が在る（別の clone）: 付け替えない。付け替えると、そちらから動かせなくなる。両方を使い続けるなら、登録されている clone の作業ツリー（`git worktree add`）で動かす。登録されている clone を使わないなら、1 と同じコマンドで、こちらの本体へ付け替えてよい。
  - 付け替えのコマンドは、失敗しても終了コードが 0 になる（検証 26）。付け替えた後に、断られた `workflow run` を打ち直し、通るかで確かめる。
  - 会話から動かしたときは、1 と 2 なら会話の AI が問わずに付け替えて打ち直す（[スキルの「起動する」](../skills/run-workflow/SKILL.md#2-起動する)）。会話の AI が付け替えずにこの断りを見せて止まったなら、3 である。付け替えて打ち直しても断られたときは、両方の出力を見せて止まる。

  ```sh
  bun <arsenal>/engine/launch/arsenal.ts chat '/update-project "<名前>" <本体のパス>'
  ```

- 起動した後に失敗する: 失敗の理由は、結果の JSON には出ず、実行の記録にだけある。起動したリポジトリの中で、次を打つと、どのノードがなぜ失敗したかが出る（`workflow logs` は記録をそのまま出す）。

  ```sh
  bun <arsenal>/engine/launch/arsenal.ts workflow get <実行 ID> --verbose
  bun <arsenal>/engine/launch/arsenal.ts workflow logs <実行 ID> --format text
  ```

  - 完了した（`completed`）結果にも、誰も見ていない所がありうる。結果の `not_covered` に、見ていない観点と訳が並ぶ。読み役が落ちたとき（API の安全判定に止められたなど）も、ここに用事と訳が入り、ほかの結果はそのまま使える。もう一度頼むと、用事を選び直して全部を動かす。落ちた読み役の記録は、`workflow runs --json` の一覧から `errand-reader` の実行 ID を探し、上のコマンドで見る。

  理由ごとの直し方:
  - AI の呼び出しの失敗（`API Error` を含むなど）: 始めから起動し直さず、「[失敗した実行を再開する](#失敗した実行を再開する)」で続きから動かす。
  - `Claude plugin not installed`: [README の「入れる」](../README.md#入れる)の手順 2 の pr-review-toolkit を入れる。
  - `collect:` で始まる: 対象のブランチに変更が無い（指摘 0 件ではなく失敗になる）か、`origin` の `HEAD` が決まらない（「[使うときに知っておく事](#使うときに知っておく事)」）か、追跡していない入れ子のリポジトリ（フォルダ）があるか、`--input against=` で渡したブランチが無い（`origin` にも手元にも無いか、ブランチの名前でない）。渡したブランチがリモートにだけあるなら、`git fetch` してから打ち直す。変更の無い物を見せるときは、見せるファイルかフォルダを頼みに書く。
  - `pick-change:` で始まる: 見せるファイルかフォルダとして渡したパスに、ファイルが無い（無い、git が無視する物だけ、パスが空白だけ）か、リポジトリの外を指しているか、差分にできない物（入れ子のリポジトリのフォルダ、差分が空の物）があるか、パスと一緒に `--input against=` を渡した。パスは、リポジトリの根からの字のままの形で渡す（`*` などは使えない）。
  - `tree-state:` で始まる: 目が見ている間に、対象の作業ツリー（HEAD を含む）が変わった。再開せずに起動し直し、結果が返るまで作業ツリーを変えない（「[使うときに知っておく事](#使うときに知っておく事)」）。
  - `pick-fixes:` で始まる: 指摘を束ねる AI が、指摘を落とすか、2 つのまとまりに入れるか、無い指摘を指した（検証 30）。実行し直す。

- 実行中に端末かプロセスが落ちた: 実行は実行中のまま残り、作業ツリー（`--no-worktree` なら、いまの作業ツリー）を持ち続けるので、同じ作業ツリーで後から起動した実行は、それが終わるまで待つ（Archon の文書 `reference/cli.md` の `workflow run` の `--no-wait`）。実行 ID を控えていなければ、`bun <arsenal>/engine/launch/arsenal.ts workflow runs --json` の一覧で探す。続けるなら「[失敗した実行を再開する](#失敗した実行を再開する)」のコマンドで再開する。続けないなら `bun <arsenal>/engine/launch/arsenal.ts workflow abandon <実行 ID>` で外す。再開すると、途中だったノードは最初からやり直される（検証 10）。
