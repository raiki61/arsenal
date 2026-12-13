# 文書とコードの、どちらを元にするか

同じ知識の元は 1 か所にし、ほかの所はそこを指す。元は、それが言う物の近く（コードの隣のコメントや、同じリポジトリの文書）に置く。文書は、それを古くするコードの変更と同じ変更で直す。書いた振る舞いは、テストで確かめられるのが筋である。ただし、コードと文書の重なりを 0 にはできない。使い方の説明は、コードの一部を言い直すことになるので、重なりは減らすことを目指し、無くすことは目指さない（ARID）。誤った文書は、文書が無いより悪い。読む人は、誤りに気づかずに従う。AI のエージェントも同じで、2 つのページが食い違うことに気づいた場合でも、誤ったほうのページに先に従った測定がある。エージェントが作った変更の約 6 割は、コードを変えても文書を直していなかった。

<!-- 出所: Write the Docs の文書の原則（<https://www.writethedocs.org/guide/writing/docs-principles/>）、Google の文書ガイドの Best practices（<https://google.github.io/styleguide/docguide/best_practices.html>）、Do inconsistent docs hurt AI coding agents?（<https://developer.microsoft.com/blog/do-inconsistent-docs-hurt-ai-coding-agents/>）、Documentation Drift in AI-Generated Pull Requests（<https://arxiv.org/abs/2610.27381>） -->
