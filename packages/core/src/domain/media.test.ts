import { expect, it } from "vitest";
import { imageExtensions } from "./image-type";
import { createMediaKey, isMediaKey } from "./media";

// 2 つが食い違うと、アップロードした画像を公開 API が返せなくなる
it.each(imageExtensions)(
  "作ったキーは、公開 API が受け付ける形になる（%s）",
  (extension) => {
    expect(isMediaKey(createMediaKey(extension))).toBe(true);
  },
);
