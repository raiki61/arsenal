// 束ねた指摘から直す物を選び、終わりかを決める。重さと目の数は AI に数えさせず、ここで数える。どの指摘もちょうど 1 つのまとまりに入っていなければ失敗する。
const SEVERITY = ["blocker", "high", "medium", "nit"];
type Lens = { status: string; reason: string; findings: { severity: string }[] };
const fail = (why: string): never => {
  throw new Error(`pick-fixes: ${why}`);
};
const lenses: Record<string, Lens> = JSON.parse(process.env.INPUTS_LENSES || fail("INPUTS_LENSES is not set."));
const { groups }: { groups: { key: string; problem: string; members: { lens: string; index: number }[] }[] } = JSON.parse(process.env.INPUTS_GROUPS || fail("INPUTS_GROUPS is not set."));
const seen = new Set<string>();
const judged = groups.map(({ key, problem, members }) => {
  if (members.length === 0) fail(`group ${key} has no member.`);
  const findings = members.map(({ lens, index }) => {
    const finding = lenses[lens]?.findings[index] ?? fail(`group ${key} points to ${lens} #${index}, which does not exist.`);
    if (seen.has(`${lens}#${index}`)) fail(`${lens} #${index} is in more than one group.`);
    seen.add(`${lens}#${index}`);
    return { lens, ...finding };
  });
  const severity = SEVERITY[Math.min(...findings.map((f) => SEVERITY.indexOf(f.severity)))] ?? fail(`group ${key} has an unknown severity.`);
  return { key, problem, severity, lenses: [...new Set(members.map((m) => m.lens))], findings };
});
for (const [name, lens] of Object.entries(lenses)) for (const index of lens.findings.keys()) if (!seen.has(`${name}#${index}`)) fail(`${name} #${index} is in no group.`);
const heavy = (g: (typeof judged)[number]) => g.severity === "blocker" || g.severity === "high";
const fixes = (g: (typeof judged)[number]) => heavy(g) || (g.severity === "medium" && g.lenses.length >= 2);
const not_seen = Object.entries(lenses)
  .filter(([, lens]) => lens.status !== "done")
  .map(([name, lens]) => ({ lens: name, status: lens.status, reason: lens.reason }));
const done = not_seen.length === 0 && !judged.some(heavy);
const order = (a: (typeof judged)[number], b: (typeof judged)[number]) => SEVERITY.indexOf(a.severity) - SEVERITY.indexOf(b.severity) || b.lenses.length - a.lenses.length;
process.stdout.write(JSON.stringify({ done, fix: judged.filter(fixes).sort(order), rest: judged.filter((g) => !fixes(g)).sort(order), not_seen }));
