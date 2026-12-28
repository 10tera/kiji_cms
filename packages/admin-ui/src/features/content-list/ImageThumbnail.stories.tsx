import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { ImageThumbnail } from "./ImageThumbnail";

const wideImage = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="100"><rect width="400" height="100" fill="teal"/></svg>',
)}`;
const broken = "data:image/png;base64,AAAA";

const meta = {
  title: "features/content-list/ImageThumbnail",
  component: ImageThumbnail,
  args: { src: wideImage, alt: "海" },
} satisfies Meta<typeof ImageThumbnail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {
  play: async ({ canvasElement }) => {
    const image = within(canvasElement).getByRole<HTMLImageElement>("img", {
      name: "海",
    });
    await waitFor(() => expect(image.naturalWidth).toBe(400));
    await expect([image.clientWidth, image.clientHeight]).toEqual([40, 40]);
  },
};

export const WithoutAlt: Story = {
  args: { alt: "" },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("img", { name: "選んだ画像" }),
    ).toBeVisible();
  },
};

// 読み込めなければ同じ大きさの枠にし、画像が変わったら読み込み直す
export const Unavailable: Story = {
  args: { src: broken },
  render: function Render(args) {
    const [src, setSrc] = useState(args.src);
    return (
      <>
        <ImageThumbnail {...args} src={src} />
        <button type="button" onClick={() => setSrc(wideImage)}>
          画像を変える
        </button>
      </>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const frame = (await canvas.findByText("画像を表示できません"))
      .parentElement;
    await expect([frame?.clientWidth, frame?.clientHeight]).toEqual([40, 40]);
    await userEvent.click(canvas.getByRole("button", { name: "画像を変える" }));
    await expect(canvas.getByRole("img", { name: "海" })).toBeVisible();
  },
};
