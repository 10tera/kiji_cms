import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "./input";
import { Label } from "./label";

const meta = {
  title: "shared/ui/Label",
  component: Label,
} satisfies Meta<typeof Label>;

export default meta;
type Story = StoryObj<typeof meta>;

// ラベルは htmlFor で入力欄と結び付ける
export const WithInput: Story = {
  render: (args) => (
    <div className="grid w-72 gap-2">
      <Label {...args} htmlFor="label-story-title">
        タイトル
      </Label>
      <Input id="label-story-title" />
    </div>
  ),
};
