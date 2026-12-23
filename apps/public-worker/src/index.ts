import { createPublicApp } from "@kiji/api-public";
import { createAdapters, type Env } from "./adapters";

export default {
  fetch(request, env, ctx) {
    return createPublicApp(createAdapters(env)).fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
