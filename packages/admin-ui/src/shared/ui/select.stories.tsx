import type { Meta, StoryObj } from "@storybook/react-vite";
import { Label } from "./label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./select";

// items を渡すと、選んだ値の代わりにその表示名がトリガーに出る
const unpublished = [
  { value: "draft", label: "下書き" },
  { value: "scheduled", label: "予約" },
];
const published = { value: "published", label: "公開" };
const statuses = [...unpublished, published];

const meta = {
  title: "shared/ui/Select",
  component: Select,
  args: { items: statuses, defaultValue: "draft" },
  render: (args) => (
    <div className="grid w-48 gap-2">
      <Label htmlFor="select-story">状態</Label>
      <Select {...args}>
        <SelectTrigger id="select-story" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectLabel>未公開</SelectLabel>
            {unpublished.map((status) => (
              <SelectItem key={status.value} value={status.value}>
                {status.label}
              </SelectItem>
            ))}
          </SelectGroup>
          <SelectSeparator />
          <SelectItem value={published.value}>{published.label}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  ),
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = {
  args: { disabled: true },
};
