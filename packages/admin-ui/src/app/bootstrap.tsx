import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createQueryClient } from "./query-client";
import { createAppRouter } from "./router";

// 管理画面の本体を描画する。main.tsx が Temporal を使える状態にしてから動的に import するので、
// このファイルから静的に import されるモジュールは、トップレベルでも Temporal を使える（ADR 0005）
export function bootstrap(root: HTMLElement) {
  const queryClient = createQueryClient();
  const router = createAppRouter({ queryClient });

  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
}
