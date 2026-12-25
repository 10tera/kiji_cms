import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useMessages } from "@/shared/lib/i18n";
import { messages } from "./messages";

// shadcn/ui の CLI の出力は next-themes の useTheme() でテーマを決めるが、管理画面は今はライトだけ
// なので（ADR 0022）、next-themes は入れずにライトに固定する。ダークモードを入れるときに見直す
const Toaster = ({ ...props }: ToasterProps) => {
  const text = useMessages(messages);
  return (
    <Sonner
      theme="light"
      // Sonner の既定の読み上げ文言は英語（Notifications・Close toast）なので、管理画面の文言に置き換える
      containerAriaLabel={text.toast.region}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- React の CSSProperties は CSS 変数（--*）のキーを受け付けない。Sonner が自分の要素に付ける変数より優先させるため、インラインのスタイルで渡す
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as CSSProperties
      }
      toastOptions={{
        closeButtonAriaLabel: text.toast.close,
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
