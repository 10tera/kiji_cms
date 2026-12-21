// Phase 0 で employees のサンプルと一緒に削除する。
// リポジトリをインターフェース経由で差し替えてサービスをテストする書き方の見本として残している。
import { describe, expect, it } from "vitest";
import { Employee } from "../../../../domain/models/employees/model";
import type { IEmployeeRepository } from "../../../../domain/models/employees/repository";
import { GetEmployeesService } from "./get-employees-service";

const fakeRepository = (employees: Employee[]): IEmployeeRepository => ({
  findMany: async () => employees,
  update: async () => {},
});

describe("GetEmployeesService", () => {
  it("リポジトリから取得した社員を DTO に詰め替えて返す", async () => {
    const joiningDate = new Date("2026-04-01T00:00:00.000Z");
    const service = new GetEmployeesService(
      fakeRepository([new Employee(1, "山田", 10, joiningDate, "active")]),
    );

    const result = await service.execute({});

    expect(result).toEqual([
      {
        id: 1,
        name: "山田",
        siteId: 10,
        joiningDate: "2026-04-01T00:00:00.000Z",
        status: "active",
      },
    ]);
  });

  it("該当する社員がいなければ空配列を返す", async () => {
    const service = new GetEmployeesService(fakeRepository([]));

    expect(await service.execute({ status: "inactive" })).toEqual([]);
  });
});
