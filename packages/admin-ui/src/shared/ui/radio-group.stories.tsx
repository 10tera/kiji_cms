import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { Label } from "./label";
import { RadioGroup, RadioGroupItem } from "./radio-group";

const meta = {
  title: "shared/ui/RadioGroup",
  component: RadioGroup,
  args: { "aria-label": "公開の範囲", onValueChange: fn() },
  // ラベルで包むと、文字を押しても選べ、読み上げの名前にもなる
  render: (args) => (
    <RadioGroup {...args}>
      <Label>
        <RadioGroupItem value="all" />
        全員
      </Label>
      <Label>
        <RadioGroupItem value="members" />
        会員だけ
      </Label>
    </RadioGroup>
  ),
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText("会員だけ"));
    await expect(canvas.getByRole("radio", { name: "会員だけ" })).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "全員" })).not.toBeChecked();
  },
};

// フォームの入力をまとめて止めている間は、選べない
export const DisabledByFieldset: Story = {
  decorators: [
    (Story) => (
      <fieldset disabled>
        <Story />
      </fieldset>
    ),
  ],
  play: async ({ canvasElement, args }) => {
    const radio = within(canvasElement).getByRole("radio", { name: "全員" });
    await expect(radio).toBeDisabled();
    await userEvent.click(radio, { pointerEventsCheck: 0 });
    await expect(radio).not.toBeChecked();
    await expect(args.onValueChange).not.toHaveBeenCalled();
  },
};
