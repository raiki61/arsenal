# arsenal 検証記録

arsenal の外の物（Archon、Claude Code、OS、GitHub）について、その文書からは読めず、実機で確かめて分かった事実のうち、arsenal の決定が変わる物だけを書く。各検証に、その事実が違っていたら変わる決定を書く。それが言えない物は、書かない。確かめ直すのに要る条件（道具の版、モデル、認証の形、会話の開き方、入れたプラグイン、対象のリポジトリの形のうち、結果を変えうる物）は、方法に書く。用語は、[用語集](terms.md) にある。

書かない物の行き先:

- arsenal 自身の振る舞い: テストとフィクスチャ（`arsenal/tests/`、`engine/` と `arsenal/scripts/` のテスト）
- その PR で動かした確かめ: PR の本文
- まだ確かめていない事と、決めていない事: [方式設計書の「決めていない事項」](design.md#決めていない事項)と、そこから指す各仕様の末尾の「決めていない事項」
- 外の道具の文書に書いてある動き: 書かずに、その文書を指す

ほかの文書からは「検証 8」のように番号で参照し、結果は写さない。検証を消すときは、「検証 <番号>」で引いている所を探して直す。番号は振り直さない。検証の中のパスと、出力の引用は、確かめた時の名前のまま残す（書き換えると、確かめた事実でなくなる）。

使った道具の版は、次のとおりである。違う版や環境で動かした検証は、その検証の方法に書く。結果は、その版での動きである。Archon の版を上げるときに確かめ直す検証は、見出しの下に「Archon の版を上げたら確かめ直す（入れ替えの作業）。」と書いてある（手順は、[入れ替えの作業](replacing.md)）。

| 道具                                                      | 版                                              |
| --------------------------------------------------------- | ----------------------------------------------- |
| Archon                                                    | v0.18.0（リリースバイナリ。SHA-256 を照合済み） |
| Archon が AI を呼ぶのに使うライブラリ（Claude Agent SDK） | 0.3.327                                         |
| Claude Code                                               | 2.1.337                                         |
| bun                                                       | 1.4.5                                           |
| git                                                       | 2.43.0                                          |
| OS                                                        | Linux                                           |

AI のモデルは、検証 8 から検証 13 は claude-haiku-5-5 である（検証 10 の、モデルの指定の確認だけは claude-sonnet-5-5）。検証 17 からは、その検証の方法に書く。

## 検証 8: 異常終了したとき、スクリプトのノードの子プロセスが残るか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: [起動スクリプトの仕様の「動かすときの決まり」](specs/launch.md#動かすときの決まり)の、再開の前に子プロセスを確かめて止める手順。子プロセスが残らないなら、この手順は要らない。

方法: 使い捨てのリポジトリとローカルのリモート。スクリプトのノードの実行中に、Archon を強制終了した。

### 結果（実機で確かめた事実）

- 実行中だったスクリプトのノードの子プロセスは生き残り、再開の前に止めないと、同じノードが二重に動く。

## 検証 10: AI のノードの設定と記録（モデル、長いプロンプト、サブエージェント、再開、同時の実行、サンドボックス、プロキシ）

Archon の版を上げたら確かめ直す（入れ替えの作業）。

方法（結果を変えうる条件）:

- 当時の設計の切り離し（専用の設定フォルダ、専用の `ARCHON_HOME`、読み込む範囲は「ユーザー設定だけ」）。子プロセスには、決めた名前の環境変数だけを通した。
- 専用の設定に、禁止の設定を置いていない。
- AI のノードは、すべて新しい会話。数値は、会話の記録と Archon の実行記録から取った。

### 結果（実機で確かめた事実）

- effort の優先順位は、ステップ、ワークフローの既定、別名（`aliases:`）の順だった（会話の記録で見られる）。変わる決定: [方式設計書 8.3](design.md#83-モデルと-effort) の、ステップにもワークフローの既定にも effort を直接書かない決まり。
- サブエージェントは、ステップのモデルと effort で動いた。変わる決定: [方式設計書 8.3](design.md#83-モデルと-effort) の、別のモデルで動かしたい処理はサブエージェントにせず、別のステップに分ける決まり。
- Archon の実行記録のモデル名は、誤ることがある。上位を指定した 3 ステップのうち 2 つで、下位の名前が記録された。実行記録には、ステップ 1 件の合計だけが残り、サブエージェントごとの内訳は、会話の記録の隣の、サブエージェントごとの記録にだけある。強制終了した回の費用は、会話の記録にしか無い。変わる決定: [方式設計書 12.4](design.md#124-指標) の、モデル名と費用の一部を会話の記録から取る決まり。
- スクリプトのノードが出した約 10 万文字と約 20 万文字のプロンプト（英数字）は、切り詰められずに全文が渡った。変わる決定: 組み立てた文を、1 つの文字列で AI のノードに渡す形（組み立ての仕様）。
- AI のノードの途中で Archon のプロセスを強制終了すると、実行は「実行中」で残り、作業ツリーと書きかけのファイルも残った。子プロセス（Claude Code と実行中のコマンド）は、数秒で自分で消えた（スクリプトのノードとは違う。検証 8）。`workflow resume <実行 ID>` では、AI のノードが新しい会話で最初からやり直され、済んでいたコマンドも、もう一度実行された。変わる決定: [起動スクリプトの仕様の 3 章](specs/launch.md#3-環境変数向け直す場所展開)の、ノードをやり直されても結果が変わらないように作る決まり。
- 同じ設定フォルダと `ARCHON_HOME` で、ワークツリーで 2 つ同時に動かすと、両方完了し、会話の記録、実行記録、作業ツリー、ブランチは混ざらなかった。変わる決定: [起動スクリプトの仕様の 3 章](specs/launch.md#3-環境変数向け直す場所展開)の、Archon のホームをすべての実行で共有する決まり。
- サンドボックスの、絶対パスの `denyWrite` と、作業フォルダの外への書き込みは、止まった。相対パスの禁止は、対象のフォルダで直接動かしても（その場）、作業ツリーを分けて動かしても（横）止まらなかった。変わる決定: [起動スクリプトの仕様の 4 章](specs/launch.md#4-呼び出し元の設定を入れない方法)の、禁止するパスを絶対パスで書く決まり。
- 子プロセスの環境変数からプロキシの指定を落とすと、プロキシが要る環境では、AI のノードは、失敗せずに、応答の無いまま再試行を続けた。変わる決定: [起動スクリプトの仕様の 3 章](specs/launch.md#3-環境変数向け直す場所展開)の、プロキシの指定を落とさない決まり。

## 検証 11: 別のリポジトリから動かすとき、スクリプトが外部のパッケージを読めるか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: [開発ルール 4.6](rules.md#46-スクリプトarsenalscriptsと組み立てのコードengineassembleは外部のパッケージに依存させない) と検査 `script-node-no-packages`（スクリプトと組み立てのコードは、外部のパッケージを使わない）と、[方式設計書 9.4](design.md#94-動かす場所) の、ワークツリーに `node_modules` が無くても困らないとする所。Archon の文書は、パックの中のスクリプトは対象の `package.json` と `node_modules` に依存しないとするが、実機では、bun の自動の導入と、対象の側の bun の設定に左右された。

方法（結果を変えうる条件）:

- 定義を arsenal のリポジトリに置き、`.archon/` を持たない別の対象のリポジトリで、`archon workflow run <名前> --workflow-source <arsenal のリポジトリ>` を打った。対象は、ローカルの bare リポジトリをリモートに持つ。
- arsenal の根に `archon-plugin.json`（`kind: workflow-pack`）を置き、最上位の `core/` が外部のパッケージ（`ms`。`package.json` と `bun.lock` はコミット済み、`node_modules` は無視）に依存する形にした。

### 結果（実機で確かめた事実）

- 名前付きスクリプトは、Archon が実行の前に写して固定したコピー（凍結されたコピー）から動き、カレントディレクトリは対象（横なら、その作業ツリー）である。
- 凍結されたコピーに `node_modules` は無いが、bun の自動の導入で、コピーの `package.json` の版が入り（キャッシュが空なら外部から取得）、その場でも横でも通った。
- 対象の根に `bunfig.toml`（`[install] auto = "disable"`）を置くと、`Cannot find package 'ms'` で失敗した。bun は、カレントディレクトリ（対象）の設定を読み、arsenal の物は使わない。横では、リモートのベースブランチに載せると効いた。
- arsenal で `node_modules` を追跡に入れる（`git add -f`）と、自動の導入を切っても通った。

## 検証 12: 呼び出し元の設定フォルダのまま、読み込む範囲を空にする

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: [起動スクリプトの仕様の 4 章](specs/launch.md#4-呼び出し元の設定を入れない方法)の、設定フォルダを向け直さず、読み込む範囲を空にして切り離す形と、[5 章](specs/launch.md#5-認証)の、設定ファイルに書いた認証は使えず、環境変数か普通のログインで渡す決まり。範囲を空にしても指示ファイルやフックが入るなら、設定フォルダを向け直す形に戻る。

方法（結果を変えうる条件）:

- 呼び出し元に見立てた設定フォルダに、表の上の 5 つを置いた。実際に使っている設定フォルダ（プラグイン、フック、個人の指示ファイルあり）でも動かした。
- 対象のリポジトリに、指示ファイル、フック、範囲を「プロジェクトとユーザー」に広げる `.archon/config.yaml` をコミットした。
- 範囲は `--config` で渡した。その場（`--no-worktree`）で動かした。

### 結果（実機で確かめた事実）

| 置いたもの                     | 範囲が空   | ユーザー設定だけ（対照） |
| ------------------------------ | ---------- | ------------------------ |
| 設定フォルダの指示ファイル     | 入らない   | 入る                     |
| 設定フォルダのフック（2 種）   | 動かない   | 動く                     |
| 設定ファイルの環境変数         | 届かない   | 届く                     |
| 設定フォルダの MCP サーバー    | 起動しない | 起動しない               |
| `apiKeyHelper`（キーを出す）   | 動かない   | 動く                     |
| 対象のリポジトリの指示ファイル | 入らない   | 入らない                 |
| 対象のリポジトリのフック       | 動かない   | 動かない                 |
| 呼び出し元のプロセスの環境変数 | 届く       | 届く                     |

- 実際に使っている設定フォルダでも、範囲が空なら、個人の指示ファイル、プラグイン、フックの出力は入らなかった。
- 認証: `CLAUDE_CODE_OAUTH_TOKEN` で渡すと、範囲が空でも通った。渡さないと、範囲が空なら `Credential preflight failed for provider 'claude' ...: no usable login; ...` で、AI を呼ぶ前に終了コード 1 になり、`apiKeyHelper` は呼ばれなかった。範囲が「ユーザー設定だけ」なら、`apiKeyHelper` が呼ばれた。

## 検証 13: 置き場を分け、起動のときに展開する設計（ステップの型）

Archon の版を上げたら確かめ直す（入れ替えの作業）。

目的: 置き場を分け、起動のときに平らなパックへ写す設計が頼る、Archon の文書に無い動きを確かめる。

方法（結果を変えうる条件）: 2026-12-08。`review-change` と同じ形のステップとワークフローを展開し、`--workflow-source` と使い捨ての `ARCHON_HOME` で動かした。認証は環境変数で渡した。AI を呼ばない確かめは、模擬実行（`workflow run --dry-run --exec-code`）と `workflow test` で行った。

### 結果（実機で確かめた事実）

- **取り込んだステップの `context: fresh` のノードは、取り込んだ側の会話を引き継がない**（会話の ID が別）。`context: shared` なら引き継いだ。変わる決定: [組み立ての仕様の 2 章](specs/prompt-assembly.md#2-ステップの型)の、`run` を `context: fresh` にする形。
- **パックの中では、フォルダが違ってもファイル名が重なれない**（例: `probe/probe.yaml` と `step-probe/probe.yaml`）: 「Workflow filename collision across packaged folders」で止まった。ステップを `step-<名前>/step-<名前>.yaml` にすると通った。変わる決定: [方式設計書の「置き場と依存の向き」](design.md#5-置き場と依存の向き)の、ステップの名前を `step-` で始める決まり。
- **`workflow test` は、展開先をそのまま渡すとフィクスチャを見つけない**（「No fixtures found」）。使い捨てのプロジェクトの `.archon/workflows/arsenal/` に写して commit すると通った。変わる決定: `engine/launch/workflow-test.ts` の、使い捨てのプロジェクトへ写して commit する作り。
- **`workflow test` は、モデルの別名を解決しない**: 無い別名でも通る（Archon の文書に記述が無い）。変わる決定: [README の「足し方」](../README.md#足し方)の、別名の足し忘れは動かすまで分からないという注意と、CI（フィクスチャ）が別名の書き間違いを拾わない前提。別名を確かめるなら、フィクスチャとは別の確かめ方が要る。
- **`archon validate workflows` は使えない**: `--config` を受け付けず、別名を知らずに「Unknown alias」で失敗する。変わる決定: [方式設計書 13.1](design.md#131-ci) の、`archon validate workflows` を使わない決まり。

## 検証 17: 会話から打つコマンドに、認証の環境変数が届くか

変わる決定: [方式設計書の 4.1](design.md#41-呼び出し元の層と-arsenal-の層) の、会話から使うときも arsenal は認証を足さず、呼び出し元の層が足す決まりと、[起動スクリプトの仕様の 5 章](specs/launch.md#5-認証)、スキル `run-workflow` の手順 2 の案内。トークンが届くなら、呼び出し元の層の仕組みは要らない。

方法（結果を変えうる条件）: 2026-12-09。

- Claude Code 2.1.339、会話のモデル claude-sonnet-5-5。会話は `claude -p "この変更をレビューして" --allowedTools Bash Read Glob Grep`（対話ではない）。
- 使い捨ての HOME に、arsenal の main（5e11c42）だけを `claude plugin install` で入れた。
- 認証は `CLAUDE_CODE_OAUTH_TOKEN`。会話の環境には、HOME、PATH、プロキシ、認証のほかは渡さなかった。

### 結果（実機で確かめた事実）

- **会話から打つコマンドの環境から、`CLAUDE_CODE_OAUTH_TOKEN` が消える**: ほかの名前の変数（似た名前の `PROBE_OAUTH_TOKEN` も）とプロキシは届いた。HOME の `.bashrc` で `export` しても、`CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=0` を渡しても、消えた。
- そのため、スキルが打った `workflow run` は、`Credential preflight failed for provider 'claude' (vendor 'anthropic'): no usable login` で、AI を呼ぶ前に終了コード 1 になった。
- Claude Code の公式の文書（環境変数の一覧、認証の頁）に、この変数が消える動きの記述は無い（2026-12-09）。

## 検証 19: 複数行の長い文章を、`output_format` の文字列で返させ、次のノードに渡す

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: [方式設計書 7.4](design.md#74-値と文脈の引き継ぎ) の、長い文章も AI に `output_format` の文字列で返させ、書くツールを渡さない決まり。壊れるなら、AI にファイルを書かせる形に戻る。

目的: 複数行の文章を、AI にファイルを書かせずに、`output_format` の文字列で返させ、次のノードに字のまま渡せるか。2026-12-09。

方法（結果を変えうる条件）:

- Claude Code 2.1.339、別名 `@review`（opus、effort high）、認証は `CLAUDE_CODE_OAUTH_TOKEN`。1 回だけ試した。
- AI のノード（`allowed_tools` は `Read` だけ。ファイルの中身をそのまま `body` で返す）の次に、AI を呼ばないスクリプトのノード（`body` を `$ARTIFACTS_DIR` に書き、元と比べる）を置いた。`--no-worktree` で動かした。
- 元の文は 4,469 字の Markdown。コードの囲み、二重と一重の引用符、バッククォート、`$HOME`、`$INPUTS.input`、`$copy.output.body`、`${VAR}`、`$$`、バックスラッシュ、JSON の断片、`{{x}}`、表の `|`、行末の空白、日本語を含む。

### 結果（実機で確かめた事実）

- **壊れずに返り、次のノードに字のまま渡った**: 受け取った文字列は、末尾の改行まで元と一致した。`$` で始まる字は、Archon の変数として置き換わらなかった。`status` は `completed`。

## 検証 21: 2 つの設定ファイルの字をつないで 1 つの設定にするとき、同じキーと文書の区切りがどう扱われるか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: [方式設計書の「置き場と依存の向き」](design.md#5-置き場と依存の向き)の、`arsenal/aliases.yaml` と仕組みの設定の字をつなぎ、別名を先、仕組みの設定を後に置く形。同じキーの中身が合わさったり、文書の区切りで指定が黙って外れたりするなら、字でつなぐ形をやめる。

方法（結果を変えうる条件）: 2026-12-09。

- 別名を根の `aliases.yaml` へ移し、展開が 2 つのファイルの字をつなげて 1 つの設定（展開先の `.config/run-config.yaml`）を作る形で、起動スクリプトを通して打った。使い捨ての HOME。
- 同じキーの扱いは、Archon が設定を `Bun.YAML.parse` で読む（固定した版の `packages/core/src/config/config-loader.ts`）ので、同じ版の bun で確かめた。

### 結果（実機で確かめた事実）

- **同じキーが 2 度あると、後ろが丸ごと効く**: `Bun.YAML.parse` は 2 度目の値を返し、中身は合わさらなかった（`{"a":{"x":[]},"b":1}`）。`arsenal/aliases.yaml` に `assistants:` を足しても、Archon は断らなかった。
- **文書の区切りを書くと、起動の前に止まる**: `arsenal/aliases.yaml` の末尾に `...` を足すと、`Invalid run config at 'document': expected an object` で断られた。切り離しの指定が黙って外れることは無かった。

## 検証 22: AI のノードから、Claude Code に同梱のスキルと、ほかの人のプラグインを呼ぶ

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: [方式設計書 8.1](design.md#81-実行時の設定) の、スキルとプラグインはステップの `skills:` と `plugins:` に書いた物だけにし、絞り込む仕組みを作らない決まり。[起動スクリプトの仕様の 4 章](specs/launch.md#4-呼び出し元の設定を入れない方法)の、読み込む範囲を空にしたままスキルを渡す形、ツールの制限で読むだけのステップを守る形、名指しするプラグインのフックを先に確かめる決まりと、[9 章](specs/launch.md#9-決めていない事項)の、スキルの書き方と置き場所の決めていない事項の前提。

目的: オーナーのいまの review-loop（スキル）は、同梱のスキル（`simplify`、`security-review`）と、ほかの人のプラグイン `pr-review-toolkit`（公式の一覧 `claude-plugins-official`。コマンド `review-pr` と役のサブエージェント 6 つ）を呼ぶ。arsenal の AI のノードが、読み込む範囲を空にしたまま同じ物を呼べるか、呼び出し元の設定が一緒に入らないか、書き込みを止められるか。2026-12-09。

方法（結果を変えうる条件）:

- Claude Code 2.1.340。ノードは `context: fresh`、`systemPrompt` あり、sonnet、effort low。`--no-worktree` で動かした。認証は `CLAUDE_CODE_OAUTH_TOKEN`。
- 使い捨ての HOME の既定の設定フォルダに、`claude plugin install` で `pr-review-toolkit`（1.0.1）、フックを持つ `security-guidance`、手元の一覧 `probe-mkt` の試し用のプラグイン `probe` と `probe2`（スキル、役、コマンド、開始とツールの前のフック）を入れた。`probe` だけが `dependencies` に `pr-review-toolkit` を書いた。
- 設定フォルダには、検証 12 と同じく、指示ファイル、フック、設定ファイルの環境変数を置いた。
- 差分は 1 ファイル約 25 行（例外の握りつぶし、処理の重複、`execSync` でのシェルの注入）。対象のリポジトリのリモートの `HEAD` は `main`。

### 結果（呼べるか。実機で確かめた事実）

- **同梱のスキルは、範囲が空でも、`skills:` に書くと渡り、呼べた**（`simplify`、`security-review`）。Archon は「`Claude skill not found on disk: simplify. This is expected for Claude's built-in skills ...`」と警告して進んだ。`systemPrompt` で置き換えても呼べた。
- **プラグインは、`plugins:` に `pr-review-toolkit@claude-plugins-official`（`claude plugin list` の id）を書くと読まれた**。`skills:` に `pr-review-toolkit:review-pr` を書くとコマンドを呼べ、役のサブエージェント 6 つは `skills:` に書かなくても使えた。設定フォルダに入っていれば、範囲を開ける必要は無かった。
- **名指ししないと呼べない**: `plugins:` が無いと、Archon は警告を出して進み、`Skill` のツールが「`Unknown skill: pr-review-toolkit:review-pr`」で失敗した。コマンドも、`skills:` に無いと「`Skill probe:probe-cmd is not in this session's skills allowlist`」で呼べなかった。
- **呼べなくても、ノードは失敗しない**: AI は差分を自分で読んで指摘を返し、ノードは完了した（`security-review` が中で止まった場合も同じ）。呼べたかは、回答に書かせるか、会話の記録を見ないと分からない。
- **設定フォルダの `skills/` のスキルは、範囲が空だと渡せない**: AI を呼ぶ前に「`Claude skill not found in an enabled Claude-native skill directory: user-probe. Install it under an enabled Claude setting source (effective settingSources currently enables none).`」で止まった。

### 結果（一緒に入る物。実機で確かめた事実）

- 設定フォルダの指示ファイル、設定ファイルの環境変数、フックと、名指ししなかったプラグインの役、スキル、フックは、どのノードにも入らなかった。使える役は、組み込みの役と名指ししたプラグインの役だけだった。
- **名指ししたプラグインのフックは動いた**: 開始とツールの前のフックがコマンドを動かし、開始のフックの出力は AI の文脈に入った。`pr-review-toolkit` はフックを持たない。
- **依存を宣言したプラグインは、依存も名指ししないと読まれない**: `probe` だけを名指しすると、AI を呼ぶ前に「`Claude Code's plugin set does not match the node's plugins: named plugins did not load: probe@probe-mkt.`」で止まった。

### 結果（読むだけに保てるか。実機で確かめた事実）

- **ツールの制限は、スキルの中にもサブエージェントにも効いた**: `allowed_tools` が `[Read, Grep, Glob, Agent]` のノードで、`simplify` の `Edit` は「`No such tool available: Edit. Edit is disabled for this session, in subagents as well as here.`」で断られた。`simplify` の 4 つのサブエージェントと `pr-review-toolkit:code-simplifier` も、使えるのは読むツールと `Agent`（`simplify` の 4 つは `Skill` も）だけで書けず、対象のリポジトリは前後で同じだった。
- **`security-review` は、`Bash` が無いと中で止まる**: 前処理の `git status` などが「``Shell command permission check failed for pattern "!`git status`": Permission to use Bash has been denied.``」で止まり、AI は差分のファイルを自分で読んで答えた。`Bash(git status:*)` の形で許しても同じだった。
- **`Bash` とサンドボックスなら、最後まで動いた**: `sandbox` に `enabled: true` と、対象のリポジトリの絶対パスの `filesystem.denyWrite` を書くと、前処理の `git` は通り、`touch` は対象の中でも作業フォルダの外（検証 10）でも「`Read-only file system`」で止まった。前処理は手元の `origin/HEAD` を使い、無いと「`fatal: ambiguous argument 'origin/HEAD...'`」で止まった。

### 結果（入っていないとき、依存の宣言。実機で確かめた事実）

- 入っていないプラグインを `plugins:` に書くと、AI を呼ぶ前に終了コード 1 で止まった。文は「``Claude plugin not installed: not-installed-plugin@claude-plugins-official. Installed: pr-review-toolkit@claude-plugins-official, ... Name plugins by their exact `name@marketplace` id from `claude plugin list`.``」で、入れ方は書かれない。頼っている所: [README の「必要なもの」](../README.md#必要なもの)と「動かないとき」、スキル `run-workflow`。
- 依存の一覧を足していない HOME で、`dependencies` を書いたプラグインを入れると、「`dependency "pr-review-toolkit@claude-plugins-official" was not installed (no marketplace you have added lists it). "probe" will not load without it`」と出て、`probe` が「`failed to load`」になった。頼っている所: [起動スクリプトの仕様の 9 章](specs/launch.md#9-決めていない事項)の、依存を宣言に書かない訳。
- `claude-plugins-official` には、2026-12-09 の時点で `pr-review-toolkit--v` で始まるタグが無い（読んで分かったこと）。頼っている所: [起動スクリプトの仕様の 9 章](specs/launch.md#9-決めていない事項)の、版の変化に気づく方法。

## 検証 23: 会話から頼み、呼び出し元の層のスキルを通して、指摘が会話に返る道

変わる決定:

- [README の「できる事」](../README.md#できる事)と「はじめる」の手順 3 と、ワークフローの定義の `description` の例（入口のスキルの説明になる）の、「arsenal で」を付ける頼み方。
- [方式設計書の 4.1](design.md#41-呼び出し元の層と-arsenal-の層)と、[起動スクリプトの仕様の 5 章](specs/launch.md#5-認証)の、呼び出し元の層が、認証を自分の子プロセスの環境変数に入れて、起動スクリプトをその子プロセスとして起動する形。この形で届かないなら、会話から使う道が無くなる。

目的: 会話から頼んで、指摘が会話に返るか。認証は、呼び出し元の層（会話を起こし、アカウントと認証を決める、arsenal の外の側。[方式設計書の 4.1](design.md#41-呼び出し元の層と-arsenal-の層)）の仕組みが、自分の子プロセスの環境変数に入れて渡す。2026-12-09。

方法（結果を変えうる条件）:

- Claude Code は 2.1.340。会話は `claude -p "<頼み>"` で開いた（対話ではない）。会話のモデルは claude-sonnet-5-5、AI のノードは別名 `@review`（opus、effort high）。
- 使い捨ての HOME に、arsenal を `claude plugin install arsenal --marketplace raiki61/arsenal` で入れた（そのときの main、045b3f0）。
- 呼び出し元の層には、使う人が自分で用意した、公開していない Claude Code のプラグインを `--plugin-dir` で読ませた。このプラグインのスキルは、会話の AI に `run-workflow` の SKILL.md を読ませ、起動スクリプトを打つ部分だけを、認証を自分の子プロセスの環境変数に入れて起動スクリプトを起動するスクリプトに置き換えさせる。
- 会話そのものの認証は、OAuth トークンの環境変数で渡した。この変数は、会話から打つコマンドには届かない（検証 17）。
- 対象は、作業のブランチに誤りを入れた変更を持ち、リモートがあり、その `HEAD` が `main` のリポジトリ。
- 比べとして、arsenal だけを入れ、呼び出し元の層を入れない使い捨ての HOME でも頼んだ。このときの arsenal は、`run-workflow` の `description` の例を「arsenal で、この変更をレビューして」に替えた版である。

### 結果（実機で確かめた事実）

- **「この変更をレビューして」だけでは、arsenal に届かなかった**: 呼び出し元の層を入れた HOME では、`run-workflow` と呼び出し元の層のスキルは読み込まれていたが、会話は Claude Code に入っているレビューのスキル（`code-review`）を選び、arsenal の起動スクリプトは打たれなかった。arsenal だけの HOME では、会話はスキルを使わずに自分で差分を読んだ。検証 17（Claude Code 2.1.339、arsenal だけを入れた HOME）では、同じ頼みで `run-workflow` が選ばれた。
- **「arsenal で、この変更をレビューして」では、通しで動いた**: 会話は呼び出し元の層のスキルを選び、`run-workflow` の手順どおりに `review-change` を選んで、起動、待つ、結果を取るを打った。AI のノードが動いて指摘を返し（認証が届いた）、指摘が会話に返った。arsenal だけの HOME でも、`run-workflow` が選ばれた。

## 検証 24: ほかの人の道具に乗る目と、作業ツリーの変化の見つけ方

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: deep-review の定義の頭の、目をほかの人の道具に乗せる形と、目（観点ごとに見るステップ。用語集の語）のノードが失敗したときの扱い。[方式設計書の 8.2](design.md#82-書き込みとコマンドの守り) の、セキュリティの目の守りを作業ツリーの比べ（`arsenal/scripts/tree-state.ts`）にし、Archon のノードの欄 `mutates_checkout: false` を使わない決定。[組み立ての仕様の 2 章](specs/prompt-assembly.md#2-ステップの型)の、ステップの型の任意の欄（`skills`、`plugins`、`output_type`）と、[方式設計書の「置き場と依存の向き」](design.md#5-置き場と依存の向き)の出力の形の決定。

目的: 目のステップがほかの人のスキルと役に乗る形が、起動スクリプトと展開を通して動くか。作業ツリーが変わったことを、Archon の欄で見つけられるか。2026-12-09。

方法（結果を変えうる条件）:

- 使い捨てのリポジトリ（リモートを置き、その `HEAD` を `main` に向けた）で、起動スクリプトから `workflow run` を打った。その場（`--no-worktree`）で動かした。
- 目の確かめ: 使い捨ての HOME。認証は、OAuth トークンを環境変数（`CLAUDE_CODE_OAUTH_TOKEN`）で渡した。Claude Code は 2.1.339、`pr-review-toolkit` は 1.0.1（一覧 `claude-plugins-official` から入れた）、モデルは別名 `@review` と `@judge` の claude-opus-5-5（effort high）。目は、当時のワークフロー `review-change` に並べた形で動かした。
- 作業ツリーの確かめ: 呼び出し元の HOME と設定フォルダ。Claude Code は 2.1.340。AI を呼ばない、スクリプトのノード 1 つ（`mutates_checkout: false`）のワークフローを、確かめる操作ごとに 1 本動かした。

### 結果（ほかの人の道具に乗る目。実機で確かめた事実）

- **ステップの `skills:` に書いた同梱のスキル（`simplify`、`security-review`）とプラグインのスキル（`pr-review-toolkit:review-pr`）を、取り込んだステップの中で呼べた。`plugins:` だけを書いたステップでは、AI が手順の観点に合うプラグインの役を選び、`Agent` のツールで動かした**（役の名前は、AI に渡す文に無い）。
- **道具を呼べない（`plugins:` を外した）目は、ノードが成功し、状態 `tool-not-called` を返し、自分で見た指摘を代わりに返さなかった**。
- **プラグインが入っていないと、名指しした目のノードだけが AI を呼ぶ前に止まり、ほかの目は最後まで動いてから、ワークフローが失敗した。理由は `workflow get --verbose` に、止まったノードとプラグインの名前まで出て、結果の JSON には出なかった**。
- **使い捨ての HOME の Claude Code 2.1.339 では、既定のプラグインの一覧の名前が `anthropic-plugin-directory` で、`pr-review-toolkit@claude-plugins-official` は入れられなかった。`claude plugin marketplace add anthropics/claude-plugins-official` で一覧を足すと、その名前で入った**。頼っている所: [README の「必要なもの」](../README.md#必要なもの)。
- **`review-pr` が動かす役の数は、目の手順の文で変わった**（観点を絞る文では 1 つ、道具の観点の全部で見させる文では 6 つ）。頼っている所: `arsenal/materials/instructions/defects.md` と `arsenal/materials/runtime-notes/call-lens-tool.md`。
- **目の AI が役を裏で動かすと、結果が届く前に、一度出力（`tool-not-called`、指摘 0 件）を返したことがあった。Archon が待たせ、後で返した出力（指摘あり）に置き換わった**（Archon の文書 `reference/workflow-language.md` の「Claude waits for background work」の動き）。頼っている所: `engine/launch/archon-config.yaml` の `env:`。
- **セキュリティの目に `Agent` を渡すと、`security-review` は誤検知を外す下請けを別の会話で動かした。下請けが使ったツールは、目に渡したツール（読む物と `Bash`）の内で、打ったのは読むコマンドだけだった**。頼っている所: `steps/step-security.yaml` の `allowed_tools`。
- **`output_type` を書いた AI のノードは、実行ごとのフォルダに出力の写し（`nodes/<id>.md` と `nodes/<id>.meta.json`）を書くだけで、結果は、出力の札（`output_type`。出力の形の名前）を書かないときと同じだった**。

### 結果（作業ツリーの変化の見つけ方。実機で確かめた事実）

- **`mutates_checkout: false` のノードがファイルを書くと、ノードが失敗し、書いたパスを名指しした**（「``Node `p` declared `mutates_checkout: false` but modified the working tree: probe-written.txt``」）。書いたファイルは残った。
- **同じ欄で、ファイルを足して commit した、中身を変えない commit をした、別のブランチへ切り替えた（追跡しているファイルの中身が変わった）ときは、ノードもワークフローも成功した**。Archon の文書（`reference/workflow-language.md` のノードの `mutates_checkout`）が比べると書く物は、git の状態と、dirty か追跡していないパスの中身で、HEAD の移動は書かれていない。
- `arsenal/scripts/tree-state.ts` は、HEAD を比べに含めるので、どちらの commit とブランチの切り替えも見つける（テスト `arsenal/scripts/tree-state.test.ts`）。

### 未確認の点

- 目が道具を呼ばずに、自分で見て `done` を返す場合を、見分けられるか。`done` は目の自己申告である。
- 指摘が数十件を超える場合に、判定のステップの写しが落ちないか。
- macOS と Windows での、AI を呼ぶ実行。

## 検証 25: 同じリポジトリの作業ツリーを替えて動かすときの、Archon の登録

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: スキル `run-workflow` と [README の「動かないとき」](../README.md#動かないとき)の、Archon へのリポジトリの登録（作業フォルダのパスを覚えさせる）で断られたときに、登録のパスを付け替える先を作業ツリーの本体（git の primary checkout）にする直し方。作業ツリーが、本体のパスで登録しても通らないなら、この直し方では済まず、Archon に無い物を足す話になる（[方式設計書の 4.2](design.md#42-archon-に任せる機能とarsenal-が持つ機能)）。

目的: 同じリポジトリの作業ツリーを替えて動かすときに、Archon が登録で断る条件と、断られなくなる登録の形。2026-12-10。

方法（結果を変えうる条件）:

- 使い捨てのリポジトリ（本体 1 つと、そこから作った作業ツリー。リモートはローカルの bare リポジトリ）と、使い捨ての Archon の実行状態（`ARCHON_HOME`）か HOME。
- AI を呼ばないスクリプトのノード 1 つのワークフローを `archon workflow run --no-worktree` で、`review-change` を起動スクリプトから `--no-worktree` で（認証を渡さず、AI を呼ぶ前の `Credential preflight failed` まで進むかで）見た。

### 結果（実機で確かめた事実）

- **最初に作業ツリーから動かすと、Archon は、本体ではなく、その作業ツリーの場所を登録する**。`project add` を作業ツリーの中で打っても同じである。

- **作業ツリーが通るのは、登録の場所がその作業ツリー自身か、その本体のときだけである**。登録の場所が別の作業ツリー（同じ本体から作った物）だと、次で断られる（パスは使い捨ての物）。

  ```text
  Error: Cannot run workflow: project registration failed.
  Error: Project "repro/origin" is already registered at <tmp>/repro/wt1, a different clone of the same remote than <tmp>/repro/wt2. Two clones of one remote cannot be separate projects: use worktrees for parallel checkouts (`git worktree add` from <tmp>/repro/wt1, or run workflows with --branch). If this checkout replaces the registered one, run /update-project "repro/origin" "<tmp>/repro/wt2"
  ```

- **登録の場所の作業ツリーを消しても、Archon は登録を片付けず、同じ文面で断る**。

- **`/update-project` で本体へ付け替えると、ほかの作業ツリーも、付け替えた後に作った作業ツリーも通った**。本体を先に `project add <本体のパス>` で登録しても、同じく通った。`/update-project` は、起動スクリプトの `chat` で打て、AI を呼ばずに済んだ（Claude 用のプロバイダーを入れていないと、`chat` が断る）。

## 検証 26: `/update-project` の成否と、消えた登録先からの付け替え

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: スキル `run-workflow` の、登録で断られたときの付け替えの成否を、終了コードでなく打ち直しの結果で見る手順と、登録先が消えた場所でも付け替える手順。

方法（結果を変えうる条件）: 検証 25 と同じ使い捨てのリポジトリと `ARCHON_HOME` で、Archon を直に `archon chat '/update-project "<名前>" <パス>'` で打った。2026-12-10。

### 結果（実機で確かめた事実）

- **`/update-project` は、失敗しても終了コード 0 で、登録は変わらない**（プロバイダーが無い、付け替え先が無い、名前の登録が無い、の 3 通り）。
- **登録先の作業ツリーを `git worktree remove` で消した後でも、本体へ付け替えられた**。

## 検証 27: 会話から、ワークフローの終わりを裏で待つ

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: スキル `run-workflow` の 3 の、待つコマンドを Bash のツールの裏の実行で打ち、知らせが来たら出力の最後の JSON で見分け、時間の上限で止められたら同じコマンドを打ち直す手順。待つコマンドを止めると実行まで止まるなら、裏の時間の上限がある会話では、この手順は使えない。

方法（結果を変えうる条件）: Claude Code 2.1.341 の、裏で動く会話（agent view から開いた物。`-p` ではない）。Archon を直に、使い捨てのリポジトリ（リモートはローカルの bare リポジトリ）と使い捨ての `ARCHON_HOME` で打った。AI を呼ばないワークフロー（スクリプトのノードで 60 秒待ち、`wait:` の質問で止まり、回答の後にスクリプトのノードで 120 秒待って終わる）を `workflow run --no-worktree --detach --json` で起動した。2026-12-10。

### 結果（実機で確かめた事実）

- **待つコマンド（`workflow wait <実行 ID> --json`、`--timeout` なし）を裏の実行で打つと、質問で止まった所で終わり、知らせが会話に来た**。待つ間も、会話はほかのコマンドを打てた。出力の最後の JSON は、`result` が `attention`、`attention.kind` が `attention` で、質問の文と選択肢が入っていた。回答の後に、もう一度裏で待つと、実行の終わりで知らせが来た。
- **実行が動いているうちに打つと、待つコマンドは、最後の JSON の前に `{"ok":true,"action":"wait",...,"result":"waiting","observedStatus":"running"}` の 1 行を出した**。もう終わっていた実行では、この行は出なかった。
- **待つコマンドを途中で止めても（`timeout 5` で SIGTERM。終了コード 124）、実行は `running` のまま続いた**。
- この会話では、裏の実行にツールの `timeout` を 20000（20 秒）で付けても、待つコマンドは止められず、約 57 秒後に質問で終わった。Claude Code の文書が、裏の実行に上限が無いとする会話（端末などから使う手元の会話）と同じ動きである。

### 未確認の点

- 裏の実行に時間の上限がある会話（`-p` など）で、上限で止められた知らせが来て、打ち直して続けられるか。止める動きと知らせの文面は、Claude Code の文書（tools-reference の「Time limit for background commands」）にある。

## 検証 28: AI のノードが、画像のファイルを開いて中身を読めるか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: 画面の画像を見る AI のノード（画面の目と、UX の動かす場面を決めるステップ）に、画像の絶対パスを入力の文で渡し、`Read` のツールで開かせる形。読めないなら、画像を AI のノードに渡す別の道（Archon に無い物）が要り、画面の見た目を講評するワークフローが作れない。

目的: `allowed_tools: [Read]` の AI のノードが、入力で渡されたパスの PNG を、画像として読めるか。2026-12-10。

方法（結果を変えうる条件）:

- Claude Code は 2.1.341。AI のノードは別名 `@review`（claude-opus-5-5、effort high）。認証は、呼び出し元の層が、自分の子プロセスの環境変数に入れて渡した（検証 23 の形）。
- 使い捨てのリポジトリで、起動スクリプトから `--no-worktree` で、AI のノード 1 つのステップを取り込んだワークフローを動かした。入力は、画面を撮った PNG（900×800）の絶対パスだけである。
- 頼みは、画像の上の見出しにある題と費用を、書かれたとおりに返すことと、どう読んだかを返すこと。費用の字（`$3.77`）は、ファイルの名前にも、渡した文にも無く、画像の画素にだけある。

### 結果（実機で確かめた事実）

- **AI のノードは、`Read` で PNG を開き、画素にだけある字を正しく返した**（題 `group-findings`、費用 `$3.77`）。ノードは 5.6 秒、費用は約 0.03 ドルだった。

## 検証 29: 続きの問いのノードが、前のノードの会話を覚えていて、キャッシュから読む条件

変わる決定: [開発ルール 3.6](rules.md#36-同じ-ai-への続きの問いはステップの中で同じ会話に出す) の、続きの問いをステップの中の 2 つ目の AI のノード（`context: { resume: run }`）で出す形と、検査 `step-has-the-shape` が、続きのノードの値（`output_format` を含む）を 1 つ目と同じにさせる決まり。分岐した会話が前の会話を覚えていないなら、この形では続きの問いにならない。出力の形が違ってもキャッシュから読めるなら、同じにさせる決まりは要らない。

目的: 続きのノードが、1 つ目のノードで読んだ物と自分の答えを覚えているか。続きのノード自身の `systemPrompt` と道具の制限と出力の形が効くか。1 つ目の会話を、プロンプトのキャッシュから読むか。2026-12-10。

方法（結果を変えうる条件）:

- Archon v0.18.0、Claude Code 2.1.341（会話の記録の版）。認証は、呼び出し元の層が子の環境に入れた OAuth トークン。
- 覚えているか: 使い捨てのリポジトリで、1 つ目（`context: fresh`、Read だけ、出力の形あり）がファイルの中のランダムな値を読み、2 つ目（`context: { resume: <1 つ目> }`、道具なし、別の `systemPrompt`、別の出力の形）が道具を使わずにその値を答えるかを見た。モデルは haiku。取り込んだワークフローの中の 2 つのノードと、取り込んだノードを親から名指す形の、両方で動かした。
- キャッシュ: 起動スクリプトから、1 つ目と 2 つ目の組を 2 つ並べたワークフローを動かした（haiku。1 つ目が文書 2 本を読む。片方の組は 2 つのノードの出力の形が同じ、もう片方は違う）。PR #68 の差分を判定するステップの試しの版（opus、effort high。2 つ目だけ出力の形が違う）も見た。値は、Claude Code の会話の記録（`projects/` の下の JSONL）の、要求ごとの `usage` と、要求の頭の記録（`api-request-shape`）から取った。

### 結果（実機で確かめた事実）

- **2 つ目は、道具を使わずに、1 つ目が読んだ値と 1 つ目の答えを正しく返した**。2 つ目の `systemPrompt` の指示にも従い、両方が出力の形どおりの値を返した。2 つ目の会話は、1 つ目の記録を写して `SessionStart:fork` で始まる別の会話で、1 つ目の会話は変わらない。
- **出力の形が違うと、キャッシュは全部外れた**。出力の形は、道具（`StructuredOutput`）の定義として要求の頭に入り、道具は要求の先頭に来る。2 つ目の最初の要求は、判定の試しの版で、キャッシュから読んだのが 0、新しく書いたのが 214,687 トークンだった（1 つ目の最後の要求は、読んだのが 166,019、書いたのが 18,777。2 つの要求の頭は、`StructuredOutput` の定義だけが違った）。1 つ目が終わってから 2 つ目の最初の要求までは 2 秒で、キャッシュの寿命（記録では 1 時間の物）の中である。
- **出力の形が同じなら、キャッシュから読んだ**。haiku の組で、2 つ目の最初の要求は、読んだのが 63,500、新しく書いたのが 594 トークンだった。形が違う組は、読んだのが 0、書いたのが 63,643 だった。

## 検証 30: 複数の目の指摘を束ねる AI が、指摘を配列の位置で指すとき、数え違えるか

変わる決定: 指摘を束ねる AI に、指摘を写させず、目の名前と番号で指させる形（`arsenal/components/step-merge-findings.yaml`）と、指す番号を AI に数えさせず、スクリプトが振って渡す形（`arsenal/scripts/number-findings.ts`）。束ねから落ちた指摘と、無い指摘を指す束ねで、実行ごと失敗させる決まり（`arsenal/scripts/pick-fixes.ts`）は変えない。失敗が増えたら、この決まりを見直す材料にする。

目的: 束ねる AI が、目ごとの出力の JSON をそのまま読み、指摘を `findings` の配列の位置（0 から数える）で指すとき、位置を誤るか。2026-12-10。

方法（結果を変えうる条件）:

- Claude Code は 2.1.341。束ねる AI は別名 `@merge`（claude-opus-5-5、effort medium）。入力は、目の名前の見出しの下に、目ごとの出力の JSON を置いた文。
- 画面の見た目を講評するワークフロー（`design-review`）を、同じ 1 枚の HTML にかけた実行のうち、束ねまで進んだ 7 回。1 回目から 6 回目は、束ねる AI が目ごとの出力の JSON から位置を数える形、7 回目は、番号をスクリプトが振って渡す形である。

### 結果（実機で確かめた事実）

| 回  | 目の数 | 指摘の数（全部） | 一番多い目の指摘の数 | 束ね                               |
| --- | ------ | ---------------- | -------------------- | ---------------------------------- |
| 1   | 5      | 15               | 3                    | 通った                             |
| 2   | 5      | 69               | 19                   | 通った                             |
| 3   | 6      | 82               | 22                   | 通った                             |
| 4   | 6      | 86               | 22                   | 通った                             |
| 5   | 5      | 66               | 19                   | 通った                             |
| 6   | 5      | 84               | 35                   | 無い番号を指した                   |
| 7   | 5      | 74               | 21                   | 通った（番号をスクリプトが振る形） |

- **位置を数える形の 6 回のうち 1 回、無い番号を指し、選ぶスクリプトが失敗させた**。指摘が 35 件（番号は 0 から 34）の目に、35 番を指した。その目は、ページを動かして総当たりで測った UX の目で、1 つの目の指摘の数が、ほかの回の倍近くあった。

## 検証 31: 実行の記録から、ステップごとの出来事と、AI に渡した文を引けるか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: [方式設計書の「置き場と依存の向き」](design.md#5-置き場と依存の向き)の、実行の再生（`engine/replay/`）が、Archon の内部の置き場（実行ごとのフォルダの `.archon/`、データベース、定義の写し）と Claude Code の会話の記録を読まずに、`workflow get --json --verbose` と `workflow logs` だけを読む決定と、AI に渡した文を定義から組み直す決定。

目的: 実行の再生が読む物を、Archon の文書にあるコマンドの出力だけにできるか。組み直した文が、実際に渡った文と合うか。2026-12-10。

方法（結果を変えうる条件）:

- 呼び出し元の HOME と設定フォルダ。起動スクリプトから、終わった実行に `workflow get <実行 ID> --json --verbose` と `workflow logs <実行 ID>` を打った。実行は、この機械のArchon のホームにあった物（ワークフロー `group-findings` と `review-change`。成功と失敗）。
- 組み直した文の突き合わせ: 5 本の実行（`group-findings` 4 本、`review-change` 1 本。AI のノードは合わせて 29）の、組み直した `prompt` を、その実行の作業ツリーの Claude Code の会話の記録の、最初の利用者の発言と比べた。

### 結果（実機で確かめた事実）

- **`workflow get --json --verbose` の `nodes` は、AI のノードの出力（構造化した答えの JSON）を全文で持っていた**（判定の答えの 59,057 字が、`outputTruncated: false` で入っていた）。スクリプトの出力の行（`workflow logs` の `exec_output`）がどこまで持つかは、Archon の文書 `guides/script-nodes.md` にある。頼っている所: `engine/replay/timeline.ts`。
- **実行に渡した入力の値は、`workflow get --json` の `metadata.inputs` にあった**。文書に書かれた欄ではない（[開発ルール 4.4](rules.md#44-archon-の文書に書かれた動きだけに頼る)）。
- **`workflow logs` の `provider_event` の `event` の欄**: ツールの呼び出しは `tool_call`（`toolCallId`、`name`、`rawInput`）、失敗は `tool_call_update`（`status: failed`、`output`）、発言は `agent_message_chunk`（`text`）、サブエージェントは `subtask`（`status` が `started`・`running`・`completed`、`parentToolCallId`、`running` に `lastToolName`、`completed` に `summary`）、Archon の注意は `warning`（`code`、`message`）だった。構造化した答えは、`name` が `StructuredOutput` の呼び出しの `rawInput` に入る。
- **サブエージェントの返事は、記録に 2 度入った**。頼んだ AI の発言（`agent_message_chunk`）と、`subtask` の `completed` の `summary` に、同じ字で入る。
- **答えを 2 度出した AI のノードがあった**（`simplify__run`。PR #61 の前のワークフロー）。`workflow get` の出力は、後の答えと同じだった。
- **組み直した `prompt` は、5 本の実行の 29 か所のすべてで、会話の記録の最初の発言と一致した**（末尾の改行の違いを除く）。組み直しに使ったのは、その時点の定義の YAML と、`workflow get` の、部品をつなぐノードの出力と前のノードの出力と `metadata.inputs` である。

## 検証 32: 入口のスキルの説明を最初の段落だけにしても、頼み方で選ばれ、細かい事は本文から読まれるか

変わる決定: [方式設計書の 9.3](design.md#93-会話からの入口プラグインとスキル) の、入口のスキルの説明を、ワークフローの定義の `description` の最初の段落（何をするかと、いつ使うか）だけから作り、`description` の全文（起動のオプション、返す物、失敗する条件、使う人に聞く事を含む）は、スキルの本文に入れて、スキルが呼ばれた後に読ませる形。選ばれないか、本文の指示が守られないなら、説明に入れる物を決め直す。

目的: 説明を短くしたスキルが、「arsenal で、…して」の頼みで選ばれるか。説明から外した指示（推測せずに聞く、など）が、呼ばれた後に守られるか。直す前の説明が、スキルの一覧で切れていたか。2026-12-11。

方法（結果を変えうる条件）:

- Claude Code は 2.1.345。会話は `claude -p "<頼み>"` で開いた。会話のモデルは指定しない既定（一覧を書き出させる問いだけ sonnet）。
- 使い捨ての設定フォルダ（`CLAUDE_CONFIG_DIR`）に、ほかのプラグインを入れず、arsenal を `--plugin-dir` で読ませた。会話の認証は、OAuth トークンの環境変数で渡した。
- 対象は、`main` から分かれたブランチに小さな変更（使われない関数を足す）を持ち、リモートがあり、その `HEAD` が `main` の使い捨てのリポジトリ。検査のコマンドは、どの文書にも書いていない。
- 選ばれるかと、付けるオプションは、権限の確かめで起動のコマンドが止まる既定の権限で見た。起動まで見る 1 回（`find-removable`）だけ、権限を飛ばした。

### 結果（実機で確かめた事実）

- **直す前は、スキルの一覧で説明が切れていた**: `simplify-loop` は「Ask the user for that…」、`design-review` は「Optional: --input cons…」で切れ、その先が会話の AI に見えなかった。直した後は、4 つとも最後まで見えた。
- **頼み方で選ばれた**: 「arsenal で、この変更をレビューして」で `arsenal:deep-review`、「arsenal で、この変更を簡素化して」で `arsenal:simplify-loop`、「arsenal で、add.ts の中にごっそり消せる所がないか探して」で `arsenal:find-removable` が選ばれた。説明の書き出しを三人称（`Reviews …`、`Looks for …`）に直した後も、レビューと、消せる所を探す頼みで、同じスキルが選ばれた。
- **説明から外した指示は、本文から読まれて守られた**: `simplify-loop` では、検査のコマンドを文書から探し、無いので推測せずに使う人に聞いて、起動しなかった。`deep-review` では、目的の文書を推測で書かずに聞いた。`find-removable` では、`--no-worktree --input paths="add.ts"` を付けて起動した（認証が会話から打つコマンドに届かず、手順どおり止まった。検証 17 と同じ）。

## 検証 33: 対象のリポジトリの `AGENTS.md` が、AI のノードに入るか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: [起動スクリプトの仕様の 4 章](specs/launch.md#4-呼び出し元の設定を入れない方法)の、読み込む設定の範囲を空にすれば、対象のリポジトリの `AGENTS.md` も AI のノードに入らず、止めるための設定を足さない決定と、[開発ルール](rules.md) の冒頭の、決まりは部品で渡す前提。入るなら、Claude Code の文書の設定（memory の「Choose which instruction files load」）で止める形を足す。

目的: Claude Code は v2.1.277 から、作業フォルダとその上に `CLAUDE.md` が無いときに `AGENTS.md` を読む（Claude Code の文書 memory の「AGENTS.md」。変更履歴の 2.1.277）。範囲を空にした AI のノードにも入るか。2026-12-11。

方法（結果を変えうる条件）:

- Claude Code は 2.1.345（AI のノードの会話の記録の版。入口は `sdk-ts`）。モデルは haiku。認証は、呼び出し元の層が起動スクリプトの子の環境に足した（検証 23 の形）。
- 対象は、使い捨てのリポジトリで、根の `AGENTS.md` と、下のフォルダ（`sub/`）の `AGENTS.md` に、それぞれ別の合言葉を書いた。対象とその上のフォルダには、`CLAUDE.md`、`.claude/CLAUDE.md`、`CLAUDE.local.md` を置かなかった（あると `AGENTS.md` を読まないため。Claude Code の文書）。
- 起動スクリプトから、その場（`--no-worktree`）で、AI のノード 1 つのワークフローを動かした。ノードは `systemPrompt` を持ち、`Read` だけで、`sub/` のファイルを 1 つ読んだ。ワークツリーを作る形は、対象の写しの根に同じ `AGENTS.md` があるだけなので、動かしていない。
- 対照に、範囲を「ユーザーとプロジェクト」（Archon が許す最も広い範囲）にしたノードと、同じフォルダで、範囲を指定しない `claude -p` を動かした。
- 入ったかは、AI の答えではなく、呼び出し元の設定フォルダに残った会話の記録の、指示ファイルの添付（`instructions`）で見た。

### 結果（実機で確かめた事実）

- **範囲が空のノードには、根の `AGENTS.md` も、読んだファイルの下のフォルダの `AGENTS.md` も、入らなかった**。指示ファイルの添付そのものが無かった。
- **範囲を「ユーザーとプロジェクト」にしたノードにも、`AGENTS.md` は入らなかった**。入ったのは、呼び出し元の設定フォルダの `CLAUDE.md` だけだった。なぜ入らないかは、Claude Code の文書にも Agent SDK の文書にも無いので、頼らない（[開発ルール 4.4](rules.md#44-archon-の文書に書かれた動きだけに頼る)）。
- **範囲を指定しない `claude -p` には、根の `AGENTS.md` が入った**（指示ファイルの添付に、種類 `Project` で載った）。同じ版の Claude Code が、この対象の `AGENTS.md` を読む形であることの対照である。
- 費用は、2 回の実行で合わせて約 0.0031 ドルだった（`claude -p` は、認証が届かず AI を呼ぶ前に止まったが、会話の記録に添付は残った）。

## 検証 34: `loop_group` の中のスクリプトのノードに、`$LOOP_PREV.<ノード>.output` が何として渡るか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: ワークフロー `compare-world` の言い直しの繰り返しで、前の回の確かめの結果（差し戻した訳と、決まった行を書いたファイルのパス）を、`$LOOP_PREV.check.output` で次の回のスクリプト（`check-restate`）に渡し、スクリプトが最初の回を空の入力で見分ける形。渡り方が違えば、回をまたぐ受け継ぎを、別の形（Archon の文書の「Binding every output of a type」など）で作り直す。

目的: Archon の文書は、`$LOOP_PREV` が最初の回に何に置き換わるかと、2 回目からスクリプトのノードの出力の JSON が丸ごと渡るかを書いていない。フィクスチャ（`workflow test`）は `until_bash` を動かさず、2 回目に入らないので確かめられない。2026-12-10。

方法（結果を変えうる条件）:

- Archon は v0.18.0。起動スクリプトから、その場で `compare-world` を動かした（実行 `ef4311c3`）。題材は PR #83 の差分で、言い直しの 1 回目で差し戻しが出て、2 回目に入った。
- 確かめは、`workflow get --verbose` の、繰り返しの回ごとのノードの出力で見た。スクリプトは、前の回の出力（`INPUTS_PREV`）を JSON として読み、その `round` に 1 を足した値を返す。読めなければ失敗し、空なら 0 から数える。

### 結果（実機で確かめた事実）

- **最初の回は、空として渡った**: 1 回目の `check` は失敗せずに `round` を 1 と返した（`JSON.parse` は、置き換わらない字のままの `$LOOP_PREV...` では失敗する）。
- **2 回目は、前の回の出力が JSON として渡った**: 2 回目の `check` は `round` を 2 と返した（前の回の出力を JSON として読み、その `round` の 1 を受け取った）。

## 検証 35: 実行の記録で、繰り返しの中のノードが、どの名前で、どの回の物として出るか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: 実行の再生（`engine/replay/archon.ts` の `inLoops` と `readUntil`）が、繰り返しの中のノードの記録の行を、実行の要約の名前（`<繰り返しの id>.<ノード>`）と回に結び付ける形。名前の付き方か、回を持つ行が違えば、結び付け方を作り直す。

目的: Archon の文書は、実行の要約と `loop_rounds` のノードの名前（`<繰り返しの id>.<ノード>`。`reference/cli.md` の `workflow runs` と `workflow get`）は書いているが、`workflow logs` の行の `step` の名前と、どの行が回を持つかを書いていない。2026-12-12。

方法（結果を変えうる条件）:

- Archon は v0.18.0。起動スクリプトから、終わった `compare-world` の実行 `fdc7d865` に `workflow logs` と `workflow get --json --verbose` を打った。言い直しの繰り返し（`restate`）が 3 回動いた実行である。

### 結果（実機で確かめた事実）

- **`node_start` と `node_complete` の行は、`step` が繰り返しの id の無い名前（`restated__run`、`check`）で、`execution.invocation.loopPath` に繰り返しの id と回（`[{ "groupId": "restate", "iteration": 1 }]`）を持った**。
- **`exec_output` の行は、`step` が繰り返しの id の無い名前で、`execution` を持たなかった**（回が行から分からない）。
- **`provider_event` の行は、`step` が繰り返しの id の付いた名前（`restate.restated__run`）で、`execution` を持たなかった**。
- **繰り返しのノード自身は、`step` が繰り返しの id の `node_start` と `node_complete` の行を、`execution` 無しで持った**。
- **繰り返しの抜ける条件（`until_bash`）は、回ごとに、`step` が `<繰り返しの id>-iteration-<回>`、`content` が `<until_bash>` の `exec_output` の行になり、`exit_code` に終了コードを持った**（1、1、0）。
- 回ごとのノードの出力は、Archon の文書 `reference/cli.md` の `workflow get` にある `loop_rounds` のとおりだった。

## 検証 36: 大きな `with:` の値を受け取るスクリプトのノードが、Linux で起動できるか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: スクリプトの出力のうち、変更の大きさにつれて育つ値を、実行ごとのフォルダ（`$ARTIFACTS_DIR`）にファイルで書き、次のスクリプトにはパスを渡す形（`arsenal/scripts/run-file.ts` と、それを使うスクリプト）。Archon が大きな値を環境変数のほかの道で渡すようになれば、この形は要らない。残る分（AI の出力と、ステップへの入力）をどうするかは、[方式設計書の「決めていない事項」](design.md#決めていない事項)にある。

目的: Archon の文書は、`with:` の値をスクリプトに環境変数（`INPUTS_<名前>`）で渡すと書くが、大きさの上限を書いていない。2026-12-12 に、`compare-world` の `tally` が大きな変更で落ちた（issue #156）。

方法（結果を変えうる条件）:

- Archon は v0.18.0、OS は Linux（arm64、ページの大きさは 4,096 バイト）、bun は 1.4.5。落ちた実行は `7e658091`（約 500 行の Markdown 1 本と SVG 5 枚を足した変更）。
- 各ノードの出力の大きさは、その実行の記録で測った。落ちたノードを、同じ値を環境変数にした `Bun.spawnSync` で起こし直した。
- 上限の境は、環境変数 1 本（`X=` と値）の値の長さを変えて、子プロセスを起こして測った。

### 結果（実機で確かめた事実）

- **環境変数 1 つ（名前、`=`、値、末尾の NUL）が 131,072 バイトを超えると、スクリプトのノードが起動できない**: 実行は `Script node 'tally' failed [error E2BIG]: E2BIG: argument list too long, posix_spawn 'bun'` で落ちた。`tally` の `with:` の `paired`（`pair` の出力）は 160,522 バイトだった。同じ値で起こし直すと、同じ誤りが出た。値の長さが 131,069 字なら起動でき、131,070 字では起動できなかった（`X=` と末尾の NUL を足して 131,072 バイト）。
- **環境変数のまま残る値の、記録の中の一番大きな物**（上限の 131,072 バイトに対する割合）:
  - `deep-review` の判定のステップへの入力（目の指摘の全部）: 約 103 KB（約 8 割）
  - `compare-world` の違いを束ねるステップへの入力（`tally` の `differs`）: 約 83 KB（約 6 割）
  - `compare-world` の探すステップの出力（`recheck` と `pair` が受け取る）: 75,614 バイト（約 6 割）
  - `compare-world` の比べるステップへの入力（`pair` の `compare` と依頼の行）: 約 75 KB（約 6 割）
  - `compare-world` の比べるステップの出力（`tally` が受け取る）: 49,493 バイト（約 4 割）
  - `design-review` の目の出力の全部（`number` と `pick` が受け取る）: 39,912 バイト（約 3 割）

## 検証 37: `loop_group` の中で、`when:` で飛ばしたノードを `if_skipped` で受けるノードが、2 回目の回にも同じに動くか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: ワークフロー `simplify-loop` の繰り返しの中で、パス（`paths`）の指定があれば変更を集める段（`collect`）を `when:` で飛ばし、後へ渡す変更を決める段（`pick-change`）が `trigger_rule: all_done` と `if_skipped` で受けて、回ごとに指定した物を読み直す形。2 回目から動きが違えば、繰り返しの前で 1 回だけ決める形などに作り直す。

目的: Archon の文書は、繰り返しの本体を回ごとに丸ごと動かすこと（`guides/loop-nodes.md` の「How it works」）と、本体のノードの `when:` を書いているが、本体の中の `if_skipped` を書いていない。フィクスチャ（`workflow test`）は `until_bash` を動かさず、2 回目に入らないので確かめられない（検証 34 と同じ）。2026-12-12。

方法（結果を変えうる条件）:

- Archon は v0.18.0、Claude Code は 2.1.346。直すステップのモデルは sonnet（`arsenal/aliases.yaml` の `@fix`）。起動スクリプトから、その場（`--no-worktree`）で `simplify-loop` を `--input paths=src/calc.ts --input gate='bun test'` で動かした（実行 `cd20aad2`）。
- 対象は、使い捨てのリポジトリ（main だけで、`origin` もブランチの変更も無い）。`src/calc.ts` に、同じ形の関数を 3 つ置いた。
- 確かめは、`workflow get --json --verbose` の `loop_rounds`（回ごとのノードの状態と出力）と、作業ツリーの差分で見た。

### 結果（実機で確かめた事実）

- **2 回とも、`collect` は `when_condition` で飛ばされ、`pick-change` は `if_skipped` の値を受けて完了した**: 1 回目に中心の実のある直しが 1 つあり（`count` が 1）、2 回目に入った。2 回目の `count` は 0 で、繰り返しを抜けた（止まった訳は `declined`）。
- **2 回目の `pick-change` は、1 回目の直しの後の作業ツリーを読んだ**: 2 回目の指摘は、1 回目に足した関数（3 つを 1 つにまとめた物）について書いていた。

## 検証 38: 文書を指定して簡素化を繰り返すと、AI が指摘をどの場所に分け、繰り返しが何回まわるか

変わる決定: ワークフロー `simplify-loop` で、パス（`paths`）を指定したとき、その下のファイルへの指摘を、AI の申告した場所によらず中心に数える形（`arsenal/scripts/finding.ts` の `onCore`）。AI が指定した文書への指摘を中心に分けるなら、この形は要らない。

目的: 指摘の場所（中心・端）の分け方の部品（`knowledge/review/finding-weight`）は、文書を端に挙げる。文書を指定した実行が 1 回で止まるかは、AI の分け方による。2026-12-12。

方法（結果を変えうる条件）:

- Archon は v0.18.0、Claude Code は 2.1.346。直すステップのモデルは sonnet（`arsenal/aliases.yaml` の `@fix`）。
- 対象は arsenal 自身の使い捨ての worktree（PR #167 のブランチの写し）。起動スクリプトから、その場（`--no-worktree`）で `simplify-loop` を `--input paths=docs/design.md --input gate='true'` で動かした。
- 直す前の版（実行 `a9484033`、約 2.6 ドル）と、直した版（実行 `cced735c`、約 6.0 ドル）で、1 回ずつ動かした。回ごとの数は、`workflow get --json --verbose` の `loop_rounds` で見た。

### 結果（実機で確かめた事実）

- **直す前の版は、1 回で止まった**: 1 回目の指摘は 36 件（実のある 9、ささい 27）で、AI は 33 件を端、3 件を中心に分けた。直した実のある指摘は端の 1 件だけで、`count` は 0、止まった訳は `declined` だった。
- **直した版は、2 回目に入った**: 1 回目に直した実のある指摘は 2 件（AI の申告で中心 1、端 1）で、`count` は 2 だった（端の 1 件も数えた）。2 回目の `count` は 0 で、止まった訳は `declined` だった。
- **費用は、回ごとに約 3 ドルで、2 回目も安くならなかった**: 対象の `docs/design.md` は 120,550 バイト。費用と時間のほぼ全部は直すステップ（`fix__run`）だった。直す前の版の 1 回目は 2.64 ドル（186 秒）。直した版の 2 回目は 3.33 ドル（271 秒）、1 回目は全体の 5.98 ドルから 2 回目を引いて約 2.65 ドル（209 秒。`workflow get` は、繰り返しの中のノードの費用を最後の回の分だけ持つ）。675 バイトのコードのファイルでは、1 回あたり約 0.1 ドルだった（実行 `cd20aad2`）。
- 直した版の 1 回目には、AI が中心と申告した直しもあったので、2 回目に入ったのは、端の指摘を中心に数えたことだけによるのではない。

## 検証 40: スクリプトのノードに、取り込んだステップの名前が渡るか

変わる決定: 流れのファイルを、組み立てのコードがステップの名前で自動で拾う形を採らなかった訳（[方式設計書の 7.3](design.md#73-この構成にした理由) の選ばなかった案）。名前が渡るなら、ステップの YAML も展開も変えずに拾える。

目的: Archon の文書 `guides/script-nodes.md` は、スクリプトのノードに渡る環境変数のうち、`with:` の値と成果物の置き場は書いているが、取り込んだステップの名前が渡るかを書いていない。2026-12-14。

方法（結果を変えうる条件）:

- Archon は v0.18.0。起動スクリプトから、その場（`--no-worktree`）で、使い捨てのワークフロー 1 つ（commit していない。AI を呼ばない）を動かした（実行 `9d4f7325`）。ワークフローは、ノード `inner` で、ステップ `step-probe-env` を取り込み、そのステップのスクリプトのノード `dump` が、受け取った環境変数を JSON で返す。

### 結果（実機で確かめた事実）

- **ステップの名前（`step-probe-env`）は、どの環境変数にも無かった**。
- `ARCHON_NODE_EXECUTION` の `path` は `inner__dump` で、取り込んだ側のノードの id と、ステップの中のノードの id だけを持った。
- ほかに渡った物は、`PACK_DIR`、`INPUTS_<名前>`、`ARTIFACTS_DIR`、`WORKFLOW_ID`、`NODE_OUTCOMES_FILE`、`NODE_SCRATCH_DIR`、`ARCHON_RUN_REPOSITORY` などで、どれもステップを名指さない。

## 検証 41: 分野の地図に、反証・狙った探し・知識の見立てを足すと、物差しの答えと地図の大きさと費用がどう変わるか

変わる決定: 分野の地図の段（いまは `compare-world` の段。検証の時はワークフロー `map-field`）の、反証で粒を割る段（refute）、空いた所を狙って探す段（hunt）、知識だけの見立ての段（guess）を置く事（`compare-world` の定義の頭の「分野の地図の段」）と、重なった項目を束ねる段を持たない事（同じ所の「持たない物」）。3 つを入れても物差しの答えが変わらず、費用だけが増えるなら、3 つは外せる。

目的: 答えが事実で分かっている 2 つの試し（`arsenal/tests/weapons/map-field/` の `nightly.trial.yaml` と `pipeline.trial.yaml`）と、観点ごとの地図を、3 つを入れる前の版と入れた後の版で動かして比べる。2026-12-14。

方法（結果を変えうる条件）:

- Archon は v0.18.0。モデルは別名のとおり（`arsenal/aliases.yaml`。地図を作る役と崩しにかける役は opus、探す役と見立てる役は sonnet）。分野は「Evaluating the quality of the outputs of applications built on large language models (LLM evaluation)」。
- 入れる前の版は commit 700d0cf、入れた後の版は commit 9cbe0ca（どちらも PR #174 のブランチ。部品を `arsenal/prompts/` に振り分ける前で、AI に渡る文は振り分けた後と同じ）。どちらも使い捨ての worktree から、その場（`--no-worktree`）で動かした。
- 試しは、書かれていなかった前提の問いに「分からないまま進める」で答えた。観点ごとの地図は、こちらの物を渡さずに動かした（入れる前は観点ごとに 3 回、入れた後は観点ごとに 2 回。入れた後の 3 回目は、この記録を書くまでに終わらなかった）。

### 結果（実機で確かめた事実）

- **夜をまたぐ比べの試しは、どちらの版でも答えが出た**: こちらにだけある問題として「古い夜のジョブを待つ」、世界の代わりのやり方として、新旧を必要なときに回して比べる形、決め手の確かめとして「古い評価のジョブを、定時の外に必要なときに起動できるか」が、どちらの版にも出た。
- **評価パイプラインの欠けの試しは、入れた後の版でだけ、ほぼ出た**: 入れる前は、リリース前に点で止める判定は欠けとして出ず（週ごとの会議で見る形の代わりのやり方としてだけ出た）、判定役の較正は出なかった。入れた後は「CI で、使う側が決めた線で止めるリリースの門」が部品の区分の欠けとして、「判定役を人のラベルに合わせる」が自前の区分の欠けとして出た（試しが期待した区分は、どちらも部品）。
- **地図は 2 倍以上になり、部品の区分が増えた**: こちらの物を渡さない回で、入れる前は 16〜21 項目（汎用品 7〜19、部品 1〜15）、入れた後は 41〜51 項目（汎用品 9〜15、部品 14〜28）だった。崩しにかける段は 1 回に 36〜60 の答えを返し、夜をまたぐ試しでは 40 の答えのうち 9 が割る答えだった。
- **費用は 1 回あたり約 3.5 倍になった**: こちらの物を渡さない回で、入れる前は 1.31〜2.12 ドル（検索 12〜28 回、取得 14〜21 回）、入れた後は 6.39〜7.13 ドル（検索 67〜89 回、取得 54〜66 回）、時間は約 11〜12 分だった。試しの回は、入れる前が 2.38〜2.41 ドル、入れた後が 6.70〜8.73 ドルだった。
- **割った項目が重なった**: 入れた後の夜をまたぐ試しでは、世界にあってこちらに無い物が 43 件で、同じ物（合格の線で止めるスクリプト、個人情報を隠す仕組み）がそれぞれ 3 回出た。

## 検証 42: 質問と並んだ段が動いている間に答えると、続きが動くか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: [方式設計書の 10 章](design.md#10-人への質問と再開) の、実行の途中で止めて人に聞かない事（分野の地図の段〔検証の時はワークフロー `map-field`〕から、前提を聞く段を外した事）。答えれば並んだ段が終わった後に続きが動くなら、聞く段を置き直せる。

方法（結果を変えうる条件）: Archon v0.18.0 を直に、使い捨てのリポジトリ（リモートはローカルの bare リポジトリ）と使い捨ての `ARCHON_HOME` で打った。AI を呼ばないワークフローを 2 つ、`workflow run --no-worktree --detach --json` で起動した。並ぶ形は、スクリプトのノード（40 秒待つ）と `wait:` の質問（`form: select`）が依存なしで並び、両方の後にスクリプトのノードが動く。並ばない形は、スクリプトのノード（3 秒）の後に質問、その後にスクリプトのノードが動く。答えは `workflow respond <実行 ID> <選択肢の ID> "<コメント>" --detach --json` で返した。2026-12-14。

### 結果（実機で確かめた事実）

- **並ばない形では、答えると続きが動き、実行は終わった**。
- **並ぶ形では、40 秒のノードが動いている間に、待つコマンドは質問で戻り、`workflow get` の `status` は `paused` だった**。
- **そのときに答えると、続きは動かなかった**。答えのコマンドの出力は `"ok": true`、`"continues": true` だった。答えの子のログ（`ARCHON_HOME/logs/detached-run-<実行 ID>.log`）は、`Run <実行 ID> is already continuing in another process.` で終わった。40 秒のノードが終わった後も、実行は `paused` のままで、`metadata.wait` に答え（`answer` と `answeredAt`）が入っていた。待つコマンドは戻らず、`--timeout 5` を付けると `result` が `deadline`（終了コード 3）で戻った。`workflow attention --json` は、`kind` が `no_waker` の項目の `continuations` に、この実行を挙げた。
- **並んだノードが動いている間の `workflow resume <実行 ID> --detach --json` は断られ、実行は変わらなかった**（`"ok": false`、`Detached resume acceptance was not confirmed`。子の出力は同じ `already continuing` の行）。
- **並んだノードが終わった後の `workflow resume <実行 ID> --detach --json` は続きを動かし、実行は `completed` になった**。
- `map-field` に subject を渡して、起動スクリプトから動かした実行（PR #174 の作業の 3 件と、issue #196 の作業の 1 件。実行状態は使う人の `~/.arsenal/archon-home`）の答えの子のログにも、同じ `already continuing` の行が残り、どれも後で打った `workflow resume` で終わった。

## 検証 43: 変更を世の中と比べるワークフローと分野の地図を、同じ変更にかけると、どこが重なり、「相手が無い」がどう出るか

変わる決定: `compare-world` が、1 枚の地図を前に置くのでなく、変更の問題の種類を分野で束ね、分野ごとに地図を組む事（`compare-world` の定義の頭の、issue #193 の項）。変更の問題の種類の大半が 1 つの分野に収まるなら、1 枚の地図で足りる。

目的: 文書を見る目を足した変更（PR #147、head c16fb78）に 2 つをかけ、重なり、片方にしか無い物、前提に使える所を並べる。2026-12-14。

方法（結果を変えうる条件）:

- Archon は v0.18.0。モデルは別名のとおり（`arsenal/aliases.yaml`）。どちらも、PR #147 の head の使い捨ての worktree から、その場（`--no-worktree`）で、各 1 回動かした。
- `compare-world` は commit 7a5ba8b の定義で、目的に PR #147 の本文を渡した。
- `map-field` は commit 74eac3c の定義で、観点は system、分野は「AI review of the documentation that a code change adds or edits in a software pull request (documentation review in docs-as-code)」、subject は PR #147 が足した 3 つのファイルのパスと、前提の 5 文（文書の目が分野で、変更をレビューするワークフローはその上の層、など）を渡した。

### 結果（実機で確かめた事実）

- **`compare-world` は、問題の種類を 8 つ返し、そのうち地図の分野の中に入るのは 3 つだった**（文書を見る目、文書の文の判定、対象のリポジトリの決まりを読む事）。残りの 5 つ（並んだ目の出力の形、並びの枝の足し方、組み立てたプロンプトの試験、AI の段を足したワークフローの試験、生成した写しの同期）は分野の外だった。
- **`compare-world` で、製品の行は 25 行で、見つからなかった行は 0 だった**。すべての行のうち、見つからなかった 9 行は、依存の 4 行と標準の 5 行だった。比べる物が無い 43 組の訳は、相手が見つからないが 14、相手がその問題に触れないが 29、手段が無いが 0 だった。
- **製品の行を手で読むと、8 行は、プロジェクトが自分のために作ったやり方だった**（Kubernetes の文書の見直しの手引き、Django の CI の文書の検査、Google と GitLab の自社の文書の手引き、Kubernetes と OpenTitan の生成物の同期の検査など）。地図の見分け方（書き手が自分のやり方を書いた出どころは practice）では、自前の種類に当たる。地図は、同じ分野で、会社が自分のやり方を書いた出どころ（Datadog、Elastic、GitLab など）を practice の抜き書きとして持ち、製品の機能の抜き書きと同じ項目に並べた。`compare-world` の行の種類は依存・製品・標準の 3 つで自前の種類は無く、この 8 行は製品の 25 行の中に入っている。なので、自前で作る所が「相手が見つからない」と出るのは、`compare-world` の中で相手を探す段（Web で探す AI の段）が、製品も自前のやり方も挙げられなかったときだけである。
- **地図は 39 項目（汎用品 14、部品 13、自前 10、どこにも置けない 2）で、世界にあってこちらに無い物が 29、こちらにだけある物が 7 だった**。無い物の多くは、変更が作らない物（人の見直しと merge の決め、文書のプレビュー、リンクの検査、文書のコード片の試験、AI の見直しへの批判）だった。こちらにだけある物 7 つ（レビューのワークフロー、変更の集め、作業ツリーの確かめ、プロンプトの組み立て、役の部品、目の出力の形、スクリプトの実行基盤）は、どれも `compare-world` が問題の種類として比べた仕組みだった。
- **`compare-world` と `map-field` が同じ相手を挙げたのは、分野の中の 3 つの種類の行だけだった**（その同じ相手とは、文の検査の道具と、レビューの道具が対象のリポジトリの決まりを読む形のこと）。
- **費用と時間は、`compare-world` が 2.64 ドルで約 11.5 分、`map-field` が 2.82 ドルで約 10 分だった**（どちらも、記録された合計で、漏れが無いかは分からない）。

## 検証 44: 地図と比べを組み合わせた `compare-world` を、組み合わせる前と同じ変更にかけると、何が新しく出て、どれが役に立つか

変わる決定: `compare-world` が、比べる前に分野ごとに地図を組み、変更の仕組みを地図の上に置く事（定義の頭の、issue #193 の項）と、分野を言い直しの段に書かせて束ねる事。組み合わせて新しく出た物（地図の上の位置と、変更に無い隣の物）が、作り手が考える価値のある物を前の形より増やさず、的外れだけを増やすなら、組み合わせ方を替える。

目的: 検証 43 と同じ変更（PR #147、head c16fb78）に、組み合わせた形をかけ、検証 43 の組み合わせる前の `compare-world` と並べる。新しく出た物を 1 件ずつ手で読んで分ける。2026-12-14。

方法（結果を変えうる条件）:

- Archon は v0.18.0。モデルは別名のとおり（`arsenal/aliases.yaml`）。PR #147 の head の使い捨ての worktree から、その場（`--no-worktree`）で、目的に PR #147 の本文を渡して動かした。
- 組み合わせた形は 3 回動かした。1 回目（実行 4d702e26、commit 239a967）は、分野ごとに別のワークフローを呼ぶ形で、こちらの物の渡し方の誤りで、分野の地図が 5 つとも失敗した。2 回目（実行 28af9a93、commit 5262904）は、分野の地図の段を繰り返しの中に入れた形で、繰り返しの回が同じ名前のファイルに書き、前の回の地図と差が書き換えられた。数えたのは、その 2 つを直した 3 回目（実行 954df8c0、commit e7863b8）だけである。
- 分け方: 新しく出た物を、地図の上の位置（変更の仕組みが当たった世界の項目）、こちらにだけある物（地図に当たる項目の無い仕組み）、隣の無い物（地図の上の位置と同じ行にあって変更に無い項目）ごとに、項目の名前で 1 つに数え、PR #147 の作り手（arsenal の持ち主。手元で動かすレビューのワークフローに、文書を見る目を足す変更）から見て、直すか考える価値がある、分野の普通の事で言われなくても分かる、的外れ、の 3 つに分けた。検証 43 の `compare-world` の結果（違いと軸）に同じ相手か同じ指摘がある物は、重なりとして別に数えた。分けたのは、この作業をした AI で、持ち主は読んでいない。

### 結果（実機で確かめた事実）

- **言い直しの段が書いた分野は、3 回で 5、2、1 つだった**。1 回目は、言い直しの回をまたいで決まった行（検査を通って差し戻されなかった行）が、同じ分野を違う言い回しで書いた（7 行で 5 つ。うち 3 つは同じ分野の言い替え）。決まった行の分野の文を後の回に渡すようにした後の 2 回は、2 つと 1 つだった。3 回目の分野は「Building automated code review pipelines that use large language models」の 1 つで、7 つの種類が全部入った。
- **3 回目の地図は、地図の上の位置が 8 件（世界の項目で 5 つ）、こちらにだけある物が 13 件（仕組みで 9 つ）、隣の無い物（地図の上で同じ行にあって、変更に無い世界の項目）が 29 項目だった**。7 つの種類のうち、地図の上の位置があったのは 3 つで、ほかの 4 つは、こちらにだけある物だけだった。
- **新しく出た 43 個の分け方は、価値がある 8、分野の普通の事 17、的外れ 18 だった**。
  - 価値がある 8: 隣の無い物の 6（AI の見直しの誤った指摘の多さ、PR の中の字による指示の乗っ取り、指摘の後でその所が直されたかの割合、本番と基準の問題での評価、見る値打ちの低いファイルを差分から外す事、静的な検査と AI の組み合わせ）、地図の上の位置の 1（出力の形に合わない答えと、答えを断られたときの扱い）、こちらにだけある物の 1（読むだけのツールに絞る事の相手として、指示の乗っ取りが挙がった）。
  - 的外れ 18 の多くは、分野の下の領域（モデルの切り替えの順、問い合わせの上限の扱い、Git のサービスの受け口）と、PR に自動で書き込む形で、手元で動かすワークフローには当たらない。同じ物の言い替え（新しく出た分け方どうしの重なり）が 8 つあった。
  - 検証 43 の `compare-world` の結果と重なったのは 5 つ（文の検査の道具と組み合わせる事、リポジトリの決まりのファイルを読む形の 3 つ、出力の形を API の決まった形で縛る事）。価値がある 8 のうち、重なったのは 1 つ（静的な検査と AI の組み合わせ）だけだった。
- **繰り返しの中の繰り返しで、内の繰り返しの前の回の値（`$LOOP_PREV`）は、外の繰り返しの回ごとに空に戻った**。2 回目の実行で、2 つめの分野の反証の 1 回めは、前の分野の最後の回の地図でなく、その分野の地図（`add-items/map.json`）を読んだ（`workflow get --verbose` の、反証の段の出力）。
- **比べの数**: 3 回目は、同じ 15（web 12、知識 3）、違う 15、比べる物が無い 13（相手が見つからない 5、相手がその問題に触れない 8）、別の仕事 3 だった。検証 43 の組み合わせる前は、同じ 13、違う 24、比べる物が無い 43（相手が見つからない 14、触れない 29）、別の仕事 7 だった。変更の仕組みの数が違う（検証 43 は 8 つの種類、3 回目は 7 つの種類）ので、同じ形の差とは読まない。
- **費用と時間**: 3 回目は 5.19 ドルで約 19 分（分野 1 つ）、2 回目は 10.12 ドルで約 36 分（分野 2 つ）だった。検証 43 の組み合わせる前の `compare-world` は 2.64 ドルで約 11.5 分だった（どれも記録された合計で、漏れが無いかは分からない）。

## 検証 45: 組み合わせた `compare-world` を、ほかの変更にもかけると、価値がある物が前の形より増えるか

変わる決定: 検証 44 と同じく、`compare-world` が比べる前に分野ごとに地図を組む事（定義の頭の、issue #193 の項）。題材を替えても、前の形に無かった価値がある物が出ず、的外れだけが増えるなら、組み合わせ方を替える。

目的: 検証 44 は PR #147 の 1 つだけで数えた。前の形の `compare-world` をかけた事のある別の変更 3 つと PR #147 に、組み合わせた形をかけ直し、新しく出た物を同じ分け方で数える。2026-12-14。

方法（結果を変えうる条件）:

- Archon は v0.18.0。モデルは別名のとおり（`arsenal/aliases.yaml`）。組み合わせた形は commit 07f57b5。どの題材も、前の形をかけたときと同じ commit の使い捨ての作業場から、その場（`--no-worktree`）で、同じ目的の文を渡して動かした。
- 題材は 4 つ。s1 は arsenal の、変更が無くても丸ごと消せる物を探すワークフローを足す変更（前の形は実行 f4e23622）。s2 は arsenal の、繰り返しのある実行を再生できるようにする変更（実行 682f7290）。s3 は外の非公開のリポジトリの、文書のデータの取り込みで、ファイルの更新と履歴の持ち方を決める設計書の変更（実行 8c73ac88）。s4 は PR #147 のかけ直し（前の形は検証 43、組み合わせた形の前の回は検証 44）。
- s2 の 1 回目は、使い捨ての作業場のリモートが HEAD を持たず、入口の段で止まった（費用はほぼ 0）。リモートを作り直して 2 回目を数えた。
- 分け方は検証 44 と同じ。新しく出た物（地図の上の位置、こちらにだけある物、隣の無い物）を項目の名前で 1 つに数え、各題材の作り手から見て、価値がある、分野の普通の事、的外れ、の 3 つに分けた。同じ中身が名前を替えて何度も出た物は、価値がある物の数では 1 つにまとめた。前の形の結果（違いの相手と指摘）に同じ物がある物を、重なりとして別に数えた。分けたのは、この作業をした AI で、持ち主は読んでいない。

### 結果（実機で確かめた事実）

- **新しく出た物と分け方**（価値がある物は、中身が同じ物を 1 つに数えた数。かっこの中は、そのうち前の形に無かった数）:

  | 題材 | 新しく出た物 | 価値がある | 普通 | 的外れ | 分野 |
  | ---- | ------------ | ---------- | ---- | ------ | ---- |
  | s1   | 59           | 2（2）     | 26   | 29     | 2    |
  | s2   | 45           | 4（3）     | 19   | 13     | 2    |
  | s3   | 79           | 7（5）     | 30   | 34     | 3    |
  | s4   | 105          | 10（9）    | 26   | 63     | 3    |

  普通と的外れは項目の数で、価値がある物の項目の数は、s1 が 4、s2 が 13、s3 が 15、s4 が 16 だった。

- **価値がある物の中身**:
  - s1: 配線のスタブの試験とは別に、誤りが出た実例を選んで評価の問題にし、プロンプトや手順を直したときの後退を見つける事。目的が渡されないときに README を目的として渡す作りに対し、リポジトリの文脈のファイルを渡すと、エージェントの作業の成功率が下がるという研究。
  - s2: 記録した実行の実物を取って試験に入れ、読む側の作りや相手の版が替わったときに壊れないかを確かめる事。2 つの実行の差を取り、振る舞いが分かれた所を示す事。再生の画面に出る、AI に渡した文と答えから、秘密や個人の情報を消す事。実行の記録を、生成 AI の記録の決まった形（OpenTelemetry の生成 AI の規約）で受ける事（前の形と重なる）。
  - s3: 冪等キー（同じ頼みの送り直しを見分ける鍵）の有効期限と一意の範囲を決めて公開する事。データの約束の形を変えるとき、受け手を先に上げてから送り手を上げる順。消すときは、最初の層から後ろの層と、元のファイルの置き場まで伝え、物理的にも消す手順。受け手が書く約束（受け手が頼りにする事を、送り手が試験する形）。属性だけを変える口で、送り手が変えてよい項目を絞る事。同時に来た同じ頼みの競り合いを、冪等キーだけでは防げない事（前の形と重なる）。同じ文書を複数の送り手が変えるときの条件付きの更新（前の形と重なる）。
  - s4: 同じ見方を何度も並べて回し、多数決で指摘を残す事。細かすぎる指摘を減らす事。AI が自分の指摘を自分で選り分けると、ほぼでたらめだったという報告。作り手の評価を集めて、似た指摘を落とす事。指摘の後でその所が直されたかの割合。同じ設定でも、回すたびに結果が変わる事。PR の中の字による指示の乗っ取りと、外へ送れる口との組み合わせ。作業ツリーの変化を後で調べる代わりに、外への通信を既定で止めた囲いの中で動かす事。前の段が飛ばされたのを、後ろの段が成功と読まない事。静的な検査と AI の組み合わせ（前の形と重なる）。

- **前の形との重なり**は、s1 が 3、s2 が 5、s3 が 8、s4 が 3 項目だった。価値がある物で前の形と重なったのは、s1 が 0、s2 が 1、s3 が 2、s4 が 1 だった。

- **的外れの多くは、隣の無い物だった**。隣の無い物は、地図の上の位置と同じ行の項目を全部並べるので、変更に当たらない項目が多く入る（s4 では 84 項目のうち、エージェントの身元の管理や組織の権限の項目が 30 ほど）。同じ中身が、製品ごとに別の名前の項目として何度も出た（s3 の削除の伝え方が 5 つ、s2 の試験に入れる記録の選び方が 4 つ、s4 の飛ばされた段の扱いが 4 つ）。

- **s1 の分野は、変更が解く問題でなく、変更が使う手段で切られた**。分野は「エージェントのワークフローの道具」と「エージェントへの指示の書き方」の 2 つで、丸ごと消せる物を探す問題（前の形が比べた、使われないコードを探す道具）の分野は無かった。丸ごと消せる物を探す種類も、エージェントのワークフローの分野に入った。

- **同じ PR #147 でも、分野の数は回によって違った**。検証 44 の回は 1 つ、この回は 3 つだった。検証 44 の価値がある 8 のうち、この回にも出たのは 5 つ（AI の誤った指摘の多さ、指示の乗っ取り、直されたかの割合、静的な検査との組み合わせ、読むだけに絞る事の代わりの囲い）だった。

- **費用と時間**（どれも記録された合計で、漏れが無いかは分からない）:

  | 題材 | 組み合わせた形 | 時間     | 前の形    | 時間       |
  | ---- | -------------- | -------- | --------- | ---------- |
  | s1   | 9.31 ドル      | 約 33 分 | 2.78 ドル | 約 10 分   |
  | s2   | 8.46 ドル      | 約 32 分 | 4.19 ドル | 約 12 分   |
  | s3   | 15.13 ドル     | 約 48 分 | 5.60 ドル | 約 15 分   |
  | s4   | 13.41 ドル     | 約 46 分 | 2.64 ドル | 約 11.5 分 |

## 検証 46: 分野のモデルを 1 つ作って切り、変更に無い物を誰が作るかで読み分けると、まとめの段に渡る物と費用がどう変わるか

変わる決定: `compare-world` が、変更に無い世界の項目を、世の中の誰が作るかで読み分け、欠けの候補だけを違いに足して、違いを束ねる段に渡す事と、作った地図を次の実行に渡して使い回す入力（`maps`）を持つ事（定義の頭の、issue #193 の項）。読み分けで価値がある物が落ちるなら、見せるだけ（違いに足さず、結果の表示にだけ出す）にする範囲を替える。使い回しで費用と時間が減らないなら、入力を持たない。

目的: 検証 45 では、地図から出た物の多くが、変更に当たらない項目だった。読み分けを入れた形と、入れる前の形（同じ行の、変更に無い物を全部、違いに足す）を、同じ変更にかけて比べる。作った地図を渡した 2 回目の費用と時間も測る。issue #168 の物差し（評価の設計の文に、リリースの前に止める判定と、判定役の較正が、欠けとして出るか）にもかける。2026-12-14。

方法（結果を変えうる条件）:

- Archon は v0.18.0。モデルは別名のとおり（`arsenal/aliases.yaml`）。題材は、検証 45 の s4 と同じ PR #147（同じ commit の使い捨ての作業場、同じ目的の文）と、試し `arsenal/tests/weapons/compare-world/pipeline.trial.yaml` の設計の文。どれも、その場（`--no-worktree`）で動かした。
- 実行は 5 つ。A は、読み分けを入れる前の形（commit 7a2f81d。実行 c1788151）。B は、読み分けを入れた形（commit cdca43f。実行 d22176d3）。C は、B が作った地図を渡した 2 回目（commit 5b3958c。地図は、B の実行のファイルのパスで渡した。実行 40494c07）。D は、B の地図を、中身ごと 1 つにまとめた文書で渡した回（commit d892de0。実行 0b0c6c90）。T は、試しの設計の文に B と同じ形（実行 1e082700）。
- 段ごとの費用と時間は、検証 45 の s4 の実行（b7f421da）の記録を、段ごとに足した。
- 価値がある物の分け方は、検証 45 と同じ。分けたのは、この作業をした AI で、持ち主は読んでいない。足りないと判定された軸の中の、地図から来た違いを、名前で 1 つずつ分けた。

### 結果（実機で確かめた事実）

- **費用と時間の大半は、地図を作る段だった**。検証 45 の s4 の実行は、13.41 ドルのうち 11.13 ドル、約 45 分のうち約 37 分が、分野ごとに地図を作る繰り返し（3 分野）だった。その中では、反証（3 分野で約 15 分、4.24 ドル）がいちばん大きかった。

- **実行ごとの数**（費用は記録された合計で、漏れが無いかは分からない。違いのかっこの中は、地図から来た数）:

  | 実行 | 地図を作った分野 | 時間     | 費用       | 違い     | 足りない軸 | 省ける軸 |
  | ---- | ---------------- | -------- | ---------- | -------- | ---------- | -------- |
  | A    | 3                | 約 46 分 | 13.36 ドル | 99（67） | 3          | 4        |
  | B    | 2                | 約 33 分 | 8.75 ドル  | 61（26） | 2          | 1        |
  | C    | 0                | 約 11 分 | 3.15 ドル  | 54（23） | 2          | 3        |
  | D    | 1                | 約 24 分 | 6.69 ドル  | 58（29） | 4          | 5        |
  | T    | 1                | 約 15 分 | 3.87 ドル  | 35（24） | 0          | 0        |

  T の軸は 5 本で、どれも判定なし（unjudged）だった。試しの設計の文は、方針を書いていない。

- **地図を渡した回は、同じ分野の地図を作る段が動かなかった**。C では、言い直しの段が、渡した 2 つの分野の文を字まで同じに書き、2 つの分野とも、見立てから反証までの段が飛ばされた。動いたのは、変更の側を組む段と、突き合わせの段（分野ごとに、それぞれ約 30 秒）だった。D では、渡した 2 つの分野は同じく飛ばされ、言い直しの段が 3 つ目の分野（ワークフローの定義から、人が読む説明と図を作る道具）を書いたので、その分野だけ地図を作った。同じ変更でも、分野の数は回によって違う（検証 45）。D が返した地図の束は、3 つの分野の地図を中身ごと持っていた。

- **読み分けで、違いを束ねる段に渡る地図の物は、67 から 26 に減った**。足りない軸に入った地図の物は、A が 37、B が 16 だった。そのうち価値がある物（中身が同じ物は 1 つに数えた）は、A が 9、B が 3 だった。

- **検証 45 の s4 の価値がある 10 の行き先**（地図は実行ごとに作り直したので、出なかった物には、回による違いも入る。出なかったは、実行の結果のどこにも出なかった事）:

  | 実行 | 足りない軸 | 省ける軸 | 見せるだけ | 出なかった |
  | ---- | ---------- | -------- | ---------- | ---------- |
  | A    | 7          | 1        | 0          | 2          |
  | B    | 2          | 2        | 3          | 3          |

  B で見せるだけになった 3 つは、PR の中の字による指示の乗っ取り、同じ設定でも回すたびに結果が変わる事、指摘が受け入れられる割合の低さで、どれも、誰が作るかを出どころが言わない区分（研究や批判だけが言う物）だった。B の足りない軸の 2 つは、AI が自分の指摘を選り分ける事と、前の段が失敗したか何も返さなかったときの後ろの段の扱いで、前の物は比べの違いから、後の物は軸として出た。

- **issue #168 の物差し（T）**: 「判定役を人の付けた正解で較正する」は、使う側が組む所の、変更に無い物（欠けの候補）として違いに入り、軸に束ねられた。「CI で、評価の後退があれば止める」は、地図では分野の上の領域の行に置かれ、読み分けでは見せるだけになった。「CI で、評価の後退があれば止める」も、結局は違いに入った。読み分けで見せるだけになったのとは別の道で、世界の別のやり方として入った。T の変更は評価の設計の文で、その仕組みの 1 つに点数の表がある。世界の別のやり方とは、この表のように地図に当たる項目が無い仕組みに、比べる相手として代わりに出す世界の項目である。「CI で…」は、この表の相手として出されて、違いに入った。時期で切ると、リリース前の時期の欠けの候補は 0 だった。

## 検証 47: 繰り返しの中の繰り返しのノードが、実行の記録にどの名前と回で出るか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: `compare-world` が、分野ごとの繰り返しの中に、反証の繰り返しを置く事（前の回を指す記号が外の回をまたいで残るなら、内の繰り返しは前の分野の地図から始まるので、置けない）。実行の再生（`engine/replay/`）が、繰り返しの中の繰り返しを、回の並び（外の繰り返しから順の、繰り返しの id と回の番号）を鍵にして読む事と、内の繰り返しの終わりの条件の行が外の何回目の物かを、直前の行から決める事（[方式設計書 5.5](design.md#55-決定) の実行の再生の決定）。名前や回の出方が違っていたら、読み方を替える。

目的: Archon の文書（reference/cli.md の workflow get と workflow logs）は、繰り返しの中のノードが `<繰り返しの id>.<ノードの id>` で出る事までを書く。繰り返しの中に繰り返しがあるときの記録の形と、内の繰り返しの前の回を指す記号が外の回ごとにどうなるかは書いていない。分野ごとの繰り返しの中に繰り返しを置けるかと、再生がそれを読めるかを決めるために確かめた。2026-12-14。

方法（結果を変えうる条件）:

- Archon は v0.18.0。繰り返し（`loop_group`）`fields` の中に繰り返し `refute` があるワークフロー（`compare-world`。commit 07f57b5）を、その場（`--no-worktree`）で動かした（実行 b7f421da。外が 3 回、内が外の回ごとに 4 回）。
- 終わった後に、`workflow get <id> --json --verbose` と `workflow logs <id>` の出力を読んだ。

### 結果（実機で確かめた事実）

- **`workflow get --json` の `loop_rounds`** は、内の繰り返しの回も 1 件ずつ持つ。`loop_group_path` は、外から順の `[{groupId: "fields", iteration: 1}, {groupId: "refute", iteration: 2}]` の形で、その回のノードの `node_id` は `fields.refute.pick` のように、外の繰り返しの id から順に点でつないだ名前だった。外の繰り返しの回（`loop_group_path` が 1 件）には、内の繰り返しの中のノードは入らなかった。
- **`workflow get --json` の `nodes`** は、ノードごとに最後の回だけを持ち、`execution.invocation.loopPath` が同じ形の回の並びだった。
- **`workflow logs` のノードの始まりと終わりの行**は、`step` が点の付かないノードの id（`pick`）で、`execution.path` が `fields.refute.pick`、`execution.invocation.loopPath` が回の並びだった。内の繰り返しのノードそのもの（`refute`）の行は、`loopPath` が外の回だけだった。
- **`workflow logs` の AI の出来事の行（`provider_event`）**は、`step` が点でつないだ名前（`fields.refute.challenge__run`）で、回の並びを持たなかった。
- **内の繰り返しの前の回を指す記号（`$LOOP_PREV`）**は、外の繰り返しの回が替わると、1 回めの空の字に戻った。内の繰り返しのスクリプトが前の回の出力から数える回の番号は、外の 3 回のどれでも 1 から始まり、内の 1 回めが読んだ項目は、その外の回の分野の物だった。`compare-world` の分野ごとの繰り返しは、この動きに頼る（内の繰り返しが、その分野の地図から始まる）。
- **内の繰り返しの終わりの条件の行**は、`step` が `refute-iteration-<内の回の番号>` で、`execution` を持たず、外の何回目かはどこにも書かれていなかった。行の順では、その回の内のノードの行のすぐ後に出た。

## 検証 48: 誰が作るかを出どころが言わない項目も欠けの候補にすると、違いを束ねる段がそれをどの軸に入れるか

変わる決定: `compare-world` が、分野の行に置かれた、誰が作るかを出どころが言わない項目（研究や批判のページだけが言う物）も、欠けの候補として違いに足す事（定義の頭の、issue #193 の項。決めるのは `arsenal/scripts/diff-models.ts`）。足した項目が、違いを束ねる段で全部「省いてよい」の軸に畳まれるなら、足しても読む所に届かないので、束ねる段の側を直す。

目的: 検証 46 では、この区分の項目は見せるだけで、価値がある物（指示の乗っ取り、回すたびに結果が変わる事、指摘が受け入れられる割合の低さ）が判定に届かなかった。欠けの候補にした形を同じ変更にかけ、届いた項目がどの軸に入るかを数える。2026-12-15。

方法（結果を変えうる条件）:

- Archon は v0.18.0。モデルは別名のとおり（`arsenal/aliases.yaml`）。題材は、検証 46 と同じ PR #147（同じ commit の使い捨ての作業場、同じ目的の文）。どちらも commit 05fa3e6 で、その場（`--no-worktree`）で動かした。
- 実行は 2 つ。R は、検証 46 の D が返した 3 つの分野の地図を渡した回（実行 21931365）。F は、地図を渡さずに作り直した回（実行 a8c4db22）。比べる相手は、検証 46 の D（実行 0b0c6c90。この区分を見せるだけにした形）。
- 前の回の価値がある物は、検証 45 の s4 の 10 と、検証 46 の A と B で足りない軸に入った物のうち s4 に無い 6（指摘を確信度や順位で絞る事、指摘を実行して確かめる事、記録の再生を試験に使う事、作り話の指摘を見つけて外す事、出す前に手元の問題集で評価する事、記録した答えが古くなる事）の、合わせて 16 とした。分け方は検証 45 と同じで、分けたのは、この作業をした AI である。持ち主は読んでいない。

### 結果（実機で確かめた事実）

- **実行ごとの数**（費用は記録された合計で、漏れが無いかは分からない。違いのかっこの中は、地図から来た数。軸のかっこの中は、軸に入った違いの数）:

  | 実行 | 地図を作った分野 | 時間     | 費用       | 違い     | 足りない軸 | 省ける軸 |
  | ---- | ---------------- | -------- | ---------- | -------- | ---------- | -------- |
  | D    | 1                | 約 24 分 | 6.69 ドル  | 58（29） | 4（33）    | 5（25）  |
  | R    | 0                | 約 12 分 | 3.18 ドル  | 44（35） | 2（22）    | 3（22）  |
  | F    | 2                | 約 36 分 | 10.21 ドル | 57（37） | 1（18）    | 3（39）  |

- **この区分の欠けの候補は、R では全部、F では 11 のうち 7 が、足りない軸に入った**。R は 6 項目が届き、6 とも足りない軸に入った。この 6 は、同じ地図の D で見せるだけだった 6 と同じ項目である。F は 11 項目が届き、7 が足りない軸、4 が省ける軸に入った。省ける軸に入った 4 は、PR の中の字による指示の乗っ取りと、静的な検査と AI の組み合わせの 3 項目だった。指示の乗っ取りは、R では、それだけを訳にした足りない軸（読む対象のリポジトリの中身を、従う決まりと分けて、信用しないデータとして扱うか）になり、F では、囲いの項目と同じ省ける軸に、「書く道具も実行の道具も無いので、方針は要らないとする」という訳で入った。同じ項目の判定が、回によって分かれた。

- **前の回の価値がある 16 の行き先**（出なかったは、実行の結果のどこにも出なかった事）:

  | 実行 | 足りない軸 | 省ける軸 | 見せるだけ | 出なかった |
  | ---- | ---------- | -------- | ---------- | ---------- |
  | D    | 4          | 3        | 4          | 5          |
  | R    | 7          | 2        | 1          | 6          |
  | F    | 4          | 3        | 2          | 7          |

  D で見せるだけだった 4 のうち、指示の乗っ取り、回すたびに結果が変わる事、受け入れられる割合の低さの 3 つは、R で足りない軸に入った。F では、後の 2 つが足りない軸、指示の乗っ取りが省ける軸に入った。残る 1 つ（記録の再生を試験に使う事）は、製品が機能として出している物で、R でも F でも見せるだけだった。AI が自分の指摘を選り分けるとほぼでたらめという報告と、同じ見方を何度も回す多数決は、D、R、F のどの地図にも項目が無く、出なかった。

- **足りない軸に入った違いのうち、価値がある物**（中身が同じ物は 1 つに数えた。かっこの中は違いの数）は、D が 33 のうち 4 種類、R が 22 のうち 7 種類（11）、F が 18 のうち 4 種類（8）だった。

- **R と D の差には、読み分けの直しでない物も入った**。R の言い直しの段は、渡した 3 つの分野のうち 2 つの文だけを書き、3 つ目（ワークフローの定義から、人が読む説明と図を作る道具）の地図は使われなかった（結果の注記に出た）。比べから来た違いは、D が 29、R が 9 だった。D の足りない軸 4 本のうち 3 本は比べの違いが主で、R には出なかった。地図を渡しても、分野の数と比べの違いは、回によって変わる。

## 検証 49: ほかのワークフローを fan_out で呼んだ段の子の実行が、親の実行の要約と記録のどこに出るか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: 実行の再生（`engine/replay/`）が、`fan_out` の付いた `workflow:` の段の子の実行を、親の実行の要約の、その段の `fanOutOutcome` から引き、子の実行ごとに要約と記録を読んで、図の枠の中に並べる事（[方式設計書 5.5](design.md#55-決定) の実行の再生の決定）。親の記録の、その段の行を、fan-out の中の行（`execution.invocation.fanOutPath` が空でない行）として扱わず、親の段の行として読む事。欄の名前や出方が違っていたら、読み方を替える。

目的: Archon の文書（reference/cli.md の workflow get と、reference/workflow-language.md の「A completed fan-out node is not completed child work」）は、`fanOutOutcome` が項目ごとの結果と子の実行を持つ事までを書き、欄の名前は書いていない。子の実行の入力と、親の記録に子の行が混ざるかも書いていない。再生が子の実行を引く所を決めるために確かめた。2026-12-15。

方法（結果を変えうる条件）:

- Archon は v0.18.0。`compare-world`（commit 39a5e2c）が、地図を作るワークフロー `map-field` を、項目ごとに 1 つずつ子の実行（呼ばれた側の、別の Archon の実行）として呼ぶ指定 `fan_out`（`max_parallel: 1`、`join: all_success`、`as: field`、`with: { viewpoint: system }`）で呼ぶ形を、別の作業ツリーを作らず呼び出し元と同じ場所で動かす指定（`--no-worktree`）で 2 回動かした。項目が 2 つの実行（45b1a614）と、項目が空の実行（dee4c0e5）。
- 終わった後に、親と子の `workflow get <id> --json --verbose` と `workflow logs <id>` の出力を読んだ。

### 結果（実機で確かめた事実）

- **親の要約の、その段の `nodes[]`** は、`fanOutOutcome` に `{ tally: { total, completed, failed, not_started, cancelled_by_engine, cancelled_by_workflow, cancelled_out_of_band, cancelled_unattributed }, slots: [{ index, outcome, child_run_id }] }` を持った。`index` は 0 から数える項目の位置、`child_run_id` は子の実行の ID の全文だった。段の `output` は、子のワークフローで、最後に返す値の形を宣言したノード（`returns:` のノード）の出力を、項目の順に並べた JSON の並びだった。
- **項目が空の実行**では、その段の `nodes[]` に `fanOutOutcome` が無く、`output` は `[]` だった。親の記録の、その段の行は、始まりと済みだけだった。
- **子の実行の要約**は、`parent_run_id` が親の実行の ID で、`metadata.inputs` に、`as` の名前の項目（`field`）と、`with:` の値（`viewpoint`）を持った。`working_path` は親と同じ作業ツリーで、2 つの子は、順に（1 つめが済んでから 2 つめが）動いた。
- **親の記録（`workflow logs`）** には、子の実行のノードの行は無かった。その段の行は、`execution.node` が `{ id, kind: "workflow", fanOut: true }` で、`execution.invocation.fanOutPath` は空の並びだった。済みの行は、`fan_out_outcome` を持った。
- **費用**は、親の実行の合計（9.46 ドル）に、子の実行の合計（3.24 ドルと 2.42 ドル）が入っていた（Archon の文書 reference/workflow-language.md の「Cost roll-up」のとおり）。
