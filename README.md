# AWS Icons Viewer

A local browser for the official AWS Architecture Icons in `assets/aws-icons/` —
**809 icons** across 4 families, searchable by name and category, downloadable as
SVG, PNG, or high-resolution PNG `@5x`.

```bash
pnpm install
pnpm dev          # http://localhost:5273
```

## Features

- **Browse by family and category** — Service (304), Resource (466), Category (26), Group (13)
- **Fuzzy search** with ranking — `lambda`, `ec2`, or `awslambda` all work
- **Size preference** (16/32/48/64) with per-icon fallback, since resource icons
  ship only at 48 and group icons only at 32
- **Light/dark artwork toggle**, independent of the app's own theme
- **Download** SVG / PNG / PNG @5x per icon, or **multi-select → ZIP**
  (shift-click for ranges, "Select all N" for the whole result set)
- **Copy** SVG source, data URI, or a ready-to-paste React component
- **Favorites** — mark an icon as a Favorite with the star on its card or in the
  detail drawer, or every selected icon at once with **Favorite** in the selection bar
  (it only adds, and keeps the selection); Favorites are kept in this browser between
  visits, stay in sync across its open tabs, and are listed under **Favorites** in the
  sidebar (`?family=favorites`), where search and the toolbar filters still apply
- **Customize** in the detail drawer — strip the background tile for a transparent
  icon, recolor it with a solid color or a two-stop gradient (presets + angle), then
  download the result as SVG or PNG (256–2048px) or copy the SVG
- Hidden **search keywords** (`scripts/keywords.mjs`), so `server` also finds EC2,
  instances, nodes and other compute — edit that file and `pnpm manifest`
- Collapsible sidebar (remembered between visits)
- **Diagrams** built from the icons — see below
- Every filter lives in the URL, so views are linkable and the back button works

## Diagrams

`/diagrams` turns a small JSON spec into a diagram built from the real icons —
handy for pasting one image per idea instead of loose icons. Specs live in
`src/diagram/specs/*.json` and appear in the page automatically. Each one exports
as SVG, PNG (1–4x) or straight to the clipboard, in dark/light artwork, with
optional transparent background and a labels-off mode.

```jsonc
{
  "direction": "rtl",                 // ltr | rtl | down | up — rtl flows right-to-left
  "nodes": [
    { "id": "ami", "icon": "Amazon EC2 AMI", "label": "AMI", "sub": "OS image" },
    { "id": "ec2", "icon": "Amazon EC2 Instance", "label": "Server" },
    { "id": "why", "shape": "card", "icon": "Amazon EC2", "color": "#3B82F6", "label": "Concept card" }
  ],
  "edges": [["ami", "ec2"], ["ec2", "why", "label"]],   // or { from, to, label, dashed, both }
  "groups": [{ "id": "g", "label": "VPC", "style": "vpc", "contains": ["ec2"] }]
}
```

`"shape": "placement"` with `"placement": "az" | "regional" | "global"` draws a
scope pill (green / blue / violet, with a one-dot, three-dot or globe glyph); `label`
overrides its text and `sub` adds a detail after a divider, e.g. `"sub": "us-east-1a"`.
**Add placement** in Edit mode drops one in, and the side panel switches its scope.

Also available: `"shape": "cores"` with `"cores": { "total", "reserved" }` draws a grid
of CPU cores (reserved ones red), a group `color` override, and top-level `heading` /
`caption` text drawn into the image. Siblings keep the order the spec declares them,
so reorder `contains`/`nodes` to steer the layout.

**Editing by hand:** press **Edit** on the diagrams page. Drag icons to move them
(they snap to a grid; hold Alt to skip it), drag a box's header to move everything
inside it, **Add icon** searches the whole library, **Connect** draws an arrow between
two items, and **Box** wraps the selection in a new box — shift-click to pick up
several items first, and the box's side panel can take its contents out again or pull
the rest of the selection in. Boxes nest, so a Region can hold an Availability Zone
holding a VPC. The side panel edits labels, shapes, arrow style and icons — and
downloads the selected icon on its own (SVG, PNG or PNG @5x, original AWS file).
Outside Edit mode you can still click any icon or box to select it: a box downloads
as just its border (frame, corner icon and title — tick "Include everything inside"
to get the contents too), an icon "as shown" with its label. ⌘Z / ⇧⌘Z
undo and redo, and edits are kept in your browser until you **Save** (writes
`src/diagram/specs/<name>.json` through the dev server — dev only) or **Save as…**.
Moving anything pins every node into `positions`; **Auto layout** throws that away.

