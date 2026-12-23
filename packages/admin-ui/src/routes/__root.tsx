import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import type { RouterContext } from "../router";

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFound,
});

// UI 文言は i18n の仕組みを入れるまで日本語で直接書く（AGENTS.md のコーディング規約）
function RootLayout() {
  return (
    <div>
      <header>
        <p>kiji</p>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  );
}

function NotFound() {
  return <p>ページが見つかりません</p>;
}
