# Design System — Warehouse Project UI

This is the design system for the Warehouse fulfillment app (Picker, Packer, Supervisor, and Admin portals). It documents the visual language, design tokens, and component conventions actually used in the codebase so that new screens stay consistent. Tokens live in `src/styles/theme.css`; type and fonts in `src/styles/fonts.css`. Components are shadcn/ui (Radix primitives) under `src/app/components/ui/`.

The palette is a Monet-inspired pairing of warm olive/sage greens with soft pink accents on an off-white background — calm, organic, and easy on the eyes for long warehouse shifts.

---

## 1. Foundations

### 1.1 Typography

The type family is **Poppins**, a clean geometric sans-serif, loaded from Google Fonts and exposed as `--font-sans`. The fallback stack is `ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`.

Available weights: 300, 400 (normal), 500 (medium), 600, 700. Two weight tokens are defined and should be preferred over raw numbers:

- `--font-weight-normal: 400` — body text, input values
- `--font-weight-medium: 500` — headings, labels, buttons

Base font size is `16px` (`--font-size`), set on `html`. Element defaults are applied in `@layer base`, so Tailwind text utilities (`text-sm`, `text-lg`, etc.) always override them. The default element scale:

| Element | Size token | Weight | Line height |
|---|---|---|---|
| `h1` | `--text-2xl` | medium (500) | 1.5 |
| `h2` | `--text-xl` | medium (500) | 1.5 |
| `h3` | `--text-lg` | medium (500) | 1.5 |
| `h4` / `label` / `button` | `--text-base` | medium (500) | 1.5 |
| `input` | `--text-base` | normal (400) | 1.5 |
| Badge text | `text-xs` | medium (500) | — |

Default line height is `1.5` across headings and body. Don't hand-set font weights on these elements unless deviating intentionally; use the Tailwind utility classes when overriding.

### 1.2 Color

Colors are defined as semantic CSS variables on `:root` (light) and `.dark` (dark), then mapped to Tailwind color utilities via `@theme inline`. **Always reference the semantic token (e.g. `bg-primary`, `text-muted-foreground`), never a raw hex.**

**Light theme (`:root`)**

| Token | Value | Use |
|---|---|---|
| `--background` | `#f8f9f5` | App background (warm off-white) |
| `--foreground` | `#252814` | Primary text (deep olive) |
| `--card` / `--popover` | `#ffffff` | Surfaces, cards, menus |
| `--card-foreground` | `#252814` | Text on surfaces |
| `--primary` | `#898E46` | Primary actions, brand olive |
| `--primary-foreground` | `#ffffff` | Text/icons on primary |
| `--secondary` | `#EAA0A9` | Secondary accent (soft pink) |
| `--secondary-foreground` | `#252814` | Text on secondary |
| `--muted` | `#f0f2e8` | Muted surfaces, subtle fills |
| `--muted-foreground` | `#8c9170` | Secondary/helper text |
| `--accent` | `#fcf1f3` | Hover/active tints (pink wash) |
| `--accent-foreground` | `#898E46` | Text on accent |
| `--destructive` | `#d4183d` | Errors, destructive actions |
| `--destructive-foreground` | `#ffffff` | Text on destructive |
| `--border` | `#dee1d1` | Borders, dividers |
| `--input` | `transparent` | Input border base |
| `--input-background` | `#f0f2e8` | Input fill |
| `--switch-background` | `#cbd0b8` | Switch track (off) |
| `--ring` | `#EAA0A9` | Focus ring (pink) |

**Dark theme (`.dark`)** flips the background to deep olive (`--background: #1e2110`, `--card: #252814`, `--foreground: #f8f9f5`) while keeping `--primary` olive and `--secondary` pink. Muted/border become `#3a3d24`. The accent shifts to a dark mauve (`#3d3438`) with pink foreground.

**Charts** use a five-color sequence drawn from the same palette: `--chart-1` olive `#898E46`, `--chart-2` pink `#EAA0A9`, `--chart-3` dark olive `#575c3a`, `--chart-4` light pink `#f3b0c3`, `--chart-5` sage `#cbd0b8`.

**Sidebar** has its own token group (`--sidebar`, `--sidebar-primary`, `--sidebar-accent`, `--sidebar-border`, etc.) so navigation can be themed independently of the main canvas. In light mode the sidebar is white with olive primary; in dark mode it matches the card surface.

**Extended neutral scales.** The default Tailwind `gray`, `blue`, and `emerald` scales are overridden in `@theme inline` to keep the organic palette consistent even when generic utility classes are used:

- `gray-*` → warm sage neutrals (`gray-50 #f8f9f5` … `gray-900 #252814`)
- `blue-*` → soft pink ramp (`blue-500 #EAA0A9`)
- `emerald-*` → olive ramp (`emerald-500 #898E46`)

Because of these overrides, a stray `bg-gray-900` renders as olive, not near-black. Prefer semantic tokens regardless.

### 1.3 Radius

A single base radius drives the scale: `--radius: 0.625rem` (10px). Derived tokens:

- `--radius-sm` = `radius − 4px` (6px)
- `--radius-md` = `radius − 2px` (8px)
- `--radius-lg` = `radius` (10px)
- `--radius-xl` = `radius + 4px` (14px)

