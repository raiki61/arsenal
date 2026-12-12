// 流れの図を、組んだ位置の控え（docs/flows/<名前>.json）から組む所。カードは YAML から作り（figure.ts の compose）、位置は控えから引く（配置の道具を使わない）。
// 置く訳: 配置の道具は dev/ にしか無く、プラグインで入れただけの環境（dev/ の bun install をしていない）では組めない。図の上に重ねて描く物のうち、配置の道具の無い所で動く物は、ここで図を得る。
// 控えを書くのと、作り直して比べるのは、figure.ts（fix と check）である。
// 入れた日: 2026-12-10（2026-12-11 に figure.ts から分けた）
// 外す条件: 図を使う所でも配置の道具が動くようになったとき（配置の道具を dev/ の外で入れる決定をしたときなど）か、控えから位置を読む物が無くなったとき。
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ElkNode } from "../../dev/node_modules/elkjs/lib/elk-api";
import { Stop } from "../common/stop";
import { compose, type Figure, flowFile, type Placed, workflowFile } from "./figure";

// repo のワークフロー 1 本を、組んだ位置の控えから組む。カードは YAML から作り、位置は控えから引く（配置の道具を使わない）。
// 控えは、YAML から組む物と 1 対 1 で合うときだけ使う（箱の id が重なりなく同じ、幅が同じで高さが下回らない、枠（呼んだワークフローか繰り返し）とその中身が同じ、線が数も含めて同じ）。合わなければ止める。
// 読むのは配置の道具の無い所（使う人の手元）なので、止めるときは英語の文で Stop を投げる。YAML から組めないとき（図にしていないキーなど）は、組む所の日本語の文を cause に入れ、使う人に打てる次の手を英語で言う。
export function load(repo: string, workflow: string): Figure {
  // 定義の無いワークフロー（名前を替えたか消した物）は、組めない訳を、組む所の文で包まずに言う
  if (!existsSync(join(repo, workflowFile(workflow)))) throw new Stop(`the workflow ${workflow} has no definition (${workflowFile(workflow)}) in this repository`);
  let composed: ReturnType<typeof compose>;
  try {
    composed = compose(repo, workflow);
  } catch (error) {
    throw new Stop(
      `the flow figure of ${workflow} cannot be built from its current definition: the definition uses something the figure does not draw yet (such as a node key it does not know), or it is broken. Report the workflow name to the arsenal maintainers; in a clone of arsenal with dev/ installed, bun run --cwd dev check names the cause`,
      { cause: error },
    );
  }
  const { cards, frames, laid, works } = composed;
  const file = flowFile(workflow, "json");
  const stale = `${file} does not match the workflow definition; regenerate it with bun run --cwd dev fix`;
  if (!existsSync(join(repo, file))) throw new Stop(`${file} is missing; generate it with bun run --cwd dev fix`);
  const stored = JSON.parse(readFileSync(join(repo, file), "utf8")) as Placed; // 控えは fix が書き、check が毎回作り直して比べるので、形は確かめない
  // 箱、枠、線を、並べ替えてつないだ字で比べる（YAML から組む側の箱と枠の id は重ならないので、控えの側の重なりも、ここで違いになる）
  const key = (xs: Iterable<string>) => [...xs].sort().join("\n");
  const lines = (edges: { from: string; to: string }[]) => key(edges.map((e) => `${e.from} ${e.to}`));
  const wanted = (graph: ElkNode) => (graph.edges ?? []).map((e) => ({ from: e.sources[0] ?? "", to: e.targets[0] ?? "" }));
  if (
    key(stored.boxes.map((b) => b.id)) !== key(cards.keys()) ||
    key(stored.frames.map(({ id, x, y, w, h, ...inside }) => `${id} ${JSON.stringify(inside)}`)) !== key([...frames].map(([id, inside]) => `${id} ${JSON.stringify(inside)}`)) ||
    lines(stored.edges) !== lines(wanted(laid))
  )
    throw new Stop(stale);
  const boxes = stored.boxes.map(({ id, x, y, w, h }) => {
    const card = cards.get(id);
    if (card === undefined || card.w !== w || h < card.h) throw new Stop(stale);
    return { id, x, y, h, card, work: works.get(id) };
  });
  return { workflow, w: stored.w, h: stored.h, frames: stored.frames, boxes, edges: stored.edges };
}
