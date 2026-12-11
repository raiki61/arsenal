# ほかの人の action の固定

GitHub Actions で、ほかの人の action をタグで指すと、元のリポジトリを握った人が、タグを動かして中身を差し替えられる。commit の SHA で固定する。SHA で固定した action には、Dependabot が脆弱性の警報を出さない（警報は、意味のある版の番号を使う action だけに出る）。

出所: GitHub の Secure use reference（<https://docs.github.com/en/actions/reference/security/secure-use>）
左右される物: GitHub（2026-12-11 に出所で確かめた）