`icon` is an icon's display name (`resource:Amazon EC2 Auto Scaling` picks a family
when a name exists in two). Group `style`: `cloud`, `region`, `availability-zone`, `vpc`,
`public-subnet`, `private-subnet`, `auto-scaling`, `ec2`, `datacenter`, `server`,
`account` (`availability-zone`, like `generic`, draws a dashed box with a title and
no corner icon). With no
edges or groups, nodes are laid out as a grid (`columns` to control it). Layout is
automatic ([ELK](https://github.com/kieler/elkjs)); the preview's Spec panel edits
live but doesn't write to disk.

## How it works

`assets/` is wired up as Vite's `publicDir`, so the icons are served straight from
the original AWS drop at `/aws-icons/...` — nothing is copied, symlinked, or moved.

`scripts/build-manifest.mjs` walks that tree and emits `src/data/icons.json`: one
record per *logical* icon with its sizes and variants nested. It runs automatically
before `dev` and `build`, and hard-fails if the asset tree stops matching its
expectations (`pnpm manifest` to run it alone).

### Quirks the parser has to handle

The four families are genuinely inconsistent, and each of these was verified
against the tree:

| | |
|---|---|
| Variant position flips | Service puts it *before* the size (`Arch_AWS-Marketplace_Dark_16`), Group puts it *after* (`AWS-Cloud_32_Dark`) |
| No default variant | AWS-Marketplace ships `_Light` and `_Dark` **only** — nothing plain |
| Dual-categorized services | `Amazon-Kinesis-Video-Streams` and `AWS-Compute-Optimizer` each live in two categories, so record ids include the category |
| Three resource name shapes | `Res_Amazon-Aurora-MySQL-Instance_48` (no underscore), `Res_Amazon-EC2_Instance_48` (one), `Res_AWS-IoT_Thing_Coffee-Pot_48` (two) — split at the *first* underscore |
| General resource icons | Live only in `Res_48_Light/` + `Res_48_Dark/` subfolders, 47 each, merged into one record |
| Awkward filenames | A literal space (`..._Map _48.svg`), an `&` (`...Appliances-&-Software...`), and dots (`...-for-.NET`, `...v2.0`) |

### URL encoding

URLs are built with `encodeURI`, **not** `encodeURIComponent`. Vite's static
middleware matches an `encodeURI`-shaped table, so a literal space *must* become
`%20` while `@` and `&` *must* stay raw — `%40`/`%26` fall through to the SPA
fallback and quietly return `index.html` instead of the file. `download`
attributes and ZIP entry names use the raw, unencoded name.

## Scripts

| | |
|---|---|
| `pnpm dev` | Regenerate the manifest, then start the dev server |
| `pnpm build` | Production build into `dist/` (self-contained, ~23 MB with icons) |
| `pnpm manifest` | Regenerate `src/data/icons.json` only |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Unit tests (Vitest, jsdom), once |
| `pnpm test:watch` | Unit tests in watch mode |
| `pnpm test:e2e` | Browser tests (Playwright, Chromium) against the dev server |

Re-run `pnpm manifest` after dropping in a newer AWS icon release; it prints the
per-family counts and fails loudly if anything no longer parses.

## Tests

Unit tests live next to the code they cover as `src/**/*.test.ts` and run in
jsdom. Browser tests live in `e2e/` and drive the real app in Chromium.

`pnpm test:e2e` starts the dev server on port 5273, or reuses the one you
already have running there. To run against a fresh server beside yours, pick
another port:

```bash
E2E_PORT=5299 pnpm test:e2e
```

First run on a new machine: `pnpm exec playwright install chromium`. A failed
browser test keeps its trace in `test-results/`; open it with
`pnpm exec playwright show-trace <path>`.
