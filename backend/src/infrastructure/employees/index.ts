import type { Employee } from "../../domain/models/employees/model";
import type { IEmployeeRepository } from "../../domain/models/employees/repository";

// Phase 0 で削除予定のサンプル（TODO.md「現行コードの整理」）
export class EmployeeRepository implements IEmployeeRepository {
  async findMany({
    siteId: _siteId,
    status: _status,
  }: Partial<Pick<Employee, "siteId" | "status">>) {
    return [];
  }

  async update(_employee: Employee): Promise<void> {}
}
