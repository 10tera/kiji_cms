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
      id: "startsAt",
      label: "開始日時",
      type: "datetime",
      required: false,
      description: "",
    },
  ],
};

const content: ContentDetail = {
  id: "0194a000-0000-7000-8000-0000000000d1",
  slug: "hello",
  locale: "ja",
  status: "draft",
  draft: {
    title: "はじめまして",
    body: null,
    startsAt: "2026-12-24T03:00:00.000Z",
  },
  published: null,
  version: 3,
  createdAt: "2026-12-24T00:00:00.000Z",
  createdBy: "0194a000-0000-7000-8000-0000000000e1",
  updatedAt: "2026-12-24T00:00:00.000Z",
  updatedBy: "0194a000-0000-7000-8000-0000000000e1",
  publishedAt: null,
  revisedAt: null,
};

const imageIds = {
  sea: "0194a000-0000-7000-8000-0000000000f1",
  sky: "0194a000-0000-7000-8000-0000000000f2",
};

const meta = {
  title: "features/content-editor/ContentEditor",
  component: ContentEditor,
  args: {
    collection,
    content,
    timeZone: "Asia/Tokyo",
    error: null,
    onRetry: fn(),
    onSave: fn<(input: SaveContentInput) => Promise<SaveContentResult>>(
      async ({ content: target }) => ({
        saved: { ...content, version: (target?.version ?? 0) + 1 },
      }),
    ),
    onCreated: fn(),
    renderImagePicker: ({ open, onSelect }) =>
      open && (
        <button type="button" onClick={() => onSelect(imageIds.sky)}>
          空の画像
        </button>
      ),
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
    // スラッグは中身と別に変えるので、欄は作るときだけ出す
    await expect(canvas.queryByLabelText("スラッグ")).toBeNull();

    await userEvent.type(body, "本文です");
    await userEvent.click(saveDraft);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith({
        collection: { id: collection.id, name: "blogs" },
        content: { id: content.id, version: 3 },
        slug: undefined,
        data: {
          title: "はじめまして",
          body: "本文です",
          startsAt: "2026-12-24T03:00:00.000Z",
        },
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
        data: { title: "題名", body: "", startsAt: null },
        action: "draft",
      }),
    );
    await waitFor(() =>
      expect(args.onCreated).toHaveBeenCalledExactlyOnceWith(content.id),
    );
  },
};

const typedCollection: CollectionDetail = {
  ...collection,
  fields: [
    {
      id: "price",
      label: "価格",
      type: "number",
      required: false,
      description: "税込み",
      min: 0,
      integer: true,
    },
    {
      id: "day",
      label: "開催日",
      type: "date",
      required: true,
      description: "",
    },
    {
      id: "category",
      label: "分類",
      type: "select",
      required: false,
      description: "",
      options: ["お知らせ", "ブログ"],
    },
    {
      id: "pinned",
      label: "固定する",
      type: "boolean",
      required: true,
      description: "一覧の上に出します",
      default: true,
    },
  ],
};

// 数値・日付・セレクト・真偽値の値を、API に送る形にする
export const OtherTypes: Story = {
  args: { collection: typedCollection, content: "new" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const price = canvas.getByLabelText("価格");
    await expect(price).toHaveAccessibleDescription("税込み 0 以上 整数のみ");
    await userEvent.type(price, "1200");
    await userEvent.type(canvas.getByLabelText("開催日（必須）"), "2026-12-24");
    await userEvent.click(canvas.getByRole("combobox", { name: "分類" }));
    await userEvent.click(
      await screen.findByRole("option", { name: "ブログ" }),
    );
    // 新しく作るときは既定値で始まる
    const pinned = canvas.getByRole("checkbox", { name: "固定する" });
    await expect(pinned).toHaveAccessibleDescription("一覧の上に出します");
    await expect(pinned).toBeChecked();
    await userEvent.click(pinned);
    await userEvent.click(canvas.getByRole("button", { name: "下書きを保存" }));
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          data: {
            price: 1200,
            day: "2026-12-24",
            category: "ブログ",
            pinned: false,
          },
        }),
      ),
    );
  },
};

const dateTimeCollection: CollectionDetail = {
  ...collection,
  fields: collection.fields.filter(({ type }) => type === "datetime"),
};

