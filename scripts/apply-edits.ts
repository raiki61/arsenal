// 直しをファイルに当てる。受け取るのは、当てるファイル（INPUTS_FILE。絶対パス）と、直し（INPUTS_EDITS。{ edits: [{ key, old, new }], skipped: [...] } の JSON）。
// 直しは、書いた順に、前の直しを当てた後の字に当てる。old が、その時点の字の中にちょうど 1 回出るときだけ当てる。1 つでも当てられなければ、どれも書かずに失敗する（半分だけ当たった画面を残さない）。
// 返すのは { file, applied: [{ key, old, new }], skipped }。次の回が、前の回の直しを逆に戻していないかを見るのに使う。AI にはファイルを書かせず、ここで書く（開発ルール 2.2）。
import { readFileSync, writeFileSync } from "node:fs";

const fail = (why: string): never => {
  throw new Error(`apply-edits: ${why}`);
};
const file = process.env.INPUTS_FILE || fail("INPUTS_FILE is not set.");
const { edits, skipped }: { edits: { key: string; old: string; new: string }[]; skipped: unknown[] } = JSON.parse(process.env.INPUTS_EDITS || fail("INPUTS_EDITS is not set."));
let text = readFileSync(file, "utf8");
for (const edit of edits) {
  const count = edit.old === "" ? 0 : text.split(edit.old).length - 1;
  if (count !== 1) fail(`the text to replace for "${edit.key}" appears ${count} times in ${file}; it must appear exactly once. Nothing was written.`);
  text = text.replace(edit.old, () => edit.new); // 関数で渡し、new の中の $ を置き換えの記号として読ませない
}
writeFileSync(file, text);
process.stdout.write(JSON.stringify({ file, applied: edits, skipped }));
