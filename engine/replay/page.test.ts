// 実行の再生のページのテスト。ホームのパスを縮める所（tilde）と、ページに埋めるデータの包み方と、まとめたスクリプトが出す物を見る。画面は、ブラウザを動かす道具を入れていないので見ない（PR #65 と同じ訳）。
import { expect, test } from "bun:test";
import { homedir } from "node:os";
import { toStage } from "../figure/figure";
import { page, tilde } from "./page";
import type { Data } from "./template/state";
import type { Timeline } from "./timeline";

test("ホームのパスだけを ~ に縮め、ほかの字は変えない", () => {
  const home = "/home/a.b";
  expect(tilde({ path: "/home/a.b/.arsenal/x.diff", list: ["see /home/a.b", "/home/a.bc/y", "/home/a.b-c", 3], at: "x /home/a.b/z y", "/home/a.b/k": 1 }, home) as unknown).toEqual({
    path: "~/.arsenal/x.diff",
    list: ["see ~", "/home/a.bc/y", "/home/a.b-c", 3],
    at: "x ~/z y",
    "~/k": 1,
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
  status: "completed",
  started: "2026-12-09T00:00:00.000Z",
  total: 2000,
  steps: [
    { id: "a", deps: [], kind: "exec", state: "done", from: 0, to: 1000, items: [{ t: 1000, k: "out", text: `</script><b>${homedir()}/x` }] },
    { id: "b", deps: ["a"], kind: "agent", state: "running", from: 1000, items: [{ t: 1500, k: "answer", value: { findings: [] } }] },
  ],
};
const figure = { workflow: "w", w: 10, h: 10, frames: [], boxes: [], edges: [] };
const html = page(figure, timeline);

test("ページのデータは、記録の字が入れ物を閉じず、見る側が読む形（Data）のまま JSON を通る", async () => {
  const data = (await html).match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)?.[1] ?? "";
  expect(data).not.toContain("<");
  const read: Data = JSON.parse(data);
  expect(read).toEqual({ timeline: tilde(timeline, homedir()), figure: toStage(figure) });
  expect(read.timeline.steps[0]?.items[0]).toEqual({ t: 1000, k: "out", text: "</script><b>~/x" });
});

// まとめた 1 枚に、ソースのファイルの場所の注記が残ると、使う人のホームのパスが出る（minify の whitespace を外すと、動かした場所からの相対のパスで残る）
test("書き出す 1 枚は、ほかのファイルを読まず、ホームのパスもソースの場所も出さない", async () => {
  const all = await html;
  expect(all).not.toContain(homedir());
  expect(all).not.toContain("template/main.ts");
  // 殻にスクリプトを書かない: スクリプトは、データの入れ物と、template/main.ts からまとめた 1 本だけ。要素の属性にも書かない（スクリプトの中の字は、要素ではないので見ない）
  expect(all.match(/<script[^>]*>/g)).toEqual(['<script type="application/json" id="data">', '<script type="module">']);
  const tags = all.replace(/<script[^>]*>[\s\S]*?<\/script>/g, "");
  expect(tags).not.toMatch(/\s(?:src|href)=/);
  expect(tags).not.toMatch(/<[^>]+\son[a-z]+=/i);
});
