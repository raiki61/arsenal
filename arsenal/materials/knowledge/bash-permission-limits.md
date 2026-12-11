# Bash の許可の決まりの限り

Claude Code の Bash の許可の決まりは、コマンドの字を見る。deny の決まりは、同じプログラムをフルパスで書いた形（`/usr/bin/curl`）や、`sh -c` の中の形には合わない。引数を絞る決まりは、変数を使った書き方などで外れる。守りが要るなら、コマンドの字によらない囲い（サンドボックスのファイルとネットワークの制限）を合わせる。プロンプトで禁じるだけの守りは、守りに数えない。

出所: Claude Code の Configure permissions（<https://code.claude.com/docs/en/permissions>）
左右される物: Claude Code（2026-12-11 に出所で確かめた）
