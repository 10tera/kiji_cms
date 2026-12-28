import type { Clock } from "../domain/adapters";
import type { Editor } from "../domain/editor";
import { can } from "../domain/permissions";
import type { Repositories } from "../domain/repositories";
import { err, ok, type Result, type ServiceError } from "../domain/result";
import type { SettingsChanges } from "../domain/settings";

/** 管理画面が使う CMS 全体の設定（ADR 0018・0032・0034）。項目は、使う機能を作るときに足す */
export interface Settings {
  /** IANA のタイムゾーン名。日時の表示と入力に使う */
  readonly timeZone: string;
  /** アップロードできる画像 1 枚の上限（バイト） */
  readonly maxMediaSize: number;
}

/** 設定を読む */
export async function getSettings(
  { repositories }: { repositories: Repositories },
  editor: Editor,
): Promise<Result<Settings, ServiceError<"forbidden">>> {
  if (!can(editor, "settings:read")) {
    return err({ code: "forbidden" });
  }
  const [timeZone, maxMediaSize] = await Promise.all([
    repositories.settings.getTimeZone(),
    repositories.settings.getMaxMediaSize(),
  ]);
  return ok({ timeZone, maxMediaSize });
}

/** 設定を変え、変えたあとの設定をすべて返す。`changes` は `settingsChangesSchema` を通したものを渡す */
export async function updateSettings(
  { repositories, clock }: { repositories: Repositories; clock: Clock },
  editor: Editor,
  { maxMediaSize }: SettingsChanges,
): Promise<Result<Settings, ServiceError<"forbidden">>> {
  if (!can(editor, "settings:update")) {
    return err({ code: "forbidden" });
  }
  // 変えたあとで読むと、読めなかったときに、変わったのに失敗と伝えてしまうので、先に読む。
  // 変える項目の今の値は読まない（壊れていても、保存し直して直せるように）
  const timeZone = await repositories.settings.getTimeZone();
  await repositories.settings.setMaxMediaSize(maxMediaSize, clock.now());
  return ok({ timeZone, maxMediaSize });
}
