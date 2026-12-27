import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { ApiKeyList } from "./ApiKeyList";

const meta = {
  title: "features/api-keys/ApiKeyList",
  component: ApiKeyList,
  args: {
    apiKeys: [
      {
        id: "0194a000-0000-7000-8000-0000000000a2",
        name: "本番サイト用",
        keyPrefix: "kiji_abcdefgh",
        createdAt: "2026-12-25T00:00:00.000Z",
        revokedAt: null,
      },
      {
        id: "0194a000-0000-7000-8000-0000000000a1",
        name: "本番サイト用",
        keyPrefix: "kiji_23456789",
        createdAt: "2026-12-24T00:00:00.000Z",
        revokedAt: "2026-12-25T00:00:00.000Z",
      },
    ],
    error: null,
    onRetry: fn(),
    onRevoke: fn(async () => {}),
  },
} satisfies Meta<typeof ApiKeyList>;

export default meta;
type Story = StoryObj<typeof meta>;

// 失効したキーも残し、失効のボタンだけを出さない
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const table = within(
      within(canvasElement).getByRole("table", { name: "API キーの一覧" }),
    );
    await expect(
      table.getByRole("row", { name: /^本番サイト用 kiji_abcdefgh… 有効/ }),
    ).toBeVisible();
    await expect(
      table.getByRole("row", {
        name: "本番サイト用 kiji_23456789… 失効済み",
      }),
    ).toBeVisible();
    await expect(table.getAllByRole("button")).toHaveLength(1);
  },
};

export const Empty: Story = {
  args: { apiKeys: [] },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText("API キーはまだありません"),
    ).toBeVisible();
  },
};

export const Loading: Story = {
  args: { apiKeys: undefined },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("status")).toHaveTextContent(
      "読み込んでいます…",
    );
  },
};

export const LoadFailed: Story = {
  args: {
    apiKeys: undefined,
    error: new NetworkError(new TypeError("Failed to fetch")),
  },
  play: async ({ canvasElement, args }) => {
    const alert = within(canvasElement).getByRole("alert");
    await expect(alert).toHaveTextContent("通信できませんでした。");
    await userEvent.click(
      within(alert).getByRole("button", { name: "もう一度読み込む" }),
    );
    await expect(args.onRetry).toHaveBeenCalledOnce();
  },
};

// 一度取れたあとの取り直しに失敗しても、一覧は残し、古いかもしれないことを伝える
export const RefetchFailed: Story = {
  args: { error: new ApiError(500, undefined, "x") },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("table")).toBeVisible();
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "問題が起きました。",
    );
  },
};

// 行のボタンから、その行のキーを失効させる。やめると、押したボタンに戻る
export const Revoke: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", {
      name: "「本番サイト用」（kiji_abcdefgh…）を失効",
    });
    await userEvent.click(button);
    const dialog = within(await screen.findByRole("alertdialog"));
    await userEvent.click(dialog.getByRole("button", { name: "キャンセル" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(button).toHaveFocus();
    await expect(args.onRevoke).not.toHaveBeenCalled();

    await userEvent.click(button);
    const reopened = within(await screen.findByRole("alertdialog"));
    await userEvent.click(reopened.getByRole("button", { name: "失効させる" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(args.onRevoke).toHaveBeenCalledExactlyOnceWith(
      "0194a000-0000-7000-8000-0000000000a2",
    );
    // 押したボタンは消えるので、見出しに移す
    await expect(
      canvas.getByRole("heading", { name: "API キー" }),
    ).toHaveFocus();
  },
};
