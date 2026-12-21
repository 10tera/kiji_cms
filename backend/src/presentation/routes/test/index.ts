import { sValidator } from "@hono/standard-validator";
import { Hono } from "hono";
import * as v from "valibot";
import { GetEmployeesService } from "../../../application/models/employees/services/get-employees-service";
import { EmployeeRepository } from "../../../infrastructure/employees";

export const testRoute = new Hono().get(
  "/test",
  sValidator("query", v.object({})),
  async (c) => {
    const service = new GetEmployeesService(new EmployeeRepository());
    const employees = await service.execute({});
    return c.json(employees, 200);
  },
);
