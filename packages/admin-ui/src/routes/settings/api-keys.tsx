import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useBlocker } from "@tanstack/react-router";
import { useRef, useState } from "react";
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
  const queryClient = useQueryClient();
  const [keyShown, setKeyShown] = useState(false);
  const { data, error, refetch } = useQuery({
    ...apiKeysQueryOptions(),
    // 値を見せている間に取り直して 401 を受けると、ページの読み込み直しで値を失う。閉じたら取り直す
    enabled: !keyShown,
  });
  /** 発行を始めてから、値を見せ終えるまで true。その間のどこで離れても確認できるように、描き直しを待たない ref で持つ */
  const holdingRef = useRef(false);
  const leavingRef = useRef(false);
  // 発行したキーの値は一度しか見られないので、控える前に画面を離れそうになったら確認する
  useBlocker({
    shouldBlockFn: () => {
      if (!holdingRef.current) {
        return false;
      }
      const leave = window.confirm(text.leaveApiKey);
      leavingRef.current = leave;
      return !leave;
    },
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
          onIssue={(input) => {
            leavingRef.current = false;
            holdingRef.current = true;
            return issueApiKey.mutateAsync(input).catch((failure: unknown) => {
              holdingRef.current = false;
              throw failure;
            });
          }}
          isLeaving={() => leavingRef.current}
          onKeyLost={() => {
            holdingRef.current = false;
            // 応答の前にこの画面へ戻ってきていたら、発行したキーを一覧に出す
            void queryClient.invalidateQueries({
              queryKey: apiKeysQueryOptions().queryKey,
            });
          }}
          onKeyShownChange={(shown) => {
            setKeyShown(shown);
            if (!shown) {
              holdingRef.current = false;
              issueApiKey.reset();
            }
          }}
        />
      }
    />
  );
}
