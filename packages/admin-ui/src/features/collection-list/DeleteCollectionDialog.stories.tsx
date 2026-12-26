import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  expect,
  fn,
  mocked,
  screen,
  userEvent,
  waitFor,
  within,
} from "storybook/test";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { Toaster } from "@/shared/ui/sonner";
import { DeleteCollectionDialog } from "./DeleteCollectionDialog";

const meta = {
  title: "features/collection-list/DeleteCollectionDialog",
  component: DeleteCollectionDialog,
  args: {
    collection: {
      id: "0194a000-0000-7000-8000-0000000000c1",
      name: "blogs",
      label: "ブログ",
      kind: "list",
      version: 3,
      createdAt: "2026-12-24T00:00:00.000Z",
      updatedAt: "2026-12-24T00:00:00.000Z",
    },
    open: true,
    onOpenChange: fn(),
    onDelete: fn(async () => {}),
    fallbackFocusRef: { current: null },
  },
  render: (args) => (
    <>
      <DeleteCollectionDialog {...args} />
      <Toaster />
    </>
  ),
} satisfies Meta<typeof DeleteCollectionDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** ダイアログはストーリーの外（body の直下）に出るので、画面全体から探す */
async function findDialog() {
  const dialog = await screen.findByRole("alertdialog", {
    name: "「ブログ」を削除しますか？",
  });
  // 開く動きは透明から始まる。描画が遅れると透明のまま操作が進むので、見えるまで待ってから始める
  await waitFor(() => expect(dialog).toBeVisible());
  const queries = within(dialog);
  return {
    dialog: queries,
    name: queries.getByLabelText(/名前「blogs」を入力してください/),
    submit: queries.getByRole("button", { name: "削除する" }),
  };
}

export const Open: Story = {
  play: async () => {
    await findDialog();
    await expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(
      /コンテンツもすべて削除します。元に戻せません。/,
    );
  },
};

// 名前が合うまでは、何も送らない
export const Mismatch: Story = {
  play: async ({ args }) => {
    const { name, submit } = await findDialog();
    await userEvent.click(submit);
    await waitFor(() => expect(name).toBeInvalid());

    await userEvent.type(name, "Blogs");
    await userEvent.click(submit);
    await waitFor(() =>
      expect(name).toHaveAccessibleDescription(
        "コレクションの名前と一致しません。",
      ),
    );
    await expect(args.onDelete).not.toHaveBeenCalled();
    await expect(args.onOpenChange).not.toHaveBeenCalled();
  },
};

export const Delete: Story = {
  play: async ({ args }) => {
    const { name, submit } = await findDialog();
    await userEvent.type(name, "blogs");
    await userEvent.click(submit);

    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    await expect(args.onDelete).toHaveBeenCalledExactlyOnceWith({
      id: "0194a000-0000-7000-8000-0000000000c1",
      name: "blogs",
    });
    // 浮かび上がる途中は透明なので、見えるまで待つ
    await waitFor(() =>
      expect(screen.getByText("「ブログ」を削除しました")).toBeVisible(),
    );
  },
};

// ほかの人が名前を変えたときも、古い名前では引けないので not_found になる
export const NotFound: Story = {
  args: {
    onDelete: fn(async () => {
      throw new ApiError(404, "not_found", "x");
    }),
  },
  play: async ({ args }) => {
    const { name, submit, dialog } = await findDialog();
    await userEvent.type(name, "blogs");
    await userEvent.click(submit);

    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "ほかの人が名前を変えたか、削除した可能性があります。",
    );
    await expect(args.onOpenChange).not.toHaveBeenCalled();
  },
};

// 失敗しても入力は残り、そのままやり直せる
export const Retry: Story = {
  play: async ({ args }) => {
    // args に書くと、始まる前のモックの初期化で消えるので、ここで設定する
    mocked(args.onDelete).mockRejectedValueOnce(
      new NetworkError(new TypeError("Failed to fetch")),
    );
    const { name, submit, dialog } = await findDialog();
    await userEvent.type(name, "blogs");
    await userEvent.click(submit);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "通信できませんでした。",
    );

    await userEvent.click(submit);
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    await expect(args.onDelete).toHaveBeenCalledTimes(2);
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
    const { name, submit, dialog } = await findDialog();
    await userEvent.type(name, "blogs");
    await userEvent.click(submit);

    await expect(submit).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(dialog.getByRole("button", { name: "キャンセル" }));
    await expect(args.onOpenChange).not.toHaveBeenCalled();

    finish();
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
  },
};
