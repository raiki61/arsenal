# どんな状況から呼ばれるかが、決まっているか

契約による設計（Design by Contract）の事前条件（precondition）は、呼ぶ側が、呼ぶ前にそろえておく事である。引数の値だけでなく、呼ぶ時の状況も入る。

関数か処理を 1 つ選び、呼ぶ所を、たどれるだけたどって並べる。

- 呼ばれた瞬間に、呼ぶ側は何を持ち、何の途中か。ロック、トランザクション、割り込みや後始末の途中、初期化の前、ほかのスレッド。
- その状況で、してはいけない事をしていないか。待つ、同じロックをもう一度取る、メモリを確保する、例外を投げる。
- 求める状況は、呼ぶ側の目に入る所に書いてあるか。守られていないとき、すぐ分かるか。
- 状況を中で見分けて動きを変えているなら、見ているフラグは、知りたい事そのものか。

呼ぶ所が 1 つで、すぐ隣にあり、状況が読めば分かるなら、書いていなくても挙げない。引数の値の境目は、この観点の外である。

<!-- 出所: Introduction to Design by Contract（<https://www.eiffel.com/values/design-by-contract/introduction/>）、Linux の pstore のレビュー（<https://lore.kernel.org/r/YMeS780YarlA30E0@zeniv-ca.linux.org.uk>。呼ばれる時のロックの状況）、Linux の perf のレビュー（<https://lore.kernel.org/r/YqdLhrJnJUqONjim@hirez.programming.kicks-ass.net>。待ってはいけない所での待ち）。例を載せないのは、集めた指摘の中に、直しが入ったと確かめられた物が無かったため。lore.kernel.org のページは自動アクセスを拒否するので開かず、配られているメールの写しで確かめた。 -->
