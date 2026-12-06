# arsenal

仕事をワークフローにして AI に回させ、使うほど貯まる武器庫

ワークフローは、名前を 1 つ指定して起動できる作業の単位である（例: 変更のレビュー）。Archon（ワークフロー実行ツール）の書式で書く。貯まるのは、ワークフローと、その部品（プロンプトの部品、レビュー観点、合否判定のコード）。

## 必要なもの

- [bun](https://bun.sh/): 起動スクリプトと検査を動かす。版は、`.bun-version` が正本である。
- [Archon](https://github.com/coleam00/Archon): ワークフローを動かす。版は、`ARCHON_VERSION` が正本である。入れ方は、[方式設計書](docs/design.md) の 1.2 の手順に従う（SHA-256 を照合してから入れる）。
- Claude の認証: ワークフローの中の AI は、いまは Claude Code だけに対応する（依存の範囲は、[方式設計書](docs/design.md) の 2.9）。認証は、普通のログインか、環境変数で用意する。arsenal は、呼び出し元の物をそのまま使い、方法を決めない（[起動スクリプトの仕様](docs/specs/launch.md) の 5 章）。

bun と Archon は、自動では入れない。

## 使い方

使えるワークフローは、`archon-plugin.json` の `entrypoints` にある（いまは `review-change`。ブランチの変更を読み、指摘を JSON で返す。読むだけで、ファイルを書き換えない）。作業の対象のリポジトリで、arsenal の起動スクリプトを打つ。対象のリポジトリに、arsenal を入れる必要はない。

```sh
bun <arsenal の場所>/launch/arsenal.ts provider add claude   # 初回だけ
bun <arsenal の場所>/launch/arsenal.ts workflow run review-change --no-worktree --detach --json   # 実行 ID（runId）が返る
bun <arsenal の場所>/launch/arsenal.ts workflow wait <実行 ID> --json
bun <arsenal の場所>/launch/arsenal.ts workflow result <実行 ID> --project-of <実行 ID> --json   # result.value が結果
```

- `--no-worktree` を付けると、いまの作業ツリー（コミットしていない変更を含む）をそのまま見る。付けないと、Archon が基準のブランチから横の作業ツリーを作って動かすので、`review-change` はレビューする変更が無く失敗する。作業のブランチを見るなら、`--from <ブランチ>` を付ける。
- 起動のたびに、Archon が「`assemble-review` のスクリプトが `ARCHON_CLI_COMMAND` を読むが、バインディングに無い」という警告を出す。想定どおりで、無視してよい（[検証記録](docs/trials.md) の検証 13）。
- 成否は、結果の JSON の `status` と `outcome` で見る。終了コードでは見ない。
- 細かい手順（質問への回答、横の作業ツリーの片付け）は、[方式設計書](docs/design.md) の 3.3 にある。

Claude Code の会話の中から使うときは、入口の手順書（スキル）を、自分のスキルのフォルダにシンボリックリンクで置く。会話で「arsenal で変更をレビューして」のように頼むと、手順書に沿ってワークフローを起動し、結果を受け取る。

```sh
ln -s <arsenal の場所>/skill/arsenal ~/.claude/skills/arsenal
```

`archon skill add --pack` は使えない。GitHub から導入したパックにしか効かず、書き込み先が対象のリポジトリになるためである（[検証記録](docs/trials.md) の検証 13）。

## 文書

- [開発ルール](docs/rules.md): 足したり変えたりする前に読む。複雑にしないためのルールと、守らせる方法。
- [方式設計書](docs/design.md): 全体の設計と、その理由。
- [プロンプト組み立ての仕様](docs/specs/prompt-assembly.md): プロンプトの構成と、値の受け渡しの細かい決まり。
- [起動スクリプトの仕様](docs/specs/launch.md): Archon を起動する入口の決まり。
- [リポジトリの設定](docs/repo-settings.md): GitHub のマージ方式と main の保護ルール、その理由。
- [検証記録](docs/trials.md): 設計の根拠として試した内容。

## ライセンス

[MIT](LICENSE)
