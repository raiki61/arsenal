// 再生のページの、記録の出来事と値から字と形を決める所（words.ts）のテスト。
import { expect, test } from "bun:test";
import type { Step } from "../timeline";
import { dedent, flat, looks, lull, summary } from "./words";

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
  // コードの値は、全部の行に共通する頭の空白と末尾の空白を落とし、字下げの相対の形は保つ
  expect(dedent("    settings =\n      JSON.parse(x);\n\n    done  \n")).toBe("settings =\n  JSON.parse(x);\n\ndone");
});

test("一覧の行の字と、記録の無い間は、返事を待っているサブエージェントを言う", () => {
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
  const judge = { num: "2", c: "#c026d3", name: "judge (judge)" };
  expect(lull(n, wait, 63000)).toEqual({ on: true, who: [judge], tail: "… 1m00s" });
  expect(lull(n, wait, 93000)).toEqual({ on: false, who: [judge], tail: "for 1m30s" });
});
