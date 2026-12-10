// 後の値があればそれを、無ければ前の値を返す。受け取るのは、後の値（INPUTS_LATER。まだ無いときは空）と、前の値（INPUTS_EARLIER）で、どちらも JSON の字。
// 繰り返しの前の回の判定（1 回目は空）と、繰り返しに入る前の判定のうち、新しい方を選ぶつなぎに使う。Archon の書き方では、空なら別の値、を書けないため。
const later = process.env.INPUTS_LATER ?? "";
const earlier = process.env.INPUTS_EARLIER ?? "";
if (later === "" && earlier === "") throw new Error("latest: both INPUTS_LATER and INPUTS_EARLIER are empty.");
process.stdout.write(JSON.stringify(JSON.parse(later === "" ? earlier : later)));

export {}; // 読み込みの無いファイルは、型検査で全体の名前の場になり、ほかのスクリプトの名前とぶつかるため、モジュールにする
