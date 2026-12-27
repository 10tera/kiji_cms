import { expect, it, vi } from "vitest";
import { createAdminApiClient } from "@/shared/infrastructure/admin-api";
import { uploadMedia } from "./upload-media";

it("画像を本文にそのまま入れ、種類とファイル名・幅・高さを付けて送る", async () => {
  const fetchImpl = vi.fn<typeof fetch>(async () =>
    Response.json({ id: "m1" }, { status: 201 }),
  );
  const blob = new Blob(["x"], { type: "image/png" });

  await uploadMedia(createAdminApiClient(fetchImpl), {
    filename: "写真 1&2.png",
    blob,
    width: 3,
    height: 4,
  });

  const [url, init] = fetchImpl.mock.calls[0] ?? [];
  const query = new URLSearchParams({
    filename: "写真 1&2.png",
    width: "3",
    height: "4",
  });
  expect(url).toBe(`/api/media?${query.toString()}`);
  expect(init?.method).toBe("POST");
  expect(init?.body).toBe(blob);
  expect(new Headers(init?.headers).get("Content-Type")).toBe("image/png");
});
