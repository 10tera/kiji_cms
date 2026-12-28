import { imageTypes } from "@kiji/core";
import { useRef } from "react";
import { ApiError } from "@/shared/lib/api-error";
import { errorMessage } from "@/shared/lib/error-message";
import { formatFileSize } from "@/shared/lib/format-file-size";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { ImageFileError } from "@/shared/lib/image-file-error";
import { Button } from "@/shared/ui/button";
import { messages } from "./messages";
import type { Upload } from "./use-upload-media";

interface MediaUploaderProps {
  /** 1 枚の上限（バイト）。分からなければ undefined で、案内から省く */
  maxSize: number | undefined;
  uploads: readonly Upload[];
  isUploading: boolean;
  onUpload: (files: readonly File[]) => void;
  onRetry: (upload: Upload) => void;
  onClear: () => void;
  /** 失敗の文言。画面に合わせた案内にするときに渡す */
  describeError?: (error: unknown) => string;
}

/** 画像を選んで送るボタンと、ファイルごとの結果 */
export function MediaUploader({
  maxSize,
  uploads,
  isUploading,
  onUpload,
  onRetry,
  onClear,
  describeError = errorMessage,
}: MediaUploaderProps) {
  const text = useMessages(messages).upload;
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="grid justify-items-start gap-3">
      {/* 見た目と操作はボタンが受け持つので、入力欄は隠す */}
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        aria-label={text.open}
        accept={imageTypes.join(",")}
        onChange={({ currentTarget }) => {
          const files = Array.from(currentTarget.files ?? []);
          // 同じファイルをもう一度選んでも、選んだことが伝わるようにする
          currentTarget.value = "";
          if (files.length > 0) {
            onUpload(files);
          }
        }}
      />
      <Button onClick={() => inputRef.current?.click()}>{text.open}</Button>
      <div className="text-sm text-muted-foreground">
        <p>
          {maxSize === undefined
            ? text.hintWithoutMax
            : formatMessage(text.hint, { max: formatFileSize(maxSize) })}
        </p>
        <p>{text.metadataNotice}</p>
      </div>
      {uploads.length > 0 && (
        <section
          aria-label={text.resultsLabel}
          className="grid w-full max-w-2xl gap-3 rounded-lg border border-border p-3 text-sm"
        >
          <div className="flex items-center justify-between gap-3">
            <Progress uploads={uploads} />
            {!isUploading && (
              <Button variant="outline" size="sm" onClick={onClear}>
                {text.clear}
              </Button>
            )}
          </div>
          <ul className="grid max-h-60 gap-2 overflow-y-auto">
            {uploads.map((upload) => (
              <UploadItem
                key={upload.id}
                upload={upload}
                onRetry={onRetry}
                describeError={describeError}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Progress({ uploads }: { uploads: readonly Upload[] }) {
  const text = useMessages(messages).upload;
  const count = (status: Upload["state"]["status"]) =>
    uploads.filter(({ state }) => state.status === status).length;
  const failed = count("failed");
  return (
    <output>
      {formatMessage(text.progress, {
        total: uploads.length,
        done: count("done"),
      })}
      {failed > 0 && `・${formatMessage(text.failedCount, { count: failed })}`}
    </output>
  );
}

function UploadItem({
  upload,
  onRetry,
  describeError,
}: Pick<MediaUploaderProps, "onRetry"> & {
  upload: Upload;
  describeError: (error: unknown) => string;
}) {
  const text = useMessages(messages).upload;
  const { file, state } = upload;
  return (
    <li className="grid gap-1">
      <span className="font-medium wrap-anywhere">{file.name}</span>
      {state.status === "failed" ? (
        <span className="flex items-center justify-between gap-3">
          <span className="text-destructive">{describeError(state.error)}</span>
          {/* 画像そのものの問題は、やり直しても変わらない */}
          {canRetry(state.error) && (
            <Button
              variant="outline"
              size="sm"
              aria-label={formatMessage(text.retryLabel, {
                filename: file.name,
              })}
              onClick={() => onRetry(upload)}
            >
              {text.retry}
            </Button>
          )}
        </span>
      ) : (
        <span className="text-muted-foreground">
          {text.statuses[state.status]}
        </span>
      )}
    </li>
  );
}

/** 画像そのものの問題を、API が見つけたときの code */
const imageProblemCodes: ReadonlySet<string | undefined> = new Set([
  "file_too_large",
  "unsupported_media_type",
  "invalid_request",
]);

function canRetry(error: unknown): boolean {
  const isImageProblem =
    error instanceof ImageFileError ||
    (error instanceof ApiError && imageProblemCodes.has(error.code));
  return !isImageProblem;
}