/** 「下書きを保存」を押し、送った日時を確かめる */
async function saveDateTime(
  canvas: ReturnType<typeof within>,
  onSave: unknown,
  startsAt: string | null,
) {
  await userEvent.click(canvas.getByRole("button", { name: "下書きを保存" }));
  await waitFor(() =>
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ startsAt }),
      }),
    ),
  );
}

// 日時は CMS のタイムゾーンで入力し、UTC で送る
export const DateTime: Story = {
  args: { collection: dateTimeCollection, content: "new" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const startsAt = canvas.getByLabelText("開始日時");
    await expect(startsAt).toHaveValue("");
    await expect(startsAt).toHaveAccessibleDescription(
      "タイムゾーン: Asia/Tokyo",
    );
    await userEvent.type(startsAt, "2026-12-24T12:00");
    await expect(canvas.queryByRole("radiogroup")).toBeNull();
    await saveDateTime(canvas, args.onSave, "2026-12-24T03:00:00.000Z");
  },
};

// 夏時間が終わって 2 回ある時刻は、どちらかを選ぶまで保存しない
export const RepeatedTime: Story = {
  args: {
    collection: dateTimeCollection,
    content: { ...content, draft: { startsAt: null } },
    timeZone: "America/New_York",
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const startsAt = canvas.getByLabelText("開始日時");
    await userEvent.type(startsAt, "2026-11-01T01:30");
    const group = await canvas.findByRole("radiogroup", {
      name: /この時刻は 2 回あります。/,
    });
    const first = canvas.getByRole("radio", { name: "1 回目（UTC-04:00）" });
    const second = canvas.getByRole("radio", { name: "2 回目（UTC-05:00）" });
    await expect(first).not.toBeChecked();
    await expect(second).not.toBeChecked();

    await userEvent.click(canvas.getByRole("button", { name: "下書きを保存" }));
    await waitFor(() =>
      expect(group).toHaveAccessibleDescription(
        "1 回目と 2 回目のどちらかを選んでください。",
      ),
    );
    await expect(args.onSave).not.toHaveBeenCalled();

    await userEvent.click(second);
    await saveDateTime(canvas, args.onSave, "2026-11-01T06:30:00.000Z");
    await waitFor(() => expect(startsAt).not.toBeInvalid());

    // 時刻を変えたら、選び直してもらう
    await userEvent.clear(startsAt);
    await userEvent.type(startsAt, "2026-11-01T01:45");
    await expect(
      await canvas.findByRole("radio", { name: "2 回目（UTC-05:00）" }),
    ).not.toBeChecked();
  },
};

// 保存してある日時を開くと、保存したほうが選ばれている。欄に出していない秒も残る
export const SavedRepeatedTime: Story = {
  args: {
    collection: dateTimeCollection,
    content: { ...content, draft: { startsAt: "2026-11-01T06:30:15.000Z" } },
    timeZone: "America/New_York",
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText("開始日時")).toHaveValue(
      "2026-11-01T01:30",
    );
    await expect(
      canvas.getByRole("radio", { name: "2 回目（UTC-05:00）" }),
    ).toBeChecked();
    await saveDateTime(canvas, args.onSave, "2026-11-01T06:30:15.000Z");
    await userEvent.click(
      canvas.getByRole("radio", { name: "1 回目（UTC-04:00）" }),
    );
    await saveDateTime(canvas, args.onSave, "2026-11-01T05:30:00.000Z");
  },
};

