import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import type { RouterContext } from "@/app/router";

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFound,
});

// UI 文言は i18n の仕組みを入れるまで日本語で直接書く（AGENTS.md のコーディング規約）
function RootLayout() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border px-6 py-3">
        <p className="font-bold">kiji</p>
      </header>
      <main className="px-6 py-4">
        <Outlet />
      </main>
    </div>
  );
}

function NotFound() {
  return <p>ページが見つかりません</p>;
}
