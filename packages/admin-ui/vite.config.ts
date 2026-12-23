import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// 管理画面は SSR のない SPA で、ビルドの出力は静的ファイルだけにする（ADR 0008）。
// 出力は apps/admin-worker が Workers Static Assets で配信する。
export default defineConfig({
  plugins: [
    // react() より前に置く必要がある（ルートのファイルを先に変換するため）
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
  ],
});
