import type { MediaPage } from "@/data/media";
import { isUnauthenticated } from "@/shared/lib/api-error";
import { errorMessage } from "@/shared/lib/error-message";
import { messagesFor, useMessages } from "@/shared/lib/i18n";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { MediaBrowser } from "./MediaList";
import { MediaUploader } from "./MediaUploader";
import { messages } from "./messages";
import type { useUploadMedia } from "./use-upload-media";

interface MediaPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 選んだ画像の ID を受け取る。閉じるのは使う側が行う */
  onSelect: (mediaId: string) => void;
  /** 一覧の 1 ページ。取れていなければ undefined（読み込み中か、取得に失敗した） */
  page: MediaPage | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  uploading: Omit<ReturnType<typeof useUploadMedia>, "refetchMaxSize">;
}

/** メディアの一覧から画像を 1 枚選ぶダイアログ。その場でアップロードもできる */
export function MediaPickerDialog({
  open,
  onOpenChange,
  onSelect,
  uploading,
  ...list
}: MediaPickerDialogProps) {
  const text = useMessages(messages).picker;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{text.title}</DialogTitle>
          <DialogDescription>{text.description}</DialogDescription>
        </DialogHeader>
        <MediaBrowser
          {...list}
          describeError={describeError}
          renderMediaLink={(id, children) => (
            <button
              type="button"
              className="w-full cursor-pointer rounded-md text-left outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
              onClick={() => onSelect(id)}
            >
              {children}
            </button>
          )}
          uploader={
            <MediaUploader
              maxSize={uploading.maxSize}
              uploads={uploading.uploads}
              isUploading={uploading.isUploading}
              onUpload={uploading.upload}
              onRetry={uploading.retry}
              onClear={uploading.clear}
              describeError={describeError}
            />
          }
        />
      </DialogContent>
    </Dialog>
  );
}

function describeError(error: unknown): string {
  return isUnauthenticated(error)
    ? messagesFor(messages).picker.loginExpired
    : errorMessage(error);
}
