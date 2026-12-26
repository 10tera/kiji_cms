import type { Preview } from "@storybook/react-vite";
// 画面と同じスタイル（Tailwind CSS）をストーリーにも当てる。当てないと、a11y の確認（コントラストなど）が実際の画面と食い違う
import "../src/app/styles.css";

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    a11y: {
      // 違反があればテスト（`pnpm test:ui`）を落とす。直せない事情のある部品だけ、そのストーリーの meta で "todo" に下げ、理由を書く
      test: "error",
    },
  },
};

export default preview;
