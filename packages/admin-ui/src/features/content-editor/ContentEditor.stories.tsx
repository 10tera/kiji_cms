import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import {
  expect,
  fn,
  mocked,
  screen,
  userEvent,
  waitFor,
  within,
} from "storybook/test";
import type { CollectionDetail } from "@/data/collections";
import type { ContentDetail } from "@/data/contents";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { Toaster } from "@/shared/ui/sonner";
import { ContentEditor } from "./ContentEditor";
import type { SaveContentInput, SaveContentResult } from "./save-content";

const collection: CollectionDetail = {
  id: "0194a000-0000-7000-8000-0000000000c1",
  name: "blogs",
  label: "ブログ",
  kind: "list",
  version: 1,
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
  retiredFieldIds: [],
  fields: [
    {
      id: "title",
      label: "タイトル",
      type: "text",
      required: true,
      description: "",
      maxLength: 10,
    },
    {
      id: "body",
      label: "本文",
      type: "textarea",
      required: false,
      description: "記事の中身",
    },
    {
      id: "price",
      label: "価格",
      type: "number",
      required: false,
      description: "",
      integer: true,
    },
  ],
};

const content: ContentDetail = {
  id: "0194a000-0000-7000-8000-0000000000d1",
  slug: "hello",
  locale: "ja",
  status: "draft",
  draft: { title: "はじめまして", body: null, price: 100 },
  published: null,
  version: 3,
  createdAt: "2026-12-24T00:00:00.000Z",
  createdBy: "0194a000-0000-7000-8000-0000000000e1",
  updatedAt: "2026-12-24T00:00:00.000Z",
  updatedBy: "0194a000-0000-7000-8000-0000000000e1",
  publishedAt: null,
  revisedAt: null,
};

const meta = {
  title: "features/content-editor/ContentEditor",
  component: ContentEditor,
  args: {
    collection,
    content,
    error: null,
    onRetry: fn(),
    onSave: fn<(input: SaveContentInput) => Promise<SaveContentResult>>(
      async ({ content: target }) => ({
        saved: { ...content, version: (target?.version ?? 0) + 1 },
      }),
    ),
    onCreated: fn(),
  },
  render: (args) => (
    <>
      <ContentEditor {...args} />
      <Toaster />
    </>
  ),
} satisfies Meta<typeof ContentEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

function getForm(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  return {
    canvas,
    title: canvas.getByLabelText("タイトル（必須）"),
    body: canvas.getByLabelText("本文"),
    saveDraft: canvas.getByRole("button", { name: "下書きを保存" }),
    publish: canvas.getByRole("button", { name: "公開" }),
  };
}

export const Edit: Story = {
  play: async ({ canvasElement, args }) => {
    const { canvas, title, body, saveDraft } = getForm(canvasElement);
    await expect(title).toHaveValue("はじめまして");
    await expect(canvas.getByText("hello")).toBeVisible();
    await expect(canvas.getByText("下書き")).toBeVisible();
    // スラッグは作るときだけ指定できる
    await expect(canvas.queryByLabelText("スラッグ")).toBeNull();

    await userEvent.type(body, "本文です");
    await userEvent.click(saveDraft);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith({
        collection: { id: collection.id, name: "blogs" },
        content: { id: content.id, version: 3 },
        slug: undefined,
        // 入力欄のない「価格」の値も、消えないように送る
        data: { title: "はじめまして", body: "本文です", price: 100 },
        action: "draft",
      }),
    );
    await expect(
      await screen.findByText("下書きを保存しました"),
    ).toBeInTheDocument();

    // 続けて保存するときは、保存したあとの版を送る
    await waitFor(() => expect(saveDraft).toBeEnabled());
    await userEvent.click(saveDraft);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenLastCalledWith(
        expect.objectContaining({ content: { id: content.id, version: 4 } }),
      ),
    );
    await expect(args.onCreated).not.toHaveBeenCalled();
  },
};

