# template-nextjs-biome

Next.js (App Router) + TypeScript template with oxlint, oxfmt, Lefthook, and mise.

## Stack

- **Next.js 16** — App Router, TypeScript, no Tailwind, CSS Modules
- **oxlint / oxfmt** — lint + format (replaces ESLint / Prettier)
- **Lefthook** — git hooks (pre-commit: oxfmt + oxlint, pre-push: verify)
- **Storybook 10** — `@storybook/nextjs-vite` framework, addons: a11y, docs
- **mise** — Node / pnpm version management
- **pnpm** — package manager

## Requirements

- [mise](https://mise.jdx.dev/) installed
- Git

## Getting Started

```bash
# Install Node / pnpm pinned in mise.toml
mise install

# Install dependencies (also installs git hooks via the `prepare` script)
pnpm install

# Start the dev server
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Scripts

| Script              | Description                              |
| ------------------- | ---------------------------------------- |
| `pnpm dev`          | Start the Next.js dev server             |
| `pnpm build`        | Production build                         |
| `pnpm start`        | Start the production server              |
| `pnpm lint`         | Run oxlint (`pnpm lint:fix` to auto-fix) |
| `pnpm format`       | Run oxfmt (writes changes)               |
| `pnpm check`        | Run oxfmt check + oxlint                 |
| `pnpm check:write`  | Run oxlint + oxfmt with auto-fix         |
| `pnpm typecheck`    | Type-check with tsgo (`pnpm typecheck --tsc` to use tsc) |
| `pnpm knip`         | Find unused files, exports and dependencies (Knip) |
| `pnpm storybook`    | Start Storybook (http://localhost:6006)  |
| `pnpm build-storybook` | Build static Storybook                |

## Git hooks (Lefthook)

- **pre-commit** — `oxfmt --check` and `oxlint` on staged files
- **pre-push** — `bash scripts/verify.sh`

Hooks are installed automatically on `pnpm install` via the `prepare` script.

## Conventions

- **No `@/` path alias.** Use relative imports.
- **Source under `src/`.**
