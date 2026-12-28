import { resolve } from "node:path";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// 管理画面は SSR のない SPA で、ビルドの出力は静的ファイルだけにする（ADR 0008）。
// 出力は apps/admin-worker が Workers Static Assets で配信する。
// 開発時は apps/admin-worker の vite.config.ts がこの設定を読み込み、Worker と一緒に動かす。
// そのとき作業ディレクトリが apps/admin-worker になるので、パスはこのファイルからの絶対パスで書く
export default defineConfig({
  root: import.meta.dirname,
  // tsconfig.json の paths（`@/` → src）を使う
  resolve: { tsconfigPaths: true },
  plugins: [
    // react() より前に置く必要がある（ルートのファイルを先に変換するため）
    tanstackRouter({
      target: "react",
      // 画面ごとに分けると、オフラインでまだ開いていない画面に移ったときにファイルを取れず、ルーターがページごと読み込み直して
      // ブラウザのエラーページになる。最初に全部読み込む
      autoCodeSplitting: false,
      routesDirectory: resolve(import.meta.dirname, "src/routes"),
      generatedRouteTree: resolve(
        import.meta.dirname,
        "src/app/routeTree.gen.ts",
      ),
    }),
    react(),
    // React Compiler（ADR 0002）。メモ化をコンパイラに任せ、手作業の useMemo・useCallback は原則書かない
    babel({ presets: [reactCompilerPreset()] }),
    // Tailwind CSS v4（ADR 0002）。src/app/styles.css の `@import "tailwindcss"` から、使っているクラスの CSS だけを作る
    tailwindcss(),
  ],
});
