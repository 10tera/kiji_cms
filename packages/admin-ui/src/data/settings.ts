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

/** CMS 全体の設定を取る（ADR 0032） */
export function settingsQueryOptions(client: AdminApiClient = adminApi) {
  return queryOptions({
    queryKey: ["settings"],
    queryFn: ({ signal }): Promise<Settings> =>
      parseResponse(client.api.settings.$get({}, { init: { signal } })),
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
