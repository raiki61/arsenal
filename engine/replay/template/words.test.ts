// 再生のページの、記録の出来事と値から字と形を決める所（words.ts）のテスト。
import { expect, test } from "bun:test";
import type { Step } from "../timeline";
import { dedent, flat, gapLabel, gapTitle, keepPairs, looks, lull, notYet, summary } from "./words";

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
    state: "running",
    from: 0,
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
  expect(lull(n, wait, 63000)).toEqual({ who: [judge], tail: "… 1m00s" });
  expect(lull(n, wait, 93000)).toEqual({ who: [judge], tail: "for 1m30s" });
});

test("一覧の行と時間の線と会話の列の字: 組の中で折り返さず、長い字が入らなければ短い字、まだ何も無いステップは始まる時刻と届いた入力", () => {
  expect(keepPairs("findings 3 · lens 2")).toBe("findings\u00a03 · lens\u00a02");
  expect(gapLabel([65000])).toEqual({ full: "1m05s of silence squeezed", short: "1m05s squeezed" });
  expect(gapLabel([65000, 20000])).toEqual({ full: "1m05s · 20s\nof silence squeezed", short: "1m05s · 20s\nsqueezed" });
  expect(gapTitle(65000)).toBe("1m05s with no log entries, shortened on the timeline");
  const clock = (ms: number) => `${ms / 1000}s`;
  expect(notYet("judge", 2000, 1, 2, clock)).toBe("judge starts at +2s · 1 of 2 inputs ready. ");
  expect(notYet("collect", 0, 0, 0, clock)).toBe("collect starts at +0s. ");
  expect(notYet("later", undefined, 0, 1, clock)).toBe("Nothing from this step yet. ");
});