// 夏時間が始まって存在しない時刻は、下書きでも保存しない
export const MissingTime: Story = {
  args: {
    collection: dateTimeCollection,
    content: "new",
    timeZone: "America/New_York",
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const startsAt = canvas.getByLabelText("開始日時");
    await userEvent.type(startsAt, "2026-03-08T02:30");
    await userEvent.click(canvas.getByRole("button", { name: "下書きを保存" }));
    await waitFor(() =>
      expect(startsAt).toHaveAccessibleDescription(/この時刻はありません。/),
    );
    await expect(canvas.queryByRole("radiogroup")).toBeNull();
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

let rejectSave: (error: unknown) => void = () => {};

const imageCollection: CollectionDetail = {
  ...collection,
  fields: [
    {
      id: "hero",
      label: "メイン画像",
      type: "image",
      required: true,
      description: "記事の上に出します",
    },
    {
      id: "thumbnail",
      label: "サムネイル",
      type: "image",
      required: false,
      description: "",
    },
  ],
};

export const Images: Story = {
  args: {
    collection: imageCollection,
    content: {
      ...content,
      draft: { hero: { mediaId: imageIds.sea, alt: "海" }, thumbnail: null },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const hero = within(
      canvas.getByRole("group", { name: "メイン画像（必須）" }),
    );
    await expect(hero.getByRole("img", { name: "海" })).toBeVisible();
    const alt = hero.getByLabelText("代替テキスト");
    await userEvent.type(alt, "と砂浜");
    await expect(alt).toHaveValue("海と砂浜");

    // 違う画像に変えても、代替テキストは残す
    await userEvent.click(hero.getByRole("button", { name: /画像を変える$/ }));
    await userEvent.click(canvas.getByRole("button", { name: "空の画像" }));
    await expect(alt).toHaveValue("海と砂浜");
    await expect(hero.getByRole("img", { name: "海と砂浜" })).toHaveAttribute(
      "src",
      `/api/media/${imageIds.sky}/file`,
    );
    // 空にもできる
    await userEvent.clear(alt);
    await expect(hero.getByRole("img", { name: "選んだ画像" })).toBeVisible();
    await userEvent.type(alt, "空");
    await userEvent.click(canvas.getByRole("button", { name: "下書きを保存" }));
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          data: { hero: { mediaId: imageIds.sky, alt: "空" }, thumbnail: null },
        }),
      ),
    );

    // 必須の画像を外すと、公開できない
    await userEvent.click(hero.getByRole("button", { name: /画像を外す$/ }));
    const select = hero.getByRole("button", {
      name: "「メイン画像（必須）」の画像を選ぶ",
    });
    await expect(select).toHaveFocus();
    await expect(hero.queryByRole("img")).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "公開" }));
    await waitFor(() =>
      expect(select).toHaveAccessibleDescription(
        "記事の上に出します 画像を選んでください。",
      ),
    );
    // 選び直せば、誤りは消える
    await userEvent.click(select);
    await userEvent.click(canvas.getByRole("button", { name: "空の画像" }));
    await waitFor(() =>
      expect(select).toHaveAccessibleDescription("記事の上に出します"),
    );
  },
};

// 選んだあとで画像が消されていたら、どの欄の画像かを伝える
export const ImageGone: Story = {
  args: {
    ...Images.args,
    onSave: fn(async () => {
      throw new ApiError(422, "media_not_found", "x", {
        mediaIds: [imageIds.sea],
      });
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "下書きを保存" }));
    const hero = within(
      canvas.getByRole("group", { name: "メイン画像（必須）" }),
    );
    await expect(await hero.findByRole("alert")).toHaveTextContent(
      "この画像は見つかりませんでした。",
    );
    // 選び直すまでは消えない
    await userEvent.type(hero.getByLabelText("代替テキスト"), "辺");
    await expect(hero.getByRole("alert")).toBeVisible();
    // 必須の欄の誤りで公開が止まっても、残す
    await userEvent.click(canvas.getByRole("button", { name: "公開" }));
    await expect(hero.getByRole("alert")).toBeVisible();
    await expect(
      within(canvas.getByRole("group", { name: "サムネイル" })).queryByRole(
        "alert",
      ),
    ).toBeNull();
  },
};

