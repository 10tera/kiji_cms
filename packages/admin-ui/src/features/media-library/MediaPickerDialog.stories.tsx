import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { ApiError } from "@/shared/lib/api-error";
import { MediaPickerDialog } from "./MediaPickerDialog";

const loginExpired = new ApiError(401, "unauthenticated", "x");

const meta = {
  title: "features/media-library/MediaPickerDialog",
  component: MediaPickerDialog,
  args: {
    open: true,
    onOpenChange: fn(),
    onSelect: fn(),
    page: {
      media: [
        {
          id: "0194a000-0000-7000-8000-0000000000f1",
          key: "k.jpg",
          filename: "海.jpg",
          contentType: "image/jpeg",
          size: 2_621_440,
          width: 4000,
          height: 3000,
          createdAt: "2026-12-24T00:00:00.000Z",
          createdBy: "0194a000-0000-7000-8000-0000000000e1",
        },
      ],
      totalCount: 21,
      page: 1,
      limit: 20,
    },
    error: null,
    onRetry: fn(),
    onPageChange: fn(),
    uploading: {
      maxSize: 20 * 1024 * 1024,
      uploads: [],
      isUploading: false,
      upload: fn(),
      retry: fn(),
      clear: fn(),
    },
  },
} satisfies Meta<typeof MediaPickerDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

async function findDialog() {
  const dialog = await screen.findByRole("dialog", { name: "画像を選ぶ" });
  await waitFor(() => expect(dialog).toBeVisible());
  return within(dialog);
}

export const Default: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await userEvent.click(dialog.getByRole("button", { name: "次へ" }));
    await expect(args.onPageChange).toHaveBeenCalledExactlyOnceWith(2);
    await userEvent.click(dialog.getByRole("button", { name: "海.jpg" }));
    await expect(args.onSelect).toHaveBeenCalledExactlyOnceWith(
      "0194a000-0000-7000-8000-0000000000f1",
    );
  },
};

// 記事の編集中なので、読み込み直すようには案内しない
export const LoginExpired: Story = {
  args: { page: undefined, error: loginExpired },
  play: async () => {
    const dialog = await findDialog();
    await expect(dialog.getByRole("alert")).toHaveTextContent(
      "別のタブで管理画面を開いてログインし直してから",
    );
  },
};

// 前に取れた一覧が残っていても、取り直しに失敗したことを伝える
export const RefetchFailed: Story = {
  args: { error: loginExpired },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await expect(dialog.getByRole("button", { name: "海.jpg" })).toBeVisible();
    await expect(dialog.getByRole("alert")).toHaveTextContent(
      "ログインが切れました。",
    );
    await userEvent.click(
      dialog.getByRole("button", { name: "もう一度読み込む" }),
    );
    await expect(args.onRetry).toHaveBeenCalledOnce();
  },
};

export const UploadLoginExpired: Story = {
  args: {
    uploading: {
      ...meta.args.uploading,
      uploads: [
        {
          id: "1",
          file: new File(["x"], "空.png"),
          state: { status: "failed", error: loginExpired },
        },
      ],
    },
  },
  play: async () => {
    const dialog = await findDialog();
    await expect(
      dialog.getByText(/別のタブで管理画面を開いてログインし直してから/),
    ).toBeVisible();
  },
};
