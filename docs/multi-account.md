# 複数アカウントの選び方と認証の部品（multi-account）

## 今の判断

arsenal にはまだ Claude Code や gh を複数アカウントで使い分けて起動する所が無いので、部品は写していない（2026-12-06）。

## 要るようになったら

部品の正本は claude-plugins の `multi-account/multi_account.py`。Python の標準ライブラリだけの 1 ファイルで、次のコマンドを持つ。

- `rank`・`pick`: 使用量と使える時間帯からアカウントを選ぶ
- `exec`: 選んだアカウントの `CLAUDE_CONFIG_DIR` を子のプロセスの環境にだけ入れて起動する
- `gh-exec`: gh のアカウントの鍵を `GH_TOKEN` として子のプロセスの環境にだけ入れて起動する（`gh auth switch` はしない）

写し方:

1. 固定の commit から写す。動くブランチ（main）から直に読まない。今の候補は [8d9cd428449aa9a2d7dffc47c61d37573db4f41a](https://github.com/raiki61/claude-plugins/blob/8d9cd428449aa9a2d7dffc47c61d37573db4f41a/multi-account/multi_account.py)。
2. 写した元の SHA を写しの隣（同じディレクトリの README など）に書く。
3. 上げるときは新しい SHA から写し直し、書いた SHA も替える。写しを arsenal の側で直さない。直しが要るときは claude-plugins に頼む（写しが正本と割れるため）。
4. アカウントの一覧などの設定のファイルは手元に置き、arsenal（公開のリポジトリ）には置かない。手元のパスやアカウントの名前も書かない。設定は `--config` か環境変数 `MULTI_ACCOUNT_CONFIG` で渡す。

使い方の詳細は正本の [README](https://github.com/raiki61/claude-plugins/blob/8d9cd428449aa9a2d7dffc47c61d37573db4f41a/multi-account/README.md)、版の固定のしかたは [docs/design.md](https://github.com/raiki61/claude-plugins/blob/8d9cd428449aa9a2d7dffc47c61d37573db4f41a/multi-account/docs/design.md) の 4。
