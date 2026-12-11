# 層の境界を渡すデータの形

クリーンアーキテクチャでは、層の境界を渡すデータは、切り離された単純なデータ構造にする。エンティティやデータベースの行を、そのまま渡さない。データベースの行の形を内側へ渡すと、内側の円が外側の円の事を知ることになり、ソースコードの依存を内側にだけ向ける規則（Dependency Rule）を破るためである。境界で、内側にとって都合のよい形に詰め替える。

出所: The Clean Architecture（<https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html>）
