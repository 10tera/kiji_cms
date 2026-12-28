import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { useMessages } from "@/shared/lib/i18n";
import { messages } from "./messages";

const subscribe = (onChange: () => void) => onlineManager.subscribe(onChange);
const isOnline = () => onlineManager.isOnline();

/**
 * まだ何も取れていないときの表示。オフラインの間は、TanStack Query が取得を始めず（やり直しもせず）につながるのを待つので、
 * 読み込み中に見せずにそう伝える。待つかどうかの判断とずれないように、同じ onlineManager を見る
 */
export function LoadingMessage() {
  const text = useMessages(messages).loading;
  const online = useSyncExternalStore(subscribe, isOnline);
  return (
    <output className="text-muted-foreground">
      {online ? text.loading : text.offline}
    </output>
  );
}
