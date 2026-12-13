# 最小の権限

プログラムと利用者は、どれも、仕事を済ませるのに要る最も小さな権限の組で動かす（最小の権限）。誤りや悪用で起きる害が、渡した権限の範囲にとどまり、権限を使う所が少ないほど、確かめる所も減る。

変更が身元や権限（token、役割、許可の一覧、ファイルや network への到達）を置くときは、操作ごとに要る最小の権限と、変更が置く権限を並べて比べる。要るより広い権限は、どの操作がそれを要るかを名指せない限り、狭める。判定できないときは、渡さない側に倒す（fail-safe defaults）。

<!-- 出所: The Protection of Information in Computer Systems（Saltzer, Schroeder, 1975。<https://web.mit.edu/Saltzer/www/publications/protection/Basic.html>） -->
