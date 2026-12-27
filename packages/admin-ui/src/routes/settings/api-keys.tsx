import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useBlocker } from "@tanstack/react-router";
import { useState } from "react";
import { apiKeysQueryOptions } from "@/data/api-keys";
import {
  ApiKeyList,
  IssueApiKeyDialog,
  useIssueApiKey,
  useRevokeApiKey,
} from "@/features/api-keys";
import { useMessages } from "@/shared/lib/i18n";
import { messages } from "../-messages";

export const Route = createFileRoute("/settings/api-keys")({
  component: ApiKeys,
});

function ApiKeys() {
  const text = useMessages(messages);
  const issueApiKey = useIssueApiKey();
  const revokeApiKey = useRevokeApiKey();
  const [keyShown, setKeyShown] = useState(false);
  const { data, error, refetch } = useQuery({
    ...apiKeysQueryOptions(),
    // 値を見せている間に取り直して 401 を受けると、ページの読み込み直しで値を失う。閉じたら取り直す
    enabled: !keyShown,
  });
  // 発行したキーの値は一度しか見られないので、控える前に画面を離れそうになったら確認する
  useBlocker({
    shouldBlockFn: () =>
      (keyShown || issueApiKey.isPending) && !window.confirm(text.leaveApiKey),
    // 送っている間は出さない。発行が 401 で断られたときの、ログインのための読み込み直しまで止めてしまうため
    enableBeforeUnload: keyShown,
  });
  return (
    <ApiKeyList
      apiKeys={data}
      error={error}
      onRetry={() => void refetch()}
      onRevoke={revokeApiKey.mutateAsync}
      actions={
        <IssueApiKeyDialog
          onIssue={issueApiKey.mutateAsync}
          onKeyShownChange={(shown) => {
            setKeyShown(shown);
            if (!shown) {
              issueApiKey.reset();
            }
          }}
        />
      }
    />
  );
}
