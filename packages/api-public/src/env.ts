import type { PublicAdapters } from "@kiji/core/public";

export interface PublicEnv {
  Variables: {
    adapters: PublicAdapters;
  };
}
