import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { refetchLatest } from "./refetch-latest";

it("最初の読み込みの途中でも、書き換える前の内容を残さずに取り直す", async () => {
  const queryClient = new QueryClient();
  const queryFn = vi
    .fn<() => Promise<string>>(async () => "書き換えたあと")
    .mockImplementationOnce(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
      return "書き換える前";
    });
  const observer = new QueryObserver(queryClient, {
    queryKey: ["list", 1],
    queryFn,
  });
  const unsubscribe = observer.subscribe(vi.fn());

  await refetchLatest(queryClient, ["list"]);

  expect(observer.getCurrentResult().data).toBe("書き換えたあと");
  unsubscribe();
});
