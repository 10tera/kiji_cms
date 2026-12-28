import { ImageOffIcon } from "lucide-react";
import { useState } from "react";
import { useMessages } from "@/shared/lib/i18n";
import { messages } from "./messages";

interface ImageThumbnailProps {
  src: string;
  /** 代替テキスト。空なら、決まった名前で読み上げる */
  alt: string;
}

/** 一覧のセルに出す小さな画像。読み込めなければ、同じ大きさの枠にアイコンを出す */
export function ImageThumbnail({ src, alt }: ImageThumbnailProps) {
  const text = useMessages(messages).image;
  // 画像が変わったら読み込みからやり直すように、失敗した画像の URL で覚える
  const [failedSrc, setFailedSrc] = useState<string>();
  // `<img>` の失敗からは、ファイルがないのか、通信やログインが切れたのかは分からない（ADR 0028）
  return failedSrc === src ? (
    <span className="relative grid size-10 place-items-center rounded-md bg-muted text-muted-foreground">
      <ImageOffIcon aria-hidden className="size-5" />
      <span className="sr-only">{text.unavailable}</span>
    </span>
  ) : (
    // 元の大きさの画像を読むので、見えるまで読み込まない（ADR 0028）
    <img
      src={src}
      alt={alt || text.noAlt}
      loading="lazy"
      onError={() => setFailedSrc(src)}
      className="size-10 max-w-none rounded-md bg-muted object-contain"
    />
  );
}
