import { ensureTemporal } from "@/shared/infrastructure/temporal";
import { messagesFor } from "@/shared/lib/i18n";
import { messages } from "./messages";
import "./styles.css";

// 管理画面の入口。ここでは Temporal の用意だけをして、本体（bootstrap.tsx）はそのあとで動的に import する。
// ESM では静的 import が本体より先に評価されるので、本体を静的に import すると、そのモジュールのトップレベルの
// コードが polyfill の読み込みより前に動いてしまう（ネイティブの Temporal のない iOS Safari でだけ落ちる）。ADR 0005
const root = document.getElementById("root");
if (!root) {
  throw new Error("index.html に #root がありません");
}

try {
  await ensureTemporal();
  const { bootstrap } = await import("./bootstrap");
  bootstrap(root);
} catch (error) {
  // polyfill か本体のファイルを取れなかったとき（回線が切れた、デプロイで古いファイルが消えたなど）。
  // React を描画する前なのでエラーバウンダリでは拾えず、何もしないと画面が真っ白のままになる。
  // React を使わずに、再読み込みを促す最小限の表示を出す
  console.error(error);
  showLoadError(root);
}

function showLoadError(container: HTMLElement) {
  const text = messagesFor(messages);
  const message = document.createElement("p");
  message.textContent = text.loadFailed;
  const reload = document.createElement("button");
  reload.type = "button";
  reload.textContent = text.reload;
  reload.className =
    "mt-3 rounded-lg border border-border px-3 py-1.5 text-sm font-medium";
  reload.addEventListener("click", () => location.reload());
  const box = document.createElement("div");
  box.setAttribute("role", "alert");
  box.className = "p-6 text-foreground";
  box.append(message, reload);
  container.replaceChildren(box);
}