// 送っている間に選び直した画像には、前の画像がなくなっていたことを出さない
export const ImageGoneAfterChange: Story = {
  args: {
    ...ImageGone.args,
    onSave: fn(
      () =>
        new Promise<SaveContentResult>((_resolve, reject) => {
          rejectSave = reject;
        }),
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const hero = within(
      canvas.getByRole("group", { name: "メイン画像（必須）" }),
    );
    const save = canvas.getByRole("button", { name: "下書きを保存" });
    await userEvent.click(save);
    await waitFor(() => expect(save).toBeDisabled());
    await userEvent.click(hero.getByRole("button", { name: /画像を変える$/ }));
    await userEvent.click(canvas.getByRole("button", { name: "空の画像" }));
    rejectSave(
      new ApiError(422, "media_not_found", "x", { mediaIds: [imageIds.sea] }),
    );
    await expect(
      await canvas.findByText(/^選んだ画像が見つかりませんでした。/),
    ).toBeVisible();
    await expect(hero.queryByRole("alert")).toBeNull();
  },
};

// 値は空に戻せる。今の選択肢にない値は、それと分かるように見せる
export const ClearValues: Story = {
  args: {
    collection: typedCollection,
    content: {
      ...content,
      draft: {
        price: 100,
        day: "2026-12-24",
        category: "廃止した分類",
        pinned: null,
      },
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const category = canvas.getByRole("combobox", { name: "分類" });
    await expect(category).toHaveTextContent(
      "廃止した分類（今の選択肢にありません）",
    );
    await userEvent.click(category);
    await userEvent.click(
      await screen.findByRole("option", { name: "（選択なし）" }),
    );
    await userEvent.clear(canvas.getByLabelText("価格"));
    await userEvent.clear(canvas.getByLabelText("開催日（必須）"));
    // 必須の真偽値に値がなければ、公開 API が返している既定値で始める
    await expect(
      canvas.getByRole("checkbox", { name: "固定する" }),
    ).toBeChecked();
    await userEvent.click(canvas.getByRole("button", { name: "下書きを保存" }));
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          data: { price: null, day: "", category: "", pinned: true },
        }),
      ),
    );
  },
};

// 任意の真偽値は、値がない状態から始まり、選んだあとでも戻せる（ADR 0027）
export const OptionalBoolean: Story = {
  args: {
    collection: {
      ...collection,
      fields: [
        {
          id: "featured",
          label: "おすすめ",
          type: "boolean",
          required: false,
          description: "",
        },
      ],
    },
    content: "new",
    // 作り終えると入力できなくなるので、続けて何度も保存できるように失敗させる
    onSave: fn(() => Promise.reject(new ApiError(500, "internal_error", "x"))),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const featured = canvas.getByRole("combobox", { name: "おすすめ" });
    const saveDraft = canvas.getByRole("button", { name: "下書きを保存" });
    const choose = async (name: string) => {
      await userEvent.click(featured);
      await userEvent.click(await screen.findByRole("option", { name }));
      await expect(featured).toHaveTextContent(name);
      // 閉じる途中の一覧が残っていると、次に開けない
      await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    };
    const saveAndExpect = async (value: boolean | null) => {
      await waitFor(() => expect(saveDraft).toBeEnabled());
      await userEvent.click(saveDraft);
      await waitFor(() =>
        expect(args.onSave).toHaveBeenLastCalledWith(
          expect.objectContaining({ data: { featured: value } }),
        ),
      );
    };
    await expect(featured).toHaveTextContent("未設定");
    await saveAndExpect(null);
    await choose("オフ");
    await saveAndExpect(false);
    await choose("オン");
    await saveAndExpect(true);
    await choose("未設定");
    await saveAndExpect(null);
  },
};

