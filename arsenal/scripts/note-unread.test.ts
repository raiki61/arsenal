// 目の出力に、報告の届かなかった用事を書き足すスクリプト（note-unread.ts）のテスト。
import { expect, test } from "bun:test";
import { note } from "./note-unread";

const lens = { status: "done" as const, reason: "", scope: "docs/a.md", findings: [{ path: "docs/a.md" }] };
const unread = [{ errand: "line 1\nline 2", why: "failed: API Error:\n\nstopped" }];

test("全員の報告が届いていれば、目の出力をそのまま返す", () => {
  expect(note(lens, [])).toEqual(lens);
});

test("届かなかった用事があれば、指摘を残したまま、見た範囲に見ていない用事と訳を 1 行で足す", () => {
  expect(note(lens, unread)).toEqual({ ...lens, scope: 'docs/a.md NOT looked at: the errand "line 1 line 2" (its reader returned no report: failed: API Error: stopped)' });
});

test("目が動かなかったときは、指摘 0 件の done でなく、not-run と、用事ごとの訳を返す", () => {
  expect(note(null, [...unread, { errand: "b", why: "cancelled: x" }])).toEqual({
    status: "not-run",
    reason:
      'This lens did not run, so nothing was looked at from its viewpoint. Why it did not run: no report came back for these errands: the errand "line 1 line 2" (its reader returned no report: failed: API Error: stopped); the errand "b" (its reader returned no report: cancelled: x)',
    scope: "nothing",
    findings: [],
  });
});

test("訳の無い「動かなかった」と、目の形でない出力は、失敗する", () => {
  expect(() => note(null, [])).toThrow("note-unread: the lens did not run, but no errand is without a report.");
  expect(() => note({}, [])).toThrow("note-unread: INPUTS_OUTPUT is not a lens output");
  expect(() => note({ ...lens, status: "not-run" }, [])).toThrow("note-unread: INPUTS_OUTPUT is not a lens output");
});
