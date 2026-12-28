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
    isRequired: "必須",
    optional: "任意",
    add: {
      open: "フィールドを追加",
      title: "フィールドを追加",
      fixed: "種類と ID は、追加したあとで変えられません。",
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
      optionsHint:
        "1 行に 1 つずつ入力してください。公開中の記事で使っている選択肢は、消すことも書き換えることもできません。下書きだけで使っている選択肢は消せますが、その下書きは、選び直すまで公開できません。",
      versionConflict:
        "ほかの人が先に更新しました。このダイアログを閉じて、最新の内容を確かめてから、編集し直してください。",
      submit: "保存",
      saved: "「{label}」を保存しました",
    },
    /** 必須かどうかと、既定値の欄 */
    required: {
      label: "必須にする",
      hint: "値がない公開中の記事があると、必須にできません。",
      default: "既定値",
      // 既定値は記事に書き込まず、読むときに補う（ADR 0033 の論点 1）
      defaultHint:
        "新しい記事に、最初から入れる値です。値がない公開中の記事では、公開 API がこの値を返すので、変えるとサイトの表示もすぐに変わります。",
      defaultLost:
        "任意にすると、既定値はなくなります。値がない公開中の記事では、公開 API が null を返すようになり、サイトの表示もすぐに変わります。",
      noDefault: "なし",
      choose: "選んでください",
      on: "オン",
      off: "オフ",
      defaultInteger: "整数で入力してください。",
      defaultMin: "最小値（{min}）以上で入力してください。",
      defaultMax: "最大値（{max}）以下で入力してください。",
      defaultNotInOptions: "選択肢にありません。選び直してください。",
      defaultNotChosen: "既定値を選んでください。",
      timeZoneLoading: "タイムゾーンを読み込んでいます…",
      timeZoneFailed:
        "CMS のタイムゾーンを読めないため、既定値を変えられません。このまま保存しても、既定値は変わりません。",
      /** 任意から必須にするとき。既定値を決める機会がないまま必須にしない */
      timeZoneFailedToRequire:
        "CMS のタイムゾーンを読めないため、既定値を入力できません。読み込めるまで、必須にして保存することはできません。",
      timeZoneNotReady:
        "CMS のタイムゾーンを読めていないため、保存しませんでした。読み込めてから、もう一度「保存」を押してください。",
      defaultIncomplete: "日付を最後まで入力するか、空にしてください。",
    },
    /** 公開中の記事と食い違って、保存を断られたとき */
    conflicts: {
      message:
        "公開中の記事 {count} 件が、新しい設定に合わないため、保存しませんでした。記事を直して公開してから、もう一度「保存」を押してください。",
      list: "新しい設定に合わない記事",
      /** 書き換えた選択肢は、保存するまで記事の側で選べない */
      renameOption:
        "選択肢を書き換えるときは、新しい選択肢を足して保存し、記事を直して公開してから、古い選択肢を消してください。",
      limited: "更新が新しい順に、{count} 件だけを表示しています。",
      hasDraft:
        "下書きがあります。公開すると、下書きの内容がすべて公開されます。",
      untitled: "（題名なし）",
      reasons: {
        required: "値がありません",
        max_length: "最大文字数を超えています",
        min: "最小値より小さい値です",
        max: "最大値より大きい値です",
        integer: "整数ではありません",
        options: "選択肢にない値です",
      },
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
