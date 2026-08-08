# InsuraNex Design System

**Status:** Phase 4.1  
**Package:** `@insuranex/ui`  
**Related:** [11-experience-engine.md](./11-experience-engine.md), [ADR-009](./10-adr/009-translation-storage.md)

## Purpose

Provide a reusable, white-label-ready UI foundation for Admin Studio (and later Operations / Customer web).

Screens must consume shared components and semantic tokens — not ad-hoc Tailwind brand colors.

## Theme architecture

Tenant Experience theme is validated by `@insuranex/experience-engine` and applied as CSS variables via `themeToCssVariables()`.

Core tokens:

| Token | Role |
|-------|------|
| `--inx-color-primary` | Primary actions, active nav |
| `--inx-color-secondary` | Secondary emphasis |
| `--inx-color-accent` | Focus / links |
| `--inx-color-background` | App canvas |
| `--inx-color-surface` | Cards / panels |
| `--inx-color-text` | Body text |
| `--inx-color-muted` | Secondary text |
| `--inx-color-border` | Dividers / input borders |
| `--inx-color-on-primary` | Text on primary buttons |
| `--inx-color-danger/success/warning/info` | Semantic states |
| `--inx-radius*` | Shape |
| `--inx-font-family` | Tenant-safe font stack |

**Do not** hard-code tenant names (`dev` / `devb`) into UI logic. Branding must come from Experience context.

## Components

Exported from `@insuranex/ui`:

- `Button`, `TextInput`, `TextSelect`, `TextTextarea`
- `Card`, `MetricCard`
- `Badge`, `StatusBadge`
- `PageHeader`, `DataTable`
- `EmptyState`, `ErrorState`, `Skeleton`
- `Alert`, `Dialog`, `ConfirmDialog`
- `ToastProvider`, `useToast`
- `ThemePreview`

Admin Studio may keep thin app wrappers (e.g. `StudioPageHeader` with React Router links).

## Rules

**Do**

- Use `inx-*` classes / shared components
- Drive colors from CSS variables
- Provide loading, empty, and error states
- Keep destructive actions behind `ConfirmDialog`
- Localize user-facing copy through Experience translations where keys exist

**Do not**

- Scatter `bg-blue-500` / `text-gray-700` brand colors in business pages
- Introduce a second translation system
- Inject arbitrary CSS/JS from tenant configuration
- Mix unrelated icon libraries (Admin uses `lucide-react`)
- Break Phase 2–4 API / auth / config / form contracts for visual changes

## Responsive

- Desktop-first enterprise layout
- Sidebar becomes a drawer under ~960px
- Tables scroll horizontally; builder stacks on smaller screens

## Accessibility

- Visible `:focus-visible` rings
- Dialogs support Escape + backdrop dismiss
- Form controls use labels
- Status badges are text (not color-only)
- Locale and profile controls are keyboard reachable

## White-label principle

After login, the product should feel like **the tenant’s application** (logo, colors, surfaces, accents), not merely “InsuraNex with a swapped logo.”
