// Walks assets/aws-icons and emits src/data/icons.json: one record per LOGICAL icon
// (all sizes + light/dark variants nested), not one per file.
//
// The four AWS icon families use genuinely inconsistent naming. Every rule below
// was verified against the tree; see the asserts at the bottom.
import { readdir, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { keywordsFor } from './keywords.mjs'

const PROJECT = fileURLToPath(new URL('..', import.meta.url))
const ROOT = path.join(PROJECT, 'assets', 'aws-icons')
const OUT = path.join(PROJECT, 'src', 'data', 'icons.json')

const EXPECTED = { service: 304, category: 26, resource: 466, group: 13 }

// Short enough for the sidebar; the official long names go in the search terms.
const FAMILY_LABELS = {
  service: 'Service icons',
  category: 'Category icons',
  resource: 'Resource icons',
  group: 'Group icons',
}
const FAMILY_TERMS = {
  service: 'architecture service',
  category: 'architecture category',
  resource: 'resource',
  group: 'architecture group',
}
const FAMILY_ORDER = ['service', 'resource', 'category', 'group']

const SIZES = ['16', '32', '48', '64']
const collator = new Intl.Collator('en')
const problems = []
const fail = (msg) => problems.push(msg)

/** "AWS-Lambda" -> "AWS Lambda". Never title-case: it would wreck EC2, IoT, VPC, .NET. */
const humanize = (s) => s.replace(/[_-]+/g, ' ').trim()

// ---------------------------------------------------------------- walk

const entries = await readdir(ROOT, { recursive: true, withFileTypes: true })
/** every file path relative to ROOT, posix-separated */
const allFiles = new Set()
for (const e of entries) {
  if (!e.isFile()) continue
  const rel = path
    .relative(ROOT, path.join(e.parentPath ?? e.path, e.name))
    .split(path.sep)
    .join('/')
  const ext = path.extname(rel).toLowerCase()
  if (ext !== '.svg' && ext !== '.png') continue // skips .DS_Store
  allFiles.add(rel)
}

const svgs = [...allFiles].filter((f) => f.endsWith('.svg')).sort()

// ---------------------------------------------------------------- parsers

/** Family detected by PREFIX — the _07312026 date stamp changes every AWS release. */
function familyOf(topSegment) {
  if (topSegment.startsWith('Architecture-Service-Icons')) return 'service'
  if (topSegment.startsWith('Architecture-Group-Icons')) return 'group'
  if (topSegment.startsWith('Category-Icons')) return 'category'
  if (topSegment.startsWith('Resource-Icons')) return 'resource'
  return null
}

// Lazy name group anchored by the trailing size; the variant token sits BEFORE
// the size here (Arch_AWS-Marketplace_Dark_16) — the opposite of the group family.
const RE_SERVICE = /^Arch_(.+?)(?:_(Light|Dark))?_(16|32|48|64)$/
const RE_CATEGORY = /^Arch-Category_(.+)_(16|32|48|64)$/
const RE_RESOURCE = /^Res_(.+)_48$/
const RE_RESOURCE_GENERAL = /^Res_(.+)_48_(Light|Dark)$/
// Variant AFTER the size (AWS-Cloud_32_Dark) — inverse of the service family.
const RE_GROUP = /^(.+?)_(32)(?:_(Dark))?$/

/** Resource names come in 3 shapes: no underscore, one, or two. Split at the FIRST only. */
function splitResource(rest) {
  const i = rest.indexOf('_')
  if (i === -1) return { service: undefined, resource: rest }
  return { service: rest.slice(0, i), resource: rest.slice(i + 1) }
}

/** @returns {null | {id, family, categoryId, category, name, slug, service?, resource?, size, variant}} */
function parse(rel) {
  const segs = rel.split('/')
  const family = familyOf(segs[0])
  const base = path.basename(segs.at(-1), '.svg')

  if (family === 'service') {
    if (segs.length !== 4) return fail(`service: unexpected depth — ${rel}`), null
    const [, categoryId, sizeDir] = segs
    if (!categoryId.startsWith('Arch_')) return fail(`service: bad category folder — ${rel}`), null
    if (!SIZES.includes(sizeDir)) return fail(`service: bad size folder — ${rel}`), null
    const m = RE_SERVICE.exec(base)
    if (!m) return fail(`service: unparsed filename — ${rel}`), null
    const [, slug, variantTok, sizeTok] = m
    if (sizeTok !== sizeDir) return fail(`service: size ${sizeTok} in ${sizeDir}/ — ${rel}`), null
    const category = humanize(categoryId.slice('Arch_'.length))
    return {
      // categoryId is load-bearing: 2 services live in two categories each.
      id: `service:${categoryId}:${slug}`,
      family, categoryId, category,
      name: humanize(slug), slug,
      size: Number(sizeTok),
      variant: variantTok ? variantTok.toLowerCase() : 'default',
    }
  }

  if (family === 'category') {
    if (segs.length !== 3) return fail(`category: unexpected depth — ${rel}`), null
    const fm = /^Arch-Category_(16|32|48|64)$/.exec(segs[1])
    if (!fm) return fail(`category: bad size folder — ${rel}`), null
    const m = RE_CATEGORY.exec(base)
    if (!m) return fail(`category: unparsed filename — ${rel}`), null
    const [, slug, sizeTok] = m
    if (sizeTok !== fm[1]) return fail(`category: size ${sizeTok} in ${segs[1]}/ — ${rel}`), null
    return {
      id: `category:${slug}`,
      family,
      categoryId: 'Arch-Category',
      category: 'Category icons',
      name: humanize(slug), slug,
      size: Number(sizeTok),
      variant: 'default',
    }
  }

  if (family === 'resource') {
    const categoryId = segs[1]
    if (!categoryId?.startsWith('Res_')) return fail(`resource: bad category folder — ${rel}`), null
    const category = humanize(categoryId.slice('Res_'.length))

    // Res_General-Icons holds no files of its own — only Res_48_Light/ and Res_48_Dark/.
    if (segs.length === 4) {
      const fm = /^Res_48_(Light|Dark)$/.exec(segs[2])
      if (!fm) return fail(`resource: unexpected subfolder — ${rel}`), null
      const m = RE_RESOURCE_GENERAL.exec(base)
      if (!m) return fail(`resource: unparsed light/dark filename — ${rel}`), null
      const [, rest, variantTok] = m
      if (variantTok !== fm[1]) return fail(`resource: ${variantTok} in ${segs[2]}/ — ${rel}`), null
      const { service, resource } = splitResource(rest)
      return {
        id: `resource:${categoryId}:${rest}`,
        family, categoryId, category,
        name: humanize(rest), slug: rest,
        service: service && humanize(service),
        resource: humanize(resource),
        size: 48,
        variant: variantTok.toLowerCase(),
      }
    }

    if (segs.length !== 3) return fail(`resource: unexpected depth — ${rel}`), null
    const m = RE_RESOURCE.exec(base)
    if (!m) return fail(`resource: unparsed filename — ${rel}`), null
    const rest = m[1]
    const { service, resource } = splitResource(rest)
    return {
      id: `resource:${categoryId}:${rest}`,
      family, categoryId, category,
      name: humanize(rest), slug: rest,
      service: service && humanize(service),
      resource: humanize(resource),
      size: 48,
      variant: 'default',
    }
  }

  if (family === 'group') {
    if (segs.length !== 2) return fail(`group: unexpected depth — ${rel}`), null
    const m = RE_GROUP.exec(base)
    if (!m) return fail(`group: unparsed filename — ${rel}`), null
    const [, slug, sizeTok, darkTok] = m
    return {
      id: `group:${slug}`,
      family,
      categoryId: 'Architecture-Group-Icons',
      category: 'Group icons',
      name: humanize(slug), slug,
      size: Number(sizeTok),
      variant: darkTok ? 'dark' : 'default',
    }
  }

  return fail(`unknown family — ${rel}`), null
}

// ---------------------------------------------------------------- build records

/** @type {Map<string, import('../src/types.ts').IconRecord>} */
const byId = new Map()

for (const rel of svgs) {
  const parsed = parse(rel)
  if (!parsed) continue

  const dir = path.dirname(rel)
  const stem = path.basename(rel, '.svg')
  if (!allFiles.has(`${dir}/${stem}.png`)) fail(`no sibling .png — ${rel}`)
  // The app builds URLs with encodeURI, which leaves these three unescaped and
  // would silently 404 (# and ? would truncate the path, % would double-decode).
  // Today's set is only [A-Za-z0-9._@&/-] plus a literal space in two names.
  if (/[#?%]/.test(rel)) fail(`filename needs escaping encodeURI won't do — ${rel}`)
  const hi5x = allFiles.has(`${dir}/${stem}@5x.png`)

  const { size, variant, ...rest } = parsed
  let rec = byId.get(parsed.id)
  if (!rec) {
    rec = { ...rest, sizes: [], variants: [], files: {}, terms: '' }
    byId.set(parsed.id, rec)
  }
  ;(rec.files[variant] ??= {})[String(size)] = { dir, stem, hi5x }
  if (!rec.sizes.includes(size)) rec.sizes.push(size)
  if (!rec.variants.includes(variant)) rec.variants.push(variant)
}

const VARIANT_ORDER = ['default', 'light', 'dark']
const icons = [...byId.values()]

for (const rec of icons) {
  rec.sizes.sort((a, b) => a - b)
  rec.variants.sort((a, b) => VARIANT_ORDER.indexOf(a) - VARIANT_ORDER.indexOf(b))
  if (!rec.sizes.length) fail(`record has no sizes — ${rec.id}`)
  if (!rec.variants.length) fail(`record has no variants — ${rec.id}`)
  const base = [
    rec.name, rec.slug, rec.service, rec.resource, rec.category,
    FAMILY_TERMS[rec.family],
    rec.slug.replace(/[-_]/g, ''), // so "awslambda" matches "AWS-Lambda"
  ].filter(Boolean).join(' ').toLowerCase()
  // Keywords go last so name matches keep ranking ahead of keyword-only matches.
  const have = new Set(base.split(/\s+/))
  const extra = [...new Set(keywordsFor(rec).split(/\s+/))].filter((w) => w && !have.has(w))
  rec.terms = [base, ...extra].join(' ')
}

icons.sort(
  (a, b) =>
    FAMILY_ORDER.indexOf(a.family) - FAMILY_ORDER.indexOf(b.family) ||
    collator.compare(a.category, b.category) ||
    collator.compare(a.name, b.name),
)

// ---------------------------------------------------------------- families index

const families = FAMILY_ORDER.map((id) => {
  const mine = icons.filter((i) => i.family === id)
  const cats = new Map()
  for (const i of mine) {
    const c = cats.get(i.categoryId) ?? { id: i.categoryId, label: i.category, count: 0 }
    c.count++
    cats.set(i.categoryId, c)
  }
  return {
    id,
    label: FAMILY_LABELS[id],
    count: mine.length,
    categories: [...cats.values()].sort((a, b) => collator.compare(a.label, b.label)),
  }
})

// ---------------------------------------------------------------- validate

const byFamily = Object.fromEntries(families.map((f) => [f.id, f.count]))
for (const [fam, want] of Object.entries(EXPECTED)) {
  if (byFamily[fam] !== want) fail(`${fam}: expected ${want} icons, got ${byFamily[fam]}`)
}

console.log('AWS icon manifest')
console.log(`  source files : ${allFiles.size} (${svgs.length} svg)`)
for (const f of families) console.log(`  ${f.id.padEnd(9)}: ${String(f.count).padStart(4)}  (${f.categories.length} categories)`)
console.log(`  ${'total'.padEnd(9)}: ${String(icons.length).padStart(4)}`)

if (problems.length) {
  console.error(`\n${problems.length} problem(s):`)
  for (const p of problems.slice(0, 40)) console.error(`  ✗ ${p}`)
  if (problems.length > 40) console.error(`  … and ${problems.length - 40} more`)
  process.exit(1)
}

// ---------------------------------------------------------------- emit

const manifest = {
  generatedAt: new Date().toISOString().slice(0, 10),
  counts: { total: icons.length, byFamily },
  families,
  icons,
}

await mkdir(path.dirname(OUT), { recursive: true })
await writeFile(OUT, JSON.stringify(manifest, null, 0) + '\n')
console.log(`\n→ ${path.relative(PROJECT, OUT)}`)
