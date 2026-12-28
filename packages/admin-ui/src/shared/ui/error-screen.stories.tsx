import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { ErrorScreen } from "./error-screen";

const meta = {
  title: "shared/ui/error-screen",
  component: ErrorScreen,
} satisfies Meta<typeof ErrorScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

// 押すとページごと読み込み直すので、ボタンの動きは E2E で確かめる
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "入力中の内容があった場合は、残っていません。",
    );
    await expect(
      canvas.getByRole("heading", { name: "画面を表示できませんでした" }),
    ).toBeVisible();
    await expect(
      canvas.getByRole("button", { name: "再読み込み" }),
    ).toBeVisible();
  },
};
