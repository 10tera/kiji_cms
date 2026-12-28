import { useMessages } from "@/shared/lib/i18n";
import { Button } from "./button";
import { messages } from "./messages";

/**
 * 描画の途中で想定外の例外が起きたときに、画面の中身の代わりに出す。例外の内容は、編集者には伝わらないので出さない
 * （React が console.error に残す）
 */
export function ErrorScreen() {
  const text = useMessages(messages).errorScreen;
  return (
    <div role="alert" className="grid justify-items-start gap-3">
      <h1 className="text-xl font-bold">{text.title}</h1>
      <p>{text.description}</p>
      {/* 同じデータで描き直しても、また失敗することが多いので、ページごと読み込み直す */}
      <Button variant="outline" onClick={() => window.location.reload()}>
        {text.reload}
      </Button>
    </div>
  );
}
