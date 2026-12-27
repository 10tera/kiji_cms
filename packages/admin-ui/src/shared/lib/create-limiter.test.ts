import { expect, it } from "vitest";
import { createLimiter } from "./create-limiter";

const noop = () => {};

it("同時に決まった数までしか始めず、終わったら次を渡した順で始める", async () => {
  const limit = createLimiter(2);
  const started: number[] = [];
  const tasks = [0, 1, 2, 3].map((id) => {
    let resolve: (value: number) => void = noop;
    let reject: (error: Error) => void = noop;
    const promise = new Promise<number>((onResolve, onReject) => {
      resolve = onResolve;
      reject = onReject;
    });
    const result = limit(() => {
      started.push(id);
      return promise;
    });
    return { result, resolve, reject };
  });
  expect(started).toEqual([0, 1]);

  // 失敗しても枠は空く
  tasks[1]?.reject(new Error("x"));
  await expect(tasks[1]?.result).rejects.toThrow("x");
  expect(started).toEqual([0, 1, 2]);

  tasks[0]?.resolve(10);
  expect(await tasks[0]?.result).toBe(10);
  expect(started).toEqual([0, 1, 2, 3]);

  tasks[2]?.resolve(12);
  tasks[3]?.resolve(13);
  expect(await Promise.all([tasks[2]?.result, tasks[3]?.result])).toEqual([
    12, 13,
  ]);
  // すべて終われば、また始められる
  expect(await limit(async () => "again")).toBe("again");
});