// 数として読めない入力は、下書きでも保存できない。範囲や整数は公開するときだけ確かめる
export const InvalidNumber: Story = {
  args: { collection: typedCollection, content: "new" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const price = canvas.getByLabelText("価格");
    const saveDraft = canvas.getByRole("button", { name: "下書きを保存" });
    await userEvent.type(price, "千円");
    await userEvent.click(saveDraft);
    await waitFor(() =>
      expect(price).toHaveAccessibleDescription(/数で入力してください。/),
    );
    await expect(args.onSave).not.toHaveBeenCalled();

    await userEvent.clear(price);
    await userEvent.type(price, "-1");
    await userEvent.click(canvas.getByRole("button", { name: "公開" }));
    await waitFor(() =>
      expect(price).toHaveAccessibleDescription(/0 以上で入力してください。/),
    );
    await expect(canvas.getByLabelText("開催日（必須）")).toBeInvalid();
    await expect(args.onSave).not.toHaveBeenCalled();

    await userEvent.click(saveDraft);
    await waitFor(() => expect(args.onSave).toHaveBeenCalledOnce());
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

// 必須の日時が空なら、公開できない理由を欄に出す
export const RequiredDateTime: Story = {
  args: {
    collection: {
      ...collection,
      fields: collection.fields.map((field) =>
        // 必須の真偽値には既定値が要る。ここでは使わない
        field.type === "boolean" ? field : { ...field, required: true },
      ),
    },
    content: { ...content, draft: { title: "題", body: "文", startsAt: null } },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "公開" }));
    await waitFor(() =>
      expect(
        canvas.getByLabelText("開始日時（必須）"),
      ).toHaveAccessibleDescription(
        "タイムゾーン: Asia/Tokyo 入力してください。",
      ),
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

// タイムゾーンを読めなければ、日時のフィールドがある記事は開かない
export const TimeZoneFailed: Story = {
  args: {
    timeZone: undefined,
    error: new ApiError(500, "internal_error", "x"),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "問題が起きました。",
    );
    await expect(canvas.queryByLabelText("開始日時")).toBeNull();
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

// オブジェクト形式には一覧がないので、コレクションを開いて確かめてもらう。すでに作られていたら、入力を控えてもらう
export const ObjectCreateFailed: Story = {
  args: { collection: { ...collection, kind: "object" }, content: "new" },
  play: async ({ canvasElement, args }) => {
    const { canvas, title, saveDraft } = getForm(canvasElement);
    await userEvent.type(title, "題名");
    mocked(args.onSave).mockRejectedValueOnce(
      new NetworkError(new TypeError("Failed to fetch")),
    );
    await userEvent.click(saveDraft);
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "別のタブでこのコレクションを開き、作られていないかを確かめてから",
    );
    mocked(args.onSave).mockRejectedValueOnce(
      new ApiError(409, "content_exists", "x"),
    );
    await userEvent.click(saveDraft);
    await waitFor(() =>
      expect(canvas.getByRole("alert")).toHaveTextContent(
        "すでに作られています。入力した内容を控えてから、ページを読み込み直してください。",
      ),
    );
    await expect(title).toHaveValue("題名");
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

// ログインが切れていても、入力を残して案内し、そのまま保存し直せる（ADR 0030）
export const LoginExpired: Story = {
  play: async ({ canvasElement, args }) => {
    mocked(args.onSave).mockRejectedValueOnce(
      new ApiError(401, "unauthenticated", "x"),
    );
    const { canvas, body, saveDraft } = getForm(canvasElement);
    await userEvent.type(body, "本文です");
    await userEvent.click(saveDraft);
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "別のタブで管理画面を開いてログインし直してから、もう一度保存してください。",
    );
    await expect(body).toHaveValue("本文です");
    await userEvent.click(saveDraft);
    await waitFor(() => expect(canvas.queryByRole("alert")).toBeNull());
    await expect(args.onSave).toHaveBeenCalledTimes(2);
  },
};

const published: ContentDetail = {
  ...content,
  status: "published",
  draft: null,
  published: { title: "はじめまして", body: null, startsAt: null },
  publishedAt: "2026-12-24T00:00:00.000Z",
  revisedAt: "2026-12-24T00:00:00.000Z",
};

const actions = {
  onUnpublish: fn(async () => ({
    ...content,
    draft: published.published,
    version: 4,
  })),
  // ほかの人が先に保存していて、新しい版が返ったことにする
  onChangeSlug: fn(async ({ slug }: { slug: string }) => ({
    ...published,
    slug,
    version: 9,
  })),
  onDelete: fn(async () => {}),
  onDeleted: fn(),
};

async function openAction(canvasElement: HTMLElement, name: string) {
  await userEvent.click(within(canvasElement).getByRole("button", { name }));
  const dialog = await screen.findByRole("alertdialog");
  await waitFor(() => expect(dialog).toBeVisible());
  return dialog;
}

// 非公開にしても入力は残り、続けて新しい版で保存できる
export const Unpublish: Story = {
  args: { content: published, actions },
  play: async ({ canvasElement, args }) => {
    const { canvas, body, saveDraft } = getForm(canvasElement);
    await userEvent.type(body, "書きかけ");
    const dialog = await openAction(canvasElement, "非公開にする");
    await expect(dialog).toHaveAccessibleDescription(
      /公開中の内容は下書きとして残る/,
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "非公開にする" }),
    );
    await waitFor(() =>
      expect(args.actions?.onUnpublish).toHaveBeenCalledExactlyOnceWith({
        collectionName: "blogs",
        id: content.id,
        version: 3,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(canvas.getByText("下書き")).toBeVisible();
    await expect(
      canvas.queryByRole("button", { name: "非公開にする" }),
    ).toBeNull();
    await expect(body).toHaveValue("書きかけ");

    await userEvent.click(saveDraft);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ content: { id: content.id, version: 4 } }),
      ),
    );
  },
};

