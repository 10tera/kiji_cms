CREATE TABLE `api_keys` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`key_hash` text NOT NULL,
	`key_prefix` text NOT NULL,
	`created_at` text NOT NULL,
	`revoked_at` text,
	CONSTRAINT "api_keys_name_check" CHECK("api_keys"."name" <> ''),
	CONSTRAINT "api_keys_key_hash_check" CHECK(length("api_keys"."key_hash") = 64 AND "api_keys"."key_hash" NOT GLOB '*[^0-9a-f]*'),
	CONSTRAINT "api_keys_key_prefix_check" CHECK(substr("api_keys"."key_prefix", 1, 5) = 'kiji_' AND length("api_keys"."key_prefix") BETWEEN 9 AND 13),
	CONSTRAINT "api_keys_revoked_at_check" CHECK("api_keys"."revoked_at" IS NULL OR "api_keys"."revoked_at" >= "api_keys"."created_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `api_keys_key_hash_unique` ON `api_keys` (`key_hash`);--> statement-breakpoint
CREATE TABLE `collections` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`label` text NOT NULL,
	`kind` text NOT NULL,
	`fields` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "collections_kind_check" CHECK("collections"."kind" IN ('list', 'object')),
	CONSTRAINT "collections_fields_check" CHECK(json_valid("collections"."fields") AND json_type("collections"."fields") = 'array')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `collections_name_unique` ON `collections` (`name`);--> statement-breakpoint
CREATE TABLE `content_locales` (
	`content_id` text NOT NULL,
	`locale` text NOT NULL,
	`draft_data` text,
	`published_data` text,
	`version` integer DEFAULT 1 NOT NULL,
	`updated_at` text NOT NULL,
	`published_at` text,
	`revised_at` text,
	`updated_by` text NOT NULL,
	PRIMARY KEY(`content_id`, `locale`),
	FOREIGN KEY (`content_id`) REFERENCES `contents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`updated_by`) REFERENCES `editors`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "content_locales_locale_check" CHECK("content_locales"."locale" <> ''),
	CONSTRAINT "content_locales_data_presence_check" CHECK("content_locales"."draft_data" IS NOT NULL OR "content_locales"."published_data" IS NOT NULL),
	CONSTRAINT "content_locales_published_dates_check" CHECK("content_locales"."published_data" IS NULL OR ("content_locales"."published_at" IS NOT NULL AND "content_locales"."revised_at" IS NOT NULL)),
	CONSTRAINT "content_locales_draft_data_check" CHECK("content_locales"."draft_data" IS NULL OR (json_valid("content_locales"."draft_data") AND json_type("content_locales"."draft_data") = 'object')),
	CONSTRAINT "content_locales_published_data_check" CHECK("content_locales"."published_data" IS NULL OR (json_valid("content_locales"."published_data") AND json_type("content_locales"."published_data") = 'object'))
);
--> statement-breakpoint
CREATE TABLE `contents` (
	`id` text PRIMARY KEY NOT NULL,
	`collection_id` text NOT NULL,
	`slug` text,
	`created_at` text NOT NULL,
	`created_by` text NOT NULL,
	FOREIGN KEY (`collection_id`) REFERENCES `collections`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `editors`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "contents_slug_check" CHECK("contents"."slug" IS NULL OR "contents"."slug" <> '')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `contents_collection_slug_unique` ON `contents` (`collection_id`,`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `contents_collection_object_unique` ON `contents` (`collection_id`) WHERE "contents"."slug" IS NULL;--> statement-breakpoint
CREATE TABLE `editors` (
	`id` text PRIMARY KEY NOT NULL,
	`auth_id` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`created_at` text NOT NULL,
	CONSTRAINT "editors_auth_id_check" CHECK("editors"."auth_id" <> ''),
	CONSTRAINT "editors_email_check" CHECK("editors"."email" <> ''),
	CONSTRAINT "editors_role_check" CHECK("editors"."role" IN ('admin', 'editor', 'viewer'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `editors_auth_id_unique` ON `editors` (`auth_id`);--> statement-breakpoint
CREATE TABLE `media` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`filename` text NOT NULL,
	`content_type` text NOT NULL,
	`size` integer NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`created_at` text NOT NULL,
	`created_by` text NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `editors`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "media_key_check" CHECK("media"."key" <> ''),
	CONSTRAINT "media_filename_check" CHECK("media"."filename" <> ''),
	CONSTRAINT "media_content_type_check" CHECK("media"."content_type" <> ''),
	CONSTRAINT "media_size_check" CHECK(typeof("media"."size") = 'integer' AND "media"."size" > 0),
	CONSTRAINT "media_dimensions_check" CHECK(typeof("media"."width") = 'integer' AND "media"."width" > 0 AND typeof("media"."height") = 'integer' AND "media"."height" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_key_unique` ON `media` (`key`);--> statement-breakpoint
CREATE TABLE `media_usages` (
	`content_id` text NOT NULL,
	`media_id` text NOT NULL,
	PRIMARY KEY(`content_id`, `media_id`),
	FOREIGN KEY (`content_id`) REFERENCES `contents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `media_usages_media_id_idx` ON `media_usages` (`media_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT "settings_key_check" CHECK("settings"."key" <> ''),
	CONSTRAINT "settings_value_check" CHECK(json_valid("settings"."value") AND json_type("settings"."value") <> 'null')
);
