import { timeZoneSchema } from "@kiji/core";
import { queryOptions } from "@tanstack/react-query";
import { type InferResponseType, parseResponse } from "hono/client";
import * as v from "valibot";
import {
  adminApi,
  type AdminApiClient,
} from "@/shared/infrastructure/admin-api";
import { UnsupportedTimeZoneError } from "@/shared/lib/time-zone-error";

type Settings = InferResponseType<
  AdminApiClient["api"]["settings"]["$get"],
  200
>;

const settingsKey = ["settings"] as const;

const fetchSettings = (
  client: AdminApiClient,
  signal: AbortSignal,
): Promise<Settings> =>
  parseResponse(client.api.settings.$get({}, { init: { signal } }));

/** CMS 全体の設定を取る（ADR 0032） */
export function settingsQueryOptions(client: AdminApiClient = adminApi) {
  return queryOptions({
    queryKey: settingsKey,
    queryFn: ({ signal }) => fetchSettings(client, signal),
    // サーバーが知っている名前でも、ブラウザが知らないことがある。取り直しても変わらないので、
    // 自動でやり直す queryFn ではなく、ここで失敗にする
    select: requireSupportedTimeZone,
  });
}

function requireSupportedTimeZone(settings: Settings): Settings {
  if (!v.is(timeZoneSchema, settings.timeZone)) {
    throw new UnsupportedTimeZoneError(settings.timeZone);
  }
  return settings;
}

/**
 * アップロードできる画像 1 枚の上限（バイト）を取る（ADR 0034）。キーを設定全体と分け、画像を選ぶときに取り直しても、
 * 編集中の記事が使っているタイムゾーンに影響しないようにする（設定を変えたときに一緒に無効にできるように、子のキーにする）。タイムゾーンが使えないブラウザでも、上限は使える
 */
export function maxMediaSizeQueryOptions(client: AdminApiClient = adminApi) {
  return queryOptions({
    queryKey: [...settingsKey, "maxMediaSize"],
    queryFn: ({ signal }) => fetchSettings(client, signal),
    select: ({ maxMediaSize }) => maxMediaSize,
  });
}
