// 日付と時刻を扱うロジックの単体テストを、workerd のネイティブの Temporal で流す（Node 上では packages/core の各 *.test.ts）。
// core は Cloudflare に依存しないので、workerd で動かすテストのあるこのパッケージから呼ぶ
// oxlint-disable-next-line import/no-unassigned-import -- 読み込むとテストが登録される。値は使わない
import "@kiji/core/testing/dates";
