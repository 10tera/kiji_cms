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
import { NetworkError } from "@/shared/lib/api-error";
import { Toaster } from "@/shared/ui/sonner";
import { RevokeApiKeyDialog } from "./RevokeApiKeyDialog";

const meta = {
  title: "features/api-keys/RevokeApiKeyDialog",
  component: RevokeApiKeyDialog,
  args: {
    apiKey: {
      id: "0194a000-0000-7000-8000-0000000000a1",
      name: "本番サイト用",
      keyPrefix: "kiji_abcdefgh",
    },
    open: true,
    onOpenChange: fn(),
    onRevoke: fn(async () => {}),
    fallbackFocusRef: { current: null },
  },
  render: (args) => (
    <>
      <RevokeApiKeyDialog {...args} />
      <Toaster />
    </>
  ),
} satisfies Meta<typeof RevokeApiKeyDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** ダイアログはストーリーの外（body の直下）に出るので、画面全体から探す */
async function findDialog() {
  const dialog = await screen.findByRole("alertdialog", {
    name: "「本番サイト用」を失効させますか？",
  });
  // 開く動きは透明から始まるので、見えるまで待ってから始める
  await waitFor(() => expect(dialog).toBeVisible());
  return within(dialog);
}

export const Open: Story = {
  play: async () => {
    await findDialog();
    // 同じ名前のキーがありうるので、キーの先頭も見せる
    await expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(
      /^kiji_abcdefgh… で始まるキー.*元に戻せません。$/,
    );
  },
};

// 失敗したら理由を出し、そのままやり直せる
export const Retry: Story = {
  play: async ({ args }) => {
    // args に書くと、始まる前のモックの初期化で消えるので、ここで設定する
    mocked(args.onRevoke).mockRejectedValueOnce(
      new NetworkError(new TypeError("Failed to fetch")),
    );
    const dialog = await findDialog();
    const submit = dialog.getByRole("button", { name: "失効させる" });
    await userEvent.click(submit);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "通信できませんでした。",
    );
    await expect(args.onOpenChange).not.toHaveBeenCalled();

    await userEvent.click(submit);
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    // 浮かび上がる途中は透明なので、見えるまで待つ
    await waitFor(() =>
      expect(
        screen.getByText("「本番サイト用」を失効させました"),
      ).toBeVisible(),
    );
  },
};

let finish: () => void = () => {};

// 送っている間は、二重に送れず、閉じられもしない
export const Submitting: Story = {
  args: {
    onRevoke: fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    ),
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    const submit = dialog.getByRole("button", { name: "失効させる" });
    await userEvent.click(submit);
    await userEvent.click(submit);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(dialog.getByRole("button", { name: "キャンセル" }));
    await expect(args.onOpenChange).not.toHaveBeenCalled();
    await expect(args.onRevoke).toHaveBeenCalledOnce();

    finish();
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
  },
};
