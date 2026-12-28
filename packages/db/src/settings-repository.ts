import {
  formatInstant,
  localeSchema,
  maxMediaSizeSchema,
  timeZoneSchema,
} from "@kiji/core";
import type { SettingsRepository } from "@kiji/core/admin";
import { eq } from "drizzle-orm";
import * as v from "valibot";
import type { Database } from "./database";
import { settings } from "./schema";
import { storedValueError } from "./stored-value-error";

/** CMS 全体の設定のリポジトリの Drizzle による実装（ADR 0018） */
export function createSettingsRepository({ db }: Database): SettingsRepository {
  return {
    getDefaultLocale: () => read("defaultLocale", localeSchema),
    getTimeZone: () => read("timeZone", timeZoneSchema),
    getMaxMediaSize: () => read("maxMediaSize", maxMediaSizeSchema),

    async setMaxMediaSize(value, updatedAt) {
      const changes = { value, updatedAt: formatInstant(updatedAt) };
      // 行が消えていても、保存し直せば直るようにする
      await db
        .insert(settings)
        .values({ key: "maxMediaSize", ...changes })
        .onConflictDoUpdate({ target: settings.key, set: changes });
    },
  };

  async function read<T>(
    key: string,
    schema: v.GenericSchema<unknown, T>,
  ): Promise<T> {
    const row = await db
      .select({ value: settings.value })
      .from(settings)
      .where(eq(settings.key, key))
      .get();
    // 既定値の行はマイグレーションで入るので、ないのも壊れているのも予想できない障害。`ja` や `Asia/Tokyo` で補うと、
    // 別の設定にしているサイトで、違うロケールやずれた日時を黙って書き込んでしまうので、例外にする
    const parsed = v.safeParse(schema, row?.value);
    if (!parsed.success) {
      throw storedValueError(
        `設定がないか、壊れています: ${key}`,
        parsed.issues,
      );
    }
    return parsed.output;
  }
}
