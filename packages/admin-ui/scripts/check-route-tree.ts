// TanStack Router のルートの一覧（src/app/routeTree.gen.ts）が、src/routes のファイルと合っているかを確かめる。
// 一覧はルーターのプラグインが Vite の起動時に生成するが、型チェックと Vitest はプラグインを通らないので、Vite を動かさずに
// ルートを足したり消したりすると、古い一覧のまま verify が通ってしまう。ここで Vite の開発サーバーを起動してすぐ止め
// （ファイルを書き出すビルドはしない）、生成し直した一覧が元と違えば失敗にする。生成し直した一覧はそのまま残す
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "vite";

const root = resolve(import.meta.dirname, "..");
const routeTree = resolve(root, "src/app/routeTree.gen.ts");

const before = await readText(routeTree);
// 生成が実際に走ったことを確かめるために、先に空にしておく。プラグインの更新で生成のタイミングが変わり、起動から停止までの
// 間に生成されなくなったときに、元の一覧と同じだとみなして黙って通らないようにする
await writeFile(routeTree, "");
let after = "";
try {
  const server = await createServer({
    configFile: resolve(root, "vite.config.ts"),
    logLevel: "error",
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  await server.close();
  after = (await readText(routeTree)) ?? "";
} finally {
  if (after === "" && before !== undefined) {
    await writeFile(routeTree, before);
  }
}

if (after === "") {
  console.error(
    "Vite を起動しても src/app/routeTree.gen.ts が生成されませんでした。ルーターのプラグインが一覧を生成するタイミングが変わっていないか確かめてください",
  );
  process.exit(1);
}
if (before !== after) {
  console.error(
    "src/app/routeTree.gen.ts が src/routes と合っていなかったので、生成し直しました。差分を確かめて、変更に含めてください",
  );
  process.exit(1);
}
console.log("src/app/routeTree.gen.ts は src/routes と合っています");

async function readText(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return undefined;
  }
}
