# arsenal 検証記録

[方式設計書](design.md) の根拠として、2026-12-06 からローカルで検証した内容の記録である（検証 20 は、GitHub の CI で動かした）。実機で確かめた事実は、この文書が正本である。ほかの文書からは「検証 1」のように番号で参照し、結果は写さない。設計を読むだけなら、この文書を読む必要はない。用語は、方式設計書の「用語」にある。

書く物と書かない物（検証を足すときと直すときの基準。方式設計書の「設計の考え方」の 2 と 4 の当てはめ）:

- 書く物: ほかの文書（方式設計書、仕様、開発ルール、README、スキル）の決定か記述が頼っている事実。頼っている所は、新しく足す検証では、結果の項に書く（検証 22 までは書いていないので、「検証 <番号>」で検索して確かめる）。確かめたが、そうならなかった事実（例: 届かなかった）も、頼られていれば書く。その事実を確かめ直すのに要る条件（道具の版、モデル、認証の形、会話の開き方、入れたプラグイン、対象のリポジトリの形のうち、結果を変えうる物）。決定が待っている未確認の点。
- 書かない物: 手順の語りと経過、決定が頼っていない数字（時間、費用、トークン数など）、ほかの文書が正本の事の写し、その PR の中だけで意味のある事（PR の本文に書く）。
- 未確認の点は、同じ事を 1 か所にだけ置く。初めて出た検証に置き、後の検証で確かめたら、そこから消して、確かめた検証の番号を書く。
- 頼られているかは、ほかの文書と `skills/`、コードのコメントを「検証 <番号>」で検索して確かめる。消すときも同じに確かめる。

検証には、検証用の使い捨てリポジトリを使った。使った道具の版は、次のとおりである。違う版や環境で動かした検証は、その検証の方法に書く。結果は、その版での動きである。版が変わると、結果も変わりうる。Archon の版を上げるときに確かめ直すものは、方式設計書の 1.3 の手順にある。

| 道具                                                      | 版                                              |
| --------------------------------------------------------- | ----------------------------------------------- |
| Archon                                                    | v0.18.0（リリースバイナリ。SHA-256 を照合済み） |
| Archon が AI を呼ぶのに使うライブラリ（Claude Agent SDK） | 0.3.327                                         |
| Claude Code                                               | 2.1.337                                         |
| bun                                                       | 1.4.5                                           |
| git                                                       | 2.43.0                                          |
| OS                                                        | Linux                                           |

AI のモデルは、検証 7 から検証 12 と、検証 13 の試しは claude-haiku-5-5 である（検証 10 の、モデルの指定の確認だけは claude-sonnet-5-5）。検証 14 からは、その検証の方法に書く。

## 検証 1: 値をファイルで渡し、AI に読ませる

目的: プロンプトに値を埋め込まずに、前のステップの値を AI に渡せるか。

方法:

- `produce`（スクリプト。`output_format` あり）→ `prepare-review`（スクリプト。`with: { payload: $produce.output }` を `$ARTIFACTS_DIR/review/input.json` に書く）→ `review`（AI。`command:` の固定の Markdown に、そのファイルを読めとだけ書く）。
- 呼び出し元の設定は、切り離していない。

### 結果（実機で確かめた事実）

- 通しの実行が成功し、AI は `input.json` を Read で読んで答えた。
- `with:` の値は、Archon が JSON 文字列にして `INPUTS_PAYLOAD` に入れた。
- `produce` の出力が `output_format` に合わないと、`output_contract` の失敗になり、後続のノードはスキップされた。形式が壊れた値は、AI に渡る前に止まる。
- プロンプトに残る変数は `$ARTIFACTS_DIR`（どの実行にもある、実行ごとのフォルダ）だけで、ノード名も値も含まない。そのため、どのワークフローからでも同じ文面で使える。
- 呼び出し元のユーザーの指示ファイルは、AI のノードに読み込まれた。呼び出し元のプラグインと、そのフックとスキルは、読み込まれなかった。

### 分かった制約

- AI のノードの `command:` は、Markdown ファイルを 1 つしか指定できない。複数の部品を渡す形は検証 2。

## 検証 2: 部品を組み立てて、プロンプト全文を 1 回で渡す

目的: 当時の設計の 5 種類の部品を、1 つの AI のノードにまとめて渡せるか。いまの形（役の部品を `systemPrompt` に分ける）は検証 13。

方法: `produce`（検証 1 と同じ値）→ `assemble`（スクリプト。部品を決まった順に連結し、最後に値の JSON を「入力」として足して `{ prompt }` を返す）→ `review`（AI。`prompt: $assemble.output.prompt`）。

### 結果（実機で確かめた事実）

- 実行が成功し、値に由来する指摘と、ナレッジの部品に由来する指摘の 2 件が返った。部品と値の両方が AI に届いた。
- AI はファイルを読まなかった。部品のファイルには、値もノード名も含まれていない。

## 検証 3: Archon の機能の調査

方法: Archon v0.18.0 の文書（`packages/docs-web/src/content/docs/`）をすべて読んだ。オプションは `--help` でも見た。

### 読んで分かったこと

- `command:` の Markdown には、他のファイルの取り込みも継承もない（`guides/authoring-commands.md`）。
- 変数の置き換えは 1 回だけで、置き換えた値は再度は解釈されない（`reference/variables.md`。実機は検証 13）。
- `command:` の本文の `$` は、コードブロックの中でも変数になる。参照先の無い `$x.output` は読み込み時にエラーになり、`$ARGUMENTS` などは警告なしに置き換わる。
- AI のノードごとに `systemPrompt:` を指定できる（既定を置き換えることは検証 10）。
- 運用のコマンド:
  - `workflow run --item <キー> --detach --json`: キーを付けて起動し、実行 ID を返す。`--detach` が無いと、人向けの出力が混ざる。
  - `workflow attention --watch --protocol --json`: 人の対応を待つ物をストリームで出す（カーソルから再開できる）。
  - `workflow answer <実行 ID> --occurrence <ID> --as <名前>`: 1 回の停止に答える。2 回目は拒否される。実機では試していない（設計書が使うのは `workflow respond`。検証 6）。
  - ほかに、`workflow result`、`workflow wake --watch`、`workflow notice`、`archon metrics`、`forge pr.merge`（承認したコミットを指定してマージ）、`plugin add <owner/repo>@<tag>`。

### 未確認の点

- `--protocol` の出力。設計書は使わない方式にしたので、要るときに確かめる。

## 検証 4: takt のプロンプト構成部分の規模

方法: takt（別のワークフロー実行ツール。方式設計書の参考資料にある）の 0.79.0 のソースを、コメントと空行を除いて数えた。

### 読んで分かったこと

- プロンプトを生成する部分（`src/core/workflow/instruction/`）は約 2,500 行で、大半は takt 自身のワークフロー制御（git 操作の制限、レポート、ステータス判定、リトライ）だった。
- ファセットを並べるコアは、同じ作者の独立したライブラリ faceted-prompting（MIT、Node の標準機能だけ）にあり、takt は 0.6.1 を写して使う。
  - 並べる処理は 35 行。ペルソナはシステムプロンプトに、ナレッジ・インストラクション・出力契約・ポリシーはこの順でユーザーメッセージに置き、同じ種類は `---` でつなぐ。
  - 長いファセットの切り詰め 36 行、プレースホルダーの置き換え 25 行、ファイルを探して読む処理など約 200 行。

## 検証 5: 長いプロンプトが全文渡るか

目的: 組み立てたプロンプトが 32,768 文字を超えても、AI のノードに全文が渡るか。Archon は、32,768 文字を超えるノードの出力をファイルに退避し、`$(cat '<パス>')` に置き換える。

方法:

- 検証 2 のワークフローに、50,581 文字のナレッジの部品を足した（全体は約 51,000 文字）。
- 部品の中間と末尾に、指摘を 1 件足させる指示を置いた。部品とワークフローは、リポジトリに置いていない（長さを稼ぐだけの中身のため）。

### 結果（実機で確かめた事実）

- `prompt: $assemble.output.prompt` の形で、全文が渡った。中間と末尾の指示による指摘が両方返り、AI はファイルを読まなかった。
- もっと長い約 10 万文字と約 20 万文字は検証 10。

## 検証 6: 質問で一時停止し、回答で再開する

目的: 質問で一時停止し、回答 1 回で続きが動くかを、常駐プロセスなしで確かめる。AI のノードは使っていない。

方法: `plan`（スクリプト。質問の文）→ `ask`（`wait:`。`form: select`、選択肢 2 つと推奨案。1 つに `value: { size: small }`）→ `after`（スクリプト。`with: { answer: $ask.output }`）。

### 結果（実機で確かめた事実）

- `workflow run` は `ask` で一時停止して、終了コード 0 で終わった。回答までの間、常駐プロセスは要らなかった。出力に、推奨案と、選択肢ごとの回答のコマンド（`workflow respond <実行 ID> plan-a [text]` など）が出た。
- `workflow attention --json` で、質問の文、形式、選択肢、実行 ID、ノード名、停止の ID（`occurrence`）が取れた。
- `workflow respond <実行 ID> plan-a "小さく進める"` で、すぐに続きが動いて完了した。`plan` は再実行されず、`after` は `{"decision":"plan-a","text":"小さく進める","value":{"size":"small"}}` を受け取った。
- 完了した実行への 2 回目の `respond` は、`Cannot approve run with status 'completed'. Only paused runs can be approved.` で拒否された。
- `--detach` の起動と、プロセスの異常終了は検証 8。

## 検証 7: 呼び出し元の設定を、AI のノードから切り離す

目的: 設定フォルダを専用の場所に向けたとき、呼び出し元の設定が入らないか、認証が通るか、書き込みの禁止が効くか。

方法:

- 専用の設定フォルダ（当時の設計の `claude-config/`）と、新しい `ARCHON_HOME`。
- 専用の設定フォルダと作業フォルダに、合言葉入りの指示ファイルと、目印を作るフックを置いた。
- 認証は環境変数で渡した。権限モードは、Archon が固定する「確認なしで実行する」。

### 結果（設定の切り離し。実機で確かめた事実）

