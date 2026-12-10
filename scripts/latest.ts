// INPUTS_LATER が空でなければそれを、空なら INPUTS_EARLIER を返す。Archon の書き方では「空なら別の値」を書けないため。
const later = process.env.INPUTS_LATER ?? "";
const earlier = process.env.INPUTS_EARLIER ?? "";
if (later === "" && earlier === "") throw new Error("latest: both INPUTS_LATER and INPUTS_EARLIER are empty.");
process.stdout.write(JSON.stringify(JSON.parse(later === "" ? earlier : later)));

export {}; // モジュールにして、ほかのスクリプトと名前をぶつけない
