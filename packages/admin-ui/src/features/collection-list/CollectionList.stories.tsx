import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { CollectionList } from "./CollectionList";

const dates = {
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
};

const meta = {
  title: "features/collection-list/CollectionList",
  component: CollectionList,
  args: {
    collections: [
      {
        id: "0194a000-0000-7000-8000-0000000000c1",
        name: "blogs",
        label: "ブログ",
        kind: "list",
        version: 1,
        ...dates,
      },
      {
        id: "0194a000-0000-7000-8000-0000000000c2",
        name: "about",
        label: "サイトの概要",
        kind: "object",
        version: 3,
        ...dates,
      },
    ],
    error: null,
    onRetry: fn(),
    onUpdate: fn(async () => {}),
    onDelete: fn(async () => {}),
  },
} satisfies Meta<typeof CollectionList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole("table", {
      name: "コレクションの一覧",
    });
    await expect(
      within(table).getByRole("row", { name: /^ブログ blogs リスト形式/ }),
    ).toBeVisible();
    await expect(
      within(table).getByRole("row", {
        name: /^サイトの概要 about オブジェクト形式/,
      }),
    ).toBeVisible();
  },
};

export const Empty: Story = {
  args: { collections: [] },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText("コレクションはまだありません"),
    ).toBeVisible();
  },
};

export const Loading: Story = {
  args: { collections: undefined },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("status")).toHaveTextContent(
      "読み込んでいます…",
    );
  },
};

export const LoadFailed: Story = {
  args: {
    collections: undefined,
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

// 一度取れたあとの取り直しに失敗しても、一覧は残す
export const RefetchFailed: Story = {
  args: { error: new ApiError(500, undefined, "x") },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("blogs")).toBeVisible();
    await expect(canvas.queryByRole("alert")).toBeNull();
  },
};

// 行のボタンから、その行のコレクションを編集する。閉じると、押したボタンに戻る
export const Edit: Story = {
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button", {
      name: "「サイトの概要」を編集",
    });
    await userEvent.click(button);
    const dialog = within(await screen.findByRole("dialog"));
    const label = dialog.getByLabelText("表示名");
    await expect(label).toHaveValue("サイトの概要");

    // 途中で閉じたら入力を捨て、開き直すと今の値から始まる
    await userEvent.type(label, "2");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await expect(button).toHaveFocus();
    await userEvent.click(button);
    const reopened = within(await screen.findByRole("dialog"));
    await expect(reopened.getByLabelText("表示名")).toHaveValue("サイトの概要");

    await userEvent.type(reopened.getByLabelText("名前"), "-us");
    await userEvent.click(reopened.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await expect(args.onUpdate).toHaveBeenCalledExactlyOnceWith({
      name: "about",
      changes: {
        id: "0194a000-0000-7000-8000-0000000000c2",
        version: 3,
        name: "about-us",
      },
    });
  },
};

// 行のボタンから、その行のコレクションを削除する。やめると、入力を捨てて、押したボタンに戻る
export const Delete: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", {
      name: "「サイトの概要」を削除",
    });
    await userEvent.click(button);
    const dialog = within(await screen.findByRole("alertdialog"));
    await userEvent.type(dialog.getByRole("textbox"), "about");
    await userEvent.click(dialog.getByRole("button", { name: "キャンセル" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(button).toHaveFocus();
    await expect(args.onDelete).not.toHaveBeenCalled();

    await userEvent.click(button);
    const reopened = within(await screen.findByRole("alertdialog"));
    await expect(reopened.getByRole("textbox")).toHaveValue("");
    await userEvent.type(reopened.getByRole("textbox"), "about");
    await userEvent.click(reopened.getByRole("button", { name: "削除する" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(args.onDelete).toHaveBeenCalledExactlyOnceWith({
      id: "0194a000-0000-7000-8000-0000000000c2",
      name: "about",
    });
    // 押したボタンは行ごと消えるので、見出しに移す
    await expect(
      canvas.getByRole("heading", { name: "コレクション" }),
    ).toHaveFocus();
  },
};
