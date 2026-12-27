import type { Editor } from "../domain/editor";
import { can } from "../domain/permissions";
import type { Repositories } from "../domain/repositories";
import { err, ok, type Result, type ServiceError } from "../domain/result";

/** 管理画面が使う CMS 全体の設定（ADR 0018・0032）。項目は、使う機能を作るときに足す */
export interface Settings {
  /** IANA のタイムゾーン名。日時の表示と入力に使う */
  readonly timeZone: string;
}

/** 設定を読む */
export async function getSettings(
  { repositories }: { repositories: Repositories },
  editor: Editor,
): Promise<Result<Settings, ServiceError<"forbidden">>> {
  if (!can(editor, "settings:read")) {
    return err({ code: "forbidden" });
  }
  return ok({ timeZone: await repositories.settings.getTimeZone() });
}
