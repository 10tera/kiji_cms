import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { ApiError } from "@/shared/lib/api-error";
import { DeleteMediaDialog } from "./DeleteMediaDialog";

const meta = {
  title: "features/media-library/DeleteMediaDialog",
  component: DeleteMediaDialog,
  args: {
    media: {
      id: "0194a000-0000-7000-8000-0000000000f1",
      filename: "海.jpg",
      usageCount: 0,
    },
    open: true,
    onOpenChange: fn(),
    onDelete: fn(async () => {}),
    onDeleted: fn(),
  },
} satisfies Meta<typeof DeleteMediaDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

async function findDialog() {
  const dialog = await screen.findByRole("alertdialog");
  // 開く動きは透明から始まるので、見えるまで待つ
  await waitFor(() => expect(dialog).toBeVisible());
  return within(dialog);
}

// 開いている間に記事で使われた
export const InUse: Story = {
  args: {
    onDelete: fn(async () => {
      throw new ApiError(409, "media_in_use", "x");
    }),
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await userEvent.click(dialog.getByRole("button", { name: "削除する" }));
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "コンテンツで使われているため、削除できません。",
    );
    await expect(args.onDeleted).not.toHaveBeenCalled();
    await expect(args.onOpenChange).not.toHaveBeenCalled();
  },
};

let finish: () => void = () => {};

// 送っている間は、二重に送れず、閉じられもしない
export const Submitting: Story = {
  args: {
    onDelete: fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    ),
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    const submit = dialog.getByRole("button", { name: "削除する" });
    await userEvent.click(submit);
    await userEvent.click(submit);
    await userEvent.keyboard("{Escape}");
    await expect(args.onDelete).toHaveBeenCalledOnce();
    await expect(args.onOpenChange).not.toHaveBeenCalled();

    finish();
    await waitFor(() => expect(args.onDeleted).toHaveBeenCalledOnce());
    await expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  },
};
