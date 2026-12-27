import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import type { MediaDetail } from "@/data/media";
import { ApiError } from "@/shared/lib/api-error";
import { MediaDetailView } from "./MediaDetailView";

const media: MediaDetail = {
  id: "0194a000-0000-7000-8000-0000000000f1",
  key: "k.jpg",
  filename: "海.jpg",
  contentType: "image/jpeg",
  size: 2_621_440,
  width: 400,
  height: 300,
  createdAt: "2026-12-24T00:00:00.000Z",
  createdBy: "0194a000-0000-7000-8000-0000000000e1",
  usages: [],
  usageCount: 0,
};

const meta = {
  title: "features/media-library/MediaDetailView",
  component: MediaDetailView,
  args: {
    media,
    error: null,
    onRetry: fn(),
    onDelete: fn(async () => {}),
    onDeleted: fn(),
    renderUsageLink: ({ contentId }, label) => (
      <a href={`#${contentId}`}>{label}</a>
    ),
  },
} satisfies Meta<typeof MediaDetailView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unused: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const image = canvas.getByRole<HTMLImageElement>("img", { name: "海.jpg" });
    await expect(image).toHaveAttribute("src", `/api/media/${media.id}/file`);
    // 画像は .storybook/public に置いたもの
    await waitFor(() => expect(image.naturalWidth).toBe(40));
    await expect(
      canvas.getByText("どのコンテンツでも使われていません。"),
    ).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "削除" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "「海.jpg」を削除しますか？",
    });
    await waitFor(() => expect(dialog).toBeVisible());
    await userEvent.click(
      within(dialog).getByRole("button", { name: "削除する" }),
    );
    await waitFor(() => expect(args.onDeleted).toHaveBeenCalledOnce());
    await expect(args.onDelete).toHaveBeenCalledExactlyOnceWith(media.id);
  },
};

export const Used: Story = {
  args: {
    media: {
      ...media,
      usages: [
        {
          contentId: "0194a000-0000-7000-8000-0000000000d1",
          slug: "hello",
          collection: { name: "blogs", label: "ブログ" },
        },
        {
          contentId: "0194a000-0000-7000-8000-0000000000d2",
          slug: null,
          collection: { name: "settings", label: "サイトの設定" },
        },
      ],
      usageCount: 102,
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getAllByRole("link").map((link) => link.textContent),
    ).toEqual(["ブログ：hello", "サイトの設定"]);
    await expect(canvas.getByText("ほか 100 件")).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "削除" })).toBeNull();
  },
};

export const Loading: Story = {
  args: { media: undefined },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("status")).toBeVisible();
  },
};

// ほかの人が消したあとは、前に取った内容を見せない
export const Gone: Story = {
  args: { error: new ApiError(404, "not_found", "x") },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "見つかりませんでした。",
    );
    await expect(canvas.queryByRole("img")).toBeNull();
  },
};
