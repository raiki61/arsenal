# 壊れた main を戻すか、直して進めるか

CI が落ちたら、開発者は手を止めて、すぐに直すか、数分で直せなければ変更を戻す（DORA）。Google の TAP では、各チームの Build Cop が、壊した変更を特定して、戻すか直して進めるかを決める。戻すのが好まれる解で、直して進めるのは危険の大きい選択とされる。LLVM は、直して進める（fix forward）より、戻して緑に返す（revert to green）ことを強く勧め、戻した後に別に調べ、直した変更を入れ直す。戻されることは、普通で健全なことだと書く。

<!-- 出所: DORA の Trunk-based development（<https://dora.dev/capabilities/trunk-based-development/>）、Software Engineering at Google の 23 章 Continuous Integration（<https://abseil.io/resources/swe-book/html/ch23.html>）、LLVM Developer Policy の Patch reversion policy（<https://llvm.org/docs/DeveloperPolicy.html>） -->
