// 束ねた指摘（INPUTS_GROUPS）と、目ごとの出力（INPUTS_LENSES。目の名前から目の出力への対応表を書いたファイルのパス）と、撮った画像の一覧（INPUTS_SHOTS と INPUTS_UX_SHOTS。止まった画面と、動かした場面の、それぞれを書いたファイルのパス）から、直す物を選び、終わりかを決める。
// まとまりの重さ（一番重い指摘の重さ）と言った目の数は、AI に数えさせず、ここで数える。どの指摘もちょうど 1 つのまとまりに入っていなければ失敗する。
// 見終えていない目と、JavaScript が誤った場面は、not_seen に入れ、1 つでもあれば終わりにしない。
// medium は 2 つ以上の目が言ったときだけ直す。1 つの目の指摘をそのまま当てると行き過ぎ、次に逆の指摘が出た（手で回した記録。issue #67）。
import { readRunFile } from "./run-file";

const SEVERITY = ["blocker", "high", "medium", "nit"] as const;
type Lens = { status: "done" | "not-seen"; reason: string; findings: { severity: (typeof SEVERITY)[number] }[] };
const fail = (why: string): never => {
  throw new Error(`pick-fixes: ${why}`);
};
const read = (name: string) => JSON.parse(process.env[name] || fail(`${name} is not set.`));
const lenses: Record<string, Lens> = readRunFile(process.env.INPUTS_LENSES || fail("INPUTS_LENSES is not set."));
const { groups }: { groups: { key: string; problem: string; members: { lens: string; index: number }[] }[] } = read("INPUTS_GROUPS");
type Shot = { images: { scene: string; error?: string }[] };
const shots: Shot[] = [readRunFile(process.env.INPUTS_SHOTS || fail("INPUTS_SHOTS is not set.")), readRunFile(process.env.INPUTS_UX_SHOTS || fail("INPUTS_UX_SHOTS is not set."))];
const seen = new Set<string>();
const judged = groups.map(({ key, problem, members }) => {
  const findings = members.map(({ lens, index }) => {
    const finding = lenses[lens]?.findings[index] ?? fail(`group ${key} points to ${lens} #${index}, which does not exist.`);
    if (seen.has(`${lens}#${index}`)) fail(`${lens} #${index} is in more than one group.`);
    seen.add(`${lens}#${index}`);
    return { lens, ...finding };
  });
  const severity = SEVERITY[Math.min(...findings.map((f) => SEVERITY.indexOf(f.severity)))] ?? fail(`group ${key} has no member or an unknown severity.`);
  return { key, problem, severity, lenses: [...new Set(members.map((m) => m.lens))], findings };
});
for (const [name, lens] of Object.entries(lenses)) for (const index of lens.findings.keys()) if (!seen.has(`${name}#${index}`)) fail(`${name} #${index} is in no group.`);
const heavy = (g: (typeof judged)[number]) => g.severity === "blocker" || g.severity === "high";
const fixes = (g: (typeof judged)[number]) => heavy(g) || (g.severity === "medium" && g.lenses.length >= 2);
const not_seen = [
  ...Object.entries(lenses)
    .filter(([, lens]) => lens.status !== "done")
    .map(([name, lens]) => ({ lens: name, reason: lens.reason })),
  ...shots.flatMap((shot) => shot.images.flatMap((image) => (image.error === undefined ? [] : [{ scene: image.scene, reason: image.error }]))),
];
const done = not_seen.length === 0 && !judged.some(heavy);
const order = (a: (typeof judged)[number], b: (typeof judged)[number]) => SEVERITY.indexOf(a.severity) - SEVERITY.indexOf(b.severity) || b.lenses.length - a.lenses.length;
process.stdout.write(JSON.stringify({ done, fix: judged.filter(fixes).sort(order), rest: judged.filter((g) => !fixes(g)).sort(order), not_seen }));
