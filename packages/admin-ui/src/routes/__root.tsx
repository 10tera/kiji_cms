import {
  createRootRouteWithContext,
  Link,
  Outlet,
} from "@tanstack/react-router";
import type { RouterContext } from "@/app/router";
import { useMessages } from "@/shared/lib/i18n";
import { ErrorScreen } from "@/shared/ui/error-screen";
import { Toaster } from "@/shared/ui/sonner";
import { messages } from "./-messages";

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFound,
  errorComponent: RootError,
});

function RootLayout() {
  const text = useMessages(messages);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex items-center gap-6 border-b border-border px-6 py-3">
        {/* 製品名は翻訳しないので、文言の辞書に入れない */}
        <p className="font-bold">kiji</p>
        <nav aria-label={text.nav.label} className="flex gap-4">
          {/* 今いる画面のリンクには、Router が aria-current="page" を付ける */}
          <Link
            to="/collections"
            className="rounded-sm text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:font-medium aria-[current=page]:underline"
          >
            {text.nav.collections}
          </Link>
          <Link
            to="/media"
            className="rounded-sm text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:font-medium aria-[current=page]:underline"
          >
            {text.nav.media}
          </Link>
          <Link
            to="/settings/api-keys"
            className="rounded-sm text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:font-medium aria-[current=page]:underline"
          >
            {text.nav.apiKeys}
          </Link>
          <Link
            to="/settings"
            // API キーの画面（/settings/api-keys）を、今いる画面として扱わない
            activeOptions={{ exact: true }}
            className="rounded-sm text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:font-medium aria-[current=page]:underline"
          >
            {text.nav.settings}
          </Link>
        </nav>
      </header>
      <main className="px-6 py-4">
        <Outlet />
      </main>
      {/* どの画面からでも toast() で出せるように、表示の場所はルートのレイアウトに 1 つだけ置く */}
      <Toaster />
    </div>
  );
}

/** ヘッダーなど、レイアウトそのものの描画に失敗したとき。ページ全体に出す */
function RootError() {
  return (
    <main className="min-h-screen bg-background px-6 py-4 text-foreground">
      <ErrorScreen />
    </main>
  );
}

function NotFound() {
  const text = useMessages(messages);
  return <p>{text.notFound}</p>;
}
