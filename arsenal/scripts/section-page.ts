// 分野の地図（1 つの観点で切った断面。INPUTS_MAP のパスのファイル。形は place-items の頭のコメント）を、人が答え合わせをする 1 枚の HTML にする。
// こちらの断面との差（INPUTS_DIFF のパスのファイル。形は diff-models の頭のコメント。空ならこちらの物が無い）があれば、差の種類ごとの一覧も載せる。
// ページは、行と区分の格子で、マスの項目を押すと、その項目の抜き書き（出どころの種類、書き手、日付、URL）が開く。外した項目は、畳んだ一覧で見せる。
// ページは 1 ファイルで完結する（外のファイルも、外のスクリプトも読まない）。地図は、ページの中の JSON の札に入れ、ページの中のスクリプトが描く。
// 地図の字は、HTML として解釈させない（JSON の札の中では < を < にし、描くときは textContent で入れる）。地図の字は、web のページから写した信用できない字を含むため。
// 返す物: html（書いたページのパス）、map（読んだ地図に、そのファイルのパス path を足した物）、diff（読んだ差。差が無いときは空の物）。ページは実行ごとのフォルダ（ARTIFACTS_DIR）に書く（開発ルールの「値の渡し方は、型を付けた JSON とファイルの 2 通りにする」）。
import { readRunFile, writeRunText } from "./run-file";

