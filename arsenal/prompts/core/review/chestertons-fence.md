# 消す前に、在る訳を確かめる

要らなく見える物（仕組み、検査、例外、自作の部品）を消すか作り替えるかは、それが何のために作られたかを確かめてから決める。Chesterton は、道を横切る柵を見て「使い道が分からないから取り払おう」と言う改革者に、使い道が分かってから戻ってくれば取り払ってよいと答える、たとえで書いた（チェスタトンの柵）。柵は人が何かの訳で建てた物で、その訳が分かるまでは、訳が理にかなうかを決められない、とする。

- 在る訳が分かり、その訳がもう当たらないか、別の物が受け持っていると示せたら、消してよい。訳が分からないうちは、消してよいとも残すとも決めない。
- 在る訳は、入れたときの記録から探せる。版管理の履歴は、行ごとに、その行を入れた commit を引ける（`git blame`、`git log -L`）。
- 消すと言っていない変更でも、守りは外れる。似た別の物への置き換え、整理、検査の道具が「いつも偽」と言った条件の削除では、元の行が防いでいた事（割り込まれたときのやり直し、まれな環境への用心など）を並べ、変更の後のどの行が引き継ぐかを見る。

<!-- 出所: The Thing（G. K. Chesterton, 1929）の章「The Drift from Domesticity」（1946 年の版の写し。<https://archive.org/details/in.ernet.dli.2015.475818>）、git-blame（<https://git-scm.com/docs/git-blame>）、git-log の -L（<https://git-scm.com/docs/git-log>）、rust-lang/rust の PR 32510（<https://github.com/rust-lang/rust/pull/32510#discussion_r57516621>。置き換えで外れるやり直し）、rust-lang/regex の PR 376（<https://github.com/rust-lang/regex/pull/376#discussion_r119593103>。まれな環境への用心） -->
