// 実行の再生のページのテスト。ホームのパスを縮める所（tilde）だけを見る。画面は、ブラウザを動かす道具を入れていないので見ない（PR #65 と同じ訳）。
import { expect, test } from "bun:test";
import { tilde } from "./page";

test("ホームのパスだけを ~ に縮め、ほかの字は変えない", () => {
  const home = "/home/a.b";
  expect(tilde({ path: "/home/a.b/.arsenal/x.diff", list: ["see /home/a.b", "/home/a.bc/y", "/home/a.b-c", 3], at: "x /home/a.b/z y" }, home)).toEqual({
    path: "~/.arsenal/x.diff",
    list: ["see ~", "/home/a.bc/y", "/home/a.b-c", 3],
    at: "x ~/z y",
  });
  expect(tilde("C:\\Users\\a\\p", "C:\\Users\\a")).toBe("~\\p");
});
