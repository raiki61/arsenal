# 本当に要るのか、困っている実物があるか

YAGNI（You Aren't Gonna Need It）と、投機的な一般化（speculative generality）は、いま使う人のいない機能、引数、拡張の口を先に作ることを戒める名前である。XY 問題（XY problem）は、本当の困りごと X でなく、思いついた解き方 Y のほうを頼んでしまうことである。

- これが無いと、誰が、いつ、どう困るか。困っている実物（コード、報告、記録）を 1 つ挙げられるか。
- 頼まれたのは困りごとか、解き方か。解き方なら、元の困りごとに戻り、ほかの解き方で消えないかを見る。
- 直す前提の問題は、いまのコードで本当に起きるか。
- 使う人が 1 人も居ないうちに、何で形の良し悪しを決めたか。
- いま足さず、要る人が出てから足すと、何を失うか。

YAGNI が指すのは、先回りの機能だけである。変えやすくするための整理とテストは、使う人がまだ居なくても当たらない。実物が無いことは、要らない証拠ではなく、まだ分からないことである。要らないとは言い切らず、何が見つかれば要ると言えるかを書く。

例:

- 検索の道具の種類の一覧に、珍しい拡張子を足す変更に、「本物のプロジェクトで使われているのを見たい」と聞く。2 つの実例が示され、足すことになった。
- 使い道の分からない関数を消す変更は、「使い道が見つかったら、また足せばよい」として取り込まれた。

<!-- 出所: Yagni（<https://martinfowler.com/bliki/Yagni.html>）、You're NOT gonna need it!（<https://ronjeffries.com/xprog/articles/practices/pracnotneed/>）、Speculative Generality（<https://refactoring.guru/smells/speculative-generality>。原典の書籍 Refactoring は開けていない）、The XY Problem（<https://xyproblem.info/>）、BurntSushi/ripgrep の PR 2263（<https://github.com/BurntSushi/ripgrep/pull/2263#discussion_r923283824>）、rust-lang/rust の PR 86439（<https://github.com/rust-lang/rust/pull/86439#issuecomment-890542115>）。例は、上から PR 2263 と PR 86439 の話を短く作り直した。 -->
