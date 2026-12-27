import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { ImageField } from "./ImageField";

const mediaId = "0194a000-0000-7000-8000-0000000000f1";

const meta = {
  title: "features/content-editor/ImageField",
  component: ImageField,
  args: {
    label: "メイン画像",
    description: "記事の上に出します",
    value: { mediaId, alt: "海" },
    onChange: fn(),
    onPick: fn(),
    error: { invalid: false, errors: [] },
  },
} satisfies Meta<typeof ImageField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Selected: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("img", { name: "海" })).toBeVisible();
    await userEvent.type(canvas.getByLabelText("代替テキスト"), "辺");
    await expect(args.onChange).toHaveBeenLastCalledWith({
      mediaId,
      alt: "海辺",
    });
    await userEvent.click(canvas.getByRole("button", { name: /を外す$/ }));
    await expect(args.onChange).toHaveBeenLastCalledWith(null);
  },
};

export const Empty: Story = {
  args: { value: null },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByLabelText("代替テキスト")).toBeNull();
    await userEvent.click(canvas.getByRole("button"));
    await expect(args.onPick).toHaveBeenCalledOnce();
  },
};

export const Invalid: Story = {
  args: {
    value: null,
    error: { invalid: true, errors: [{ message: "画像を選んでください。" }] },
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("button"),
    ).toHaveAccessibleDescription("記事の上に出します 画像を選んでください。");
  },
};
