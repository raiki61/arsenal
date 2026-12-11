# 道具が返す物

エージェントに渡す道具（ツール）の応答は、モデルが次の手を決めるのに要る物だけにする。UUID のような内部の識別子より、名前のような自然言語の値を返すほうが、探す仕事で取り違え（ハルシネーション）が減り、精度が上がった。詳しさを、`response_format` のような引数で選ばせる手もある（Anthropic の例では、詳しい応答が約 206 トークン、短い応答が約 72 トークン）。大きくなりうる応答には、ページ分け、範囲の指定、絞り込み、切り詰めを、使いやすい既定値で付ける。Claude Code は、道具の応答を既定で 25,000 トークンまでに制限している。

出所: Writing effective tools for agents — with agents（<https://www.anthropic.com/engineering/writing-tools-for-agents>）
左右される物: Claude Code、モデル（2026-12-11 に出所で確かめた）