- 専用の設定フォルダの指示ファイル、フック、環境変数、禁止の設定は、すべて効いた。
- 呼び出し元の個人の指示ファイルは、範囲が「ユーザー設定だけ」なら読まれず、既定（プロジェクトとユーザー）だと、設定フォルダを向け直しても読まれた。
- 範囲ごとの結果（その場でも同じ）:

| 範囲の指定       | リポジトリの `CLAUDE.md` | リポジトリの設定 | 手元だけの設定 | `AGENTS.md` | 専用の設定 |
| ---------------- | ------------------------ | ---------------- | -------------- | ----------- | ---------- |
| 指定なし         | 読まれる                 | 効く             | 効かない       | 読まれない  | 効く       |
| ユーザー設定だけ | 読まれない               | 効かない         | 効かない       | 読まれない  | 効く       |
| 空               | 読まれない               | 効かない         | 効かない       | 読まれない  | 効かない   |

- `.archon/config.yaml` の範囲の指定は、ステップの既定として効いた。
- Archon が起動時に消す環境変数は、`CLAUDECODE` と、`CLAUDE_CODE_` で始まるもの（認証用を除く。検証 12）だけだった。ほか（キャッシュの保持時間の指定など）は、AI のノードまで届いた。

### 結果（認証。実機で確かめた事実）

- `CLAUDE_CODE_OAUTH_TOKEN` で認証が通り、値はログにも会話の記録にも出なかった。無いと、AI を呼ぶ前に終了コード 1 で止まった。
- 新しい `ARCHON_HOME` には、Claude のプロバイダーの導入と、既定のアシスタントの指定が要った。

### 結果（書き込みの禁止。実機で確かめた事実）

- ステップの `denied_tools` と `allowed_tools` は、そのツールの書き込みを止めた。コマンドのツールが残ると、コマンドでの書き込みは止まらない。
- 設定の `Edit(パス)` の禁止は、書くツールと、コマンドの単純な書き込み（リダイレクト、コピー）を止め、別のシェルやスクリプト言語で書く形は止めなかった。`Write(パス)` の禁止は効かなかった。
- ステップのサンドボックス（禁止は相対パス）を足すと、その形も止まった（`Edit(パス)` の禁止が無いと止まらない。検証 10）。

### 結果（スキルと並列。実機で確かめた事実）

- `skills:` に書いたスキルだけが渡った。同梱のスキル（簡素化の見直し）も書けば呼べ、中でサブエージェントを 4 つ使った。
- 範囲が「ユーザー設定だけ」だと、作業フォルダのスキルは渡らず、専用の設定フォルダの物は渡った。
- 1 つの実行の中で、4 つのステップを並列に動かせた。

### 推測

- 既定の範囲で個人の指示ファイルが読まれたのは親をたどる読み込み、相対パスのサンドボックスで止まったのは `Edit(パス)` の禁止の反映によると見られる。

## 検証 8: Archon の動かし方（その場での実行、既存のブランチとの往復、つなぎ方、再開）

目的: Archon の動かし方のうち、設計書が未検証としていた事項。

方法: 使い捨てのリポジトリとローカルのリモート。ほぼスクリプトのノードだけ（AI のノードは 1 回）。

### 結果（動かす場所と、読む場所。実機で確かめた事実）

- `--no-worktree` か `worktree.enabled: false` で、呼び出し元の作業ツリーで動き、コミット前の変更と定義が使われた。
- 既定では、`ARCHON_HOME` の下に、実行ごとの作業ツリーとブランチ（`archon/task-<ワークフロー名>-<実行 ID>`）ができ、コミット前の変更は見えない。名前と場所は `workflow run --detach --json` と `workflow get <実行 ID> --json` で取れた。
- `workflow run <名前> --from <ブランチ>` で作業中のブランチを起点にでき、できたブランチは fast-forward で取り込め、`archon complete <ブランチ>` で片付いた。
- 呼び出し元がチェックアウトしているブランチを `--branch` に指定すると、拒否された。
- 横の作業ツリーでは、定義とスクリプトは、基準のブランチの最新に呼び出し元のコミット前の変更を重ねた物だった（コミットだけの変更は使われない）。`--workflow-source <呼び出し元の作業ツリー>` で替えられる。
- 名前で指定したスクリプトは、`ARCHON_HOME` の下のコピーから PATH の bun で動くので、相対 import は失敗し、カレントディレクトリ起点の import は通った。

### 結果（値、質問、繰り返し、つなぎ方。実機で確かめた事実）

- ワークフローの入力は、配線なしでスクリプトのノードに `INPUTS_<名前>` で届いた。宣言の無い入力と必須の不足は、開始前に拒否された。
- `--detach` の実行が質問で止まると、`workflow wait <実行 ID> --json` と `workflow attention --json` で質問が取れ、`workflow respond` で続いた。
- AI を呼ばない繰り返しは、`loop_group:` と `until_bash:` で書けた（`loop:` の本体は AI のノードだけ）。`max_iterations` に達すると、ノードも実行も失敗した。
- AI のノードが書いたファイルのパスを JSON で返させると、次のスクリプトが読めた。AI が読んだかは、実行の記録で機械的に確かめられる。
- `workflow:` ノードで呼んだ子は、親と同じ作業ツリーで動き、子の `returns:` を親が読めた。
- 呼び出し元は、`workflow run --detach --json`、`workflow wait`、`workflow result` で結果を取れた。
- トリガー（実行の終了で次を起動）も動いたが、設定はリポジトリの外（`ARCHON_HOME`）に置き、ホスト名と OS のユーザーの ID を書く必要があった。
- `workflow run` と `workflow wait` は、宣言した結果が失敗でも終了コード 0 だった。成否は JSON の `status` と `outcome` で見る。

### 結果（異常終了とそのほか。実機で確かめた事実）

- 実行中に Archon を強制終了すると、実行は「実行中」のまま、作業ツリーとコミット前の変更も残った。
- `workflow resume <実行 ID>` で、完了済みのノードは飛ばされ、途中のノードはやり直されて完了した。
- 実行中だったスクリプトのノードの子プロセスは生き残り、再開の前に止めないと、同じノードが二重に動く。
- `origin/HEAD` が無いと、横の作業ツリーでの実行が始まらず、`git remote set-head origin -a` で直った。
- `archon complete` は、GitHub に PR の一覧を問い合わせる。

## 検証 9: Archon に同梱のワークフローと、横の作業ツリーでの依存

目的: 同梱の実装、調査、計画のワークフローが動くか。`core/`（当時の設計の、共有のコードの置き場）が外部のパッケージに依存しても動くか。トリガーでの引き継ぎと、作業ツリーの外のファイルの読み取り。

方法:

- 使い捨ての TypeScript のリポジトリと、ローカルのリモート。設定は検証 7 の切り離し（範囲は「ユーザー設定だけ」）。
- GitHub の認証は渡さず、GitHub の CLI は失敗を返す偽物にした。モデルの段階は、すべて同じモデルに割り当てた。
- PR 作成のワークフローは、下見の実行（`--dry-run`）だけ。

### 結果（同梱の実装、調査、計画。実機で確かめた事実）

- そのままでは、3 本とも、作業ツリーを作る前に、リモートのホストに対応するプラグインが無いとして拒否された。
- 定義をリポジトリの `.archon/workflows/` と `.archon/commands/` に写すと、同名の同梱版を上書きして起動した（コミット前でも）。写す量は、実装と調査が各 2 ファイル、計画が 2 ファイルと方針の文書 8 個（パックの共有の文書を参照するため）。
- 実装は、`archon/task-<ワークフロー名>-<実行 ID>` のブランチにコミットを 1 件作った。作者は git の設定のままで、AI の署名は無く、push はされず、作業ツリーは残った。
- 実装は、検査が通らなくても（依存の不足）、実行の状態は完了で、宣言された結果だけが失敗だった。
- 調査の報告と計画の文書は、`ARCHON_HOME` の下の実行ごとの成果物の置き場にでき、リポジトリは変わらず、作業ツリーとブランチは自動で消えた。
- 質問は出ず、GitHub の CLI の呼び出しは 0 回だった。外部への通信は、AI が打った型検査のパッケージの取得の 1 件だけだった。
- いちばん上の段階も、割り当てたモデルで動いた。検証 7 の切り離しも効いた（呼び出し元の個人の指示ファイルは入らなかった）。
- PR 作成の下見の実行は、コードも AI も動かさず、ノードのつながりだけを確かめた。

### 結果（`core/` が外部のパッケージに依存する場合。実機で確かめた事実）

- 横の作業ツリーに `node_modules` は無いが、bun が実行時にパッケージを自動で入れて動いた（キャッシュが空なら外部から取得）。
- bun の自動の導入を切ると失敗し、Archon の設定の `worktree.postCreate`（`bun install --frozen-lockfile`）、`worktree.linkFiles`、`worktree.copyFiles`（どちらも `node_modules`）のどれかで動いた。
- 名前で指定したスクリプトが直接パッケージを import すると、失敗した（コピーから動くため。検証 8）。`core/` を経由すると通った。

### 結果（トリガーの引き継ぎ、作業ツリーの外、パックの入口。実機で確かめた事実）

- トリガーに `"checkout": "ended-run"` を書くと、次のワークフローは前の実行と同じ作業ツリーとブランチで動き、コミットしていないファイルも見えた。
- 次のワークフローの最上位に `mutates_checkout: false` があると、前の実行のコミットを起点にした新しい作業ツリーで動いた。ノードに書いただけでは、この扱いにならない。
- 前の実行が宣言した結果は、次のワークフローの入力として渡った。
- 作業ツリーと `ARCHON_HOME` の外のファイルは、絶対パスで渡すと、コマンド、スクリプト、AI のどのノードからも読めた。サンドボックスを付けた AI のノードでも読め、書き込みは拒否された。
- 入口（`entrypoints`）が 1 つも無い `archon-plugin.json` を最上位に置くと、`validate workflows` が `entrypoints: must declare at least one entrypoint` で無効とした（2026-12-06）。

### 読んで分かったこと

