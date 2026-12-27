import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { mediaListKey } from "@/data/media";
import { prepareImage } from "@/data/prepare-image";
import { adminApi } from "@/shared/infrastructure/admin-api";
import { createLimiter } from "@/shared/lib/create-limiter";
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
}

/** 画像を 3 枚ずつ送り、ファイルごとの結果を持つ。1 枚が失敗しても、ほかは送り続ける */
export function useUploadMedia({
  keepPageOnUnauthenticated = false,
}: UseUploadMediaOptions = {}) {
  const queryClient = useQueryClient();
  const [uploads, setUploads] = useState<readonly Upload[]>([]);
  const { mutateAsync } = useMutation({
    // 既定ではオフラインの間は始まらず、理由も出ないまま止まる。すぐに失敗させて、やり直せるようにする
    networkMode: "always",
    meta: { keepPageOnUnauthenticated },
    mutationFn: async (file: File) =>
      uploadMedia(adminApi, await prepareImage(file)),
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
    // 最初の読み込みの途中では、取り直しを頼んでもその読み込みが使い回され、送る前の一覧が残るので、先に止める
    await queryClient.cancelQueries({ queryKey: mediaListKey });
    await queryClient.invalidateQueries({ queryKey: mediaListKey });
  };

  return {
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
