import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { ImageFileError } from "@/shared/lib/image-file-error";
import { MediaUploader } from "./MediaUploader";
import type { Upload } from "./use-upload-media";

const uploadOf = (name: string, state: Upload["state"]): Upload => ({
  id: name,
  file: new File(["x"], name, { type: "image/png" }),
  state,
});

const offline = uploadOf("山.png", {
  status: "failed",
  error: new NetworkError(new TypeError("Failed to fetch")),
});

const meta = {
  title: "features/media-library/MediaUploader",
  component: MediaUploader,
  args: {
    maxSize: 20 * 1024 * 1024,
    uploads: [],
    isUploading: false,
    onUpload: fn(),
    onRetry: fn(),
    onClear: fn(),
  },
} satisfies Meta<typeof MediaUploader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/1 枚 20 MB まで送れます/)).toBeVisible();
    await expect(
      canvas.getByText(
        "写真に含まれる撮影場所などの情報も、そのまま公開されます。",
      ),
    ).toBeVisible();
    const input = canvas.getByLabelText("画像をアップロード", {
      selector: "input",
    });
    const files = [offline.file, new File(["y"], "海.png")].map(
      (file) => new File([file], file.name, { type: "image/png" }),
    );
    await userEvent.upload(input, files);
    await expect(args.onUpload).toHaveBeenCalledExactlyOnceWith(files);
    await expect(canvas.queryByRole("region")).toBeNull();
  },
};

export const UnknownMaxSize: Story = {
  args: { maxSize: undefined },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText(
        "JPEG・PNG・WebP・GIF・AVIF を送れます。",
      ),
    ).toBeVisible();
  },
};

export const Uploading: Story = {
  args: {
    isUploading: true,
    uploads: [
      uploadOf("海.png", { status: "done" }),
      uploadOf("空.png", { status: "uploading" }),
      uploadOf("川.png", { status: "waiting" }),
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "3 枚中 1 枚を送りました",
    );
    await expect(
      canvas.getAllByRole("listitem").map((item) => item.textContent),
    ).toEqual([
      "海.png送りました",
      "空.png送っています…",
      "川.png待っています",
    ]);
    // 送っている間は、結果を消せない
    await expect(
      canvas.queryByRole("button", { name: "結果を消す" }),
    ).toBeNull();
  },
};

// 送り直せば通るかもしれないものだけ、やり直せる
export const Failed: Story = {
  args: {
    uploads: [
      offline,
      uploadOf("写真.heic", {
        status: "failed",
        error: new ImageFileError("unsupportedMediaType"),
      }),
      uploadOf("空.png", {
        status: "failed",
        error: new ApiError(413, "file_too_large", "x"),
      }),
    ],
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "3 枚中 0 枚を送りました・3 枚は送れませんでした",
    );
    await expect(
      canvas.getByText(/この種類のファイルはアップロードできません。/),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /をやり直す$/ }));
    await expect(args.onRetry).toHaveBeenCalledExactlyOnceWith(offline);
    await userEvent.click(canvas.getByRole("button", { name: "結果を消す" }));
    await expect(args.onClear).toHaveBeenCalledOnce();
  },
};