- 同梱のパックは、どの起動でも、リモートのホストに対応するプラグインがあるか、それが要る操作に対応するか、認証で PR の読み取りが 1 回通るか、の 3 つを確かめる。
- モデルの段階の既定は、下から haiku、sonnet、opus で、実装と計画はいちばん上を指定する。割り当ては `tiers:`、`--model`、`--config` で変えられる。
- 費用の上限は、CLI からは付けられず、定義に書く。実装、調査、計画の定義には、スキル、MCP、フック、サンドボックスの指定が無い。
- PR 作成のワークフローは、AI が対象と文面（題名と本文）を決め、スクリプトが push と PR の作成を行う 2 ノードで、間に人の確認は無い。push は強制なしで、直後に読み返す。push 先は、AI が宣言したホストとパスに URL が合うリモートを探す。PR は既定でドラフトで、同じブランチの open の PR があれば、それを使う。

### 未確認の点

- リモートのホストに対応するプラグインを入れた状態での、同梱ワークフローの動き。PR 作成のワークフローの実際の動き。どちらも外部への通信と認証が要り、arsenal は使わない（方式設計書の 8 章）。
- 費用の上限の指定の効き。

## 検証 10: AI のノードの費用と設定（キャッシュ、モデル、長いプロンプト、サブエージェント、再開、同時の実行、サンドボックス）

目的: 方式設計書が、その時点で未検証としていた事項のうち、AI のノードの費用と設定に関するものを確認する。

方法（結果を変えうる条件）:

- 検証 7 の切り離し（専用の設定フォルダ、専用の `ARCHON_HOME`、読み込む範囲は「ユーザー設定だけ」）。子プロセスには、決めた名前の環境変数だけを通した。
- 専用の設定に、禁止の設定を置いていない。
- AI のノードは、すべて新しい会話。数値は、会話の記録と Archon の実行記録から取った。

### 結果（実機で確かめた事実）

**キャッシュと入力の量**:

- プロンプトが 1 行のステップの、最初のリクエストの入力は、ツールを絞らないと 20,901 トークン、`allowed_tools` で 1 つに絞ると 5,202（約 4 分の 1）、`systemPrompt:` を書くと 2,103 だった。
- 新しい会話のステップでも、ツール定義とシステムプロンプトの部分は、キャッシュから読まれた。プロンプトの本文は、約 10 万文字でも、毎回書き込みになった。
- キャッシュの書き込みは、保持時間を指定しないと 1 時間の枠で、サブエージェントの分だけは 5 分の枠だった。
- Archon の実行記録の入力のトークン数は、キャッシュの読み書きを含む合計で、会話の題名を作るリクエストの分が足されることがあった。

**モデルと effort**:

- ステップと別名（`aliases:`）に書いたモデルと effort は、指定どおりにリクエストに載った（会話の記録で見られる）。effort の優先順位は、ステップ、ワークフローの既定、別名の順で、ソースも同じである。
- Archon の実行記録のモデル名は、誤ることがある。上位を指定した 3 ステップのうち 2 つで、下位の名前が記録された（題名を作るリクエストの分を拾ったと見られる。推測）。

**システムプロンプトと長いプロンプト**:

- `systemPrompt:` の文は、既定のシステムプロンプトに置き換わって渡った。専用の設定フォルダの指示ファイルは、それでも届いた。
- スクリプトのノードが出した約 10 万文字と約 20 万文字のプロンプト（英数字）は、切り詰められずに全文が渡った。日本語は、確かめていない。

**サブエージェントと並列の実行**:

- Archon の実行記録には、ステップ 1 件の合計だけが残る。サブエージェントごとの内訳は、会話の記録の隣の、サブエージェントごとの記録にだけある。
- サブエージェントは、ステップのモデルと effort で動き、専用の設定フォルダの指示ファイルも届いた。サブエージェントごとに別のモデルを指定できるかは、確かめていない（arsenal は使わない。方式設計書 2.8）。
- `fan_out` は、`workflow:` と `include:` の両方で並列に動き、結果は入力の順の配列として次のノードが読めた。`workflow:` は件数分の子の実行ができ（親のノードに合計、作業ツリーは共有）、`include:` は実行 1 件のままだった。

**途中での異常終了**:

- AI のノードの途中で Archon のプロセスを強制終了すると、実行は「実行中」で残り、作業ツリーと書きかけのファイルも残った。子プロセス（Claude Code と実行中のコマンド）は、数秒で自分で消えた（スクリプトのノードとは違う。検証 8）。
- `workflow resume <実行 ID>` では、AI のノードが新しい会話で最初からやり直され、済んでいたコマンドも、もう一度実行された。`--json` を付けると、確認だけで、続きは動かなかった。
- 実行記録の費用は、やり直した回の分だけで、強制終了した回の分は、会話の記録にしか無い。

**同時の実行**: 同じ設定フォルダと `ARCHON_HOME` で、横の作業ツリーで 2 つ同時に動かすと、両方完了し、会話の記録、実行記録、作業ツリー、ブランチは混ざらなかった。

**サンドボックス**:

- 絶対パスの `denyWrite` と、作業フォルダの外への書き込みは、止まった。相対パスの禁止は、横でもその場でも止まらなかった。
- 通信は、`allowedDomains` だけでは、リストに無い宛先にも届いた。`deniedDomains` は効き、許可より優先された。試したのは、AI が実行するコマンドからの通信だけである。

**プロキシ**: 子プロセスの環境変数からプロキシの指定を落とすと、プロキシが要る環境では、AI のノードは、失敗せずに、応答の無いまま再試行を続けた。

### 読んで分かったこと

- `include:` の並列の中には、一時停止を置けない。失敗した件は、既定では失敗の印を付けて配列に入り、ノードは成功になる。同時の数は、`max_parallel` で絞る（文書）。
- `deniedDomains` は、Archon が形を検査せずに Claude Code に渡す（ソース）。

## 検証 11: 別のリポジトリからワークフローを呼ぶ

目的: 定義を arsenal のリポジトリに置き、別の対象のリポジトリで作業する Claude Code の会話から、対象に対してワークフローを動かせるか。どの呼び方で動くか。起動の速さと、失敗したときの見え方。

方法（結果を変えうる条件）:

- 検証 7 の切り離し（専用の設定フォルダ、当時の専用フォルダの下の `archon-home/` を `ARCHON_HOME` に指定、子プロセスには決めた名前の環境変数だけを通す）。
- 対象のリポジトリは、`.archon/` を持たず、ローカルの bare リポジトリをリモートに持つ。リモートの無いリポジトリと、git でないフォルダでも打った。
- 対象と専用の設定フォルダに、別々の合言葉の指示ファイルと、目印を作るフックを置いた。
- 起動は、Claude Code の会話の Bash から。AI のノードは、新しい会話で、ツールを絞った形。

### 結果（実機で確かめた事実）

**定義の見つけ方**:

- 対象で `archon workflow run <名前> --workflow-source <arsenal のリポジトリ>` を打つと、arsenal の `.archon/workflows/` の定義が、対象に対して、その場（`--no-worktree`）でも横の作業ツリーでも動いた。
- `--workflow-source` が無いと、`--cwd <対象>` や `--project <arsenal のリポジトリ>` を足しても、`Workflow '...' not found.` で終了コード 1 になった。
- `archon-home/` 直下の `workflows/`、`commands/`、`scripts/` に、arsenal の `.archon/` の下へのシンボリックリンクを置くと、`--workflow-source` なしで動いた。
- `--workflow-source` の先に無い名前は、同梱に同名があっても、`... Archon found it only in the bundled scope. Nothing was started.` で終了コード 1 になった。無い場所を指すと、`--workflow-source is not a directory` で終了コード 1 になった。
- `workflow list` は `--workflow-source` を受け付けず、`archon validate workflows` は受け付ける。arsenal のコミットしていない変更も読まれた。

**設定の効き**:

- arsenal の `.archon/config.yaml` は、対象が別のリポジトリだと効かない。別名は `Unknown alias '@...'. Defined aliases: small, medium, large` で失敗し、`settingSources:` も効かずに対象の合言葉とフックが入り、`worktree.postCreate` も動かなかった。
- `archon-home/` 直下の `config.yaml` に `assistants.claude.settingSources: [user]` と `aliases:` を書くと、別名（モデルと effort がリクエストに載った）と切り離しが効いた。`--config <ファイル>` で渡しても同じだった。
- 対象にコミットした `.archon/config.yaml` の `settingSources: [project, user]` は、`archon-home/` 直下の `[user]` に勝ち、切り離しが崩れた（その場でも、リモートの基準のブランチに載せた横でも）。`--config` で渡した `[user]` は、対象の指定に勝った。
- `--config` に `worktree:` を含めると、`Run config key 'worktree' cannot apply: ...` で、実行の前に失敗した。`worktree.postCreate` は、対象にコミットした設定の物は横で動き、`archon-home/` 直下の物は動かなかった。
- 定義を `archon-home/` 直下の `workflows/` に置くと、別名は `... which is not portable for global workflows` で検査が失敗する（small、medium、large か、モデル名なら通る）。

**arsenal のコードと部品の読み込み**:

- 名前付きスクリプトは、Archon が実行の前に写して固定したコピー（凍結されたコピー）から動き、カレントディレクトリは対象（横なら、その作業ツリー）である。平らな配置（`.archon/scripts/*.ts`）から arsenal の `core/` への相対 import は、失敗した（検証 8）。arsenal の場所を環境変数で渡すと import できた。Archon は、arsenal の場所を表す変数を用意しない。
- pack の形（`.archon/workflows/<pack>/` の下に `.shared/`）では、スクリプトから `../../.shared/core/...` を import でき、AI のノードは `$PACK_DIR/.shared/parts/...` を Read で読めた。
- arsenal の根に `archon-plugin.json`（`kind: workflow-pack`）を置き、`--workflow-source` で根を指すと、リポジトリ全体が凍結される。`$PACK_DIR` は、凍結されたコピーの根を指す。最上位の `core/` は名前付きスクリプトから `../../core/...` で、`facets/` はスクリプトと AI のノードから `$PACK_DIR/facets/...` で読めた。
- ワークフローに直に書いた、名前の無いスクリプトでは、相対 import は使えず（`import.meta.dir` がカレントディレクトリになる）、`PACK_DIR` からの絶対パスなら通った。`.archon/commands/*.md` は、AI のノードが使えた。
- 最上位の `core/` が外部のパッケージ（`ms`。`package.json` と `bun.lock` はコミット済み、`node_modules` は無視）に依存する場合:
  - 凍結されたコピーに `node_modules` は無いが、bun の自動の導入で、コピーの `package.json` の版が入り、その場でも横でも通った（検証 9）。
  - 対象の根に `bunfig.toml`（`[install] auto = "disable"`）を置くと、`Cannot find package 'ms'` で失敗した。bun は、カレントディレクトリ（対象）の設定を読み、arsenal の物は使わない。横では、リモートの基準のブランチに載せると効いた。
  - arsenal で `node_modules` を追跡に入れる（`git add -f`）と、自動の導入を切っても通った。

