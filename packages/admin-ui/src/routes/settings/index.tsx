import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { maxMediaSizeQueryOptions } from "@/data/settings";
import { SettingsScreen, useUpdateSettings } from "@/features/settings";

export const Route = createFileRoute("/settings/")({
  component: Settings,
});

function Settings() {
  /** 画面を開いたときの値。欄の初期値になるので、開いたあとは取り直さない */
  const [opened, setOpened] = useState<number>();
  const maxMediaSize = useQuery({
    ...maxMediaSizeQueryOptions(),
    enabled: opened === undefined,
  });
  const updateSettings = useUpdateSettings();
  // 前に取った値は古いかもしれないので、取り直しの成功を待つ（isFetchedAfterMount は失敗でも true になる）
  if (
    opened === undefined &&
    maxMediaSize.isFetchedAfterMount &&
    maxMediaSize.isSuccess
  ) {
    setOpened(maxMediaSize.data);
  }
  return (
    <SettingsScreen
      maxMediaSize={opened}
      error={maxMediaSize.error}
      onRetry={() => void maxMediaSize.refetch()}
      onSave={updateSettings.mutateAsync}
    />
  );
}
