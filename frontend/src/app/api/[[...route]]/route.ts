import { handle } from "hono/vercel";
import app from "../../../../../backend/src/app";

export const runtime = "edge";

// basePath() は Hono のサブクラスではなく HonoBase のインスタンスを返すが、handle は app.fetch しか使わないので実害はない。
// このファイルは Next.js と一緒に削除する予定なので、型の都合で書き換えずに抑制する。
// oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment
const handler = handle(app.basePath("/api"));

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