**結果の受け取り**:

- `workflow run --detach --json`、`workflow wait <実行 ID> --json`、`workflow result <実行 ID> --project-of <実行 ID> --json` は、その場でも横でも、対象の外のフォルダからも通った。`result` は、`--project-of` が無いと `Usage: ... --project-of ...` で終了コード 1 になる。
- `returns:` を宣言すると `"result":{"kind":"result","value":{...}}` が返り、無いと `"kind":"none"` と `not_declared` になった。
- `wait` は、標準出力に最終の JSON だけを、標準エラーに進捗の JSON（`"result":"waiting"`）を出した。
- AI が書いたファイルは、その場では対象の作業フォルダに、横では作業ツリーの中にでき、対象の本体は汚れなかった。`$ARTIFACTS_DIR` は、`archon-home/` の下の、リポジトリごとの `artifacts/runs/<実行 ID>/` だった。
- 横の作業ツリーは、未コミットの変更がある（フックが作る目印でも）か、リモートが無いと、`Kept worktree ...` と出て残った。後始末は、呼び出し元の仕事になる。

**会話の中から打つ**:

- 入れ子の検出、環境変数、サンドボックス、権限による支障は、出なかった。ただし、会話から打つコマンドから `CLAUDE_CODE_OAUTH_TOKEN` が消えることが、検証 17 で分かった（この検証の認証の渡し方は、記録していない）。
- 起動から最初の AI のノードまでは、典型で、その場が約 1.25 秒、横が約 1.5〜2.0 秒だった（2.4〜3.5 秒の回も何度かあった。原因は調べていない）。

**前提が欠けたとき**:

- 認証が無いと、AI のノードの前に、`Credential preflight failed for provider 'claude' (vendor 'anthropic'): no usable login; ...` で終了コード 1 になった（`--detach --json` では `{"ok":false,"error":...}`）。横の作業ツリーは残らなかった。
- git のリポジトリでないと、`Not in a git repository.` で終了コード 1 になった。`--folder` を付けると、その場で動いた。
- リモートが無くても動いた（横は作業ツリーが残る。基準のブランチは決まらない。検証 16）。

**凍結の範囲と、ファイル数による遅れ**:

- `archon-plugin.json` のある根を指すとき、凍結されるのは、git が追跡するファイルと、無視されていない未追跡のファイルである（`.git/` と、無視された `node_modules/` は入らない）。
- コピーは、`archon-home/` の下の `workflow-source/store/<鍵>/` にでき、同じ内容の実行は 1 つを共有し、実行の後も残る。`archon home status` は、実行の終了から 14 日を過ぎた物を、解放の対象とした。同梱のワークフローと部品も入るので、1 つが約 1.4 MB からになる。
- 41 行の Markdown を追跡に足すと、スクリプトだけの実行が遅くなった。ノードの間は、ファイル数に応じて伸びた（理由は調べていない）。

| 足したファイル数 | 最初のノードまで（秒） | ノードの間（秒） |
| ---------------- | ---------------------- | ---------------- |
| 0                | 約 0.6                 | 約 0.04          |
| 500              | 約 0.85                | 約 0.13          |
| 5,000            | 1.4〜3.3               | 約 0.7           |

### 読んで分かったこと（文書）

- `--workflow-source` は、定義、コマンド、スクリプトを読む場所を指し、`--cwd` は、作用する場所を指す。前者を付けても、`.archon/config.yaml` は、起動した場所（対象）の物を読む。実機と合った。
- `--config` で渡せるのは、`assistant`、`assistants`、`tiers`、`aliases`、`workflows`、`docs.path`、`env` である。`worktree`、`container`、`commands`、`defaults` は渡せない。
- `worktree.*` は、登録されたリポジトリの設定から読む。
- 横の作業ツリーは、リモートの基準のブランチを元に作る。リモートに載せていない commit は入らない。
- pack の中のスクリプトは、対象の `package.json` と `node_modules` に依存しない、とある。実機では、凍結されたコピーの `package.json` が、bun の自動の導入に使われた。
- 凍結されたコピーは、実行の前とノードごとに、全体の内容が検査される。

### 推測

- 外部のパッケージの解決は、bun の自動の導入とキャッシュに頼るので、キャッシュが空でネットワークに出られない環境では、失敗すると見られる。
- 文書が数千ファイルになると、ノードの多いワークフローほど遅くなると見られる。文書を凍結の範囲の外に置くか、ワークフローの部品だけの pack に分ける形が、有利と見られる。

### 未確認の点

- 対象のリポジトリの `.archon/config.yaml` が、`settingSources` 以外の項目（`aliases:` など）で、`--config` で渡した設定と食い違う場合の、項目ごとの優先順位（確かめたのは `settingSources` だけ）。
- AI のノードが多いワークフローでの、凍結にかかる時間の影響。
- 動いている最中に arsenal のリポジトリを書き換えた場合（文書には「動いている実行は、凍結されたコピーを使い続ける」とある）。止まった実行と、プロセスが落ちた実行の再開は、検証 14 で確かめた。
- `isolation cleanup` による、残った作業ツリーの片付け（検証では、git で消した）。

## 検証 12: 呼び出し元の設定フォルダのまま、読み込む範囲を空にする

目的: 設定フォルダを向け直さず、読み込む範囲（`settingSources`）を空にするだけで、呼び出し元の設定が AI のノードに入らなくなるか。認証は、どの形で通るか（検証 7 は、専用の設定フォルダで確かめた）。

方法（結果を変えうる条件）:

- 呼び出し元に見立てた設定フォルダに、表の上の 6 つを置いた。実際に使っている設定フォルダ（プラグイン、フック、個人の指示ファイルあり）でも動かした。
- 対象のリポジトリに、指示ファイル、フック、範囲を「プロジェクトとユーザー」に広げる `.archon/config.yaml` をコミットした（検証 11 と同じ）。
- 範囲は `--config` で渡した。その場（`--no-worktree`）で動かした。

### 結果（実機で確かめた事実）

| 置いたもの                     | 範囲が空   | ユーザー設定だけ（対照） |
| ------------------------------ | ---------- | ------------------------ |
| 設定フォルダの指示ファイル     | 入らない   | 入る                     |
| 設定フォルダのフック（2 種）   | 動かない   | 動く                     |
| 設定ファイルの環境変数         | 届かない   | 届く                     |
| 設定フォルダのスキル           | 渡らない   | 渡らない                 |
| 設定フォルダの MCP サーバー    | 起動しない | 起動しない               |
| `apiKeyHelper`（キーを出す）   | 動かない   | 動く                     |
| 対象のリポジトリの指示ファイル | 入らない   | 入らない                 |
| 対象のリポジトリのフック       | 動かない   | 動かない                 |
| 呼び出し元のプロセスの環境変数 | 届く       | 届く                     |

- スキルが対照でも渡らなかったのは、`skills:` に書いていないためである（検証 7）。範囲が空だと、書いても渡らない（検証 22）。
- 実際に使っている設定フォルダでも、範囲が空なら、個人の指示ファイル、プラグイン、フックの出力は入らなかった。会話の中から起動スクリプトを打っても同じだった（Claude Code 2.1.339 では、会話から打つコマンドに `CLAUDE_CODE_OAUTH_TOKEN` が届かない。検証 17）。
- 認証: `CLAUDE_CODE_OAUTH_TOKEN` で渡すと、範囲が空でも通った。渡さないと、範囲が空なら `Credential preflight failed for provider 'claude' ...: no usable login; ...` で、AI を呼ぶ前に終了コード 1 になり、`apiKeyHelper` は呼ばれなかった。範囲が「ユーザー設定だけ」なら、`apiKeyHelper` が呼ばれた。

### 読んで分かったこと

- Archon v0.18.0 の実行ファイルで、起動時に消さずに残す `CLAUDE_CODE_` の名前は、`CLAUDE_CODE_OAUTH_TOKEN`、`CLAUDE_CODE_USE_BEDROCK`、`CLAUDE_CODE_USE_VERTEX` の 3 つだった。

### 未確認の点

- 普通のログイン（設定フォルダへの保存）、API キー、ゲートウェイ、Bedrock、Vertex、Foundry での認証。

## 検証 13: 置き場を分け、起動のときに展開する設計（ステップの型）

目的: 置き場を分け、起動のときに平らなパックへ写す設計（方式設計書の「置き場と依存の向き」、起動スクリプトの仕様の 3 章）が頼る、Archon の文書に無い動きを確かめる。

方法（結果を変えうる条件）: 2026-12-08。`review-change` と同じ形のステップとワークフローを展開し、`--workflow-source` と使い捨ての `ARCHON_HOME` で動かした。認証は環境変数で渡した（検証 12）。AI を呼ばない確かめは、模擬実行（`workflow run --dry-run --exec-code`）と `workflow test` で行った。

### 結果（実機で確かめた事実）

