import { defineMessages } from "@/shared/lib/i18n";

export const messages = defineMessages({
  ja: {
    /** コレクションが取れるまでの見出し */
    title: "フィールド",
    titleOf: "「{label}」のフィールド",
    /** 表の説明（読み上げ用） */
    caption: "フィールドの一覧",
    columns: {
      label: "表示名",
      id: "ID",
      type: "種類",
      required: "必須",
      actions: "操作",
    },
    types: {
      text: "テキスト",
      textarea: "テキストエリア",
      number: "数値",
      date: "日付",
      datetime: "日時",
      select: "セレクト",
      boolean: "真偽値",
      image: "画像",
    },
    required: "必須",
    optional: "任意",
    add: {
      open: "フィールドを追加",
      title: "フィールドを追加",
      // 設定を変えられるようにしたら、この案内も直す（TODO.md のフィールドのサブタスク 5）
      fixed:
        "種類と ID は、追加したあとで変えられません。最大文字数などの設定も、今はまだ変えられません。選択肢は、あとから足すことだけできます。",
      idHint:
        "公開 API の項目の名前になります。英字で始め、英字・数字・「_」だけを使えます。",
      idPattern: "英字で始め、英字・数字・「_」だけで入力してください。",
      idReserved: "この ID は使えません。別の ID を入力してください。",
      idTaken: "この ID はすでに使われています。",
      idRetired:
        "前に削除したフィールドの ID なので使えません。別の ID を入力してください。",
      maxLength: "最大文字数",
      maxLengthInvalid: "1 以上の整数で入力してください。",
      limitHint: "空にすると、制限しません。",
      integer: "整数だけにする",
      min: "最小値",
      max: "最大値",
      numberInvalid: "数で入力してください。",
      numberTooLarge: "桁が多すぎます。",
      integerInvalid: "整数だけにするときは、整数で入力してください。",
      rangeInvalid: "最小値以上の数で入力してください。",
      options: "選択肢",
      optionsHint: "1 行に 1 つずつ入力してください。",
      optionsRequired: "選択肢を 1 つ以上入力してください。",
      optionsDuplicated: "同じ選択肢があります。",
      optionsTooMany: "選択肢は {max} 個までです。",
      optionTooLong: "選択肢は 1 つ {max} 文字以内で入力してください。",
      default: "新しいコンテンツでは、はじめからオンにする",
      tooMany: "フィールドは {max} 個までです。",
      versionConflict:
        "ほかの人が先に更新したため、追加しませんでした。入力はそのままなので、もう一度「追加」を押してください。",
      submit: "追加",
      added: "「{label}」を追加しました",
    },
    edit: {
      open: "編集",
      /** 同じ文言のボタンが並ぶので、どのフィールドのボタンかを読み上げで伝える */
      openLabel: "「{label}」を編集",
      title: "フィールドを編集",
      fixed: "ID は {id}、種類は{type}です。ID と種類は変えられません。",
      labelHint: "入力画面に表示する名前です。",
      description: "説明文",
      descriptionHint: "入力欄の下に表示します。空でもかまいません。",
      options: "今の選択肢",
      newOptions: "追加する選択肢",
      newOptionsHint:
        "1 行に 1 つずつ入力すると、最後に足します。足した選択肢は、今はまだ変えたり消したりできません。",
      versionConflict:
        "ほかの人が先に更新しました。このダイアログを閉じて、最新の内容を確かめてから、編集し直してください。",
      submit: "保存",
      saved: "「{label}」を保存しました",
    },
    move: {
      up: "「{label}」を上へ移動",
      down: "「{label}」を下へ移動",
      /** 読み上げ用 */
      moved: "「{label}」を {count} 件中 {position} 番目に移動しました",
      versionConflict:
        "ほかの人が先に更新したため、移動しませんでした。最新の並びを確かめてから、もう一度移動してください。",
    },
    delete: {
      open: "削除",
      openLabel: "「{label}」を削除",
      title: "「{label}」を削除しますか？",
      // 記事の中には値が残るので、「値が消える」とは書かない
      description:
        "このフィールド（ID: {id}）は、公開 API と管理画面に出なくなります。元に戻せません。同じ ID のフィールドを作り直すこともできません。",
      versionConflict:
        "ほかの人が先に更新したため、削除しませんでした。削除してよければ、もう一度「削除する」を押してください。",
      // 応答が届かなかっただけで、自分の削除が通っていたこともあるので、誰が消したかは書かない
      alreadyDeleted:
        "このフィールドは、すでに削除されています。このダイアログを閉じてください。",
      submit: "削除する",
      deleted: "「{label}」を削除しました",
    },
    cancel: "キャンセル",
    empty: "フィールドはまだありません",
    loading: "読み込んでいます…",
    /** 名前で引くので、ほかの人が名前を変えたあとも「見つからない」になる */
    notFound:
      "コレクションが見つかりませんでした。名前が変わったか、削除された可能性があります。",
    retry: "もう一度読み込む",
  },
});
