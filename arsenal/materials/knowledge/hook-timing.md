# フックで止められる時点

Claude Code のフックは、イベントによって、止められるかが違う。ツールを動かす前のフック（PreToolUse）は、終了コード 2 か拒否の返事で、その呼び出しを止められる。黙って終わっても、許可したことにはならない。ツールを動かした後のフック（PostToolUse）は、ツールがもう動いた後なので、取り消せず、AI に知らせることしかできない。AI が終わろうとする時のフック（Stop）は、終了コード 2 で作業に戻せるが、ツールの呼び出しを挟まずに続けて 8 回止めると、次は止めずに終わる。モデルに判断させるフック（prompt、agent）は、決まった動きにならない。決まった動きにするなら、コマンドなどのフックにし、フックそのものが落ちた時も止める指定（`onFailure: "block"`）を付ける。止めたい事は、動く前のフックか禁止の規則に置き、動いた後のフックには、整形のような、後から直せる事だけを置く。

出所: Hooks reference（<https://code.claude.com/docs/en/hooks>）、Best practices for Claude Code（<https://code.claude.com/docs/en/best-practices>）
左右される物: Claude Code（2026-12-11 に出所で確かめた）