- **通しで動く**: `--config` を付けた `workflow run`、`workflow wait`、`workflow result` で完了し、作業ツリーは変わらなかった。
- **部品の中の `$` は字のまま届く**: `$INPUTS.input`、`$<ノード>.output`、`$ARTIFACTS_DIR`、`{{x}}` は、`systemPrompt` の側でも `prompt` の側でも置き換わらずに届いた（Archon の文書 `reference/workflow-language.md` の「置き換えた値は読み直さない」と合う）。`systemPrompt: $assemble.output.system` は解決された。
- **取り込んだステップの `context: fresh` のノードは、取り込んだ側の会話を引き継がない**（会話の ID が別）。`context: shared` なら引き継いだ。
- **パックの中では、フォルダが違ってもファイル名が重なれない**（例: `probe/probe.yaml` と `step-probe/probe.yaml`）: 「Workflow filename collision across packaged folders」で止まった。ステップを `step-<名前>/step-<名前>.yaml` にすると通った。
- **`workflow test` は、展開先をそのまま渡すと答えの例を見つけない**（「No fixtures found」）。使い捨てのプロジェクトの `.archon/workflows/arsenal/` に写して commit すると通り、参照を壊すと終了コード 1 になった。取り込んだノードの答えは `<ノードの id>__assemble`、`<ノードの id>__run` の名前で読まれた。ステップの例に `exec-code: true` を書くと、つなぐコードが動き（`PACK_DIR` も渡る）、部品の文が AI のノードの文に入った。
- **`loop_group:` の中でステップを `include:` できる**: 周ごとにステップが動き、`until_bash` が `$<取り込むノードの id>.output` を読んで止まり、後のノードは繰り返しの出力を読めた（Archon の文書 `guides/loop-nodes.md` にもある）。
- **`workflow test` は、モデルの別名を解決しない**: 無い別名でも通るので、`--config` が無くても動く。
- **`archon validate workflows` は使えない**: `--config` を受け付けず、別名を知らずに「Unknown alias」で失敗する。

## 検証 14: 止まった実行を再開したとき、展開先を書き換えたり消したりしても影響しないか

目的: 起動スクリプトは、起動の直前に `~/.arsenal/packs/<ハッシュ>/` に展開先を作り、使われずに 1 日を過ぎた物を消す（[起動スクリプトの仕様](specs/launch.md) の 3 章）。止まった実行を後で再開するとき、次を確かめる。

- 始めたときの中身で続くか（間に置き場を書き換えた場合）。
- 待つ間に展開先が消えても、再開できるか。
- 再開の後の AI のノードに、起動のときに `--config` で渡した設定（別名と `settingSources: []`）が効くか。起動スクリプトは、`--config` を `workflow run` のときだけ足し、答え（`approve`）と `resume` には足さない。

方法（結果を変えうる条件）:

- 2026-12-08 と 2026-12-09。使い捨ての HOME。arsenal の追跡ファイルの写しに、試し用のワークフローを足した。対象は空に近い使い捨てのリポジトリで、どれも、その場（`--no-worktree`）で、起動スクリプトを通して打った。
- 試し用のワークフローは、答えを待つノード（`wait:` の `form: approval`）か、プロセスを落とすための `sleep` のノードの後に、次のどちらかを置いた。
  - 版の文字を出すノード 4 種: 名前で呼ぶスクリプト、部品を読むつなぐコード、YAML に直に書いた `bash:`、`include:` したステップ。
  - AI のノード: 別名 `@review` を haiku、effort low に向けた試し用の設定（ほかは当時の `engine/launch/archon-config.yaml` と同じ）、`allowed_tools: []`。指示ファイルの合言葉（設定フォルダの `CLAUDE.md` と、対象にコミットした `CLAUDE.md`）を答えさせた。認証は環境変数（検証 12）。`ARCHON_HOME` の `config.yaml` には、別名も範囲も書いていない。

### 結果（展開先と再開。実機で確かめた事実）

答え: 再開した実行は、始めたときの中身で続く。待つ間に展開先が消えても、再開できる。どの再開でも新しい展開先はできず、展開は `workflow run` のときだけだった。

- 止まった後に、置き場を書き換えても、展開先の中の写しを直に書き換えても、答えた後は、始めたときの中身で動いた。
- 止まった後に、別の `workflow run` の展開で古い展開先として消されても、`packs/` を丸ごと消しても、答えると、始めたときの中身で完了した。
  - その別の起動は、`Workflow already active on this path (paused)` で断られた（Archon の決まり）が、展開と古い展開先の削除は、断られる前に済んでいた。
- 途中でプロセスが落ちた実行（「実行中」のまま残る。検証 8）も、`packs/` を消してスクリプトを書き換えた後の `workflow resume` で、始めたときの中身で完了した。
- 終わった実行の始め直し（`workflow run --supersedes <実行 ID>`）は、名前を書かないと、`--supersedes without a workflow name takes --workflow-source from the run it supersedes.` で断られた（起動スクリプトが `--workflow-source` を足すため）。名前を書くと、そのときの置き場から新しく展開して始まった。
- 実行の記録（`workflow get <実行 ID> --json` の `metadata.run_config`）に、`--config` で渡した項目（`assistant`、`assistants.claude.settingSources`、`aliases.@review`）が残っていた。

### 結果（再開の後の AI のノードと設定。実機で確かめた事実）

答え: 再開の後の AI のノードにも、起動のときの設定が効く。待つ間に設定のファイルを書き換えても、再開には効かない。

- 範囲が空の設定で始めて `workflow approve` で答えると、AI のノードは `claude/haiku` で動き、合言葉を答えなかった（`NONE`）。範囲を `[project, user]` にした対照では、2 つとも答えた。
- 止まった後に、設定のファイルを範囲 `[project, user]`、別名 `model: sonnet` に書き換えてから答えても、プロセスが落ちた後に同じに書き換えて `workflow resume` を打っても、`claude/haiku` で動き、`NONE` と答えた。`Unknown alias` は出なかった。

### 読んで分かったこと

- 再開は、起動のときに凍結した写し（検証 11）を読む。CLI の文書に「Fresh runs only: a resumed run executes the source it already captured.」とあり、写しが無いか書き換わった実行は `source_unavailable` で失敗する。写しの残る期間は検証 11、待機中の実行の扱いは方式設計書の 1.2 にある。
- `--config` の設定は、起動のときに封じて記録し、再開ではその記録を戻す（文書の「A continuation restores the sealed layer recorded when the run started」）。
- どちらも、実機の結果と合った。

### 未確認の点

- 横の作業ツリー（`--no-worktree` を付けない形）での再開。凍結は動かす場所によらず起動のときに行われる（文書）ので、同じと見られる。
- 部品をつなぐステップ（`assemble` の後に AI を呼ぶ形）の再開。部品は凍結された写しから読むので、同じと見られる。
- `workflow respond`（`select` などの形の答え）の後の再開。`approve` と同じ道を通る（文書）ので、同じと見られる。
- 実行の終了から 14 日を過ぎた後の、`--supersedes` での始め直し。

## 検証 15: プラグインとして入れた形から、起動スクリプトまでの道

目的: arsenal を clone せず、Claude Code のプラグインとして入れた形で、スキルの指す起動スクリプトが、読み取り専用の写しから動き、写しと対象のリポジトリに何も書かないか。AI は呼ばない。2026-12-08 に確かめた。

方法（結果を変えうる条件）: Claude Code 2.1.339、使い捨ての HOME。`claude plugin install arsenal --marketplace 'raiki61/arsenal#<ブランチ>'` で入れ、写しを `chmod -R a-w` で読み取り専用にした。対象は空の commit だけのリポジトリ。認証は渡していない。

### 結果（実機で確かめた事実）

- 一覧（`.claude-plugin/marketplace.json`）が GitHub から読まれて入り、スキルは `arsenal:run-workflow` として読まれた。写しは `~/.claude/plugins/cache/arsenal/arsenal/<commit の先頭 12 桁>/` に、リポジトリの根の下の全部が入った。
- 写しには、開発用の道具の `node_modules` もできた（入る条件と、`dev/` に移した後は検証 18）。
- 読み取り専用の写しから、`provider add claude` は通り、`workflow run` は展開して Archon に渡り、`Credential preflight failed` で終了コード 1 になった。展開先は `~/.arsenal/packs/` の下で、名前は clone から展開したときと同じだった。
- 写しにも対象にも、実行で出来たファイルは無かった（写しの `.in_use` は、Claude Code が入れたときの物）。
- ブランチへ commit を足して `claude plugin update arsenal@arsenal` を打つと、新しい commit の写しが別のフォルダにできた。
- プロバイダーを入れる前の `workflow run` は、`Provider 'claude' is not installed. Add it with: archon provider add claude` で終了コード 1 になった。

## 検証 16: 1 本目のワークフロー（review-change）を、起動スクリプトから通しで動かす

目的: issue #6 の完了の条件。arsenal を入れていないリポジトリで、`review-change` を名前 1 つで起動し、結果を JSON で受け取れ、作業ツリーが変わらないか。

方法（結果を変えうる条件）: 2026-12-09。

- 対象: 使い捨てのリポジトリ。基準のブランチ `main` に、`AGENTS.md`（公開する関数には `math.test.ts` にテストを書く）と、`add` だけの `math.ts`。作業のブランチに、commit した変更（引数の順が逆の `sub`）、commit していない変更（足し算になっている `mul`）、追跡していない `USAGE.md`（`sub` と `mul` の正しい説明）。
- 使い捨ての HOME。その場（`--no-worktree`）。認証は `CLAUDE_CODE_OAUTH_TOKEN`。モデルは `@review`（opus、effort high）。

### 結果（実機で確かめた事実）

