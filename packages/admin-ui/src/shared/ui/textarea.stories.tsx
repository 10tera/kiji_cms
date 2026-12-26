import type { Meta, StoryObj } from "@storybook/react-vite";
import { Label } from "./label";
import { Textarea } from "./textarea";

const meta = {
  title: "shared/ui/Textarea",
  component: Textarea,
  args: { id: "textarea-story", placeholder: "記事の概要を書きます" },
  render: (args) => (
    <div className="grid w-96 gap-2">
      <Label htmlFor={args.id}>概要</Label>
      <Textarea {...args} />
    </div>
  ),
} satisfies Meta<typeof Textarea>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = {
  args: { disabled: true, defaultValue: "変更できない文章" },
};

// エラーの文言を aria-describedby で結ぶ（input.stories.tsx の Invalid と同じ）
export const Invalid: Story = {
  args: { "aria-invalid": true, "aria-describedby": "textarea-story-error" },
  render: (args) => (
    <div className="grid w-96 gap-2">
      <Label htmlFor={args.id}>概要</Label>
      <Textarea {...args} />
      <p id="textarea-story-error" className="text-sm text-destructive">
        概要は 200 文字以内で書いてください
      </p>
    </div>
  ),
};
