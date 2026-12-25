import type { Meta, StoryObj } from "@storybook/react-vite";
import { Input } from "./input";
import { Label } from "./label";

const meta = {
  title: "shared/ui/Input",
  component: Input,
  args: { id: "input-story", placeholder: "記事のタイトル" },
  render: (args) => (
    <div className="grid w-72 gap-2">
      <Label htmlFor={args.id}>タイトル</Label>
      <Input {...args} />
    </div>
  ),
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = {
  args: { disabled: true, defaultValue: "変更できない値" },
};

// 検証のエラーは aria-invalid で表し（枠の色が変わる）、エラーの文言を aria-describedby で結ぶ。
// 色だけでは何が誤りかが伝わらないので、文言も必ず表示する
export const Invalid: Story = {
  args: { "aria-invalid": true, "aria-describedby": "input-story-error" },
  render: (args) => (
    <div className="grid w-72 gap-2">
      <Label htmlFor={args.id}>タイトル</Label>
      <Input {...args} />
      <p id="input-story-error" className="text-sm text-destructive">
        タイトルを入力してください
      </p>
    </div>
  ),
};
