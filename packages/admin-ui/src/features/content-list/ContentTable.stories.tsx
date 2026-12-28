import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import type { CollectionDetail } from "@/data/collections";
import type { ContentDetail } from "@/data/contents";
import { ContentTable } from "./ContentTable";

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

const wide: CollectionDetail = {
  ...collection,
  id: "0194a000-0000-7000-8000-0000000000c2",
  fields: [
    ...collection.fields,
    {
      id: "summary",
      label: "要約",
      type: "text",
      required: false,
      description: "",
    },
    {
      id: "price",
      label: "価格",
      type: "number",
      required: false,
      description: "",
      integer: true,
    },
    {
      id: "pinned",
      label: "固定",
      type: "boolean",
      required: true,
      default: false,
      description: "",
    },
  ],
};

const long = "とても長い文章です。".repeat(20);
const longSummary = "とても長い要約です。".repeat(20);
const wideContents: ContentDetail[] = [
  { ...content, draft: { title: long, summary: longSummary, price: 0 } },
];

const meta = {
  title: "features/content-list/ContentTable",
  component: ContentTable,
  args: {
    collection: wide,
    contents: wideContents,
    emptyMessage: "コンテンツはまだありません",
    renderContentLink: (id, title) => <a href={`#${id}`}>{title}</a>,
    toolbar: null,
    children: null,
  },
} satisfies Meta<typeof ContentTable>;

export default meta;
type Story = StoryObj<typeof meta>;

const headers = (canvasElement: HTMLElement) =>
  within(canvasElement)
    .getAllByRole("columnheader")
    .map((header) => header.textContent);

async function chooseColumns(canvasElement: HTMLElement) {
  await userEvent.click(
    within(canvasElement).getByRole("button", { name: "表示する列" }),
  );
  const menu = await screen.findByRole("menu");
  await waitFor(() => expect(menu).toBeVisible());
  return within(menu);
}

// フィールドの列は、はじめは 2 つまで出す。選んだものは覚え、開き直しても同じにする
export const Columns: Story = {
  beforeEach: () => {
    localStorage.clear();
    return () => localStorage.clear();
  },
  render: function Render(args) {
    const [session, setSession] = useState(0);
    return (
      <>
        <button type="button" onClick={() => setSession(session + 1)}>
          開き直す
        </button>
        <ContentTable key={session} {...args} />
      </>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(headers(canvasElement)).toEqual([
      "タイトル",
      "スラッグ",
      "状態",
      "要約",
      "価格",
    ]);
    await expect(canvas.getByRole("cell", { name: "0" })).toBeVisible();

    const menu = await chooseColumns(canvasElement);
    // 見出しは隠せないので、選択肢に出さない
    await expect(
      menu.getAllByRole("menuitemcheckbox").map((item) => item.textContent),
    ).toEqual(["スラッグ", "状態", "要約", "価格", "固定"]);
    await userEvent.click(
      menu.getByRole("menuitemcheckbox", { name: "スラッグ" }),
    );
    await userEvent.click(menu.getByRole("menuitemcheckbox", { name: "固定" }));
    const chosen = ["タイトル", "状態", "要約", "価格", "固定"];
    await waitFor(() => expect(headers(canvasElement)).toEqual(chosen));
    await expect(
      menu.getByRole("menuitemcheckbox", { name: "固定" }),
    ).toBeChecked();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await expect(canvas.getByRole("cell", { name: "オフ" })).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "開き直す" }));
    await expect(headers(canvasElement)).toEqual(chosen);
  },
};

// 長い値は 1 行で、見出しは 2 行まで。横にスクロールしても見出しの列は動かない
export const LongValues: Story = {
  render: (args) => (
    <div style={{ width: 400 }}>
      <ContentTable {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const link = canvas.getByRole("link", { name: long });
    const lineHeight = Number.parseFloat(getComputedStyle(link).lineHeight);
    await expect(Math.round(link.clientHeight / lineHeight)).toBe(2);
    const summary = canvas.getByRole("cell", { name: longSummary });
    await expect(summary.scrollWidth).toBeGreaterThan(summary.clientWidth);
    await expect(getComputedStyle(summary).whiteSpace).toBe("nowrap");

    const scroller = canvas.getByRole("table").parentElement;
    const left = link.getBoundingClientRect().left;
    scroller?.scrollTo({ left: 200 });
    await waitFor(() => expect(scroller?.scrollLeft).toBe(200));
    await expect(link.getBoundingClientRect().left).toBe(left);
  },
};

const withImage: CollectionDetail = {
  ...collection,
  id: "0194a000-0000-7000-8000-0000000000c3",
  fields: [
    ...collection.fields,
    {
      id: "cover",
      label: "メイン画像",
      type: "image",
      required: false,
      description: "",
    },
    {
      id: "category",
      label: "分類",
      type: "text",
      required: false,
      description: "",
    },
  ],
};

// 画像は選ぶまで出さない。選んでも、画像のない記事のセルは空にする
export const Images: Story = {
  args: {
    collection: withImage,
    contents: [
      {
        ...content,
        draft: {
          title: "画像あり",
          cover: { mediaId: "0194a000-0000-7000-8000-0000000000f1", alt: "海" },
          category: "旅",
        },
      },
      {
        ...content,
        id: "0194a000-0000-7000-8000-0000000000d2",
        draft: { title: "画像なし", cover: null, category: "食" },
      },
    ],
  },
  beforeEach: () => {
    localStorage.clear();
    return () => localStorage.clear();
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(headers(canvasElement)).toEqual([
      "タイトル",
      "スラッグ",
      "状態",
      "分類",
    ]);
    await expect(canvas.queryByRole("img")).toBeNull();

    const menu = await chooseColumns(canvasElement);
    await userEvent.click(
      menu.getByRole("menuitemcheckbox", { name: "メイン画像" }),
    );
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await expect(headers(canvasElement)).toEqual([
      "タイトル",
      "スラッグ",
      "状態",
      "メイン画像",
      "分類",
    ]);
    const image = canvas.getByRole<HTMLImageElement>("img", { name: "海" });
    await waitFor(() => expect(image.naturalWidth).toBeGreaterThan(0));
    const [, , , empty] = within(
      canvas.getByRole("row", { name: /画像なし/ }),
    ).getAllByRole("cell");
    await expect(empty).toBeEmptyDOMElement();
  },
};

// 取れるまでの間も列を選べるように、表の代わりのものだけを差し替える
export const Pending: Story = {
  args: { contents: undefined, children: <p>読み込んでいます…</p> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("table")).toBeNull();
    await expect(canvas.getByText("読み込んでいます…")).toBeVisible();
    await expect(
      canvas.getByRole("button", { name: "表示する列" }),
    ).toBeVisible();
  },
};
