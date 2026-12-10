// 実行の再生のページのテスト。ホームのパスを縮める所（tilde）と、ページに埋めるデータの包み方と、まとめたスクリプトが出す物を見る。画面は、ブラウザを動かす道具を入れていないので見ない（PR #65 と同じ訳）。
import { expect, test } from "bun:test";
import { homedir } from "node:os";
import { page, tilde } from "./page";
import type { Timeline } from "./timeline";
import type { Data } from "./view/state";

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

const timeline: Timeline = {
  workflow: "w",
  run: "r",
  status: "completed",
  started: "2026-12-09T00:00:00.000Z",
  total: 2000,
  steps: [
    { id: "a", deps: [], kind: "exec", state: "done", from: 0, to: 1000, items: [{ t: 1000, k: "out", text: `</script><b>${homedir()}/x` }] },
    { id: "b", deps: ["a"], kind: "agent", state: "running", from: 1000, items: [{ t: 1500, k: "answer", value: { findings: [] } }] },
  ],
};
const map = {
  w: 100,
  h: 90,
  boxes: [{ id: "a", x: 0, y: 0, w: 64, h: 42 }],
  edges: [
    {
      from: "a",
      to: "b",
      points: [
        { x: 32, y: 42 },
        { x: 32, y: 48 },
      ],
    },
  ],
};
const html = page({ workflow: "w", w: 10, h: 10, frames: [], boxes: [], edges: [], compact: map }, timeline);

test("ページのデータは、記録の字が入れ物を閉じず、見る側が読む形（Data）のまま JSON を通る", async () => {
  const data = (await html).match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)?.[1] ?? "";
  expect(data).not.toContain("<");
  const read: Data = JSON.parse(data);
  expect(read).toEqual({ timeline: tilde(timeline, homedir()), map });
  expect(read.timeline.steps[0]?.items[0]).toEqual({ t: 1000, k: "out", text: "</script><b>~/x" });
});

// まとめたスクリプトに、ソースのファイルの場所の注記が残ると、使う人のホームのパスが出る（minify の whitespace を外すと、動かした場所からの相対のパスで残る）
test("書き出す 1 枚は、ほかのファイルを読まず、ホームのパスもソースの場所も出さない", async () => {
  const all = await html;
  expect(all).not.toContain(homedir());
  expect(all).not.toContain("view/main.ts");
  expect(all).not.toMatch(/\s(?:src|href)=/);
  expect(all.match(/<script[ >]/g)).toEqual(["<script ", "<script>"]); // データの入れ物と、まとめた 1 本のスクリプトだけ
});
