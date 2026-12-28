# arsenal 検証記録

arsenal の外の物（Archon、Claude Code、OS、GitHub）について、その文書からは読めず、実機で確かめて分かった事実のうち、arsenal の決定が変わる物だけを書く。各検証に、その事実が違っていたら変わる決定を書く。それが言えない物は、書かない。確かめ直すのに要る条件（道具の版、モデル、認証の形、会話の開き方、入れたプラグイン、対象のリポジトリの形のうち、結果を変えうる物）は、方法に書く。用語は、[用語集](terms.md) にある。

書かない物の行き先:

- arsenal 自身の振る舞い: テストとフィクスチャ（`arsenal/tests/`、`engine/` と `arsenal/scripts/` のテスト）
- その PR で動かした確かめ: PR の本文
- まだ確かめていない事と、決めていない事: [方式設計書の「設計の考え方」](design.md#3-設計の考え方)の柱の下の小さな決まりが決める置き場
- 外の道具の文書に書いてある動き: 書かずに、その文書を指す

ほかの文書からは「検証 8」のように番号で参照し、結果は写さない。検証を消すときは、「検証 <番号>」で引いている所を探して直す。番号は振り直さない。検証の中のパスと、出力の引用は、確かめた時の名前のまま残す（書き換えると、確かめた事実でなくなる）。

各検証の「結果（実機で確かめた事実）」で使った道具の版は、次のとおりである。違う版や環境で動かした検証は、その検証の方法に書く。結果は、その版での動きである。arsenal が頼る、Archon の文書に無い動き（[開発ルール 4.4](rules.md#44-archon-の文書に書かれた動きだけに頼る)）を確かめた検証は、Archon の版を上げるときに確かめ直すので、見出しの下に「Archon の版を上げたら確かめ直す（入れ替えの作業）。」と書いてある（手順は、[入れ替えの作業](replacing.md)）。

| 道具                                                      | 版                                              |
| --------------------------------------------------------- | ----------------------------------------------- |
| Archon                                                    | v0.18.0（リリースバイナリ。SHA-256 を照合済み） |
| Archon が AI を呼ぶのに使うライブラリ（Claude Agent SDK） | 0.3.327                                         |
| Claude Code                                               | 2.1.337                                         |
| bun                                                       | 1.4.5                                           |
| git                                                       | 2.43.0                                          |
| OS                                                        | Linux                                           |

確かめ直したときは、結果が同じだった項目は書き足さない（PR の本文に書く）。違った項目と、確かめられなかった項目（訳を添える）だけを、その検証の末尾の「<Archon の版> で確かめ直した結果」の節に書く。上の表は書き換えない。確かめられなかった項目は、次に版を上げるときに、もう一度確かめる。確かめ直した日と版は、次のとおりである。

- 2026-12-15: Archon v0.19.0（Claude Agent SDK 0.3.337、Claude Code 2.1.347）
- 2026-12-28: Archon v0.20.2（Claude Agent SDK 0.3.337、Claude Code 2.1.358）

AI のモデルは、検証 8 から検証 13 のうち AI を呼んだ物は claude-haiku-5-5 である（検証 10 の、モデルの指定の確認だけは claude-sonnet-5-5）。検証 17 からは、その検証の方法に書く。

## 検証 8: 異常終了したとき、スクリプトのノードの子プロセスが残るか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: [起動スクリプトの仕様の「動かすときの決まり」](specs/launch.md#動かすときの決まり)の、異常終了した実行の子プロセスは残らないという記述。残るなら、再開の前に子プロセスを確かめて止める手順が要る。

方法: 使い捨てのリポジトリとローカルのリモート。スクリプトのノードの実行中に、Archon を強制終了した。

### 結果（実機で確かめた事実）

- 実行中だったスクリプトのノードの子プロセスは生き残り、再開の前に止めないと、同じノードが二重に動く。

### v0.19.0 で確かめ直した結果

- **子プロセスは残らなくなった**: Archon を `kill -9` で止めると、スクリプトのノードの子（bun）も、bash のノードの子（`sleep` と、裏に回した `sleep &`）も、数秒で全部消えた（実行 `7cb566b7`、`72103517`）。
- **止めた実行は、`running` のまま作業ツリーを持ち続ける**: 同じ作業ツリーで次に起動した実行は、`Waiting for this checkout, held by run <実行 ID>` を出して `pending` で待った。`workflow abandon <実行 ID>` で外すと動いた。

### v0.20.2 で確かめ直した結果

- 止めた実行が作業ツリーを持つ間、次の起動は `pending` で待たず、待ち行列に入る（`status` が `queued`）。`--no-queue` を付けると断られる。待つコマンドは、止めた実行に `owner_lost` を返した。`workflow resume --run <実行 ID>` で続きが動き、完了した。

## 検証 10: AI のノードの設定と記録（モデル、長いプロンプト、サブエージェント、再開、同時の実行、サンドボックス、プロキシ）

Archon の版を上げたら確かめ直す（入れ替えの作業）。

方法（結果を変えうる条件）:

- 当時の設計の切り離し（専用の設定フォルダ、専用の `ARCHON_HOME`、読み込む範囲は「ユーザー設定だけ」）。子プロセスには、決めた名前の環境変数だけを通した。
- 専用の設定に、禁止の設定を置いていない。
- AI のノードは、すべて新しい会話。数値は、会話の記録と Archon の実行記録から取った。

### 結果（実機で確かめた事実）

- effort の優先順位は、ステップ、ワークフローの既定、別名（`aliases:`）の順だった（会話の記録で見られる）。変わる決定: [方式設計書 8.3](design.md#83-モデルと-effort) の、ステップにもワークフローの既定にも effort を直接書かない決まり。
- サブエージェントは、ステップのモデルと effort で動いた。変わる決定: [方式設計書 8.3](design.md#83-モデルと-effort) の、別のモデルで動かしたい処理はサブエージェントにせず、別のステップに分ける決まり。
- Archon の実行記録のモデル名は、誤ることがある。上位を指定した 3 ステップのうち 2 つで、下位の名前が記録された。実行記録には、ステップ 1 件の合計だけが残り、サブエージェントごとの内訳は、会話の記録の隣の、サブエージェントごとの記録にだけある。強制終了した回の費用は、会話の記録にしか無い。変わる決定: [方式設計書 12.4](design.md#124-指標) の、費用の一部を会話の記録から取り、モデル名を Archon の実行記録から取る決まり（モデル名は、下の「v0.19.0 で確かめ直した結果」）。
- スクリプトのノードが出した約 10 万文字と約 20 万文字のプロンプト（英数字）は、切り詰められずに全文が渡った。変わる決定: 組み立てた文を、1 つの文字列で AI のノードに渡す形（組み立ての仕様）。
- AI のノードの途中で Archon のプロセスを強制終了すると、実行は「実行中」で残り、作業ツリーと書きかけのファイルも残った。子プロセス（Claude Code と実行中のコマンド）は、数秒で自分で消えた（この版では、スクリプトのノードの子は残った。検証 8）。`workflow resume <実行 ID>` では、AI のノードが新しい会話で最初からやり直され、済んでいたコマンドも、もう一度実行された。変わる決定: [起動スクリプトの仕様の 3 章](specs/launch.md#3-環境変数向け直す場所展開)の、ノードをやり直されても結果が変わらないように作る決まり。
- 同じ設定フォルダと `ARCHON_HOME` で、ワークツリーで 2 つ同時に動かすと、両方完了し、会話の記録、実行記録、作業ツリー、ブランチは混ざらなかった。変わる決定: [起動スクリプトの仕様の 3 章](specs/launch.md#3-環境変数向け直す場所展開)の、Archon のホームをすべての実行で共有する決まり。
- サンドボックスの、絶対パスの `denyWrite` と、作業フォルダの外への書き込みは、止まった。相対パスの禁止は、対象のフォルダで直接動かしても（その場）、作業ツリーを分けて動かしても（横）止まらなかった。変わる決定: [起動スクリプトの仕様の 4 章](specs/launch.md#4-呼び出し元の設定を入れない方法)の、禁止するパスを絶対パスで書く決まり。
- 子プロセスの環境変数からプロキシの指定を落とすと、プロキシが要る環境では、AI のノードは、失敗せずに、応答の無いまま再試行を続けた。変わる決定: [起動スクリプトの仕様の 3 章](specs/launch.md#3-環境変数向け直す場所展開)の、プロキシの指定を落とさない決まり。

### v0.19.0 で確かめ直した結果

- **実行記録のモデル名は、誤らなくなった**: sonnet を指定した 4 つのノード（haiku のサブエージェントを呼んだノードを含む）が、どれも `claude-sonnet-5-5` と記録された（`node_complete` の `execution.binding.model.resolved.value`。実行 `87e3cfee`、`910344e9`）。費用は、前と同じく、ステップ 1 件の合計だけで、強制終了した回の費用は、会話の記録にだけあった。
- **サンドボックスの項は、確かめられなかった**: この機械では、サンドボックスが起動しない（`Sandbox required but unavailable: sandbox is enabled but cannot start here: Ubuntu's AppArmor restriction on user namespaces stops bubblewrap here`）。v0.18.0 で確かめたときは、サンドボックスが動いた（上の結果）。
- 子プロセスは、1 秒以内に消えた。Archon と Claude Code の間に、Claude 用のプロバイダーのプロセス（`archon-provider-claude`）が 1 段挟まる。

### v0.20.2 で確かめ直した結果

- **サンドボックスの項は、確かめられなかった**（v0.19.0 と同じ理由。この機械では起動しない）。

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

### v0.20.2 で確かめ直した結果

- **認証が無いとき、起動のコマンドは成功（終了コード 0）で返り、実行が後で失敗する**。`workflow get --verbose` の `Reason:` に、同じ `Credential preflight failed for provider 'claude' ...` の文が出る。AI を呼ぶ前に止まる事は同じである。

## 検証 13: 置き場を分け、起動のときに展開する設計（ステップの型）

Archon の版を上げたら確かめ直す（入れ替えの作業）。

目的: 置き場を分け、起動のときに平らなパックへ写す設計が頼る、Archon の文書に無い動きを確かめる。

方法（結果を変えうる条件）: 2026-12-08。`review-change` と同じ形のステップとワークフローを展開し、`--workflow-source` と使い捨ての `ARCHON_HOME` で動かした。認証は環境変数で渡した。AI を呼ばない確かめは、模擬実行（`workflow run --dry-run --exec-code`）と `workflow test` で行った。

### 結果（実機で確かめた事実）

- **取り込んだステップの `context: fresh` のノードは、取り込んだ側の会話を引き継がない**（会話の ID が別）。`context: shared` なら引き継いだ。変わる決定: [組み立ての仕様の 2 章](specs/prompt-assembly.md#2-ステップの型)の、`run` を `context: fresh` にする形。
- **パックの中では、フォルダが違ってもファイル名が重なれない**（例: `probe/probe.yaml` と `step-probe/probe.yaml`）: 「Workflow filename collision across packaged folders」で止まった。ステップを `step-<名前>/step-<名前>.yaml` にすると通った。変わる決定: [方式設計書の「置き場と依存の向き」](design.md#5-置き場と依存の向き)の、ステップの名前を `step-` で始める決まり。
- **`workflow test` は、展開先をそのまま渡すとフィクスチャを見つけない**（「No fixtures found」）。使い捨てのプロジェクトの `.archon/workflows/arsenal/` に写して commit すると通った。変わる決定: `engine/launch/workflow-test.ts` の、使い捨てのプロジェクトへ写して commit する作り。
- **`workflow test` は、モデルの別名を解決しない**: 無い別名でも通る（Archon の文書に記述が無い）。変わる決定: [足し方の手引き](../CONTRIBUTING.md#足し方)の、別名の足し忘れは動かすまで分からないという注意と、CI（フィクスチャ）が別名の書き間違いを拾わない前提。別名を確かめるなら、フィクスチャとは別の確かめ方が要る。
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

- 入っていないプラグインを `plugins:` に書くと、AI を呼ぶ前に終了コード 1 で止まった。文は「``Claude plugin not installed: not-installed-plugin@claude-plugins-official. Installed: pr-review-toolkit@claude-plugins-official, ... Name plugins by their exact `name@marketplace` id from `claude plugin list`.``」で、入れ方は書かれない。頼っている所: [README の「入れる」](../README.md#入れる)と[使い方の手引きの「動かないとき」](usage.md#動かないとき)、スキル `run-workflow`。
- 依存の一覧を足していない HOME で、`dependencies` を書いたプラグインを入れると、「`dependency "pr-review-toolkit@claude-plugins-official" was not installed (no marketplace you have added lists it). "probe" will not load without it`」と出て、`probe` が「`failed to load`」になった。頼っている所: [起動スクリプトの仕様の 9 章](specs/launch.md#9-決めていない事項)の、依存を宣言に書かない訳。
- `claude-plugins-official` には、2026-12-09 の時点で `pr-review-toolkit--v` で始まるタグが無い（読んで分かったこと）。頼っている所: [起動スクリプトの仕様の 9 章](specs/launch.md#9-決めていない事項)の、版の変化に気づく方法。

### v0.19.0 で確かめ直した結果

- **サンドボックスの項は、確かめられなかった**（検証 10 の「v0.19.0 で確かめ直した結果」と同じ理由）。
- `simplify` のサブエージェントに、ツールの制限が効くかは見ていない（この回の AI は、サブエージェントを起こさなかった）。
- 依存を宣言したプラグインを、依存の一覧を足していない設定フォルダで入れると、入れたときの警告は出ず、`claude plugin list` で `failed to load` になった（Claude Code 2.1.347。文は `Dependency "pr-review-toolkit@claude-plugins-official" is not installed — run claude plugin install pr-review-toolkit@claude-plugins-official, or check that its marketplace is added`）。依存が無いと読まれない事は同じである。

### v0.20.2 で確かめ直した結果

- **サンドボックスの項は、確かめられなかった**（検証 10 と同じ理由）。
- 入っていないプラグインと、依存が読まれなかったプラグインを名指ししたノードの失敗の種類は、`fatal` だった。
- ツールの制限は、`Agent` で起こした組み込みの役（`general-purpose`）にも効いた。`simplify` が自分で起こすサブエージェントは、見ていない。

## 検証 23: 会話から頼み、呼び出し元の層のスキルを通して、指摘が会話に返る道

変わる決定:

- [README の「できる事」](../README.md#できる事)と[「使う」](../README.md#使う)の手順 1 と、ワークフローの定義の `description` の例（入口のスキルの説明になる）の、「arsenal で」を付ける頼み方。[使い方の手引きの「使うときに知っておく事」](usage.md#使うときに知っておく事)の、「arsenal で」を付けて頼む注意。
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
- **使い捨ての HOME の Claude Code 2.1.339 では、既定のプラグインの一覧の名前が `anthropic-plugin-directory` で、`pr-review-toolkit@claude-plugins-official` は入れられなかった。`claude plugin marketplace add anthropics/claude-plugins-official` で一覧を足すと、その名前で入った**。頼っている所: [README の「入れる」](../README.md#入れる)。
- **`review-pr` が動かす役の数は、目の手順の文で変わった**（観点を絞る文では 1 つ、道具の観点の全部で見させる文では 6 つ）。頼っている所: `arsenal/materials/instructions/defects.md` と `arsenal/materials/runtime-notes/call-lens-tool.md`。
- **目の AI が役を裏で動かすと、結果が届く前に、一度出力（`tool-not-called`、指摘 0 件）を返したことがあった。Archon が待たせ、後で返した出力（指摘あり）に置き換わった**（Archon の文書 `reference/workflow-language.md` の「Claude waits for background work」の動き）。頼っている所: `engine/launch/archon-config.yaml` の `env:`。
- **セキュリティの目に `Agent` を渡すと、`security-review` は誤検知を外す下請けを別の会話で動かした。下請けが使ったツールは、目に渡したツール（読む物と `Bash`）の内で、打ったのは読むコマンドだけだった**。頼っている所: `steps/step-security.yaml` の `allowed_tools`。
- **`output_type` を書いた AI のノードは、実行ごとのフォルダに出力の写し（`nodes/<id>.md` と `nodes/<id>.meta.json`）を書くだけで、結果は、出力の札（`output_type`。出力の形の名前）を書かないときと同じだった**。

### 結果（作業ツリーの変化の見つけ方。実機で確かめた事実）

- **`mutates_checkout: false` のノードがファイルを書くと、ノードが失敗し、書いたパスを名指しした**（「``Node `p` declared `mutates_checkout: false` but modified the working tree: probe-written.txt``」）。書いたファイルは残った。
- **同じ欄で、ファイルを足して commit した、中身を変えない commit をした、別のブランチへ切り替えた（追跡しているファイルの中身が変わった）ときは、ノードもワークフローも成功した**。Archon の文書（`reference/workflow-language.md` のノードの `mutates_checkout`）が比べると書く物は、git の状態と、dirty か追跡していないパスの中身で、HEAD の移動は書かれていない。
- `arsenal/scripts/tree-state.ts` は、HEAD を比べに含めるので、どちらの commit とブランチの切り替えも見つける（テスト `arsenal/scripts/tree-state.test.ts`）。

### v0.19.0 で確かめ直した結果

- **空の設定フォルダで `pr-review-toolkit@claude-plugins-official` を入れると、一覧 `claude-plugins-official` を自分で足して入った**（Claude Code 2.1.347。既定の一覧の名前は `anthropic-plugin-directory` のまま）。
- `plugins:` を外した目は、opus（effort high）では前と同じく `tool-not-called` を返した。sonnet（effort low）では、`done` と自分で見た指摘を返した。
- 作業ツリーを Archon が作る実行では、`mutates_checkout: false` のノードが新しいファイルを足しても、ノードは失敗せず、Archon がファイルを実行のフォルダの `checkout-scratch/` へ移して警告した（`dag_mutates_checkout_scratch_moved`。リリースノートの #6773）。その場（`--no-worktree`）では、前と同じく失敗した。
- 誤検知を外す下請けの項は、確かめていない（この回のセキュリティの目は、`Agent` を使わなかった）。

### v0.20.2 で確かめ直した結果

- **その場の `mutates_checkout: false` のノードが、HEAD の移動も見つけるようになった**: 空の commit、ファイルを足した commit、別のブランチへの切り替えのどれでも、ノードが失敗し、`moved HEAD from <前> to <後>` と名指しした。それでも `arsenal/scripts/tree-state.ts` を使う訳は、そのファイルの頭にある。
- 誤検知を外す下請けの項は、確かめていない。

## 検証 27: 会話から、ワークフローの終わりを裏で待つ

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: スキル `run-workflow` の 3 の、待つコマンドを Bash のツールの裏の実行で打ち、知らせが来たら出力の最後の JSON で見分け、時間の上限で止められたら同じコマンドを打ち直す手順。待つコマンドを止めると実行まで止まるなら、裏の時間の上限がある会話では、この手順は使えない。

方法（結果を変えうる条件）: Claude Code 2.1.341 の、裏で動く会話（agent view から開いた物。`-p` ではない）。Archon を直に、使い捨てのリポジトリ（リモートはローカルの bare リポジトリ）と使い捨ての `ARCHON_HOME` で打った。AI を呼ばないワークフロー（スクリプトのノードで 60 秒待ち、`wait:` の質問で止まり、回答の後にスクリプトのノードで 120 秒待って終わる）を `workflow run --no-worktree --detach --json` で起動した。2026-12-10。

### 結果（実機で確かめた事実）

- **待つコマンド（`workflow wait <実行 ID> --json`、`--timeout` なし）を裏の実行で打つと、質問で止まった所で終わり、知らせが会話に来た**。待つ間も、会話はほかのコマンドを打てた。出力の最後の JSON は、`result` が `attention`、`attention.kind` が `attention` で、質問の文と選択肢が入っていた。回答の後に、もう一度裏で待つと、実行の終わりで知らせが来た。
- **実行が動いているうちに打つと、待つコマンドは、最後の JSON の前に `{"ok":true,"action":"wait",...,"result":"waiting","observedStatus":"running"}` の 1 行を出した**。もう終わっていた実行では、この行は出なかった。
- **待つコマンドを途中で止めても（`timeout 5` で SIGTERM。終了コード 124）、実行は `running` のまま続いた**。
- この会話では、裏の実行にツールの `timeout` を 20000（20 秒）で付けても、待つコマンドは止められず、約 57 秒後に質問で終わった。Claude Code の文書が、裏の実行に上限が無いとする会話（端末などから使う手元の会話）と同じ動きである。

### v0.20.2 で確かめ直した結果

- 質問に答えた後の続きは、自分では動かなくなった（検証 42）。待つコマンドの `--timeout` を付けない形は、始まる前の実行に使えない（検証 51）。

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

変わる決定: 指摘を束ねる AI に、指摘を写させず、目の名前と番号で指させる形（`arsenal/components/step-merge-findings.yaml`、`arsenal/components/step-judge.yaml`）と、指す番号を AI に数えさせず、スクリプトが振って渡す形（`arsenal/scripts/number-findings.ts`）。束ねから落ちた指摘と、無い指摘を指す束ねで、実行ごと失敗させる決まり（`arsenal/scripts/pick-fixes.ts`）は変えない。失敗が増えたら、この決まりを見直す材料にする。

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

変わる決定: [方式設計書の「実行の再生」](design.md#95-実行の再生)の、実行の再生（`engine/replay/`）が、Archon の内部の置き場（実行ごとのフォルダの `.archon/`、データベース、定義の写し）と Claude Code の会話の記録を読まずに、`workflow get --json --verbose` と `workflow logs` だけを読む決定と、AI に渡した文を定義から組み直す決定。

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

### v0.19.0 で確かめ直した結果

- 組み直した `prompt` の突き合わせは、`simplify-loop` の実行 `592bbe28` の 2 か所（同じノードの 2 回）だけで見た。2 か所とも一致した。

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

### v0.19.0 で確かめ直した結果

- **範囲を「ユーザーとプロジェクト」にしたノードには、`AGENTS.md` が入るようになった**: 指示ファイルの添付に、根の `AGENTS.md`（種類 `Project`）が載り、下のフォルダの `AGENTS.md` も、ファイルを読んだ後に入った（実行 `56f134f8`）。範囲が空のノードには、前と同じく、どちらも入らなかった。

### v0.20.2 で確かめ直した結果

- **範囲を「ユーザーとプロジェクト」にしたノードには、`AGENTS.md` が入らなかった**（v0.18.0 と同じ。v0.19.0 では入った）。範囲が空のノードには、前と同じく入らなかった。範囲を指定しない `claude -p` には入った。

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

### v0.19.0 で確かめ直した結果

- 繰り返しのノード自身の `node_start` と `node_complete` の行が、`execution` を持つようになった（`loopPath` は空）。`when:` で飛ばしたノードは `node_skipped` の行になり、`execution`（`loopPath` を含む）と `cause` を持つ。実行の再生は、どちらも読めた（実行 `592bbe28`）。

## 検証 36: 大きな `with:` の値を受け取るスクリプトのノードが、Linux で起動できるか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: スクリプトの出力のうち、変更の大きさにつれて育つ値を、実行ごとのフォルダ（`$ARTIFACTS_DIR`）にファイルで書き、次のスクリプトにはパスを渡す形（`arsenal/scripts/run-file.ts` と、それを使うスクリプト）。Archon が大きな値を環境変数のほかの道で渡すようになれば、この形は要らない。ステップへの入力は、組み立てのコードに渡さない形にした（[組み立ての仕様の「ステップの型」](specs/prompt-assembly.md#2-ステップの型)）。残る分（AI の出力）をどうするかは、[方式設計書の「決めていない事項」](design.md#決めていない事項)にある。

目的: Archon の文書は、`with:` の値をスクリプトに環境変数（`INPUTS_<名前>`）で渡すと書くが、大きさの上限を書いていない。2026-12-12 に、`compare-world` の `tally` が大きな変更で落ちた（issue #156）。

方法（結果を変えうる条件）:

- Archon は v0.18.0、OS は Linux（arm64、ページの大きさは 4,096 バイト）、bun は 1.4.5。落ちた実行は `7e658091`（約 500 行の Markdown 1 本と SVG 5 枚を足した変更）。
- 各ノードの出力の大きさは、その実行の記録で測った。落ちたノードを、同じ値を環境変数にした `Bun.spawnSync` で起こし直した。
- 上限の境は、環境変数 1 本（`X=` と値）の値の長さを変えて、子プロセスを起こして測った。

### 結果（実機で確かめた事実）

- **環境変数 1 つ（名前、`=`、値、末尾の NUL）が 131,072 バイトを超えると、スクリプトのノードが起動できない**: 実行は `Script node 'tally' failed [error E2BIG]: E2BIG: argument list too long, posix_spawn 'bun'` で落ちた。`tally` の `with:` の `paired`（`pair` の出力）は 160,522 バイトだった。同じ値で起こし直すと、同じ誤りが出た。値の長さが 131,069 字なら起動でき、131,070 字では起動できなかった（`X=` と末尾の NUL を足して 131,072 バイト）。
- 1 つずつの上限とは別に、引数と環境変数の合計にも上限がある。合計の上限は、測らずに、Linux の文書 execve(2) の「Limits on size of arguments and environment」を指す。
- **測った時（v0.18.0）に環境変数を通っていた値の、記録の中の一番大きな物**（ステップへの入力は、いまは組み立てのコードに渡らない）（上限の 131,072 バイトに対する割合）:
  - `deep-review` の判定のステップへの入力（目の指摘の全部）: 約 103 KB（約 8 割）
  - `compare-world` の違いを束ねるステップへの入力（`tally` の `differs`）: 約 83 KB（約 6 割）
  - `compare-world` の探すステップの出力（`recheck` と `pair` が受け取る）: 75,614 バイト（約 6 割）
  - `compare-world` の比べるステップへの入力（`pair` の `compare` と依頼の行）: 約 75 KB（約 6 割）
  - `compare-world` の比べるステップの出力（`tally` が受け取る）: 49,493 バイト（約 4 割）
  - `design-review` の目の出力の全部（`number` と `pick` が受け取る）: 39,912 バイト（約 3 割）

### v0.19.0 で確かめ直した結果

- 上限は同じだった。誤りの文の、起こせなかった物の名前が `'bun'` から `'/bin/sh'` になった（`E2BIG: argument list too long, posix_spawn '/bin/sh'`）。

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

## 検証 42: 質問と並んだ段が動いている間に答えると、続きが動くか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: [方式設計書の 10 章](design.md#10-人への質問と再開) の、実行の途中で止めて人に聞かない事（地図を作るワークフロー `map-field` と、こちらの断面を組む段から、前提を聞く段を外した事）。答えれば並んだ段が終わった後に続きが動くなら、聞く段を置き直せる。

方法（結果を変えうる条件）: Archon v0.18.0 を直に、使い捨てのリポジトリ（リモートはローカルの bare リポジトリ）と使い捨ての `ARCHON_HOME` で打った。AI を呼ばないワークフローを 2 つ、`workflow run --no-worktree --detach --json` で起動した。並ぶ形は、スクリプトのノード（40 秒待つ）と `wait:` の質問（`form: select`）が依存なしで並び、両方の後にスクリプトのノードが動く。並ばない形は、スクリプトのノード（3 秒）の後に質問、その後にスクリプトのノードが動く。答えは `workflow respond <実行 ID> <選択肢の ID> "<コメント>" --detach --json` で返した。2026-12-14。

### 結果（実機で確かめた事実）

- **並ばない形では、答えると続きが動き、実行は終わった**。
- **並ぶ形では、40 秒のノードが動いている間に、待つコマンドは質問で戻り、`workflow get` の `status` は `paused` だった**。
- **そのときに答えると、続きは動かなかった**。答えのコマンドの出力は `"ok": true`、`"continues": true` だった。答えの子のログ（`ARCHON_HOME/logs/detached-run-<実行 ID>.log`）は、`Run <実行 ID> is already continuing in another process.` で終わった。40 秒のノードが終わった後も、実行は `paused` のままで、`metadata.wait` に答え（`answer` と `answeredAt`）が入っていた。待つコマンドは戻らず、`--timeout 5` を付けると `result` が `deadline`（終了コード 3）で戻った。`workflow attention --json` は、`kind` が `no_waker` の項目の `continuations` に、この実行を挙げた。
- **並んだノードが動いている間の `workflow resume <実行 ID> --detach --json` は断られ、実行は変わらなかった**（`"ok": false`、`Detached resume acceptance was not confirmed`。子の出力は同じ `already continuing` の行）。
- **並んだノードが終わった後の `workflow resume <実行 ID> --detach --json` は続きを動かし、実行は `completed` になった**。
- `map-field` に subject を渡して、起動スクリプトから動かした実行（PR #174 の作業の 3 件と、issue #196 の作業の 1 件。実行状態は使う人の `~/.arsenal/archon-home`）の答えの子のログにも、同じ `already continuing` の行が残り、どれも後で打った `workflow resume` で終わった。

### v0.20.2 で確かめ直した結果

- **質問と並んで動くノードが無い形でも、答えただけでは続きが動かなくなった**: 答えのコマンド（`workflow answer --ref <実行 ID>:<occurrence> --choose <選択肢の ID>`）の出力は、`continuation.kind` が `not_scheduled` で、続けるコマンド（`workflow resume --run <実行 ID>`）を示した。それを打つと、並ぶ形も並ばない形も、続きが動いて完了した。
- 時刻を待つノード（`wait: { duration_ms: 6000 }`）も、`--json` で起動すると、時刻を過ぎても `paused` のままだった。変わる決定: [方式設計書の 10 章](design.md#10-人への質問と再開) の、利用の上限で止まった実行を、Archon の自動の再開に任せず、会話の AI が時刻を待って再開する決定。自分で続くなら、待つ手順は要らない。

## 検証 47: 繰り返しの中の繰り返しのノードが、実行の記録にどの名前と回で出るか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: 繰り返しの中に繰り返しを置くワークフローが、内の繰り返しの前の回を指す記号に頼る事（外の回をまたいで残るなら、内の繰り返しは、外の前の回の値から始まる）。実行の再生（`engine/replay/`）が、繰り返しの中の繰り返しを、回の並び（外の繰り返しから順の、繰り返しの id と回の番号）を鍵にして読む事と、内の繰り返しの終わりの条件の行が外の何回目の物かを、直前の行から決める事（[方式設計書 9.5](design.md#95-実行の再生)）。名前や回の出方が違っていたら、読み方を替える。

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

## 検証 49: ほかのワークフローを fan_out で呼んだ段の子の実行が、親の実行の要約と記録のどこに出るか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: 実行の再生（`engine/replay/`）が、`fan_out` の付いた `workflow:` の段の子の実行を、親の実行の要約の、その段の `fanOutOutcome` から引き、子の実行ごとに要約と記録を読んで、図の枠の中に並べる事（[方式設計書 9.5](design.md#95-実行の再生)）。親の記録の、その段の行を、fan-out の中の行（`execution.invocation.fanOutPath` が空でない行）として扱わず、親の段の行として読む事。欄の名前や出方が違っていたら、読み方を替える。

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

### v0.19.0 で確かめ直した結果

- 費用の項は、確かめていない（AI を呼ばない子のワークフローで確かめた）。

### v0.20.2 で確かめ直した結果

- 費用の項も、AI を呼ぶ子のワークフローで確かめ、同じだった。

## 検証 50: ステップの `denied_tools` に書いたパス付きの拒む指定が、Read、Grep、Glob に効くか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: 読むツールだけを渡したステップに `.git` の中を開かせない守りを、`denied_tools: ["Read(//**/.git)"]` で書く事。効かないなら、対象の文書だけを写した場所で読ませるなど、別の形が要る。

目的: Archon の文書（reference/workflow-language.md の「`allowed_tools` and `denied_tools` for Tool Restrictions」）は、ツールの名前を書く形だけを書き、パス付きの形が Claude Code に届くかを書いていない。Claude Code の文書 permissions の「Read and Edit」は、`Read(<パス>)` の拒む指定を Grep と Glob に当てるのは最善の努力だと書く。2026-12-28。

方法（結果を変えうる条件）:

- Archon は v0.19.0、Claude Code は 2.1.358、モデルは claude-sonnet-5-6。起動スクリプトから `--no-worktree` で動かした。
- `.git` がフォルダのリポジトリと、その git worktree（`.git` がファイルで、元のリポジトリの `.git/worktrees/<名前>` を指す）のそれぞれで、`run` と、その会話を続ける `followup` を持つステップに、決めた呼び出しをそのまま打たせた。拒む指定の無い形、`Read(.git)`、`Read(//**/.git)` を比べた。結果は、会話の記録の、ツールの戻りで見た。

### 結果（実機で確かめた事実）

- **`Read(//**/.git)`** は、フォルダでも worktree でも、`.git` そのもの、その中のファイル、worktree の指す先（作業フォルダの外）への Read、Grep、Glob を、`run` でも `followup` でも断った。リポジトリの根からの Glob の結果からも、`.git` の中のファイルが消えた。
- **`Read(.git)`** は、フォルダでは同じに効いたが、worktree の指す先は 3 つのツールのどれでも開けた。
- **拒む指定が無い**と、どれも開けた。リポジトリの根からの Grep だけは、指定が無くても `.git` の中を探さなかった。
- ふつうの文書、`.github/` の中、`.gitignore` は、どの形でも読めた。

## 検証 51: 起動した直後の実行を、待つコマンドで待てるか

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: スキル `run-workflow` と[使い方の手引きの「会話を使わずに動かす」](usage.md#会話を使わずに動かす)の、待つコマンドに、いつも `--timeout` を付け、起動に `--no-queue` を付ける手順。付けなくても待てるなら、外せる。

目的: Archon の文書（`reference/cli.md` の `workflow wait`）は、時間の上限は既定で無く、人の手が要るか終わるまで戻らないと書く。起動した直後に打つと、結果を出さずに戻った。2026-12-28。

方法（結果を変えうる条件）: Archon v0.20.2（リリースバイナリ、SQLite）。起動スクリプトから `workflow try --no-worktree --json` で起動し、出力の実行 ID に、すぐ `workflow wait <実行 ID> --json` を打った。

### 結果（実機で確かめた事実）

- **実行が `pending` のうちに打つと、`"result":"waiting","observedStatus":"pending"` の 1 行だけを標準エラーに出し、約 0.5 秒で、結果を出さずに終了コード 0 で終わった**（起動の直後から 1 秒後までに、何度打っても同じ）。
- **`--timeout 60` を付けると、同じ `pending` から待ち続け、実行が終わった所で結果の JSON を出した**。
- 実行が `running` になってからなら、`--timeout` が無くても待てた。
- **待ち行列に入った起動（`status` が `queued`）の実行 ID を待つと、`not_found`（終了コード 1）で落ちた**。同じ作業ツリーで、別の実行が動いている間に起動した物である。

## 検証 52: 打った場所の作業ツリーで動かすための、プロジェクトの登録

Archon の版を上げたら確かめ直す（入れ替えの作業）。

変わる決定: [起動スクリプトの仕様の「登録と動く場所」](specs/launch.md#登録と動く場所)の、普通に登録し、根にならなければ folder で登録する順と、[方式設計書の 9.4](design.md#94-動かす場所) の、登録を消さない決定、差分を集めるスクリプトがベースブランチを自分で引く決定。

目的: Archon の文書（`reference/cli.md` の `project add` と「Working directory」）は、作業ツリーの登録が本体になる事と、`--folder` が渡した場所をそのまま登録する事を書く。本体が登録済みのリポジトリの作業ツリーを folder で登録できるか、並べて動かして混ざらないか、作業ツリーを消した後に記録が読めるかは書いていない。2026-12-28。

方法（結果を変えうる条件）: 使い捨てのリポジトリ（本体、作業ツリー 2 つ、同じリモートの別の clone。リモートはローカルの bare リポジトリ）と、使い捨ての HOME。作業ツリーには、commit していないファイルを置いた。

### 結果（実機で確かめた事実）

- **本体が登録済みでも、作業ツリーを folder で登録でき、その作業ツリーで、commit していないファイルが見えて動いた**。別の clone も、folder なら登録できた。
- **folder で動かしたスクリプトのノードには、`BASE_BRANCH` が空の字で渡った**。本体の登録（repo）を `--no-worktree` で動かすと、リモートの既定のブランチが渡った。
- **2 つの作業ツリーから並べて起動すると、同時に動き、互いを待たせず、取り消さなかった**。`workflow runs` は、打った作業ツリーの実行だけを出した。
- **作業ツリーを消した後も、`workflow get`、`workflow logs`、`workflow result` は読めた**。同じ場所に作り直すと、同じ登録が使われた。登録を `project remove` で消すと、記録は読めるが、プロジェクトの ID が空になった。
- **フォルダの名前が同じ 2 つの作業ツリーを、初めて同時に登録すると、片方が `registration_refused`（`retry to allocate a free name`）で断られることがあった**。打ち直すと通った。
- 並べて呼んだ子の実行のうち、`mutates_checkout: false` を宣言しないワークフローの物は、片方が取り消された（同じ作業ツリーを取り合うため）。宣言した物は、並んで動く（Archon の文書 `reference/workflow-language.md` の「Running sub-runs side by side」）。
