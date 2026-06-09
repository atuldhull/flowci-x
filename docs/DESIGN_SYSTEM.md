# FlowCI X — UI Design System

A premium, dark-first SaaS aesthetic inspired by **Linear, Vercel, Stripe, GitHub,
and Datadog**: high-contrast surfaces, restrained color, a violet accent, generous
spacing, and subtle motion.

---

## Design tokens

Tokens are CSS variables in [`src/app/globals.css`](../src/app/globals.css), consumed
through the Tailwind theme in [`tailwind.config.ts`](../tailwind.config.ts). Both light
and dark are defined; **dark is the default**.

| Token | Dark value (HSL) | Use |
|---|---|---|
| `--background` | `240 10% 3.5%` | App background (near-black) |
| `--card` | `240 7% 6.5%` | Surfaces / cards |
| `--border` | `240 5% 15%` | Hairline borders |
| `--primary` | `250 90% 66%` | Violet accent (CTAs, active nav, links) |
| `--muted-foreground` | `240 5% 63%` | Secondary text |
| `--success` | `142 69% 48%` | Passing runs, live deploys |
| `--warning` | `38 92% 55%` | Running / medium risk |
| `--destructive` | `0 72% 55%` | Failures / high risk |
| `--radius` | `0.65rem` | Corner rounding base |

Color is **semantic, not decorative** — green = success, amber = in-progress/medium
risk, red = failure/high risk, violet = AI/primary actions.

### Utility classes
- `.gradient-text` — violet→fuchsia→cyan text gradient (logo, hero headline)
- `.glass` — translucent blurred surface (sticky nav)
- `.grid-bg` — faint grid backdrop (hero)
- `.glow` — primary-tinted shadow for hero CTAs/cards

---

## Typography

- **Sans:** Inter (`--font-geist-sans`) — UI text.
- **Mono:** JetBrains Mono (`--font-geist-mono`) — SHAs, YAML, logs, code blocks, tokens.
- Scale: hero `text-6xl`, page titles `text-2xl font-bold`, body `text-sm`, meta `text-xs`.

---

## Components

### Primitives — `src/components/ui/`
shadcn-style, built on `class-variance-authority` + the `cn()` merge helper. Radix is
intentionally omitted to keep the install lean; `buttonVariants` is exported so links
can be styled as buttons.

| Component | Variants |
|---|---|
| `Button` | `default · secondary · outline · ghost · destructive · link` × `sm · default · lg · icon` |
| `Card` | `Card / Header / Title / Description / Content / Footer` |
| `Badge` | `default · secondary · success · warning · destructive · outline` |

### Feature components — `src/components/`
| Component | Role |
|---|---|
| `StatusBadge` / `RiskBadge` | Map run/deploy status + risk to color + icon (single source of truth) |
| `AppSidebar` | Persistent nav with active-route highlight |
| `ThemeToggle` | Light/dark switch via `next-themes` |
| `charts.tsx` | `RunsAreaChart`, `CategoryPieChart`, `SuccessBarChart` (Recharts, themed tooltips) |
| `CodeBlock` | Mono code panel with copy button (YAML / diff / logs) |
| `RiskWidget` | Animated SVG ring + weighted factors (calls `/api/predict`) |
| `AiExplainPanel` | The AI failure UX — analyze → root cause → fix → patch → PR |
| `pipeline/flow-node.tsx` | React Flow custom node, colored per node type |

---

## Iconography & motion

- **Icons:** [lucide-react](https://lucide.dev) throughout; node types map to icons in `constants.ts → NODE_META`.
- **Motion:** Framer Motion for hero/feature reveals (`whileInView`, staggered). Loaders use `animate-spin`; live states use a `pulse-ring` keyframe. Motion is subtle and never blocks interaction.

---

## Layout patterns

- **Marketing** (`/`): full-bleed sections, sticky glass nav, centered hero with product mock.
- **App** (`/(app)/*`): fixed 60-rem sidebar + 16-rem topbar; content scrolls. Every page opens with a shared `PageHeader` (title + description + actions).
- **Responsive:** sidebar hides under `md`; grids collapse `lg:grid-cols-6 → grid-cols-2`. Builder + chat use full-height flex layouts.

---

## Accessibility

- WCAG-AA contrast on dark surfaces; focus-visible rings via `--ring`.
- Icon-only buttons carry `aria-label`.
- Semantic landmarks (`header`, `nav`, `main`, `aside`); status conveyed by **text + color + icon**, never color alone.
