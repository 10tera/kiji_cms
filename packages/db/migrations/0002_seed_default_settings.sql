-- 設定の既定値（ADR 0018）。ロケールは日本語だけ、既定のロケールは日本語、タイムゾーンは東京。
-- 値は JSON で持つ（文字列も `"ja"` のように引用符を含める）。
-- updated_at は保存する日時の形（UTC・ミリ秒 3 桁・末尾 Z。packages/core/src/domain/instant.ts）にそろえる。
-- strftime の `%f` は「秒.ミリ秒 3 桁」なので、この書式でその形になる。
INSERT INTO `settings` (`key`, `value`, `updated_at`) VALUES
  ('locales', '["ja"]', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('defaultLocale', '"ja"', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('timeZone', '"Asia/Tokyo"', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
