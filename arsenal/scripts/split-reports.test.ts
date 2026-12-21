// 読み役の結果を、報告の届いた用事と届かなかった用事に分けるスクリプト（split-reports.ts）のテスト。
import { expect, test } from "bun:test";
import { split } from "./split-reports";

const failed = (error: string) => ({ archon_failed: true as const, error, status: "failed" as const });
const report = { errand: "done", route: [], gaps: [] };

test("落ちた読み役の用事を、1 行の訳と一緒に分け、届いた報告は自分の用事と組にする", () => {
  expect(split(["a", "b"], [failed("API Error:\n\nstopped"), report])).toEqual({
    reports: [{ errand: "b", report }],
    unread: [{ errand: "a", why: "failed: API Error: stopped" }],
    any: true,
  });
});

test("全員が落ちても失敗させず、報告が無いことを返す", () => {
  const out = split(["a", "b"], [failed("x"), failed("y")]);
  expect(out.any).toBe(false);
  expect(out.reports).toEqual([]);
  expect(out.unread.map((u) => u.errand)).toEqual(["a", "b"]);
});

test("全員の報告が届けば、届かなかった用事は無い", () => {
  expect(split(["a", "b"], [report, report]).unread).toEqual([]);
});

test("結果の数が用事と合わないか、報告として読めない結果があれば、失敗する", () => {
  expect(() => split(["a", "b"], [report])).toThrow("split-reports: 1 results came back for 2 errands");
  expect(() => split(["a"], ["text"])).toThrow('split-reports: the result at position 0 is not a report: "text"');
});
