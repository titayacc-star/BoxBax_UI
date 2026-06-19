# Ver1 Warehouse Pick and Pack Design

Demo warehouse app (Picker, Packer, Supervisor, Admin) built from the Figma design.

**Figma:** [Ver1_Warehouse Pick and Pack Design](https://www.figma.com/design/23xgdODphZkTkgD0dZiSYL/Ver1_Warehouse-Pick-and-Pack-Design)

## Requirements

- [Node.js](https://nodejs.org/) 18+ (20 LTS recommended)
- [pnpm](https://pnpm.io/) 9+

Install pnpm if needed:

```bash
npm install -g pnpm
```

## Quick start

```bash
pnpm install
pnpm run dev
```

Open the URL shown in the terminal (usually `http://localhost:5173`).

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm run dev` | Start development server (Vite) |
| `pnpm run build` | Production build → `dist/` |
| `pnpm exec tsc --noEmit` | Type-check without emitting files |

## Sharing the project (zip)

Zip the project **without** `node_modules/` or `dist/` to keep the archive small.

**Include:**

- `src/`
- `package.json`
- `pnpm-lock.yaml` (required for reproducible installs)
- `tsconfig.json`
- `vite.config.ts`
- `index.html`
- `README.md`

**Exclude:**

- `node_modules/`
- `dist/`

Recipient steps:

```bash
cd demo-warehouse
pnpm install
pnpm run dev
```

## Tech stack

- **Runtime:** React 18.3, Vite 6, TypeScript
- **UI:** Tailwind CSS 4, Radix UI, Lucide icons, Motion
- **Type definitions:** `@types/react` 19 (TypeScript only; runtime is still React 18)

Use **pnpm** for installs. The repo includes `pnpm-lock.yaml` and version overrides so everyone gets the same dependency tree. Using only `npm install` without the lockfile may cause TypeScript/Lucide type mismatches.

## Troubleshooting

**Red squiggles in the editor after unzip**

1. Run `pnpm install` in the project root.
2. In VS Code / Cursor: **TypeScript: Restart TS Server** from the command palette.

**`pnpm: command not found`**

Install pnpm globally (`npm install -g pnpm`) or enable it via Corepack:

```bash
corepack enable
corepack prepare pnpm@latest --activate
```

**Build works but `tsc` reports errors**

Ensure `src/vite-env.d.ts` exists and you are on the project’s TypeScript version (`pnpm exec tsc --noEmit`).

## Project structure

```
demo-warehouse/
├── src/
│   ├── app/           # App shell and role screens
│   ├── styles/        # Global CSS
│   ├── main.tsx       # Entry point
│   └── vite-env.d.ts  # Vite / CSS type references
├── index.html
├── package.json
├── pnpm-lock.yaml
├── tsconfig.json
└── vite.config.ts
```
