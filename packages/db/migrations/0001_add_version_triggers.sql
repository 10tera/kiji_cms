-- 楽観ロック（ADR 0014）。更新では「読んだときの版 + 1」を書き込む。
-- 先に別の保存で版が進んでいたら（または版を進め忘れたら）、エラーにして batch 全体を取り消す。
-- リポジトリはエラーのメッセージ `version_conflict` で見分けて、「競合」の戻り値に変える。
-- テーブルを作り直すマイグレーション（DROP TABLE）ではこのトリガーも消えるので、そのときは作り直す（packages/db/README.md）。
CREATE TRIGGER `content_locales_version_check`
BEFORE UPDATE ON `content_locales`
WHEN NEW.`version` <> OLD.`version` + 1
BEGIN
  SELECT RAISE(ABORT, 'version_conflict');
END;
--> statement-breakpoint
CREATE TRIGGER `collections_version_check`
BEFORE UPDATE ON `collections`
WHEN NEW.`version` <> OLD.`version` + 1
BEGIN
  SELECT RAISE(ABORT, 'version_conflict');
END;
