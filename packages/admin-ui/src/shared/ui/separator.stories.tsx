import type { Meta, StoryObj } from "@storybook/react-vite";
import { Separator } from "./separator";

const meta = {
  title: "shared/ui/Separator",
  component: Separator,
  render: (args) => (
    <div className="w-72 text-sm">
      <p>下書き</p>
      <Separator {...args} className="my-3" />
      <p>公開中</p>
    </div>
  ),
} satisfies Meta<typeof Separator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

// 横に並んだ項目の区切り
export const Vertical: Story = {
  args: { orientation: "vertical" },
  render: (args) => (
    <div className="flex h-5 items-center gap-3 text-sm">
      <span>編集</span>
      <Separator {...args} />
      <span>複製</span>
      <Separator {...args} />
      <span>削除</span>
    </div>
  ),
};