// 編集中の下書きがあると、公開中の中身は失われる
export const UnpublishWithDraft: Story = {
  args: {
    content: {
      ...published,
      status: "published_with_draft",
      draft: content.draft,
    },
    actions,
  },
  play: async ({ canvasElement }) => {
    await expect(
      await openAction(canvasElement, "非公開にする"),
    ).toHaveAccessibleDescription(/公開中の内容は失われ、元に戻せません。/);
  },
};

export const UnpublishConflict: Story = {
  args: { content: published, actions },
  play: async ({ canvasElement }) => {
    mocked(actions.onUnpublish).mockRejectedValueOnce(
      new ApiError(409, "version_conflict", "x"),
    );
    const dialog = await openAction(canvasElement, "非公開にする");
    await userEvent.click(
      within(dialog).getByRole("button", { name: "非公開にする" }),
    );
    await expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "開いたあとで更新されていたため、非公開にしませんでした。",
    );
  },
};

// ログインが切れていても、入力を残して案内し、そのままやり直せる（ADR 0030）
export const UnpublishLoginExpired: Story = {
  args: { content: published, actions },
  play: async ({ canvasElement, args }) => {
    mocked(actions.onUnpublish).mockRejectedValueOnce(
      new ApiError(401, "unauthenticated", "x"),
    );
    const { body } = getForm(canvasElement);
    await userEvent.type(body, "書きかけ");
    const dialog = await openAction(canvasElement, "非公開にする");
    const submit = within(dialog).getByRole("button", { name: "非公開にする" });
    await userEvent.click(submit);
    await expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "ログインが切れたため、実行しませんでした。",
    );
    await userEvent.click(submit);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(args.actions?.onUnpublish).toHaveBeenCalledTimes(2);
    await expect(body).toHaveValue("書きかけ");
  },
};

// スラッグだけがすぐに変わる。入力は残り、版は開いたときのまま（ほかの人の更新を上書きしない）
export const ChangeSlug: Story = {
  args: { content: published, actions },
  play: async ({ canvasElement, args }) => {
    const { canvas, body, saveDraft } = getForm(canvasElement);
    await userEvent.type(body, "書きかけ");
    await userEvent.click(
      canvas.getByRole("button", { name: "スラッグを変更" }),
    );
    const dialog = within(await screen.findByRole("dialog"));
    const slug = dialog.getByLabelText("スラッグ");
    await userEvent.clear(slug);
    await userEvent.type(slug, "renamed");
    await userEvent.click(dialog.getByRole("button", { name: "変更する" }));
    await waitFor(() =>
      expect(args.actions?.onChangeSlug).toHaveBeenCalledExactlyOnceWith({
        collectionName: "blogs",
        id: content.id,
        slug: "renamed",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await expect(canvas.getByText("renamed")).toBeVisible();
    await expect(args.onSave).not.toHaveBeenCalled();
    await expect(body).toHaveValue("書きかけ");

    await userEvent.click(saveDraft);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ content: { id: content.id, version: 3 } }),
      ),
    );
  },
};

export const Delete: Story = {
  args: { content: published, actions },
  play: async ({ canvasElement, args }) => {
    const dialog = await openAction(canvasElement, "削除");
    await expect(dialog).toHaveAccessibleDescription(
      /サイトからも消えます。元に戻せません。/,
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "削除する" }),
    );
    await waitFor(() => expect(args.actions?.onDeleted).toHaveBeenCalledOnce());
    await expect(args.actions?.onDelete).toHaveBeenCalledExactlyOnceWith({
      collectionName: "blogs",
      id: content.id,
    });
  },
};

// 公開していなければ、非公開のボタンは出さない。開いたあとで公開されていた場合のことは伝える
export const DeleteDraftNotFound: Story = {
  args: { actions },
  play: async ({ canvasElement, args }) => {
    mocked(actions.onDelete).mockRejectedValueOnce(
      new ApiError(404, "not_found", "x"),
    );
    await expect(
      within(canvasElement).queryByRole("button", { name: "非公開にする" }),
    ).toBeNull();
    const dialog = await openAction(canvasElement, "削除");
    await expect(dialog).toHaveAccessibleDescription(
      /下書きを完全に削除します。元に戻せません。開いたあとで公開されていた場合は/,
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "削除する" }),
    );
    await expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "すでに削除されたか",
    );
    await expect(args.actions?.onDeleted).not.toHaveBeenCalled();
  },
};
