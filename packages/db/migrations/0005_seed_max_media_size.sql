-- 画像 1 枚の上限の既定値（10 MB。単位はバイト。ADR 0034）。値と updated_at の形は 0002_seed_default_settings.sql と同じ
INSERT INTO `settings` (`key`, `value`, `updated_at`) VALUES
  ('maxMediaSize', '10485760', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
