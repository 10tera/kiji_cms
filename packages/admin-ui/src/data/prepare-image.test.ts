import { describe, expect, it, vi } from "vitest";
import { prepareImage } from "./prepare-image";

const MAX_SIZE = 1000;

const measure = vi.fn<
  (blob: Blob) => Promise<{ width: number; height: number }>
>(async () => ({ width: 3, height: 4 }));

const failToMeasure = async () => {
  throw new DOMException("x", "InvalidStateError");
};

/** 先頭が GIF のファイル */
const createGif = (name: string, size = 20, type = "image/gif") =>
  new File(["GIF89a", new Uint8Array(size - 6)], name, { type });

describe("prepareImage", () => {
  it("中身を変えずに、幅と高さを測る", async () => {
    const file = createGif("a.gif");
    const { blob, ...rest } = await prepareImage(file, MAX_SIZE, measure);

    expect(rest).toEqual({ filename: "a.gif", width: 3, height: 4 });
    expect(blob.type).toBe("image/gif");
    expect(await blob.arrayBuffer()).toEqual(await file.arrayBuffer());
    // 送るものと同じ画像を測る
    expect(measure).toHaveBeenLastCalledWith(blob);
  });

  it("拡張子と中身が食い違っていたら、中身の種類にする", async () => {
    const file = createGif("a.jpg", 20, "image/jpeg");
    const { filename, blob } = await prepareImage(file, MAX_SIZE, measure);
    expect(filename).toBe("a.jpg");
    expect(blob.type).toBe("image/gif");
  });

  it.each(["a.JPG", "a.jpeg", "a.b.png", "a.webp", "a.avif"])(
    "%s は送れる",
    async (name) => {
      await expect(
        prepareImage(createGif(name), MAX_SIZE, measure),
      ).resolves.toMatchObject({ filename: name });
    },
  );

  it("上限ちょうどの大きさは送れる", async () => {
    await expect(
      prepareImage(createGif("a.gif", MAX_SIZE), MAX_SIZE, measure),
    ).resolves.toMatchObject({ filename: "a.gif" });
  });

  it("上限が分からなければ、大きさでは断らない", async () => {
    await expect(
      prepareImage(createGif("a.gif", MAX_SIZE + 1), undefined, measure),
    ).resolves.toMatchObject({ filename: "a.gif" });
  });

  it.each([
    ["拡張子が違うもの", createGif("a.heic"), "unsupportedMediaType"],
    ["拡張子のないもの", createGif("gif"), "unsupportedMediaType"],
    [
      "中身が画像でないもの",
      new File(["hello"], "a.png"),
      "unsupportedMediaType",
    ],
    ["空のもの", new File([], "a.png"), "unsupportedMediaType"],
    ["上限を超えるもの", createGif("a.gif", MAX_SIZE + 1), "fileTooLarge"],
  ])("%s は断る", async (_, file, reason) => {
    await expect(prepareImage(file, MAX_SIZE, measure)).rejects.toMatchObject({
      name: "ImageFileError",
      reason,
    });
  });

  it("ブラウザで開けない画像は断る", async () => {
    await expect(
      prepareImage(createGif("a.gif"), MAX_SIZE, failToMeasure),
    ).rejects.toMatchObject({ reason: "unreadableImage" });
  });
});