function fail(why: string): never {
  throw new Error(`section-page: ${why}`);
}
const STYLE = `body{font:14px/1.5 system-ui,sans-serif;margin:16px;color:#1b1f24}
h1{font-size:18px;margin:0 0 4px}.meta{color:#57606a;margin:0 0 12px}
table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{border:1px solid #d0d7de;padding:6px;vertical-align:top}
th{background:#f6f8fa;text-align:left}td button{display:block;width:100%;text-align:left;margin:2px 0;padding:3px 6px;border:1px solid #d0d7de;border-radius:4px;background:#fff;cursor:pointer}
td button[aria-pressed=true]{background:#ddf4ff;border-color:#0969da}#detail{margin-top:12px;border:1px solid #d0d7de;padding:8px 12px;border-radius:6px}
blockquote{margin:6px 0;padding:4px 10px;border-left:3px solid #d0d7de;color:#24292f}.kind{font-weight:600}`;
// ページの中で動くスクリプト。地図の札を読み、格子と、押した項目の抜き書きを描く。
const SCRIPT = `const map=JSON.parse(document.getElementById("map").textContent);
const COLS=[["product","Product (汎用品)"],["parts","Parts (部品・組み立ては各社)"],["own","Own (各社が自前)"],["unplaced","Unplaced (出どころが言わない)"]];
const el=(tag,text,attrs={})=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;for(const[k,v]of Object.entries(attrs))e.setAttribute(k,v);return e;};
document.getElementById("title").textContent=map.field;
document.getElementById("meta").textContent="viewpoint: "+map.viewpoint+" / made: "+map.made+" / items: "+map.items.length+" / dropped: "+map.dropped.length+" / unchecked excerpts: "+map.unchecked+" / sources from search: "+map.sources.searched+", from memory: "+map.sources.remembered+" (candidates "+map.sources.candidates+")";
document.getElementById("scope").textContent=map.scope;
const table=document.getElementById("grid");const head=el("tr");head.append(el("th","Row"));for(const[,label]of COLS)head.append(el("th",label));table.append(head);
const detail=document.getElementById("detail");
const show=(id,button)=>{for(const b of document.querySelectorAll("td button"))b.setAttribute("aria-pressed","false");button.setAttribute("aria-pressed","true");
const item=map.items.find((i)=>i.id===id);detail.replaceChildren(el("h2",item.name),el("p",item.column+" / phase: "+item.phase+(item.condition?" / condition: "+item.condition:"")));
for(const x of item.excerpts){const p=el("p");p.append(el("span",x.kind,{class:"kind"}),document.createTextNode(" / "+x.owner+(x.published?" / "+x.published:"")+" / "+(x.searched?"search":"memory")+" / "));
const a=el("a",x.url,{href:/^https:\\/\\//.test(x.url)?x.url:"#",target:"_blank",rel:"noopener noreferrer"});p.append(a);detail.append(p,el("blockquote",x.excerpt));}};
for(const r of map.grid){const tr=el("tr");tr.append(el("th",r.name));for(const[key]of COLS){const td=el("td");for(const i of r.cells[key]){const b=el("button",i.name,{type:"button","aria-pressed":"false"});b.addEventListener("click",()=>show(i.id,b));td.append(b);}tr.append(td);}table.append(tr);}
const links=document.getElementById("links");const nameOf=(id)=>(map.items.find((i)=>i.id===id)||{name:id}).name;for(const l of map.links){links.append(el("li",nameOf(l.from)+" "+l.relation+" "+nameOf(l.to)+": "+l.excerpts.map((x)=>x.excerpt).join(" / ")));}
const diff=JSON.parse(document.getElementById("diff").textContent);const dl=document.getElementById("difflist");
const KINDS=[["lacking","World has, ours does not",(d)=>d.name+" ["+d.row+", "+d.column+"] → "+d.reading],["ours_only","Ours has, world does not (question)",(d)=>d.name+": "+d.how+(d.alternative?" / world's way: "+d.alternative.name+" ("+d.condition+")":" / world's way: none in the map")+" / check: "+d.check],["maker","Same item, another maker",(d)=>nameOf(d.world)+": world "+d.world_column+", ours "+d.ours_column+" → "+d.reading],["removed","A world item makes our problem go away",(d)=>nameOf(d.need)+" is made unneeded by "+d.by.name+": "+d.sources.map((x)=>x.excerpt).join(" / ")],["invalid","Did not fit the checks",(d)=>d.id+": "+d.why]];
if(diff.lacking){if(diff.answer)dl.append(el("p","answer: "+diff.answer));for(const[key,label,line]of KINDS){dl.append(el("h3",label+" ("+diff[key].length+")"));const ul=el("ul");for(const d of diff[key])ul.append(el("li",line(d)));dl.append(ul);}}else{dl.append(el("p","No subject was given; only the world's cut."));}
const dropped=document.getElementById("dropped");for(const d of map.dropped){dropped.append(el("li",d.name+": "+d.reasons.map((r)=>r.excerpt+" "+r.why).join("; ")));}`;
const json = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");
export function page(map: unknown, diff: unknown = {}): string {
  const data = json(map);
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><title>map</title><style>${STYLE}</style></head>
<body><h1 id="title"></h1><p class="meta" id="meta"></p><p class="meta" id="scope"></p>
<table id="grid"></table><section id="detail"><p>マスの項目を押すと、抜き書きと出どころが開く。</p></section>
<details><summary>つながり</summary><ul id="links"></ul></details><details open><summary>こちらとの差</summary><div id="difflist"></div></details>
<details><summary>外した項目</summary><ul id="dropped"></ul></details>
<script type="application/json" id="map">${data}</script><script type="application/json" id="diff">${json(diff)}</script><script>${SCRIPT}</script></body></html>
`;
}

if (import.meta.main) {
  const path = process.env.INPUTS_MAP || fail("INPUTS_MAP is not set.");
  const map = readRunFile<object>(path);
  const diffPath = process.env.INPUTS_DIFF ?? fail("INPUTS_DIFF is not set.");
  const { path: _, ...diff } = diffPath === "" ? {} : readRunFile<{ path?: string }>(diffPath);
  const html = writeRunText("section-page", "section.html", page(map, diff));
  // process.exit を呼ばない。Bun は、パイプへの出力を流しきらずに終わることがある（Archon の script-nodes の文書）。
  process.stdout.write(JSON.stringify({ html, map: { path, ...map }, diff }));
}
