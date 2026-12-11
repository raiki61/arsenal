# 指示の置き場と、読み込まれる時

指示は、置き場によって読み込まれる時が違い、それが文脈の費用と効き方を決める。Claude Code は、作業フォルダとその上のフォルダの CLAUDE.md を起動の時に読み、下のフォルダの CLAUDE.md は、そのフォルダのファイルに触れた時に読む。パスを指定した決まり（`.claude/rules/` の `paths:`）は、合うファイルを扱う時だけ読まれる。スキルは、名前と説明だけが毎回読まれ、本文は作業が求めた時に読まれる。別のファイルの取り込み（`@` の import）は、整理には使えるが、取り込んだ物も一緒に読まれるので、費用は減らない。AGENTS.md の仕様では、編集するファイルにいちばん近い AGENTS.md が勝ち、会話での利用者の頼みがすべてに勝つ。Claude Code は、作業フォルダとその上に CLAUDE.md が無い時だけ AGENTS.md を読む（v2.1.277 以降）。2 つの指示が食い違うと、どちらに従うかは決まらないので、置き場をまたいだ食い違いを残さない。一部の場所だけに効く指示は、全体のファイルではなく、その場所に効く置き場に置く。

出所: How Claude remembers your project（<https://code.claude.com/docs/en/memory>）、Best practices for Claude Code（<https://code.claude.com/docs/en/best-practices>）、AGENTS.md（<https://agents.md/>）
左右される物: Claude Code（2026-12-11 に出所で確かめた）
