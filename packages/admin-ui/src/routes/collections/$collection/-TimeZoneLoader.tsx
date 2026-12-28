import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { settingsQueryOptions } from "@/data/settings";
import type { TimeZoneState } from "@/features/schema-editor";

/**
 * 日時の既定値の入力に使う、CMS のタイムゾーンを取る（ADR 0032）。記事の編集と同じく、前に取った古い設定では始めず、
 * 取れたあとは取り直さない（途中で変わると、入力した日時の意味が変わる）
 */
export function TimeZoneLoader({
  render,
}: {
  render: (state: TimeZoneState) => React.ReactNode;
}) {
  const [timeZone, setTimeZone] = useState<string>();
  const settings = useQuery({
    ...settingsQueryOptions(),
    enabled: timeZone === undefined,
  });
  if (
    timeZone === undefined &&
    settings.isFetchedAfterMount &&
    settings.isSuccess
  ) {
    setTimeZone(settings.data.timeZone);
  }
  if (timeZone !== undefined) {
    return render({ status: "ready", timeZone });
  }
  return render(
    settings.error
      ? {
          status: "failed",
          error: settings.error,
          onRetry: () => void settings.refetch(),
        }
      : { status: "loading" },
  );
}
