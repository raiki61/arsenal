# プロンプトキャッシュの値段

Claude API のプロンプトキャッシュは、書き込みが通常の入力より高く、読み込みが安い。書き込みは、保持 5 分で 1.25 倍、保持 1 時間で 2 倍、読み込みは多くのモデルで 0.1 倍である（一部の新しいモデルは 0.05 倍か 0.025 倍）。そのため、元が取れるのは、5 分の保持なら読み込み 1 回目、1 時間の保持なら 2 回目からである。保持の時間は、キャッシュを使うたびに追加の費用なしで延び、要求の始めから数える。モデルごとの最小の長さに足りない部分は、`cache_control` を付けてもキャッシュされず、エラーも返らない。キャッシュが効いたかは、応答の書き込みと読み込みのトークン数が両方 0 でないかで見る。

出所: Pricing（<https://platform.claude.com/docs/en/about-claude/pricing>）、Prompt caching（<https://platform.claude.com/docs/en/build-with-claude/prompt-caching>）
