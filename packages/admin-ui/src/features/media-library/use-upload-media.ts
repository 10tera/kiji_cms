import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { mediaListKey } from "@/data/media";
import { prepareImage } from "@/data/prepare-image";
import { maxMediaSizeQueryOptions } from "@/data/settings";
import { adminApi } from "@/shared/infrastructure/admin-api";
import { createLimiter } from "@/shared/lib/create-limiter";
import { refetchLatest } from "@/shared/lib/refetch-latest";
import { uploadMedia } from "./upload-media";

/** 同時に送るのは 3 枚まで（ADR 0015 の論点 4）。画面を離れて戻っても超えないように、画面の外に持つ */
const limit = createLimiter(3);

/** 選んだファイル 1 つの進み具合 */
export interface Upload {
  id: string;
  file: File;
  state:
    | { status: "waiting" | "uploading" | "done" }
    | { status: "failed"; error: unknown };
}

// 送っている途中の、選んだ画像のまとまりの数
let sendingBatches = 0;

const confirmUnload = (event: BeforeUnloadEvent) => event.preventDefault();

/**
 * 送り終えるまで、タブを閉じる・読み込み直すときに、ブラウザの確認を出させる。
 * ほかの画面に移っても送り続けるので、画面の部品（useBlocker）ではなく、送信そのものに合わせて付け外しする
 */
async function confirmUnloadWhile(sending: Promise<unknown>) {
  sendingBatches += 1;
  window.addEventListener("beforeunload", confirmUnload);
  await sending;
  sendingBatches -= 1;
  if (sendingBatches === 0) {
    window.removeEventListener("beforeunload", confirmUnload);
  }
}

interface UseUploadMediaOptions {
  /** 401 でもページを読み込み直さない。入力の多い画面から送るときに使う（ADR 0030） */
  keepPageOnUnauthenticated?: boolean;
  /** 画像を選べる状態か。なるたびに、設定の上限を取り直す */
  enabled?: boolean;
}

/** 画像を 3 枚ずつ送り、ファイルごとの結果を持つ。1 枚が失敗しても、ほかは送り続ける */
export function useUploadMedia({
  keepPageOnUnauthenticated = false,
  enabled = true,
}: UseUploadMediaOptions = {}) {
  const queryClient = useQueryClient();
  const [uploads, setUploads] = useState<readonly Upload[]>([]);
  const maxSizeQuery = useQuery({
    ...maxMediaSizeQueryOptions(),
    enabled,
    meta: { keepPageOnUnauthenticated },
  });
  // 前に取った値は古いかもしれない。上限が上がっていたら、送れる画像を断ってしまうので、取り直せるまで使わない
  const maxSize =
    maxSizeQuery.isSuccess && maxSizeQuery.fetchStatus === "idle"
      ? maxSizeQuery.data
      : undefined;
  const { mutateAsync } = useMutation({
    meta: { keepPageOnUnauthenticated },
    mutationFn: async (file: File) =>
      uploadMedia(adminApi, await prepareImage(file, maxSize)),
  });

  const setState = (id: string, state: Upload["state"]) =>
    setUploads((previous) =>
      previous.map((upload) =>
        upload.id === id ? { ...upload, state } : upload,
      ),
    );

  const send = async (batch: readonly Upload[]) => {
    await confirmUnloadWhile(
      Promise.all(
        batch.map(({ id, file }) =>
          limit(async () => {
            setState(id, { status: "uploading" });
            try {
              await mutateAsync(file);
              setState(id, { status: "done" });
            } catch (error) {
              setState(id, { status: "failed", error });
            }
          }),
        ),
      ),
    );
    // 1 枚ごとに取り直すと、一覧が何度も動くので、まとめて 1 回にする
    await refetchLatest(queryClient, mediaListKey);
  };

  return {
    /** 1 枚の上限（バイト）。読み込み中か、読めなければ undefined */
    maxSize,
    /** 上限を読み直す。一覧の「もう一度読み込む」で、一緒に失敗した上限も直すために使う */
    refetchMaxSize: () => void maxSizeQuery.refetch(),
    uploads,
    isUploading: uploads.some(
      ({ state }) => state.status === "waiting" || state.status === "uploading",
    ),
    upload: (files: readonly File[]) => {
      const batch = files.map((file): Upload => ({
        id: crypto.randomUUID(),
        file,
        state: { status: "waiting" },
      }));
      setUploads((previous) => [...previous, ...batch]);
      void send(batch);
    },
    retry: (upload: Upload) => {
      setState(upload.id, { status: "waiting" });
      void send([upload]);
    },
    /** 結果の表示を消す */
    clear: () => setUploads([]),
  };
}
