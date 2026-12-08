# arsenal

仕事をワークフローにして AI に回させ、使うほど貯まる武器庫

ワークフローは、名前を 1 つ指定して起動できる作業の単位である（例: 変更のレビュー）。Archon（ワークフロー実行ツール）の書式で書く。貯まるのは、ワークフローと、その部品（ステップ、AI に渡す文の部品）。

使う人が読むのは、次の 3 つである。`engine/`（展開、起動、つなぐコード、検査の仕組み）は読まなくてよい。

- `workflows/<名前>.yaml`: ワークフロー。何を、どの順でやるか
- `steps/<名前>.yaml`: ステップ。どの部品を並べ、何を返すか
- `facets/`: AI に渡す文（役・知識・方針・手順）の Markdown

起動は `bun engine/launch/arsenal.ts workflow run <名前>` で行う。起動スクリプトが、動かす直前に、この 3 つを Archon の読める形へ写す（[起動スクリプトの仕様](docs/specs/launch.md)）。

## 必要なもの

- [bun](https://bun.sh/): 起動スクリプトと検査を動かす。版は、`.bun-version` が正本である。
- [Archon](https://github.com/coleam00/Archon): ワークフローを動かす。版は、`ARCHON_VERSION` が正本である。入れ方は、[方式設計書](docs/design.md) の 1.2 の手順に従う（SHA-256 を照合してから入れる）。
- Claude の認証: ワークフローの中の AI は、いまは Claude Code だけに対応する（依存の範囲は、[方式設計書](docs/design.md) の 2.9）。認証は、普通のログインか、環境変数で用意する。arsenal は、呼び出し元の物をそのまま使い、方法を決めない（[起動スクリプトの仕様](docs/specs/launch.md) の 5 章）。

bun と Archon は、自動では入れない。

## 文書

- [開発ルール](docs/rules.md): 足したり変えたりする前に読む。複雑にしないためのルールと、守らせる方法。
- [方式設計書](docs/design.md): 全体の設計と、その理由。
- [プロンプト組み立ての仕様](docs/specs/prompt-assembly.md): ステップの型と、部品をつなぐコードの決まり。
- [起動スクリプトの仕様](docs/specs/launch.md): Archon を起動する入口と、起動のときの展開の決まり。
- [リポジトリの設定](docs/repo-settings.md): GitHub のマージ方式と main の保護ルール、その理由。
- [検証記録](docs/trials.md): 設計の根拠として試した内容。

## ライセンス

[MIT](LICENSE)
