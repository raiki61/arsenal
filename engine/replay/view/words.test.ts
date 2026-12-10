// 再生のページの、記録の出来事と値から字と形を決める所（words.ts）のテスト。
import { expect, test } from "bun:test";
import type { Step } from "../timeline";
import { flat, looks, lull, summary } from "./words";

test("字の値は、欄の名前を見ずに、値の形でパスとコードと文に分ける", () => {
  expect(["engine/replay/page.ts", "~/.arsenal/x", "  settings = 1", "// note", "a = b;", "Fix the bug.", "see README.md for details"].map(looks)).toEqual([
    "path",
    "path",
    "code",
    "code",
    "code",
    "text",
    "text",
  ]);
  expect(flat({ lens: "security", finding: { problem: "p", where: "w" } })).toEqual({ lens: "security", problem: "p", where: "w" });
  expect(flat({ problem: "outer", finding: { problem: "p" } })).toEqual({ problem: "outer", finding: { problem: "p" } }); // 同じ名前の欄があれば開かない
});

test("一覧の行の字と、記録の無い間の字は、サブエージェントの番号で、返事を待っている物を言う", () => {
  const n: Step = {
    id: "s",
    deps: [],
    kind: "agent",
    state: "done",
    items: [
      { t: 0, k: "ask", id: "x", to: "reader", text: "read" },
      { t: 1000, k: "ask", id: "y", to: "judge", type: "judge", text: "judge" },
      { t: 2000, k: "reply", id: "x", text: "done" },
      { t: 3000, k: "wait", d: 90000 },
      { t: 93000, k: "answer", value: { findings: [1, 2] } },
    ],
  };
  const [ask, , reply, wait, answer] = n.items;
  expect([ask, reply, wait, answer].map((it) => (it === undefined ? null : summary(n, it)))).toEqual(["→ sub-agent 1", "← reply 1", "waiting for 2", "findings 2"]);
  if (wait?.k !== "wait") throw new Error("the fixture has no wait");
  expect(lull(n, wait, 63000)).toEqual({ on: true, text: "waiting for 2 … 1m00s" });
  expect(lull(n, wait, 93000)).toEqual({ on: false, text: "waiting for 2 for 1m30s" });
});
