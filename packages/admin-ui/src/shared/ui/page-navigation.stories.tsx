import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { PageNavigation } from "./page-navigation";

const meta = {
  title: "shared/ui/page-navigation",
  component: PageNavigation,
  args: { page: 2, limit: 20, totalCount: 45, onPageChange: fn() },
} satisfies Meta<typeof PageNavigation>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Middle: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("2 / 3 ページ（全 45 件）")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "前へ" }));
    await expect(args.onPageChange).toHaveBeenLastCalledWith(1);
    await userEvent.click(canvas.getByRole("button", { name: "次へ" }));
    await expect(args.onPageChange).toHaveBeenLastCalledWith(3);
  },
};

export const SinglePage: Story = {
  args: { page: 1, totalCount: 20 },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("navigation")).toBeNull();
  },
};
