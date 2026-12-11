# テストの種類ごとの量

Google は、最初の目安に、単体テスト 70%、結合テスト 20%、E2E テスト 10% を挙げ、正確な比はチームで違っても、上の段ほど少ないピラミッドの形を保つよう勧める。避ける形には、E2E テストに主に頼る逆ピラミッド（アイスクリームコーン）と、結合テストを置くべき所を E2E テストで埋める砂時計を挙げる。Spotify は、マイクロサービスでは複雑さがサービスの中でなくサービスどうしのやり取りにあるとして、結合テストを中心にし、実装の細部のテストを少しにし、別のシステムの正しさで通ったり落ちたりするテスト（Integrated Test）をできれば無くす、ハニカムの形を挙げる。原典の形は、試す対象の複雑さがどこに集まるかで分かれている。

<!-- 出所: Just Say No to More End-to-End Tests（<https://testing.googleblog.com/2015/04/just-say-no-to-more-end-to-end-tests.html>）、Testing of Microservices（<https://engineering.atspotify.com/2018/01/testing-of-microservices>） -->
