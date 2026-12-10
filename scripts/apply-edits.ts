// 直し（INPUTS_EDITS）を、書いた順にファイル（INPUTS_FILE）へ当てる。old がちょうど 1 回出る直しだけを当て、1 つでも当たらなければ何も書かない（半分だけ直った画面を残さない）。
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
