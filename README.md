# arsenal

仕事をワークフローにして AI に回させ、使うほど貯まる武器庫

ワークフローは、名前を 1 つ指定して起動できる作業の単位である（例: 変更のレビュー）。Archon（ワークフロー実行ツール）の書式で書く。貯まるのは、ワークフローと、それを組み立てるステップと部品（AI に渡す文）。

使う人が読むのは、次の 3 つである。`engine/`（展開、起動、つなぐコード、検査の仕組み）は読まなくてよい。

- `workflows/<名前>.yaml`: ワークフロー。何を、どの順でやるか
- `steps/<名前>.yaml`: ステップ。どの部品を並べ、何を返すか
- `facets/`: AI に渡す文（役・知識・方針・手順）の Markdown

## 必要なもの

- [bun](https://bun.sh/): 起動スクリプトと検査を動かす。版は、`.bun-version` が正本である。
- [Archon](https://github.com/coleam00/Archon): ワークフローを動かす。版は、`ARCHON_VERSION` が正本である。入れ方は、[方式設計書](docs/design.md) の 1.2 の手順に従う（SHA-256 を照合してから入れる）。
- Claude の認証: ワークフローの中の AI は、いまは Claude Code だけに対応する（依存の範囲は、[方式設計書](docs/design.md) の 2.8）。認証は、普通のログインか、環境変数で用意する。arsenal は、呼び出し元の物をそのまま使い、方法を決めない（[起動スクリプトの仕様](docs/specs/launch.md) の 5 章）。

bun と Archon は、自動では入れない。

## 使い方

arsenal は、Claude Code のプラグインとして入れて、会話から使う。arsenal を clone する必要も、対象のリポジトリに arsenal を入れる必要もない。先に「必要なもの」の bun と Archon を入れておく（Archon が無いか版が違うと、起動が `launch: version-mismatch` で止まる。入れ方は [方式設計書](docs/design.md) の 1.2）。

1. 入れる。端末で次を打つ。

   ```sh
   claude plugin install arsenal --marketplace raiki61/arsenal
   ```

2. 作業の対象のリポジトリで Claude Code の会話を開き、頼む。例: 「この変更をレビューして」。レビューするのは、いまのブランチが基準のブランチ（リモートの既定のブランチ。ふつうは `main`）から分かれた所から、作業ツリーまでの差分である。commit していない変更と、新しいファイルも入る。

会話からの入口は、スキル `run-workflow`（`skills/run-workflow/SKILL.md`）である。初めて使うときは、Claude 用のプロバイダーの導入（`provider add claude`）も、スキルが打つ。

新しい版に上げるときは、`claude plugin update arsenal@arsenal` を打つ。自動では上がらない。`arsenal@arsenal` は「プラグインの名前@一覧の名前」で、手順 1 で、一覧（このリポジトリの `.claude-plugin/marketplace.json`）が `arsenal` の名前で登録される。

arsenal は、プラグインの置き場と、対象のリポジトリには書かない（書き込む場所は、[方式設計書](docs/design.md) の 3.3）。`review-change` は読むだけで、対象のリポジトリのファイルを書き換えない。push、PR の作成、コメントの投稿もしない。

### 会話を使わずに動かす

ワークフローは、起動スクリプト（`engine/launch/arsenal.ts`）を通して動かす。`archon` を直接は打たない。以下の `<arsenal>` は、arsenal の置き場のパスである（clone か、プラグインの入った場所）。

初めて使う前に 1 回だけ、Claude 用のプロバイダーを入れる。

```sh
bun <arsenal>/engine/launch/arsenal.ts provider add claude
```

例として、いまのブランチの変更をレビューする（`review-change`）。レビューする対象のリポジトリの中で、次を順に打つ。

1. 起動する。裏で動かし、実行 ID を受け取る。`--no-worktree` は、いまの作業ツリーをそのまま読む指定である（commit していない変更も入る）。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow run review-change --no-worktree --detach --json
   ```

2. 終わるまで待つ。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow wait <実行 ID> --json
   ```

3. 結果を JSON で取る。まず `status` と `outcome` で成否を見る（終了コードでは分からない。[方式設計書](docs/design.md) の 3.3）。変更が無いときは、指摘 0 件ではなく失敗になる。指摘は `findings` の配列に入る（形は `steps/review.yaml` の `output_format`）。

   ```sh
   bun <arsenal>/engine/launch/arsenal.ts workflow result <実行 ID> --project-of <実行 ID> --json
   ```

## 文書

- [開発ルール](docs/rules.md): 足したり変えたりする前に読む。複雑にしないためのルールと、守らせる方法。
- [方式設計書](docs/design.md): 全体の設計と、その理由。
- [プロンプト組み立ての仕様](docs/specs/prompt-assembly.md): ステップの型と、部品をつなぐコードの決まり。
- [起動スクリプトの仕様](docs/specs/launch.md): Archon を起動する入口と、起動のときの展開の決まり。
- [リポジトリの設定](docs/repo-settings.md): GitHub のマージ方式と main の保護ルール、その理由。
- [検証記録](docs/trials.md): 設計の根拠として試した内容。

## ライセンス

[MIT](LICENSE)
