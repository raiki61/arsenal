# 互換を壊すインターフェースの変更の入れ方

並行変更（Parallel Change、expand and contract）は、後方互換でないインターフェースの変更を、広げる（expand）、移す（migrate）、縮める（contract）の 3 段に分けて安全に入れる形である。広げる段では、新しい形を古い形と並べて置き、インターフェースが両方を受け付ける。移す段では、使う側を古い形から新しい形へ移す。外の使う側があると、この段がいちばん長くなりやすい。縮める段では、古い形を使う側が無くなってから、古い形を消す。

<!-- 出所: ParallelChange（<https://martinfowler.com/bliki/ParallelChange.html>） -->
