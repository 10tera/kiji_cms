import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { DateTimeField } from "./DateTimeField";

const meta = {
  title: "features/content-editor/DateTimeField",
  component: DateTimeField,
  args: {
    name: "startsAt",
    label: "開始日時",
    description: "タイムゾーン: America/New_York",
    timeZone: "America/New_York",
    value: { local: "2026-12-24T12:00", occurrence: null },
    onChange: fn(),
    onBlur: fn(),
    error: { invalid: false, errors: [] },
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <DateTimeField
        {...args}
        value={value}
        onChange={(next) => {
          args.onChange(next);
          setValue(next);
        }}
      />
    );
  },
} satisfies Meta<typeof DateTimeField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("radiogroup")).toBeNull();
  },
};

// 夏時間が終わって 2 回ある時刻では、どちらかを選ぶ。UTC との差も見せる
export const Repeated: Story = {
  args: { value: { local: "2026-11-01T01:30", occurrence: null } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText("1 回目（UTC-04:00）"));
    await expect(args.onChange).toHaveBeenLastCalledWith({
      local: "2026-11-01T01:30",
      occurrence: "earlier",
    });
    await expect(
      canvas.getByRole("radio", { name: "1 回目（UTC-04:00）" }),
    ).toBeChecked();
  },
};

export const NotChosen: Story = {
  args: {
    value: { local: "2026-11-01T01:30", occurrence: null },
    error: {
      invalid: true,
      errors: [{ message: "1 回目と 2 回目のどちらかを選んでください。" }],
    },
  },
};
