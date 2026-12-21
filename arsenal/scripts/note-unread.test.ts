// 目の出力に、報告の届かなかった用事を書き足すスクリプト（note-unread.ts）のテスト。
import { expect, test } from "bun:test";
import { note } from "./note-unread";

const lens = { status: "done", reason: "", scope: "docs/a.md", findings: [{ path: "docs/a.md" }] };
const unread = [{ errand: "line 1\nline 2", why: "failed: stopped" }];

test("全員の報告が届いていれば、目の出力をそのまま返す", () => {
  expect(note(lens, [])).toEqual(lens);
});

test("届かなかった用事があれば、指摘を残したまま、見た範囲に見ていない用事と訳を 1 行で足す", () => {
  const out = note(lens, unread);
  expect(out.findings).toEqual(lens.findings);
  expect(out.scope).toBe('docs/a.md NOT looked at: the errand "line 1 line 2" (its reader returned no report: failed: stopped)');
});

test("目が動かなかったときは、指摘 0 件の done でなく、not-run と訳を返す", () => {
  const out = note(null, unread);
  expect(out.status).toBe("not-run");
  expect(out.reason).toContain("failed: stopped");
  expect(out.scope).toBe("nothing");
});

test("訳の無い「動かなかった」と、目の形でない出力は、失敗する", () => {
  expect(() => note(null, [])).toThrow("note-unread: the lens did not run, but every errand has a report.");
  expect(() => note({} as never, [])).toThrow("note-unread: INPUTS_OUTPUT is not a lens output");
});
