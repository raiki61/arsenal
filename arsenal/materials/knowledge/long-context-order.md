# 長い文書と問いの置き方

2 万トークンを超える長い文書や入力を渡すときは、文書をプロンプトの頭に置き、問い、指示、例をその後ろに置く。Anthropic の試験では、問いを最後に置くと、答えの質が最大で 30% 上がった。込み入った、複数の文書の入力で特に効く。複数の文書は、文書ごとに XML のタグで包み、中身と出典を別のタグに分ける。長い文書の仕事では、仕事にかかる前に、関わる部分を引用として抜き出させると、関わる中身に集まり、残りを無視しやすくなる。

出所: Prompting best practices（<https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices>）
左右される物: モデル（2026-12-11 に出所で確かめた）