export const Create: Story = {
  args: { content: "new" },
  play: async ({ canvasElement, args }) => {
    const { canvas, title, saveDraft } = getForm(canvasElement);
    const slug = canvas.getByLabelText("スラッグ");
    await userEvent.type(slug, "Hello");
    await waitFor(() =>
      expect(slug).toHaveAccessibleDescription(
        /英小文字・数字・「-」・「_」だけで入力してください。/,
      ),
    );
    await userEvent.clear(slug);
    await userEvent.type(slug, "hello");
    await userEvent.type(title, "題名");
    await userEvent.click(saveDraft);

    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith({
        collection: { id: collection.id, name: "blogs" },
        content: undefined,
        slug: "hello",
        data: { title: "題名", body: "" },
        action: "draft",
      }),
    );
    await waitFor(() =>
      expect(args.onCreated).toHaveBeenCalledExactlyOnceWith(content.id),
    );
  },
};

// 必須と文字数は、公開するときだけ確かめる。誤りが出たあとも、下書きは保存できる
export const PublishInvalid: Story = {
  play: async ({ canvasElement, args }) => {
    const { title, saveDraft, publish } = getForm(canvasElement);
    await userEvent.clear(title);
    await userEvent.click(publish);
    await waitFor(() =>
      expect(title).toHaveAccessibleDescription(/入力してください。/),
    );
    await userEvent.type(title, "とても長いタイトルです");
    await userEvent.click(publish);
    await waitFor(() =>
      expect(title).toHaveAccessibleDescription(
        /10 文字以内で入力してください。/,
      ),
    );
    await expect(args.onSave).not.toHaveBeenCalled();

    await userEvent.click(saveDraft);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ action: "draft" }),
      ),
    );
    await waitFor(() => expect(title).not.toBeInvalid());
  },
};

export const Publish: Story = {
  play: async ({ canvasElement, args }) => {
    mocked(args.onSave).mockResolvedValueOnce({
      saved: { ...content, status: "published", version: 4 },
    });
    const { canvas, publish } = getForm(canvasElement);
    await userEvent.click(publish);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ action: "publish" }),
      ),
    );
    await expect(await canvas.findByText("公開中")).toBeVisible();
    await expect(await screen.findByText("公開しました")).toBeInTheDocument();
  },
};

// 入力欄がまだない種類が必須なら、公開できない理由を伝える
export const RequiredUnsupported: Story = {
  args: {
    collection: {
      ...collection,
      fields: collection.fields.map((field) =>
        // 必須の真偽値には既定値が要る。ここでは使わない
        field.type === "boolean" ? field : { ...field, required: true },
      ),
    },
    content: { ...content, draft: { title: "題", body: "文", price: null } },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "公開" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "「価格」は、まだ入力できないため、公開できません。",
    );
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

// 作成だけが済んで公開に失敗したら、作ったものの画面に移り、理由は閉じるまで出しておく
export const CreatedButNotPublished: Story = {
  args: { content: "new" },
  play: async ({ canvasElement, args }) => {
    mocked(args.onSave).mockResolvedValueOnce({
      saved: { ...content, version: 1 },
      publishError: new NetworkError(new TypeError("Failed to fetch")),
    });
    const { title, publish } = getForm(canvasElement);
    await userEvent.type(title, "題名");
    await userEvent.click(publish);
    await expect(
      await screen.findByText(
        /下書きとして保存しましたが、公開できませんでした。通信できませんでした。/,
      ),
    ).toBeInTheDocument();
    await expect(args.onCreated).toHaveBeenCalledExactlyOnceWith(content.id);
  },
};

// 失敗しても、入力は残す
export const VersionConflict: Story = {
  play: async ({ canvasElement, args }) => {
    mocked(args.onSave).mockRejectedValueOnce(
      new ApiError(409, "version_conflict", "x"),
    );
    const { canvas, body, saveDraft } = getForm(canvasElement);
    await userEvent.type(body, "本文です");
    await userEvent.click(saveDraft);
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "開いたあとで更新されていたため、保存しませんでした。",
    );
    await expect(body).toHaveValue("本文です");
  },
};

let finish: () => void = () => {};

