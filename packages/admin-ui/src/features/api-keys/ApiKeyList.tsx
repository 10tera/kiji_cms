import { useRef } from "react";
import type { ApiKeySummary } from "@/data/api-keys";
import { errorMessage } from "@/shared/lib/error-message";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { useRowDialog } from "@/shared/lib/use-row-dialog";
import { Button } from "@/shared/ui/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { messages } from "./messages";
import { RevokeApiKeyDialog } from "./RevokeApiKeyDialog";

interface ApiKeyListProps {
  /** 取れていなければ undefined（読み込み中か、取得に失敗した） */
  apiKeys: readonly ApiKeySummary[] | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
  /** 見出しの横に出す操作（発行のボタン） */
  actions?: React.ReactNode;
  /** 失効させる。失敗したら例外を投げる */
  onRevoke: (id: string) => Promise<unknown>;
}

/** API キーの一覧の画面。取得そのものはルートで行う */
export function ApiKeyList({
  apiKeys,
  error,
  onRetry,
  actions,
  onRevoke,
}: ApiKeyListProps) {
  const text = useMessages(messages);
  const headingRef = useRef<HTMLHeadingElement>(null);
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        {/* 失効のボタンが消えたあとにフォーカスを移せるように、tabIndex を付ける */}
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-xl font-bold outline-none"
        >
          {text.title}
        </h1>
        {actions}
      </div>
      <p className="text-sm text-muted-foreground">{text.description}</p>
      {/* 一度取れていれば、取り直しに失敗しても一覧を消さない。古いかもしれないことは伝える */}
      {Boolean(error) && (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>{errorMessage(error)}</p>
          <Button variant="outline" onClick={onRetry}>
            {text.retry}
          </Button>
        </div>
      )}
      {apiKeys && (
        <ApiKeyTable
          apiKeys={apiKeys}
          onRevoke={onRevoke}
          headingRef={headingRef}
        />
      )}
      {!apiKeys && !error && (
        <output className="text-muted-foreground">{text.loading}</output>
      )}
    </div>
  );
}

function ApiKeyTable({
  apiKeys,
  onRevoke,
  headingRef,
}: Pick<ApiKeyListProps, "onRevoke"> & {
  apiKeys: readonly ApiKeySummary[];
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const text = useMessages(messages);
  const revokeDialog = useRowDialog<ApiKeySummary>();
  return (
    <>
      <Table>
        {/* 見出しと同じ内容なので、画面には出さずに読み上げにだけ使う */}
        <TableCaption className="sr-only">{text.caption}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{text.columns.name}</TableHead>
            <TableHead>{text.columns.keyPrefix}</TableHead>
            <TableHead>{text.columns.status}</TableHead>
            <TableHead className="text-right">{text.columns.actions}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {apiKeys.map((apiKey) => {
            const { id, name, keyPrefix, revokedAt } = apiKey;
            const revoked = revokedAt !== null;
            return (
              <TableRow
                key={id}
                className={revoked ? "text-muted-foreground" : undefined}
              >
                <TableCell className="font-medium whitespace-normal wrap-anywhere">
                  {name}
                </TableCell>
                <TableCell className="font-mono">{keyPrefix}…</TableCell>
                <TableCell>
                  {revoked ? text.status.revoked : text.status.active}
                </TableCell>
                <TableCell className="text-right">
                  {!revoked && (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={formatMessage(text.revoke.openLabel, {
                        name,
                        keyPrefix,
                      })}
                      onClick={() => revokeDialog.openFor(apiKey)}
                    >
                      {text.revoke.open}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
          {apiKeys.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={4}
                className="h-24 text-center text-muted-foreground"
              >
                {text.empty}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      {revokeDialog.target && (
        <RevokeApiKeyDialog
          key={revokeDialog.target.session}
          apiKey={revokeDialog.target.item}
          open={revokeDialog.open}
          onOpenChange={revokeDialog.setOpen}
          onRevoke={onRevoke}
          fallbackFocusRef={headingRef}
        />
      )}
    </>
  );
}
