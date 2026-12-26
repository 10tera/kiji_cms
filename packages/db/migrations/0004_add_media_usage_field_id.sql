-- 画像の使用箇所に、どのフィールドで使っているかを足す（ADR 0026）。SQLite は主キーを変えられないので、テーブルを作り直す。
-- drizzle-kit の SQL は、古いテーブルにない field_id を写そうとして失敗するので、記事の JSON から埋める形に手で直した。
-- コレクションに今あるフィールドの分だけを入れる。記事の JSON は読むだけで、書き換えない。
-- このテーブルはほかから参照されず、トリガーもないので、外部キーを効かせたまま消してよい（packages/db/README.md）
CREATE TABLE `__new_media_usages` (
	`content_id` text NOT NULL,
	`field_id` text NOT NULL,
	`media_id` text NOT NULL,
	PRIMARY KEY(`content_id`, `field_id`, `media_id`),
	FOREIGN KEY (`content_id`) REFERENCES `contents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "media_usages_field_id_check" CHECK("field_id" <> '')
);
--> statement-breakpoint
INSERT INTO `__new_media_usages` (`content_id`, `field_id`, `media_id`)
SELECT `locale`.`content_id`, `field`.`key`, json_extract(`field`.`value`, '$.mediaId')
FROM `content_locales` AS `locale`
JOIN `contents` AS `content` ON `content`.`id` = `locale`.`content_id`,
json_each(`locale`.`draft_data`) AS `field`
WHERE `field`.`type` = 'object' AND `field`.`key` IN (
	SELECT json_extract(`definition`.`value`, '$.id')
	FROM `collections` AS `collection`, json_each(`collection`.`fields`) AS `definition`
	WHERE `collection`.`id` = `content`.`collection_id`
)
UNION
SELECT `locale`.`content_id`, `field`.`key`, json_extract(`field`.`value`, '$.mediaId')
FROM `content_locales` AS `locale`
JOIN `contents` AS `content` ON `content`.`id` = `locale`.`content_id`,
json_each(`locale`.`published_data`) AS `field`
WHERE `field`.`type` = 'object' AND `field`.`key` IN (
	SELECT json_extract(`definition`.`value`, '$.id')
	FROM `collections` AS `collection`, json_each(`collection`.`fields`) AS `definition`
	WHERE `collection`.`id` = `content`.`collection_id`
);--> statement-breakpoint
DROP TABLE `media_usages`;--> statement-breakpoint
ALTER TABLE `__new_media_usages` RENAME TO `media_usages`;--> statement-breakpoint
CREATE INDEX `media_usages_media_id_content_id_idx` ON `media_usages` (`media_id`,`content_id`);