Buttons, inputs, badges, and cards use `rounded-md`. Use `rounded-lg`/`rounded-xl` for larger containers and modals.

### 1.4 Spacing & layout

Spacing follows Tailwind's default 4px scale (`gap-2` = 8px, `p-4` = 16px, etc.); there are no custom spacing tokens. Layout conventions:

- Prefer flexbox and grid with responsive layouts over absolute positioning. Use absolute positioning only when genuinely necessary.
- Common control heights from the button scale: `sm` = 32px (`h-8`), default = 36px (`h-9`), `lg` = 40px (`h-10`). Touch targets in warehouse/scanner contexts should favor `default` or `lg`.
- Icons inside controls default to `size-4` (16px); badge icons are `size-3` (12px).

### 1.5 Focus & accessibility

Focus is shown with a 3px ring in the pink `--ring` color: `focus-visible:ring-ring/50 focus-visible:ring-[3px]` plus a ring/border color shift. Invalid fields use `aria-invalid` to switch the ring to `destructive`. Keep `focus-visible` styling on every interactive element; never remove the outline without an equivalent replacement. Body text uses font smoothing (`antialiased`).

---

## 2. Components

Components are shadcn/ui wrappers over Radix primitives, styled with `class-variance-authority` (cva) and merged via the `cn()` helper (`src/app/components/ui/utils.ts`). Each carries a `data-slot` attribute for targeting. Below are the conventions for the most-used ones; the full set lives in `src/app/components/ui/`.

### 2.1 Button

`Button` (`button.tsx`) is the primary interactive element. Base styles: inline-flex, centered, `gap-2`, `rounded-md`, `text-sm font-medium`, `transition-all`, disabled at 50% opacity with pointer events off, and the standard focus ring.

**Variants:**

- `default` — `bg-primary text-primary-foreground`, hover `bg-primary/90`. The main action; one per section.
- `secondary` — `bg-secondary text-secondary-foreground` (pink), hover `bg-secondary/80`. Supporting actions.
- `outline` — bordered, `bg-background`, hover fills with `accent`. Lower-emphasis actions.
- `ghost` — no border/fill, hover `bg-accent`. Toolbar / inline actions.
- `destructive` — `bg-destructive` with white text. Deletes and irreversible actions.
- `link` — text-only, underline on hover.

**Sizes:** `sm` (h-8), `default` (h-9), `lg` (h-10), `icon` (square 36px). Icon-only buttons use the `icon` size.

Use exactly one `default` (primary) button per section to anchor the most important action; pair it with `outline`/`ghost`/`secondary` for the rest.

### 2.2 Badge

`Badge` (`badge.tsx`) labels status and metadata. Base: `rounded-md border px-2 py-0.5 text-xs font-medium`, icons `size-3`. Variants mirror buttons — `default` (olive), `secondary` (pink), `destructive`, `outline` (text only). Use badges for order status, counts, and tags; keep labels short.

### 2.3 Input & form controls

Inputs use `--input-background` (`#f0f2e8`) as fill with a transparent base border, `text-base` at normal weight, `rounded-md`. Labels are `text-base` medium. Invalid state is driven by `aria-invalid`, which swaps the focus ring and border to `destructive`. Switches use `--switch-background` for the off-track. Form layout and validation wiring live in `form.tsx` (React Hook Form). Pair every input with a `Label`.

### 2.4 Card

`Card` (`card.tsx`) is the default content surface: `bg-card`, `--border`, `rounded` (md/lg), used for order tiles, summary panels, and grouped content. Compose with the provided `CardHeader`, `CardTitle`, `CardContent`, `CardFooter` subcomponents rather than rebuilding structure.

### 2.5 Other primitives

The library also ships: `alert`, `alert-dialog`, `dialog`, `drawer`, `sheet`, `popover`, `dropdown-menu`, `tabs`, `table`, `tooltip`, `select`, `checkbox`, `radio-group`, `switch`, `slider`, `progress`, `skeleton`, `sidebar`, `breadcrumb`, `pagination`, `command`, `sonner` (toasts), `chart`, and more. They all follow the same conventions: semantic color tokens, `rounded-md` geometry, the shared focus ring, and `data-slot` hooks. App-specific components (`BarcodeScanner`, `RoleSelection`, `OrdersAddForm`, the role portals) compose these primitives.

---

## 3. Rules of thumb

- **Use semantic tokens, not raw values.** `bg-primary`, `text-muted-foreground`, `border-border` — never hardcode hex. This keeps light/dark and future re-theming working.
- **Respect the type scale.** Use `h1`–`h4`, `label`, and Tailwind text utilities; don't set arbitrary font sizes.
- **One primary action per section.** Everything else is secondary/outline/ghost.
- **Keep the focus ring.** Every interactive element must show a visible `focus-visible` state.
- **Build responsive layouts** with flex/grid; avoid absolute positioning unless required.
- **Favor larger touch targets** (`default`/`lg` sizes) in scan-and-pick flows used on the warehouse floor.
- **Refactor as you go** and keep components small — helpers and shared pieces in their own files.
