// 実行の再生のページのテスト。ホームのパスを縮める所（tilde）と、ページに埋めるデータの包み方を見る。画面は、ブラウザを動かす道具を入れていないので見ない（PR #65 と同じ訳）。
import { expect, test } from "bun:test";
import { homedir } from "node:os";
import { page, tilde } from "./page";
import type { Timeline } from "./timeline";

test("ホームのパスだけを ~ に縮め、ほかの字は変えない", () => {
  const home = "/home/a.b";
  expect(tilde({ path: "/home/a.b/.arsenal/x.diff", list: ["see /home/a.b", "/home/a.bc/y", "/home/a.b-c", 3], at: "x /home/a.b/z y" }, home)).toEqual({
    path: "~/.arsenal/x.diff",
    list: ["see ~", "/home/a.bc/y", "/home/a.b-c", 3],
    at: "x ~/z y",
  });
  const windows = "C:\\Users\\a";
  // JSON の字のまま入った物（\ が \\ になる）と、/ で書いた形も縮める
  expect(tilde(["C:\\Users\\a\\p", '{"f":"C:\\\\Users\\\\a\\\\p"}', "C:/Users/a/p", "C:\\Users\\ab"], windows)).toEqual(["~\\p", '{"f":"~\\\\p"}', "~/p", "C:\\Users\\ab"]);
  // パスをフォルダの名前にした形（区切りと . を - にした物）も、後ろに - が続く所で縮める
  expect(tilde(["~/.claude/projects/-home-a-b-src-x/s.jsonl", "-home-a-bc-src"], home)).toEqual(["~/.claude/projects/~-src-x/s.jsonl", "-home-a-bc-src"]);
  // ホームが空か区切りだけなら、何もしない（止まらずに返る）
  expect(tilde("a/b", "")).toBe("a/b");
  expect(tilde("a/b", "/")).toBe("a/b");
});

test("ページのデータは、記録の字が入れ物を閉じず、ホームのパスを出さない", () => {
  const timeline: Timeline = {
    workflow: "w",
    run: "r",
    status: "completed",
    started: "2026-12-09T00:00:00.000Z",
    total: 0,
    steps: [{ id: "s", deps: [], kind: "exec", state: "done", from: 0, to: 0, items: [{ t: 0, k: "out", text: `</script><b>${homedir()}/x` }] }],
  };
  const html = page({ workflow: "w", w: 10, h: 10, frames: [], boxes: [], edges: [], compact: { w: 10, h: 10, boxes: [], edges: [] } }, timeline);
  const data = html.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)?.[1] ?? "";
  expect(data).not.toContain("<");
  expect(data).not.toContain(homedir());
  expect(JSON.parse(data).timeline.steps[0].items[0].text).toBe("</script><b>~/x");
});
