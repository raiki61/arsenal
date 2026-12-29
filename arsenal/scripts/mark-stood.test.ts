import { expect, test } from "bun:test";
import { markStood, type Stood } from "./mark-stood";

const sight = (line: number, why: string) => ({ line, excerpt: "x", what: "w", seen: { from: "b.ts:1", why, before: false }, reason: "r" });
const stood: Stood = { status: "done", reason: "", stood: [{ path: "a.ts", line: 1, job: "j", sees: [sight(1, "needed"), sight(4, "whole")] }], not_stood: [] };

test("見えた物は、仕事に要る物を除いて印にし、訳と仕事の文を残す", () => {
  expect(markStood(stood)).toEqual({
    marks: [{ path: "a.ts", line: 4, excerpt: "x", question: "visible", snag: "w r", look: [], seen: { from: "b.ts:1", why: "whole", before: false }, job: "j" }],
    not_walked: [],
  });
});

test("どこにも立たなければ、問題が無かった物と読ませず、見ていない物に入れる", () => {
  expect(markStood({ ...stood, stood: [] }).not_walked).toEqual([{ walk: "inside", why: expect.stringContaining("stood in no function") }]);
  expect(markStood({ ...stood, status: "not-applicable", reason: "no code", stood: [] }).not_walked).toEqual([{ walk: "inside", why: "no code" }]);
});
