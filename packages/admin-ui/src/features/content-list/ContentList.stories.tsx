import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import type { CollectionDetail } from "@/data/collections";
import type { ContentDetail } from "@/data/contents";
import { NetworkError } from "@/shared/lib/api-error";
import { ContentList } from "./ContentList";

const collection: CollectionDetail = {
  id: "0194a000-0000-7000-8000-0000000000c1",
  name: "blogs",
  label: "ブログ",
  kind: "list",
  version: 1,
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
  retiredFieldIds: [],
  fields: [
    {
      id: "title",
      label: "タイトル",
      type: "text",
      required: true,
      description: "",
      maxLength: 10,
    },
    {
      id: "body",
      label: "本文",
      type: "textarea",
      required: false,
      description: "記事の中身",
    },
  ],
};

const content: ContentDetail = {
  id: "0194a000-0000-7000-8000-0000000000d1",
  slug: "hello",
  locale: "ja",
  status: "draft",
  draft: { title: "はじめまして", body: null },
  published: null,
  version: 3,
  createdAt: "2026-12-24T00:00:00.000Z",
  createdBy: "0194a000-0000-7000-8000-0000000000e1",
  updatedAt: "2026-12-24T00:00:00.000Z",
  updatedBy: "0194a000-0000-7000-8000-0000000000e1",
  publishedAt: null,
  revisedAt: null,
};

const contents: ContentDetail[] = [
  content,
  {
    ...content,
    id: "0194a000-0000-7000-8000-0000000000d2",
    slug: "news",
    status: "published",
    draft: null,
    published: { title: "お知らせ", body: null },
  },
  {
    ...content,
    id: "0194a000-0000-7000-8000-0000000000d3",
    slug: "k3v9",
    status: "published_with_draft",
    draft: { title: null, body: null },
    published: { title: "前の題名", body: null },
  },
];

const meta = {
  title: "features/content-list/ContentList",
  component: ContentList,
  args: {
    collection,
    page: { contents, totalCount: 3, page: 1, limit: 20 },
    error: null,
    onRetry: fn(),
    onPageChange: fn(),
    status: undefined,
    onStatusChange: fn(),
    renderContentLink: (id, title) => <a href={`#${id}`}>{title}</a>,
    createLink: <a href="#new">作成</a>,
  },
} satisfies Meta<typeof ContentList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const rows = canvas.getAllByRole("row").slice(1);
    await expect(
      rows.map((row) =>
        within(row)
          .getAllByRole("cell")
          .map((cell) => cell.textContent),
      ),
    ).toEqual([
      ["はじめまして", "hello", "下書き"],
      ["お知らせ", "news", "公開中"],
      ["（タイトルなし）", "k3v9", "公開中（下書きあり）"],
    ]);
    await expect(canvas.getByRole("link", { name: "作成" })).toBeVisible();
    // 1 ページに収まるなら、ページ送りは出さない
    await expect(canvas.queryByRole("navigation")).toBeNull();
  },
};

export const FilterByStatus: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(
      within(canvasElement).getByRole("combobox", { name: "状態で絞り込む" }),
    );
    const option = await screen.findByRole("option", { name: "公開中" });
    await waitFor(() => expect(option).toBeVisible());
    await userEvent.click(option);
    await expect(args.onStatusChange).toHaveBeenCalledExactlyOnceWith(
      "published",
    );
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
  },
};

// 絞り込みを外すと undefined を渡す
export const FilteredEmpty: Story = {
  args: {
    status: "draft",
    page: { contents: [], totalCount: 0, page: 1, limit: 20 },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText("「下書き」のコンテンツはありません"),
    ).toBeVisible();
    await userEvent.click(
      canvas.getByRole("combobox", { name: "状態で絞り込む" }),
    );
    const option = await screen.findByRole("option", { name: "すべての状態" });
    await waitFor(() => expect(option).toBeVisible());
    await userEvent.click(option);
    await expect(args.onStatusChange).toHaveBeenCalledExactlyOnceWith(
      undefined,
    );
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
  },
};

// 絞り込んで 0 件でも、ほかの状態のものがあるかもしれないので、オブジェクト形式では作成に誘わない
export const ObjectFiltered: Story = {
  args: {
    collection: { ...collection, kind: "object" },
    status: "published",
    page: { contents: [], totalCount: 0, page: 1, limit: 20 },
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).queryByRole("link", { name: "作成" }),
    ).toBeNull();
  },
};

export const Empty: Story = {
  args: { page: { contents: [], totalCount: 0, page: 1, limit: 20 } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText("コンテンツはまだありません"),
    ).toBeVisible();
  },
};

export const Paged: Story = {
  args: { page: { contents, totalCount: 45, page: 2, limit: 20 } },
  play: async ({ canvasElement, args }) => {
    const pages = within(
      within(canvasElement).getByRole("navigation", { name: "ページ送り" }),
    );
    await expect(pages.getByText("2 / 3 ページ（全 45 件）")).toBeVisible();
    await userEvent.click(pages.getByRole("button", { name: "前へ" }));
    await expect(args.onPageChange).toHaveBeenLastCalledWith(1);
    await userEvent.click(pages.getByRole("button", { name: "次へ" }));
    await expect(args.onPageChange).toHaveBeenLastCalledWith(3);
  },
};

// なくなったページは、ふつうはルートが最後のページに移す。渡されたときも、最後のページに戻れる
export const PageGone: Story = {
  args: { page: { contents: [], totalCount: 21, page: 5, limit: 20 } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText("このページにはコンテンツがありません"),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "前へ" }));
    await expect(args.onPageChange).toHaveBeenCalledExactlyOnceWith(2);
  },
};

// オブジェクト形式はスラッグがなく、1 件あればもう作れない
export const ObjectCollection: Story = {
  args: {
    collection: { ...collection, kind: "object" },
    page: {
      contents: [{ ...content, slug: null }],
      totalCount: 1,
      page: 1,
      limit: 20,
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.queryByRole("columnheader", { name: "スラッグ" }),
    ).toBeNull();
    await expect(canvas.queryByRole("link", { name: "作成" })).toBeNull();
    await expect(canvas.queryByRole("combobox")).toBeNull();
  },
};

export const Loading: Story = {
  args: { collection: undefined, page: undefined },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("status")).toHaveTextContent(
      "読み込んでいます…",
    );
  },
};

export const LoadFailed: Story = {
  args: {
    page: undefined,
    error: new NetworkError(new TypeError("Failed to fetch")),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "通信できませんでした。",
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "もう一度読み込む" }),
    );
    await expect(args.onRetry).toHaveBeenCalledOnce();
  },
};