- **基準のブランチが決まらないと、collect で止まる**: リモートが無いか、リモートの `HEAD` が無いブランチを指すと、Archon は基準のブランチ（`BASE_BRANCH`）を渡さず、collect（変更を集める段階）が「`BASE_BRANCH is not set`」で失敗した。`--no-worktree` と `--base` は一緒に使えない（「--base has no effect with --no-worktree」）。リモートの `HEAD` を `main` に向けると（`git --git-dir <リモート> symbolic-ref HEAD refs/heads/main`。確かめは `git ls-remote --symref origin HEAD`）、基準は `origin/main` になった。Archon の文書（`reference/cli.md` の「Base branch precedence」）のとおりである。
- **通しで動いた**: `status` は `completed`、`outcome` は成功でも `null`。AI のノードは新しい会話（`fresh`）で、使ったツールは `Read` と `Glob` だけだった。
- **誤りをすべて当てた**: `sub` の引数の順、`mul` の足し算（どちらも `USAGE.md` が根拠）、テストが無いこと（`AGENTS.md`）の 3 件。`excerpt` の 2 件は `math.ts` の行と完全に一致し、テストの指摘には無かった。
- **3 種類の変更が 1 つの差分に入った**: 差分のファイルの先頭の説明文は、分かれた所の commit と `origin/main` を示した。
- **対象の作業ツリーは変わらなかった**: `HEAD`、`git status --porcelain`、`git diff`、追跡していないファイルの中身が、前後で同じだった。
- **変更が無いと失敗する**: collect が「no change to review」で失敗し、AI のノードは動かなかった。結果の JSON は、`status` が `failed`、`outcome` が `null`、`result` が `{ "kind": "none", "reason": "it is failed" }`。失敗の理由は、Archon のログ（`~/.arsenal/archon-home/logs/`）にだけあった。

## 検証 17: 会話から頼んで、スキルが起動スクリプトを打つ道

目的: issue #35。会話で「この変更をレビューして」と頼むと、スキル `run-workflow` が起動、待つ、結果を取るを打ち、指摘が会話に返るか。失敗の理由が使う人に伝わるか。2026-12-09。

方法（結果を変えうる条件）:

- Claude Code 2.1.339、会話のモデル claude-sonnet-5-5。会話は `claude -p "この変更をレビューして" --allowedTools Bash Read Glob Grep`（対話ではない）。
- 使い捨ての HOME に、arsenal の main（5e11c42）だけを `claude plugin install` で入れた。
- 認証は `CLAUDE_CODE_OAUTH_TOKEN`。会話の環境には、HOME、PATH、プロキシ、認証のほかは渡さなかった。
- 対象は、リモート（`HEAD` が `main`）があり、検証 16 と同じ誤りを入れたリポジトリ。AI のノードは、どの回も動いていない。

### 結果（実機で確かめた事実）

- **スキルが選ばれ、手順どおりに動いた**: `run-workflow` が `review-change` を選び、`workflow run review-change --no-worktree --detach --json` を打った。`archon provider add claude` を打てという出力には、`archon` を起動スクリプトに置き換えて従った。選ばれなかった形は検証 23。
- **認証が届かず、止まった**: `workflow run` が `Credential preflight failed for provider 'claude' (vendor 'anthropic'): no usable login` で、AI を呼ぶ前に終了コード 1 になった。会話は、認証済みの使う人に、認証を通して頼み直すよう誤って案内した。
- **会話から打つコマンドの環境から、`CLAUDE_CODE_OAUTH_TOKEN` が消える**: ほかの名前の変数（似た名前の `PROBE_OAUTH_TOKEN` も）とプロキシは届いた。HOME の `.bashrc` で `export` しても、`CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=0` を渡しても、消えた。
- **Archon が無いと、理由が伝わった**: `launch: version-mismatch: ... Executable not found in $PATH: "archon"` で止まり、会話は、無いこと、要る版、README の「必要なもの」を伝え、自分では入れずに止まった（入れる 1 行を足す前。足した後は検証 18）。
- 対象のリポジトリは、どの回も変わらなかった。

### 読んで分かったこと

- Claude Code の公式の文書（環境変数の一覧、認証の頁）に、この変数が消える動きの記述は無い（2026-12-09）。

### 未確認の点

- 普通のログインで、会話から AI のノードまで動き、指摘が返るか（呼び出し元の層が認証を足す形は、検証 23）。
- `ANTHROPIC_API_KEY` など、ほかの認証の環境変数が、会話から打つコマンドに届くか。
- 対話の会話（`claude -p` でない形）でも同じか。

## 検証 18: Archon を 1 行で入れる形と、プラグインの写しに開発用の道具が入る条件

目的: issue #36。入れるスクリプト（`engine/launch/install-archon.ts`）が、照合してから入れ、合わなければ止まるか。Claude Code がどの条件でプラグインの写しに依存を入れ、開発用の道具を `dev/` に移すと入らなくなるか。2026-12-09。AI は呼んでいない。

方法（結果を変えうる条件）:

- Linux（arm64）、Claude Code 2.1.339、使い捨ての HOME。
- 入れるスクリプトは、そのまま、SHA-256 を 1 字変えた形、この端末の行（`archon-linux-arm64`）を消した形、つながらないプロキシ、別の `archon` が `PATH` の先にある形で打った。
- 写しの依存は、bun のキャッシュが空の HOME と、温めた HOME（同じ `bun.lock` で 1 回 `bun install`）で、開発用の依存だけの形、実行時の依存を 1 つ足した形、`dev/` に移した形を入れて比べた。

### 結果（実機で確かめた事実）

- **入れるスクリプト**: `~/.local/bin/archon`（実行の権限付き）に置き、版は `v0.18.0`、SHA-256 は `ARCHON_VERSION` と同じだった。値が違う、行が無い、取得できない、のどれも、`install-archon: ...` の 1 行と終了コード 1 で止まり、`~/.local/bin` もできなかった。別の `archon` が先にあると、置いた後に、そのパスと `~/.local/bin` を先に置くようにという 1 行が出た。
- **Windows を装うと（実機ではない）**: `process.platform` を `win32` に替えると、`install-archon: ARCHON_VERSION has no SHA-256 for archon-win32-x64` で止まった。Archon の配る名前は `archon-windows-x64.exe` で、形が違う（検証 20 で直した）。
- **起動スクリプトの 1 行**: `archon` が無いと、`launch: version-mismatch` の行の末尾に `install it with: bun "<arsenal の場所>/engine/launch/install-archon.ts"` が出た（プラグインの写しからなら写しのパス）。その 1 行で入り、`PATH` に足すと版の確認が通った。
- 入れた Archon で、`bun run --cwd dev workflow-test` が通った。
- **写しの依存**: キャッシュを温めた HOME では、開発用の依存だけでも、写しに `node_modules`（約 137MB。biome、rumdl、typescript、型の定義）ができた。空の HOME では入れるのが失敗してできず、開発用の依存だけの形では `claude plugin list` に何も出なかった（実行時の依存があると「The packages it lists are not installed」）。検証 15 で、できたのは、これによる。
- **`dev/` に移すと**: 温めた HOME でも、写しのどこにも `node_modules` はできず、写しの起動スクリプトと入れるスクリプトは動いた。

### 読んで分かったこと

- Claude Code の文書（plugins/loading の「Node.js package dependencies」）: 写しを作るたび（入れる、更新する、写しの無い端末で会話を始める）に、根に `package.json` と対応する lockfile が両方あれば、依存を入れる。止める設定と環境変数は無い（"You can't turn the automatic install off"）。

### 未確認の点

- キャッシュが空の HOME で、依存を入れるのが失敗した原因。
- `ARCHON_VERSION` に行の無い Intel の macOS、arm64 の Windows、x64 の Linux（入れずに止まる）。macOS の arm64 と Windows の x64 は、検証 20 で確かめた。
- Windows で、差分を集めるスクリプト（`scripts/collect.ts`）が、`git diff --no-index` に `/dev/null` を渡して動くか。答えの例は、このスクリプトを動かさない。

## 検証 19: 複数行の長い文章を、`output_format` の文字列で返させ、次のノードに渡す

目的: 複数行の文章を、AI にファイルを書かせずに、`output_format` の文字列で返させ、次のノードに字のまま渡せるか（開発ルール 2.2、方式設計書 2.4）。検証 1 は、スクリプトが書いて AI が読む向きだった。2026-12-09。

方法（結果を変えうる条件）:

- Claude Code 2.1.339、別名 `@review`（opus、effort high）、認証は `CLAUDE_CODE_OAUTH_TOKEN`。1 回だけ試した。
- AI のノード（`allowed_tools` は `Read` だけ。ファイルの中身をそのまま `body` で返す）の次に、AI を呼ばないスクリプトのノード（`body` を `$ARTIFACTS_DIR` に書き、元と比べる）を置いた。`--no-worktree` で動かした。
- 元の文は 4,469 字の Markdown。コードの囲み、二重と一重の引用符、バッククォート、`$HOME`、`$INPUTS.input`、`$copy.output.body`、`${VAR}`、`$$`、バックスラッシュ、JSON の断片、`{{x}}`、表の `|`、行末の空白、日本語を含む。

### 結果（実機で確かめた事実）

- **壊れずに返り、次のノードに字のまま渡った**: 受け取った文字列は、末尾の改行まで元と一致した。`$` で始まる字は、Archon の変数として置き換わらなかった。`status` は `completed`。
- **スクリプトのノードが `$ARTIFACTS_DIR` に書いたファイルも、元と同じだった**。置き場所は、専用フォルダの下の `workspaces/<プロジェクト>/artifacts/runs/<実行 ID>/` で、対象の作業ツリーは変わらなかった。

### 未確認の点

- 渡った文字列を、次の AI のノードの `prompt` に入れた場合（確かめたのは、スクリプトのノードの `with:` まで）。
- 数万字を超える長さ、出力のトークンの上限に当たる長さ。
- 別のモデル（haiku、sonnet）で、1 字も変えずに返すか。

## 検証 20: macOS と Windows で、入れるスクリプトから答えの例までを CI で通す

目的: 入れるスクリプト、起動スクリプト、展開と、コードのテストが、macOS と Windows で動くかを、配る前に自分の CI（`.github/workflows/check.yml` のジョブ `other-os`）で確かめる。2026-12-09。AI は呼んでいない。

方法（結果を変えうる条件）:

- GitHub が貸す機械: `macos-15`（arm64、イメージ `macos-15-arm64` 20261130.0572.1）、`windows-2025`（x64、イメージ `windows-2025-vs2026` 20261129.326.1）。git は、その機械の物。
- 照合の値は、固定した版のリリースから `archon-darwin-arm64` と `archon-windows-x64.exe` を取得して計算し、リリースの `checksums.txt` とも一致した。足したのは、この 2 つだけである。

### 結果（実機で確かめた事実）

