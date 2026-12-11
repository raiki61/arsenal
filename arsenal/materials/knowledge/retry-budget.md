# 再試行の上限と、過負荷の広がり

過負荷の時の再試行は、負荷を増やし、障害を連鎖させる。原典の仕組みでは、再試行を 1 つの要求につき 3 回の試行までにし、それだけでも要求の量は 3 倍近くまで増えうるが、クライアントごとに再試行を要求の 10% までに抑えると、ふつうは 1.1 倍で済む。再試行は、断った層のすぐ上の層だけが行う。複数の層がそれぞれ再試行すると、回数が掛け算で増えるためである。再試行してもむだだと分かった要求は、「過負荷。再試行しない」と分かる誤りで返し、上の層に再試行させない。再試行の間隔は、ランダムにずらした指数的な待ち（randomized exponential backoff）にし、プロセス全体でも再試行の量に上限を置く（たとえば 1 分に 60 回）。過負荷が近づいたら、一部の要求を落とす（load shedding）か、処理を減らした答えを返す（graceful degradation）が、その仕組み自体が複雑すぎると、望まない時に劣化した動きに入る。

<!-- 出所: Site Reliability Engineering: Handling Overload（<https://sre.google/sre-book/handling-overload/>）、Site Reliability Engineering: Addressing Cascading Failures（<https://sre.google/sre-book/addressing-cascading-failures/>） -->
