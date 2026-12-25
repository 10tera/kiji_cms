import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import type { RouterContext } from "@/app/router";
import { useMessages } from "@/shared/lib/i18n";
import { Toaster } from "@/shared/ui/sonner";
import { messages } from "./-messages";

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFound,
});

function RootLayout() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border px-6 py-3">
        {/* 製品名は翻訳しないので、文言の辞書に入れない */}
        <p className="font-bold">kiji</p>
      </header>
      <main className="px-6 py-4">
        <Outlet />
      </main>
      {/* どの画面からでも toast() で出せるように、表示の場所はルートのレイアウトに 1 つだけ置く */}
      <Toaster />
    </div>
  );
}

function NotFound() {
  const text = useMessages(messages);
  return <p>{text.notFound}</p>;
}
