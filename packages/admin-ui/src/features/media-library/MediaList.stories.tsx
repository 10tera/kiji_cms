import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import type { MediaSummary } from "@/data/media";
import { NetworkError } from "@/shared/lib/api-error";
import { MediaList } from "./MediaList";

const photo: MediaSummary = {
  id: "0194a000-0000-7000-8000-0000000000f1",
  key: "k.jpg",
  filename: "海.jpg",
  contentType: "image/jpeg",
  size: 2_621_440,
  width: 4000,
  height: 3000,
  createdAt: "2026-12-24T00:00:00.000Z",
  createdBy: "0194a000-0000-7000-8000-0000000000e1",
};

const meta = {
  title: "features/media-library/MediaList",
  component: MediaList,
  args: {
    page: {
      media: [
        photo,
        {
          ...photo,
          id: "0194a000-0000-7000-8000-0000000000f2",
          filename: `${"とても長い名前".repeat(10)}.png`,
          size: 900,
        },
      ],
      totalCount: 2,
      page: 1,
      limit: 20,
    },
    error: null,
    onRetry: fn(),
    onPageChange: fn(),
    renderMediaLink: (id, children) => <a href={`#${id}`}>{children}</a>,
    uploader: <button type="button">アップロード</button>,
  },
} satisfies Meta<typeof MediaList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const items = within(
      canvas.getByRole("list", { name: "画像の一覧" }),
    ).getAllByRole("listitem");
    await expect(items).toHaveLength(2);
    await expect(items[0]).toHaveTextContent("海.jpg4000 × 3000・2.5 MB");
    const link = canvas.getByRole("link", { name: "海.jpg" });
    const image = link.querySelector("img");
    await expect(image).toHaveAttribute("src", `/api/media/${photo.id}/file`);
    await expect(image).toHaveAttribute("loading", "lazy");
  },
};

export const Empty: Story = {
  args: { page: { media: [], totalCount: 0, page: 1, limit: 20 } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText("画像はまだありません"),
    ).toBeVisible();
  },
};

export const PageGone: Story = {
  args: { page: { media: [], totalCount: 21, page: 5, limit: 20 } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText("このページには画像がありません"),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "前へ" }));
    await expect(args.onPageChange).toHaveBeenCalledExactlyOnceWith(2);
  },
};

export const Loading: Story = {
  args: { page: undefined },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("status")).toHaveTextContent(
      "読み込んでいます…",
    );
  },
};

// 前に取れた一覧は残し、取り直しに失敗したことを伝える
export const RefetchFailed: Story = {
  args: { error: new NetworkError(new TypeError("Failed to fetch")) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "通信できませんでした。",
    );
    await expect(canvas.getAllByRole("listitem")).toHaveLength(2);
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
