# 壊れる変更の見つけ方

公開の面（API、通信の形）を壊す変更のうち、形の壊れ（名前、型、欄の削除）は、道具で高い精度で見つかる。振る舞いの壊れ（同じ形で、返す物や意味が変わる）は、道具ではあまり見つからない。形を比べる道具は、実際に使う側が壊れる数より多くを報告する。使う側が、その所を呼ぶかを見ないためである。道具が壊れないと言った変更も、振る舞いの壊れは別に確かめる。

<!-- 出所: Breaking Changes in Software Ecosystems: A Systematic Literature Review（<https://arxiv.org/abs/2605.24397>）、Buf の Rules and categories（<https://buf.build/docs/breaking/rules/>） -->