- **通った形**: 両方で、入れるスクリプトが Archon v0.18.0 を照合して置き（Windows は `archon.exe`）、`bun run --cwd dev workflow-test` とコードのテストが通った（Windows は、途中で止まった展開のテストを飛ばす）。起動スクリプト（`arsenal.ts`）と、`workflow-test.ts` が git に渡す `/dev/null`（`GIT_CONFIG_GLOBAL`）は、直さずに通った。
- 直す前に落ちた所と、直し方:
  - Windows の成果物の名前: bun の OS の名前は `win32` だが、Archon の配る名前は `archon-windows-x64.exe` で、Windows は `.exe` の無いファイルを実行できない。Windows では名前と置く名前を替えた（CI で落ちるのは見ていない。落ちる形は検証 18）。
  - パスの区切り: Windows では、フォルダを読んだ結果が `\` で返り、展開が `tests/steps\step-greet\ok.stubs.yaml is not under ...` で止まった。区切りを `/` にそろえた。
  - 改行: Windows の git は CRLF で取り出し、`ARCHON_VERSION` の 1 行目が `v0.18.0\r` と読まれて版の確認が合わなかった。`.gitattributes` で LF にそろえた。
  - テスト: Archon の偽物が `sh` のスクリプトで、Windows で起動できなかったので、bun の実行ファイルにした。Windows のホームが `USERPROFILE`、`PATH` の区切りが `;`、一時フォルダが短い名前（`RUNNER~1`）、実行の権限のビットが無い、パスが `\`、macOS の `/var` が `/private/var`、大文字と小文字を区別しないファイルシステム、の違いは、テストの側で直した。
  - 途中で止まった展開のテストは、`ulimit` で止める作りで、Windows に `ulimit` が無いので、Windows では飛ばす。

### 未確認の点

- Windows と macOS で、認証が届き、AI のノードまで通るか（CI では AI を呼ばない。方式設計書 7.1）。
- プラグインとして入れた形（検証 15）を、Windows と macOS でたどること。
- ほかの OS と CPU、Windows の差分を集めるスクリプトは、検証 18。

## 検証 21: 別名を根の `aliases.yaml` に移した後も、別名が解け、モデルまで届くか

目的: 別名を根の `aliases.yaml` へ移し、展開が 2 つのファイルの字をつなげて 1 つの設定（展開先の `.config/run-config.yaml`）を作る形（方式設計書の「置き場と依存の向き」）で、別名が解けるか、書き間違いが前と同じに止まるか、`.config/` がワークフローとして読まれないか、同じキーが 2 度あるとどちらが効くか。2026-12-09。

方法（結果を変えうる条件）:

- Claude Code 2.1.339、別名 `@review`（opus、effort high）、認証は `CLAUDE_CODE_OAUTH_TOKEN`、使い捨ての HOME。AI を呼んだのは通しの 1 回。
- 模擬実行（`--dry-run --stubs`）は、移す前（main）と後の両方で打った。
- 同じキーの扱いは、Archon が設定を `Bun.YAML.parse` で読む（固定した版の `packages/core/src/config/config-loader.ts`）ので、同じ版の bun で確かめた。
- 通しの実行は、検証 16 と同じ形（リモートの `HEAD` が `main`、`--no-worktree`）。

### 結果（実機で確かめた事実）

- **別名が解けた**: 模擬実行の AI のノードの行に、`runs on: claude (model ref) / opus (model ref)` と `effort: high (model ref)` が出た。
- **書き間違いは、移す前と同じ文で止まった**: `Unknown alias '@reviw'. Defined aliases: small, medium, large, @review`。`workflow-test` は別名を確かめない（検証 13）。
- **`.config/` は、ワークフローとして読まれなかった**: 読み込みは `project=2`（`review-change` と `step-review`）で、移す前と同じ。
- **同じキーが 2 度あると、後ろが丸ごと効く**: `Bun.YAML.parse` は 2 度目の値を返し、中身は合わさらなかった（`{"a":{"x":[]},"b":1}`）。`aliases.yaml` に `assistants:` を足しても、Archon は断らなかった。
- **文書の区切りを書くと、起動の前に止まる**: `aliases.yaml` の末尾に `...` を足すと、`Invalid run config at 'document': expected an object` で断られた。切り離しの指定が黙って外れることは無かった。
- **`aliases.yaml` が無いと**: `launch: expand-failed: ENOENT: …aliases.yaml` で止まった。
- **通しで、別名のモデルに届いた**: `status` は `completed`。`metadata.run_config` の出どころは `run-config.yaml` で、項目は `aliases.@review`、`assistant`、`assistants.claude.settingSources` の 3 つ。会話の記録のモデルは `claude-opus-5-5`、effort は `high`。対象の作業ツリーは変わらなかった。

### 未確認の点

- `aliases.yaml` に `aliases:` 以外のキー（`tiers:`、`env:` など）を書いたとき。そのまま渡って効くと見られ、止める検査は無い。
- 再開（`workflow resume`、質問への答え）の後の AI のノード。設定は再開で使われないので（検証 14）、変わらないと見られる。

## 検証 22: AI のノードから、Claude Code に同梱のスキルと、ほかの人のプラグインを呼ぶ

目的: オーナーのいまの review-loop（スキル）は、同梱のスキル（`simplify`、`security-review`）と、ほかの人のプラグイン `pr-review-toolkit`（公式の一覧 `claude-plugins-official`。コマンド `review-pr` と役のサブエージェント 6 つ）を呼ぶ。arsenal の AI のノードが、読み込む範囲を空にしたまま（起動スクリプトの仕様の 4 章）同じ物を呼べるか、呼び出し元の設定が一緒に入らないか、書き込みを止められるか。2026-12-09。

方法（結果を変えうる条件）:

- Claude Code 2.1.340。ノードは `context: fresh`、`systemPrompt` あり、sonnet、effort low。`--no-worktree` で動かした。認証は `CLAUDE_CODE_OAUTH_TOKEN`。
- 使い捨ての HOME の既定の設定フォルダに、`claude plugin install` で `pr-review-toolkit`（1.0.1）、フックを持つ `security-guidance`、手元の一覧 `probe-mkt` の試し用のプラグイン `probe` と `probe2`（スキル、役、コマンド、開始とツールの前のフック）を入れた。`probe` だけが `dependencies` に `pr-review-toolkit` を書いた。
- 設定フォルダには、検証 12 と同じく、指示ファイル、フック、設定ファイルの環境変数を置いた。
- 差分は 1 ファイル約 25 行（例外の握りつぶし、処理の重複、`execSync` でのシェルの注入）。対象のリポジトリのリモートの `HEAD` は `main`。
- 比べに、同じ HOME と差分で、普通の会話（`claude -p`、範囲は既定、書くツールなし）から 3 つを 1 回ずつ打った。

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
- `simplify` と `review-pr` は、差分が小さいと、頼まない限りサブエージェントを起動しなかった。

### 結果（入っていないとき、依存の宣言。実機で確かめた事実）

- 入っていないプラグインを `plugins:` に書くと、AI を呼ぶ前に終了コード 1 で止まった。文は「``Claude plugin not installed: not-installed-plugin@claude-plugins-official. Installed: pr-review-toolkit@claude-plugins-official, ... Name plugins by their exact `name@marketplace` id from `claude plugin list`.``」で、入れ方は書かれない。
- 別の一覧のプラグインへの `dependencies` は、一覧（`marketplace.json`）に `allowCrossMarketplaceDependenciesOn` が無いと入らず、足すと入った（Claude Code の文書の「Plugin dependencies」のとおり）。
- 依存の一覧を足していない HOME で入れると、「`dependency "pr-review-toolkit@claude-plugins-official" was not installed (no marketplace you have added lists it). "probe" will not load without it`」と出て、`probe` が「`failed to load`」になった。

### 結果（普通の会話との比べ。実機で確かめた事実）

- 指摘はほぼ同じだった（シェルの注入、例外の握りつぶし、処理の重複。`review-pr` はテストが無いことも）。違いは、普通の会話は `git` で差分を取って行の番号を付けた所。1 回ずつ、小さな差分での比べである。

### 読んで分かったこと

- `claude-plugins-official` には、2026-12-09 の時点で `pr-review-toolkit--v` で始まるタグが無い。Claude Code の文書（「Plugin dependencies」）では、一覧の中に相対パスで置かれたプラグインの依存に版の範囲を書いても、合うタグが無ければ一覧の今の写しが入る（自分のリポジトリを持つプラグインなら失敗する）。範囲は読み込むときに確かめ、外れると宣言した側が止まる。

### 未確認の点

- macOS と Windows。横の作業ツリー（確かめたのは、その場だけ）。
- 名指ししたプラグインの MCP サーバー。そのフックのコマンドに、サンドボックスが効くか。
- `denied_tools` だけで絞った形で、スキルとサブエージェントの書き込みが止まるか。
- プラグインを、設定フォルダでなく別の場所（`--plugin-dir` など）から渡す形。Archon の文書は、`claude plugin list` の id で名指しする形だけを書く。
- 大きな差分で、サブエージェントを起動したときの費用と、指摘の差。
- `pr-review-toolkit` の中身が、版の字（1.0.1）を変えずに変わるか。
- 同梱のスキルは Claude Code の版とともに変わり、arsenal は Claude Code の版を固定していない。

## 検証 23: 会話から頼み、呼び出し元の層のスキルを通して、指摘が会話に返る道

目的: issue #35。会話から頼んで、指摘が会話に返るか。認証は、起動スクリプトの仕様の 5 章が会話から届くとする形で渡す。呼び出し元の層（会話を起こし、アカウントと認証を決める、arsenal の外の側。方式設計書の「全体構成」）の仕組みが、認証を自分の子プロセスの環境変数に入れ、起動スクリプトをその子プロセスとして起動する形である。あわせて、README とスキル `run-workflow` に書いた頼み方、コマンド、JSON の読み方が、実際と合うかを見る。2026-12-09 に確かめた。

方法（結果を変えうる条件）:

- Claude Code は 2.1.340。会話は `claude -p "<頼み>"` で開いた（対話ではない）。会話のモデルは claude-sonnet-5-5、AI のノードは別名 `@review`（opus、effort high）。
- 使い捨ての HOME に、arsenal を `claude plugin install arsenal --marketplace raiki61/arsenal` で入れた（そのときの main、045b3f0）。
- 呼び出し元の層には、使う人が自分で用意した、公開していない Claude Code のプラグインを `--plugin-dir` で読ませた。このプラグインのスキルは、会話の AI に `run-workflow` の SKILL.md を読ませ、起動スクリプトを打つ部分だけを、認証を自分の子プロセスの環境変数に入れて起動スクリプトを起動するスクリプトに置き換えさせる。
- 会話そのものの認証は、OAuth トークンの環境変数で渡した。この変数は、会話から打つコマンドには届かない（検証 17）。
- 対象は、検証 16 と同じ変更を持つリポジトリ（リモートがあり、その `HEAD` は `main`）と、同じ変更を持ちリモートの無いリポジトリの 2 つ。
- 比べとして、arsenal だけを入れ、呼び出し元の層を入れない使い捨ての HOME でも頼んだ。このときの arsenal は、`run-workflow` の `description` の例を「arsenal で、この変更をレビューして」に替えた版（この検証の PR のブランチ）である。

### 結果（実機で確かめた事実）

- **「この変更をレビューして」だけでは、arsenal に届かなかった**（README の「使い方」の手順 2 の、頼み方の例が頼る）: `run-workflow` と呼び出し元の層のスキルは読み込まれていたが、会話は Claude Code に入っているレビューのスキル（`code-review`）を選び、arsenal の起動スクリプトは打たれなかった。検証 17（Claude Code 2.1.339、arsenal だけを入れた HOME）では、同じ頼みで `run-workflow` が選ばれた。
- **「arsenal で、この変更をレビューして」では、通しで動いた**（起動スクリプトの仕様の 5 章が頼る）: 会話は呼び出し元の層のスキルを選び、`run-workflow` の手順どおりに `review-change` を選んで、起動、待つ、結果を取るを打った。AI のノードが動いて指摘を返し（認証が届いた）、`status` は `completed` で、指摘が会話に返った。スキルのコマンドと JSON の項目の名前は、実際と合っていた。
- **`workflow wait --json` の、終わったときの形**（スキルの手順 3 が頼る）: `result` の値が `attention`、`attention.kind` の値が `terminal`、`attention.status` の値が `completed`（リモートの無いリポジトリでは `failed`）だった。標準出力と標準エラーの分け方は、検証 11 と同じだった。
- **対象のリポジトリは変わらなかった**（方式設計書 3.3 の、スキルはその場で動かす決まりが頼る）: 前後で、`HEAD`、作業ツリーの差分、ファイルの中身が同じだった。
- **リモートが無いと、理由と直し方が会話に返った**（スキルの手順 4 の、`BASE_BRANCH is not set` の案内が頼る）: 会話は collect の失敗の文の直し方を返し、自分では直さずに止まった。
- **arsenal だけの HOME でも、「この変更をレビューして」だけでは届かず、「arsenal で、この変更をレビューして」では `run-workflow` が選ばれた**（README の「使い方」の手順 2 と、スキルの `description` の例が頼る）: 前者では、会話はスキルを使わずに自分で差分を読んだ。
- **認証が届かないと、スキルの手順 2 の案内どおりに止まった**（スキルの手順 2 が頼る）: arsenal だけの HOME では、起動が `Credential preflight failed` で止まった。会話は、出力の全文、訳（`CLAUDE_CODE_OAUTH_TOKEN` は会話から打つコマンドに届かない）、直し方（端末から打つか、呼び出し元の層で認証を足す）を返し、自分では直さずに止まった。

### 未確認の点

- 「この変更をレビューして」だけで `run-workflow` が選ばれなくなったのが、Claude Code の版の違い（検証 17 は 2.1.339）によるのか、`description` の例を替えたことによるのか。どの頼みも 1 回ずつしか試していない。

## 検証 24: `workflow:` で別のワークフローを呼ぶ形と、ほかの人の道具に乗る目

目的: 判定するワークフロー `group-findings` が `workflow:` のノードで `review-change` を呼ぶ形と、`review-change` の目のステップがほかの人のスキルと役に乗る形（ステップの型の `skills`、`plugins`、`sandbox`、`output_type`）が、起動スクリプトと展開を通して動くか。2026-12-09 に確かめた。

方法: 使い捨ての HOME と、使い捨てのリポジトリ（リモートを置き、その `HEAD` を `main` に向けた。検証 16 と同じ）で、起動スクリプトから `workflow run`、`workflow wait`、`workflow result` を打った。その場（`--no-worktree`）と、横の作業ツリー（`--from <ブランチ>`）で動かした。認証は、OAuth トークンを環境変数（`CLAUDE_CODE_OAUTH_TOKEN`）で渡した。Claude Code は 2.1.339、`pr-review-toolkit` は 1.0.1（一覧 `claude-plugins-official` から入れた）、モデルは別名 `@review` と `@judge` の claude-opus-5-5（effort high）。答えの例は `bun run --cwd dev workflow-test` で動かした。

### 結果（実機で確かめた事実）

- **`workflow:` で呼んだ先は、展開先から見つかり、結果は呼んだ側に JSON のまま入った**（`$<ノードの id>.output` と、`with:` の文に置いた形の両方）。頼っている所: 方式設計書の 5.1、`workflows/group-findings.yaml`。
- **`isolation:` を書かない子の実行は、その場でも横の作業ツリーでも、親と同じ作業ツリーと基準のブランチを使い、自分の実行ごとのフォルダを持った**（Archon の文書の「omitted: the parent's checkout」と合う）。頼っている所: `workflows/group-findings.yaml` の、差分を 2 回集める訳。
- **答えの例では、`workflow:` のノードを、そのノードの id に、呼んだワークフローの結果の形の値を書いて差し替える**。呼んだ先は動かない（Archon の文書 `reference/cli.md` の「`workflow test`」と合う）。差し替えたスクリプトのノードの `with:` の値は、確かめる字（`resolved-text-contains`）の対象にならない。頼っている所: 組み立ての仕様の 6 章、`tests/workflows/` の答えの例。
- **目的の入力を渡さないと、`$INPUTS.purpose` は既定の空の字になった。読めないパスを渡すと、判定のステップは `purpose: unreadable` を返し、目的が要る判定を問いに回した**。頼っている所: `workflows/group-findings.yaml` の、目的を任意にした訳。
- **ステップの `skills:` に書いた同梱のスキル（`simplify`、`security-review`）とプラグインのスキル（`pr-review-toolkit:review-pr`）を、取り込んだステップの中で呼べた。`plugins:` だけを書いたステップでは、AI が手順の観点に合うプラグインの役を選び、`Agent` のツールで動かした**（役の名前は、AI に渡す文に無い）。頼っている所: 組み立ての仕様の 2 章、方式設計書 5.1 の「元との対応」。
- **道具を呼べない（`plugins:` を外した）目は、ノードが成功し、状態 `tool-not-called` を返し、自分で見た指摘を代わりに返さなかった**。頼っている所: 方式設計書 5.1、README の「使い方」。
- **プラグインが入っていないと、名指しした目のノードだけが AI を呼ぶ前に止まり、ほかの目は最後まで動いてから、ワークフローが失敗した。理由は、呼んだ側の実行 ID の `workflow get --verbose` に、止まったノードとプラグインの名前まで出て、結果の JSON には出なかった**。頼っている所: README の「必要なもの」と「動かないとき」、スキル `run-workflow`。
- **使い捨ての HOME の Claude Code 2.1.339 では、既定のプラグインの一覧の名前が `anthropic-plugin-directory` で、`pr-review-toolkit@claude-plugins-official` は入れられなかった。`claude plugin marketplace add anthropics/claude-plugins-official` で一覧を足すと、その名前で入った**。頼っている所: README の「必要なもの」。
- **`review-pr` が動かす役の数は、目の手順の文で変わった**（観点を絞る文では 1 つ、道具の観点の全部で見させる文では 6 つ）。頼っている所: `facets/instructions/defects.md`（見る観点）と `facets/runtime-notes/call-tool.md`（引数で観点を選ぶ）。
- **目の AI が役を裏で動かすと、結果が届く前に、一度出力（`tool-not-called`、指摘 0 件）を返したことがあった。Archon が待たせ、後で返した出力（指摘あり）に置き換わった**（Archon の文書 `reference/workflow-language.md` の「Claude waits for background work」の動き）。頼っている所: `facets/runtime-notes/call-tool.md`。
- **セキュリティの目に `Agent` を渡すと、`security-review` は誤検知を外す下請けを別の会話で動かした。下請けが使ったツールは、目に渡したツール（読む物と `Bash`）の内で、打ったのは読むコマンドだけだった。`Agent` が無いと、下請けの分は目の会話の中で済まされた**。頼っている所: `steps/step-security.yaml`。
- **`output_type` を書いた AI のノードは、実行ごとのフォルダに出力の写し（`nodes/<id>.md` と `nodes/<id>.meta.json`）を書くだけで、結果は札の無いときと同じだった**。頼っている所: 方式設計書の「置き場と依存の向き」の、出力の形の決定。
- **`Bash` とサンドボックスを持つセキュリティの目を含む、どの実行の前後でも、対象の作業ツリーは変わらなかった**（`scripts/tree-state.ts` の比べと、手元での `HEAD`、`git status --porcelain`、`git diff`、`git stash list`、全ファイルのハッシュの比べ）。頼っている所: 起動スクリプトの仕様の 9 章。

### 未確認の点

- 呼んだ先のワークフローが、質問で止まる場合の動き（文書では、子の実行に子の実行 ID で答える）。
- 判定のステップが、確かめられなかった指摘を落とさずに残すか。
- 目が道具を呼ばずに、自分で見て `done` を返す場合を、見分けられるか。`done` は目の自己申告である。
- 指摘が数十件を超える場合に、判定のステップの写しが落ちないか。
- 判定のステップに、一次情報を引く web のツール（WebSearch、WebFetch）を持たせた形との違い（方式設計書の「決めていない事項」）。
- macOS と Windows での、AI を呼ぶ実行。