// 送っている間は、どちらのボタンも押せない
export const Submitting: Story = {
  args: {
    onSave: fn(
      () =>
        new Promise<SaveContentResult>((resolve) => {
          finish = () => resolve({ saved: content });
        }),
    ),
  },
  play: async ({ canvasElement }) => {
    const { saveDraft, publish } = getForm(canvasElement);
    await userEvent.click(saveDraft);
    await waitFor(() => expect(saveDraft).toBeDisabled());
    await expect(publish).toBeDisabled();
    finish();
    await waitFor(() => expect(publish).toBeEnabled());
  },
};

export const Loading: Story = {
  args: { content: undefined },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText("読み込んでいます…"),
    ).toBeVisible();
  },
};

export const LoadFailed: Story = {
  args: {
    content: undefined,
    error: new ApiError(404, "not_found", "x"),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "見つかりませんでした。",
    );
    await userEvent.click(
      canvas.getByRole("button", { name: "もう一度読み込む" }),
    );
    await expect(args.onRetry).toHaveBeenCalledOnce();
  },
};

// 送っている間にほかの画面へ移ったら、作り終えても引き戻さない
export const LeaveWhileCreating: Story = {
  args: {
    content: "new",
    onSave: fn(
      () =>
        new Promise<SaveContentResult>((resolve) => {
          finish = () =>
            resolve({
              saved: content,
              // トーストはストーリーの間で共有されるので、ほかと重ならない文言で終わりを待つ
              publishError: new ApiError(403, "forbidden", "x"),
            });
        }),
    ),
  },
  render: function Render(args) {
    const [open, setOpen] = useState(true);
    return (
      <>
        <button type="button" onClick={() => setOpen(false)}>
          離れる
        </button>
        {open && <ContentEditor {...args} />}
        <Toaster />
      </>
    );
  },
  play: async ({ canvasElement, args }) => {
    const { canvas, title, publish } = getForm(canvasElement);
    await userEvent.type(title, "題名");
    await userEvent.click(publish);
    await waitFor(() => expect(args.onSave).toHaveBeenCalledOnce());
    await userEvent.click(canvas.getByRole("button", { name: "離れる" }));
    finish();
    await expect(
      await screen.findByText(/この操作をする権限がありません。/),
    ).toBeInTheDocument();
    await expect(args.onCreated).not.toHaveBeenCalled();
  },
};

// 開いている間に取り直されても、中身も版も差し替えない（版だけ、または中身だけが新しくなると食い違う）
export const Refetched: Story = {
  render: function Render(args) {
    const [current, setCurrent] = useState(content);
    return (
      <>
        <button
          type="button"
          onClick={() =>
            setCurrent({ ...content, version: 9, draft: { title: "別の題名" } })
          }
        >
          取り直す
        </button>
        <ContentEditor {...args} content={current} />
      </>
    );
  },
  play: async ({ canvasElement, args }) => {
    const { canvas, title, saveDraft } = getForm(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "取り直す" }));
    await expect(title).toHaveValue("はじめまして");
    await userEvent.click(saveDraft);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ content: { id: content.id, version: 3 } }),
      ),
    );
  },
};

// 保存はボタンだけで行い、入力の途中の Enter では何も送らない
export const EnterDoesNotSave: Story = {
  args: { content: "new" },
  play: async ({ canvasElement, args }) => {
    const { title, saveDraft } = getForm(canvasElement);
    await userEvent.type(title, "題名{Enter}");
    await expect(args.onSave).not.toHaveBeenCalled();
    await userEvent.click(saveDraft);
    await waitFor(() => expect(args.onSave).toHaveBeenCalledOnce());
  },
};

// 作成の応答が届かなかったときは、できているかもしれないことを伝える
export const CreateUnconfirmed: Story = {
  args: { content: "new" },
  play: async ({ canvasElement, args }) => {
    mocked(args.onSave).mockRejectedValueOnce(
      new NetworkError(new TypeError("Failed to fetch")),
    );
    const { canvas, title, saveDraft } = getForm(canvasElement);
    await userEvent.type(title, "題名");
    await userEvent.click(saveDraft);
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "保存できたかを確かめられませんでした。",
    );
    await expect(title).toHaveValue("題名");
  },
};
