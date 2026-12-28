// 日付と時刻を扱うロジックの単体テストをまとめて読み込む入口。Node 上では各 *.test.ts がそのまま流れるので、
// workerd 上でも同じテストを流すため（packages/adapter-cloudflare/src/dates.workerd.test.ts）に使う。
// Temporal と Intl は実行環境が持つものを使うので、Node で通っても Workers で同じ結果になるとは限らない（ADR 0005）。
// Temporal か、日付・タイムゾーンの Intl を使うロジックを足したら、そのテストをここに足す
/* oxlint-disable import/no-unassigned-import -- 読み込むとテストが登録される。値は使わない */
import "./domain/instant.test";
import "./domain/plain-date.test";
import "./domain/time-zone.test";
import "./domain/uuid-v7.test";
import "./infrastructure/system-clock.test";
