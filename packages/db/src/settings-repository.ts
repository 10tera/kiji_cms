import { localeSchema } from "@kiji/core";
import type { SettingsRepository } from "@kiji/core/admin";
import { eq } from "drizzle-orm";
import * as v from "valibot";
import type { Database } from "./database";
import { settings } from "./schema";
import { storedValueError } from "./stored-value-error";

const DEFAULT_LOCALE_KEY = "defaultLocale";

/** CMS 全体の設定のリポジトリの Drizzle による実装（ADR 0018） */
export function createSettingsRepository({ db }: Database): SettingsRepository {
  return {
    async getDefaultLocale() {
      const row = await db
        .select({ value: settings.value })
        .from(settings)
        .where(eq(settings.key, DEFAULT_LOCALE_KEY))
        .get();
      // 既定値の行はマイグレーションで入るので、ないのも壊れているのも予想できない障害。`ja` などで補うと、
      // 別のロケールを既定にしているサイトで、違うロケールに黙って書き込んでしまうので、例外にする
      const locale = v.safeParse(localeSchema, row?.value);
      if (!locale.success) {
        throw storedValueError(
          `設定がないか、壊れています: ${DEFAULT_LOCALE_KEY}`,
          locale.issues,
        );
      }
      return locale.output;
    },
  };
}
