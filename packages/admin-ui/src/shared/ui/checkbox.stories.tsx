import type { Meta, StoryObj } from "@storybook/react-vite";
import { Checkbox } from "./checkbox";
import { Label } from "./label";

const meta = {
  title: "shared/ui/Checkbox",
  component: Checkbox,
  // ラベルで包むと、文字を押しても切り替わり、読み上げの名前にもなる
  render: (args) => (
    <Label>
      <Checkbox {...args} />
      トップページに表示する
    </Label>
  ),
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Checked: Story = {
  args: { defaultChecked: true },
};

export const Disabled: Story = {
  args: { disabled: true },
};
