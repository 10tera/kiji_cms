import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "./dropdown-menu";

const meta = {
  title: "shared/ui/DropdownMenu",
  component: DropdownMenu,
} satisfies Meta<typeof DropdownMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

function CheckboxMenu() {
  const [checked, setChecked] = useState(false);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" />}>
        表示する列
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuCheckboxItem
          checked={checked}
          onCheckedChange={setChecked}
        >
          スラッグ
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// 続けて選べるように、切り替えても閉じない。Esc で閉じると、開いたボタンに戻る
export const Checkbox: Story = {
  render: () => <CheckboxMenu />,
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", {
      name: "表示する列",
    });
    await userEvent.click(trigger);
    const item = await screen.findByRole("menuitemcheckbox", {
      name: "スラッグ",
    });
    await waitFor(() => expect(item).toBeVisible());
    await expect(item).not.toBeChecked();
    await userEvent.click(item);
    await waitFor(() => expect(item).toBeChecked());
    await expect(item).toBeVisible();

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
