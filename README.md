# arsenal

仕事を weapon にして AI に回させ、使うほど貯まる武器庫

weapon は、名前を 1 つ指定して起動できる作業の単位である（例: 変更のレビュー）。中身は、Archon（ワークフロー実行ツール）のワークフローで書く。貯まるのは、weapon と、その部品（プロンプトの部品、レビュー観点、合否判定のコード）。

## 必要なもの

- [bun](https://bun.sh/): 起動スクリプトと検査を動かす。版は、`.bun-version` が正本である。
- [Archon](https://github.com/coleam00/Archon): weapon を動かす。版は、`ARCHON_VERSION` が正本である。入れ方は、[方式設計書](docs/design.md) の 1.2 の手順に従う（SHA-256 を照合してから入れる）。
- Claude の認証: weapon の中の AI は、いまは Claude Code だけに対応する（依存の範囲は、[方式設計書](docs/design.md) の 2.9）。認証は、普通のログインか、環境変数で用意する。arsenal は、呼び出し元の物をそのまま使い、方法を決めない（[起動スクリプトの仕様](docs/specs/launch.md) の 5 章）。

bun と Archon は、自動では入れない。

## 使い方

Claude Code の会話の中から使うときは、入口の手順書（スキル）を、自分のユーザーのスキルのフォルダに置く。会話で「arsenal で変更をレビューして」のように頼むと、手順書に沿って weapon を起動し、結果を受け取る。

```sh
ln -s <arsenal の場所>/.archon/skill ~/.claude/skills/arsenal
```

コマンドで直接使う手順は、[方式設計書](docs/design.md) の 3.3 にある。

## 文書

- [開発ルール](docs/rules.md): 足したり変えたりする前に読む。複雑にしないためのルールと、守らせる方法。
- [方式設計書](docs/design.md): 全体の設計と、その理由。
- [プロンプト組み立ての仕様](docs/specs/prompt-assembly.md): プロンプトの構成と、値の受け渡しの細かい決まり。
- [起動スクリプトの仕様](docs/specs/launch.md): Archon を起動する入口の決まり。
- [リポジトリの設定](docs/repo-settings.md): GitHub のマージ方式と main の保護ルール、その理由。
- [検証記録](docs/trials.md): 設計の根拠として試した内容。

## ライセンス

[MIT](LICENSE)
