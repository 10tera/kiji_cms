-- 消したフィールドの ID の一覧。drizzle-kit は CHECK 制約を足すためにテーブルを作り直す SQL を出すが、作り直すと
-- 楽観ロックのトリガーが消え、D1 ではコンテンツも CASCADE で消えるおそれがある。列の CHECK 制約なら列の追加だけで足せるので、
-- 手で直した（packages/db/README.md）。今ある行は空の配列になる
ALTER TABLE `collections` ADD COLUMN `retired_field_ids` text DEFAULT '[]' NOT NULL CONSTRAINT "collections_retired_field_ids_check" CHECK(json_valid("retired_field_ids") AND json_type("retired_field_ids") = 'array');
