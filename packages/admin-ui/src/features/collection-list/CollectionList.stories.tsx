import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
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
      within(table).getByRole("row", { name: "ブログ blogs リスト形式" }),
    ).toBeVisible();
    await expect(
      within(table).getByRole("row", {
        name: "サイトの概要 about オブジェクト形式",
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
